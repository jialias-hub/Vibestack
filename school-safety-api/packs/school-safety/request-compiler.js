"use strict";

const {
  compileSchoolPackRequestArtifacts
} = require("../../modules/dpf/school-pack-request-artifacts");
const {
  buildSchoolPackInputEnvelope,
  canAdaptSchoolFrontendInput,
  getSchoolPackInput,
  normalizeSchoolRecommendationInput
} = require("./request-adapter");
const {
  buildSchoolLightweightFirstDraftPromptCandidate,
  getSchoolLightweightFirstDraftPromptPolicy
} = require("./request-strategies/lightweight-first-draft-prompt-policy");

const COMPILED_CONTEXT_SCHEMA_VERSION = "school_safety_pack_request_compiled_context_v1";
const THEME_RECOMMENDATION_PLAN_SCHEMA_VERSION = "school_safety_theme_recommendation_plan_v1";
const GENERATION_PLAN_SCHEMA_VERSION = "school_safety_generation_plan_v1";
const SCENE_BUNDLE_CONTEXT_SCHEMA_VERSION = "school_safety_scene_bundle_context_v1";
const COMPILED_GENERATION_TASK_PLAN_SCHEMA_VERSION = "school_safety_compiled_generation_task_v1";

function isObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function compactObject(value) {
  return Object.fromEntries(
    Object.entries(value || {}).filter(([, item]) => {
      if (item === null || item === undefined) {
        return false;
      }
      if (Array.isArray(item)) {
        return item.length > 0;
      }
      if (typeof item === "string") {
        return item.length > 0;
      }
      if (typeof item === "object") {
        return Object.keys(item).length > 0;
      }
      return true;
    })
  );
}

function normalizeText(value) {
  return String(value || "").trim();
}

function canCompileFromNormalizedSchoolInput(input) {
  return Boolean(
    isObject(input?.schoolContext)
    || isObject(input?.timeContext)
    || isObject(input?.frontendPromptFields)
    || isObject(input?.regionContext)
  );
}

function getCompiledSchoolRequestArtifacts(input, options = {}) {
  const schoolInput = getSchoolPackInput(input);
  if (isObject(schoolInput?.compiledRequestArtifacts)) {
    return schoolInput.compiledRequestArtifacts;
  }
  if (isObject(options?.compiledRequestArtifacts)) {
    return options.compiledRequestArtifacts;
  }
  return compileSchoolPackRequestArtifacts(options);
}

function getCompiledSchoolRequestContext(input) {
  const schoolInput = getSchoolPackInput(input);
  if (isObject(schoolInput?.compiledRequestContext)) {
    return schoolInput.compiledRequestContext;
  }
  return null;
}

function attachCompiledSchoolRequestContext(input, compiledRequestContext) {
  if (!compiledRequestContext) {
    return input;
  }

  const envelopedInput = buildSchoolPackInputEnvelope(input);
  const schoolInput = getSchoolPackInput(envelopedInput) || {};

  return {
    ...envelopedInput,
    packInput: {
      ...(isObject(envelopedInput?.packInput) ? envelopedInput.packInput : {}),
      school: {
        ...schoolInput,
        compiledRequestContext
      }
    }
  };
}

function resolveStructuredFrontendFieldValue(input, adaptedInput, fieldKey) {
  if (adaptedInput?.frontendPromptFields?.[fieldKey] != null) {
    return adaptedInput.frontendPromptFields[fieldKey];
  }
  if (input?.frontendPromptFields?.[fieldKey] != null) {
    return input.frontendPromptFields[fieldKey];
  }
  if (input?.[fieldKey] != null) {
    return input[fieldKey];
  }
  return null;
}

function buildStructuredFieldEvidenceTerms({ tagCount, contentLength, currentTimeTag, scene }) {
  return unique([
    Number.isFinite(tagCount) ? `tag_count:${tagCount}` : null,
    Number.isFinite(contentLength) ? `content_length:${contentLength}` : null,
    currentTimeTag ? `time_tag:${currentTimeTag}` : null,
    scene ? `scene:${scene}` : null
  ]);
}

function normalizeGenerationTaskExpression(value) {
  return normalizeText(value || "");
}

const DISMISSAL_ACTION_POINT_EXPRESSION_HINTS = {
  "traffic_safety.road_crossing_boundary": {
    coreMeaning: "过马路要走斑马线，不能抢行或横穿",
    sceneRole: "road_crossing_moment",
    oralRenderingHint: "走到路口时先停一停、看清楚再过",
    sceneFit: ["dismissal_route"]
  },
  "traffic_safety.no_chasing_on_route": {
    coreMeaning: "放学路上不要追跑打闹或扎堆",
    sceneRole: "dismissal_route_order",
    oralRenderingHint: "放学路上脚步稳一点，别追跑、别打闹",
    sceneFit: ["dismissal_route"]
  },
  "traffic_safety.vehicle_blind_spot": {
    coreMeaning: "经过车辆旁边要慢一点并远离盲区",
    sceneRole: "vehicle_nearby_boundary",
    oralRenderingHint: "经过车边时离远一点，别在车旁停留",
    sceneFit: ["dismissal_route", "school_gate"]
  },
  "traffic_safety.pickup_route_order": {
    coreMeaning: "按约定接送点或路线走，不在校门口拥挤乱跑",
    sceneRole: "pickup_route_order",
    oralRenderingHint: "到了接送点按约定路线走，别在校门口乱跑",
    sceneFit: ["dismissal_route", "school_gate"]
  },
  "anti_drowning.no_private_water": {
    coreMeaning: "不要私自到水边玩耍或靠近危险水域",
    sceneRole: "waterside_boundary",
    oralRenderingHint: "看到水边先离远一点，不自己靠过去玩",
    sceneFit: ["dismissal_route", "waterside_route"]
  },
  "anti_drowning.seek_help_first": {
    coreMeaning: "遇到同伴涉水危险先呼救找大人，不盲目施救",
    sceneRole: "seek_help_moment",
    oralRenderingHint: "发现危险先喊老师或大人帮忙，别自己下水",
    sceneFit: ["dismissal_route", "waterside_route"]
  },
  "extreme_weather_general_safety.commute_adjustment": {
    coreMeaning: "天气不好时上下学路上慢行，避开积水和低洼处",
    sceneRole: "weather_commute_adjustment",
    oralRenderingHint: "遇到雨天或积水，脚步放慢一点，绕开低洼处",
    sceneFit: ["dismissal_route", "school_gate"]
  }
};

function buildGenerationTaskActionExpressionMetadata(pointId, canonicalExpression) {
  const normalizedPointId = normalizeText(pointId);
  const exact = DISMISSAL_ACTION_POINT_EXPRESSION_HINTS[normalizedPointId] || null;
  if (exact) {
    return exact;
  }
  if (normalizedPointId.endsWith(".weather_context_action")) {
    return {
      coreMeaning: "放学路上遇到天气变化时要慢行避让，不追跑不扎堆",
      sceneRole: "weather_commute_adjustment",
      oralRenderingHint: "天气不好时，放学路上慢一点，避开积水和视线不清的地方",
      sceneFit: ["dismissal_route", "school_gate"]
    };
  }
  if (normalizedPointId.endsWith(".locality_context_action")) {
    return {
      coreMeaning: "经过临水、低洼或人多路段时慢行，不追跑不扎堆",
      sceneRole: "route_risk_background",
      oralRenderingHint: "如果放学路上经过水边、低洼处或人多的路口，脚步放慢一点，别追跑、别扎堆",
      sceneFit: ["dismissal_route"]
    };
  }
  return {
    coreMeaning: canonicalExpression || null,
    sceneRole: "compiled_action_point",
    oralRenderingHint: canonicalExpression || null,
    sceneFit: ["dismissal_route"]
  };
}

function buildGenerationTaskActionEntry(base = {}) {
  const canonicalExpression = normalizeGenerationTaskExpression(
    base.canonicalExpression || base.canonicalText || base.text || base.compressedText
  ) || null;
  const metadata = buildGenerationTaskActionExpressionMetadata(base.pointId, canonicalExpression);
  const expression = normalizeGenerationTaskExpression(
    base.expression || metadata.oralRenderingHint || base.text || base.compressedText
  ) || null;

  return compactObject({
    ...base,
    coreMeaning: normalizeGenerationTaskExpression(base.coreMeaning || metadata.coreMeaning) || null,
    canonicalExpression,
    sceneRole: base.sceneRole || metadata.sceneRole || null,
    oralRenderingHint: normalizeGenerationTaskExpression(base.oralRenderingHint || metadata.oralRenderingHint) || null,
    sceneFit: Array.isArray(base.sceneFit)
      ? base.sceneFit.slice()
      : (Array.isArray(metadata.sceneFit) ? metadata.sceneFit.slice() : []),
    expression,
    text: normalizeGenerationTaskExpression(base.text || expression) || null
  });
}

function normalizeRegionLabel(value) {
  return normalizeText(value).replace(/\s+/g, "");
}

function getNumericField(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function resolveFrontendContentLength(input, adaptedInput) {
  const directValue = getNumericField(resolveStructuredFrontendFieldValue(input, adaptedInput, "contentLength"));
  if (Number.isFinite(directValue)) {
    return directValue;
  }
  return getNumericField(resolveStructuredFrontendFieldValue(input, adaptedInput, "contentLenth"));
}

function inferGradeGroup(gradeDetail, schoolStage) {
  if (schoolStage === "middle") {
    return "middle";
  }

  switch (gradeDetail) {
    case "grade_1":
    case "grade_2":
      return "primary_lower";
    case "grade_3":
    case "grade_4":
      return "primary_middle";
    case "grade_5":
    case "grade_6":
      return "primary_upper";
    case "grade_7":
    case "grade_8":
    case "grade_9":
      return "middle";
    default:
      return schoolStage === "primary" ? "primary_middle" : "unknown";
  }
}

function inferCompiledGradeBand(gradeDetail, schoolStage) {
  if (schoolStage === "kindergarten") {
    return "kindergarten";
  }
  if (schoolStage === "middle") {
    return "junior_secondary";
  }
  if (schoolStage === "high") {
    return "senior_secondary";
  }

  switch (gradeDetail) {
    case "grade_1":
    case "grade_2":
      return "primary_low";
    case "grade_3":
    case "grade_4":
    case "grade_5":
    case "grade_6":
      return "primary_high";
    case "grade_7":
    case "grade_8":
    case "grade_9":
      return "junior_secondary";
    default:
      return schoolStage === "primary" ? "primary_low" : "unknown";
  }
}

function pushThemeBoost(scoreMap, themes, weight) {
  for (const theme of themes || []) {
    if (!theme) {
      continue;
    }
    scoreMap[theme] = Number(scoreMap[theme] || 0) + Number(weight || 0);
  }
}

function clampInteger(value, min, max, fallback) {
  const number = Number(value);
  const normalizedFallback = Number.isFinite(Number(fallback)) ? Math.floor(Number(fallback)) : min;
  const integer = Number.isFinite(number) ? Math.floor(number) : normalizedFallback;
  return Math.min(max, Math.max(min, integer));
}

function getCompiledPackKindPolicy(compiledArtifacts, resolvedPackKind) {
  return compiledArtifacts?.compiledPackKindPolicy?.[resolvedPackKind] || null;
}

function getCompiledPrimaryScenePolicy(compiledArtifacts, resolvedPackKind) {
  return compiledArtifacts?.compiledPrimaryScenePolicy?.[resolvedPackKind] || null;
}

function getPackKindThemeBounds(packKindPolicy) {
  const min = Number(packKindPolicy?.themeCount?.min || 1);
  const max = Number(packKindPolicy?.themeCount?.max || min);
  return {
    min: Number.isFinite(min) && min > 0 ? min : 1,
    max: Number.isFinite(max) && max > 0 ? max : 1
  };
}

function getTagCountSemanticMeaning(compiledArtifacts, resolvedPackKind) {
  return getCompiledPackKindPolicy(compiledArtifacts, resolvedPackKind)
    ?.tagCountInterpretation
    ?.semanticMeaning
    || "theme_count";
}

function resolveRequested1530Counts(compiledArtifacts, resolvedPackKind, rawTagCount) {
  const packKindPolicy = getCompiledPackKindPolicy(compiledArtifacts, resolvedPackKind);
  const { min: themeMin, max: themeMax } = getPackKindThemeBounds(packKindPolicy);
  const semanticMeaning = getTagCountSemanticMeaning(compiledArtifacts, resolvedPackKind);
  const actionPointCap = getNumericField(packKindPolicy?.maxCoreActionPoints) ?? themeMax;

  if (semanticMeaning === "action_point_count") {
    return {
      tagCountSemanticMeaning: semanticMeaning,
      requestedThemeCount: themeMin,
      requestedActionPointCount: clampInteger(rawTagCount, 1, actionPointCap, actionPointCap),
      requestedThemeModuleCount: themeMin
    };
  }

  if (semanticMeaning === "theme_module_count") {
    const requestedThemeModuleCount = clampInteger(rawTagCount, themeMin, themeMax, themeMax);
    return {
      tagCountSemanticMeaning: semanticMeaning,
      requestedThemeCount: requestedThemeModuleCount,
      requestedActionPointCount: Math.min(actionPointCap, requestedThemeModuleCount),
      requestedThemeModuleCount
    };
  }

  const requestedThemeCount = clampInteger(rawTagCount, themeMin, themeMax, themeMax);
  return {
    tagCountSemanticMeaning: semanticMeaning,
    requestedThemeCount,
    requestedActionPointCount: Math.min(actionPointCap, requestedThemeCount),
    requestedThemeModuleCount: requestedThemeCount
  };
}

function getPolicyNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function getDefaultThemeCount(policy, resolvedPackKind) {
  return getPolicyNumber(policy?.defaultThemeCountByPackKind?.[resolvedPackKind], 3);
}

function getDefaultContentLength(policy, resolvedPackKind) {
  return getPolicyNumber(policy?.defaultContentLengthByPackKind?.[resolvedPackKind], 200);
}

function getPerThemeSentenceRange(policy, resolvedPackKind) {
  const range = policy?.perThemeSentenceRangeByPackKind?.[resolvedPackKind];
  if (!Array.isArray(range) || range.length === 0) {
    return [1, 2];
  }
  const min = getPolicyNumber(range[0], 1);
  const max = getPolicyNumber(range[1] ?? range[0], min);
  return [Math.max(1, min), Math.max(Math.max(1, min), max)];
}

function resolveEffectiveContentLength({ rawContentLength, packKindPolicy, fallbackPolicy, resolvedPackKind }) {
  const targetWordCount = getPolicyNumber(packKindPolicy?.targetWordCount, getDefaultContentLength(fallbackPolicy, resolvedPackKind));
  const maxWordCount = getNumericField(packKindPolicy?.maxWordCount);
  const provided = getNumericField(rawContentLength);
  const base = provided === null ? targetWordCount : Math.max(provided, targetWordCount);
  return maxWordCount === null ? base : Math.min(base, maxWordCount);
}

function buildGenerationPlan(input, adaptedInput, options, contextSeed = {}) {
  const existingCompiled = getCompiledSchoolRequestContext(input);
  if (isObject(existingCompiled?.generationPlan)) {
    return existingCompiled.generationPlan;
  }

  const compiledArtifacts = getCompiledSchoolRequestArtifacts(input, options);
  const policy = compiledArtifacts?.generationPlanPolicy || {};
  const resolvedPackKind = contextSeed?.businessPromptTemplateSelection?.requestedPackKind
    || contextSeed?.time?.packKindHint
    || null;
  if (!resolvedPackKind) {
    return null;
  }

  const packKindPolicy = getCompiledPackKindPolicy(compiledArtifacts, resolvedPackKind);
  const primaryScenePolicy = getCompiledPrimaryScenePolicy(compiledArtifacts, resolvedPackKind);
  const rawTagCount = getNumericField(resolveStructuredFrontendFieldValue(input, adaptedInput, "tagCount"));
  const requestedCounts = resolveRequested1530Counts(compiledArtifacts, resolvedPackKind, rawTagCount);
  const defaultThemeCount = getNumericField(packKindPolicy?.themeCount?.max) ?? getDefaultThemeCount(policy, resolvedPackKind);
  const requestedThemeCount = requestedCounts.requestedThemeCount;
  const extraThemeCount = Math.max(0, requestedThemeCount - defaultThemeCount);
  const rawContentLength = resolveFrontendContentLength(input, adaptedInput);
  const defaultContentLength = getNumericField(packKindPolicy?.targetWordCount) ?? getDefaultContentLength(policy, resolvedPackKind);
  const contentLengthStep = getPolicyNumber(policy.contentLengthStepPerExtraTheme, 100);
  const derivedMinimumContentLength = defaultContentLength + extraThemeCount * contentLengthStep;
  const effectiveContentLength = resolveEffectiveContentLength({
    rawContentLength,
    packKindPolicy,
    fallbackPolicy: policy,
    resolvedPackKind
  });
  const [minSentencesPerTheme, maxSentencesPerTheme] = getPerThemeSentenceRange(policy, resolvedPackKind);
  const endingSummarySentenceCount = getPolicyNumber(
    policy?.endingSummarySentenceCountByPackKind?.[resolvedPackKind],
    1
  );
  const themeBodyBudget = Math.max(20, effectiveContentLength - endingSummarySentenceCount * 24 - 20);
  const perThemeContentLength = Math.max(18, Math.floor(themeBodyBudget / Math.max(1, requestedThemeCount)));

  return {
    schemaVersion: GENERATION_PLAN_SCHEMA_VERSION,
    packKind: resolvedPackKind,
    requestedThemeCount,
    requestedActionPointCount: requestedCounts.requestedActionPointCount,
    requestedThemeModuleCount: requestedCounts.requestedThemeModuleCount,
    tagCountSemanticMeaning: requestedCounts.tagCountSemanticMeaning,
    defaultThemeCount,
    extraThemeCount,
    defaultContentLength,
    providedContentLength: Number.isFinite(rawContentLength) ? Math.floor(rawContentLength) : null,
    derivedMinimumContentLength,
    effectiveContentLength,
    contentLengthStepPerExtraTheme: contentLengthStep,
    perThemeContentLength,
    displayMode: requestedCounts.tagCountSemanticMeaning === "action_point_count"
      ? "single_scene_actions"
      : (policy?.displayModeByPackKind?.[resolvedPackKind] || "ordered_blocks"),
    minSentencesPerTheme,
    maxSentencesPerTheme,
    endingSummarySentenceCount,
    primarySceneMode: primaryScenePolicy?.primarySceneMode || null,
    requiredStructureModules: Array.isArray(packKindPolicy?.requiredModules) ? packKindPolicy.requiredModules.slice() : [],
    optionalStructureModules: Array.isArray(packKindPolicy?.optionalModules) ? packKindPolicy.optionalModules.slice() : [],
    structureContract: Array.isArray(packKindPolicy?.structureContract) ? packKindPolicy.structureContract.slice() : [],
    toneContract: Array.isArray(packKindPolicy?.toneContract) ? packKindPolicy.toneContract.slice() : [],
    homeSchoolBoundary: Array.isArray(packKindPolicy?.homeSchoolBoundary) ? packKindPolicy.homeSchoolBoundary.slice() : [],
    evidenceTerms: unique([
      `pack_kind:${resolvedPackKind}`,
      `requested_theme_count:${requestedThemeCount}`,
      requestedCounts.requestedActionPointCount ? `requested_action_point_count:${requestedCounts.requestedActionPointCount}` : null,
      requestedCounts.requestedThemeModuleCount ? `requested_theme_module_count:${requestedCounts.requestedThemeModuleCount}` : null,
      requestedCounts.tagCountSemanticMeaning ? `tag_count_semantic:${requestedCounts.tagCountSemanticMeaning}` : null,
      `effective_content_length:${effectiveContentLength}`,
      extraThemeCount > 0 ? `extra_theme_count:${extraThemeCount}` : null
    ])
  };
}

function buildThemeRecommendationPlan(input, adaptedInput, options, contextSeed = {}) {
  const existingCompiled = getCompiledSchoolRequestContext(input);
  if (isObject(existingCompiled?.themeRecommendationPlan)) {
    return existingCompiled.themeRecommendationPlan;
  }

  const compiledArtifacts = getCompiledSchoolRequestArtifacts(input, options);
  const policy = compiledArtifacts?.themeRecommendationPlanPolicy || {};
  const resolvedPackKind = contextSeed?.businessPromptTemplateSelection?.requestedPackKind
    || contextSeed?.time?.packKindHint
    || null;
  if (!resolvedPackKind) {
    return null;
  }

  const baseThemePool = Array.isArray(policy?.themePoolsByPackKind?.[resolvedPackKind])
    ? policy.themePoolsByPackKind[resolvedPackKind]
    : [];
  if (baseThemePool.length === 0) {
    return null;
  }

  const tagCount = getNumericField(resolveStructuredFrontendFieldValue(input, adaptedInput, "tagCount"));
  const contentLength = resolveFrontendContentLength(input, adaptedInput);
  const gradeGroup = inferGradeGroup(contextSeed?.audience?.gradeDetail, contextSeed?.audience?.schoolStage);
  const compiledGradeBand = inferCompiledGradeBand(contextSeed?.audience?.gradeDetail, contextSeed?.audience?.schoolStage);
  const timeSlot = contextSeed?.time?.timeSlot || null;
  const currentTimeTag = contextSeed?.time?.currentTimeTag || null;
  const resolvedRegion = contextSeed?.prepareAdmission?.resolvedRegion || {};
  const primaryScenePolicy = getCompiledPrimaryScenePolicy(compiledArtifacts, resolvedPackKind);
  const gradePolicy = compiledArtifacts?.compiledGradeAdaptationPolicy?.[compiledGradeBand] || null;
  const sceneText = normalizeText([
    contextSeed?.time?.scene,
    resolveStructuredFrontendFieldValue(input, adaptedInput, "scene"),
    resolveStructuredFrontendFieldValue(input, adaptedInput, "datetime"),
    input?.naturalRequest
  ].filter(Boolean).join(" "));

  const scoreMap = {};
  baseThemePool.forEach((theme, index) => {
    scoreMap[theme] = Math.max(1, baseThemePool.length - index);
  });

  pushThemeBoost(scoreMap, policy?.gradeGroupBoosts?.[gradeGroup], 20);
  pushThemeBoost(scoreMap, gradePolicy?.riskFocusThemeIds, 22);
  pushThemeBoost(scoreMap, policy?.timeSlotBoosts?.[timeSlot], 16);
  pushThemeBoost(scoreMap, policy?.currentTimeTagBoosts?.[currentTimeTag], 14);

  const hasResolvedRegion = Boolean(
    resolvedRegion?.provinceCode
    || resolvedRegion?.cityCode
    || resolvedRegion?.districtCode
  );
  if (hasResolvedRegion) {
    pushThemeBoost(
      scoreMap,
      policy?.regionPresenceBoostsByPackKind?.[resolvedPackKind]
        || policy?.regionPresenceBoostsByPackKind?.default,
      8
    );
  }

  for (const rule of policy?.sceneKeywordBoostRules || []) {
    if (!(rule?.includesAny || []).some((keyword) => sceneText.includes(keyword))) {
      continue;
    }
    pushThemeBoost(scoreMap, rule.themes, 24);
  }

  if (/(雷雨|暴雨|大风|台风|冰雹|强对流|预警)/.test(sceneText)) {
    pushThemeBoost(
      scoreMap,
      ["extreme_weather_general_safety"],
      resolvedPackKind === "dismissal_1m" ? 96 : 40
    );
  } else if (/(高温|闷热|积水|天气变化)/.test(sceneText)) {
    pushThemeBoost(scoreMap, ["extreme_weather_general_safety"], 12);
  }

  const desiredThemeCount = contextSeed?.generationPlan?.requestedThemeCount
    || resolveRequested1530Counts(compiledArtifacts, resolvedPackKind, tagCount).requestedThemeCount;
  const candidateThemePool = Object.entries(scoreMap)
    .sort((left, right) => {
      if (right[1] !== left[1]) {
        return right[1] - left[1];
      }
      return baseThemePool.indexOf(left[0]) - baseThemePool.indexOf(right[0]);
    })
    .map(([theme]) => theme)
    .slice(0, Math.max(desiredThemeCount, baseThemePool.length));

  return {
    schemaVersion: THEME_RECOMMENDATION_PLAN_SCHEMA_VERSION,
    desiredThemeCount,
    resolvedPackKind,
    gradeGroup,
    compiledGradeBand,
    primarySceneMode: primaryScenePolicy?.primarySceneMode || null,
    tagCountSemanticMeaning: contextSeed?.generationPlan?.tagCountSemanticMeaning || getTagCountSemanticMeaning(compiledArtifacts, resolvedPackKind),
    requestedActionPointCount: contextSeed?.generationPlan?.requestedActionPointCount || null,
    requestedThemeModuleCount: contextSeed?.generationPlan?.requestedThemeModuleCount || null,
    defaultPrimarySceneCandidates: candidateThemePool.slice(0, 4),
    candidateThemePool,
    evidenceTerms: unique([
      `pack_kind:${resolvedPackKind}`,
      Number.isFinite(tagCount) ? `tag_count:${tagCount}` : null,
      Number.isFinite(contentLength) ? `content_length:${contentLength}` : null,
      gradeGroup && gradeGroup !== "unknown" ? `grade_group:${gradeGroup}` : null,
      timeSlot ? `time_slot:${timeSlot}` : null,
      currentTimeTag ? `current_time_tag:${currentTimeTag}` : null,
      hasResolvedRegion ? `region_precision:${resolvedRegion.regionPrecision || "known"}` : null,
      sceneText ? `scene:${sceneText}` : null
    ])
  };
}

function resolveAudienceMode(compiledArtifacts, resolvedPackKind, audience) {
  const modes = compiledArtifacts?.compiledAudienceModePolicy || {};
  const targetAudience = audience?.targetAudience || "unknown";

  if (resolvedPackKind === "dismissal_1m") {
    return targetAudience === "parent" && modes.parent_group_sync
      ? "parent_group_sync"
      : "student_announcement";
  }
  if (targetAudience === "parent" && modes.student_action_parent_followup) {
    return "student_action_parent_followup";
  }
  return modes.student_announcement ? "student_announcement" : null;
}

function buildPackSelectionContext({ compiledArtifacts, packProfile, businessPromptTemplateSelection, generationPlan, themeRecommendationPlan, time, audience }) {
  const packKind = businessPromptTemplateSelection?.requestedPackKind || generationPlan?.packKind || null;
  const packKindPolicy = getCompiledPackKindPolicy(compiledArtifacts, packKind);
  return {
    selectedPack: compiledArtifacts?.packId || packProfile?.packId || "school-safety",
    packKind,
    riskPriority: null,
    dynamicSignals: unique([
      time?.currentTimeTag ? `current_time_tag:${time.currentTimeTag}` : null,
      time?.timeSlot ? `time_slot:${time.timeSlot}` : null
    ]),
    timeWindow: {
      executionWindow: packKindPolicy?.executionWindow || null,
      timeSlot: time?.timeSlot || null,
      currentTimeTag: time?.currentTimeTag || null,
      datetime: time?.datetime || null
    },
    audienceMode: resolveAudienceMode(compiledArtifacts, packKind, audience),
    defaultPrimarySceneCandidates: Array.isArray(themeRecommendationPlan?.defaultPrimarySceneCandidates)
      ? themeRecommendationPlan.defaultPrimarySceneCandidates.slice()
      : []
  };
}

function selectDraftCheckContract(compiledArtifacts, packKind, scenario = null) {
  const packContract = compiledArtifacts?.compiledDraftCheckPolicyMatrix?.contractsByPackKind?.[packKind] || null;
  if (!packContract) {
    return null;
  }
  const scenarioContract = scenario
    ? (packContract.scenarios?.[scenario] || packContract.scenarios?.default || null)
    : (packContract.scenarios?.default || Object.values(packContract.scenarios || {})[0] || null);
  if (!scenarioContract) {
    return null;
  }

  return {
    packKind,
    scenario: scenario || "default",
    contractSource: {
      artifact: "compiledDraftCheckPolicyMatrix",
      path: `compiledDraftCheckPolicyMatrix.contractsByPackKind.${packKind}`
    },
    strictImmutableKinds: Array.isArray(scenarioContract.strictImmutableKinds)
      ? scenarioContract.strictImmutableKinds.slice()
      : Array.isArray(packContract.strictImmutableKinds)
        ? packContract.strictImmutableKinds.slice()
        : [],
    exactRequired: Array.isArray(scenarioContract.exactRequired) ? scenarioContract.exactRequired.slice() : [],
    semanticRequired: Array.isArray(scenarioContract.semanticRequired) ? scenarioContract.semanticRequired.slice() : [],
    actionBoundaryRequired: Array.isArray(scenarioContract.actionBoundaryRequired)
      ? scenarioContract.actionBoundaryRequired.slice()
      : [],
    forbidden: Array.isArray(scenarioContract.forbidden) ? scenarioContract.forbidden.slice() : [],
    optional: Array.isArray(scenarioContract.optional) ? scenarioContract.optional.slice() : [],
    validationMatrix: isObject(scenarioContract.validationMatrix)
      ? JSON.parse(JSON.stringify(scenarioContract.validationMatrix))
      : null,
    titlePolicy: isObject(scenarioContract.titlePolicy) ? JSON.parse(JSON.stringify(scenarioContract.titlePolicy)) : null,
    dynamicTitleSpec: isObject(scenarioContract.dynamicTitleSpec)
      ? JSON.parse(JSON.stringify(scenarioContract.dynamicTitleSpec))
      : null
  };
}

function selectCompiledPolicyByScenario(compiledPolicyMap, packKind, scenario = null, artifactName) {
  const packPolicy = compiledPolicyMap?.[packKind] || null;
  if (!packPolicy) {
    return null;
  }
  const scenarioEntries = Object.entries(packPolicy.scenarios || {});
  const selectedScenario = scenario
    ? (packPolicy.scenarios?.[scenario]
      ? scenario
      : (packPolicy.scenarios?.default ? "default" : null))
    : (packPolicy.scenarios?.default
      ? "default"
      : (scenarioEntries[0]?.[0] || null));
  const scenarioPolicy = selectedScenario
    ? packPolicy.scenarios?.[selectedScenario]
    : null;
  if (!scenarioPolicy) {
    return null;
  }

  return {
    packKind,
    scenario: selectedScenario,
    policySource: {
      artifact: artifactName,
      path: `${artifactName}.${packKind}`
    },
    ...JSON.parse(JSON.stringify(scenarioPolicy))
  };
}

function selectProductionFinisherPolicy(compiledArtifacts, packKind, scenario = null) {
  return selectCompiledPolicyByScenario(
    compiledArtifacts?.compiledProductionFinisherPolicy,
    packKind,
    scenario,
    "compiledProductionFinisherPolicy"
  );
}

function selectProductionReadinessPolicy(compiledArtifacts, packKind, scenario = null) {
  return selectCompiledPolicyByScenario(
    compiledArtifacts?.compiledProductionReadinessPolicy,
    packKind,
    scenario,
    "compiledProductionReadinessPolicy"
  );
}

function getSceneBundlePolicy(compiledArtifacts) {
  return compiledArtifacts?.compiledSceneBundlePolicy || null;
}

function selectSceneBundleThemeId({ themeRecommendationPlan, requestContext, input, adaptedInput }) {
  const sceneText = normalizeText([
    adaptedInput?.frontendPromptFields?.scene,
    adaptedInput?.frontendPromptFields?.datetime,
    input?.naturalRequest
  ].filter(Boolean).join(" "));
  const keywordThemePairs = [
    ["交通", "traffic_safety"],
    ["雷雨", "extreme_weather_general_safety"],
    ["暴雨", "extreme_weather_general_safety"],
    ["天气", "extreme_weather_general_safety"],
    ["防溺水", "anti_drowning"],
    ["溺水", "anti_drowning"],
    ["防欺凌", "anti_bullying"],
    ["欺凌", "anti_bullying"],
    ["消防", "fire_emergency_safety"],
    ["火灾", "fire_emergency_safety"]
  ];
  for (const [keyword, themeId] of keywordThemePairs) {
    if (sceneText.includes(keyword)) {
      return themeId;
    }
  }

  const explicitTheme = normalizeText(
    requestContext?.primaryRecommendation?.scenario
    || requestContext?.primaryRecommendation?.theme
    || input?.themeId
    || input?.scenario
    || adaptedInput?.operatorPreferences?.preferredThemes?.[0]
  );
  if (explicitTheme) {
    return explicitTheme;
  }

  const themes = Array.isArray(themeRecommendationPlan?.themes)
    ? themeRecommendationPlan.themes
    : [];
  if (themes.length > 0) {
    return themes[0];
  }

  const candidateThemePool = Array.isArray(themeRecommendationPlan?.candidateThemePool)
    ? themeRecommendationPlan.candidateThemePool
    : [];
  if (candidateThemePool.length > 0) {
    return candidateThemePool[0];
  }

  const defaultCandidates = Array.isArray(themeRecommendationPlan?.defaultPrimarySceneCandidates)
    ? themeRecommendationPlan.defaultPrimarySceneCandidates
    : [];
  if (defaultCandidates.length > 0) {
    return defaultCandidates[0];
  }

  return "traffic_safety";
}

function selectDateRole(sceneBundlePolicy, packKind, time) {
  const dateRolePolicy = sceneBundlePolicy?.dateRolePolicy || {};
  const byPackKind = dateRolePolicy.byPackKind?.[packKind] || null;
  const byCurrentTimeTag = time?.currentTimeTag
    ? dateRolePolicy.byCurrentTimeTag?.[time.currentTimeTag]
    : null;

  return {
    role: byPackKind?.role || byCurrentTimeTag || dateRolePolicy.defaultRole || "school_day_node",
    summary: byPackKind?.summary || null,
    currentTimeTag: time?.currentTimeTag || null,
    datetime: time?.datetime || null,
    source: {
      artifact: "compiledSceneBundlePolicy",
      path: byPackKind
        ? `compiledSceneBundlePolicy.dateRolePolicy.byPackKind.${packKind}`
        : "compiledSceneBundlePolicy.dateRolePolicy"
    }
  };
}

function selectWeatherRole(sceneBundlePolicy, { input, adaptedInput, time }) {
  const weatherRolePolicy = sceneBundlePolicy?.weatherRolePolicy || {};
  const sceneText = normalizeText([
    time?.scene,
    time?.datetime,
    adaptedInput?.frontendPromptFields?.scene,
    adaptedInput?.frontendPromptFields?.datetime,
    input?.naturalRequest
  ].filter(Boolean).join(" "));
  const matchedRule = (weatherRolePolicy.signalKeywordRules || []).find((rule) => (
    Array.isArray(rule.includesAny)
    && rule.includesAny.some((keyword) => keyword && sceneText.includes(keyword))
  ));

  if (!matchedRule) {
    return {
      role: weatherRolePolicy.noSignalRole || "none",
      priority: null,
      signalTerms: [],
      source: {
        artifact: "compiledSceneBundlePolicy",
        path: "compiledSceneBundlePolicy.weatherRolePolicy.noSignalRole"
      }
    };
  }

  return {
    role: matchedRule.role || weatherRolePolicy.priorityRoleMap?.[matchedRule.priority] || "background_or_candidate",
    priority: matchedRule.priority || null,
    signalTerms: (matchedRule.includesAny || []).filter((keyword) => keyword && sceneText.includes(keyword)),
    source: {
      artifact: "compiledSceneBundlePolicy",
      path: "compiledSceneBundlePolicy.weatherRolePolicy.signalKeywordRules"
    }
  };
}

function selectLocalityRole(sceneBundlePolicy, resolvedRegion) {
  const localityRolePolicy = sceneBundlePolicy?.localityRolePolicy || {};
  const expressionPolicy = localityRolePolicy.expressionPolicy || {};
  const hasCity = Boolean(resolvedRegion?.cityCode || resolvedRegion?.cityName);
  const hasProvince = Boolean(resolvedRegion?.provinceCode || resolvedRegion?.provinceName);

  return {
    role: hasCity && localityRolePolicy.cityVisibleWhenKnown
      ? "city_visible_background"
      : (hasProvince ? "province_background" : (localityRolePolicy.defaultRole || "background_context")),
    regionPrecision: resolvedRegion?.regionPrecision || "unknown",
    provinceCode: resolvedRegion?.provinceCode || null,
    cityCode: resolvedRegion?.cityCode || null,
    allowedMentionForms: Array.isArray(expressionPolicy.allowedMentionForms)
      ? expressionPolicy.allowedMentionForms.slice(0, 8)
      : [],
    forbiddenPractices: Array.isArray(expressionPolicy.forbiddenPractices)
      ? expressionPolicy.forbiddenPractices.slice(0, 8)
      : [],
    source: {
      artifact: "compiledSceneBundlePolicy",
      path: "compiledSceneBundlePolicy.localityRolePolicy"
    }
  };
}

function selectDeliveryMode(sceneBundlePolicy, audienceMode) {
  const deliveryModePolicy = sceneBundlePolicy?.deliveryModePolicy || {};
  return {
    mode: deliveryModePolicy.byAudienceMode?.[audienceMode] || deliveryModePolicy.defaultMode || "group_sync",
    audienceMode: audienceMode || null,
    source: {
      artifact: "compiledSceneBundlePolicy",
      path: "compiledSceneBundlePolicy.deliveryModePolicy"
    }
  };
}

function buildExpressionHints({ sceneContract, themeAction, gradePolicy }) {
  const hintPolicy = {
    maxHintsPerBundle: 8
  };
  const hints = unique([
    ...(Array.isArray(sceneContract?.toneContract) ? sceneContract.toneContract : []),
    ...(Array.isArray(sceneContract?.structureContract) ? sceneContract.structureContract : []),
    ...(Array.isArray(themeAction?.minimumExpressionShape) ? themeAction.minimumExpressionShape : []),
    ...(Array.isArray(gradePolicy?.languageRequirements) ? gradePolicy.languageRequirements : []),
    ...(Array.isArray(gradePolicy?.mustDo) ? gradePolicy.mustDo : [])
  ]);

  return hints.slice(0, hintPolicy.maxHintsPerBundle);
}

function buildSceneBundle({
  input,
  adaptedInput,
  compiledArtifacts,
  audience,
  time,
  prepareAdmission,
  generationPlan,
  themeRecommendationPlan,
  packSelection
}) {
  const sceneBundlePolicy = getSceneBundlePolicy(compiledArtifacts);
  const packKind = generationPlan?.packKind || packSelection?.packKind || null;
  if (!sceneBundlePolicy || !packKind) {
    return null;
  }

  const themeId = selectSceneBundleThemeId({
    themeRecommendationPlan,
    requestContext: {},
    input,
    adaptedInput
  });
  const sceneContract = sceneBundlePolicy.packKindSceneContracts?.[packKind] || {};
  const themeAction = themeId ? sceneBundlePolicy.themeActionCatalog?.[themeId] || null : null;
  const compiledGradeBand = themeRecommendationPlan?.compiledGradeBand
    || inferCompiledGradeBand(audience?.gradeDetail, audience?.schoolStage);
  const gradePolicy = sceneBundlePolicy.gradeAdaptationPolicy?.[compiledGradeBand] || null;
  const requestedActionPointCount = Number(generationPlan?.requestedActionPointCount || 0);
  const maxActionPoints = Number(sceneContract.maxCoreActionPoints || requestedActionPointCount || 3);
  const actionPointLimit = Math.max(1, Math.min(maxActionPoints, requestedActionPointCount || maxActionPoints));
  const actionPoints = Array.isArray(themeAction?.allowedActionSemantics)
    ? themeAction.allowedActionSemantics.slice(0, actionPointLimit)
    : [];
  const draftCheckTargets = sceneBundlePolicy.draftCheckTargetsByPackKind?.[packKind] || null;
  const deliveryMode = selectDeliveryMode(sceneBundlePolicy, packSelection?.audienceMode || null);

  return {
    schemaVersion: SCENE_BUNDLE_CONTEXT_SCHEMA_VERSION,
    sourceArtifact: "compiledSceneBundlePolicy",
    runtimeAuthority: sceneBundlePolicy.authority?.runtimeAuthority || "compiledSceneBundlePolicy",
    legacyRuleMode: sceneBundlePolicy.authority?.legacyRuleMode || "source_material_or_compatibility_mapping",
    singleRuntimeAuthorityChecks: Array.isArray(sceneBundlePolicy.singleRuntimeAuthorityChecks)
      ? sceneBundlePolicy.singleRuntimeAuthorityChecks.slice()
      : [],
    fieldAuthorities: sceneBundlePolicy.fieldAuthorities || {},
    themeId,
    packKind,
    sceneFocus: {
      mode: sceneContract.primarySceneMode || null,
      allowParallelThemes: Boolean(sceneContract.allowParallelThemes),
      maxVisibleThemes: sceneContract.themeCount?.max || null,
      displayName: themeAction?.displayName || themeId || null,
      guideThemeLabel: themeAction?.guideThemeLabel || null,
      coreRiskFocus: Array.isArray(themeAction?.coreRiskFocus) ? themeAction.coreRiskFocus.slice(0, 6) : [],
      structureContract: Array.isArray(sceneContract.structureContract) ? sceneContract.structureContract.slice() : [],
      source: {
        artifact: "compiledSceneBundlePolicy",
        path: `compiledSceneBundlePolicy.packKindSceneContracts.${packKind}`
      }
    },
    actionPoints,
    actionPointLimit,
    weatherRole: selectWeatherRole(sceneBundlePolicy, { input, adaptedInput, time }),
    dateRole: selectDateRole(sceneBundlePolicy, packKind, time),
    localityRole: selectLocalityRole(sceneBundlePolicy, prepareAdmission?.resolvedRegion || {}),
    gradeAdaptation: gradePolicy
      ? {
          gradeBand: gradePolicy.gradeBand,
          displayName: gradePolicy.displayName || null,
          languageRequirements: Array.isArray(gradePolicy.languageRequirements) ? gradePolicy.languageRequirements.slice() : [],
          mustDo: Array.isArray(gradePolicy.mustDo) ? gradePolicy.mustDo.slice() : [],
          mustAvoid: Array.isArray(gradePolicy.mustAvoid) ? gradePolicy.mustAvoid.slice() : [],
          source: {
            artifact: "compiledGradeAdaptationPolicy",
            path: `compiledGradeAdaptationPolicy.${gradePolicy.gradeBand}`
          }
        }
      : null,
    audienceMode: packSelection?.audienceMode || null,
    deliveryMode: deliveryMode.mode,
    deliveryModePolicy: deliveryMode,
    expressionHints: buildExpressionHints({ sceneContract, themeAction, gradePolicy }),
    draftCheckTargets,
    sourceInputs: {
      tagCountSemanticMeaning: generationPlan?.tagCountSemanticMeaning || null,
      requestedActionPointCount: generationPlan?.requestedActionPointCount || null,
      requestedThemeCount: generationPlan?.requestedThemeCount || null,
      requestedThemeModuleCount: generationPlan?.requestedThemeModuleCount || null,
      currentTimeTag: time?.currentTimeTag || null,
      timeSlot: time?.timeSlot || null,
      regionPrecision: prepareAdmission?.resolvedRegion?.regionPrecision || "unknown"
    }
  };
}

function normalizeGenerationTaskAudienceMode(audienceMode) {
  const normalized = normalizeText(audienceMode).toLowerCase();
  if (!normalized) {
    return null;
  }
  if (normalized === "student_announcement" || normalized === "student_oral") {
    return "student_oral";
  }
  if (normalized === "parent_group_sync" || normalized === "parent_group") {
    return "parent_group";
  }
  if (normalized === "student_action_parent_followup") {
    return "parent_group";
  }
  return normalized;
}

function resolveGenerationTaskAppellation(input, adaptedInput, audienceMode) {
  const explicitAppellation = normalizeText(
    resolveStructuredFrontendFieldValue(input, adaptedInput, "appellation")
    || adaptedInput?.packInput?.school?.appellation
    || input?.packInput?.school?.appellation
  );
  if (explicitAppellation) {
    return explicitAppellation;
  }

  if (audienceMode === "student_oral") {
    return "同学们";
  }
  if (audienceMode === "parent_group") {
    return "各位家长";
  }
  return null;
}

function collectDraftCheckPointIds(draftCheckContract, themeId) {
  const lists = [
    draftCheckContract?.exactRequired,
    draftCheckContract?.semanticRequired,
    draftCheckContract?.actionBoundaryRequired
  ];

  return unique(
    lists.flatMap((items) => (Array.isArray(items) ? items : []).map((item) => {
      if (typeof item === "string") {
        return item;
      }
      return item?.pointId || item?.pointKey || item?.linkedPointId || item?.requiredPointId || null;
    }))
      .filter((pointId) => pointId && (!themeId || String(pointId).startsWith(`${themeId}.`)))
  );
}

function listThemeActionPointEntries(compiledArtifacts, themeId) {
  const catalog = isObject(compiledArtifacts?.compiledActionPointExpressionCatalog)
    ? compiledArtifacts.compiledActionPointExpressionCatalog
    : {};

  return Object.values(catalog)
    .filter((item) => item?.themeId === themeId)
    .sort((left, right) => String(left.pointId || "").localeCompare(String(right.pointId || "")));
}

function selectGenerationTaskActionPoints({
  compiledArtifacts,
  sceneBundle,
  draftCheckContract,
  themeId,
  requestedActionPointCount
}) {
  const targetCount = Math.max(
    1,
    Math.min(
      Number(sceneBundle?.actionPointLimit || requestedActionPointCount || 3) || 3,
      Number(requestedActionPointCount || sceneBundle?.actionPointLimit || 3) || 3
    )
  );
  const pointEntries = listThemeActionPointEntries(compiledArtifacts, themeId);
  const explicitPointIds = collectDraftCheckPointIds(draftCheckContract, themeId);
  const selected = [];
  const selectedPointIds = new Set();
  const sourceSet = new Set();
  const pushPoint = (entry, source) => {
    if (!entry?.pointId || selectedPointIds.has(entry.pointId) || selected.length >= targetCount) {
      return;
    }
    selected.push(buildGenerationTaskActionEntry({
      pointId: entry.pointId,
      text: entry.canonicalText || entry.variants?.[0] || null,
      canonicalExpression: entry.canonicalText || entry.variants?.[0] || null,
      source,
      themeId,
      variants: Array.isArray(entry.variants) ? entry.variants.slice(0, 3) : []
    }));
    selectedPointIds.add(entry.pointId);
    sourceSet.add(source);
  };

  for (const pointId of explicitPointIds) {
    const matched = pointEntries.find((item) => item.pointId === pointId);
    if (matched) {
      pushPoint(matched, "compiledActionPointExpressionCatalog");
    }
  }

  for (const entry of pointEntries) {
    pushPoint(entry, "compiledActionPointExpressionCatalog");
  }

  const fallbackActions = Array.isArray(sceneBundle?.actionPoints) ? sceneBundle.actionPoints : [];
  for (const actionText of fallbackActions) {
    if (selected.length >= targetCount) {
      break;
    }
    const normalizedText = normalizeText(actionText);
    if (!normalizedText) {
      continue;
    }
    const syntheticPointId = `${themeId}.compiled_action_${selected.length + 1}`;
    if (selectedPointIds.has(syntheticPointId)) {
      continue;
    }
    selected.push(buildGenerationTaskActionEntry({
      pointId: syntheticPointId,
      text: normalizedText,
      canonicalExpression: normalizedText,
      source: "compiledActionBoundaryCatalog",
      themeId,
      variants: []
    }));
    selectedPointIds.add(syntheticPointId);
    sourceSet.add("compiledActionBoundaryCatalog");
  }

  return {
    selectedActionPoints: selected,
    actionPointSource: Array.from(sourceSet)
  };
}

function buildWeatherActionPointsForTaskPlan(sceneBundle, themeId) {
  const weatherRole = sceneBundle?.weatherRole || {};
  const signalTerms = Array.isArray(weatherRole.signalTerms)
    ? weatherRole.signalTerms.filter(Boolean)
    : [];
  if (!weatherRole.role || weatherRole.role === "none" || signalTerms.length === 0) {
    return [];
  }

  return [buildGenerationTaskActionEntry({
    pointId: `${themeId}.weather_context_action`,
    text: `遇到${signalTerms.join("、")}时，放慢脚步，避开积水和视线不清的路段。`,
    coreMeaning: "放学路上遇到天气变化时要慢行避让，不追跑不扎堆",
    canonicalExpression: `遇到${signalTerms.join("、")}时，放慢脚步，避开积水和视线不清的路段。`,
    sceneRole: "weather_commute_adjustment",
    oralRenderingHint: "天气不好时，放学路上慢一点，避开积水和视线不清的地方",
    sceneFit: ["dismissal_route", "school_gate"],
    role: "weather_enhancement",
    weatherRole: weatherRole.role,
    source: "compiledSceneBundlePolicy.weatherRolePolicy"
  })];
}

function buildLocalityActionPointsForTaskPlan(sceneBundle, themeId) {
  const localityRole = sceneBundle?.localityRole || {};
  if (!localityRole.role || localityRole.role === "background_context") {
    return [];
  }

  const mention = Array.isArray(localityRole.allowedMentionForms)
    ? localityRole.allowedMentionForms.find(Boolean)
    : null;

  return [buildGenerationTaskActionEntry({
    pointId: `${themeId}.locality_context_action`,
    text: mention
      ? `如果放学路上经过${mention}，脚步放慢一点，别追跑、别扎堆。`
      : "如果放学路上经过水边、低洼处或人多的路口，脚步放慢一点，别追跑、别扎堆。",
    coreMeaning: "经过临水、低洼或人多路段时慢行，不追跑不扎堆",
    canonicalExpression: mention
      ? `在${mention}这些放学常走位置更要慢一点，不追跑、不扎堆。`
      : "在校门口、路口和接送点这些放学常走位置更要慢一点，不追跑、不扎堆。",
    sceneRole: "route_risk_background",
    oralRenderingHint: "如果放学路上经过水边、低洼处或人多的路口，脚步放慢一点，别追跑、别扎堆",
    sceneFit: ["dismissal_route"],
    role: "locality_enhancement",
    localityRole: localityRole.role,
    source: "compiledSceneBundlePolicy.localityRolePolicy"
  })];
}

function buildGradeExpressionPlan(sceneBundle, audience, adaptedInput) {
  const gradeAdaptation = sceneBundle?.gradeAdaptation || {};
  const frontendGrade = normalizeText(adaptedInput?.frontendPromptFields?.grade);

  return {
    gradeLabel: frontendGrade || audience?.gradeDetail || null,
    gradeBand: gradeAdaptation.gradeBand || null,
    languageRequirements: Array.isArray(gradeAdaptation.languageRequirements)
      ? gradeAdaptation.languageRequirements.slice(0, 6)
      : [],
    mustDo: Array.isArray(gradeAdaptation.mustDo)
      ? gradeAdaptation.mustDo.slice(0, 6)
      : [],
    mustAvoid: Array.isArray(gradeAdaptation.mustAvoid)
      ? gradeAdaptation.mustAvoid.slice(0, 6)
      : [],
    expressionDirective: gradeAdaptation.displayName
      ? `表达粒度按 ${gradeAdaptation.displayName} 适配。`
      : null
  };
}

function buildNaturalParagraphPlan({ audienceMode, appellation, themeLabel, selectedActionPoints, weatherActionPoints, localityActionPoints }) {
  const orderedPointIds = [
    ...selectedActionPoints.map((item) => item.pointId),
    ...weatherActionPoints.map((item) => item.pointId),
    ...localityActionPoints.map((item) => item.pointId)
  ];

  if (audienceMode === "student_oral") {
    return {
      style: "natural_oral_reminder",
      paragraphCount: 1,
      lead: `${appellation || "同学们"}，从放学前眼前场景自然开口，不先报主题口号。`,
      actionOrder: orderedPointIds,
      closing: "最后用一句收束，不加通知腔。"
    };
  }

  return {
    style: "natural_parent_group_sync",
    paragraphCount: 2,
    lead: `${appellation || "各位家长"}，从今天放学场景自然开口，不写成通知开头。`,
    actionOrder: orderedPointIds,
    closing: "结尾保留轻量家校协同收束，不写成制度通知。"
  };
}

function isDismissalImmediateActionPoint(actionPoint) {
  const sceneFit = Array.isArray(actionPoint?.sceneFit) ? actionPoint.sceneFit : [];
  if (sceneFit.length > 0 && !sceneFit.some((item) => ["dismissal_route", "school_gate", "waterside_route"].includes(item))) {
    return false;
  }

  const materialText = [
    actionPoint?.pointId,
    actionPoint?.coreMeaning,
    actionPoint?.canonicalExpression,
    actionPoint?.oralRenderingHint,
    actionPoint?.expression,
    actionPoint?.text
  ].map((item) => normalizeText(item)).join(" ");

  if (!materialText) {
    return false;
  }

  return !/(在家|回家后|到家后|居家|用电|防雷|补水休息|假期|周末|专题课|课堂讲解)/.test(materialText);
}

function filterDismissalImmediateActionPoints(actionPoints) {
  return (actionPoints || []).filter((item) => isDismissalImmediateActionPoint(item));
}

function mapActionPointToSceneFlowStep(actionPoint) {
  const pointId = normalizeText(actionPoint?.pointId);
  if (!pointId) {
    return null;
  }

  if (pointId === "traffic_safety.road_crossing_boundary") {
    return "走到路口先观察再通行";
  }
  if (pointId === "traffic_safety.pickup_route_order") {
    return "按约定路线和接送点行走或等待";
  }
  if (pointId === "traffic_safety.no_chasing_on_route") {
    return "途中不追跑打闹";
  }
  if (pointId === "traffic_safety.vehicle_blind_spot") {
    return "经过车辆旁边时离远一点、慢一点";
  }
  if (pointId === "anti_drowning.no_private_water") {
    return "看到水边先离远一点，不私自靠近";
  }
  if (pointId === "anti_drowning.seek_help_first") {
    return "遇到危险先呼救找大人，不自己下水";
  }
  if (pointId.endsWith(".weather_context_action")) {
    return "遇到雨天、积水或视线不清时放慢脚步";
  }
  if (pointId.endsWith(".locality_context_action")) {
    return "经过水边、低洼处或人多路口时慢一点";
  }
  return normalizeText(actionPoint?.oralRenderingHint || actionPoint?.coreMeaning || actionPoint?.expression || "") || null;
}

function buildSceneActionFlow({
  audienceMode,
  selectedActionPoints,
  weatherActionPoints,
  localityActionPoints
}) {
  const openingScene = audienceMode === "student_oral"
    ? "leaving_classroom_and_heading_to_gate"
    : "teacher_sync_before_student_dismissal";
  const flowSteps = unique([
    "离校和校门口先稳住秩序",
    ...selectedActionPoints.map((item) => mapActionPointToSceneFlowStep(item)),
    ...weatherActionPoints.map((item) => mapActionPointToSceneFlowStep(item)),
    ...localityActionPoints.map((item) => mapActionPointToSceneFlowStep(item))
  ]).slice(0, 6);

  return {
    flowMode: "dismissal_route_sequence",
    openingScene,
    flowSteps,
    renderingRule: "speak_as_one_natural_reminder_not_as_point_list"
  };
}

function buildGenerationTaskOutputContract(generationPlan, sceneBundle, themeLabel) {
  return {
    titleFormat: "brace_theme_label",
    titleExample: `{${themeLabel || "安全提醒"}}`,
    jsonOnly: true,
    allowedFields: ["title", "body", "sections", "metadata"],
    targetContentLength: generationPlan?.effectiveContentLength || null,
    maxActionPointCount: sceneBundle?.actionPointLimit || generationPlan?.requestedActionPointCount || null,
    tagCountSemanticMeaning: generationPlan?.tagCountSemanticMeaning || null,
    bodyMustAvoidTitleRepeat: true
  };
}

function buildGenerationTaskExpressionPlan(audienceMode) {
  const sceneRendering = audienceMode === "student_oral"
    ? "teacher_live_reminder_before_dismissal"
    : "teacher_sync_before_dismissal";

  return {
    expressionMode: "guardrailed_creative_oral",
    creativeObjective: {
      qualityBar: "clear_memorable_teacher_talk",
      tone: "warm_direct",
      rhythm: "natural_with_light_cadence",
      sceneRendering
    },
    expressionFreedom: {
      allowPolishing: true,
      allowLightRhythm: true,
      allowSceneBasedExpansion: true,
      allowReorderingForFluency: true,
      allowWarmClosing: true,
      avoidMechanicalChecklist: true,
      avoidRuleCompressionSentence: true
    }
  };
}

function buildTeacherSpeechMode() {
  return {
    mode: "live_dismissal_reminder",
    mustFeelLike: [
      "老师当面提醒",
      "眼前就要发生的放学场景",
      "一句话带一个动作顺序"
    ],
    mustAvoid: [
      "规则清单",
      "制度复述",
      "压缩口号句",
      "知识讲解腔"
    ]
  };
}

function buildSpeechSkeleton({ audienceMode, appellation }) {
  const isStudentOral = audienceMode === "student_oral";
  return {
    schemaVersion: "school_safety_speech_skeleton_v1",
    addressing: {
      required: true,
      audienceMode,
      allowedForms: [appellation || (isStudentOral ? "同学们" : "各位家长")].filter(Boolean),
      goal: isStudentOral
        ? "先完成自然称谓，不进入通知口吻"
        : "先完成自然称谓，不进入课堂口述口吻"
    },
    opening: {
      required: true,
      goal: isStudentOral
        ? "用放学前即时场景自然开口"
        : "用放学前家长同步场景自然开口",
      mustIncludeScene: true,
      mustAvoid: [
        "主题口号式起手",
        "把xx记牢",
        "模板通知句"
      ]
    },
    riskLeadIn: {
      required: true,
      goal: "把当前主要风险自然带出来",
      mustAlignWithCompiledScene: true
    },
    actionDelivery: {
      required: true,
      goal: "把已编译动作点融入连续说话过程",
      mustCoverCoreMeanings: true,
      mustNotLookLikeChecklist: true
    },
    closing: {
      required: true,
      goal: isStudentOral
        ? "用老师口吻做一句自然收束"
        : "用家长群同步口吻做一句自然收束",
      mustAvoid: [
        "固定补句",
        "口号式收尾",
        "通知结束语"
      ]
    }
  };
}

function buildActionPointFusionPlan() {
  return {
    fusionMode: "scene_narrative",
    renderingGoal: "turn_required_points_into_natural_teacher_talk",
    avoid: [
      "point_by_point_listing",
      "rule_compression_sentence",
      "copying_canonical_expression_as_body",
      "template_append"
    ],
    strategy: [
      "build_scene_first",
      "merge_points_into_action_flow",
      "use_teacher_speech",
      "keep_warm_closing"
    ],
    coveragePolicy: {
      mustCoverCoreMeanings: true,
      mayReorderForFluency: true,
      mayMergeAdjacentPoints: true,
      mustNotAddUnrelatedPoints: true
    }
  };
}

function buildGenerationTaskForbiddenContent(audienceMode) {
  const common = [
    "不得扩写成多个独立主题",
    "不得编造具体事故、具体城市细节或未编译动作点",
    "不得把运行诊断写进正文"
  ];

  if (audienceMode === "student_oral") {
    return common.concat([
      "不得切换到其他受众模式",
      "不得写成群通知或制度通知"
    ]);
  }

  return common.concat([
    "不得切换到课堂口头提醒",
    "不得写成制度通知或任务清单"
  ]);
}

function buildCompiledGenerationTaskPlan({
  input,
  adaptedInput,
  compiledArtifacts,
  audience,
  generationPlan,
  sceneBundle,
  draftCheckContract,
  taskPlanSource = "compiled_request_context",
  bridgeSource = null
}) {
  if (generationPlan?.packKind !== "dismissal_1m" || !sceneBundle?.themeId) {
    return null;
  }

  const audienceMode = normalizeGenerationTaskAudienceMode(sceneBundle.audienceMode || audience?.targetAudience);
  if (!audienceMode) {
    return null;
  }

  const appellation = resolveGenerationTaskAppellation(input, adaptedInput, audienceMode);
  const { selectedActionPoints: rawSelectedActionPoints, actionPointSource } = selectGenerationTaskActionPoints({
    compiledArtifacts,
    sceneBundle,
    draftCheckContract,
    themeId: sceneBundle.themeId,
    requestedActionPointCount: generationPlan?.requestedActionPointCount
  });
  const selectedActionPoints = filterDismissalImmediateActionPoints(rawSelectedActionPoints);
  const weatherActionPoints = filterDismissalImmediateActionPoints(
    buildWeatherActionPointsForTaskPlan(sceneBundle, sceneBundle.themeId)
  );
  const localityActionPoints = filterDismissalImmediateActionPoints(
    buildLocalityActionPointsForTaskPlan(sceneBundle, sceneBundle.themeId)
  );
  const themeLabel = sceneBundle?.sceneFocus?.guideThemeLabel
    || sceneBundle?.sceneFocus?.displayName
    || sceneBundle?.themeId
    || "安全提醒";

  const basePlan = {
    schemaVersion: COMPILED_GENERATION_TASK_PLAN_SCHEMA_VERSION,
    lockedPackKind: generationPlan.packKind,
    lockedTheme: sceneBundle.themeId,
    lockedAudienceMode: audienceMode,
    tagCountCompiledMeaning: generationPlan?.tagCountSemanticMeaning || null,
    actionPointCount: generationPlan?.requestedActionPointCount || selectedActionPoints.length,
    appellation,
    speakingContext: audienceMode === "student_oral"
      ? "老师放学前当面对学生做口头提醒"
      : "班主任发给家长群的提醒",
    selectedScene: compactObject({
      sceneFocus: sceneBundle?.sceneFocus?.displayName || null,
      primaryRiskScene: sceneBundle?.sceneFocus?.coreRiskFocus?.[0] || sceneBundle?.sceneFocus?.displayName || null,
      timeWindow: normalizeText(adaptedInput?.frontendPromptFields?.scene || sceneBundle?.dateRole?.summary || ""),
      weatherRole: sceneBundle?.weatherRole?.role || null,
      localityRole: sceneBundle?.localityRole?.role || null
    }),
    selectedActionPoints,
    weatherActionPoints,
    localityActionPoints,
    gradeExpressionPlan: buildGradeExpressionPlan(sceneBundle, audience, adaptedInput),
    naturalParagraphPlan: buildNaturalParagraphPlan({
      audienceMode,
      appellation,
      themeLabel,
      selectedActionPoints,
      weatherActionPoints,
      localityActionPoints
    }),
    sceneActionFlow: buildSceneActionFlow({
      audienceMode,
      selectedActionPoints,
      weatherActionPoints,
      localityActionPoints
    }),
    speechSkeleton: buildSpeechSkeleton({ audienceMode, appellation }),
    ...buildGenerationTaskExpressionPlan(audienceMode),
    teacherSpeechMode: buildTeacherSpeechMode(),
    actionPointFusionPlan: buildActionPointFusionPlan(),
    outputContract: buildGenerationTaskOutputContract(generationPlan, sceneBundle, themeLabel),
    forbiddenContent: buildGenerationTaskForbiddenContent(audienceMode),
    actionPointSource,
    taskPlanSource,
    bridgeSource,
    source: {
      taskPlanCompiler: "packs/school-safety/request-compiler.js",
      actionPointCatalog: "compiledActionPointExpressionCatalog",
      sceneBundleAuthority: sceneBundle?.sourceArtifact || "compiledSceneBundlePolicy"
    }
  };

  const lightweightCandidate = buildSchoolLightweightFirstDraftPromptCandidate({
    compiledGenerationTaskPlan: basePlan,
    input,
    adaptedInput
  });

  return compactObject({
    ...basePlan,
    firstDraftPromptStrategy: getSchoolLightweightFirstDraftPromptPolicy().dismissal_1m,
    lightweightFirstDraftPromptCandidate: lightweightCandidate
  });
}

function buildCompiledGenerationTaskPlanBridge({
  request,
  contextBrief,
  compiledArtifacts,
  draftCheckContract
} = {}) {
  const requestContext = request?.requestContext || {};
  const generationPlan = requestContext.generationPlan || null;
  const sceneBundle = requestContext.sceneBundle || contextBrief?.sceneBundle || null;
  if (!generationPlan || !sceneBundle) {
    return null;
  }

  const audience = compactObject({
    schoolStage: request?.audience?.schoolStage || null,
    gradeDetail: request?.audience?.gradeDetail || null,
    targetAudience: request?.audience?.primaryGroup || null
  });
  const bridgedAudienceMode = normalizeGenerationTaskAudienceMode(
    requestContext.audienceMode || sceneBundle?.audienceMode || request?.audience?.primaryGroup || null
  );
  const appellation = bridgedAudienceMode === "student_oral"
    ? "同学们"
    : (contextBrief?.audience?.salutation || null);
  const gradeLabel = contextBrief?.audience?.gradeLabel || null;
  const sceneLabel = contextBrief?.timeWindow?.timeWindowLabel || null;
  const requestTime = request?.timeContext?.requestTime || null;
  const bridgedInput = {
    schoolContext: audience,
    regionContext: request?.region || {},
    timeContext: compactObject({
      requestTime,
      timezone: request?.timeContext?.timezone || null,
      currentTimeTag: request?.timeContext?.currentTimeTag || null,
      scene: sceneLabel,
      datetime: requestTime
    }),
    packInput: {
      school: compactObject({
        appellation,
        grade: gradeLabel,
        scene: sceneLabel,
        datetime: requestTime
      })
    }
  };
  const bridgedAdaptedInput = {
    schoolContext: audience,
    regionContext: request?.region || {},
    timeContext: compactObject({
      currentTimeTag: request?.timeContext?.currentTimeTag || null,
      scene: sceneLabel,
      datetime: requestTime
    }),
    frontendPromptFields: compactObject({
      appellation,
      grade: gradeLabel,
      scene: sceneLabel,
      datetime: requestTime
    })
  };

  return buildCompiledGenerationTaskPlan({
    input: bridgedInput,
    adaptedInput: bridgedAdaptedInput,
    compiledArtifacts,
    audience,
    generationPlan,
    sceneBundle,
    draftCheckContract: draftCheckContract || requestContext.draftCheckContract || null,
    taskPlanSource: "handoff_bridge",
    bridgeSource: "pack_request_compiler_bridge"
  });
}

function deriveProvinceCodeFromLocationCode(locationCode) {
  const text = String(locationCode || "");
  if (!/^\d{6}$/.test(text)) {
    return null;
  }
  return `${text.slice(0, 2)}0000`;
}

function deriveCityCodeFromLocationCode(locationCode) {
  const text = String(locationCode || "");
  if (!/^\d{6}$/.test(text)) {
    return null;
  }
  if (text.endsWith("0000")) {
    return null;
  }
  if (text.endsWith("00")) {
    return text;
  }
  return `${text.slice(0, 4)}00`;
}

function resolvePrepareAdmissionRegion(input, adaptedInput, options = {}) {
  const existingCompiled = getCompiledSchoolRequestContext(input);
  if (isObject(existingCompiled?.prepareAdmission?.resolvedRegion)) {
    return existingCompiled.prepareAdmission.resolvedRegion;
  }

  const compiledArtifacts = getCompiledSchoolRequestArtifacts(input, options);
  const bindingIndex = compiledArtifacts?.regionBindingIndex || {};
  const frontendFields = adaptedInput?.frontendPromptFields || input?.frontendPromptFields || {};
  const regionContext = adaptedInput?.regionContext || input?.regionContext || {};
  const provinceName = normalizeRegionLabel(frontendFields.prv || regionContext.provinceName || input?.prv || "");
  const cityName = normalizeRegionLabel(frontendFields.city || regionContext.cityName || input?.city || "");
  const sceneText = normalizeText([
    frontendFields.scene,
    input?.scene,
    input?.naturalRequest
  ].filter(Boolean).join(" "));

  let provinceCode = regionContext.provinceCode || null;
  let cityCode = regionContext.cityCode || null;
  let districtCode = regionContext.districtCode || null;

  if (!provinceCode && provinceName && bindingIndex.provinceCodeByLabel?.[provinceName]) {
    provinceCode = bindingIndex.provinceCodeByLabel[provinceName];
  }
  if (!cityCode && cityName && bindingIndex.cityCodeByLabel?.[cityName]) {
    cityCode = bindingIndex.cityCodeByLabel[cityName];
  }
  if (!provinceCode && cityCode) {
    provinceCode = deriveProvinceCodeFromLocationCode(cityCode);
  }

  if (!districtCode && sceneText) {
    for (const [regionLabel, code] of Object.entries(bindingIndex.districtCodeByLabel || {})) {
      if (regionLabel && sceneText.includes(regionLabel)) {
        districtCode = code;
        break;
      }
    }
  }

  const regionPrecision = districtCode
    ? "district"
    : (cityCode ? "city" : (provinceCode ? "province" : (regionContext.regionPrecision || "unknown")));

  return {
    countryCode: regionContext.countryCode || "CN",
    provinceCode: provinceCode || null,
    cityCode: cityCode || null,
    districtCode: districtCode || null,
    streetCode: regionContext.streetCode || null,
    campusCode: regionContext.campusCode || null,
    regionPrecision,
    provinceName: regionContext.provinceName || input?.prv || null,
    cityName: regionContext.cityName || input?.city || null
  };
}

function resolvePrepareAdmissionAudience(input, adaptedInput, audience) {
  const existingCompiled = getCompiledSchoolRequestContext(input);
  if (existingCompiled?.prepareAdmission?.resolvedAudience) {
    return existingCompiled.prepareAdmission.resolvedAudience;
  }
  if (existingCompiled?.audience?.targetAudience && existingCompiled.audience.targetAudience !== "unknown") {
    return existingCompiled.audience.targetAudience;
  }
  if (audience?.targetAudience && audience.targetAudience !== "unknown") {
    return audience.targetAudience;
  }
  return "unknown";
}

function buildBusinessPromptTemplateSelection(input, adaptedInput, options = {}) {
  const existingCompiled = getCompiledSchoolRequestContext(input);
  if (isObject(existingCompiled?.businessPromptTemplateSelection)) {
    return existingCompiled.businessPromptTemplateSelection;
  }

  const compiledArtifacts = getCompiledSchoolRequestArtifacts(input, options);
  const selectionPlan = compiledArtifacts?.businessPromptBackbonePlan || {};
  const templateConfigs = selectionPlan?.templatesByPackKind || {};
  const text = normalizeText(input?.naturalRequest || input?.rawRequest);
  const structuredPackKind = normalizeText(
    resolveStructuredFrontendFieldValue(input, adaptedInput, "packKindHint")
    || input?.businessPromptTemplateSelection?.requestedPackKind
    || input?.businessPromptTemplateSelection?.mode
    || resolveStructuredFrontendFieldValue(input, adaptedInput, "mode")
  );
  const tagCount = Number(resolveStructuredFrontendFieldValue(input, adaptedInput, "tagCount"));
  const normalizedTagCount = Number.isFinite(tagCount) ? tagCount : null;
  const contentLength = resolveFrontendContentLength(input, adaptedInput);
  const normalizedContentLength = Number.isFinite(contentLength) ? contentLength : null;
  const currentTimeTag = resolveStructuredFrontendFieldValue(input, adaptedInput, "currentTimeTag")
    || input?.timeContext?.currentTimeTag
    || null;
  const scene = normalizeText(
    resolveStructuredFrontendFieldValue(input, adaptedInput, "scene")
    || input?.timeContext?.scene
  ) || null;
  const lengthPreference = resolveStructuredFrontendFieldValue(input, adaptedInput, "lengthPreference")
    || input?.operatorPreferences?.lengthPreference
    || null;
  const minimumScore = Number(selectionPlan?.minimumScore || 1);

  if (templateConfigs[structuredPackKind]) {
    const config = templateConfigs[structuredPackKind] || {};
    const structuredFieldEvidenceTerms = buildStructuredFieldEvidenceTerms({
      tagCount: normalizedTagCount,
      contentLength: normalizedContentLength,
      currentTimeTag,
      scene
    });
    return {
      requestedPackKind: structuredPackKind,
      selectionMode: "business_prompt_backbone",
      selectionSource: "business_prompt_backbone",
      selectionReason: config?.selectionReason
        || `前端结构化字段更接近 ${structuredPackKind} 的业务主干。`,
      businessPromptBackboneSummary: config?.businessPromptBackboneSummary
        || `先按 ${structuredPackKind} 的业务 Prompt 主干编译，再叠加主题和上下文增强。`,
      evidenceTerms: unique([
        `pack_kind_hint:${structuredPackKind}`,
        ...structuredFieldEvidenceTerms,
        ...(lengthPreference ? [`length_preference:${lengthPreference}`] : []),
        ...(Array.isArray(config?.intentTerms) ? config.intentTerms : [])
      ])
    };
  }

  const scoredSelections = Object.entries(templateConfigs).map(([packKind, config]) => {
    const intentTermMatches = (config?.intentTerms || []).filter((term) => text.includes(term));
    const currentTimeTagMatched = currentTimeTag && (config?.currentTimeTags || []).includes(currentTimeTag);
    const lengthPreferenceMatched = lengthPreference && (config?.lengthPreferences || []).includes(lengthPreference);
    const hasExplicitBusinessIntent = intentTermMatches.length > 0;
    const score = (
      hasExplicitBusinessIntent
        ? (
            intentTermMatches.length * Number(config?.intentTermWeight || 10)
            + (currentTimeTagMatched ? Number(config?.currentTimeTagWeight || 4) : 0)
            + (lengthPreferenceMatched ? Number(config?.lengthPreferenceWeight || 2) : 0)
            + Number(config?.priority || 0)
          )
        : 0
    );

    return {
      packKind,
      config,
      score,
      intentTermMatches,
      currentTimeTagMatched,
      lengthPreferenceMatched
    };
  }).filter((item) => item.score >= minimumScore)
    .sort((left, right) => right.score - left.score);

  if (scoredSelections.length === 0) {
    return null;
  }

  const selected = scoredSelections[0];
  const structuredFieldEvidenceTerms = buildStructuredFieldEvidenceTerms({
    tagCount: normalizedTagCount,
    contentLength: normalizedContentLength,
    currentTimeTag,
    scene
  });
  const evidenceTerms = unique([
    ...selected.intentTermMatches,
    ...structuredFieldEvidenceTerms,
    ...(selected.currentTimeTagMatched ? [`time_tag:${currentTimeTag}`] : []),
    ...(selected.lengthPreferenceMatched ? [`length_preference:${lengthPreference}`] : [])
  ]);

  return {
    requestedPackKind: selected.packKind,
    selectionMode: "business_prompt_backbone",
    selectionSource: "business_prompt_backbone",
    selectionReason: selected.config?.selectionReason
      || `前端原始请求更接近 ${selected.packKind} 的业务写作主干。`,
    businessPromptBackboneSummary: selected.config?.businessPromptBackboneSummary
      || `先按 ${selected.packKind} 的业务 Prompt 主干编译，再叠加主题和上下文增强。`,
    evidenceTerms
  };
}

function compileSchoolRequestContext(input, options = {}) {
  const existingCompiled = getCompiledSchoolRequestContext(input);
  if (!existingCompiled && !canAdaptSchoolFrontendInput(input) && !canCompileFromNormalizedSchoolInput(input)) {
    return null;
  }

  const envelopedInput = buildSchoolPackInputEnvelope(input);
  const adaptedInput = options?.adaptedInput || normalizeSchoolRecommendationInput(envelopedInput);
  const compiledArtifacts = getCompiledSchoolRequestArtifacts(envelopedInput, options);
  const schoolContext = adaptedInput?.schoolContext || envelopedInput?.schoolContext || {};
  const frontendFields = adaptedInput?.frontendPromptFields || {};
  const audience = {
    schoolStage: existingCompiled?.audience?.schoolStage
      || schoolContext.schoolStage
      || "unknown",
    gradeDetail: existingCompiled?.audience?.gradeDetail
      || schoolContext.gradeDetail
      || "unknown",
    targetAudience: existingCompiled?.audience?.targetAudience
      || schoolContext.targetAudience
      || "unknown"
  };
  const time = {
    currentTimeTag: existingCompiled?.time?.currentTimeTag
      || adaptedInput?.timeContext?.currentTimeTag
      || null,
    durationMinutes: Number.isFinite(existingCompiled?.time?.durationMinutes)
      ? existingCompiled.time.durationMinutes
      : (
        adaptedInput?.timeContext?.durationMinutes
        ?? frontendFields.durationMinutes
        ?? null
      ),
    timeSlot: existingCompiled?.time?.timeSlot
      || adaptedInput?.timeContext?.timeSlot
      || null,
    scene: existingCompiled?.time?.scene
      || adaptedInput?.timeContext?.scene
      || frontendFields.scene
      || null,
    datetime: existingCompiled?.time?.datetime
      || adaptedInput?.timeContext?.datetime
      || frontendFields.datetime
      || null,
    packKindHint: existingCompiled?.time?.packKindHint
      || frontendFields.packKindHint
      || null,
    lengthPreference: existingCompiled?.time?.lengthPreference
      || frontendFields.lengthPreference
      || adaptedInput?.operatorPreferences?.lengthPreference
      || null
  };
  const prepareAdmission = {
    resolvedRegion: resolvePrepareAdmissionRegion(envelopedInput, adaptedInput, options),
    resolvedAudience: resolvePrepareAdmissionAudience(envelopedInput, adaptedInput, audience),
    policy: existingCompiled?.prepareAdmission?.policy
      || compiledArtifacts?.prepareAdmissionPlan
      || {}
  };
  const businessPromptTemplateSelection = buildBusinessPromptTemplateSelection(envelopedInput, adaptedInput, options);
  const generationPlan = buildGenerationPlan(envelopedInput, adaptedInput, options, {
    audience,
    time,
    prepareAdmission,
    businessPromptTemplateSelection
  });
  const themeRecommendationPlan = buildThemeRecommendationPlan(envelopedInput, adaptedInput, options, {
    audience,
    time,
    prepareAdmission,
    businessPromptTemplateSelection,
    generationPlan
  });
  const packSelection = buildPackSelectionContext({
    compiledArtifacts,
    packProfile: options.packProfile || options.packBundle?.packProfile || {},
    businessPromptTemplateSelection,
    generationPlan,
    themeRecommendationPlan,
    time,
    audience
  });
  const draftCheckContract = generationPlan?.packKind
    ? selectDraftCheckContract(compiledArtifacts, generationPlan.packKind)
    : null;
  const productionFinisherPolicy = generationPlan?.packKind
    ? selectProductionFinisherPolicy(compiledArtifacts, generationPlan.packKind)
    : null;
  const productionReadinessPolicy = generationPlan?.packKind
    ? selectProductionReadinessPolicy(compiledArtifacts, generationPlan.packKind)
    : null;
  const sceneBundle = buildSceneBundle({
    input: envelopedInput,
    adaptedInput,
    compiledArtifacts,
    audience,
    time,
    prepareAdmission,
    generationPlan,
    themeRecommendationPlan,
    packSelection
  });
  const compiledGenerationTaskPlan = buildCompiledGenerationTaskPlan({
    input: envelopedInput,
    adaptedInput,
    compiledArtifacts,
    audience,
    generationPlan,
    sceneBundle,
    draftCheckContract
  });

  return {
    schemaVersion: COMPILED_CONTEXT_SCHEMA_VERSION,
    audience,
    time,
    selectedPack: packSelection.selectedPack,
    packKind: packSelection.packKind,
    riskPriority: packSelection.riskPriority,
    dynamicSignals: packSelection.dynamicSignals,
    timeWindow: packSelection.timeWindow,
    audienceMode: packSelection.audienceMode,
    deliveryMode: sceneBundle?.deliveryMode || null,
    defaultPrimarySceneCandidates: packSelection.defaultPrimarySceneCandidates,
    packSelection,
    prepareAdmission,
    businessPromptTemplateSelection,
    generationPlan,
    themeRecommendationPlan,
    sceneBundle,
    compiledGenerationTaskPlan,
    draftCheckContract,
    productionFinisherPolicy,
    productionReadinessPolicy
  };
}

module.exports = {
  COMPILED_CONTEXT_SCHEMA_VERSION,
  attachCompiledSchoolRequestContext,
  buildCompiledGenerationTaskPlanBridge,
  compileSchoolRequestContext,
  getCompiledSchoolRequestArtifacts,
  getCompiledSchoolRequestContext,
  SCENE_BUNDLE_CONTEXT_SCHEMA_VERSION,
  selectDraftCheckContract,
  selectProductionFinisherPolicy,
  selectProductionReadinessPolicy
};
