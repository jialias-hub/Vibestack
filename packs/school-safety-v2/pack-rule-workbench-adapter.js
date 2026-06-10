"use strict";

const {
  createSchoolSafetyV2RuntimeSupport,
  buildSchoolSafetyV2FormalRequest,
  loadSchoolSafetyV2SourceAssets,
  PACK_ID,
  PACK_VERSION
} = require("./index");
const {
  buildRuntimeV2FormalPreparePayload
} = require("../../modules/runtime-v2/orchestrator");

const AUDIENCE_SEGMENTS = [
  { value: "lower_primary", label: "低年级" },
  { value: "upper_primary", label: "小学高年级" },
  { value: "middle_school", label: "初中" },
  { value: "high_school", label: "高中" }
];

const AUDIENCE_PROFILES = [
  { value: "student_oral", label: "学生口头提醒" },
  { value: "parent_group", label: "家长群同步" }
];

function listAllowedAudienceProfilesForDelivery(assets, deliveryProfileRef) {
  const configuredModes = assets?.coreRulePack?.packKinds?.[deliveryProfileRef]?.audienceModeContract?.allowedAudienceModes;
  const declaredModes = Array.isArray(configuredModes)
    ? configuredModes.map(normalizeText).filter(Boolean)
    : [];
  return AUDIENCE_PROFILES.filter((item) => declaredModes.length === 0 || declaredModes.includes(item.value));
}

function cloneJson(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function uniqueTextList(items = []) {
  const list = Array.isArray(items)
    ? items
    : String(items || "").split(/\r?\n/u);
  return Array.from(new Set(list.map(normalizeText).filter(Boolean)));
}

function toPositiveInteger(value) {
  const numeric = Number(value);
  return Number.isInteger(numeric) && numeric > 0 ? numeric : null;
}

function compactObject(value = {}) {
  return Object.fromEntries(
    Object.entries(value).filter(([, item]) => {
      if (item === null || item === undefined) {
        return false;
      }
      if (Array.isArray(item)) {
        return item.length > 0;
      }
      if (typeof item === "string") {
        return item.trim().length > 0;
      }
      if (typeof item === "object") {
        return Object.keys(item).length > 0;
      }
      return true;
    })
  );
}

function listRuntimeContexts(assets) {
  return (Array.isArray(assets.scenarioRegistry?.scenarios)
    ? assets.scenarioRegistry.scenarios
    : [])
    .filter((context) => context?.runtimeSupported === true)
    .map((context) => ({
      value: context.scenarioId,
      label: context.label || context.displayName || context.scenarioId,
      supportedDeliveryProfileRefs: Array.isArray(context.supportedPackKinds)
        ? context.supportedPackKinds.slice()
        : []
    }));
}

function selectDeclaredValue({ value, options, fieldName }) {
  const requested = normalizeText(value);
  const declaredOptions = Array.isArray(options) ? options : [];
  if (requested) {
    if (declaredOptions.includes(requested)) {
      return requested;
    }
    throw new Error(`invalid_pack_rule_workbench_selection:${fieldName}:${requested}`);
  }
  if (declaredOptions.length === 0) {
    throw new Error(`missing_pack_rule_workbench_selection_options:${fieldName}`);
  }
  return declaredOptions[0];
}

function normalizeSelection(selection = {}, assets) {
  const contextProfiles = listRuntimeContexts(assets);
  const requestedContext = normalizeText(selection.contextProfileRef);
  const contextProfileRef = selectDeclaredValue({
    value: requestedContext,
    options: contextProfiles.map((item) => item.value),
    fieldName: "contextProfileRef"
  });
  const contextProfile = contextProfiles.find((item) => item.value === contextProfileRef);
  const supportedDeliveryRefs = contextProfile?.supportedDeliveryProfileRefs || [];
  const deliveryProfileRef = selectDeclaredValue({
    value: selection.deliveryProfileRef,
    options: supportedDeliveryRefs,
    fieldName: "deliveryProfileRef"
  });
  const allowedAudienceProfiles = listAllowedAudienceProfilesForDelivery(assets, deliveryProfileRef);
  const audienceProfileRef = selectDeclaredValue({
    value: selection.audienceProfileRef,
    options: allowedAudienceProfiles.map((item) => item.value),
    fieldName: "audienceProfileRef"
  });
  const audienceSegmentRef = selectDeclaredValue({
    value: selection.audienceSegmentRef,
    options: AUDIENCE_SEGMENTS.map((item) => item.value),
    fieldName: "audienceSegmentRef"
  });

  return {
    contextProfileRef,
    deliveryProfileRef,
    audienceProfileRef,
    audienceSegmentRef
  };
}

function toPackSelection(selection) {
  return {
    scenarioId: selection.contextProfileRef,
    packKind: selection.deliveryProfileRef,
    recipientMode: selection.audienceProfileRef,
    gradeBand: selection.audienceSegmentRef
  };
}

function buildSelectorOptions(assets) {
  const contextProfiles = listRuntimeContexts(assets);
  const deliveryProfiles = Object.keys(assets.coreRulePack?.packKinds || {}).map((deliveryRef) => ({
    value: deliveryRef,
    label: deliveryRef,
    allowedAudienceProfiles: listAllowedAudienceProfilesForDelivery(assets, deliveryRef).map((item) => item.value)
  }));
  return {
    contextProfiles,
    deliveryProfiles,
    audienceProfiles: AUDIENCE_PROFILES,
    audienceSegments: AUDIENCE_SEGMENTS
  };
}

function buildFactCapabilityTemplates({ selection }) {
  return [
    {
      templateId: "school_safety_v2_context_fact_weather_current_condition",
      label: "实时天气核验",
      description: "通过请求槽注入当前天气事实；事实命中后只追加 Pack 声明的安全提醒点。",
      capabilityKind: "context_fact_admission",
      sourcePolicy: {
        sourceKind: "external_api",
        providerRef: "open_meteo_weather_api",
        admissionMode: "request_slot_only"
      },
      draft: {
        dynamicFactRequirementsDraft: [
          {
            requirementId: "school_safety_weather_current_condition",
            templateId: "school_safety_v2_context_fact_weather_current_condition",
            factRequirementType: "school_safety.weather.current_condition",
            verificationIntent: "verify_before_model_use",
            freshnessPolicy: "requires_current_evidence",
            contextSignal: "abnormal_weather_route_risk",
            factBinding: {
              factType: "school_safety.weather.current_condition",
              acceptedSignals: [
                "rain",
                "heavy_rain",
                "thunderstorm",
                "snow",
                "ice",
                "icy",
                "freezing_rain",
                "fog",
                "low_visibility",
                "waterlogging",
                "slippery",
                "high_temperature",
                "strong_wind"
              ]
            },
            applicabilityScope: {
              contextProfileRef: selection.contextProfileRef,
              deliveryProfileRef: selection.deliveryProfileRef
            },
            sourcePolicy: {
              sourceKind: "external_api",
              providerRef: "open_meteo_weather_api",
              admissionMode: "request_slot_only"
            }
          }
        ],
        contextualContentDraft: [
          {
            contentId: "school_safety_weather_current_condition_context_hint",
            templateId: "school_safety_v2_context_fact_weather_current_condition",
            contextSignal: "abnormal_weather_route_risk",
            contentRole: "model_facing_context_hint",
            modelFacingInstruction: "如果已准入事实显示下雨、积水或路面湿滑，就提醒路滑慢走、过路口和上下车放慢脚步、跟车辆保持距离；如果是雪或结冰，就提醒不奔跑、台阶坡道站稳再走；如果是雾或能见度低，就提醒先停下看清车辆和信号；如果是高温，就提醒补水、避开暴晒、不舒服及时求助；如果是大风，就提醒远离广告牌、树枝、临时搭建物和围挡；未命中事实时不要提天气。",
            factBinding: {
              factType: "school_safety.weather.current_condition",
              acceptedSignals: [
                "rain",
                "heavy_rain",
                "thunderstorm",
                "snow",
                "ice",
                "icy",
                "freezing_rain",
                "fog",
                "low_visibility",
                "waterlogging",
                "slippery",
                "high_temperature",
                "strong_wind"
              ]
            },
            applicabilityScope: {
              contextProfileRef: selection.contextProfileRef,
              deliveryProfileRef: selection.deliveryProfileRef
            },
            sourcePolicy: {
              sourceKind: "external_api",
              providerRef: "open_meteo_weather_api",
              admissionMode: "request_slot_only"
            }
          }
        ]
      }
    },
    {
      templateId: "school_safety_v2_context_fact_city_profile",
      label: "市级通行特点",
      description: "通过请求槽注入市级上下文事实；只在 Pack 声明信号命中时追加本地化提醒点。",
      capabilityKind: "context_fact_admission",
      sourcePolicy: {
        sourceKind: "operator_input",
        providerRef: "city_context_api_input",
        admissionMode: "request_slot_only"
      },
      draft: {
        dynamicFactRequirementsDraft: [
          {
            requirementId: "school_safety_city_profile",
            templateId: "school_safety_v2_context_fact_city_profile",
            factRequirementType: "school_safety.place_context.city_profile",
            verificationIntent: "verify_before_model_use",
            freshnessPolicy: "requires_declared_evidence",
            contextSignal: "city_level_route_context",
            factBinding: {
              factType: "school_safety.place_context.city_profile",
              acceptedSignals: [
                "city_peak_traffic_congestion",
                "high_e_bike_density",
                "waterfront_route_sections",
                "city_roadwork_or_temporary_control"
              ]
            },
            applicabilityScope: {
              contextProfileRef: selection.contextProfileRef,
              deliveryProfileRef: selection.deliveryProfileRef,
              resolutionLevel: "city"
            },
            sourcePolicy: {
              sourceKind: "operator_input",
              providerRef: "city_context_api_input",
              admissionMode: "request_slot_only"
            }
          }
        ],
        contextualContentDraft: [
          {
            contentId: "school_safety_city_profile_context_hint",
            templateId: "school_safety_v2_context_fact_city_profile",
            contextSignal: "city_level_route_context",
            contentRole: "model_facing_context_hint",
            modelFacingInstruction: "如果已准入事实显示本市早晚高峰车流、电动车密度、临水路段或道路临时管控等信号，只写命中的市级信号对应提醒；不得把未命中的市级特点写进正文，也不得扩展到未声明地点。",
            factBinding: {
              factType: "school_safety.place_context.city_profile",
              acceptedSignals: [
                "city_peak_traffic_congestion",
                "high_e_bike_density",
                "waterfront_route_sections",
                "city_roadwork_or_temporary_control"
              ]
            },
            applicabilityScope: {
              contextProfileRef: selection.contextProfileRef,
              deliveryProfileRef: selection.deliveryProfileRef,
              resolutionLevel: "city"
            },
            sourcePolicy: {
              sourceKind: "operator_input",
              providerRef: "city_context_api_input",
              admissionMode: "request_slot_only"
            }
          }
        ]
      }
    }
  ];
}

function buildRequest(selection) {
  const packSelection = toPackSelection(selection);
  return buildSchoolSafetyV2FormalRequest({
    requestId: [
      "pack_rule_workbench",
      selection.contextProfileRef,
      selection.deliveryProfileRef,
      selection.audienceProfileRef,
      selection.audienceSegmentRef
    ].join(":"),
    scenarioId: packSelection.scenarioId,
    packKind: packSelection.packKind,
    recipientMode: packSelection.recipientMode,
    gradeBand: packSelection.gradeBand
  });
}

function hasDraftOnlyWorkbenchArtifact(value) {
  if (Array.isArray(value)) {
    return value.some((item) => hasDraftOnlyWorkbenchArtifact(item));
  }
  if (!value || typeof value !== "object") {
    return false;
  }
  if (value.authorityLevel === "draft" || value.runtimeMeaning === "draft_preview_only") {
    return true;
  }
  return Object.values(value).some((item) => hasDraftOnlyWorkbenchArtifact(item));
}

function buildPrepare({ assets, selection }) {
  if (hasDraftOnlyWorkbenchArtifact(assets)) {
    return {
      formalMainlineStatus: "blocked_preview_only_draft",
      formalMainlineFailureStage: "pack_rule_workbench_preview_boundary",
      formalMainlineFailureReason: "draft_preview_only_assets_cannot_enter_formal_prepare",
      activeContextV2: {
        formalInputStatus: "blocked_preview_only_draft",
        missingFormalInputs: ["packRuleWorkbenchPreviewBoundary"]
      },
      runtimeExecutionBundleV2: null,
      bundleSummaryV2: {
        bundlePresent: false,
        missingContracts: ["packRuleWorkbenchPreviewBoundary"]
      }
    };
  }
  return buildRuntimeV2FormalPreparePayload({
    request: buildRequest(selection),
    options: createSchoolSafetyV2RuntimeSupport({ assets }),
    includeInternal: true
  });
}

function findThemeCandidate(assets, contextProfileRef) {
  return (Array.isArray(assets.sourceCandidatePool?.themes)
    ? assets.sourceCandidatePool.themes
    : []).find((theme) => theme.themeId === contextProfileRef) || null;
}

function findSegmentCandidate(themeCandidate, audienceSegmentRef) {
  return (Array.isArray(themeCandidate?.gradeBands)
    ? themeCandidate.gradeBands
    : []).find((item) => item.gradeBand === audienceSegmentRef) || null;
}

function buildCandidatePoint(pointId, text, sourceLabel) {
  return {
    pointId,
    text,
    sourceLabel,
    sourceId: "pack_rule_workbench_draft",
    authorityLevel: "draft",
    runtimeMeaning: "draft_preview_only",
    reviewRequired: true,
    ambiguity: false
  };
}

function applyRequiredPointDraft(assets, selection, texts) {
  if (!Array.isArray(texts)) {
    return;
  }
  const packSelection = toPackSelection(selection);
  const variants = assets.packProfile.requiredPointVariants || {};
  const prefix = `${packSelection.scenarioId}.`;
  const existingKeys = Object.keys(variants)
    .filter((key) => key.startsWith(prefix));
  const nextVariants = {};

  for (const [key, value] of Object.entries(variants)) {
    if (!key.startsWith(prefix)) {
      nextVariants[key] = value;
    }
  }

  texts.forEach((text, index) => {
    const key = existingKeys[index] || `${packSelection.scenarioId}.workbench_required_${String(index + 1).padStart(2, "0")}`;
    nextVariants[key] = [text];
  });

  assets.packProfile.requiredPointVariants = nextVariants;
}

function ensureThemeSegmentCandidate(assets, selection) {
  const theme = findThemeCandidate(assets, selection.contextProfileRef);
  if (!theme) {
    return null;
  }
  return findSegmentCandidate(theme, selection.audienceSegmentRef);
}

function applyPointGuidanceDraft(assets, selection, ruleDraft) {
  const segment = ensureThemeSegmentCandidate(assets, selection);
  if (!segment) {
    return;
  }
  const candidateTexts = uniqueTextList(ruleDraft.candidateCorePointTexts);
  if (Array.isArray(ruleDraft.candidateCorePointTexts)) {
    segment.coreCandidatePoints = candidateTexts.map((text, index) => buildCandidatePoint(
      `${selection.contextProfileRef}.${selection.audienceSegmentRef}.candidate_${String(index + 1).padStart(2, "0")}`,
      text,
      "候选核心动作点"
    ));
  }

  const optionalTexts = uniqueTextList(ruleDraft.optionalSupportPointTexts);
  if (Array.isArray(ruleDraft.optionalSupportPointTexts)) {
    segment.optionalSupportPoints = optionalTexts.map((text, index) => buildCandidatePoint(
      `${selection.contextProfileRef}.${selection.audienceSegmentRef}.optional_${String(index + 1).padStart(2, "0")}`,
      text,
      "可选补充动作点"
    ));
  }
}

function applyDeliveryDraft(assets, selection, deliveryDraft = {}) {
  const packKindContract = assets.coreRulePack?.packKinds?.[selection.deliveryProfileRef];
  if (!packKindContract) {
    return;
  }
  const targetWordCount = toPositiveInteger(deliveryDraft.targetWordCount);
  const hardCeiling = toPositiveInteger(deliveryDraft.hardCeiling);
  const tolerancePercent = Number(deliveryDraft.tolerancePercent);
  const maxActionPointCount = toPositiveInteger(deliveryDraft.maxActionPointCount);

  packKindContract.lengthBudget = packKindContract.lengthBudget || {};
  packKindContract.lengthBudget.authoritativeBudget = packKindContract.lengthBudget.authoritativeBudget || {};
  if (targetWordCount !== null) {
    packKindContract.lengthBudget.authoritativeBudget.targetWordCount = targetWordCount;
  }
  if (hardCeiling !== null) {
    packKindContract.lengthBudget.authoritativeBudget.hardCeiling = hardCeiling;
  }
  if (Number.isFinite(tolerancePercent) && tolerancePercent >= 0) {
    packKindContract.lengthBudget.authoritativeBudget.tolerancePercent = tolerancePercent;
  }
  if (maxActionPointCount !== null) {
    packKindContract.tagCountSemantics = packKindContract.tagCountSemantics || {};
    packKindContract.tagCountSemantics.coreActionPointHardMax = maxActionPointCount;
  }
}

function expressionPolicyKey(selection) {
  return [
    selection.contextProfileRef,
    selection.audienceSegmentRef,
    selection.deliveryProfileRef,
    selection.audienceProfileRef
  ].join(":");
}

function normalizeReplacementSignals(items = []) {
  if (!Array.isArray(items)) {
    return [];
  }
  return items.map((item) => {
    if (typeof item === "string") {
      const [targetSignal, replacementSignal] = item.split("=>").map(normalizeText);
      return compactObject({
        targetSignal,
        replacementSignal
      });
    }
    if (!item || typeof item !== "object") {
      return null;
    }
    return compactObject({
      targetSignal: normalizeText(item.targetSignal),
      replacementSignal: normalizeText(item.replacementSignal),
      replacementReason: normalizeText(item.replacementReason)
    });
  }).filter((item) => item && (item.targetSignal || item.replacementSignal));
}

function expressionDraftToForbiddenSignals(expressionDraft = {}) {
  const replacementSignals = normalizeReplacementSignals(expressionDraft.replacementExpressionSignals);
  const replacementTexts = replacementSignals
    .filter((item) => item.targetSignal && item.replacementSignal)
    .map((item) => `不要使用「${item.targetSignal}」，改用「${item.replacementSignal}」`);
  return uniqueTextList([
    ...uniqueTextList(expressionDraft.bannedExpressionSignals),
    ...uniqueTextList(expressionDraft.forbiddenOpeningFrames),
    ...uniqueTextList(expressionDraft.forbiddenContextFrames),
    ...replacementTexts
  ]);
}

function applyExpressionDraft(assets, selection, ruleDraft = {}) {
  const audienceOverrides = ruleDraft.audienceProfileOverrides || {};
  const expressionDraft = ruleDraft.expressionPolicyDraft || {};
  const policy = {};
  const contextualTaskLabel = normalizeText(expressionDraft.contextualTaskLabel);
  const toneRequirement = normalizeText(audienceOverrides.toneRequirement);
  const toneGuidance = normalizeText(expressionDraft.toneGuidance);
  const preferredAddressSignals = uniqueTextList(audienceOverrides.preferredAddressSignals);
  const openingSignals = uniqueTextList([
    ...uniqueTextList(audienceOverrides.openingSignals),
    ...uniqueTextList(expressionDraft.openingSignals)
  ]);
  const bannedExpressionSignals = expressionDraftToForbiddenSignals(expressionDraft);

  if (contextualTaskLabel) {
    policy.taskSceneLabel = contextualTaskLabel;
  }
  if (toneRequirement) {
    policy.toneRequirement = toneRequirement;
  }
  if (toneGuidance) {
    policy.toneGuidance = toneGuidance;
  }
  if (Array.isArray(audienceOverrides.preferredAddressSignals)) {
    policy.directAddressSignals = preferredAddressSignals;
  }
  if (Array.isArray(audienceOverrides.openingSignals) || Array.isArray(expressionDraft.openingSignals)) {
    policy.openingSignals = openingSignals;
  }
  if (bannedExpressionSignals.length > 0) {
    policy.forbiddenSceneFrames = bannedExpressionSignals;
  }
  if (Object.keys(policy).length === 0) {
    return;
  }

  assets.packProfile.runtimeExpressionPolicies = assets.packProfile.runtimeExpressionPolicies || {};
  assets.packProfile.runtimeExpressionPolicies.bySelection = assets.packProfile.runtimeExpressionPolicies.bySelection || {};
  assets.packProfile.runtimeExpressionPolicies.bySelection[expressionPolicyKey(selection)] = policy;
}

function applyRuleDraft({ assets, selection, ruleDraft = {} }) {
  const draftAssets = cloneJson(assets);
  const requiredTexts = Array.isArray(ruleDraft.requiredCorePointTexts)
    ? uniqueTextList(ruleDraft.requiredCorePointTexts)
    : null;

  if (requiredTexts) {
    applyRequiredPointDraft(draftAssets, selection, requiredTexts);
  }
  applyPointGuidanceDraft(draftAssets, selection, ruleDraft);
  applyDeliveryDraft(draftAssets, selection, ruleDraft.deliveryProfileDraft || {});
  applyExpressionDraft(draftAssets, selection, ruleDraft);

  return draftAssets;
}

function createSchoolSafetyV2PackRuleWorkbenchAdapter() {
  return {
    targetPackRef: PACK_ID,
    version: PACK_VERSION,
    loadSourceAssets: loadSchoolSafetyV2SourceAssets,
    normalizeSelection,
    buildSelectorOptions,
    buildFactCapabilityTemplates,
    buildPrepare,
    applyRuleDraft
  };
}

function createSchoolSafetyV2PackRuleWorkbenchAdapters() {
  const adapter = createSchoolSafetyV2PackRuleWorkbenchAdapter();
  return {
    [adapter.targetPackRef]: adapter
  };
}

module.exports = {
  createSchoolSafetyV2PackRuleWorkbenchAdapter,
  createSchoolSafetyV2PackRuleWorkbenchAdapters
};
