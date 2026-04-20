const fs = require("node:fs");
const path = require("node:path");

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function ensureArray(value) {
  return Array.isArray(value) ? value : [];
}

function toNumber(value) {
  return Number.isFinite(value) ? value : 0;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function defaultTracewatchDecisionSnapshot() {
  return {
    schemaVersion: "school_safety_tracewatch_freeze_results_v1",
    reviewedAt: "2026-04-07",
    source: "tracewatch_manual_review_snapshot",
    decisions: [
      {
        candidateId: "city:140400",
        decision: "advance_next_wave",
        reviewStatus: "candidate_freeze_review_passed",
        confidence: 0.92,
        notes: "分流合理，可进入 tracewatch 候选冻结评审入口。"
      },
      {
        candidateId: "city_name:重庆市::重庆市",
        decision: "hold_continue_freeze",
        reviewStatus: "candidate_freeze_review_hold",
        confidence: 0.96,
        notes: "缺少 canonical key 与城市代码，必须继续补齐。"
      }
    ]
  };
}

function buildDecisionIndex(tracewatchFreezeResults) {
  const decisionMap = new Map();
  for (const item of ensureArray(tracewatchFreezeResults && tracewatchFreezeResults.decisions)) {
    if (item && item.candidateId) {
      decisionMap.set(item.candidateId, item);
    }
  }
  return decisionMap;
}

function compareByScore(left, right) {
  const scoreDiff = toNumber(right.rerankScore) - toNumber(left.rerankScore);
  if (scoreDiff !== 0) {
    return scoreDiff;
  }

  const demandDiff = toNumber(right.demandScore) - toNumber(left.demandScore);
  if (demandDiff !== 0) {
    return demandDiff;
  }

  return String(left.candidateId).localeCompare(String(right.candidateId), "zh-CN");
}

function priorityLaneOf(entry) {
  if (entry.priorityStatus === "advance_next_wave") {
    return "advance_next_wave";
  }
  if (entry.priorityStatus === "await_tracewatch_decision") {
    return "await_tracewatch_decision";
  }
  return "continue_freeze_backfill";
}

function statusOrder(status) {
  if (status === "advance_next_wave") {
    return 0;
  }
  if (status === "await_tracewatch_decision") {
    return 1;
  }
  return 2;
}

function decidePriorityStatus(item, traceDecision) {
  if (traceDecision && traceDecision.decision === "advance_next_wave") {
    return "advance_next_wave";
  }

  if (traceDecision && traceDecision.decision === "hold_continue_freeze") {
    return "continue_freeze_backfill";
  }

  if (item.lane === "ready_for_tracewatch") {
    return "await_tracewatch_decision";
  }

  return "continue_freeze_backfill";
}

function computeRerankScore(item, traceDecision, priorityStatus) {
  let score = toNumber(item.recommendationScore);

  if (priorityStatus === "advance_next_wave") {
    score += 35;
  } else if (priorityStatus === "continue_freeze_backfill") {
    score -= 20;
  }

  score += Math.min(20, Math.floor(toNumber(item.demandScore) / 100000));
  score -= ensureArray(item.blockers).length * 5;
  score -= ensureArray(item.warnings).length * 2;

  if (traceDecision) {
    score += Math.round(toNumber(traceDecision.confidence) * 5);
  }

  return score;
}

function rerankEntry(item, traceDecision) {
  const priorityStatus = decidePriorityStatus(item, traceDecision);
  const rerankScore = computeRerankScore(item, traceDecision, priorityStatus);
  const lane = priorityLaneOf({ priorityStatus });

  return {
    ...clone(item),
    priorityStatus,
    priorityLane: lane,
    rerankScore,
    tracewatchDecision: traceDecision
      ? {
          decision: traceDecision.decision,
          reviewStatus: traceDecision.reviewStatus || null,
          confidence: toNumber(traceDecision.confidence),
          notes: traceDecision.notes || null
        }
      : null
  };
}

function compileNextBatchPriorityReranked(input) {
  const nextBatch = input.nextBatchDraftBundles || {};
  const tracewatchResults =
    input.tracewatchFreezeResults || defaultTracewatchDecisionSnapshot();
  const decisionIndex = buildDecisionIndex(tracewatchResults);
  const entries = ensureArray(nextBatch.nextBatchDraftBundles)
    .map((item) => rerankEntry(item, decisionIndex.get(item.candidateId)))
    .sort((left, right) => {
      const statusDiff = statusOrder(left.priorityStatus) - statusOrder(right.priorityStatus);
      if (statusDiff !== 0) {
        return statusDiff;
      }

      return compareByScore(left, right);
    })
    .map((item, index) => ({
      ...item,
      rerankedOrder: index + 1
    }));

  const advanceLane = entries.filter((item) => item.priorityLane === "advance_next_wave");
  const awaitLane = entries.filter((item) => item.priorityLane === "await_tracewatch_decision");
  const continueLane = entries.filter((item) => item.priorityLane === "continue_freeze_backfill");

  return {
    schemaVersion: "school_safety_next_batch_priority_reranked_v1",
    generatedAt: new Date().toISOString(),
    sourceRefs: {
      nextBatchSchemaVersion: nextBatch.schemaVersion || null,
      tracewatchFreezeSchemaVersion: tracewatchResults.schemaVersion || null
    },
    hardRules: [
      ...new Set([
        ...ensureArray(nextBatch.hardRules),
        "优先级重排只基于 next-batch 草案与 TraceWatch 冻结结果，不得直接写入 verified。",
        "advance_next_wave 仅表示下一轮推进优先，不等同于最终冻结通过。",
        "continue_freeze_backfill 对象必须补齐后再进入 TraceWatch。"
      ])
    ],
    summary: {
      totalCandidates: entries.length,
      advanceNextWaveCount: advanceLane.length,
      awaitTracewatchDecisionCount: awaitLane.length,
      continueFreezeBackfillCount: continueLane.length,
      provinceCount: entries.filter((item) => item.layer === "province").length,
      cityCount: entries.filter((item) => item.layer === "city").length,
      districtCount: entries.filter((item) => item.layer === "district").length
    },
    lanes: {
      advanceNextWave: advanceLane.map((item, index) => ({ ...item, laneOrder: index + 1 })),
      awaitTracewatchDecision: awaitLane.map((item, index) => ({ ...item, laneOrder: index + 1 })),
      continueFreezeBackfill: continueLane.map((item, index) => ({ ...item, laneOrder: index + 1 }))
    },
    topCandidates: {
      advanceNextWave: advanceLane.slice(0, 10).map((item) => ({
        candidateId: item.candidateId,
        layer: item.layer,
        rerankScore: item.rerankScore,
        demandScore: item.demandScore,
        tracewatchDecision: item.tracewatchDecision,
        nextAction: item.nextAction
      })),
      continueFreezeBackfill: continueLane.slice(0, 10).map((item) => ({
        candidateId: item.candidateId,
        layer: item.layer,
        rerankScore: item.rerankScore,
        demandScore: item.demandScore,
        blockers: item.blockers || [],
        warnings: item.warnings || []
      })),
      overall: entries.slice(0, 15).map((item) => ({
        candidateId: item.candidateId,
        layer: item.layer,
        priorityStatus: item.priorityStatus,
        rerankScore: item.rerankScore,
        demandScore: item.demandScore
      }))
    },
    tracewatchDecisionSnapshot: clone(tracewatchResults),
    nextBatchPriorityReranked: entries
  };
}

function writeNextBatchPriorityReranked(outputPath, input) {
  const compiled = compileNextBatchPriorityReranked(input);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(compiled, null, 2)}\n`, "utf8");
  return compiled;
}

function writeNextBatchPriorityRerankedFromFiles(options) {
  return writeNextBatchPriorityReranked(options.outputPath, {
    nextBatchDraftBundles: readJson(options.nextBatchDraftBundlesPath),
    tracewatchFreezeResults: options.tracewatchFreezeResultsPath
      ? readJson(options.tracewatchFreezeResultsPath)
      : defaultTracewatchDecisionSnapshot()
  });
}

if (require.main === module) {
  const projectRoot = path.resolve(__dirname, "..");
  const outputPath = path.join(
    projectRoot,
    "modules/dpf/factory",
    "generated-region-packs-v1",
    "next-batch-priority-reranked-v1.json"
  );

  const compiled = writeNextBatchPriorityRerankedFromFiles({
    nextBatchDraftBundlesPath: path.join(
      projectRoot,
      "modules/dpf/factory",
      "generated-region-packs-v1",
      "next-batch-draft-bundles-v1.json"
    ),
    outputPath
  });

  console.log(
    JSON.stringify(
      {
        schemaVersion: compiled.schemaVersion,
        summary: compiled.summary,
        topAdvance: compiled.topCandidates.advanceNextWave[0] || null,
        topContinue: compiled.topCandidates.continueFreezeBackfill[0] || null,
        outputPath
      },
      null,
      2
    )
  );
}

module.exports = {
  defaultTracewatchDecisionSnapshot,
  compileNextBatchPriorityReranked,
  writeNextBatchPriorityReranked,
  writeNextBatchPriorityRerankedFromFiles
};

