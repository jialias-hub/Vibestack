"use strict";

const { REQUEST_SCHEMA_VERSION_V1 } = require("../tr/contracts");
const { mapGradeConsumptionBand, deriveAudienceDepth } = require("../tr/grade-band");
const {
  getActivePackPolicyProfile
} = require("../tr/pack-execution-context");
const {
  compileSchoolRequestContext,
  getCompiledSchoolRequestArtifacts,
  selectDraftCheckContract
} = require("../../packs/school-safety/request-compiler");
const { resolvePackPolicyProfile, getPackKindConfig, getThemeConfig } = require("./pack-policy-resolver");
const {
  MANAGED_REQUEST_CANDIDATE_SCHEMA_VERSION
} = require("./contracts");

const GRADE_AGE_BAND = {
  grade_1: "6-8",
  grade_2: "7-9",
  grade_3: "8-10",
  grade_4: "9-11",
  grade_5: "10-12",
  grade_6: "11-12",
  grade_7: "12-13",
  grade_8: "13-14",
  grade_9: "14-15"
};

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function stripPackKindTags(tags) {
  return (tags || []).filter((tag) => typeof tag === "string" && !tag.startsWith("pack_kind:"));
}

function mapCallerType(inputSource) {
  switch (inputSource) {
    case "teacher_console":
    case "school_console":
      return "admin_console";
    case "batch_scheduler":
      return "scheduler";
    default:
      return "other";
  }
}

function deriveAgeBand(schoolStage, gradeDetail) {
  if (gradeDetail && GRADE_AGE_BAND[gradeDetail]) {
    return GRADE_AGE_BAND[gradeDetail];
  }

  switch (schoolStage) {
    case "kindergarten":
      return "3-6";
    case "primary":
      return "6-12";
    case "middle":
      return "12-15";
    case "high":
      return "15-18";
    default:
      return null;
  }
}

function buildWarningTags(verifiedDynamicFacts) {
  return unique(
    (verifiedDynamicFacts || []).map((fact) => {
      if (!fact?.factType) {
        return null;
      }
      return `${fact.factType}_candidate`;
    })
  );
}

function deriveTimeMode(input, verifiedDynamicFacts, inferred, packConfig, recommendationResult) {
  const primarySignalType = recommendationResult?.primaryRecommendation?.signalType || null;
  if (primarySignalType === "holiday_window") {
    return "seasonal_campaign";
  }
  if (primarySignalType === "warning_status") {
    return "warning_driven";
  }

  if ((verifiedDynamicFacts || []).some((item) => item.factType === "warning_status")) {
    return "warning_driven";
  }

  if (
    (verifiedDynamicFacts || []).some((item) => ["holiday_window", "special_campaign_window"].includes(item.factType))
    || inferred?.timeHints?.memorialDay
    || inferred?.timeHints?.timeSlot === "holiday_anchor_window"
    || Number(packConfig?.durationMinutes) === 30
  ) {
    return "seasonal_campaign";
  }

  return "current_request";
}

function deriveUrgency(input, verifiedDynamicFacts) {
  const primaryUrgency = input?.primaryUrgency || null;
  if (primaryUrgency) {
    return primaryUrgency;
  }

  const text = String(input?.naturalRequest || "");

  if (
    (verifiedDynamicFacts || []).some((item) => ["warning_status", "weather_now", "ad_hoc_incident"].includes(item.factType))
    || text.includes("今天")
    || text.includes("立即")
    || text.includes("尽快")
  ) {
    return "high";
  }

  return "medium";
}

function buildSeasonalHints(recommendationResult, verifiedDynamicFacts, inferred, packConfig, pdeProfile) {
  const themeConfig = recommendationResult?.recommendedTheme?.scenario
    ? getThemeConfig(pdeProfile, recommendationResult.recommendedTheme.scenario)
    : null;
  const dynamicSeasonalFactTypes = themeConfig?.managedRequestHints?.dynamicSeasonalFactTypes || [];
  const hasConfiguredDynamicRisk = (verifiedDynamicFacts || []).some((item) => dynamicSeasonalFactTypes.includes(item.factType));
  const routingSignalTags = Array.isArray(inferred?.routingSignalTags) ? inferred.routingSignalTags : [];
  const seasonalSignalConfig = themeConfig?.managedRequestHints?.seasonalHintsOnTimeSignals || {};
  const hasConfiguredTimeSignal = (
    (seasonalSignalConfig.season || []).some((value) => routingSignalTags.includes(`season:${value}`))
    || (seasonalSignalConfig.memorialDay || []).some((value) => routingSignalTags.includes(`memorial_day:${value}`))
    || (seasonalSignalConfig.timeSlot || []).some((value) => routingSignalTags.includes(`time_slot:${value}`))
  );

  return unique([
    ...(Number(packConfig?.durationMinutes) === 30 ? ["seasonal_pack_window"] : []),
    ...((verifiedDynamicFacts || []).some((item) => ["holiday_window", "special_campaign_window"].includes(item.factType))
      ? ["seasonal_window_active"]
      : []),
    ...((hasConfiguredDynamicRisk || hasConfiguredTimeSignal)
      ? (themeConfig?.managedRequestHints?.seasonalHintsOnDynamicRisk || [])
      : []),
    ...routingSignalTags.filter((item) => /^(season:|memorial_day:|time_slot:)/.test(item))
  ]);
}

function buildMissingFields(input, inferred) {
  const prepareRegion = input?.prepareAdmission?.resolvedRegion || input?.regionContext || {};
  const missingFields = [];

  if (!inferred?.targetAudience || inferred.targetAudience === "unknown") {
    missingFields.push({
      fieldKey: "audience.primaryGroup",
      reasonCode: "missing_audience_detail"
    });
  }

  if (!inferred?.schoolStage || inferred.schoolStage === "unknown") {
    missingFields.push({
      fieldKey: "audience.schoolStage",
      reasonCode: "missing_school_stage"
    });
  }

  if (!prepareRegion?.provinceCode) {
    missingFields.push({
      fieldKey: "region.provinceCode",
      reasonCode: "missing_region_detail"
    });
  }

  if (!prepareRegion?.cityCode) {
    missingFields.push({
      fieldKey: "region.cityCode",
      reasonCode: "missing_region_detail"
    });
  }

  return missingFields;
}

function buildCompiledRequestMissingFields(compiledRequestContext, shouldEnforceCompiledCompleteness) {
  const missingFields = [];

  if (!shouldEnforceCompiledCompleteness) {
    return missingFields;
  }

  if (!compiledRequestContext) {
    missingFields.push({
      fieldKey: "packInput.school.compiledRequestContext",
      reasonCode: "missing_compiled_request_context"
    });
    return missingFields;
  }

  if (compiledRequestContext?.prepareAdmission?.policy == null) {
    missingFields.push({
      fieldKey: "requestContext.prepareAdmission.policy",
      reasonCode: "missing_compiled_prepare_admission_policy"
    });
  }

  if (compiledRequestContext?.businessPromptTemplateSelection == null) {
    missingFields.push({
      fieldKey: "requestContext.businessPromptTemplateSelection",
      reasonCode: "missing_compiled_business_prompt_backbone"
    });
  }

  if (compiledRequestContext?.sceneBundle == null) {
    missingFields.push({
      fieldKey: "requestContext.sceneBundle",
      reasonCode: "missing_compiled_scene_bundle"
    });
  }

  if (compiledRequestContext?.deliveryMode == null) {
    missingFields.push({
      fieldKey: "requestContext.deliveryMode",
      reasonCode: "missing_compiled_delivery_mode"
    });
  }

  return missingFields;
}

function buildPackSpecialConsiderations(inferred, packConfig, packKind) {
  return unique([
    ...stripPackKindTags(packConfig?.managedRequestHints?.specialConsiderations || []),
    ...stripPackKindTags(Array.isArray(inferred?.routingSignalTags) ? inferred.routingSignalTags : []),
    ...(packKind ? [`pack_kind:${packKind}`] : [])
  ]);
}

function buildLocalityBaselineContext(recommendationResult, inferred) {
  const localityRiskBaseline = inferred?.recommendationSignals?.localityRiskBaseline || null;
  if (!localityRiskBaseline) {
    return null;
  }

  const primaryMeta = recommendationResult?.primaryRecommendation?.sourceMeta || null;
  const matchedBaselineIds = Array.isArray(localityRiskBaseline.matchedBaselineIds)
    ? localityRiskBaseline.matchedBaselineIds
    : (localityRiskBaseline.primaryBaseline?.baselineId
      ? [localityRiskBaseline.primaryBaseline.baselineId]
      : []);
  const matchedPortraitIds = Array.isArray(localityRiskBaseline.matchedPortraitIds)
    ? localityRiskBaseline.matchedPortraitIds
    : [];
  const factors = Array.isArray(localityRiskBaseline.appliedFactors)
    ? localityRiskBaseline.appliedFactors
    : [];
  const appliedAs = recommendationResult?.primaryRecommendation?.decisionLayer === "P2"
    ? "primary"
    : (matchedBaselineIds.length > 0 ? "watchlist_only" : "not_applied");

  return {
    baselineIds: matchedBaselineIds,
    portraitIds: matchedPortraitIds,
    factors,
    primaryBaselineId: primaryMeta?.baselineId || localityRiskBaseline.primaryBaseline?.baselineId || null,
    appliedAs
  };
}

function resolvePackConfig(recommendationResult, inferred, options = {}) {
  const pdeProfile = resolvePackPolicyProfile(
    options.pdeProfile
    || options.packBundle?.pdeProfile
    || inferred?.pdeProfile
    || getActivePackPolicyProfile()
  );
  const packKind = options.packKindOverride
    || recommendationResult?.packRecommendation?.packKind
    || inferred?.recommendedPackKind
    || null;

  return {
    pdeProfile,
    packKind,
    packConfig: packKind ? getPackKindConfig(pdeProfile, packKind) : null
  };
}

function buildManagedRequestCandidate(input, recommendationBundle, options = {}) {
  const recommendationResult = recommendationBundle?.recommendation_result || recommendationBundle;
  const inferred = recommendationBundle?.inferred || {};
  const verifiedDynamicFacts = inferred.verifiedDynamicFacts || [];
  const adaptedInput = recommendationBundle?.adaptedInput || null;
  const explicitCompiledSchoolInput = input?.packInput?.school || null;
  const shouldEnforceCompiledCompleteness = Boolean(
    explicitCompiledSchoolInput?.compiledRequestContext
    || explicitCompiledSchoolInput?.compiledRequestArtifacts
    || options?.compiledRequestArtifacts
  );
  const compiledRequestContext = compileSchoolRequestContext(adaptedInput || input, {
    ...options,
    adaptedInput
  });
  const compiledRequestArtifacts = getCompiledSchoolRequestArtifacts(adaptedInput || input, options);
  const resolvedRegion = compiledRequestContext?.prepareAdmission?.resolvedRegion || {};
  const resolvedAudience = compiledRequestContext?.prepareAdmission?.resolvedAudience
    || compiledRequestContext?.audience?.targetAudience
    || "unknown";
  const prepareAdmission = {
    resolvedRegion,
    resolvedAudience,
    policy: compiledRequestContext?.prepareAdmission?.policy || null
  };
  const businessPromptTemplateSelection = compiledRequestContext?.businessPromptTemplateSelection || null;
  const effectivePackKind = businessPromptTemplateSelection?.requestedPackKind
    || recommendationResult?.packRecommendation?.packKind
    || inferred?.recommendedPackKind
    || null;
  const { pdeProfile, packKind, packConfig } = resolvePackConfig(recommendationResult, inferred, {
    ...options,
    packKindOverride: effectivePackKind
  });
  const decisionStatus = recommendationResult?.decisionStatus;
  const packHint = packKind
    ? {
        packFamily: recommendationResult?.packRecommendation?.packFamily || packConfig?.packFamily || "default",
        packKind,
        packKindSource: businessPromptTemplateSelection ? "business_prompt_backbone" : "pde_route",
        specialConsiderations: buildPackSpecialConsiderations(inferred, packConfig, packKind),
        businessPromptTemplateSelection
      }
    : null;

  if (decisionStatus !== "recommended" || !recommendationResult?.recommendedTheme?.scenario) {
    return {
      schemaVersion: MANAGED_REQUEST_CANDIDATE_SCHEMA_VERSION,
      requestId: input.requestId,
      candidateStatus: decisionStatus === "manual_review" ? "manual_review" : "needs_clarification",
      deliveryBucket: "暂不可交付",
      deliveryBucketCode: "not_ready",
      deliveryBucketExplanation: decisionStatus === "manual_review"
        ? "当前命中了需人工确认的动态风险线索。"
        : "当前推荐入口仍需澄清，不进入交付候选。",
      sourceRecommendationStatus: decisionStatus,
      managedRequest: null,
      managedBy: {
        scenarioSource: "pde_route",
        packKindSource: businessPromptTemplateSelection ? "business_prompt_backbone" : "none",
        channelSource: "operator_preference",
        toneSource: "operator_preference",
        dynamicFactRefs: verifiedDynamicFacts.map((item) => item.factId)
      },
      missingFields: decisionStatus === "manual_review"
        ? []
        : (recommendationResult?.clarificationNeeds || []).map((item) => ({
            fieldKey: item.fieldKey,
            reasonCode: item.reasonCode
          })),
      packHint
    };
  }

  const scenario = recommendationResult.recommendedTheme.scenario;
  const missingFields = [
    ...buildMissingFields({
      ...input,
      prepareAdmission
    }, {
      ...inferred,
      targetAudience: resolvedAudience
    }),
    ...buildCompiledRequestMissingFields(compiledRequestContext, shouldEnforceCompiledCompleteness)
  ];
  const gradeDetail = compiledRequestContext?.audience?.gradeDetail || inferred.gradeDetail;
  const schoolStage = compiledRequestContext?.audience?.schoolStage || inferred.schoolStage || "unknown";
  const targetAudience = resolvedAudience || "unknown";
  const gradeConsumptionBand = mapGradeConsumptionBand(schoolStage, gradeDetail);
  const audienceDepth = deriveAudienceDepth(schoolStage, gradeDetail);
  const mustAvoid = Array.isArray(input?.operatorPreferences?.mustAvoid)
    ? input.operatorPreferences.mustAvoid.slice()
    : [];
  const warningTags = buildWarningTags(verifiedDynamicFacts);
  const packSpecialConsiderations = buildPackSpecialConsiderations(inferred, packConfig, packKind);
  const localityBaseline = buildLocalityBaselineContext(recommendationResult, inferred);
  const preferredStructure = Array.isArray(recommendationBundle?.kernelResult?.route?.preferredStructure)
    && recommendationBundle.kernelResult.route.preferredStructure.length > 0
    ? recommendationBundle.kernelResult.route.preferredStructure
    : (packConfig?.preferredStructure || []);
  const recommendationBoundaryAudit = inferred.recommendationBoundaryAudit || recommendationResult?.recommendationBoundaryAudit || null;
  const draftCheckContract = selectDraftCheckContract(compiledRequestArtifacts, packKind, scenario)
    || compiledRequestContext?.draftCheckContract
    || null;
  const riskPriority = recommendationResult?.primaryRecommendation?.decisionLayer
    || compiledRequestContext?.riskPriority
    || null;
  const dynamicSignals = unique([
    ...(Array.isArray(compiledRequestContext?.dynamicSignals) ? compiledRequestContext.dynamicSignals : []),
    ...(recommendationResult?.primaryRecommendation?.signalType
      ? [`signal_type:${recommendationResult.primaryRecommendation.signalType}`]
      : []),
    ...buildWarningTags(verifiedDynamicFacts)
  ]);

  const managedRequest = {
    schemaVersion: REQUEST_SCHEMA_VERSION_V1,
    requestId: input.requestId,
    caller: {
      callerId: "recommendation_layer",
      callerType: mapCallerType(input.inputSource)
    },
    intent: {
      scenario,
      goal: "generate_safety_notice",
      urgency: deriveUrgency(
        {
          ...input,
          primaryUrgency: recommendationResult?.primaryRecommendation?.urgency || null
        },
        verifiedDynamicFacts
      )
    },
    audience: {
      primaryGroup: targetAudience,
      schoolStage,
      gradeDetail,
      gradeConsumptionBand,
      audienceDepth,
      ageBand: deriveAgeBand(schoolStage, gradeDetail)
    },
    region: {
      countryCode: resolvedRegion.countryCode || "CN",
      provinceCode: resolvedRegion.provinceCode || null,
      cityCode: resolvedRegion.cityCode || null,
      districtCode: resolvedRegion.districtCode || null,
      streetCode: resolvedRegion.streetCode || null,
      campusCode: resolvedRegion.campusCode || null,
      regionPrecision: resolvedRegion.regionPrecision || "unknown"
    },
    channel: {
      type: inferred.recommendedChannelType || inferred.channelType || "notice",
      lengthBudget: inferred.lengthBudget || "medium",
      tone: inferred.tone || "neutral"
    },
    timeContext: {
      requestTime: input?.timeContext?.requestTime || new Date().toISOString(),
      timeMode: deriveTimeMode(input, verifiedDynamicFacts, inferred, packConfig, recommendationResult),
      timezone: input?.timeContext?.timezone || "Asia/Shanghai",
      warningTags,
      eventWindow: input?.timeContext?.eventWindow || {
        startAt: null,
        endAt: null
      }
    },
    requestContext: {
      campusLocale: input?.schoolContext?.campusLocale || "unknown",
      seasonalHints: buildSeasonalHints(recommendationResult, verifiedDynamicFacts, inferred, packConfig, pdeProfile),
      specialConsiderations: packSpecialConsiderations,
      selectedPack: compiledRequestContext?.selectedPack || "school-safety",
      packKind,
      riskPriority,
      dynamicSignals,
      timeWindow: compiledRequestContext?.timeWindow || null,
      audienceMode: compiledRequestContext?.audienceMode || null,
      deliveryMode: compiledRequestContext?.deliveryMode || null,
      sceneBundle: compiledRequestContext?.sceneBundle || null,
      defaultPrimarySceneCandidates: Array.isArray(compiledRequestContext?.defaultPrimarySceneCandidates)
        ? compiledRequestContext.defaultPrimarySceneCandidates.slice()
        : [],
      secondaryWatchlist: Array.isArray(recommendationResult?.secondaryWatchlist)
        ? recommendationResult.secondaryWatchlist
        : [],
      themeRecommendationPlan: recommendationResult?.themeRecommendationPlan || null,
      generationPlan: compiledRequestContext?.generationPlan || null,
      draftCheckContract,
      productionFinisherPolicy: compiledRequestContext?.productionFinisherPolicy || null,
      productionReadinessPolicy: compiledRequestContext?.productionReadinessPolicy || null,
      primaryRecommendation: recommendationResult?.primaryRecommendation || null,
      recommendationBoundaryAudit,
      localityBaseline,
      historyContext: inferred.historyContext || null,
      businessPromptTemplateSelection,
      userProvidedFacts: gradeDetail && gradeDetail !== "unknown"
        ? [`grade_detail:${gradeDetail}`]
        : [],
      prepareAdmission
    },
    preferences: {
      mustAvoid,
      preferredStructure
    }
  };

  return {
    schemaVersion: MANAGED_REQUEST_CANDIDATE_SCHEMA_VERSION,
    requestId: input.requestId,
    candidateStatus: missingFields.length === 0 ? "ready_candidate" : "partial_candidate",
    deliveryBucket: missingFields.length === 0 ? "受控交付" : "暂不可交付",
    deliveryBucketCode: missingFields.length === 0 ? "controlled_delivery" : "not_ready",
    deliveryBucketExplanation: missingFields.length === 0
      ? "已形成可进入后续 draft-check 的受控交付候选。"
      : "仍存在缺省字段，需要补齐后再进入受控交付候选。",
    sourceRecommendationStatus: decisionStatus,
    managedRequest,
    managedBy: {
      scenarioSource: "pde_route",
      packSource: packKind ? "pde_route" : "none",
      packKindSource: businessPromptTemplateSelection ? "business_prompt_backbone" : (packKind ? "pde_route" : "none"),
      channelSource: input?.operatorPreferences?.channelPreference && input.operatorPreferences.channelPreference !== "unknown"
        ? "operator_preference"
        : "default_policy",
      toneSource: input?.operatorPreferences?.tonePreference && input.operatorPreferences.tonePreference !== "unknown"
        ? "operator_preference"
        : "pde_route",
      dynamicFactRefs: verifiedDynamicFacts.map((item) => item.factId),
      decisionLayer: recommendationResult?.primaryRecommendation?.decisionLayer || null,
      packKind,
      audienceDepth,
      businessPromptTemplateSelection,
      localityBaselineSource: localityBaseline,
      recommendationBoundarySource: recommendationBoundaryAudit
    },
    missingFields,
    packHint
  };
}

module.exports = {
  buildManagedRequestCandidate
};
