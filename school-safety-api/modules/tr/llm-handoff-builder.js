const { LLM_HANDOFF_SCHEMA_VERSION } = require("./contracts");
const {
  getBusinessPromptAsset
} = require("../../packs/school-safety/runtime/template-provider");
const {
  resolveAudienceMaterialMode,
  selectAudienceScopedValue,
  selectAudienceScopedArray
} = require("../../packs/school-safety/runtime/audience-material-policy");
const {
  buildCanonicalFactText,
  getCompressedRequiredPointText
} = require("./short-channel-policy");
const { compactObject } = require("./dynamic-checked-facts");
const {
  compileSchoolPackRequestArtifacts
} = require("../dpf/school-pack-request-artifacts");
const {
  buildCompiledGenerationTaskPlanBridge
} = require("../../packs/school-safety/request-compiler");
const {
  getActivePackProfile,
  getActiveScenarioRegistry,
  getActiveExpressionContract
} = require("./pack-execution-context");

function mapLanguageStyle(channelType) {
  if (channelType === "parent_group") {
    return "family_notice";
  }
  if (channelType === "notice" || channelType === "broadcast") {
    return "school_notice";
  }
  return "plain";
}

function mapFormatType(channelType) {
  const mapping = {
    sms: "short_message",
    notice: "notice",
    broadcast: "broadcast_script",
    poster_copy: "poster_copy",
    parent_group: "notice"
  };

  return mapping[channelType] || "notice";
}

function mapWordLimit(lengthBudget) {
  if (lengthBudget === "short") {
    return 120;
  }
  if (lengthBudget === "long") {
    return 600;
  }
  return 300;
}

function mapPackCompressionMode(packKind) {
  if (packKind === "dismissal_1m") {
    return "extreme";
  }
  if (packKind === "weekly_5m") {
    return "tight";
  }
  return null;
}

function resolveCompiledGenerationTaskPlanForHandoff(request, contextBrief, draftCheckContract) {
  const existingPlan = request?.requestContext?.compiledGenerationTaskPlan
    || request?.packInput?.school?.compiledRequestContext?.compiledGenerationTaskPlan
    || contextBrief?.compiledGenerationTaskPlan
    || null;
  if (existingPlan) {
    return existingPlan;
  }

  const compiledArtifacts = compileSchoolPackRequestArtifacts();
  return buildCompiledGenerationTaskPlanBridge({
    request,
    contextBrief,
    compiledArtifacts,
    draftCheckContract
  });
}

function shouldPinWeeklyAntiBullyingSegments(extension, packRuntime) {
  return extension?.scenario?.primary === "anti_bullying"
    && packRuntime?.packKind === "weekly_5m";
}

function buildImmutableSegments(renderPayload, request, extension, packRuntime, draftCheckContract = null) {
  const shortPolicy = renderPayload.shortChannelPolicy;
  const allowedKinds = shortPolicy?.enabled ? new Set(shortPolicy.immutableKinds || []) : null;
  const pinWeeklySegments = shouldPinWeeklyAntiBullyingSegments(extension, packRuntime);
  const strictImmutableKinds = new Set(draftCheckContract?.strictImmutableKinds || []);
  const useDynamicTitlePolicy = draftCheckContract?.titlePolicy?.mode === "dynamic_validation"
    || (
      packRuntime?.packKind === "dismissal_1m"
      && !strictImmutableKinds.has("title")
    );

  return (renderPayload.sections || [])
    .filter((section) => {
      if (useDynamicTitlePolicy && section.kind === "title") {
        return false;
      }

      if (allowedKinds) {
        return allowedKinds.has(section.kind);
      }

      if (pinWeeklySegments && (section.kind === "weekly_recap" || section.kind === "next_window_preview")) {
        return true;
      }

      return section.kind === "title" || section.kind === "contact_block";
    })
    .map((section) => ({
      segmentId: section.sectionId,
      kind: section.kind,
      content: section.content
    }));
}

function deriveTargetWordLimit(request, extension, packRuntime, shortPolicy, wordLimit) {
  if (shortPolicy?.targetWordLimit) {
    return shortPolicy.targetWordLimit;
  }

  if (request?.caller?.callerId === "recommendation_layer"
    && shouldPinWeeklyAntiBullyingSegments(extension, packRuntime)) {
    return Math.min(wordLimit, 190);
  }

  return wordLimit;
}

function buildFixedFacts(factBindings, renderPayload) {
  const shortPolicy = renderPayload.shortChannelPolicy;
  const selectedFactIds = shortPolicy?.enabled ? new Set(shortPolicy.selectedFixedFactIds || []) : null;
  const renderedContent = (renderPayload.sections || []).map((section) => section.content).join("\n");

  return factBindings.map((binding) => {
    return {
      factId: binding.factBindingId,
      factType: binding.factType,
      value: binding.value,
      sourceRef: binding.sourceRef,
      canonicalText: buildCanonicalFactText(binding)
    };
  }).filter((item) => {
    if (!selectedFactIds) {
      return !item.canonicalText || renderedContent.includes(item.canonicalText);
    }

    return selectedFactIds.has(item.factId);
  });
}

function buildTraceOnlyFacts(factBindings, renderPayload) {
  const shortPolicy = renderPayload.shortChannelPolicy;
  if (!shortPolicy?.enabled) {
    return [];
  }

  const traceOnlyFactIds = new Set(shortPolicy.traceOnlyFactIds || []);

  return factBindings
    .filter((binding) => traceOnlyFactIds.has(binding.factBindingId))
    .map((binding) => ({
      factId: binding.factBindingId,
      factType: binding.factType,
      value: binding.value,
      sourceRef: binding.sourceRef,
      canonicalText: buildCanonicalFactText(binding)
    }));
}

function mergeSourceRegistry(timeFactSource, dynamicFactPack) {
  const merged = new Map();

  for (const item of timeFactSource?.sourceRegistry || []) {
    merged.set(item.sourceId, item);
  }

  for (const item of dynamicFactPack?.sourceRegistry || []) {
    if (!merged.has(item.sourceId)) {
      merged.set(item.sourceId, item);
    }
  }

  return merged;
}

function getSourceLevelRank(sourceLevel) {
  const rankMap = {
    L1_PRIMARY_NORMATIVE: 1,
    L2_PRIMARY_OPERATIONAL: 2,
    L3_OFFICIAL_RELAY: 3,
    L4_HUMAN_VERIFIED_PRIVATE: 4,
    L5_UNVERIFIED: 5
  };

  return rankMap[sourceLevel] || Number.POSITIVE_INFINITY;
}

function buildEffectiveWindow(effectiveFrom, effectiveTo) {
  if (effectiveFrom && effectiveTo) {
    return `${effectiveFrom} 至 ${effectiveTo}`;
  }
  if (effectiveFrom) {
    return `${effectiveFrom} 起`;
  }
  if (effectiveTo) {
    return `截至 ${effectiveTo}`;
  }
  return null;
}

function deriveRegionLabel(label, suffixes) {
  if (typeof label !== "string" || !label.trim()) {
    return null;
  }

  for (const suffix of suffixes) {
    if (label.endsWith(suffix)) {
      return label.slice(0, label.length - suffix.length) || null;
    }
  }

  return null;
}

function sanitizeWeatherNowValue(item) {
  const value = item.value || {};
  const publishedMetrics = [];

  if (Array.isArray(value.publishedMetrics)) {
    publishedMetrics.push(...value.publishedMetrics.filter(Boolean));
  }
  if (value.temperatureHigh !== undefined && value.temperatureHigh !== null) {
    publishedMetrics.push(`最高气温${value.temperatureHigh}度`);
  }
  if (value.humidityAverage !== undefined && value.humidityAverage !== null) {
    publishedMetrics.push(`平均相对湿度${value.humidityAverage}%`);
  }
  if (value.wind) {
    publishedMetrics.push(`风力${value.wind}`);
  }

  return compactObject({
    phenomena: Array.isArray(value.phenomena)
      ? value.phenomena.filter(Boolean)
      : (value.condition ? [value.condition] : []),
    trend: value.trend || null,
    publishedMetrics,
    affectedPeriod: value.affectedPeriod || buildEffectiveWindow(item.effectiveFrom, item.effectiveTo),
    regionScope: value.regionScope || deriveRegionLabel(value.label, ["当日天气态势", "天气态势", "天气预报"])
  });
}

function sanitizeTemporaryNoticeValue(item, source) {
  const value = item.value || {};

  return compactObject({
    noticeTitle: value.noticeTitle || source?.title || value.label || null,
    issuer: value.issuer || source?.publisher || null,
    publishedAt: value.publishedAt || source?.publishedAt || null,
    applicableScope: value.applicableScope || value.action || null,
    audienceScope: value.audienceScope || null,
    effectiveWindow: value.effectiveWindow || buildEffectiveWindow(item.effectiveFrom, item.effectiveTo),
    noticeTheme: value.noticeTheme || value.noticeKind || null
  });
}

function sanitizeAdHocIncidentValue(item) {
  const value = item.value || {};

  return compactObject({
    incidentCategory: value.incidentCategory || value.incidentType || null,
    affectedArea: value.affectedArea || null,
    publicSafetyAdvice: value.publicSafetyAdvice || null,
    officialUpdateTag: value.officialUpdateTag || null,
    avoidanceWindow: value.avoidanceWindow || buildEffectiveWindow(item.effectiveFrom, item.effectiveTo)
  });
}

function shouldAllowAdHocIncident(item, source) {
  const sourceLevel = item.sourceLevel || source?.sourceLevel || null;
  if (getSourceLevelRank(sourceLevel) > 2) {
    return false;
  }
  if (!item.regionScope || item.regionScope === "unknown") {
    return false;
  }

  const sanitizedValue = sanitizeAdHocIncidentValue(item);
  return Boolean(sanitizedValue.incidentCategory && (sanitizedValue.publicSafetyAdvice || sanitizedValue.officialUpdateTag));
}

function buildLocalRiskAlertRecord(item, source) {
  let expressionScope = null;
  let value = null;

  if (item.factType === "weather_now") {
    expressionScope = "descriptive_only";
    value = sanitizeWeatherNowValue(item);
  } else if (item.factType === "temporary_notice") {
    expressionScope = "existence_and_scope_only";
    value = sanitizeTemporaryNoticeValue(item, source);
  } else if (item.factType === "ad_hoc_incident") {
    if (!shouldAllowAdHocIncident(item, source)) {
      return null;
    }
    expressionScope = "generic_public_safety_only";
    value = sanitizeAdHocIncidentValue(item);
  } else {
    return null;
  }

  if (Object.keys(value).length === 0) {
    return null;
  }

  return {
    factId: item.timeFactId,
    factType: item.factType,
    sourceId: item.sourceId || item.sourceRefs[0] || null,
    sourceLevel: item.sourceLevel || source?.sourceLevel || null,
    verifiedAt: item.lastVerifiedAt || null,
    effectiveFrom: item.effectiveFrom || null,
    effectiveTo: item.effectiveTo || null,
    freshnessStatus: item.freshnessStatus,
    expressionScope,
    value
  };
}

function extractSignalTags(tags, prefix) {
  return (tags || [])
    .filter((tag) => typeof tag === "string" && tag.startsWith(prefix))
    .map((tag) => tag.slice(prefix.length))
    .filter(Boolean);
}

function buildHistoryDigest(request) {
  const recentDrafts = Array.isArray(request?.requestContext?.historyContext?.recentDrafts)
    ? request.requestContext.historyContext.recentDrafts
    : [];

  return {
    recentDraftCount: recentDrafts.length,
    recentBodies: recentDrafts
      .map((item) => String(item?.body || "").trim())
      .filter(Boolean)
      .slice(0, 3),
    recentTitles: recentDrafts
      .map((item) => String(item?.title || "").trim())
      .filter(Boolean)
      .slice(0, 3)
  };
}

function buildRequiredPointChecklist(requiredPoints) {
  return (requiredPoints || []).map((point, index) => ({
    order: index + 1,
    pointId: point.pointKey,
    pointKey: point.pointKey,
    compressedText: getCompressedRequiredPointText(point.pointKey, point.instruction),
    sourceInstruction: point.instruction
  }));
}

function findScenarioRegistryEntry(scenarioId) {
  if (!scenarioId) {
    return null;
  }

  return (getActiveScenarioRegistry().scenarios || []).find((item) => item.scenarioId === scenarioId) || null;
}

function getPackExpressionContract(packKind) {
  if (!packKind) {
    return null;
  }

  return getActiveExpressionContract().contracts?.[packKind] || null;
}

function getTrContextBriefConfig() {
  return getActivePackProfile().trContextBrief || {};
}

function getTrAuthoringPromptConfig() {
  return getActivePackProfile().trAuthoringPrompt || {};
}

function normalizeContractPointItems(items, requiredPointChecklist) {
  if (!Array.isArray(items)) {
    return [];
  }

  return items.map((item) => {
    const matchedPoint = (requiredPointChecklist || []).find((point) => point.pointId === item?.pointId);
    return compactObject({
      pointId: item?.pointId || null,
      summary: item?.summary || matchedPoint?.compressedText || matchedPoint?.sourceInstruction || null,
      keywordGroups: Array.isArray(item?.keywordGroups)
        ? item.keywordGroups.filter((group) => Array.isArray(group) && group.length > 0)
        : []
    });
  }).filter((item) => item?.pointId);
}

function normalizeContractActionItems(items) {
  if (!Array.isArray(items)) {
    return [];
  }

  return items.map((item) => compactObject({
    issueType: item?.issueType || null,
    summary: item?.summary || null,
    keywordGroups: Array.isArray(item?.keywordGroups)
      ? item.keywordGroups.filter((group) => Array.isArray(group) && group.length > 0)
      : []
  })).filter((item) => item?.issueType);
}

function buildDraftCheckContractAlignment({
  request,
  promptConfig,
  packKind,
  scenario,
  requiredPointChecklist
}) {
  const compiledContract = request?.requestContext?.draftCheckContract
    || request?.packInput?.school?.compiledRequestContext?.draftCheckContract
    || null;
  if (compiledContract) {
    return {
      packKind,
      scenario: scenario || compiledContract.scenario || "default",
      contractSource: compiledContract.contractSource || {
        artifact: "compiledDraftCheckPolicyMatrix"
      },
      strictImmutableKinds: Array.isArray(compiledContract.strictImmutableKinds)
        ? compiledContract.strictImmutableKinds.filter(Boolean)
        : [],
      exactRequired: normalizeContractPointItems(compiledContract.exactRequired, requiredPointChecklist),
      semanticRequired: normalizeContractPointItems(compiledContract.semanticRequired, requiredPointChecklist),
      actionBoundaryRequired: normalizeContractActionItems(compiledContract.actionBoundaryRequired),
      forbidden: Array.isArray(compiledContract.forbidden) ? compiledContract.forbidden.filter(Boolean) : [],
      optional: Array.isArray(compiledContract.optional) ? compiledContract.optional.filter(Boolean) : [],
      validationMatrix: compiledContract.validationMatrix && typeof compiledContract.validationMatrix === "object"
        ? JSON.parse(JSON.stringify(compiledContract.validationMatrix))
        : null,
      titlePolicy: compiledContract.titlePolicy && typeof compiledContract.titlePolicy === "object"
        ? JSON.parse(JSON.stringify(compiledContract.titlePolicy))
        : null,
      dynamicTitleSpec: compiledContract.dynamicTitleSpec && typeof compiledContract.dynamicTitleSpec === "object"
        ? JSON.parse(JSON.stringify(compiledContract.dynamicTitleSpec))
        : null
    };
  }

  const packContract = promptConfig?.draftCheckContracts?.[packKind];
  if (!packContract) {
    return null;
  }

  const scenarioContract = packContract.scenarios?.[scenario]
    || packContract.scenarios?.default
    || null;
  if (!scenarioContract) {
    return null;
  }

  const strictImmutableKinds = Array.isArray(scenarioContract.strictImmutableKinds)
    ? scenarioContract.strictImmutableKinds.filter(Boolean)
    : Array.isArray(packContract.strictImmutableKinds)
      ? packContract.strictImmutableKinds.filter(Boolean)
      : [];

  const validationMatrix = scenarioContract.validationMatrix && typeof scenarioContract.validationMatrix === "object"
    ? JSON.parse(JSON.stringify(scenarioContract.validationMatrix))
    : null;

  const titlePolicy = compactObject({
    mode: scenarioContract.titlePolicy?.mode
      || (validationMatrix?.titleFormat ? "dynamic_validation" : null),
    allowRewrite: scenarioContract.titlePolicy?.allowRewrite ?? Boolean(validationMatrix?.titleFormat),
    summary: scenarioContract.titlePolicy?.summary || null,
    issueType: validationMatrix?.titleFormat?.issueType || null
  });

  const dynamicTitleSpec = compactObject({
    keywordsAny: Array.isArray(scenarioContract.dynamicTitleSpec?.keywordsAny)
      ? scenarioContract.dynamicTitleSpec.keywordsAny.filter(Boolean)
      : Array.isArray(validationMatrix?.titleFormat?.keywordsAny)
        ? validationMatrix.titleFormat.keywordsAny.filter(Boolean)
        : [],
    maxLength: Number.isFinite(scenarioContract.dynamicTitleSpec?.maxLength)
      ? scenarioContract.dynamicTitleSpec.maxLength
      : null,
    summary: scenarioContract.dynamicTitleSpec?.summary
      || validationMatrix?.titleFormat?.summary
      || null,
    examples: Array.isArray(scenarioContract.dynamicTitleSpec?.examples)
      ? scenarioContract.dynamicTitleSpec.examples.filter(Boolean)
      : []
  });

  const contract = {
    packKind,
    scenario,
    contractSource: {
      profilePath: "packs/school-safety/profiles/school-safety-pack-profile-v1.json",
      contractPath: `trAuthoringPrompt.draftCheckContracts.${packKind}.scenarios.${scenario}`
    },
    strictImmutableKinds,
    exactRequired: normalizeContractPointItems(scenarioContract.exactRequired, requiredPointChecklist),
    semanticRequired: normalizeContractPointItems(scenarioContract.semanticRequired, requiredPointChecklist),
    actionBoundaryRequired: normalizeContractActionItems(scenarioContract.actionBoundaryRequired),
    forbidden: Array.isArray(scenarioContract.forbidden) ? scenarioContract.forbidden.filter(Boolean) : [],
    optional: Array.isArray(scenarioContract.optional) ? scenarioContract.optional.filter(Boolean) : [],
    validationMatrix,
    titlePolicy,
    dynamicTitleSpec
  };

  const hasContent = (contract.exactRequired || []).length > 0
    || (contract.semanticRequired || []).length > 0
    || (contract.actionBoundaryRequired || []).length > 0
    || (contract.forbidden || []).length > 0
    || (contract.optional || []).length > 0
    || (contract.strictImmutableKinds || []).length > 0
    || Boolean(contract.validationMatrix)
    || Boolean(contract.titlePolicy)
    || Boolean(contract.dynamicTitleSpec);

  return hasContent ? contract : null;
}

function getValueByPath(root, path) {
  if (!root || typeof path !== "string" || !path) {
    return null;
  }

  return path.split(".").reduce((current, segment) => {
    if (current && typeof current === "object" && segment in current) {
      return current[segment];
    }
    return null;
  }, root);
}

function toCompactListText(items, maxItems = 4, mapper = (item) => item) {
  return Array.isArray(items)
    ? items.slice(0, maxItems).map(mapper).filter(Boolean).join("、")
    : "";
}

function buildRegionSummary(region) {
  if (!region || typeof region !== "object") {
    return "地区信息未显式提供";
  }

  const parts = [
    region.provinceCode ? `省${region.provinceCode}` : null,
    region.cityCode ? `市${region.cityCode}` : null,
    region.districtCode ? `区${region.districtCode}` : null,
    region.campusLocale ? `校园环境${region.campusLocale}` : null
  ].filter(Boolean);

  return parts.length > 0 ? parts.join(" / ") : "地区信息未显式提供";
}

function buildLocalityGuidance(requestContext = {}, briefConfig = {}) {
  const localityBaseline = requestContext.localityBaseline || {};
  const factors = Array.isArray(localityBaseline.factors) ? localityBaseline.factors : [];
  const guidanceProfiles = briefConfig.localityGuidanceProfiles || {};
  const summaries = [];
  const seen = new Set();

  for (const factor of factors) {
    const profile = guidanceProfiles[factor];
    const summary = profile?.summary || null;
    if (!summary || seen.has(summary)) {
      continue;
    }
    seen.add(summary);
    summaries.push(summary);
  }

  if (summaries.length === 0) {
    return compactObject({
      localityGuidanceSummary: null,
      localityGuidanceGuardrail: briefConfig.localityGuidanceGuardrail || null
    });
  }

  return compactObject({
    localityGuidanceSummary: summaries.slice(0, 2).join("；"),
    localityGuidanceGuardrail: briefConfig.localityGuidanceGuardrail || null
  });
}

function buildWeatherWritingGuidance({
  briefConfig,
  dynamicSignalTypes,
  packKind,
  primaryTheme
}) {
  const signalTypes = Array.isArray(dynamicSignalTypes) ? dynamicSignalTypes : [];
  const hasWeatherSignal = signalTypes.includes("weather_now") || signalTypes.includes("warning_status");
  const roleGroup = primaryTheme === "extreme_weather_general_safety"
    ? "primaryWeather"
    : (hasWeatherSignal ? "backgroundWeather" : null);

  if (!roleGroup) {
    return compactObject({
      weatherRole: null,
      weatherRoleSummary: null,
      weatherRoleGuardrail: null
    });
  }

  const weatherProfiles = briefConfig.weatherWritingProfiles?.[roleGroup] || {};
  const selectedProfile = weatherProfiles[packKind]
    || weatherProfiles.default
    || {};

  return compactObject({
    weatherRole: roleGroup === "primaryWeather" ? "primary" : "background",
    weatherRoleSummary: selectedProfile.weatherRoleSummary || null,
    weatherRoleGuardrail: selectedProfile.weatherRoleGuardrail || null
  });
}

function buildWatchlistSummary(watchlist) {
  const items = Array.isArray(watchlist) ? watchlist : [];
  if (items.length === 0) {
    return "无次要关注项";
  }

  return items.slice(0, 4).map((item) => {
    const scenario = item.scenario || item.theme || item.scenarioId || item.signalType || "未命名项";
    const urgency = item.urgency ? `(${item.urgency})` : "";
    return `${getScenarioDisplayName(scenario)}${urgency}`;
  }).join("、");
}

function getScenarioDisplayName(scenarioId) {
  const entry = findScenarioRegistryEntry(scenarioId);
  return entry?.label || scenarioId || "未命名主题";
}

function buildThemePlanSummary(themeRecommendationPlan = null, generationPlan = null) {
  const themes = Array.isArray(themeRecommendationPlan?.themes)
    ? themeRecommendationPlan.themes
    : [];
  if (themes.length === 0) {
    const themeCount = Number(generationPlan?.requestedThemeCount || 0);
    if (themeCount > 0) {
      return `计划覆盖${themeCount}个主题，最终主题清单由推荐结果提供`;
    }
    return "未生成多主题计划";
  }
  return themes.map((theme, index) => `${index + 1}.${getScenarioDisplayName(theme)}`).join("；");
}

function buildThemeExecutionRule(themeRecommendationPlan = null, generationPlan = null) {
  const themeCount = Number(themeRecommendationPlan?.desiredThemeCount || generationPlan?.requestedThemeCount || 0);
  if (!Number.isFinite(themeCount) || themeCount <= 0) {
    return "未生成多主题计划时，按业务 Prompt 主干自然写作";
  }

  const packKind = generationPlan?.packKind || themeRecommendationPlan?.resolvedPackKind || null;
  const tagCountSemanticMeaning = generationPlan?.tagCountSemanticMeaning || themeRecommendationPlan?.tagCountSemanticMeaning || null;
  const minSentences = Number(generationPlan?.minSentencesPerTheme || 1);
  const maxSentences = Number(generationPlan?.maxSentencesPerTheme || minSentences);
  const perThemeLength = Number(generationPlan?.perThemeContentLength || 0);
  const displayMode = generationPlan?.displayMode || "ordered_blocks";

  if (packKind === "dismissal_1m" || tagCountSemanticMeaning === "action_point_count") {
    const actionPointCount = Number(generationPlan?.requestedActionPointCount || themeRecommendationPlan?.requestedActionPointCount || 3);
    const safeActionPointCount = Number.isFinite(actionPointCount) && actionPointCount > 0 ? actionPointCount : 3;
    return `正文只围绕1个主风险场景展开，[tagCount] 表示动作点数量，不表示主题数；最多写${safeActionPointCount}个马上可执行的动作点，不得扩成多个并列主题，不得输出两版备选稿`;
  }

  const requiredModules = Array.isArray(generationPlan?.requiredStructureModules) && generationPlan.requiredStructureModules.length > 0
    ? `；必须自然包含${generationPlan.requiredStructureModules.join("、")}`
    : "";
  const modeText = {
    compact_sequence: "短句顺序提醒",
    ordered_blocks: "按主题顺序展开",
    module_sections: "按主题模块展开"
  }[displayMode] || "按主题顺序展开";
  const sentenceText = minSentences === maxSentences
    ? `每个主题约${minSentences}句`
    : `每个主题约${minSentences}-${maxSentences}句`;
  const lengthText = perThemeLength > 0 ? `，每个主题约${perThemeLength}字` : "";

  return `正文必须显式覆盖${themeCount}个独立主题，采用${modeText}，${sentenceText}${lengthText}${requiredModules}；不得只展开主主题或把其他主题压成一句泛化提醒`;
}

function buildContentBudgetSummary(generationPlan = null, fallbackTargetWordLimit = null) {
  const effectiveContentLength = Number(generationPlan?.effectiveContentLength || fallbackTargetWordLimit || 0);
  if (!Number.isFinite(effectiveContentLength) || effectiveContentLength <= 0) {
    return "按当前 Pack 默认长度预算写作";
  }

  const defaultContentLength = Number(generationPlan?.defaultContentLength || 0);
  const extraThemeCount = Number(generationPlan?.extraThemeCount || 0);
  const step = Number(generationPlan?.contentLengthStepPerExtraTheme || 0);
  const parts = [`正文目标约${effectiveContentLength}字`];
  if (defaultContentLength > 0) {
    parts.push(`默认基线${defaultContentLength}字`);
  }
  if (extraThemeCount > 0 && step > 0) {
    parts.push(`因多出${extraThemeCount}个主题增加${extraThemeCount * step}字预算`);
  }
  return parts.join("；");
}

function buildOutputFormatSummary(outputRules, contextBrief, packKind) {
  if (!outputRules) {
    return "title/body/sections 三字段，禁止额外说明";
  }

  const preferredBodyShape = outputRules.preferredBodyShape || null;
  const requiredSignals = Array.isArray(outputRules.requiredSignals) ? outputRules.requiredSignals.slice(0, 4).join("、") : "";
  const forbiddenStyleHints = Array.isArray(outputRules.forbiddenStyleHints)
    ? outputRules.forbiddenStyleHints.slice(0, 4).join("、")
    : "";
  const bodyGuardrails = outputRules.bodyGuardrails || {};
  const bodyOnlySignals = Array.isArray(bodyGuardrails.keepInMetadataOnly)
    ? bodyGuardrails.keepInMetadataOnly.slice(0, 6).join("、")
    : "";
  const bodyFocus = Array.isArray(bodyGuardrails.bodyFocus)
    ? bodyGuardrails.bodyFocus.slice(0, 4).join("、")
    : "";
  const maxSections = Number.isFinite(outputRules.maxSections) ? outputRules.maxSections : null;
  const sectionKinds = Array.isArray(contextBrief?.output?.sectionKinds) ? contextBrief.output.sectionKinds.slice(0, 8).join("、") : "";
  const parts = [
    `字段仅限${Array.isArray(outputRules.allowedFields) ? outputRules.allowedFields.join("/") : "title/body/sections"}`,
    preferredBodyShape ? `结构：${preferredBodyShape}` : null,
    requiredSignals ? `必显信号：${requiredSignals}` : null,
    bodyFocus ? `正文只保留：${bodyFocus}` : null,
    bodyOnlySignals ? `仅进metadata/slots/audit：${bodyOnlySignals}` : null,
    forbiddenStyleHints ? `禁区：${forbiddenStyleHints}` : null,
    Number.isFinite(maxSections) ? `最多${maxSections}个sections` : null,
    sectionKinds ? `当前sectionKinds：${sectionKinds}` : null,
    packKind ? `默认位形：${packKind}` : null
  ].filter(Boolean);

  return parts.join("；");
}

function buildGradeWritingProfile(extension, briefConfig) {
  const gradeDetail = extension?.audience?.gradeDetail || "unknown";
  const schoolStage = extension?.audience?.schoolStage || "unknown";
  const gradeConsumptionBand = extension?.audience?.gradeConsumptionBand || "unknown";
  const audienceDepth = extension?.audience?.audienceDepth || "unknown";
  const expressionProfiles = briefConfig?.gradeExpressionProfiles || {};
  const postureRule = (briefConfig?.audiencePostureRules || []).find((rule) => {
    if (Array.isArray(rule.gradeDetails) && rule.gradeDetails.includes(gradeDetail)) {
      return true;
    }
    if (Array.isArray(rule.schoolStages) && rule.schoolStages.includes(schoolStage)) {
      return true;
    }
    return false;
  }) || {};

  function fromProfile(profileKey, fallbackProfile) {
    const resolvedProfile = expressionProfiles[profileKey]
      || expressionProfiles[gradeConsumptionBand]
      || fallbackProfile
      || expressionProfiles.default
      || {};

    return compactObject({
      gradeWritingCue: resolvedProfile.gradeWritingCue || "保持自然提醒，不要写成正式通知",
      gradeActionGranularity: resolvedProfile.gradeActionGranularity || "一个风险 + 一个动作 + 一句承接",
      gradeToneIntensity: resolvedProfile.gradeToneIntensity || "自然、稳妥、不过度口号化",
      gradeExpressionStructure: resolvedProfile.gradeExpressionStructure || "先点主风险，再写动作，最后补承接句",
      gradeActionSentenceCount: resolvedProfile.gradeActionSentenceCount || "1句动作",
      gradeReasonDepth: resolvedProfile.gradeReasonDepth || "可选轻解释",
      gradeParentCarryMode: resolvedProfile.gradeParentCarryMode || "保留一条自然承接",
      gradeSelfConstraintMode: resolvedProfile.gradeSelfConstraintMode || "按主题自然带出，不强求单列",
      gradePosture: postureRule.posture || resolvedProfile.gradePosture || profileKey || "unknown",
      gradeAudienceDepth: audienceDepth
    });
  }

  if (gradeDetail === "grade_2" || gradeConsumptionBand === "primary_lower") {
    return fromProfile("grade_2", {
      gradeWritingCue: "更偏短句和具体动作，先说怎么做，再给一句当前受众可理解的承接",
      gradeActionGranularity: "一个风险 + 一个动作 + 一句承接",
      gradeToneIntensity: "短、直、轻提醒",
      gradeExpressionStructure: "先点主风险，再给1句直接动作，最后补1句当前受众承接",
      gradeActionSentenceCount: "1句直接动作",
      gradeReasonDepth: "少抽象原因，只保留1个轻量提醒理由",
      gradeParentCarryMode: "按当前受众模式补承接",
      gradeSelfConstraintMode: "按主题自然带出，不强求单列"
    });
  }

  if (gradeDetail === "grade_7" || gradeConsumptionBand === "junior_secondary") {
    return fromProfile("grade_7", {
      gradeWritingCue: "更适合初中段表达，语气稳一点，可多一层原因和边界",
      gradeActionGranularity: "一个风险 + 两个边界动作 + 一句自我约束提醒",
      gradeToneIntensity: "稳、完整、少口号",
      gradeExpressionStructure: "先点主风险，再写2句边界或自我约束动作，可补1句原因，最后保留较轻承接",
      gradeActionSentenceCount: "2句边界动作",
      gradeReasonDepth: "允许补1层原因或后果边界",
      gradeParentCarryMode: "承接保留但更轻，不抢主位",
      gradeSelfConstraintMode: "建议显式补1句自我约束"
    });
  }

  if (gradeConsumptionBand === "primary_middle") {
    return fromProfile("primary_middle", {
      gradeWritingCue: "先说风险，再补一个具体动作和一个简单原因",
      gradeActionGranularity: "一个风险 + 一个动作 + 一个简短原因",
      gradeToneIntensity: "自然、清楚、不过度展开",
      gradeExpressionStructure: "先点主风险，再写1句动作，可补1句简单原因，最后留1句承接",
      gradeActionSentenceCount: "1句动作",
      gradeReasonDepth: "允许1句简短原因",
      gradeParentCarryMode: "保留1句当前受众承接",
      gradeSelfConstraintMode: "如主题适合，可轻带1句自我提醒"
    });
  }

  if (gradeConsumptionBand === "primary_upper") {
    return fromProfile("primary_upper", {
      gradeWritingCue: "可以适度补一句原因或自查提醒，但仍要保持简洁",
      gradeActionGranularity: "一个风险 + 一个动作 + 一句原因或自查",
      gradeToneIntensity: "简洁、稳妥、稍作解释",
      gradeExpressionStructure: "先点主风险，再写1句动作，可补1句原因或自查，最后留轻量承接",
      gradeActionSentenceCount: "1句动作 + 1句原因或自查",
      gradeReasonDepth: "允许1句原因或自查",
      gradeParentCarryMode: "保留轻量承接",
      gradeSelfConstraintMode: "可带1句自查或自我约束"
    });
  }

  return fromProfile("default", {
    gradeWritingCue: "保持自然提醒，不要写成正式通知",
    gradeActionGranularity: "一个风险 + 一个动作 + 一句承接",
    gradeToneIntensity: "自然、稳妥、不过度口号化",
    gradeExpressionStructure: "先点主风险，再写动作，最后补承接句",
    gradeActionSentenceCount: "1句动作",
    gradeReasonDepth: "可选轻解释",
    gradeParentCarryMode: "保留一条自然承接",
    gradeSelfConstraintMode: "按主题自然带出，不强求单列"
  });
}

function buildResolvedContextSlots({
  contextBrief,
  packRuntime,
  packExpressionContract,
  renderPayload,
  promptConfig
}) {
  const schema = Array.isArray(promptConfig?.contextSlotSchema) ? promptConfig.contextSlotSchema : [];
  const root = {
    context_brief: contextBrief || {},
    pack_runtime: packRuntime || {},
    pack_expression_contract: packExpressionContract || {},
    render_payload: renderPayload || {}
  };

  const outputRules = promptConfig?.outputFormatRules?.[packRuntime?.packKind]
    || promptConfig?.outputFormatRules?.default
    || null;
  const resolved = {};

  for (const slotDef of schema) {
    const slotKey = slotDef?.slotKey;
    if (!slotKey) {
      continue;
    }

    const rawValue = getValueByPath(root, slotDef.sourcePath);
    let value = rawValue;

    switch (slotDef.transform) {
      case "region_summary":
        value = buildRegionSummary(rawValue);
        break;
      case "watchlist_summary":
        value = buildWatchlistSummary(rawValue);
        break;
      case "join_list":
        value = Array.isArray(rawValue) ? rawValue.filter(Boolean).join("、") : (rawValue || "");
        break;
      default:
        break;
    }

    if (value === null || value === undefined || value === "") {
      value = slotDef.defaultValue || null;
    }

    resolved[slotKey] = value;
  }

  resolved.outputFormatSummary = buildOutputFormatSummary(
    outputRules,
    contextBrief,
    packRuntime?.packKind || packExpressionContract?.packKind || null
  );
  resolved.promptTargetCount = Array.isArray(contextBrief?.output?.sectionKinds)
    ? contextBrief.output.sectionKinds.length
    : null;
  resolved.promptFocusSummary = [
    resolved.primaryTheme,
    resolved.secondaryWatchlistSummary,
    resolved.timeWindowLabel
  ].filter(Boolean).join("；");

  return resolved;
}

function getRequestSchoolPromptFields(request) {
  const schoolInput = request?.packInput?.school || {};
  const frontendPromptFields = request?.frontendPromptFields || {};
  const generationPlan = schoolInput?.compiledRequestContext?.generationPlan || {};
  const semanticTagCount = generationPlan.tagCountSemanticMeaning === "action_point_count"
    ? generationPlan.requestedActionPointCount
    : generationPlan.tagCountSemanticMeaning === "theme_module_count"
      ? generationPlan.requestedThemeModuleCount
      : generationPlan.requestedThemeCount;
  const rawContentLength = schoolInput.contentLength
    ?? schoolInput.contentLenth
    ?? frontendPromptFields.contentLength
    ?? frontendPromptFields.contentLenth
    ?? null;
  const plannedContentLength = generationPlan.effectiveContentLength ?? null;
  const resolvedContentLength = Number.isFinite(Number(rawContentLength)) && Number.isFinite(Number(plannedContentLength))
    ? Math.max(Number(rawContentLength), Number(plannedContentLength))
    : (rawContentLength ?? plannedContentLength ?? null);

  return {
    datetime: schoolInput.datetime || frontendPromptFields.datetime || null,
    prv: schoolInput.prv || frontendPromptFields.prv || null,
    city: schoolInput.city || frontendPromptFields.city || null,
    grade: schoolInput.grade || frontendPromptFields.grade || null,
    scene: schoolInput.scene || frontendPromptFields.scene || null,
    appellation: schoolInput.appellation || frontendPromptFields.appellation || null,
    tagCount: semanticTagCount ?? schoolInput.tagCount ?? frontendPromptFields.tagCount ?? null,
    contentLength: resolvedContentLength
  };
}

function resolveAudienceMaterialModeFromRequestContext(request, contextBrief) {
  return resolveAudienceMaterialMode(
    request?.requestContext?.audienceMode
      || contextBrief?.audience?.audienceMode
      || contextBrief?.sceneBundle?.audienceMode
      || contextBrief?.voice?.audienceMode
      || null
  );
}

function buildBusinessPromptAssetSlotValues({ request, contextBrief, resolvedSlots }) {
  const requestFields = getRequestSchoolPromptFields(request);
  const audienceMaterialMode = resolveAudienceMaterialModeFromRequestContext(request, contextBrief);
  const requestTagCount = Number(requestFields.tagCount);
  const requestContentLength = Number(requestFields.contentLength);
  const resolvedTagCount = Number.isFinite(requestTagCount) && requestTagCount > 0
    ? requestTagCount
    : (contextBrief?.topic?.plannedThemeCount ?? resolvedSlots?.promptTargetCount ?? "");
  const resolvedContentLength = Number.isFinite(requestContentLength) && requestContentLength > 0
    ? requestContentLength
    : (contextBrief?.voice?.targetWordLimit ?? resolvedSlots?.targetWordLimit ?? "");

  return {
    datetime: requestFields.datetime
      || [contextBrief?.timeWindow?.currentDate, contextBrief?.timeWindow?.timeWindowLabel].filter(Boolean).join("，")
      || contextBrief?.timeWindow?.currentDate
      || "",
    prv: requestFields.prv || "",
    city: requestFields.city || "",
    grade: requestFields.grade || resolvedSlots?.gradeLabel || resolvedSlots?.audienceLabel || "",
    scene: requestFields.scene
      || contextBrief?.timeWindow?.reminderReason
      || resolvedSlots?.promptFocusSummary
      || "",
    appellation: requestFields.appellation
      || resolvedSlots?.salutation
      || (audienceMaterialMode === "student_oral" ? "同学们" : ""),
    tagCount: resolvedTagCount,
    contentLength: resolvedContentLength
  };
}

function renderBusinessPromptAssetLine(line, slotValues) {
  if (typeof line !== "string") {
    return null;
  }

  return line.replace(/\[([a-zA-Z]+)\]/g, (_, key) => {
    const value = slotValues?.[key];
    if (value === null || value === undefined) {
      return "";
    }
    return String(value);
  });
}

function buildRenderedBusinessPromptAsset(packKind, promptConfig, request, contextBrief, resolvedSlots) {
  const audienceMode = resolveAudienceMaterialModeFromRequestContext(request, contextBrief);
  const asset = getBusinessPromptAsset(packKind, promptConfig, {
    audienceMode
  });
  const slotValues = buildBusinessPromptAssetSlotValues({
    request,
    contextBrief,
    resolvedSlots
  });
  const renderedPromptLines = Array.isArray(asset.promptLines)
    ? asset.promptLines.map((line) => renderBusinessPromptAssetLine(line, slotValues))
    : [];

  return compactObject({
    assetId: asset.assetId || null,
    assetPath: asset.assetPath || null,
    packKind: asset.packKind || packKind,
    sourceOfTruth: asset.sourceOfTruth || null,
    sourceDocument: asset.sourceDocument || null,
    dynamicFields: Array.isArray(asset.dynamicFields) ? asset.dynamicFields.slice(0, 12) : [],
    slotValues,
    promptText: renderedPromptLines.join("\n"),
    promptLines: renderedPromptLines
  });
}

function buildSelectedAuthoringTemplate(packKind, promptConfig, resolvedSlots, request, contextBrief) {
  const template = promptConfig?.authoringPromptTemplates?.[packKind]
    || promptConfig?.authoringPromptTemplates?.default
    || null;
  const audienceMaterialMode = resolveAudienceMaterialModeFromRequestContext(request, contextBrief);

  if (!template) {
    return null;
  }

  const businessPromptAsset = buildRenderedBusinessPromptAsset(
    packKind,
    promptConfig,
    request,
    contextBrief,
    resolvedSlots
  );

  const selectedTemplatePromptLines = selectAudienceScopedArray(
    template.promptLines,
    template.promptLinesByAudienceMode,
    audienceMaterialMode
  );
  const templatePromptLines = Array.isArray(selectedTemplatePromptLines)
    ? selectedTemplatePromptLines.map((line) => {
      if (typeof line !== "string") {
        return null;
      }
      return line.replace(/\{\{([^}]+)\}\}/g, (_, slotKey) => {
        const value = resolvedSlots?.[slotKey.trim()];
        if (Array.isArray(value)) {
          return value.join("、");
        }
        if (value === null || value === undefined || value === "") {
          return "";
        }
        return String(value);
      });
    }).filter(Boolean)
    : [];
  const promptLines = [
    `业务原 Prompt 主干（资产：${businessPromptAsset.assetId}）：`,
    ...businessPromptAsset.promptLines,
    "以下系统增强只允许填槽、补强和编排，不能改写上面的业务原 Prompt 主干。",
    ...templatePromptLines
  ];

  return compactObject({
    packKind,
    slotSequence: Array.isArray(template.slotSequence) ? template.slotSequence.slice(0, 24) : [],
    toneHint: template.toneHint || null,
    structureHint: template.structureHint || null,
    styleHints: Array.isArray(template.styleHints) ? template.styleHints.slice(0, 6) : [],
    businessPromptAsset,
    promptLines
  });
}

function buildPackAuthoringPrompt({
  request,
  contextBrief,
  packRuntime,
  packExpressionContract,
  renderPayload,
  draftCheckContract
}) {
  const promptConfig = getTrAuthoringPromptConfig();
  const packKind = packRuntime?.packKind || packExpressionContract?.packKind || contextBrief?.packKindDecision?.resolvedPackKind || null;
  if (!promptConfig || !packKind) {
    return null;
  }

  const resolvedSlots = buildResolvedContextSlots({
    contextBrief,
    packRuntime,
    packExpressionContract,
    renderPayload,
    promptConfig
  });
  const selectedTemplate = buildSelectedAuthoringTemplate(
    packKind,
    promptConfig,
    resolvedSlots,
    request,
    contextBrief
  );
  const outputRules = promptConfig?.outputFormatRules?.[packKind]
    || promptConfig?.outputFormatRules?.default
    || null;
  const repairStrategies = promptConfig?.repairStrategies?.[packKind]
    || promptConfig?.repairStrategies?.default
    || null;

  return compactObject({
    schemaVersion: promptConfig.schemaVersion || "school_safety_tr_authoring_prompt_v1",
    packKind,
    contextSlotSchema: Array.isArray(promptConfig.contextSlotSchema)
      ? promptConfig.contextSlotSchema.slice(0, 40)
      : [],
    resolvedContextSlots: resolvedSlots,
    businessPromptAsset: selectedTemplate?.businessPromptAsset || null,
    selectedTemplate,
    outputFormatRules: outputRules,
    repairStrategies,
    draftCheckContract
  });
}

function compactRuntimeText(value, maxLength = 180) {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) {
    return null;
  }
  if (text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, Math.max(0, maxLength - 1))}…`;
}

function compactRuntimeSlotValue(value) {
  if (value === null || value === undefined) {
    return null;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 6).map((item) => compactRuntimeSlotValue(item)).filter(Boolean);
  }
  if (typeof value === "object") {
    return compactObject(
      Object.fromEntries(
        Object.entries(value)
          .slice(0, 12)
          .map(([key, current]) => [key, compactRuntimeSlotValue(current)])
      )
    );
  }
  if (typeof value === "string") {
    return compactRuntimeText(value, 120);
  }
  return value;
}

function buildRuntimeExecutionContextBrief(contextBrief = null) {
  if (!contextBrief || typeof contextBrief !== "object") {
    return null;
  }

  return compactObject({
    packKindDecision: compactObject({
      resolvedPackKind: contextBrief.packKindDecision?.resolvedPackKind || null,
      defaultPackKindByTimeSlot: contextBrief.packKindDecision?.defaultPackKindByTimeSlot || null,
      selectionMode: contextBrief.packKindDecision?.selectionMode || null
    }),
    audience: compactObject({
      audienceLabel: contextBrief.audience?.audienceLabel || null,
      gradeLabel: contextBrief.audience?.gradeLabel || null,
      salutation: contextBrief.audience?.salutation || null,
      gradeWritingCue: compactRuntimeText(contextBrief.audience?.gradeWritingCue || "", 90),
      gradeActionGranularity: contextBrief.audience?.gradeActionGranularity || null,
      gradeToneIntensity: contextBrief.audience?.gradeToneIntensity || null,
      gradeExpressionStructure: compactRuntimeText(contextBrief.audience?.gradeExpressionStructure || "", 90),
      gradeParentCarryMode: contextBrief.audience?.gradeParentCarryMode || null
    }),
    timeWindow: compactObject({
      timeWindowLabel: contextBrief.timeWindow?.timeWindowLabel || null,
      reminderReason: compactRuntimeText(contextBrief.timeWindow?.reminderReason || "", 90),
      isWeekend: contextBrief.timeWindow?.isWeekend ?? null,
      isHolidayAnchorWindow: contextBrief.timeWindow?.isHolidayAnchorWindow ?? null
    }),
    region: compactObject({
      localityGuidanceSummary: compactRuntimeText(contextBrief.region?.localityGuidanceSummary || "", 90),
      localityGuidanceGuardrail: compactRuntimeText(contextBrief.region?.localityGuidanceGuardrail || "", 90)
    }),
    topic: compactObject({
      primaryTheme: contextBrief.topic?.primaryTheme || null,
      plannedThemeCount: contextBrief.topic?.plannedThemeCount || null,
      plannedThemeSummary: compactRuntimeText(contextBrief.topic?.plannedThemeSummary || "", 120),
      themeExecutionRule: compactRuntimeText(contextBrief.topic?.themeExecutionRule || "", 160),
      secondaryWatchlist: Array.isArray(contextBrief.topic?.secondaryWatchlist)
        ? contextBrief.topic.secondaryWatchlist.slice(0, 6)
        : []
    }),
    dynamicFacts: compactObject({
      weatherRoleSummary: compactRuntimeText(contextBrief.dynamicFacts?.weatherRoleSummary || "", 90),
      weatherRoleGuardrail: compactRuntimeText(contextBrief.dynamicFacts?.weatherRoleGuardrail || "", 90),
      warningTags: Array.isArray(contextBrief.dynamicFacts?.warningTags)
        ? contextBrief.dynamicFacts.warningTags.slice(0, 6)
        : []
    }),
    voice: compactObject({
      audienceFacingLabel: contextBrief.voice?.audienceFacingLabel || null,
      parentGroupToneGoal: compactRuntimeText(contextBrief.voice?.parentGroupToneGoal || "", 90),
      parentGroupToneGuardrail: compactRuntimeText(contextBrief.voice?.parentGroupToneGuardrail || "", 90),
      targetWordLimit: contextBrief.voice?.targetWordLimit || null
    }),
    output: compactObject({
      titleRequired: contextBrief.output?.titleRequired ?? null,
      bodyRequired: contextBrief.output?.bodyRequired ?? null,
      noExtraNotes: contextBrief.output?.noExtraNotes ?? null
    })
  });
}

function buildRuntimeExecutionPackAuthoringPrompt(packAuthoringPrompt = null) {
  if (!packAuthoringPrompt || typeof packAuthoringPrompt !== "object") {
    return null;
  }

  return compactObject({
    packKind: packAuthoringPrompt.packKind || null,
    selectedTemplate: compactObject({
      templateId: packAuthoringPrompt.selectedTemplate?.templateId || null,
      promptLines: Array.isArray(packAuthoringPrompt.selectedTemplate?.promptLines)
        ? packAuthoringPrompt.selectedTemplate.promptLines.slice(0, 16).map((item) => compactRuntimeText(item, 180)).filter(Boolean)
        : []
    }),
    resolvedContextSlots: compactObject(
      Object.fromEntries(
        Object.entries(packAuthoringPrompt.resolvedContextSlots || {})
          .slice(0, 18)
          .map(([key, value]) => [key, compactRuntimeSlotValue(value)])
      )
    ),
    outputFormatRules: compactObject({
      allowedFields: Array.isArray(packAuthoringPrompt.outputFormatRules?.allowedFields)
        ? packAuthoringPrompt.outputFormatRules.allowedFields.slice(0, 8)
        : [],
      titleRequired: packAuthoringPrompt.outputFormatRules?.titleRequired ?? null,
      bodyRequired: packAuthoringPrompt.outputFormatRules?.bodyRequired ?? null,
      sectionsAllowed: packAuthoringPrompt.outputFormatRules?.sectionsAllowed ?? null,
      noExtraNotes: packAuthoringPrompt.outputFormatRules?.noExtraNotes ?? null,
      deliveryShape: packAuthoringPrompt.outputFormatRules?.deliveryShape || null,
      paragraphizationPolicy: packAuthoringPrompt.outputFormatRules?.paragraphizationPolicy || null,
      leadPolicy: packAuthoringPrompt.outputFormatRules?.leadPolicy || null,
      bodyParagraphPolicy: packAuthoringPrompt.outputFormatRules?.bodyParagraphPolicy || null,
      closingPolicy: packAuthoringPrompt.outputFormatRules?.closingPolicy || null,
      transitionPolicy: packAuthoringPrompt.outputFormatRules?.transitionPolicy || null,
      paragraphMergePolicy: packAuthoringPrompt.outputFormatRules?.paragraphMergePolicy || null
    }),
    repairStrategies: compactObject({
      repairPriority: Array.isArray(packAuthoringPrompt.repairStrategies?.repairPriority)
        ? packAuthoringPrompt.repairStrategies.repairPriority.slice(0, 8)
        : [],
      keepStable: Array.isArray(packAuthoringPrompt.repairStrategies?.keepStable)
        ? packAuthoringPrompt.repairStrategies.keepStable.slice(0, 8)
        : [],
      repairPatchPolicy: packAuthoringPrompt.repairStrategies?.repairPatchPolicy || null,
      finisherPatchPolicy: packAuthoringPrompt.repairStrategies?.finisherPatchPolicy || null
    })
  });
}

function buildRuntimeExecutionPlan({
  contextBrief,
  packAuthoringPrompt,
  generationPlan,
  themeRecommendationPlan,
  packRuntime,
  targetWordLimit,
  compiledGenerationTaskPlan
}) {
  const packKind = packRuntime?.packKind || contextBrief?.packKindDecision?.resolvedPackKind || null;
  const executionTier = deriveRuntimeExecutionTier({
    packKind,
    targetWordLimit,
    generationPlan
  });

  return compactObject({
    packKind,
    targetWordLimit: targetWordLimit || null,
    executionTier,
    nodeExecutionPlans: buildRuntimeNodeExecutionPlans({
      executionTier,
      packKind,
      targetWordLimit
    }),
    generationPlan: generationPlan ? compactObject({
      packKind: generationPlan.packKind || null,
      requestedThemeCount: generationPlan.requestedThemeCount || null,
      requestedActionPointCount: generationPlan.requestedActionPointCount || null,
      requestedThemeModuleCount: generationPlan.requestedThemeModuleCount || null,
      tagCountSemanticMeaning: generationPlan.tagCountSemanticMeaning || null,
      effectiveContentLength: generationPlan.effectiveContentLength || null,
      minSentencesPerTheme: generationPlan.minSentencesPerTheme || null,
      maxSentencesPerTheme: generationPlan.maxSentencesPerTheme || null,
      displayMode: generationPlan.displayMode || null,
      requiredStructureModules: Array.isArray(generationPlan.requiredStructureModules)
        ? generationPlan.requiredStructureModules.slice(0, 8)
        : []
    }) : null,
    themeRecommendationPlan: themeRecommendationPlan ? compactObject({
      desiredThemeCount: themeRecommendationPlan.desiredThemeCount || null,
      themes: Array.isArray(themeRecommendationPlan.themes)
        ? themeRecommendationPlan.themes.slice(0, 8).map((item) => compactObject({
          scenario: item.scenario || null,
          weight: item.weight || null,
          priority: item.priority || null
        }))
        : []
    }) : null,
    compiledGenerationTaskPlan: compiledGenerationTaskPlan || null,
    contextBrief: buildRuntimeExecutionContextBrief(contextBrief),
    packAuthoringPrompt: buildRuntimeExecutionPackAuthoringPrompt(packAuthoringPrompt)
  });
}

function deriveRuntimeExecutionTier({
  packKind,
  targetWordLimit,
  generationPlan
}) {
  const requestedThemeCount = Number(generationPlan?.requestedThemeCount || 0);
  const numericTargetWordLimit = Number(targetWordLimit || 0);

  if (packKind === "dismissal_1m" && requestedThemeCount <= 4 && numericTargetWordLimit <= 320) {
    return "short";
  }

  if (packKind === "holiday_30m" || numericTargetWordLimit >= 420 || requestedThemeCount >= 6) {
    return "long";
  }

  if (packKind === "weekly_5m" || numericTargetWordLimit >= 180 || requestedThemeCount >= 4) {
    return "medium";
  }

  return "short";
}

function buildRuntimeNodeExecutionPlans({
  executionTier,
  packKind,
  targetWordLimit
}) {
  const firstDraftPlan = buildFirstDraftNodeExecutionPlan({
    executionTier,
    packKind,
    targetWordLimit
  });
  const repairPlan = buildRepairNodeExecutionPlan({
    executionTier,
    packKind,
    targetWordLimit
  });

  return compactObject({
    firstDraft: firstDraftPlan,
    repair: repairPlan
  });
}

function buildFirstDraftNodeExecutionPlan({
  executionTier,
  packKind,
  targetWordLimit
}) {
  // 这里先按位形做临时止血预算，优先恢复首稿可用；后续仍要继续压回前端可接受时延。
  if (executionTier === "short") {
    return compactObject({
      executionTier,
      strategy: "single_pass",
      fallbackMode: "retry_compact",
      stages: [
        compactObject({
          stageId: "compose_direct",
          mode: "short_direct",
          timeoutMs: 10000,
          maxTokens: Math.min(Math.max(Number(targetWordLimit || 160), 520), 760)
        })
      ]
    });
  }

  if (executionTier === "medium") {
    return compactObject({
      executionTier,
      strategy: "staged_outline_then_expand",
      fallbackMode: "retry_compact",
      stages: [
        {
          stageId: "outline_scaffold",
          mode: "medium_outline",
          timeoutMs: 6800,
          maxTokens: 420
        },
        {
          stageId: "body_expand",
          mode: "medium_expand",
          timeoutMs: 9000,
          maxTokens: 620
        }
      ]
    });
  }

  return compactObject({
    executionTier,
    strategy: "staged_outline_then_expand",
    fallbackMode: "retry_compact",
    stages: [
      {
        stageId: "outline_scaffold",
        mode: "long_outline",
        timeoutMs: 7200,
        maxTokens: packKind === "holiday_30m" ? 520 : 460
      },
      {
        stageId: "section_expand",
        mode: "long_expand",
        timeoutMs: 10200,
        maxTokens: Math.max(620, Math.min(Number(targetWordLimit || 520), 760))
      }
    ]
  });
}

function buildRepairNodeExecutionPlan({
  executionTier,
  packKind,
  targetWordLimit
}) {
  const isHolidayLongRepair = executionTier === "long" || packKind === "holiday_30m";

  return compactObject({
    executionTier,
    strategy: "focused_patch",
    fallbackMode: "retry_compact",
    stages: [
      {
        stageId: "failed_point_patch",
        mode: isHolidayLongRepair ? "repair_patch_long" : "repair_patch",
        timeoutMs: isHolidayLongRepair ? 7800 : 4500,
        maxTokens: isHolidayLongRepair
          ? Math.max(620, Math.min(Number(targetWordLimit || 1000), 760))
          : 520
      }
    ]
  });
}

function buildTrContextBrief({
  request,
  extension,
  packRuntime,
  packExpressionContract,
  renderPayload,
  dynamicCheckedFacts
}) {
  const briefConfig = getTrContextBriefConfig();
  const requestContext = {
    ...(request?.requestContext || {}),
    ...(extension?.requestContext || {})
  };
  const businessPromptTemplateSelection = requestContext.businessPromptTemplateSelection || null;
  const packKind = packRuntime?.packKind || packExpressionContract?.packKind || null;
  const packKindProfiles = briefConfig.packKindProfiles || {};
  const packKindProfile = packKindProfiles[packKind] || packKindProfiles.default || {};
  const audienceMapping = briefConfig.audienceMappings?.[extension?.audience?.primaryGroup]
    || briefConfig.audienceMappings?.default
    || {};
  const gradeMapping = briefConfig.gradeMappings?.[extension?.audience?.gradeDetail] || {};
  const inferredTimeSlot = extractSignalTags(extension?.audience?.specialConsiderations, "time_slot:")[0]
    || packKindProfile.defaultTimeSlot
    || (packKind === "dismissal_1m"
      ? "dismissal_window"
      : (packKind === "weekly_5m"
        ? "weekly_window"
        : (packKind === "holiday_30m" ? "holiday_anchor_window" : "default")));
  const timeWindowMapping = briefConfig.timeWindowMappings?.[inferredTimeSlot]
    || briefConfig.timeWindowMappings?.default
    || {};
  const weatherMapping = briefConfig.weatherMappings || {};
  const selectedDynamicFactTypes = Object.entries(dynamicCheckedFacts || {})
    .filter(([, value]) => Array.isArray(value) && value.length > 0)
    .map(([key]) => key);
  const dynamicSignalTypes = [];
  if (Array.isArray(dynamicCheckedFacts?.warningFacts) && dynamicCheckedFacts.warningFacts.length > 0) {
    dynamicSignalTypes.push("warning_status");
  }
  if (Array.isArray(dynamicCheckedFacts?.localRiskAlerts) && dynamicCheckedFacts.localRiskAlerts.length > 0) {
    dynamicSignalTypes.push(...dynamicCheckedFacts.localRiskAlerts.map((item) => item.factType).filter(Boolean));
  }
  if (Array.isArray(dynamicCheckedFacts?.holidayFacts) && dynamicCheckedFacts.holidayFacts.length > 0) {
    dynamicSignalTypes.push("holiday_window");
  }
  if (Array.isArray(dynamicCheckedFacts?.timeFacts) && dynamicCheckedFacts.timeFacts.length > 0) {
    dynamicSignalTypes.push(...dynamicCheckedFacts.timeFacts.map((item) => item.factType).filter(Boolean));
  }

  const primaryRecommendation = requestContext.primaryRecommendation || null;
  const secondaryWatchlist = Array.isArray(requestContext.secondaryWatchlist)
    ? requestContext.secondaryWatchlist.slice(0, 5).map((item) => compactObject({
      scenario: item.scenario || item.theme || item.scenarioId || null,
      signalType: item.signalType || item.factType || null,
      packKind: item.packKind || null,
      urgency: item.urgency || null,
      sourceBaselineId: item.sourceMeta?.baselineId || null,
      reasonCodes: Array.isArray(item.reasonCodes) ? item.reasonCodes.slice(0, 3) : []
    }))
    : [];
  const resolvedPackKind = packRuntime?.packKind || packExpressionContract?.packKind || null;
  const defaultPackKind = briefConfig.defaultPackKindByTimeSlot?.[inferredTimeSlot] || null;
  const gradeWritingProfile = buildGradeWritingProfile(extension, briefConfig);
  const localityGuidance = buildLocalityGuidance(requestContext, briefConfig);
  const audienceMaterialMode = resolveAudienceMaterialMode(requestContext.audienceMode);
  const weatherWritingGuidance = buildWeatherWritingGuidance({
    briefConfig,
    dynamicSignalTypes,
    packKind: resolvedPackKind,
    primaryTheme: primaryRecommendation?.scenario || extension?.scenario?.primary || null
  });
  const voiceMaterials = packKindProfile.audienceModeVoiceMaterials || null;
  const parentGroupToneGoal = selectAudienceScopedValue(
    packKindProfile.parentGroupToneGoal || packKindProfile.outputGoal || null,
    voiceMaterials ? {
      parent_group: voiceMaterials.parent_group?.parentGroupToneGoal ?? null,
      student_oral: voiceMaterials.student_oral?.parentGroupToneGoal ?? null
    } : null,
    audienceMaterialMode,
    {
      fallbackMode: "default"
    }
  );
  const parentGroupToneGuardrail = selectAudienceScopedValue(
    packKindProfile.parentGroupToneGuardrail || null,
    voiceMaterials ? {
      parent_group: voiceMaterials.parent_group?.parentGroupToneGuardrail ?? null,
      student_oral: voiceMaterials.student_oral?.parentGroupToneGuardrail ?? null
    } : null,
    audienceMaterialMode,
    {
      fallbackMode: "default"
    }
  );
  const holidayLongFormGuardrail = selectAudienceScopedValue(
    packKindProfile.holidayLongFormGuardrail || null,
    voiceMaterials ? {
      parent_group: voiceMaterials.parent_group?.holidayLongFormGuardrail ?? null,
      student_oral: voiceMaterials.student_oral?.holidayLongFormGuardrail ?? null
    } : null,
    audienceMaterialMode,
    {
      fallbackMode: "default"
    }
  );
  const themeRecommendationPlan = requestContext.themeRecommendationPlan || null;
  const generationPlan = requestContext.generationPlan || request?.packInput?.school?.compiledRequestContext?.generationPlan || null;
  const sceneBundle = requestContext.sceneBundle || request?.packInput?.school?.compiledRequestContext?.sceneBundle || null;
  const compiledGenerationTaskPlan = requestContext.compiledGenerationTaskPlan
    || request?.packInput?.school?.compiledRequestContext?.compiledGenerationTaskPlan
    || null;
  const targetWordLimit = generationPlan?.effectiveContentLength
    || packKindProfile.targetWordLimit
    || packExpressionContract?.lengthPolicy?.targetRange?.[1]
    || null;
  const plannedThemeCount = themeRecommendationPlan?.desiredThemeCount
    || generationPlan?.requestedThemeCount
    || null;
  const plannedThemeSummary = buildThemePlanSummary(themeRecommendationPlan, generationPlan);
  const themeExecutionRule = buildThemeExecutionRule(themeRecommendationPlan, generationPlan);
  const contentBudgetSummary = buildContentBudgetSummary(generationPlan, targetWordLimit);
  const hasMultiThemePlan = Number(plannedThemeCount) > 1;
  const compiledWeatherRole = (() => {
    const role = sceneBundle?.weatherRole?.role || null;
    if (role === "primary_line" || role === "primary_or_core_enhancement") {
      return "primary";
    }
    if (role === "background_or_candidate" || role === "background_only") {
      return "background";
    }
    return null;
  })();
  const compiledWeatherSummary = sceneBundle?.weatherRole?.signalTerms?.length
    ? `天气角色由 scene bundle 编译为 ${sceneBundle.weatherRole.role}，触发词：${sceneBundle.weatherRole.signalTerms.join("、")}。`
    : null;

  return compactObject({
    schemaVersion: briefConfig.schemaVersion || "school_safety_tr_context_brief_v1",
    packKindDecision: compactObject({
      selectionMode: businessPromptTemplateSelection?.selectionMode
        || (packRuntime?.explicitRequested
          ? "explicit"
          : (resolvedPackKind ? "default_by_context" : "unresolved")),
      selectionSource: businessPromptTemplateSelection?.selectionSource || null,
      selectionReason: businessPromptTemplateSelection?.selectionReason || null,
      businessPromptBackboneSummary: businessPromptTemplateSelection?.businessPromptBackboneSummary || null,
      evidenceTerms: Array.isArray(businessPromptTemplateSelection?.evidenceTerms)
        ? businessPromptTemplateSelection.evidenceTerms.slice(0, 6)
        : [],
      explicitRequested: Boolean(packRuntime?.explicitRequested),
      requestedPackKind: businessPromptTemplateSelection?.requestedPackKind || null,
      resolvedPackKind,
      defaultPackKindByTimeSlot: defaultPackKind,
      inferredTimeSlot,
      packFamily: packRuntime?.packFamily || null,
      matchedRuleIds: Array.isArray(packRuntime?.matchedRuleIds) ? packRuntime.matchedRuleIds.slice(0, 8) : []
    }),
    audience: compactObject({
      primaryGroup: extension?.audience?.primaryGroup || null,
      audienceLabel: gradeMapping.audienceLabel
        || audienceMapping.audienceLabel
        || (extension?.audience?.primaryGroup ? `${extension.audience.primaryGroup}群` : null),
      schoolStage: extension?.audience?.schoolStage || null,
      gradeDetail: extension?.audience?.gradeDetail || null,
      gradeLabel: gradeMapping.gradeLabel || null,
      gradeConsumptionBand: extension?.audience?.gradeConsumptionBand || null,
      audienceDepth: extension?.audience?.audienceDepth || null,
      ageBand: extension?.audience?.ageBand || null,
      audienceMode: requestContext.audienceMode || null,
      salutation: gradeMapping.salutation || audienceMapping.salutation || null,
      gradeWritingCue: gradeWritingProfile.gradeWritingCue || null,
      gradeActionGranularity: gradeWritingProfile.gradeActionGranularity || null,
      gradeToneIntensity: gradeWritingProfile.gradeToneIntensity || null,
      gradeExpressionStructure: gradeWritingProfile.gradeExpressionStructure || null,
      gradeActionSentenceCount: gradeWritingProfile.gradeActionSentenceCount || null,
      gradeReasonDepth: gradeWritingProfile.gradeReasonDepth || null,
      gradeParentCarryMode: gradeWritingProfile.gradeParentCarryMode || null,
      gradeSelfConstraintMode: gradeWritingProfile.gradeSelfConstraintMode || null,
      gradePosture: gradeWritingProfile.gradePosture || null
    }),
    timeWindow: compactObject({
      requestTime: extension?.timeContext?.requestTime || null,
      timezone: extension?.timeContext?.timezone || null,
      currentDate: request?.timeContext?.requestTime ? String(request.timeContext.requestTime).slice(0, 10) : null,
      weekday: timeWindowMapping.weekday || null,
      timeSlot: inferredTimeSlot,
      timeWindowLabel: timeWindowMapping.timeWindowLabel || null,
      reminderReason: timeWindowMapping.reminderReason || null,
      isWeekend: Boolean(timeWindowMapping.isWeekend),
      isHolidayAnchorWindow: inferredTimeSlot === "holiday_anchor_window",
      isDismissalWindow: inferredTimeSlot === "dismissal_window",
      isWeeklyWindow: inferredTimeSlot === "weekly_window"
    }),
    region: compactObject({
      countryCode: extension?.region?.countryCode || null,
      provinceCode: extension?.region?.provinceCode || null,
      cityCode: extension?.region?.cityCode || null,
      districtCode: extension?.region?.districtCode || null,
      regionPrecision: extension?.region?.regionPrecision || null,
      campusLocale: extension?.requestContext?.campusLocale || "unknown",
      localityBaselineId: requestContext.localityBaseline?.primaryBaselineId || null,
      localityFactors: Array.isArray(requestContext.localityBaseline?.factors)
        ? requestContext.localityBaseline.factors.slice(0, 8)
        : [],
      localityGuidanceSummary: localityGuidance.localityGuidanceSummary || null,
      localityGuidanceGuardrail: localityGuidance.localityGuidanceGuardrail || null
    }),
    topic: compactObject({
      primaryTheme: primaryRecommendation?.scenario || extension?.scenario?.primary || null,
      primarySignalType: primaryRecommendation?.signalType || null,
      primaryUrgency: primaryRecommendation?.urgency || extension?.scenario?.riskLevelHint || null,
      themeRecommendationPlan: themeRecommendationPlan ? compactObject({
        desiredThemeCount: themeRecommendationPlan.desiredThemeCount || null,
        themes: Array.isArray(themeRecommendationPlan.themes) ? themeRecommendationPlan.themes : [],
        resolvedPackKind: themeRecommendationPlan.resolvedPackKind || null,
        evidenceTerms: Array.isArray(themeRecommendationPlan.evidenceTerms) ? themeRecommendationPlan.evidenceTerms.slice(0, 8) : []
      }) : null,
      plannedThemeCount,
      plannedThemeSummary,
      themeExecutionRule,
      requestedActionPointCount: generationPlan?.requestedActionPointCount || null,
      requestedThemeModuleCount: generationPlan?.requestedThemeModuleCount || null,
      tagCountSemanticMeaning: generationPlan?.tagCountSemanticMeaning || null,
      requiredStructureModules: Array.isArray(generationPlan?.requiredStructureModules)
        ? generationPlan.requiredStructureModules.slice(0, 8)
        : [],
      secondaryWatchlist,
      recommendationBoundaryAudit: requestContext.recommendationBoundaryAudit || null,
      historyContext: requestContext.historyContext || null
    }),
    sceneBundle: sceneBundle ? compactObject({
      sourceArtifact: sceneBundle.sourceArtifact || "compiledSceneBundlePolicy",
      runtimeAuthority: sceneBundle.runtimeAuthority || null,
      legacyRuleMode: sceneBundle.legacyRuleMode || null,
      themeId: sceneBundle.themeId || null,
      packKind: sceneBundle.packKind || null,
      sceneFocus: sceneBundle.sceneFocus || null,
      actionPoints: Array.isArray(sceneBundle.actionPoints) ? sceneBundle.actionPoints : [],
      actionPointLimit: sceneBundle.actionPointLimit || null,
      weatherRole: sceneBundle.weatherRole || null,
      dateRole: sceneBundle.dateRole || null,
      localityRole: sceneBundle.localityRole || null,
      gradeAdaptation: sceneBundle.gradeAdaptation || null,
      audienceMode: sceneBundle.audienceMode || null,
      deliveryMode: sceneBundle.deliveryMode || requestContext.deliveryMode || null,
      expressionHints: Array.isArray(sceneBundle.expressionHints) ? sceneBundle.expressionHints.slice(0, 8) : [],
      draftCheckTargets: sceneBundle.draftCheckTargets || null,
      fieldAuthorities: sceneBundle.fieldAuthorities || null,
      singleRuntimeAuthorityChecks: Array.isArray(sceneBundle.singleRuntimeAuthorityChecks)
        ? sceneBundle.singleRuntimeAuthorityChecks
        : []
    }) : null,
    compiledGenerationTaskPlan: compiledGenerationTaskPlan || null,
    voice: compactObject({
      channelType: extension?.channel?.type || null,
      tone: extension?.channel?.tone || null,
      languageStyle: mapLanguageStyle(extension?.channel?.type),
      formatType: mapFormatType(extension?.channel?.type),
      lengthBudget: extension?.channel?.lengthBudget || null,
      targetWordLimit,
      structureGoal: packKindProfile.structureGoal || (Array.isArray(packExpressionContract?.structure) ? packExpressionContract.structure.join(" -> ") : null),
      styleGoal: selectAudienceScopedValue(
        packExpressionContract?.voice?.styleGoal || null,
        packExpressionContract?.voice?.styleGoalByAudienceMode,
        audienceMaterialMode,
        {
          fallbackMode: "default"
        }
      ),
      audienceFacingLabel: audienceMapping.audienceLabel || null,
      parentGroupToneGoal,
      parentGroupToneGuardrail,
      holidayLongFormGuardrail
    }),
    dynamicFacts: compactObject({
      warningTags: Array.isArray(extension?.timeContext?.warningTags) ? extension.timeContext.warningTags : [],
      seasonalHints: Array.isArray(requestContext.seasonalHints) ? requestContext.seasonalHints : [],
      dynamicSignalTypes: Array.from(new Set(dynamicSignalTypes)),
      selectedDynamicFactTypes,
      weatherRole: compiledWeatherRole || weatherWritingGuidance.weatherRole || null,
      weatherRoleSummary: compiledWeatherSummary || weatherWritingGuidance.weatherRoleSummary || null,
      weatherRoleGuardrail: sceneBundle?.weatherRole?.source?.artifact
        ? "天气角色以 compiledSceneBundlePolicy 为运行时来源，TR 不重新裁决。"
        : (weatherWritingGuidance.weatherRoleGuardrail || null),
      weather: compactObject({
        weatherNowMode: weatherMapping.weatherNowMode || null,
        warningStatusMode: weatherMapping.warningStatusMode || null,
        canPromoteToWarning: weatherMapping.canPromoteToWarning ?? null
      })
    }),
    output: compactObject({
      titleRequired: true,
      bodyRequired: true,
      sectionKinds: Array.isArray(renderPayload?.sectionKinds)
        ? renderPayload.sectionKinds
        : (Array.isArray(renderPayload?.sections) ? renderPayload.sections.map((item) => item.kind).filter(Boolean) : []),
      structure: Array.isArray(packExpressionContract?.structure) ? packExpressionContract.structure : [],
      bannedPatterns: Array.isArray(packExpressionContract?.bannedPatterns) ? packExpressionContract.bannedPatterns.slice(0, 3) : [],
      requestedThemeCount: plannedThemeCount,
      requestedActionPointCount: sceneBundle?.actionPointLimit || generationPlan?.requestedActionPointCount || null,
      requestedThemeModuleCount: generationPlan?.requestedThemeModuleCount || null,
      tagCountSemanticMeaning: generationPlan?.tagCountSemanticMeaning || null,
      requiredStructureModules: Array.isArray(generationPlan?.requiredStructureModules)
        ? generationPlan.requiredStructureModules.slice(0, 8)
        : [],
      contentBudgetSummary,
      noExtraNotes: true
    }),
    decisionGuardrail: compactObject({
      primaryMustNotBeOverridden: true,
      secondaryWatchlistOnly: !hasMultiThemePlan,
      multiThemePlanMustBeVisible: hasMultiThemePlan
    })
  });
}

function buildPackExpressionContractView(packExpressionContract, audienceMode = null) {
  if (!packExpressionContract) {
    return null;
  }

  return compactObject({
    packKind: packExpressionContract.packKind,
    targetAudience: selectAudienceScopedValue(
      packExpressionContract.targetAudience,
      packExpressionContract.targetAudienceByAudienceMode,
      audienceMode,
      {
        fallbackMode: "default"
      }
    ),
    voice: compactObject({
      styleGoal: selectAudienceScopedValue(
        packExpressionContract.voice?.styleGoal || null,
        packExpressionContract.voice?.styleGoalByAudienceMode,
        audienceMode,
        {
          fallbackMode: "default"
        }
      ),
      toneKeywords: Array.isArray(packExpressionContract.voice?.toneKeywords)
        ? packExpressionContract.voice.toneKeywords
        : [],
      antiToneKeywords: Array.isArray(packExpressionContract.voice?.antiToneKeywords)
        ? packExpressionContract.voice.antiToneKeywords
        : []
    }),
    structure: Array.isArray(packExpressionContract.structure) ? packExpressionContract.structure : [],
    lengthPolicy: compactObject({
      targetRange: Array.isArray(packExpressionContract.lengthPolicy?.targetRange)
        ? packExpressionContract.lengthPolicy.targetRange
        : [],
      softCeiling: packExpressionContract.lengthPolicy?.softCeiling || null,
      hardCeiling: packExpressionContract.lengthPolicy?.hardCeiling || null
    }),
    bannedPatterns: Array.isArray(packExpressionContract.bannedPatterns)
      ? packExpressionContract.bannedPatterns.slice(0, 3)
      : [],
    positiveExamples: selectAudienceScopedArray(
      Array.isArray(packExpressionContract.positiveExamples)
        ? packExpressionContract.positiveExamples
        : [],
      packExpressionContract.positiveExamplesByAudienceMode,
      audienceMode,
      {
        fallbackMode: "default"
      }
    ).slice(0, 1)
  });
}

function buildPointSpecificDraftingGuidance(requiredPointChecklist, context = {}) {
  const checklist = [];
  const scenario = context.scenario || null;
  const packKind = context.packKind || null;
  const bullyingBoundary = (requiredPointChecklist || []).find(
    (item) => item.pointId === "anti_bullying.not_acceptable"
  );
  const bullyingHelp = (requiredPointChecklist || []).find(
    (item) => item.pointId === "anti_bullying.seek_trusted_help"
  );
  const bullyingNoForwarding = (requiredPointChecklist || []).find(
    (item) => item.pointId === "anti_bullying.no_forwarding_humiliation"
  );
  const parentGuardianship = (requiredPointChecklist || []).find(
    (item) => item.pointId === "anti_drowning.parent_guardianship"
  );
  const seekHelpFirst = (requiredPointChecklist || []).find(
    (item) => item.pointId === "anti_drowning.seek_help_first"
  );
  const seasonalOverlay = (requiredPointChecklist || []).find(
    (item) => item.pointId === "anti_drowning.seasonal_high_risk_overlay"
  );
  const holidayInteractionBlock = (requiredPointChecklist || []).find(
    (item) => item.pointId === "pack.1530.30m.interaction_block"
  );
  const trafficCrossing = (requiredPointChecklist || []).find(
    (item) => item.pointId === "traffic_safety.road_crossing_boundary"
  );
  const trafficPickup = (requiredPointChecklist || []).find(
    (item) => item.pointId === "traffic_safety.pickup_route_order"
  );
  const weatherCheck = (requiredPointChecklist || []).find(
    (item) => item.pointId === "extreme_weather_general_safety.check_weather_warning"
  );
  const weatherCommute = (requiredPointChecklist || []).find(
    (item) => item.pointId === "extreme_weather_general_safety.commute_adjustment"
  );
  const fireNoPlay = (requiredPointChecklist || []).find(
    (item) => item.pointId === "fire_emergency_safety.no_play_with_fire"
  );
  const fireLeaveFirst = (requiredPointChecklist || []).find(
    (item) => item.pointId === "fire_emergency_safety.leave_and_report_first"
  );
  const fireBasicEscape = (requiredPointChecklist || []).find(
    (item) => item.pointId === "fire_emergency_safety.basic_escape_boundary"
  );
  const foodNoUnknown = (requiredPointChecklist || []).find(
    (item) => item.pointId === "food_safety.no_unknown_food"
  );
  const foodHeatSpoilage = (requiredPointChecklist || []).find(
    (item) => item.pointId === "food_safety.heat_spoilage_alert"
  );
  const homeHighPlace = (requiredPointChecklist || []).find(
    (item) => item.pointId === "home_safety.high_place_boundary"
  );
  const homeDangerousItems = (requiredPointChecklist || []).find(
    (item) => item.pointId === "home_safety.dangerous_items_boundary"
  );
  const homeStrangerDoor = (requiredPointChecklist || []).find(
    (item) => item.pointId === "home_safety.stranger_door_boundary"
  );
  const homeAppliance = (requiredPointChecklist || []).find(
    (item) => item.pointId === "home_safety.appliance_boundary"
  );
  const travelGuardianship = (requiredPointChecklist || []).find(
    (item) => item.pointId === "holiday_travel_safety.travel_guardianship"
  );
  const travelRouteOrder = (requiredPointChecklist || []).find(
    (item) => item.pointId === "holiday_travel_safety.route_order_boundary"
  );
  const travelWeatherRoute = (requiredPointChecklist || []).find(
    (item) => item.pointId === "holiday_travel_safety.weather_and_route_check"
  );
  const travelHighRiskPlace = (requiredPointChecklist || []).find(
    (item) => item.pointId === "holiday_travel_safety.high_risk_place_boundary"
  );
  const sportsNoPush = (requiredPointChecklist || []).find(
    (item) => item.pointId === "activity_sports_safety.no_push_and_crowd_boundary"
  );
  const sportsEquipment = (requiredPointChecklist || []).find(
    (item) => item.pointId === "activity_sports_safety.equipment_use_boundary"
  );
  const sportsOrder = (requiredPointChecklist || []).find(
    (item) => item.pointId === "activity_sports_safety.sports_order_boundary"
  );
  const sportsWeatherAdjust = (requiredPointChecklist || []).find(
    (item) => item.pointId === "activity_sports_safety.weather_activity_adjustment"
  );

  if (bullyingBoundary) {
    checklist.push(
      `anti_bullying.not_acceptable 不能只写“${bullyingBoundary.compressedText}”；至少再补一条孩子能直接执行的边界短句，如“不围观、不起哄、不推搡”。`
    );
    checklist.push(
      "防欺凌边界句要尽量落到具体动作，不要只写抽象态度词；优先覆盖起哄、围观、推搡、传播羞辱内容中的至少一类。"
    );
  }

  if (bullyingHelp) {
    checklist.push(
      `anti_bullying.seek_trusted_help 必须写成完整动作句，优先直接使用“${bullyingHelp.compressedText}”或“先离开，立刻告诉老师或家长”。`
    );
  }

  if (bullyingBoundary && bullyingHelp) {
    checklist.push(
      "防欺凌短提醒必须同时落出行为边界和求助动作，优先写成“别围观、别起哄、别推搡；遇到情况先离开，立刻告诉老师或家长”，不得只保留“零容忍 + 求助”。"
    );
  }

  if (bullyingNoForwarding) {
    checklist.push(
      `anti_bullying.no_forwarding_humiliation 必须落成“不拍摄、不传播、不围观”或等价自然表达，不得退化成泛化的“文明上网”或“注意言行”。`
    );
  }

  if (parentGuardianship) {
    checklist.push(
      `anti_drowning.parent_guardianship 必须写成带主体的一整句，优先直接使用“${parentGuardianship.compressedText}”。`
    );
    checklist.push(
      "该句必须同时出现家长/监护人主体、高风险时段（假期/周末/放学后）和看护/监护动作，不得只写“看护不离人”。"
    );
  }

  if (parentGuardianship && seasonalOverlay) {
    checklist.push(
      "不要把 anti_drowning.parent_guardianship 压缩成泛化风险句；即使和 seasonal_high_risk_overlay 合句，也必须保留家长或监护人主体。"
    );
  }

  if (seasonalOverlay) {
    checklist.push(
      `anti_drowning.seasonal_high_risk_overlay 需单独落成一句明确的风险提示，优先直接使用“${seasonalOverlay.compressedText}”或等价自然表达。`
    );
    checklist.push(
      "该句必须同时出现高风险时段（如假期/清明/周末）和涉水风险上升信号，不能只写泛化的“注意安全”或“风险增加”。"
    );
  }

  if (seekHelpFirst) {
    checklist.push(
      `anti_drowning.seek_help_first 必须写成完整动作句，优先直接使用“${seekHelpFirst.compressedText}”。`
    );
    checklist.push(
      "该句必须明确先呼救、再找老师/家长/其他大人；holiday_30m 下还要补一句“不盲目施救”，不能只写抽象求助。"
    );
  }

  const noPrivateWater = (requiredPointChecklist || []).find(
    (item) => item.pointId === "anti_drowning.no_private_water"
  );
  if (noPrivateWater && seekHelpFirst) {
    checklist.push(
      "防溺水 1 分钟提醒必须先点明水域/涉水风险，再写边界动作，优先写成“远离河塘水坑等危险水域，不私自下水；有人落水先呼救找大人，不盲目施救”。"
    );
  }

  if (holidayInteractionBlock) {
    checklist.push(
      `pack.1530.30m.interaction_block 至少要落一条情景提问或案例判断，优先直接使用“${holidayInteractionBlock.compressedText}”。`
    );
    checklist.push(
      "该段优先写成“如果看到同伴靠近河塘/水坑，该怎么办？先劝离、再呼救找大人，不盲目施救。”这类自然问答句，不要只给抽象动作说明。"
    );
  }

  const familyCoordination = (requiredPointChecklist || []).find(
    (item) => item.pointId === "shared.school_family_coordination"
  );
  if (familyCoordination) {
    checklist.push(
      `shared.school_family_coordination 必须写成学校/老师与家长/家庭共同提醒的一整句，优先直接使用“${familyCoordination.compressedText}”。`
    );
    checklist.push(
      "不得只写抽象的“家校协同”；正文里必须显式出现家长/家庭与共同提醒/配合中的至少一组表达。"
    );
  }

  if (trafficCrossing) {
    checklist.push(
      `traffic_safety.road_crossing_boundary 必须写成孩子和家长一听就能执行的动作句，优先直接使用“${trafficCrossing.compressedText}”。`
    );
    checklist.push(
      "交通安全不要写成交警通知腔；优先落成“过马路走斑马线、不抢行不横穿”这类上下学动作。"
    );
  }

  if (trafficPickup) {
    checklist.push(
      `traffic_safety.pickup_route_order 必须写出接送点或接送路线配合，优先直接使用“${trafficPickup.compressedText}”。`
    );
  }

  if (trafficCrossing && trafficPickup) {
    checklist.push(
      "traffic_safety 的 1 分钟提醒优先写成“路口慢一点 + 接送按约定点”两段短句，不要扩成长解释。"
    );
  }

  if (weatherCheck) {
    checklist.push(
      `extreme_weather_general_safety.check_weather_warning 必须落成一句“先看天气/预警再决定活动和接送”的动作句，优先直接使用“${weatherCheck.compressedText}”。`
    );
  }

  if (weatherCommute) {
    checklist.push(
      `extreme_weather_general_safety.commute_adjustment 必须写出上下学或接送调整动作，优先直接使用“${weatherCommute.compressedText}”。`
    );
  }

  if (weatherCheck && weatherCommute) {
    checklist.push(
      "天气安全 1 分钟提醒先说天气变化，再说接送或出行调整；不要把一般天气提醒偷写成防溺水。"
    );
  }

  const weatherReduceOutdoor = (requiredPointChecklist || []).find(
    (item) => item.pointId === "extreme_weather_general_safety.reduce_risky_outdoor_activity"
  );
  const weatherHomeSafety = (requiredPointChecklist || []).find(
    (item) => item.pointId === "extreme_weather_general_safety.home_weather_safety"
  );

  if (packKind === "weekly_5m" && scenario === "extreme_weather_general_safety") {
    checklist.push(
      "weekly_5m / extreme_weather_general_safety 必须保住“这周天气变化回看 + 接下来几天/周末提醒 + 家长回家后再提醒一句”的自然顺序，不要写成空泛口号。"
    );
    checklist.push(
      "weekly_5m / extreme_weather_general_safety 先讲天气变化为什么要调整，再讲接送、外出和回家后的动作；不要偷写成防溺水、假期出行或景区提醒。"
    );
    if (weatherHomeSafety) {
      checklist.push(
        `weekly_5m / extreme_weather_general_safety 需要带一句家庭侧动作，优先直接使用“${weatherHomeSafety.compressedText}”。`
      );
    }
  }

  if (packKind === "holiday_30m" && scenario === "extreme_weather_general_safety") {
    checklist.push(
      "holiday_30m / extreme_weather_general_safety 必须围绕天气主线展开：先讲天气和预警，再讲减少危险户外活动、接送和路上调整、到家后的用电防雷或补水休息，不要写成防溺水/景区/走散拼盘。"
    );
    checklist.push(
      "holiday_30m / extreme_weather_general_safety 的互动段优先写成“如果出门前看到雷雨大风预警，或者路上已经有积水，该怎么办？”这类情景问答。"
    );
    checklist.push(
      "holiday_30m / extreme_weather_general_safety 的家校协同段必须写出老师和家长一起看天气、调整接送和回家后继续提醒的动作，不要只写泛化看护。"
    );
    if (weatherReduceOutdoor) {
      checklist.push(
        `holiday_30m / extreme_weather_general_safety 要明确减少危险户外活动，优先直接使用“${weatherReduceOutdoor.compressedText}”。`
      );
    }
    if (weatherHomeSafety) {
      checklist.push(
        `holiday_30m / extreme_weather_general_safety 要补一句到家后动作，优先直接使用“${weatherHomeSafety.compressedText}”。`
      );
    }
  }

  if (fireNoPlay) {
    checklist.push(
      `fire_emergency_safety.no_play_with_fire 必须写成直接边界句，优先直接使用“${fireNoPlay.compressedText}”。`
    );
    checklist.push(
      "消防提醒不要写成宣传公告；优先落成孩子和家长一听就能执行的短句，如“不玩火、不乱碰插座和电器”。"
    );
  }

  if (fireLeaveFirst) {
    checklist.push(
      `fire_emergency_safety.leave_and_report_first 必须写出“先离开、再告诉老师/家长/大人”的顺序，优先直接使用“${fireLeaveFirst.compressedText}”。`
    );
  }

  if (fireBasicEscape) {
    checklist.push(
      `fire_emergency_safety.basic_escape_boundary 必须写出最小逃生边界，优先直接使用“${fireBasicEscape.compressedText}”或等价短句如“逃生时不折返、不乘电梯”。`
    );
  }

  if (fireNoPlay && fireLeaveFirst) {
    checklist.push(
      "消防 1 分钟提醒优先写成“先守住火源边界 + 再写发现异常先离开再报告”的两段短句，不要扩成演练长说明。"
    );
  }

  if (packKind === "weekly_5m" && scenario === "fire_emergency_safety") {
    checklist.push(
      "weekly_5m / fire_emergency_safety 必须保住“这周回看 + 接下来几天/周末提醒 + 家庭侧再提醒一次”的自然顺序，不得漏掉家长/家里这一层。"
    );
    checklist.push(
      "weekly_5m / fire_emergency_safety 必须至少落一句最小逃生边界，优先写成“逃生时不折返、不乘电梯”或“先走楼梯，不回头拿东西”。"
    );
  }

  if (foodNoUnknown) {
    checklist.push(
      `food_safety.no_unknown_food 必须直接写出“不买不吃三无、来源不明小零食”这类动作句，优先直接使用“${foodNoUnknown.compressedText}”。`
    );
  }

  if (foodHeatSpoilage) {
    checklist.push(
      `food_safety.heat_spoilage_alert 必须写成天热或久放食物的边界提醒，优先直接使用“${foodHeatSpoilage.compressedText}”。`
    );
    checklist.push(
      "食品安全 1 分钟提醒优先写成“别买不明零食 + 天热别吃久放变质食物”的短句，不要写成市场监管通告。"
    );
  }

  if (homeHighPlace) {
    checklist.push(
      `home_safety.high_place_boundary 必须写出阳台、窗边或高处边界，优先直接使用“${homeHighPlace.compressedText}”。`
    );
    checklist.push(
      "居家提醒不要写成物业通知；优先落成“别靠阳台窗边玩耍、别攀爬高处”这类孩子和家长一听就能执行的短句。"
    );
  }

  if (homeDangerousItems) {
    checklist.push(
      `home_safety.dangerous_items_boundary 必须直接写出刀具、药品、清洁剂等危险物品边界，优先直接使用“${homeDangerousItems.compressedText}”。`
    );
  }

  if (homeStrangerDoor) {
    checklist.push(
      `home_safety.stranger_door_boundary 必须写出独自在家不给陌生人开门，优先直接使用“${homeStrangerDoor.compressedText}”。`
    );
  }

  if (homeAppliance) {
    checklist.push(
      `home_safety.appliance_boundary 必须写出家用电器不会用先找家长，优先直接使用“${homeAppliance.compressedText}”。`
    );
  }

  if (homeHighPlace && homeStrangerDoor) {
    checklist.push(
      "居家安全 1 分钟提醒优先写成“先守住阳台窗边/高处 + 再守住不给陌生人开门”的两到三段短句，危险物品和电器边界尽量压成并列动作。"
    );
  }

  if (packKind === "weekly_5m" && scenario === "home_safety") {
    checklist.push(
      "weekly_5m / home_safety 必须保住“这周在家里重点提醒什么 + 周末/接下来几天继续提醒什么 + 家长回家再看一眼”的自然顺序。"
    );
    checklist.push(
      "weekly_5m / home_safety 不要写成物业通告或监管清单，优先写成老师提醒家长：阳台窗边、高处、危险物品、不给陌生人开门、电器不会用先找大人。"
    );
  }

  if (travelGuardianship) {
    checklist.push(
      `holiday_travel_safety.travel_guardianship 必须写出假期出行前的看护和约定动作，优先直接使用“${travelGuardianship.compressedText}”。`
    );
  }

  if (travelRouteOrder) {
    checklist.push(
      `holiday_travel_safety.route_order_boundary 必须写出路上和上下车守秩序的动作边界，优先直接使用“${travelRouteOrder.compressedText}”。`
    );
  }

  if (travelWeatherRoute) {
    checklist.push(
      `holiday_travel_safety.weather_and_route_check 必须写出出门前先看天气、路线和预警，优先直接使用“${travelWeatherRoute.compressedText}”。`
    );
  }

  if (travelHighRiskPlace) {
    checklist.push(
      `holiday_travel_safety.high_risk_place_boundary 必须写出景区、水边或拥挤点的边界动作，优先直接使用“${travelHighRiskPlace.compressedText}”。`
    );
  }

  if (packKind === "weekly_5m" && scenario === "holiday_travel_safety") {
    checklist.push(
      "weekly_5m / holiday_travel_safety 必须保住“假前这周先提醒什么 + 周末/假期出门前继续提醒什么 + 家长看护承接一句”的自然顺序，不要写成景区通告。"
    );
  }

  if (packKind === "holiday_30m" && scenario === "holiday_travel_safety") {
    checklist.push(
      "holiday_30m / holiday_travel_safety 必须围绕假期出行看护、路线秩序、天气避险、景区/水边和拥挤点边界展开，不要被交通、天气、防溺水各自拆散。"
    );
    checklist.push(
      "互动段优先写成“如果在景区、水边或车站和家人走散了，或者前面人多又挤，该怎么办？”这类情景问答。"
    );
  }

  if (sportsNoPush) {
    checklist.push(
      `activity_sports_safety.no_push_and_crowd_boundary 必须写出课间或活动中不推挤、不猛冲、不起哄，优先直接使用“${sportsNoPush.compressedText}”。`
    );
  }

  if (sportsEquipment) {
    checklist.push(
      `activity_sports_safety.equipment_use_boundary 必须写出器材按老师要求使用、不乱抢不逞强，优先直接使用“${sportsEquipment.compressedText}”。`
    );
  }

  if (sportsOrder) {
    checklist.push(
      `activity_sports_safety.sports_order_boundary 必须写出体育课或活动按顺序、听指令，优先直接使用“${sportsOrder.compressedText}”。`
    );
  }

  if (sportsWeatherAdjust) {
    checklist.push(
      `activity_sports_safety.weather_activity_adjustment 必须写出天气不好时调整活动强度，优先直接使用“${sportsWeatherAdjust.compressedText}”。`
    );
  }

  if (sportsNoPush && sportsEquipment) {
    checklist.push(
      "活动体育 1 分钟提醒优先写成“先守住不推挤不猛冲 + 再守住器材按要求使用”的两到三段短句，不要扩成德育说教。"
    );
  }

  if (packKind === "weekly_5m" && scenario === "activity_sports_safety") {
    checklist.push(
      "weekly_5m / activity_sports_safety 必须保住“这周课间和活动先回看 + 接下来几天继续提醒 + 家庭侧问一句今天活动边界”的自然顺序。"
    );
  }

  return checklist;
}

function buildDraftingChecklist({
  requiredPointChecklist,
  immutableSegments,
  fixedFacts,
  targetWordLimit,
  compressionMode,
  packExpressionContract,
  paragraphRequirement,
  lengthPolicy,
  scenario,
  packKind,
  draftCheckContract
}) {
  const checklist = [];
  const hasDismissalContract = packKind === "dismissal_1m" && draftCheckContract;

  if (hasDismissalContract) {
    const exactRequired = draftCheckContract.exactRequired || [];
    const semanticRequired = draftCheckContract.semanticRequired || [];
    const actionBoundaryRequired = draftCheckContract.actionBoundaryRequired || [];
    const forbidden = draftCheckContract.forbidden || [];
    const optional = draftCheckContract.optional || [];
    const strictImmutableKinds = draftCheckContract.strictImmutableKinds || [];

    if (exactRequired.length > 0) {
      checklist.push(`exactRequired 只保留强锁定点：${exactRequired.map((item) => item.summary || item.pointId).join("；")}。`);
    }
    if (semanticRequired.length > 0) {
      checklist.push(`semanticRequired 只要求语义达成，不要求逐字复现：${semanticRequired.map((item) => item.summary || item.pointId).join("；")}。`);
    }
    if (actionBoundaryRequired.length > 0) {
      checklist.push(`actionBoundaryRequired 必须直接写成可执行动作：${actionBoundaryRequired.map((item) => item.summary || item.issueType).join("；")}。`);
    }
    if (strictImmutableKinds.length > 0) {
      checklist.push(`只有 kind 为 ${strictImmutableKinds.join("、")} 的 immutableSegments 必须原样保留；普通提醒句允许自然改写。`);
    }
    if (forbidden.length > 0) {
      checklist.push(`forbidden：${forbidden.join("；")}`);
    }
    if (optional.length > 0) {
      checklist.push(`optional：${optional.join("；")}`);
    }
  } else {
    checklist.push("必须逐条覆盖 requiredPointChecklist，宁可压缩措辞，也不能漏掉任何必含点。");
  }

  if (Array.isArray(lengthPolicy?.targetRange) && lengthPolicy.targetRange.length === 2) {
    checklist.push(`建议正文落在 ${lengthPolicy.targetRange[0]}-${lengthPolicy.targetRange[1]} 字区间内。`);
  }
  if (Number.isFinite(lengthPolicy?.softCeiling)) {
    checklist.push(`超过 ${lengthPolicy.softCeiling} 字视为偏长，应优先收紧措辞与去重复。`);
  }
  if (Number.isFinite(lengthPolicy?.hardCeiling)) {
    checklist.push(`超过 ${lengthPolicy.hardCeiling} 字将被判为超限失败。`);
  }

  if (Number.isFinite(targetWordLimit)) {
    checklist.push(`正文优先压到 ${targetWordLimit} 字附近，先删客套和背景说明，再考虑压缩句式。`);
  }

  if (compressionMode) {
    checklist.push(`当前处于 ${compressionMode} 压缩模式，优先直接使用 compressedText 命中必含点。`);
  }

  if ((immutableSegments || []).length > 0 && !hasDismissalContract) {
    checklist.push("immutableSegments 必须原样保留，不得改写或遗漏。");
  }

  if ((fixedFacts || []).length > 0) {
    checklist.push("fixedFacts 只能原样使用，不得扩写、改写或补猜。");
  }

  if ((requiredPointChecklist || []).length >= 3 && !hasDismissalContract) {
    checklist.push("如果字数紧张，优先合并短句，但每个 pointId 仍至少要在正文里命中一次。");
  }

  if (packExpressionContract?.targetAudience) {
    checklist.push(`当前 1530 表达对象：${packExpressionContract.targetAudience}。`);
  }

  if (packExpressionContract?.voice?.styleGoal) {
    checklist.push(`整体口吻：${packExpressionContract.voice.styleGoal}。`);
  }

  if (Array.isArray(packExpressionContract?.structure) && packExpressionContract.structure.length > 0) {
    checklist.push(`结构优先贴合：${packExpressionContract.structure.join(" -> ")}。`);
  }

  if (Array.isArray(packExpressionContract?.bannedPatterns) && packExpressionContract.bannedPatterns.length > 0) {
    checklist.push(`不得出现“${packExpressionContract.bannedPatterns.slice(0, 2).join("”“")}”这类正式通知腔。`);
  }

  if (Array.isArray(packExpressionContract?.positiveExamples) && packExpressionContract.positiveExamples[0]) {
    checklist.push(`风格参考：${packExpressionContract.positiveExamples[0]}`);
  }

  if (packExpressionContract?.packKind === "weekly_5m" && Number.isFinite(targetWordLimit) && targetWordLimit <= 220) {
    checklist.push("不要把完整正文同时写进 body 和 sections；若 body 已完整承载复盘与前瞻，sections 只保留空数组或极短索引。");
    checklist.push("长度预算优先于编号扩写、解释扩写和重复结构；宁可合并短句，也不要重复同一内容。");
    if (Array.isArray(lengthPolicy?.targetRange) && lengthPolicy.targetRange.length === 2) {
      checklist.push(`如果正文明显低于 ${lengthPolicy.targetRange[0]} 字，优先补一条当前受众承接句和一条周末/下周继续提醒句，不要只用两句口号收尾。`);
    }
  }

  const hasBullyingBoundary = (requiredPointChecklist || []).some((item) => item.pointId === "anti_bullying.not_acceptable");
  const hasBullyingHelp = (requiredPointChecklist || []).some((item) => item.pointId === "anti_bullying.seek_trusted_help");
  if (packExpressionContract?.packKind === "dismissal_1m" && hasBullyingBoundary && hasBullyingHelp) {
    checklist.push("防欺凌 1 分钟提醒不要只停在“零容忍”；优先写成“别围观、别起哄、别推搡；遇到情况先离开，立刻告诉老师或家长”这类两段短句。");
  }

  if (packExpressionContract?.packKind === "holiday_30m" || paragraphRequirement === "sectioned_topic") {
    checklist.push("holiday_30m 首稿先按 sectionKinds 分层，每段只写当前段的 1 到 2 句要点，不要在 body 再整段复写全部 sections。");
    checklist.push("返回必须是非空 JSON；title、body、sections 至少一项非空，不能返回空 content 或空对象。");
    checklist.push("policy_anchor 优先直接写出“中华人民共和国未成年人保护法”“中小学幼儿园安全管理办法”等已锁定政策名称，不要只写泛化政策口号。");
    checklist.push("family_coordination 必须同时出现老师提醒与家长看护；record_requirement 优先写班级群回复、回执确认或反馈留痕。");
  }

  return checklist.concat(buildPointSpecificDraftingGuidance(requiredPointChecklist, {
    scenario,
    packKind
  }));
}

function buildDynamicCheckedFacts(timeFacts, timeFactSource, dynamicFactPack) {
  const sourceRegistry = mergeSourceRegistry(timeFactSource, dynamicFactPack);
  const dynamicFacts = timeFacts.filter((item) => item.freshnessStatus === "verified_current");

  const toFactRecord = (item) => {
    const sourceId = item.sourceId || item.sourceRefs[0] || null;
    const source = sourceId ? sourceRegistry.get(sourceId) : null;

    return {
      factId: item.timeFactId,
      factType: item.factType,
      sourceId,
      sourceLevel: item.sourceLevel || source?.sourceLevel || null,
      verifiedAt: item.lastVerifiedAt || null,
      effectiveFrom: item.effectiveFrom || null,
      effectiveTo: item.effectiveTo || null,
      freshnessStatus: item.freshnessStatus,
      value: item.value
    };
  };

  return {
    timeFacts: dynamicFacts
      .filter((item) => item.factType === "seasonal_window" || item.factType === "special_campaign_window")
      .map(toFactRecord),
    warningFacts: dynamicFacts
      .filter((item) => item.factType === "warning_status")
      .map(toFactRecord),
    localRiskAlerts: dynamicFacts
      .filter((item) => ["weather_now", "temporary_notice", "ad_hoc_incident"].includes(item.factType))
      .map((item) => {
        const sourceId = item.sourceId || item.sourceRefs?.[0] || null;
        const source = sourceId ? sourceRegistry.get(sourceId) : null;
        return buildLocalRiskAlertRecord(item, source);
      })
      .filter(Boolean),
    holidayFacts: dynamicFacts
      .filter((item) => item.factType === "holiday_window")
      .map(toFactRecord)
  };
}

function buildLlmHandoff({
  request,
  kernel,
  extension,
  renderPayload,
  traceRefs,
  timeFacts,
  factBindings,
  timeFactSource,
  dynamicFactPack
}) {
  const traceId = traceRefs[0]?.traceId || kernel.trace.lastEventId;
  const fixedFacts = buildFixedFacts(factBindings, renderPayload);
  const traceOnlyFacts = buildTraceOnlyFacts(factBindings, renderPayload);
  const shortPolicy = renderPayload.shortChannelPolicy || null;
  const packRuntime = extension.policyContext.packRuntime || null;
  const packHandoff = packRuntime?.llmHandoff || null;
  const scenarioRegistryEntry = findScenarioRegistryEntry(extension.scenario.primary);
  const packExpressionContract = getPackExpressionContract(packRuntime?.packKind);
  const wordLimit = packHandoff?.wordLimit || mapWordLimit(extension.channel.lengthBudget);
  const packCompressionMode = packRuntime?.packKind ? mapPackCompressionMode(packRuntime.packKind) : null;
  const requiredPointChecklist = buildRequiredPointChecklist(extension.policyContext.requiredPoints);
  const draftCheckContract = buildDraftCheckContractAlignment({
    request,
    promptConfig: getTrAuthoringPromptConfig(),
    packKind: packRuntime?.packKind || null,
    scenario: extension.scenario.primary,
    requiredPointChecklist
  });
  const immutableSegments = buildImmutableSegments(renderPayload, request, extension, packRuntime, draftCheckContract);
  const targetWordLimit = deriveTargetWordLimit(request, extension, packRuntime, shortPolicy, wordLimit);
  const compressionMode = shortPolicy?.compressionMode || packCompressionMode || null;
  const dynamicCheckedFacts = buildDynamicCheckedFacts(timeFacts, timeFactSource, dynamicFactPack);
  const contextBrief = buildTrContextBrief({
    request,
    extension,
    packRuntime,
    packExpressionContract,
    renderPayload,
    dynamicCheckedFacts
  });
  const compiledGenerationTaskPlan = resolveCompiledGenerationTaskPlanForHandoff(
    request,
    contextBrief,
    draftCheckContract
  );
  if (compiledGenerationTaskPlan && !contextBrief.compiledGenerationTaskPlan) {
    contextBrief.compiledGenerationTaskPlan = compiledGenerationTaskPlan;
  }
  const packAuthoringPrompt = buildPackAuthoringPrompt({
    request,
    contextBrief,
    packRuntime,
    packExpressionContract,
    renderPayload,
    draftCheckContract
  });
  const runtimeExecutionPlan = buildRuntimeExecutionPlan({
    contextBrief,
    packAuthoringPrompt,
    generationPlan: request?.requestContext?.generationPlan || request?.packInput?.school?.compiledRequestContext?.generationPlan || null,
    themeRecommendationPlan: request?.requestContext?.themeRecommendationPlan || null,
    packRuntime,
    targetWordLimit,
    compiledGenerationTaskPlan
  });
  const sceneBundle = request?.requestContext?.sceneBundle
    || request?.packInput?.school?.compiledRequestContext?.sceneBundle
    || contextBrief?.sceneBundle
    || null;

  return {
    schemaVersion: LLM_HANDOFF_SCHEMA_VERSION,
    context_brief: contextBrief,
    pack_authoring_prompt: packAuthoringPrompt,
    request_meta: {
      requestId: request.requestId,
      sessionId: kernel.sessionId,
      traceId,
      scenario: extension.scenario.primary,
      channelCode: extension.channel.type,
      requestTime: extension.timeContext.requestTime,
      timeMode: extension.timeContext.timeMode,
      administrativeDivision: {
        countryCode: extension.region.countryCode,
        provinceCode: extension.region.provinceCode,
        cityCode: extension.region.cityCode,
        districtCode: extension.region.districtCode
      },
      generationSignals: {
        timeSlot: extractSignalTags(extension.audience.specialConsiderations, "time_slot:")[0] || null,
        termWeek: extractSignalTags(extension.audience.specialConsiderations, "term_week:")[0] || null,
        season: extractSignalTags(extension.audience.specialConsiderations, "season:")[0] || null,
        memorialDay: extractSignalTags(extension.audience.specialConsiderations, "memorial_day:")[0] || null,
        themeLadderStage: extractSignalTags(extension.audience.specialConsiderations, "theme_ladder:")[0] || null,
        historyDedupMode: extractSignalTags(extension.audience.specialConsiderations, "history_dedup:")[0] || null,
        historyDigest: buildHistoryDigest(request),
        scenarioMaturity: scenarioRegistryEntry?.maturity || null
      }
    },
    locked_core: {
      requiredPoints: extension.policyContext.requiredPoints.map((point) => ({
        pointId: point.pointKey,
        pointKey: point.pointKey,
        instruction: point.instruction,
        severity: point.severity
      })),
      fixedFacts,
      prohibitedClaims: extension.policyContext.prohibitedClaims.map((claim) => ({
        claimId: claim.claimKey,
        claimKey: claim.claimKey,
        prohibition: claim.prohibition,
        reasonCode: claim.reasonCode
      })),
      renderFrame: {
        frameId: packHandoff?.renderFrameId || `frame_${kernel.sessionId}`,
        channelType: extension.channel.type,
        sectionKinds: (renderPayload.sections || []).map((section) => section.kind),
        ruleRuntimeMeta: {
          factQueryPlan: extension.policyContext.factQueryPlan || null,
          activatedFactBoundOverlays: extension.policyContext.activatedFactBoundOverlays || [],
          packRuntime: packRuntime ? {
            packFamily: packRuntime.packFamily,
            packKind: packRuntime.packKind,
            explicitRequested: packRuntime.explicitRequested,
            requiredStructure: packRuntime.requiredStructure || [],
            matchedRuleIds: packRuntime.matchedRuleIds || [],
            draftCheck: packRuntime.draftCheck || { expectedIssueTypes: [] },
            repairInstruction: packRuntime.repairInstruction || { preferredOperations: [] }
          } : null
        },
        shortChannelPolicy: shortPolicy ? {
          compressionMode: shortPolicy.compressionMode,
          targetWordLimit: shortPolicy.targetWordLimit
        } : null
      },
      immutableSegments,
      traceOnlyFacts
    },
    dynamic_checked_facts: dynamicCheckedFacts,
    expression_preferences: {
      toneType: extension.channel.tone,
      languageStyle: mapLanguageStyle(extension.channel.type),
      formatType: mapFormatType(extension.channel.type),
      wordLimit,
      targetWordLimit,
      compressionMode,
      lengthPolicy: packExpressionContract?.lengthPolicy || null,
      paragraphRequirement: packHandoff?.paragraphRequirement
        || (extension.channel.type === "broadcast" ? "short_paragraphs" : null),
      requiredPointChecklist,
      draftCheckContract,
      draftingChecklist: buildDraftingChecklist({
        requiredPointChecklist,
        immutableSegments,
        fixedFacts,
        targetWordLimit,
        compressionMode,
        packExpressionContract,
        scenario: extension.scenario.primary,
        packKind: packRuntime?.packKind || packExpressionContract?.packKind || null,
        draftCheckContract,
        lengthPolicy: packExpressionContract?.lengthPolicy || null,
        paragraphRequirement: packHandoff?.paragraphRequirement
          || (extension.channel.type === "broadcast" ? "short_paragraphs" : null)
      }),
      packExpressionContract: buildPackExpressionContractView(
        packExpressionContract,
        extension?.requestContext?.audienceMode || request?.requestContext?.audienceMode || null
      ),
      contractRuntimeSnapshot: {
        draftCheckContract,
        strictImmutableKinds: draftCheckContract?.strictImmutableKinds || [],
        immutableSegments,
        titlePolicy: draftCheckContract?.titlePolicy || null,
        dynamicTitleSpec: draftCheckContract?.dynamicTitleSpec || null,
        sceneBundle,
        compiledGenerationTaskPlan,
        deliveryMode: sceneBundle?.deliveryMode || request?.requestContext?.deliveryMode || null,
        productionFinisherPolicy: request?.requestContext?.productionFinisherPolicy
          || request?.packInput?.school?.compiledRequestContext?.productionFinisherPolicy
          || null,
        productionReadinessPolicy: request?.requestContext?.productionReadinessPolicy
          || request?.packInput?.school?.compiledRequestContext?.productionReadinessPolicy
          || null
      },
      productionFinisherPolicy: request?.requestContext?.productionFinisherPolicy
        || request?.packInput?.school?.compiledRequestContext?.productionFinisherPolicy
        || null,
      productionReadinessPolicy: request?.requestContext?.productionReadinessPolicy
        || request?.packInput?.school?.compiledRequestContext?.productionReadinessPolicy
        || null,
      audienceAdjustTag: [
        extension.audience.primaryGroup,
        extension.audience.schoolStage,
        extension.audience.audienceDepth && extension.audience.audienceDepth !== "unknown"
          ? `audience_depth:${extension.audience.audienceDepth}`
          : null,
        extension.audience.gradeConsumptionBand && extension.audience.gradeConsumptionBand !== "unknown"
          ? `grade_band:${extension.audience.gradeConsumptionBand}`
          : null
      ].filter(Boolean),
      emphasisTag: [
        extension.scenario.primary,
        extension.timeContext.timeMode,
        ...extension.timeContext.warningTags,
        ...extension.audience.specialConsiderations.filter((tag) => /^time_slot:|^term_week:|^season:|^memorial_day:|^theme_ladder:|^history_dedup:/.test(tag)),
        ...(packHandoff?.emphasisTags || [])
      ].filter(Boolean),
      runtimeExecutionPlan
    }
  };
}

module.exports = {
  buildLlmHandoff
};
