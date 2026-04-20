const fs = require("node:fs");
const path = require("node:path");

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function ensureArray(value) {
  return Array.isArray(value) ? value : [];
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function dedupe(values) {
  return [...new Set(ensureArray(values).filter(Boolean))];
}

function buildDecisionProfileMap(contract) {
  const profiles = ensureArray(contract && contract.decisionPolicy && contract.decisionPolicy.supportedDecisions);
  const map = new Map();
  for (const profile of profiles) {
    if (!profile || !profile.decision) {
      continue;
    }
    map.set(profile.decision, profile);
  }
  return map;
}

function normalizeDecisionItem(item, profileMap, contract) {
  if (!item || !item.candidateId) {
    return {
      unsupported: true,
      reason: "missing_candidate_id",
      raw: clone(item || null)
    };
  }

  const profile = profileMap.get(item.decision);
  if (!profile) {
    return {
      unsupported: true,
      reason: "unsupported_decision",
      candidateId: item.candidateId,
      decision: item.decision || null
    };
  }

  const warnings = [];
  if (profile.baselineIdRequired && !item.baselineId) {
    warnings.push("missing_baseline_id");
  }

  return {
    unsupported: false,
    candidateId: item.candidateId,
    decision: item.decision,
    decisionStatus:
      item.decisionStatus ||
      (contract && contract.decisionPolicy && contract.decisionPolicy.defaultDecisionStatus) ||
      "tracewatch_decision_recorded",
    decisionAt: item.decisionAt || null,
    reviewTaskId: item.reviewTaskId || null,
    baselineId: profile.baselineIdRequired ? item.baselineId || null : null,
    notes: item.notes || null,
    writebackStatus: profile.writebackStatus || "unknown",
    recommendedNextAction: profile.draftBundleAction || null,
    writebackLane: profile.nextBatchLane || null,
    warnings
  };
}

function buildDecisionIndex(decisionBundle, contract) {
  const profileMap = buildDecisionProfileMap(contract);
  const supported = [];
  const unsupported = [];
  const decisionMap = new Map();

  for (const item of ensureArray(decisionBundle && decisionBundle.tracewatchDecisions)) {
    const normalized = normalizeDecisionItem(item, profileMap, contract);
    if (normalized.unsupported) {
      unsupported.push(normalized);
      continue;
    }

    supported.push(normalized);
    decisionMap.set(normalized.candidateId, normalized);
  }

  return {
    supported,
    unsupported,
    decisionMap
  };
}

function toWritebackPayload(record, boundary, writebackAt) {
  return {
    decision: record.decision,
    decisionStatus: record.decisionStatus,
    writebackStatus: record.writebackStatus,
    writebackLane: record.writebackLane,
    recommendedNextAction: record.recommendedNextAction,
    reviewTaskId: record.reviewTaskId,
    baselineId: record.baselineId,
    notes: record.notes,
    decisionAt: record.decisionAt,
    writebackAt,
    warnings: clone(record.warnings),
    verifiedWritePerformed: Boolean(boundary && boundary.verifiedWritePerformed),
    verifiedLocked: Boolean(boundary && boundary.verifiedLocked),
    trRuntimeTouched: Boolean(boundary && boundary.trRuntimeTouched),
    tracewatchDecisionRequired: Boolean(boundary && boundary.tracewatchDecisionRequired)
  };
}

function attachWritebackToEntries(entries, decisionMap, boundary, writebackAt) {
  const matched = new Set();
  const writtenEntries = ensureArray(entries).map((entry) => {
    const copied = clone(entry);
    const record = decisionMap.get(copied.candidateId);
    if (!record) {
      return copied;
    }

    copied.tracewatchWriteback = toWritebackPayload(record, boundary, writebackAt);
    matched.add(copied.candidateId);
    return copied;
  });

  return {
    entries: writtenEntries,
    matched
  };
}

function attachWritebackToLaneMap(lanes, decisionMap, boundary, writebackAt) {
  const result = {};
  for (const [laneKey, laneEntries] of Object.entries(lanes || {})) {
    result[laneKey] = attachWritebackToEntries(laneEntries, decisionMap, boundary, writebackAt).entries;
  }
  return result;
}

function compileTracewatchFreezeWriteback(input) {
  const draftBundleOutput = input.draftBundleOutput || {};
  const nextBatchOutput = input.nextBatchOutput || {};
  const decisionBundle = input.tracewatchDecisionBundle || {};
  const contract = input.contract || {};
  const boundary = contract.boundary || {};
  const writebackAt = new Date().toISOString();

  const decisionIndex = buildDecisionIndex(decisionBundle, contract);
  const draftWriteback = attachWritebackToEntries(
    draftBundleOutput.regionDraftBundles,
    decisionIndex.decisionMap,
    boundary,
    writebackAt
  );
  const nextBatchWriteback = attachWritebackToEntries(
    nextBatchOutput.nextBatchDraftBundles,
    decisionIndex.decisionMap,
    boundary,
    writebackAt
  );
  const laneWriteback = attachWritebackToLaneMap(
    nextBatchOutput.lanes,
    decisionIndex.decisionMap,
    boundary,
    writebackAt
  );

  const matchedDecisionIds = new Set([...draftWriteback.matched, ...nextBatchWriteback.matched]);
  const unmatchedDecisions = decisionIndex.supported
    .filter((item) => !matchedDecisionIds.has(item.candidateId))
    .map((item) => ({
      candidateId: item.candidateId,
      decision: item.decision,
      writebackStatus: item.writebackStatus,
      reason: "candidate_not_found_in_targets"
    }));

  const readyDecisionCount = decisionIndex.supported.filter(
    (item) => item.writebackStatus === "ready_for_baseline_freeze"
  ).length;
  const continueDecisionCount = decisionIndex.supported.filter(
    (item) => item.writebackStatus === "continue_freeze_and_backfill"
  ).length;

  return {
    schemaVersion: "school_safety_tracewatch_freeze_writeback_output_v1",
    generatedAt: writebackAt,
    sourceRefs: {
      draftBundleSchemaVersion: draftBundleOutput.schemaVersion || null,
      nextBatchSchemaVersion: nextBatchOutput.schemaVersion || null,
      decisionBundleSchemaVersion: decisionBundle.schemaVersion || null,
      contractSchemaVersion: contract.schemaVersion || null
    },
    hardRules: dedupe([
      ...ensureArray(draftBundleOutput.hardRules),
      ...ensureArray(nextBatchOutput.hardRules),
      ...ensureArray(contract.hardRules),
      "TraceWatch writeback 仅更新冻结结论回写字段，不得自动写入 verified。"
    ]),
    summary: {
      totalDecisionCount: ensureArray(decisionBundle.tracewatchDecisions).length,
      supportedDecisionCount: decisionIndex.supported.length,
      unsupportedDecisionCount: decisionIndex.unsupported.length,
      matchedDecisionCount: matchedDecisionIds.size,
      unmatchedDecisionCount: unmatchedDecisions.length,
      readyDecisionCount,
      continueDecisionCount,
      draftBundleWritebackCount: draftWriteback.matched.size,
      nextBatchWritebackCount: nextBatchWriteback.matched.size
    },
    unsupportedDecisions: decisionIndex.unsupported,
    unmatchedDecisions,
    writebackBoundary: clone(boundary),
    draftBundleWriteback: {
      sourceSummary: clone(draftBundleOutput.summary || {}),
      regionDraftBundles: draftWriteback.entries
    },
    nextBatchWriteback: {
      sourceSummary: clone(nextBatchOutput.summary || {}),
      lanes: laneWriteback,
      nextBatchDraftBundles: nextBatchWriteback.entries
    }
  };
}

function writeTracewatchFreezeWriteback(outputPath, input) {
  const compiled = compileTracewatchFreezeWriteback(input);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(compiled, null, 2)}\n`, "utf8");
  return compiled;
}

function writeTracewatchFreezeWritebackFromFiles(options) {
  return writeTracewatchFreezeWriteback(options.outputPath, {
    draftBundleOutput: readJson(options.draftBundlePath),
    nextBatchOutput: readJson(options.nextBatchPath),
    tracewatchDecisionBundle: readJson(options.decisionBundlePath),
    contract: readJson(options.contractPath)
  });
}

module.exports = {
  compileTracewatchFreezeWriteback,
  writeTracewatchFreezeWriteback,
  writeTracewatchFreezeWritebackFromFiles
};
