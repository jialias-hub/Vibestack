const { FACT_INPUT_SCHEMA_VERSION, FACT_OUTPUT_SCHEMA_VERSION } = require("./contracts");

const RETIRED_LOCALITY_FACT_CONTEXT_VERSION = "tr_retired_locality_fact_context_v1";

function buildMissingFact(nextId, factType, reasonCode, detail, blocking) {
  return {
    missingFactId: nextId("mf"),
    factType,
    reasonCode,
    detail,
    blocking
  };
}

function buildClarification(nextId, fieldKey, reasonCode, question, traceRef, blocking = false) {
  return {
    clarificationId: nextId("clr"),
    fieldKey,
    reasonCode,
    askedBy: "fact_resolver",
    question,
    required: true,
    blocking,
    traceRefs: [traceRef]
  };
}

function toSourceRegistryMap(factSource) {
  return new Map(factSource.sourceRegistry.map((item) => [item.sourceId, item]));
}

function isFactBindable(fact, sourceRegistryMap) {
  const source = sourceRegistryMap.get(fact.sourceRef);
  if (!source) {
    return false;
  }

  if (source.freshnessState === "expired_blocked" || source.freshnessState === "revoked" || source.freshnessState === "superseded") {
    return false;
  }

  return source.sourceGrade !== "L5_UNVERIFIED";
}

function bindEmergencyContacts(facts, sourceRegistryMap, nextId) {
  return facts
    .filter((fact) => fact.factType === "national_emergency_contact" && isFactBindable(fact, sourceRegistryMap))
    .map((fact) => ({
      factBindingId: nextId("fb"),
      factType: "emergency_contact",
      value: fact.value,
      sourceRef: fact.sourceRef,
      effectiveScope: fact.effectiveScope,
      traceRef: {
        traceId: nextId("trace"),
        traceType: "fact",
        sourceId: fact.factId,
        sourceModule: "fact_resolver",
        targetPath: "extension.factContext.factBindings",
        summary: `已绑定事实 ${fact.factId}`
      }
    }));
}

function bindNationalPolicyFallbacks(facts, sourceRegistryMap, nextId) {
  return facts
    .filter((fact) => fact.factType === "national_policy_anchor" && isFactBindable(fact, sourceRegistryMap))
    .map((fact) => ({
      factBindingId: nextId("fb"),
      factType: "regional_policy_anchor",
      value: fact.value,
      sourceRef: fact.sourceRef,
      effectiveScope: fact.effectiveScope,
      traceRef: {
        traceId: nextId("trace"),
        traceType: "fact",
        sourceId: fact.factId,
        sourceModule: "fact_resolver",
        targetPath: "extension.factContext.factBindings",
        summary: `以国家级政策锚点兜底 ${fact.factId}`
      }
    }));
}

function mergeTimeSourceRegistry(timeFactSource, dynamicFactPack) {
  const merged = new Map();

  for (const source of timeFactSource?.sourceRegistry || []) {
    merged.set(source.sourceId, source);
  }

  for (const source of dynamicFactPack?.sourceRegistry || []) {
    if (!merged.has(source.sourceId)) {
      merged.set(source.sourceId, source);
    }
  }

  return merged;
}

function parseDurationToMs(duration) {
  if (!duration || typeof duration !== "string") {
    return null;
  }

  const matched = duration.trim().match(/^(\d+)\s*(m|h|d)$/i);
  if (!matched) {
    return null;
  }

  const value = Number(matched[1]);
  const unit = matched[2].toLowerCase();
  const unitMap = {
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000
  };

  return value * unitMap[unit];
}

function matchesRegionSelector(selector, region) {
  if (!selector) {
    return true;
  }
  if (selector.countryCode && selector.countryCode !== region.countryCode) {
    return false;
  }
  if (selector.provinceCode && selector.provinceCode !== region.provinceCode) {
    return false;
  }
  if (selector.cityCode && selector.cityCode !== region.cityCode) {
    return false;
  }
  if (selector.districtCode && selector.districtCode !== region.districtCode) {
    return false;
  }
  return true;
}

function isWithinWindow(requestTime, timeFact) {
  const current = new Date(requestTime).getTime();
  const from = timeFact.effectiveFrom ? new Date(timeFact.effectiveFrom).getTime() : null;
  const to = timeFact.effectiveTo ? new Date(timeFact.effectiveTo).getTime() : null;

  if (from !== null && current < from) {
    return false;
  }
  if (to !== null && current > to) {
    return false;
  }
  return true;
}

function hasFreshVerification(requestTime, timeFact) {
  const freshnessWindowMs = parseDurationToMs(timeFact.freshnessWindow);
  if (!freshnessWindowMs || !timeFact.lastVerifiedAt) {
    return true;
  }

  const referenceMs = new Date(requestTime).getTime();
  const lastVerifiedMs = new Date(timeFact.lastVerifiedAt).getTime();

  if (!Number.isFinite(referenceMs) || !Number.isFinite(lastVerifiedMs)) {
    return true;
  }

  return lastVerifiedMs + freshnessWindowMs >= referenceMs;
}

function shouldMatchTimeFact(timeFact, extension) {
  if (timeFact.scenarioScope && !timeFact.scenarioScope.includes(extension.scenario.primary)) {
    return false;
  }
  if (timeFact.timeModeScope && !timeFact.timeModeScope.includes(extension.timeContext.timeMode)) {
    return false;
  }
  if (!matchesRegionSelector(timeFact.regionSelector, extension.region)) {
    return false;
  }
  if (timeFact.warningTags && timeFact.warningTags.length > 0) {
    return timeFact.warningTags.some((tag) => extension.timeContext.warningTags.includes(tag));
  }
  return true;
}

function buildDefaultFallbackPolicy() {
  return {
    onMissing: "downgrade_to_static_notice",
    onStale: "omit_dynamic_claim",
    onConflicted: "request_human_review",
    onPendingReview: "request_human_review"
  };
}

function mapObservedStatusToFreshnessStatus(verificationResult, fallbackPolicy, currentStatus) {
  if (!verificationResult) {
    return currentStatus;
  }

  if (verificationResult.observedStatus === "active") {
    return "verified_current";
  }
  if (verificationResult.observedStatus === "expired") {
    return "stale";
  }
  if (verificationResult.observedStatus === "missing") {
    return "missing";
  }
  if (verificationResult.observedStatus === "conflicted") {
    return "conflicted";
  }
  if (verificationResult.observedStatus === "pending_review") {
    return "pending_review";
  }

  if (!verificationResult.performed && currentStatus === "verified_current") {
    return fallbackPolicy.onPendingReview === "block_render" ? "conflicted" : "pending_review";
  }

  return currentStatus;
}

function mergeVerificationIntoTimeFact(timeFact, verificationResult) {
  if (!verificationResult) {
    return timeFact;
  }

  const fallbackPolicy = timeFact.fallbackPolicy || buildDefaultFallbackPolicy();
  const nextStatus = mapObservedStatusToFreshnessStatus(
    verificationResult,
    fallbackPolicy,
    timeFact.freshnessStatus || "missing"
  );

  return {
    ...timeFact,
    value: verificationResult.value
      ? {
        ...(timeFact.value || {}),
        ...verificationResult.value
      }
      : timeFact.value,
    freshnessStatus: nextStatus,
    effectiveFrom: verificationResult.observedEffectiveFrom || timeFact.effectiveFrom || null,
    effectiveTo: verificationResult.observedEffectiveTo || timeFact.effectiveTo || null,
    lastVerifiedAt: verificationResult.checkedAt || timeFact.lastVerifiedAt || null,
    networkCheck: {
      ...(timeFact.networkCheck || {}),
      performed: verificationResult.performed,
      checkedAt: verificationResult.checkedAt || timeFact.networkCheck?.checkedAt || null,
      sourceUrl: verificationResult.sourceUrl || null,
      matched: verificationResult.matched,
      reasonCode: verificationResult.reasonCode,
      observedEffectiveFrom: verificationResult.observedEffectiveFrom || null,
      observedEffectiveTo: verificationResult.observedEffectiveTo || null,
      observedStatus: verificationResult.observedStatus,
      sourceMode: verificationResult.sourceMode || null,
      sourceState: verificationResult.sourceState || null,
      failureCategory: verificationResult.failureCategory || null,
      providerAttempt: verificationResult.providerAttempt || null,
      fallbackAttempt: verificationResult.fallbackAttempt || null
    },
    networkVerification: verificationResult
  };
}

function resolveFreshnessStatus(timeFact, extension) {
  let freshnessStatus = timeFact.freshnessStatus || "missing";

  if (freshnessStatus === "verified_current") {
    const networkCheck = timeFact.networkCheck || {};
    if (networkCheck.required && !networkCheck.performed) {
      return "pending_review";
    }

    if (!isWithinWindow(extension.timeContext.requestTime, timeFact) || !hasFreshVerification(extension.timeContext.requestTime, timeFact)) {
      return "stale";
    }
  }

  return freshnessStatus;
}

function buildResolvedTimeFact(timeFact, sourceRegistryMap, extension, nextId) {
  const sourceId = timeFact.sourceId || timeFact.sourceRef || timeFact.sourceRefs?.[0] || null;
  const sourceRefs = timeFact.sourceRefs || (sourceId ? [sourceId] : []);
  const source = sourceId ? sourceRegistryMap.get(sourceId) : null;
  const freshnessStatus = resolveFreshnessStatus(timeFact, extension);

  return {
    timeFactId: timeFact.timeFactId,
    factType: timeFact.factType,
    sourceId,
    regionScope: timeFact.regionScope,
    value: timeFact.value,
    freshnessStatus,
    sourceRefs,
    lastVerifiedAt: timeFact.lastVerifiedAt || null,
    effectiveFrom: timeFact.effectiveFrom || null,
    effectiveTo: timeFact.effectiveTo || null,
    freshnessWindow: timeFact.freshnessWindow || null,
    verificationMethod: timeFact.verificationMethod || "registry_only",
    networkCheck: timeFact.networkCheck || {
      required: false,
      performed: false,
      checkedAt: null
    },
    fallbackPolicy: timeFact.fallbackPolicy || buildDefaultFallbackPolicy(),
    sourceLevel: timeFact.sourceLevel || source?.sourceLevel || null,
    overreachKeywords: timeFact.overreachKeywords || [],
    traceRef: {
      traceId: nextId("trace"),
      traceType: "fact",
      sourceId: timeFact.timeFactId,
      sourceModule: "fact_resolver",
      targetPath: "extension.factContext.timeFacts",
      summary: `时间事实 ${timeFact.timeFactId} 状态为 ${freshnessStatus}`
    }
  };
}

function buildMissingTimeFact(tag, nextId) {
  return {
    timeFactId: `tf_missing_${tag}`,
    factType: "warning_status",
    sourceId: null,
    regionScope: "unknown",
    value: {
      label: tag,
      shortText: `未找到 ${tag} 对应的本地时间事实样例。`
    },
    freshnessStatus: "missing",
    sourceRefs: [],
    lastVerifiedAt: null,
    effectiveFrom: null,
    effectiveTo: null,
    freshnessWindow: null,
    verificationMethod: "registry_only",
    networkCheck: {
      required: true,
      performed: false,
      checkedAt: null
    },
    fallbackPolicy: {
      onMissing: "downgrade_to_static_notice",
      onStale: "omit_dynamic_claim",
      onConflicted: "request_human_review",
      onPendingReview: "request_human_review"
    },
    sourceLevel: null,
    overreachKeywords: [`${tag.replace(/_candidate$/, "")}已发布`, "预警已发布"],
    traceRef: {
      traceId: nextId("trace"),
      traceType: "fact",
      sourceId: `missing:${tag}`,
      sourceModule: "fact_resolver",
      targetPath: "extension.factContext.timeFacts",
      summary: `时间事实样例缺失：${tag}`
    }
  };
}

function buildDistrictTraceRef(nextId, factId, summary) {
  return {
    traceId: nextId("trace"),
    traceType: "fact",
    sourceId: factId,
    sourceModule: "fact_resolver",
    targetPath: "extension.factContext.districtFactContext",
    summary
  };
}

function buildRetiredRegionalFactContext(extension, nextId, layerType) {
  const runtimeStatus = extension.policyContext?.legacyLocalityRuntimeStatus || {};
  const targetPath = layerType === "city"
    ? "extension.factContext.cityFactContext"
    : "extension.factContext.districtFactContext";
  const traceRef = {
    ...buildDistrictTraceRef(
      nextId,
      `retired_${layerType}_locality_pack`,
      `${layerType === "city" ? "城市层" : "区县层"}旧属地包已退出生成链，只保留非权威诊断。`
    ),
    targetPath
  };

  return {
    schemaVersion: RETIRED_LOCALITY_FACT_CONTEXT_VERSION,
    active: false,
    layerType,
    trustedForRuntime: false,
    participatesInGeneration: false,
    status: runtimeStatus.status || "retired_from_generation_chain",
    authoritySource: runtimeStatus.authoritySource || "compiled_scene_bundle_policy",
    supersededBy: runtimeStatus.supersededBy || "scene-bundle-locality-overlay.v1.json",
    retirementReason: runtimeStatus.reason || "old_locality_pack_retired",
    matchedFacts: [],
    preferredSignals: [],
    expressionCandidateSignals: [],
    helperOnlySignals: [],
    forbiddenInferences: [],
    forbiddenDownscopeRefs: [],
    traceRefs: [traceRef]
  };
}

async function resolveTimeFacts({
  extension,
  timeFactSource,
  dynamicFactPack,
  dynamicFactDetector,
  timeFactNetworkVerifier,
  factQueryPlan,
  nextId,
  missingFacts,
  clarificationNeeds
}) {
  const sourceRegistryMap = mergeTimeSourceRegistry(timeFactSource, dynamicFactPack);
  const registryTimeFacts = Array.isArray(timeFactSource.timeFacts) ? timeFactSource.timeFacts : [];
  const requestedFactTypes = Array.isArray(factQueryPlan?.requestedFactTypes) ? factQueryPlan.requestedFactTypes : [];
  const shouldResolveAll = requestedFactTypes.length === 0;
  const matched = [];
  const registryMatches = registryTimeFacts.filter((item) => {
    if (!shouldMatchTimeFact(item, extension)) {
      return false;
    }

    if (shouldResolveAll) {
      return true;
    }

    return requestedFactTypes.includes(item.factType);
  });
  const detectedCandidates = dynamicFactDetector
    ? dynamicFactDetector.detectCandidates({
      extension,
      factQueryPlan,
      dynamicFactPack,
      existingTimeFacts: registryMatches
    }).candidates || []
    : [];
  const candidatePool = [...registryMatches, ...detectedCandidates];

  for (const timeFact of candidatePool) {
    let verifiedTimeFact = {
      ...timeFact,
      fallbackPolicy: timeFact.fallbackPolicy || buildDefaultFallbackPolicy()
    };

    if (timeFactNetworkVerifier && verifiedTimeFact.networkCheck?.required) {
      const verificationResult = await timeFactNetworkVerifier.verifyTimeFact({
        timeFact: verifiedTimeFact,
        sourceRegistryMap,
        requestTime: extension.timeContext.requestTime,
        region: extension.region,
        regionLabel: extension.region?.districtName || extension.region?.cityName || extension.region?.provinceName || null
      });
      verifiedTimeFact = mergeVerificationIntoTimeFact(verifiedTimeFact, verificationResult);
    }

    matched.push(buildResolvedTimeFact(verifiedTimeFact, sourceRegistryMap, extension, nextId));
  }

  const syntheticMissing = extension.timeContext.warningTags
    .filter(() => shouldResolveAll || requestedFactTypes.includes("warning_status"))
    .filter((tag) => !candidatePool.some((item) => (item.warningTags || []).includes(tag) && shouldMatchTimeFact(item, extension)))
    .map((tag) => buildMissingTimeFact(tag, nextId));

  const timeFacts = [...matched, ...syntheticMissing];

  for (const timeFact of timeFacts) {
    if (["stale", "missing", "conflicted", "pending_review"].includes(timeFact.freshnessStatus)) {
      missingFacts.push(
        buildMissingFact(
          nextId,
          "time_fact",
          `time_fact_${timeFact.freshnessStatus}`,
          `时间事实 ${timeFact.timeFactId} 当前状态为 ${timeFact.freshnessStatus}。`,
          false
        )
      );
    }
  }

  if (
    extension.timeContext.timeMode === "warning_driven"
    && !timeFacts.some((item) => item.factType === "warning_status" && item.freshnessStatus === "verified_current")
  ) {
    const warningTraceRef = {
      traceId: nextId("trace"),
      traceType: "fact",
      sourceId: "warning_status",
      sourceModule: "fact_resolver",
      targetPath: "extension.factContext.timeFacts",
      summary: "当前 warning_driven 请求尚无已核验的预警类动态事实。"
    };

    clarificationNeeds.push(
      buildClarification(
        nextId,
        "timeContext.warningTags",
        "missing_fact_anchor",
        "当前请求为预警驱动模式，但本地时间事实尚未核验 warningTags，请保守降级或等待后续联网核验。",
        warningTraceRef,
        false
      )
    );
  }

  return timeFacts;
}

async function resolveFacts({
  sessionId,
  extension,
  factSource,
  timeFactSource,
  dynamicFactPack,
  dynamicFactDetector,
  timeFactNetworkVerifier,
  factQueryPlan,
  nextId
}) {
  const input = {
    schemaVersion: FACT_INPUT_SCHEMA_VERSION,
    sessionId,
    requiredFactTypes: ["emergency_contact", "regional_policy_anchor", "authority_name"],
    scenario: {
      primary: extension.scenario.primary
    },
    audience: {
      primaryGroup: extension.audience.primaryGroup
    },
    region: {
      countryCode: extension.region.countryCode,
      provinceCode: extension.region.provinceCode,
      cityCode: extension.region.cityCode,
      districtCode: extension.region.districtCode,
      streetCode: extension.region.streetCode,
      campusCode: extension.region.campusCode,
      regionPrecision: extension.region.regionPrecision
    },
    timeContext: {
      requestTime: extension.timeContext.requestTime,
      timeMode: extension.timeContext.timeMode,
      timezone: extension.timeContext.timezone,
      warningTags: extension.timeContext.warningTags
    },
    factQueryPlan: factQueryPlan || {
      requestedFactTypes: [],
      queryRequests: []
    }
  };

  const sourceRegistryMap = toSourceRegistryMap(factSource);
  const factBindings = [];
  const clarificationNeeds = [];
  const missingFacts = [];

  const emergencyContacts = bindEmergencyContacts(factSource.facts, sourceRegistryMap, nextId);
  factBindings.push(...emergencyContacts);

  const policyFallbacks = bindNationalPolicyFallbacks(factSource.facts, sourceRegistryMap, nextId);
  factBindings.push(...policyFallbacks);

  const authorityTraceRef = {
    traceId: nextId("trace"),
    traceType: "fact",
    sourceId: "regional_authority_name",
    sourceModule: "fact_resolver",
    targetPath: "extension.factContext.missingFacts",
    summary: "地方主管部门名称当前无已核验绑定。"
  };

  missingFacts.push(
    buildMissingFact(
      nextId,
      "authority_name",
      "missing_regional_authority",
      "当前最小事实样例未提供已核验的地方主管部门正式名称。",
      false
    )
  );

  clarificationNeeds.push(
    buildClarification(
      nextId,
      "region.provinceCode",
      "missing_fact_anchor",
      "如需绑定地方主管部门或属地政策，请补充省份并接入后续已核验属地事实源。",
      authorityTraceRef
    )
  );

  if (extension.audience.specialConsiderations.includes("requires_local_emergency_anchor") && !extension.region.provinceCode) {
    const localTraceRef = {
      traceId: nextId("trace"),
      traceType: "fact",
      sourceId: "regional_public_contact",
      sourceModule: "fact_resolver",
      targetPath: "extension.factContext.clarificationNeeds",
      summary: "本地化公开联系方式需要更细地区事实。"
    };

    missingFacts.push(
      buildMissingFact(
        nextId,
        "regional_policy_anchor",
        "missing_region_detail",
        "调用方要求本地化提醒，但当前地区信息不足以绑定属地事实。",
        false
      )
    );

    clarificationNeeds.push(
      buildClarification(
        nextId,
        "region.provinceCode",
        "missing_region_detail",
        "如需属地化提醒，请补充至少省份信息。",
        localTraceRef
      )
    );
  }

  const timeFacts = await resolveTimeFacts({
    extension,
    timeFactSource,
    dynamicFactPack,
    dynamicFactDetector,
    timeFactNetworkVerifier,
    factQueryPlan,
    nextId,
    missingFacts,
    clarificationNeeds
  });
  const cityFactContext = buildRetiredRegionalFactContext(extension, nextId, "city");
  const districtFactContext = buildRetiredRegionalFactContext(extension, nextId, "district");

  const overallState = missingFacts.length > 0 ? "partial" : "resolved";

  return {
    input,
    output: {
      schemaVersion: FACT_OUTPUT_SCHEMA_VERSION,
      sessionId,
      summary: {
        overallState,
        boundFactCount: factBindings.length,
        missingFactCount: missingFacts.length,
        needsClarification: clarificationNeeds.length > 0
      },
      factBindings,
      missingFacts,
      clarificationNeeds,
      timeFacts,
      cityFactContext,
      districtFactContext
    }
  };
}

module.exports = {
  resolveFacts
};
