const { buildId } = require("./ids");
const {
  REQUEST_SCHEMA_VERSION_V0,
  REQUEST_SCHEMA_VERSION_V1
} = require("./contracts");
const { normalizeGradeAudience } = require("./grade-band");

function buildAudienceKey(audience) {
  return `${audience.primaryGroup || "unknown"}:${audience.schoolStage || "unknown"}`;
}

function buildRegionKey(region) {
  return [
    region.countryCode || "unknown",
    region.provinceCode || "none",
    region.cityCode || "none",
    region.districtCode || "none",
    region.streetCode || "none",
    region.campusCode || "none"
  ].join(":");
}

function deriveRegionPrecision(region) {
  if (region.campusCode) {
    return "campus";
  }
  if (region.streetCode) {
    return "street";
  }
  if (region.districtCode) {
    return "district";
  }
  if (region.cityCode) {
    return "city";
  }
  if (region.provinceCode) {
    return "province";
  }
  return "country";
}

function buildClarificationItem(nextId, sessionId, askedBy, fieldKey, reasonCode, question, blocking) {
  return {
    clarificationId: nextId("clr"),
    fieldKey,
    reasonCode,
    askedBy,
    question,
    required: true,
    blocking,
    traceRefs: []
  };
}

function normalizeRequestV1(request, nowIso) {
  if (request.schemaVersion === REQUEST_SCHEMA_VERSION_V1) {
    return {
      ...request,
      timeContext: {
        requestTime: request.timeContext.requestTime,
        timeMode: request.timeContext.timeMode,
        timezone: request.timeContext.timezone,
        warningTags: Array.isArray(request.timeContext.warningTags) ? request.timeContext.warningTags : [],
        eventWindow: request.timeContext.eventWindow || {
          startAt: null,
          endAt: null
        }
      },
      region: {
        ...request.region,
        streetCode: request.region.streetCode || null,
        campusCode: request.region.campusCode || null,
        regionPrecision: request.region.regionPrecision || deriveRegionPrecision(request.region)
      }
    };
  }

  if (request.schemaVersion === REQUEST_SCHEMA_VERSION_V0) {
    return {
      ...request,
      schemaVersion: REQUEST_SCHEMA_VERSION_V1,
      region: {
        ...request.region,
        streetCode: null,
        campusCode: null,
        regionPrecision: deriveRegionPrecision(request.region || {})
      },
      timeContext: {
        requestTime: nowIso,
        timeMode: "current_request",
        timezone: "Asia/Shanghai",
        warningTags: [],
        eventWindow: {
          startAt: null,
          endAt: null
        }
      }
    };
  }

  return request;
}

function buildSession(request, nextId) {
  const now = new Date().toISOString();
  const normalizedRequest = normalizeRequestV1(request, now);
  const sessionId = buildId("ssn");
  const requestContext = normalizedRequest.requestContext || {};
  const preferences = normalizedRequest.preferences || {};
  const normalizedGradeAudience = normalizeGradeAudience({
    schoolStage: normalizedRequest.audience?.schoolStage,
    gradeDetail: normalizedRequest.audience?.gradeDetail,
    userProvidedFacts: requestContext.userProvidedFacts
  });

  const extension = {
    schemaVersion: "school_safety_extension_v0",
    scenario: {
      primary: normalizedRequest.intent.scenario,
      subtypes: [],
      seasonality: [],
      riskLevelHint: normalizedRequest.intent.urgency || "unknown"
    },
    audience: {
      primaryGroup: normalizedRequest.audience.primaryGroup || "student",
      schoolStage: normalizedRequest.audience.schoolStage || "unknown",
      gradeDetail: normalizedGradeAudience.gradeDetail,
      gradeConsumptionBand: normalizedGradeAudience.gradeConsumptionBand,
      audienceDepth: normalizedGradeAudience.audienceDepth,
      ageBand: normalizedRequest.audience.ageBand || null,
      specialConsiderations: Array.isArray(requestContext.specialConsiderations) ? requestContext.specialConsiderations : []
    },
    region: {
      countryCode: normalizedRequest.region.countryCode || "CN",
      provinceCode: normalizedRequest.region.provinceCode || null,
      cityCode: normalizedRequest.region.cityCode || null,
      districtCode: normalizedRequest.region.districtCode || null,
      streetCode: normalizedRequest.region.streetCode || null,
      campusCode: normalizedRequest.region.campusCode || null,
      regionPrecision: normalizedRequest.region.regionPrecision || deriveRegionPrecision(normalizedRequest.region),
      campusLocale: requestContext.campusLocale || "unknown",
      seasonalContext: Array.isArray(requestContext.seasonalHints) ? requestContext.seasonalHints : []
    },
    channel: {
      type: normalizedRequest.channel.type,
      lengthBudget: normalizedRequest.channel.lengthBudget || "medium",
      tone: normalizedRequest.channel.tone || "neutral",
      formatConstraints: []
    },
    timeContext: {
      requestTime: normalizedRequest.timeContext.requestTime,
      timeMode: normalizedRequest.timeContext.timeMode,
      timezone: normalizedRequest.timeContext.timezone,
      warningTags: normalizedRequest.timeContext.warningTags,
      eventWindow: normalizedRequest.timeContext.eventWindow
    },
    requestContext: {
      campusLocale: requestContext.campusLocale || "unknown",
      seasonalHints: Array.isArray(requestContext.seasonalHints) ? requestContext.seasonalHints : [],
      specialConsiderations: Array.isArray(requestContext.specialConsiderations) ? requestContext.specialConsiderations : [],
      primaryRecommendation: requestContext.primaryRecommendation || null,
      secondaryWatchlist: Array.isArray(requestContext.secondaryWatchlist) ? requestContext.secondaryWatchlist : [],
      themeRecommendationPlan: requestContext.themeRecommendationPlan || null,
      generationPlan: requestContext.generationPlan || null,
      productionFinisherPolicy: requestContext.productionFinisherPolicy || null,
      productionReadinessPolicy: requestContext.productionReadinessPolicy || null,
      recommendationBoundaryAudit: requestContext.recommendationBoundaryAudit || null,
      localityBaseline: requestContext.localityBaseline || null,
      businessPromptTemplateSelection: requestContext.businessPromptTemplateSelection || null,
      historyContext: requestContext.historyContext || null,
      userProvidedFacts: Array.isArray(requestContext.userProvidedFacts) ? requestContext.userProvidedFacts : []
    },
    policyContext: {
      applicableRuleSetIds: [],
      requiredPoints: [],
      prohibitedClaims: [],
      clarificationNeeds: [],
      factQueryPlan: null,
      pendingFactBoundOverlays: [],
      activatedFactBoundOverlays: [],
      packRuntime: null,
      cityContext: null,
      districtContext: null
    },
    factContext: {
      factBindings: [],
      missingFacts: [],
      sourceRefs: [],
      timeFacts: [],
      cityFactContext: null,
      districtFactContext: null
    },
    renderContext: {
      templatePackId: null,
      mustIncludeSections: [],
      preferredStructure: Array.isArray(preferences.preferredStructure) ? preferences.preferredStructure : [],
      expressionEnhancementAllowed: false
    }
  };

  const kernel = {
    schemaVersion: "school_safety_kernel_v0",
    sessionId,
    requestId: normalizedRequest.requestId,
    domain: "school_safety",
    processingStage: "intake",
    status: "open",
    inputMode: "api",
    scenarioKey: extension.scenario.primary,
    audienceKey: buildAudienceKey(extension.audience),
    regionKey: buildRegionKey(extension.region),
    channelKey: extension.channel.type,
    ruleDecisionSummary: {
      overallState: "pending",
      hitCount: 0,
      conflictCount: 0,
      needsClarification: false
    },
    factDecisionSummary: {
      overallState: "pending",
      boundFactCount: 0,
      missingFactCount: 0,
      needsClarification: false
    },
    outputReadiness: {
      canRender: false,
      blockingReasonCodes: []
    },
    ownership: {
      sessionOwner: "runtime_orchestrator",
      lastMutatedBy: "session_builder"
    },
    trace: {
      createdAt: now,
      updatedAt: now,
      lastEventId: null
    }
  };

  const clarificationItems = [];

  if (!normalizedRequest.audience.primaryGroup) {
    clarificationItems.push(
      buildClarificationItem(
        nextId,
        sessionId,
        "session_builder",
        "audience.primaryGroup",
        "missing_audience_detail",
        "请补充当前提醒面向的主要对象。",
        true
      )
    );
  }

  if (!normalizedRequest.channel.type) {
    clarificationItems.push(
      buildClarificationItem(
        nextId,
        sessionId,
        "session_builder",
        "channel.type",
        "missing_channel_detail",
        "请补充当前投放渠道类型。",
        true
      )
    );
  }

  if (extension.timeContext.timeMode === "warning_driven" && extension.timeContext.warningTags.length === 0) {
    clarificationItems.push(
      buildClarificationItem(
        nextId,
        sessionId,
        "session_builder",
        "timeContext.warningTags",
        "missing_fact_anchor",
        "当前请求为预警驱动模式，请补充 warningTags 作为事实线索提示。",
        false
      )
    );
  }

  const clarification = clarificationItems.length
    ? {
        schemaVersion: "school_safety_clarification_contract_v0",
        sessionId,
        status: "open",
        items: clarificationItems
      }
    : null;

  return {
    sessionId,
    kernel,
    extension,
    clarification,
    normalizedRequest
  };
}

module.exports = {
  buildSession
};
