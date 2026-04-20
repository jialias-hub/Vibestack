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

function toKey(value) {
  return String(value || "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toUpperCase();
}

function parseCodeFromCanonical(candidate, prefix) {
  if (!candidate || !candidate.canonicalRegionKey) {
    return null;
  }

  const raw = String(candidate.canonicalRegionKey);
  if (!raw.startsWith(`${prefix}:`)) {
    return null;
  }

  return raw.split(":")[1] || null;
}

function buildScopeDraft(candidate) {
  const scope = {
    countryCode: "CN"
  };

  if (candidate.provinceName) {
    scope.provinceName = candidate.provinceName;
  }

  if (candidate.cityName) {
    scope.cityName = candidate.cityName;
  }

  if (candidate.districtName) {
    scope.districtName = candidate.districtName;
  }

  if (candidate.layer === "province") {
    scope.provinceCode = parseCodeFromCanonical(candidate, "province");
  } else if (candidate.layer === "city") {
    scope.cityCode = parseCodeFromCanonical(candidate, "city");
  } else if (candidate.layer === "district") {
    scope.districtCode = parseCodeFromCanonical(candidate, "district");
    scope.schoolStage = "primary";
  }

  return scope;
}

function buildSubjectLabel(candidate) {
  if (candidate.layer === "district") {
    return `${candidate.provinceName || ""}${candidate.cityName || ""}${candidate.districtName || ""}`.trim();
  }

  if (candidate.layer === "city") {
    return `${candidate.provinceName || ""}${candidate.cityName || ""}`.trim();
  }

  return candidate.provinceName || candidate.regionId || candidate.candidateId;
}

function buildRegressionDrafts(candidate, contract) {
  const scope = buildScopeDraft(candidate);
  const subject = buildSubjectLabel(candidate);
  const templates = ensureArray(contract.regressionDraftTemplates);
  const statusHint = candidate.candidateStatus === "candidate_ready" ? "ready_candidate" : "needs_followup";

  return templates.map((template) => ({
    sampleId: `${template.sampleSuffix}_${toKey(candidate.regionId || candidate.candidateId)}`,
    packKind: template.packKind,
    statusHint,
    requestDraft: {
      channelIntent: template.channel,
      packKind: template.packKind,
      objective: template.objective,
      intentTopic: template.intentTopic,
      audience: {
        schoolStage: "primary"
      },
      scope,
      promptDraft: `${subject}${template.promptSuffix}`
    }
  }));
}

function buildChecklist(candidate, contract) {
  const commonItems = ensureArray(contract.commonChecklistItems).map((item) => ({
    key: item.key,
    title: item.title,
    expectation: item.expectation,
    severity: item.severity || "high"
  }));
  const byPack = {};

  for (const packKind of ensureArray(contract.packKinds)) {
    const specific = ensureArray(contract.packChecklistItems && contract.packChecklistItems[packKind]).map(
      (item) => ({
        key: item.key,
        title: item.title,
        expectation: item.expectation,
        severity: item.severity || "high"
      })
    );

    byPack[packKind] = [...commonItems, ...specific].map((item, index) => ({
      id: `${packKind}.${item.key}.${index + 1}`,
      ...item
    }));
  }

  if (candidate.officialSourceHints && candidate.officialSourceHints.length > 0) {
    byPack.evidenceHint = {
      sourceHints: clone(candidate.officialSourceHints)
    };
  }

  return byPack;
}

function evaluateCandidate(candidate, maxDemandScore, contract) {
  const weights = contract.scoring && contract.scoring.weights ? contract.scoring.weights : {};
  const demandWeight = Number(weights.demand || 45);
  const statusWeight = Number(weights.statusReadiness || 30);
  const structureWeight = Number(weights.structureReadiness || 15);
  const layerWeight = Number(weights.layerBoost || 10);
  const blockers = [];
  const warnings = [];
  let score = 0;

  const demandScore = Number(candidate.demandScore || 0);
  const normalizedDemand = maxDemandScore > 0 ? demandScore / maxDemandScore : 0;
  score += normalizedDemand * demandWeight;

  if (candidate.candidateStatus === "candidate_ready") {
    score += statusWeight;
  } else {
    score += statusWeight * 0.15;
    blockers.push("candidate_status_not_ready");
  }

  const hasIdentity = Boolean(candidate.regionId && candidate.canonicalRegionKey);
  if (hasIdentity) {
    score += structureWeight;
  } else {
    blockers.push("missing_region_identity_binding");
  }

  if (candidate.layer === "city") {
    if (candidate.parentRef) {
      score += layerWeight * 0.6;
    } else {
      blockers.push("missing_parent_ref");
    }

    if (candidate.firstDistrictHint) {
      score += layerWeight * 0.4;
    } else {
      warnings.push("missing_first_district_hint");
    }
  } else if (candidate.layer === "province") {
    if (candidate.topCityCandidate) {
      score += layerWeight;
    } else {
      warnings.push("missing_top_city_candidate");
    }
  } else {
    score += layerWeight;
  }

  const finalScore = Math.max(0, Math.min(100, Math.round(score)));
  const threshold = Number((contract.scoring && contract.scoring.readyThreshold) || 70);
  const suggestion =
    blockers.length === 0 && finalScore >= threshold
      ? "suggest_ready_for_tracewatch"
      : "suggest_continue_freeze";
  const confidence = Number(
    Math.max(0.2, Math.min(0.95, 0.35 + finalScore / 140 - blockers.length * 0.08)).toFixed(2)
  );
  const reasons = [
    `demand_score=${demandScore}`,
    `candidate_status=${candidate.candidateStatus}`,
    `identity_bound=${hasIdentity}`
  ];

  return {
    suggestion,
    confidence,
    score: finalScore,
    threshold,
    blockers,
    warnings,
    reasons,
    note: "仅为自动验收辅助建议，必须由 TraceWatch 完成正式冻结。"
  };
}

function collectCandidates(queue) {
  return [
    ...ensureArray(queue.provinceCandidates),
    ...ensureArray(queue.cityCandidates),
    ...ensureArray(queue.districtBootstrapCandidates)
  ];
}

function compileRegionAcceptanceAssist(input) {
  const queue = input.candidateQueue;
  const contract = input.contract;
  const candidates = collectCandidates(queue);
  const maxDemandScore = candidates.reduce(
    (accumulator, candidate) => Math.max(accumulator, Number(candidate.demandScore || 0)),
    0
  );
  const hardRules = [...new Set([...ensureArray(queue.hardRules), ...ensureArray(contract.hardRules)])];

  const candidateAssessments = candidates.map((candidate) => ({
    candidateId: candidate.candidateId,
    layer: candidate.layer,
    regionId: candidate.regionId || null,
    canonicalRegionKey: candidate.canonicalRegionKey || null,
    displaySlug: candidate.displaySlug || null,
    packId: candidate.packId || null,
    parentRef: candidate.parentRef || null,
    candidateStatus: candidate.candidateStatus || "unknown",
    demandScore: Number(candidate.demandScore || 0),
    regressionDrafts: buildRegressionDrafts(candidate, contract),
    checklistByPackKind: buildChecklist(candidate, contract),
    recommendation: evaluateCandidate(candidate, maxDemandScore, contract)
  }));

  const summary = {
    candidateCount: candidateAssessments.length,
    provinceCount: candidateAssessments.filter((item) => item.layer === "province").length,
    cityCount: candidateAssessments.filter((item) => item.layer === "city").length,
    districtCount: candidateAssessments.filter((item) => item.layer === "district").length,
    suggestReadyForTracewatchCount: candidateAssessments.filter(
      (item) => item.recommendation.suggestion === "suggest_ready_for_tracewatch"
    ).length,
    suggestContinueFreezeCount: candidateAssessments.filter(
      (item) => item.recommendation.suggestion === "suggest_continue_freeze"
    ).length
  };

  return {
    schemaVersion: "school_safety_region_acceptance_assist_v1",
    generatedAt: new Date().toISOString(),
    sourceRefs: {
      candidateQueueSchemaVersion: queue.schemaVersion,
      contractSchemaVersion: contract.schemaVersion
    },
    hardRules,
    summary,
    candidateAssessments
  };
}

function writeRegionAcceptanceAssist(outputPath, input) {
  const compiled = compileRegionAcceptanceAssist(input);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(compiled, null, 2)}\n`, "utf8");
  return compiled;
}

function writeRegionAcceptanceAssistFromFiles(options) {
  return writeRegionAcceptanceAssist(options.outputPath, {
    candidateQueue: readJson(options.candidateQueuePath),
    contract: readJson(options.contractPath)
  });
}

module.exports = {
  compileRegionAcceptanceAssist,
  writeRegionAcceptanceAssist,
  writeRegionAcceptanceAssistFromFiles
};
