const { RULE_INPUT_SCHEMA_VERSION, RULE_OUTPUT_SCHEMA_VERSION } = require("./contracts");
const { normalizeRuleLibrary } = require("./rule-asset-normalizer");
const {
  getPackRuntimeRequest,
  mergePackRuntimeMeta,
  mergePackRuntimeStates,
  matchesPackRuntime
} = require("./pack-execution-extensions");

const STATIC_RULE_LAYERS = new Set([
  "official_meta_rules",
  "platform_guardrails",
  "regional_or_temporal_overlays"
]);

const TRIGGER_LAYERS = new Set([
  "time_triggers",
  "event_triggers"
]);

const FACT_TYPE_ALIASES = {
  seasonal_window: ["holiday_window", "special_campaign_window"],
  time_window: ["holiday_window", "special_campaign_window"],
  event_notice: ["warning_status", "temporary_notice"]
};

function pickTags(extension) {
  return new Set([...(extension.region.seasonalContext || []), ...(extension.audience.specialConsiderations || [])]);
}

function expandFactTypes(factTypes) {
  const expanded = new Set();

  for (const factType of factTypes || []) {
    const aliases = FACT_TYPE_ALIASES[factType];
    if (aliases && aliases.length > 0) {
      for (const alias of aliases) {
        expanded.add(alias);
      }
      continue;
    }

    expanded.add(factType);
  }

  return Array.from(expanded.values());
}

function matchesScenario(entry, extension) {
  const scopes = entry.scenarioScopes && entry.scenarioScopes.length > 0
    ? entry.scenarioScopes
    : [entry.scenario];

  return scopes.includes("shared") || scopes.includes(extension.scenario.primary);
}

function evaluateAudienceScope(audienceScope, extension) {
  if (!audienceScope) {
    return true;
  }

  if (audienceScope.primaryGroups && audienceScope.primaryGroups.length > 0) {
    if (!audienceScope.primaryGroups.includes(extension.audience.primaryGroup)) {
      return false;
    }
  }

  if (audienceScope.schoolStages && audienceScope.schoolStages.length > 0) {
    if (!audienceScope.schoolStages.includes(extension.audience.schoolStage)) {
      return false;
    }
  }

  return true;
}

function evaluateRegionSelector(regionSelector, extension, tags) {
  if (!regionSelector || regionSelector.mode === "global") {
    return true;
  }

  if (regionSelector.countryCode && regionSelector.countryCode !== extension.region.countryCode) {
    return false;
  }

  if (regionSelector.provinceCode && regionSelector.provinceCode !== extension.region.provinceCode) {
    return false;
  }

  if (regionSelector.cityCode && regionSelector.cityCode !== extension.region.cityCode) {
    return false;
  }

  if (regionSelector.districtCode && regionSelector.districtCode !== extension.region.districtCode) {
    return false;
  }

  if (regionSelector.mode === "tag_ref") {
    return (regionSelector.regionalTagRefs || []).every((tag) => tags.has(tag));
  }

  return true;
}

function readPath(path, extension) {
  const normalized = path.startsWith("context.")
    ? path.replace(/^context\./, "audience.")
    : path;
  const parts = normalized.split(".");
  let current;

  if (parts[0] === "scenario") {
    current = extension.scenario;
  } else if (parts[0] === "audience") {
    current = extension.audience;
  } else if (parts[0] === "region") {
    current = extension.region;
  } else if (parts[0] === "channel") {
    current = extension.channel;
  } else if (parts[0] === "timeContext") {
    current = extension.timeContext;
  } else {
    return undefined;
  }

  for (let index = 1; index < parts.length; index += 1) {
    if (!current || typeof current !== "object") {
      return undefined;
    }
    current = current[parts[index]];
  }

  return current;
}

function evaluateCondition(condition, extension) {
  if (condition.includes(" contains ")) {
    const [left, right] = condition.split(" contains ");
    const value = readPath(left.trim(), extension);
    return Array.isArray(value) ? value.includes(right.trim()) : false;
  }

  if (condition.includes(" is empty")) {
    const path = condition.replace(" is empty", "").trim();
    const value = readPath(path, extension);
    return value === null || value === undefined || value === "";
  }

  if (condition.includes(" in ")) {
    const [left, right] = condition.split(" in ");
    const value = readPath(left.trim(), extension);
    return right.split("|").map((item) => item.trim()).includes(value);
  }

  if (condition.includes(" = ")) {
    const [left, right] = condition.split(" = ");
    return readPath(left.trim(), extension) === right.trim();
  }

  return false;
}

function matchesEntry(entry, extension, tags) {
  const matchesAll = (entry.conditions?.all || []).every((condition) => evaluateCondition(condition, extension));
  const matchesAny =
    !entry.conditions?.any || entry.conditions.any.length === 0
      ? true
      : entry.conditions.any.some((condition) => evaluateCondition(condition, extension));
  const matchesNone =
    !entry.conditions?.none || entry.conditions.none.length === 0
      ? true
      : entry.conditions.none.every((condition) => !evaluateCondition(condition, extension));

  return matchesScenario(entry, extension)
    && matchesPackRuntime(entry, extension, tags)
    && evaluateAudienceScope(entry.audienceScope, extension)
    && evaluateRegionSelector(entry.regionSelector, extension, tags)
    && matchesAll
    && matchesAny
    && matchesNone;
}

function dedupeByKey(items, key) {
  const map = new Map();

  for (const item of items) {
    if (!map.has(item[key])) {
      map.set(item[key], item);
    }
  }

  return Array.from(map.values());
}

function buildTraceRef(nextId, sourceId, summary) {
  return {
    traceId: nextId("trace"),
    traceType: "rule",
    sourceId,
    sourceModule: "rule_resolver",
    targetPath: "extension.policyContext",
    summary
  };
}

function createRuleHit(nextId, entryId, state, reason, traceRef) {
  return {
    ruleHitId: nextId("rhit"),
    ruleId: entryId,
    state,
    reason,
    traceRef
  };
}

function enrichClarification(nextId, clarificationNeed, traceRef, askedBy) {
  return {
    clarificationId: nextId("clr"),
    fieldKey: clarificationNeed.fieldKey,
    reasonCode: clarificationNeed.reasonCode,
    askedBy,
    question: clarificationNeed.question,
    required: clarificationNeed.required,
    blocking: clarificationNeed.blocking,
    traceRefs: [traceRef]
  };
}

function buildInput(sessionId, extension) {
  const packRequest = getPackRuntimeRequest(extension.audience.specialConsiderations);
  return {
    schemaVersion: RULE_INPUT_SCHEMA_VERSION,
    sessionId,
    scenario: {
      primary: extension.scenario.primary,
      subtypes: extension.scenario.subtypes
    },
    audience: {
      primaryGroup: extension.audience.primaryGroup,
      schoolStage: extension.audience.schoolStage,
      gradeConsumptionBand: extension.audience.gradeConsumptionBand
    },
    region: {
      countryCode: extension.region.countryCode,
      provinceCode: extension.region.provinceCode,
      cityCode: extension.region.cityCode,
      districtCode: extension.region.districtCode
    },
    channel: {
      type: extension.channel.type,
      lengthBudget: extension.channel.lengthBudget
    },
    context: {
      seasonalHints: extension.region.seasonalContext,
      specialConsiderations: extension.audience.specialConsiderations,
      packRequest
    }
  };
}

function appendEntryOutputs(entry, traceRef, nextId, requiredPoints, prohibitedClaims, clarificationNeeds) {
  for (const point of entry.outputs?.requiredPoints || []) {
    requiredPoints.push({
      ...point,
      traceRefs: [traceRef]
    });
  }

  for (const claim of entry.outputs?.prohibitedClaims || []) {
    prohibitedClaims.push({
      ...claim,
      traceRefs: [traceRef]
    });
  }

  for (const clarificationNeed of entry.outputs?.clarificationNeeds || []) {
    clarificationNeeds.push(enrichClarification(nextId, clarificationNeed, traceRef, "rule_resolver"));
  }
}

function shouldTriggerTimeQuery(entry, extension, tags) {
  if (entry.semanticLayer !== "time_triggers") {
    return false;
  }

  if (!matchesEntry(entry, extension, tags)) {
    return false;
  }

  if (entry.timeModeScope.length === 0) {
    return true;
  }

  return entry.timeModeScope.includes(extension.timeContext.timeMode);
}

function shouldTriggerEventQuery(entry, extension, tags) {
  if (entry.semanticLayer !== "event_triggers") {
    return false;
  }

  if (!matchesEntry(entry, extension, tags)) {
    return false;
  }

  if (entry.eventCandidateTags.length === 0) {
    return extension.timeContext.warningTags.length > 0;
  }

  return entry.eventCandidateTags.some((tag) => extension.timeContext.warningTags.includes(tag));
}

function buildFactQueryRequest(nextId, entry, traceRef) {
  return {
    queryId: nextId("qry"),
    triggerId: entry.entryId,
    triggerType: entry.entryType,
    requestedFactTypes: expandFactTypes(entry.requiredFactTypes),
    sourceRequestedFactTypes: entry.requiredFactTypes || [],
    traceRef
  };
}

function matchesBoundFact(boundFactType, timeFact) {
  const allowedTypes = expandFactTypes([boundFactType]);
  return allowedTypes.includes(timeFact.factType);
}

function evaluateFactBoundOverlay(entry, factContext) {
  const matchedFacts = (factContext.timeFacts || []).filter((timeFact) => matchesBoundFact(entry.boundFactType, timeFact));
  if (matchedFacts.length === 0) {
    return {
      activated: false,
      matchedFacts: [],
      reason: "未绑定到所需动态事实。"
    };
  }

  const allowedStatuses = new Set(entry.allowedFreshnessStatuses || []);
  const activatedFacts = matchedFacts.filter((timeFact) => allowedStatuses.size === 0 || allowedStatuses.has(timeFact.freshnessStatus));

  if (activatedFacts.length === 0) {
    return {
      activated: false,
      matchedFacts,
      reason: "已绑定动态事实，但 freshnessStatus 不满足 overlay 激活条件。"
    };
  }

  return {
    activated: true,
    matchedFacts: activatedFacts,
    reason: "事实绑定已满足 overlay 激活条件。"
  };
}

function summarizeRuleResolution(ruleHits, clarificationNeeds, overallState, runtimeMeta) {
  return {
    overallState,
    hitCount: ruleHits.filter((item) => ["hit", "blocked", "triggered", "overlay_activated"].includes(item.state)).length,
    conflictCount: 0,
    needsClarification: clarificationNeeds.length > 0,
    runtimeMeta
  };
}

function deriveRuleSetId(normalizedLibrary, extension) {
  if (normalizedLibrary.sourceMode !== "v0_compat") {
    return normalizedLibrary.schemaVersion;
  }

  for (const layer of normalizedLibrary.compileOrder) {
    const entry = (normalizedLibrary.directories[layer] || []).find((item) => matchesScenario(item, extension) && item.originalRuleSetId);
    if (entry) {
      return entry.originalRuleSetId;
    }
  }

  return null;
}

function resolveRules({ sessionId, extension, ruleLibrary, nextId }) {
  const normalizedLibrary = normalizeRuleLibrary(ruleLibrary);
  const tags = pickTags(extension);
  const input = buildInput(sessionId, extension);
  const ruleHits = [];
  const requiredPoints = [];
  const prohibitedClaims = [];
  const clarificationNeeds = [];
  const factQueryRequests = [];
  const pendingFactBoundOverlays = [];
  let packRuntime = null;
  let overallState = "resolved";

  for (const layer of normalizedLibrary.compileOrder) {
    const entries = normalizedLibrary.directories[layer] || [];

    for (const entry of entries) {
      const traceRef = buildTraceRef(nextId, entry.entryId, `${layer} ${entry.entryId} 执行结果`);

      if (STATIC_RULE_LAYERS.has(layer)) {
        const matches = matchesEntry(entry, extension, tags);
        if (!matches) {
          ruleHits.push(createRuleHit(nextId, entry.entryId, "skipped", "未满足规则命中条件。", traceRef));
          continue;
        }

        appendEntryOutputs(entry, traceRef, nextId, requiredPoints, prohibitedClaims, clarificationNeeds);
        packRuntime = mergePackRuntimeMeta(packRuntime, entry, extension);
        const state = entry.summaryEffect === "blocked" ? "blocked" : "hit";
        ruleHits.push(createRuleHit(nextId, entry.entryId, state, "规则命中。", traceRef));
        if (entry.summaryEffect === "blocked") {
          overallState = "blocked";
        }
        continue;
      }

      if (TRIGGER_LAYERS.has(layer)) {
        const matches = layer === "time_triggers"
          ? shouldTriggerTimeQuery(entry, extension, tags)
          : shouldTriggerEventQuery(entry, extension, tags);
        if (!matches) {
          ruleHits.push(createRuleHit(nextId, entry.entryId, "skipped", "未满足 trigger 触发条件。", traceRef));
          continue;
        }

        factQueryRequests.push(buildFactQueryRequest(nextId, entry, traceRef));
        ruleHits.push(createRuleHit(nextId, entry.entryId, "triggered", "已生成事实查询计划。", traceRef));
        continue;
      }

      if (layer === "fact_bound_overlays") {
        if (!matchesScenario(entry, extension)) {
          ruleHits.push(createRuleHit(nextId, entry.entryId, "skipped", "overlay 场景不匹配。", traceRef));
          continue;
        }

        pendingFactBoundOverlays.push({
          ...entry,
          traceRef
        });
        ruleHits.push(createRuleHit(nextId, entry.entryId, "pending_fact_binding", "等待事实绑定后再判断 overlay。", traceRef));
      }
    }
  }

  const dedupedRequiredPoints = dedupeByKey(requiredPoints, "pointKey");
  const dedupedProhibitedClaims = dedupeByKey(prohibitedClaims, "claimKey");
  const dedupedClarifications = dedupeByKey(clarificationNeeds, "fieldKey");

  return {
    input,
    output: {
      schemaVersion: RULE_OUTPUT_SCHEMA_VERSION,
      sessionId,
      summary: summarizeRuleResolution(
        ruleHits,
        dedupedClarifications,
        overallState,
        {
          sourceMode: normalizedLibrary.sourceMode,
          compileOrder: normalizedLibrary.compileOrder,
          packRuntime
        }
      ),
      ruleHits,
      requiredPoints: dedupedRequiredPoints,
      prohibitedClaims: dedupedProhibitedClaims,
      clarificationNeeds: dedupedClarifications,
      factQueryPlan: {
        requestedFactTypes: expandFactTypes(factQueryRequests.flatMap((item) => item.sourceRequestedFactTypes)),
        queryRequests: factQueryRequests
      },
      pendingFactBoundOverlays,
      packRuntime
    },
    ruleSetId: deriveRuleSetId(normalizedLibrary, extension)
  };
}

function applyFactBoundOverlays({ sessionId, extension, pendingFactBoundOverlays, factOutput, nextId, priorOverallState }) {
  const ruleHits = [];
  const requiredPoints = [];
  const prohibitedClaims = [];
  const clarificationNeeds = [];
  let overallState = priorOverallState || "resolved";
  const activatedFactBoundOverlays = [];
  let packRuntime = null;

  for (const entry of pendingFactBoundOverlays || []) {
    const evaluation = evaluateFactBoundOverlay(entry, factOutput);

    if (!evaluation.activated) {
      ruleHits.push(createRuleHit(nextId, entry.entryId, "overlay_skipped", evaluation.reason, entry.traceRef));
      continue;
    }

    appendEntryOutputs(entry, entry.traceRef, nextId, requiredPoints, prohibitedClaims, clarificationNeeds);
    packRuntime = mergePackRuntimeMeta(packRuntime, entry, extension);
    ruleHits.push(createRuleHit(nextId, entry.entryId, "overlay_activated", evaluation.reason, entry.traceRef));
    activatedFactBoundOverlays.push({
      overlayId: entry.entryId,
      boundFactType: entry.boundFactType,
      matchedFactIds: evaluation.matchedFacts.map((item) => item.timeFactId)
    });
    if (entry.summaryEffect === "blocked") {
      overallState = "blocked";
    }
  }

  const dedupedRequiredPoints = dedupeByKey(requiredPoints, "pointKey");
  const dedupedProhibitedClaims = dedupeByKey(prohibitedClaims, "claimKey");
  const dedupedClarifications = dedupeByKey(clarificationNeeds, "fieldKey");

  return {
    output: {
      schemaVersion: RULE_OUTPUT_SCHEMA_VERSION,
      sessionId,
      summary: summarizeRuleResolution(
        ruleHits,
        dedupedClarifications,
        overallState,
        {
          sourceMode: "fact_bound_overlay_phase",
          compileOrder: ["fact_bound_overlays"],
          packRuntime
        }
      ),
      ruleHits,
      requiredPoints: dedupedRequiredPoints,
      prohibitedClaims: dedupedProhibitedClaims,
      clarificationNeeds: dedupedClarifications,
      activatedFactBoundOverlays,
      packRuntime
    }
  };
}

module.exports = {
  resolveRules,
  applyFactBoundOverlays
};
