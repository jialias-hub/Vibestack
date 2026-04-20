"use strict";

const {
  RECOMMENDATION_RESULT_SCHEMA_VERSION
} = require("./contracts");
const {
  PDE_RECOMMENDATION_KERNEL_INPUT_SCHEMA_VERSION
} = require("./kernel-contracts");
const {
  canAdaptFrontendPromptInput,
  inferStructuredPackKind,
  normalizeStructuredFrontendInput
} = require("./frontend-prompt-adapter");
const {
  attachCompiledSchoolRequestContext,
  compileSchoolRequestContext
} = require("../../packs/school-safety/request-compiler");
const { runRecommendationKernel } = require("./recommendation-kernel");
const { resolvePackPolicyProfile, getPackKindConfig } = require("./pack-policy-resolver");
const { getActivePackPolicyProfile } = require("../tr/pack-execution-context");
const { inferTimeAwareness } = require("../../shared/recommendation-signal-utils");

const GRADE_KEYWORDS = [
  ["一年级", "grade_1"],
  ["二年级", "grade_2"],
  ["三年级", "grade_3"],
  ["四年级", "grade_4"],
  ["五年级", "grade_5"],
  ["六年级", "grade_6"],
  ["七年级", "grade_7"],
  ["八年级", "grade_8"],
  ["九年级", "grade_9"]
];

function normalizeText(value) {
  return String(value || "").trim();
}

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function includesAny(text, keywords) {
  return (keywords || []).some((keyword) => text.includes(keyword));
}

function asArray(value) {
  if (Array.isArray(value)) {
    return value;
  }
  return value ? [value] : [];
}

function asObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function matchesField(actualValue, expectedValue) {
  const expectedValues = asArray(expectedValue).filter(Boolean);
  if (expectedValues.length === 0) {
    return true;
  }
  return expectedValues.includes(actualValue);
}

function matchesSelector(selector, context) {
  return Object.entries(asObject(selector)).every(([field, expectedValue]) => matchesField(context[field], expectedValue));
}

function mapCampusLocaleToUrbanicity(campusLocale) {
  switch (campusLocale) {
    case "urban":
    case "suburban":
    case "rural":
      return campusLocale;
    case "mixed":
      return "urban_rural_edge";
    case "coastal":
      return "suburban";
    default:
      return "unknown";
  }
}

function deriveImplicitExposure(field, campusLocale) {
  if (field === "waterExposure" && campusLocale === "coastal") {
    return "high";
  }
  if (field === "trafficExposure") {
    if (campusLocale === "urban") {
      return "high";
    }
    if (campusLocale === "suburban" || campusLocale === "mixed") {
      return "medium_high";
    }
  }
  if (field === "tourismOrCrowdExposure" && campusLocale === "coastal") {
    return "medium_high";
  }
  return null;
}

function buildLocalityContext(input, timeHints) {
  const schoolContext = input?.schoolContext || {};
  const regionContext = input?.regionContext || {};
  const campusLocale = schoolContext.campusLocale || "unknown";

  return {
    provinceCode: regionContext.provinceCode || null,
    cityCode: regionContext.cityCode || null,
    districtCode: regionContext.districtCode || null,
    campusCode: regionContext.campusCode || null,
    schoolStage: schoolContext.schoolStage || "unknown",
    campusLocale,
    urbanicity: schoolContext.urbanicity || mapCampusLocaleToUrbanicity(campusLocale),
    waterExposure: schoolContext.waterExposure || deriveImplicitExposure("waterExposure", campusLocale),
    trafficExposure: schoolContext.trafficExposure || deriveImplicitExposure("trafficExposure", campusLocale),
    tourismOrCrowdExposure: schoolContext.tourismOrCrowdExposure || deriveImplicitExposure("tourismOrCrowdExposure", campusLocale),
    seasonalRiskBias: schoolContext.seasonalRiskBias || (["spring", "summer"].includes(timeHints?.season) ? "spring_summer_risk" : null),
    season: timeHints?.season || null,
    timeSlot: timeHints?.timeSlot || null,
    memorialDay: timeHints?.memorialDay || null
  };
}

function buildFactorTags(record) {
  return Object.entries(asObject(record))
    .flatMap(([field, value]) => asArray(value).filter(Boolean).map((item) => `${field}:${item}`));
}

function normalizeBaselineConfig(baseline) {
  const regionSelector = asObject(baseline.regionSelector);
  const legacyRegionSelector = {
    ...(baseline.provinceCode ? { provinceCode: baseline.provinceCode } : {}),
    ...(baseline.cityCode ? { cityCode: baseline.cityCode } : {}),
    ...(baseline.districtCode ? { districtCode: baseline.districtCode } : {})
  };

  return {
    baselineId: baseline.baselineId || baseline.ruleId || "locality_baseline",
    regionSelector: Object.keys(regionSelector).length > 0 ? regionSelector : legacyRegionSelector,
    schoolStages: asArray(baseline.schoolStages || baseline.schoolStage),
    portraitRefs: asArray(baseline.portraitRefs),
    priorityTheme: baseline.priorityTheme || null,
    themeCandidates: unique([
      baseline.priorityTheme || null,
      ...asArray(baseline.themeCandidates)
    ]),
    reasonCode: baseline.reasonCode || "locality_risk_baseline_matched",
    decisionMode: baseline.decisionMode || "primary_when_no_upper_signal",
    priorityScore: Number.isFinite(Number(baseline.priorityScore)) ? Number(baseline.priorityScore) : 0,
    urgencyFloor: baseline.urgencyFloor || "medium",
    watchlist: Array.isArray(baseline.watchlist) ? baseline.watchlist : [],
    packKindByTimeSlot: asObject(baseline.packKindByTimeSlot),
    factorTags: asArray(baseline.factorTags),
    localityProfileOverlay: asObject(baseline.localityProfileOverlay),
    regionalExpression: asObject(baseline.regionalExpression),
    policyFocus: asArray(baseline.policyFocus),
    timeWindowBias: asObject(baseline.timeWindowBias)
  };
}

function matchesBaseline(baseline, context, matchedPortraitIds) {
  if (!matchesSelector(baseline.regionSelector, context)) {
    return false;
  }
  if (baseline.schoolStages.length > 0 && !baseline.schoolStages.includes(context.schoolStage)) {
    return false;
  }
  if (baseline.portraitRefs.length > 0 && !baseline.portraitRefs.every((portraitId) => matchedPortraitIds.includes(portraitId))) {
    return false;
  }
  return true;
}

function resolvePackKindHint(baseline, timeHints) {
  return baseline.packKindByTimeSlot[timeHints?.timeSlot]
    || baseline.packKindByTimeSlot.default
    || null;
}

function baselineSpecificityScore(baseline) {
  return Object.keys(baseline.regionSelector || {}).length * 10
    + baseline.portraitRefs.length * 3
    + (baseline.schoolStages.length > 0 ? 1 : 0);
}

function choosePrimaryBaseline(matchedBaselines) {
  return (matchedBaselines || [])
    .filter((baseline) => baseline.decisionMode === "primary_when_no_upper_signal" && baseline.priorityTheme)
    .sort((left, right) => {
      const priorityDiff = Number(right.priorityScore || 0) - Number(left.priorityScore || 0);
      if (priorityDiff !== 0) {
        return priorityDiff;
      }
      return baselineSpecificityScore(right) - baselineSpecificityScore(left);
    })[0] || null;
}

function inferChannelType(naturalRequest, operatorPreferences) {
  if (operatorPreferences?.channelPreference && operatorPreferences.channelPreference !== "unknown") {
    return operatorPreferences.channelPreference;
  }

  const text = normalizeText(naturalRequest);
  if (text.includes("家长群") || text.includes("群发")) {
    return "parent_group";
  }
  if (text.includes("短信")) {
    return "sms";
  }
  if (text.includes("广播")) {
    return "broadcast";
  }
  if (text.includes("海报")) {
    return "poster_copy";
  }
  if (text.includes("公告") || text.includes("通知")) {
    return "notice";
  }

  return "notice";
}

function inferTone(naturalRequest, operatorPreferences) {
  if (operatorPreferences?.tonePreference && operatorPreferences.tonePreference !== "unknown") {
    return operatorPreferences.tonePreference;
  }

  const text = normalizeText(naturalRequest);
  if (text.includes("温和")) {
    return "warm";
  }
  if (text.includes("紧一点") || text.includes("紧急") || text.includes("马上")) {
    return "urgent";
  }
  if (text.includes("正式")) {
    return "firm";
  }

  return "neutral";
}

function inferLengthBudget(naturalRequest, operatorPreferences) {
  if (operatorPreferences?.lengthPreference && operatorPreferences.lengthPreference !== "unknown") {
    return operatorPreferences.lengthPreference;
  }

  const text = normalizeText(naturalRequest);
  if (text.includes("1分钟") || text.includes("简短") || text.includes("短一点")) {
    return "short";
  }

  return "medium";
}

function hasExplicitRegionMarker(text) {
  return /[省市区县镇]/.test(normalizeText(text));
}

function hasExplicitGradeMarker(text) {
  const normalized = normalizeText(text);
  return GRADE_KEYWORDS.some(([keyword]) => normalized.includes(keyword));
}

function hasSchoolDayConvergenceAnchor(input, timeHints) {
  const text = normalizeText(input?.naturalRequest);
  return Boolean(
    (timeHints?.scene === "school_day" || input?.timeContext?.currentTimeTag === "school_day")
    && hasExplicitRegionMarker(text)
    && hasExplicitGradeMarker(text)
  );
}

function filterVerifiedDynamicFacts(input) {
  return (input?.verifiedDynamicFactDigest || []).filter((item) => item && item.freshnessStatus === "verified_current");
}

function extractWeatherCategories(text) {
  const normalized = normalizeText(text);
  const categories = [];

  if (includesAny(normalized, ["雷雨", "雷电", "强对流", "雷暴"])) {
    categories.push("thunderstorm");
  }
  if (includesAny(normalized, ["暴雨", "强降雨", "大到暴雨", "积水", "内涝"])) {
    categories.push("heavy_rain");
  }
  if (includesAny(normalized, ["高温", "炎热", "酷热", "暑热", "闷热"])) {
    categories.push("high_temperature");
  }
  if (includesAny(normalized, ["大风", "阵风", "强风", "风大"])) {
    categories.push("strong_wind");
  }

  return unique(categories);
}

function getWeatherThemeConfig(pdeProfile, category) {
  return pdeProfile?.routingConfig?.weatherThemeByCategory?.[category] || null;
}

function normalizeWeatherStrengthTier(value) {
  if (value === "strong" || value === "medium" || value === "weak") {
    return value;
  }
  return "weak";
}

function compareWeatherStrengthTier(left, right) {
  const rank = {
    weak: 1,
    medium: 2,
    strong: 3
  };

  return Number(rank[normalizeWeatherStrengthTier(left)] || 0) - Number(rank[normalizeWeatherStrengthTier(right)] || 0);
}

function resolveWeatherSignalTierPolicy(pdeProfile) {
  const legacyPolicy = asObject(pdeProfile?.routingConfig?.weatherSignalStrengthPolicy);
  const tierPolicy = asObject(pdeProfile?.routingConfig?.weatherSignalTierPolicy);

  return {
    minimumStrongEvidenceCount: Number.isFinite(Number(tierPolicy.minimumStrongEvidenceCount))
      ? Number(tierPolicy.minimumStrongEvidenceCount)
      : (
        Number.isFinite(Number(legacyPolicy.minimumStrongEvidenceCount))
          ? Number(legacyPolicy.minimumStrongEvidenceCount)
          : 1
      ),
    minimumMediumEvidenceCount: Number.isFinite(Number(tierPolicy.minimumMediumEvidenceCount))
      ? Number(tierPolicy.minimumMediumEvidenceCount)
      : 1,
    strongEvidenceTerms: unique(asArray(tierPolicy.strongEvidenceTerms).concat(asArray(legacyPolicy.strongEvidenceTerms))),
    mediumEvidenceTerms: unique(asArray(tierPolicy.mediumEvidenceTerms)),
    verifiedGenericTier: normalizeWeatherStrengthTier(tierPolicy.verifiedGenericTier || "weak"),
    verifiedCategorizedDefaultTier: normalizeWeatherStrengthTier(tierPolicy.verifiedCategorizedDefaultTier || "medium"),
    unverifiedTextHintTier: normalizeWeatherStrengthTier(tierPolicy.unverifiedTextHintTier || "weak"),
    categoryTierByCategory: Object.entries(asObject(tierPolicy.categoryTierByCategory)).reduce((acc, [category, tier]) => {
      acc[category] = normalizeWeatherStrengthTier(tier);
      return acc;
    }, {})
  };
}

function normalizeExplicitThemeIntentPolicy(policy) {
  return {
    policyId: policy?.policyId || `explicit_theme_intent_${policy?.theme || "unknown"}`,
    theme: policy?.theme || null,
    evidenceTerms: unique(asArray(policy?.evidenceTerms)),
    minEvidenceCount: Number.isFinite(Number(policy?.minEvidenceCount))
      ? Number(policy.minEvidenceCount)
      : 1,
    priorityScore: Number.isFinite(Number(policy?.priorityScore))
      ? Number(policy.priorityScore)
      : 0,
    protectFromLayers: unique(asArray(policy?.protectFromLayers)),
    p1Override: {
      requireVerifiedSource: policy?.p1Override?.requireVerifiedSource !== false,
      minimumSignalStrength: policy?.p1Override?.minimumSignalStrength || "strong"
    }
  };
}

function resolveExplicitThemeIntentPolicies(pdeProfile) {
  return asArray(pdeProfile?.routingConfig?.explicitThemeIntentPolicies).map((policy) => normalizeExplicitThemeIntentPolicy(policy));
}

function buildExplicitThemeIntent(input, pdeProfile) {
  const text = normalizeText(input?.naturalRequest);
  if (!text) {
    return null;
  }

  const candidates = resolveExplicitThemeIntentPolicies(pdeProfile)
    .map((policy) => {
      const evidenceTerms = policy.evidenceTerms.filter((term) => text.includes(term));
      if (!policy.theme || evidenceTerms.length < policy.minEvidenceCount) {
        return null;
      }

      return {
        policyId: policy.policyId,
        declaredThemeCandidate: policy.theme,
        confidence: Number(Math.min(0.98, 0.62 + evidenceTerms.length * 0.08 + policy.priorityScore * 0.001).toFixed(2)),
        priorityScore: policy.priorityScore,
        evidenceTerms,
        source: "natural_request",
        protectFromLayers: policy.protectFromLayers,
        p1Override: policy.p1Override
      };
    })
    .filter(Boolean)
    .sort((left, right) => {
      const priorityDiff = Number(right.priorityScore || 0) - Number(left.priorityScore || 0);
      if (priorityDiff !== 0) {
        return priorityDiff;
      }
      const confidenceDiff = Number(right.confidence || 0) - Number(left.confidence || 0);
      if (confidenceDiff !== 0) {
        return confidenceDiff;
      }
      return right.evidenceTerms.length - left.evidenceTerms.length;
    });

  return candidates[0] || null;
}

function buildFactThemeHints(fact, pdeProfile) {
  const text = normalizeText([
    fact?.summaryText,
    fact?.label,
    fact?.value?.label,
    fact?.value?.shortText,
    fact?.value?.campaignName,
    fact?.value?.holidayName,
    fact?.value?.noticeKind
  ].filter(Boolean).join(" "));

  return unique(
    (pdeProfile?.themes || [])
      .filter((theme) => includesAny(text, theme.keywords || []))
      .map((theme) => theme.theme)
  );
}

function buildTextThemeHints(text, pdeProfile) {
  const normalized = normalizeText(text);
  return unique(
    (pdeProfile?.themes || [])
      .filter((theme) => includesAny(normalized, theme.keywords || []))
      .map((theme) => theme.theme)
  );
}

function buildStrongSignals(input, verifiedDynamicFacts, pdeProfile, timeHints) {
  const strongFactTypes = ["temporary_notice", "warning_status", "holiday_window", "special_campaign_window"];

  return verifiedDynamicFacts
    .filter((fact) => strongFactTypes.includes(fact.factType))
    .map((fact) => ({
      factId: fact.factId || fact.timeFactId || null,
      factType: fact.factType,
      summaryText: fact.summaryText || fact?.value?.shortText || "",
      allowedExpressionScope: fact.allowedExpressionScope || null,
      themeHints: buildFactThemeHints(fact, pdeProfile),
      packKindHints: fact.factType === "holiday_window"
        ? ["holiday_30m"]
        : (timeHints?.timeSlot === "holiday_anchor_window" ? ["holiday_30m"] : []),
      regionScope: fact.regionScope || null
    }));
}

function buildWeatherSignals(input, verifiedDynamicFacts, pdeProfile) {
  const text = normalizeText(input?.naturalRequest);
  const weatherSignalTierPolicy = resolveWeatherSignalTierPolicy(pdeProfile);
  const strongEvidenceTerms = weatherSignalTierPolicy.strongEvidenceTerms;
  const mediumEvidenceTerms = weatherSignalTierPolicy.mediumEvidenceTerms;
  const minimumStrongEvidenceCount = weatherSignalTierPolicy.minimumStrongEvidenceCount;
  const minimumMediumEvidenceCount = weatherSignalTierPolicy.minimumMediumEvidenceCount;
  const signals = verifiedDynamicFacts
    .filter((fact) => fact.factType === "weather_now")
    .map((fact) => {
      const summaryText = normalizeText([
        fact.summaryText,
        fact?.value?.shortText,
        fact?.value?.condition
      ].filter(Boolean).join(" "));
      const matchedStrengthTerms = strongEvidenceTerms.filter((term) => `${text} ${summaryText}`.includes(term));
      const matchedMediumTerms = mediumEvidenceTerms.filter((term) => `${text} ${summaryText}`.includes(term));
      const categories = extractWeatherCategories(`${text} ${summaryText}`);
      const categoryTier = categories.reduce((currentTier, category) => {
        const nextTier = weatherSignalTierPolicy.categoryTierByCategory[category] || weatherSignalTierPolicy.verifiedCategorizedDefaultTier;
        return compareWeatherStrengthTier(nextTier, currentTier) > 0 ? nextTier : currentTier;
      }, categories.length > 0 ? weatherSignalTierPolicy.verifiedCategorizedDefaultTier : weatherSignalTierPolicy.verifiedGenericTier);
      let weatherStrengthTier = categoryTier;

      if (matchedMediumTerms.length >= minimumMediumEvidenceCount && compareWeatherStrengthTier("medium", weatherStrengthTier) > 0) {
        weatherStrengthTier = "medium";
      }
      if (matchedStrengthTerms.length >= minimumStrongEvidenceCount && compareWeatherStrengthTier("strong", weatherStrengthTier) > 0) {
        weatherStrengthTier = "strong";
      }

      return {
        factId: fact.factId || fact.timeFactId || null,
        factType: fact.factType,
        summaryText,
        categories,
        isVerifiedSource: true,
        matchedStrengthTerms: unique(matchedStrengthTerms),
        matchedMediumTerms: unique(matchedMediumTerms),
        weatherStrengthTier,
        signalStrength: weatherStrengthTier === "strong" ? "strong" : "background",
        themeHints: unique([
          ...buildTextThemeHints(text, pdeProfile),
          ...buildFactThemeHints(fact, pdeProfile),
          ...categories
            .map((category) => getWeatherThemeConfig(pdeProfile, category)?.theme || null)
            .filter(Boolean)
        ]),
        genericOnly: categories.length === 0
      };
    });

  if (signals.length > 0) {
    return signals;
  }

  const fallbackCategories = extractWeatherCategories(text);
  if (fallbackCategories.length === 0) {
    return [];
  }

  return [
    {
      factId: null,
      factType: "weather_now_text_hint",
      summaryText: text,
      categories: fallbackCategories,
      isVerifiedSource: false,
      matchedStrengthTerms: [],
      matchedMediumTerms: [],
      weatherStrengthTier: weatherSignalTierPolicy.unverifiedTextHintTier,
      signalStrength: "background",
      themeHints: unique(
        [
          ...buildTextThemeHints(text, pdeProfile),
          ...fallbackCategories
            .map((category) => getWeatherThemeConfig(pdeProfile, category)?.theme || null)
            .filter(Boolean)
        ]
      ),
      genericOnly: false
    }
  ];
}

function buildLocalityRiskBaseline(input, pdeProfile, timeHints) {
  const localityContext = buildLocalityContext(input, timeHints);
  const localityPortraits = Array.isArray(pdeProfile?.routingConfig?.localityPortraits)
    ? pdeProfile.routingConfig.localityPortraits
    : [];
  const matchedPortraits = localityPortraits
    .filter((portrait) => matchesSelector(portrait.match, localityContext))
    .map((portrait) => ({
      portraitId: portrait.portraitId,
      label: portrait.label || portrait.portraitId,
      factorTags: unique([
        ...asArray(portrait.factorTags),
        ...buildFactorTags(portrait.match)
      ]),
      watchlist: Array.isArray(portrait.watchlist) ? portrait.watchlist : []
    }));
  const matchedPortraitIds = matchedPortraits.map((portrait) => portrait.portraitId);
  const localityBaselines = Array.isArray(pdeProfile?.routingConfig?.localityBaselines)
    ? pdeProfile.routingConfig.localityBaselines.map((baseline) => normalizeBaselineConfig(baseline))
    : [];
  const matchedBaselines = localityBaselines
    .filter((baseline) => matchesBaseline(baseline, localityContext, matchedPortraitIds))
    .map((baseline) => ({
      ...baseline,
      packKindHint: resolvePackKindHint(baseline, timeHints),
      appliedFactors: unique([
        ...baseline.factorTags,
        ...buildFactorTags(baseline.regionSelector),
        ...buildFactorTags(baseline.localityProfileOverlay),
        ...baseline.portraitRefs.flatMap((portraitId) => {
          const portrait = matchedPortraits.find((item) => item.portraitId === portraitId);
          return portrait ? portrait.factorTags : [];
        })
      ])
    }))
    .sort((left, right) => {
      const priorityDiff = Number(right.priorityScore || 0) - Number(left.priorityScore || 0);
      if (priorityDiff !== 0) {
        return priorityDiff;
      }
      return baselineSpecificityScore(right) - baselineSpecificityScore(left);
    });

  if (matchedBaselines.length === 0 && matchedPortraits.length === 0) {
    return null;
  }

  const primaryBaseline = choosePrimaryBaseline(matchedBaselines);
  const aggregatedWatchlist = unique([
    ...matchedPortraits.flatMap((portrait) => portrait.watchlist || []),
    ...matchedBaselines.flatMap((baseline) => baseline.watchlist || [])
  ]);
  const appliedFactors = unique([
    ...buildFactorTags({
      campusLocale: localityContext.campusLocale,
      urbanicity: localityContext.urbanicity,
      waterExposure: localityContext.waterExposure,
      trafficExposure: localityContext.trafficExposure,
      tourismOrCrowdExposure: localityContext.tourismOrCrowdExposure,
      seasonalRiskBias: localityContext.seasonalRiskBias
    }),
    ...matchedPortraits.flatMap((portrait) => portrait.factorTags || []),
    ...matchedBaselines.flatMap((baseline) => baseline.appliedFactors || [])
  ]);
  const themeCandidates = unique(matchedBaselines.flatMap((baseline) => baseline.themeCandidates || []));
  const regionalExpression = unique(
    matchedBaselines.flatMap((baseline) => asArray(baseline.regionalExpression?.guidanceTags))
  );
  const policyFocus = unique(matchedBaselines.flatMap((baseline) => baseline.policyFocus || []));
  const timeWindowBias = unique(
    matchedBaselines.flatMap((baseline) => asArray(baseline.timeWindowBias?.[timeHints?.timeSlot] || baseline.timeWindowBias?.default))
  );

  return {
    context: localityContext,
    matchedPortraits,
    matchedBaselines,
    matchedPortraitIds,
    matchedBaselineIds: matchedBaselines.map((baseline) => baseline.baselineId),
    primaryBaseline,
    priorityTheme: primaryBaseline?.priorityTheme || null,
    reasonCode: primaryBaseline?.reasonCode || matchedBaselines[0]?.reasonCode || "locality_risk_baseline_matched",
    watchlist: aggregatedWatchlist,
    themeCandidates,
    regionalExpression,
    policyFocus,
    timeWindowBias,
    urgencyFloor: primaryBaseline?.urgencyFloor || matchedBaselines[0]?.urgencyFloor || "medium",
    packKindHint: primaryBaseline?.packKindHint || null,
    appliedFactors,
    secondaryEntries: matchedBaselines.flatMap((baseline) => {
      const portraitIds = baseline.portraitRefs.length > 0
        ? baseline.portraitRefs
        : matchedPortraitIds;
      return (baseline.watchlist || []).map((item) => ({
        signalType: item,
        reasonCode: baseline.reasonCode || "locality_watch",
        summary: item,
        decisionLayer: "P2",
            urgency: baseline.urgencyFloor || null,
            baselineId: baseline.baselineId,
            portraitIds,
            factors: baseline.appliedFactors || [],
            themeCandidates: baseline.themeCandidates || [],
            regionalExpression: asArray(baseline.regionalExpression?.guidanceTags),
            policyFocus: baseline.policyFocus || [],
            timeWindowBias: asArray(baseline.timeWindowBias?.[timeHints?.timeSlot] || baseline.timeWindowBias?.default),
            effectMode: baseline === primaryBaseline
              ? "primary_candidate"
              : ((baseline.themeCandidates || []).length > 0 ? "candidate_bias" : "watchlist_only")
          }));
    })
  };
}

function buildGeneralSceneSignals(input, timeHints) {
  const text = normalizeText(input?.naturalRequest);
  const signals = [];

  if (timeHints?.timeSlot === "dismissal_window" || includesAny(text, ["放学", "离校", "接送"])) {
    signals.push({
      signalType: "dismissal_window",
      packKindHint: "dismissal_1m",
      reasonCode: "scene_dismissal_window"
    });
  }

  if (timeHints?.timeSlot === "weekly_window" || includesAny(text, ["每周", "周末", "复盘", "前瞻"])) {
    signals.push({
      signalType: "weekly_window",
      packKindHint: "weekly_5m",
      reasonCode: "scene_weekly_window"
    });
  }

  if (timeHints?.timeSlot === "holiday_anchor_window" || includesAny(text, ["假前", "假期", "专题课", "课堂"])) {
    signals.push({
      signalType: "holiday_anchor_window",
      packKindHint: "holiday_30m",
      reasonCode: "scene_holiday_window"
    });
  }

  if (includesAny(text, ["排挤", "起哄", "欺凌", "霸凌", "辱骂", "孤立"])) {
    signals.push({
      signalType: "bullying_keywords",
      themeHint: "anti_bullying",
      reasonCode: "scene_bullying_keywords"
    });
  }

  if (includesAny(text, ["防溺水", "溺水", "涉水", "河道", "池塘", "积水", "玩水", "落水"])) {
    signals.push({
      signalType: "drowning_keywords",
      themeHint: "anti_drowning",
      reasonCode: "scene_drowning_keywords"
    });
  }

  if (includesAny(text, ["交通", "路口", "过马路", "斑马线", "接送", "电动车", "机动车", "盲区", "校门口", "骑行", "乘车"])) {
    signals.push({
      signalType: "traffic_keywords",
      themeHint: "traffic_safety",
      reasonCode: "scene_traffic_keywords"
    });
  }

  if (includesAny(text, ["高温", "雷雨", "雷电", "暴雨", "大风", "强对流", "预警", "天气提醒", "天气安全"])) {
    signals.push({
      signalType: "weather_general_keywords",
      themeHint: "extreme_weather_general_safety",
      reasonCode: "scene_weather_general_keywords"
    });
  }

  if (includesAny(text, ["消防", "火灾", "火源", "烟味", "火情", "灭火器", "起火", "燃气", "逃生", "演练", "用火"])) {
    signals.push({
      signalType: "fire_keywords",
      themeHint: "fire_emergency_safety",
      reasonCode: "scene_fire_keywords"
    });
  }

  if (includesAny(text, ["食品", "饮食", "三无", "零食", "来源不明", "变质", "饭前洗手", "生冷", "饮食卫生"])) {
    signals.push({
      signalType: "food_keywords",
      themeHint: "food_safety",
      reasonCode: "scene_food_keywords"
    });
  }

  if (includesAny(text, ["假期出行", "假期安全", "假前出行", "出游", "返程", "景区", "旅途", "集合点", "看护"])) {
    signals.push({
      signalType: "holiday_travel_keywords",
      themeHint: "holiday_travel_safety",
      reasonCode: "scene_holiday_travel_keywords"
    });
  }

  if (includesAny(text, ["课间", "体育课", "体育活动", "集体活动", "操场", "器材", "推挤", "打闹", "追逐", "活动秩序"])) {
    signals.push({
      signalType: "activity_sports_keywords",
      themeHint: "activity_sports_safety",
      reasonCode: "scene_activity_sports_keywords"
    });
  }

  if (hasSchoolDayConvergenceAnchor(input, timeHints)) {
    signals.push({
      signalType: "school_day_generic_parent_group",
      themeHints: [
        "traffic_safety",
        "home_safety",
        "anti_bullying"
      ],
      packKindHint: "weekly_5m",
      conservativeFallbackEligible: hasExplicitRegionMarker(text) || hasExplicitGradeMarker(text),
      reasonCode: "scene_school_day_generic_parent_group"
    });
  }

  return signals;
}

function buildRecommendationSignals(input, pdeProfile, timeHints) {
  const verifiedDynamicFacts = filterVerifiedDynamicFacts(input);

  return {
    strongSignals: buildStrongSignals(input, verifiedDynamicFacts, pdeProfile, timeHints),
    weatherSignals: buildWeatherSignals(input, verifiedDynamicFacts, pdeProfile),
    localityRiskBaseline: buildLocalityRiskBaseline(input, pdeProfile, timeHints),
    generalSceneSignals: buildGeneralSceneSignals(input, timeHints),
    explicitThemeIntent: buildExplicitThemeIntent(input, pdeProfile)
  };
}

function adaptRecommendationInput(input, options = {}) {
  const pdeProfile = resolvePackPolicyProfile(
    options.pdeProfile
    || options.packBundle?.pdeProfile
    || getActivePackPolicyProfile()
  );
  const normalizedInputBase = canAdaptFrontendPromptInput(input)
    ? normalizeStructuredFrontendInput(input)
    : input;
  const compiledRequestContext = compileSchoolRequestContext(input, {
    ...options,
    adaptedInput: normalizedInputBase
  });
  const normalizedInput = compiledRequestContext
    ? attachCompiledSchoolRequestContext(normalizedInputBase, compiledRequestContext)
    : normalizedInputBase;
  const requestText = normalizeText(
    normalizedInput.naturalRequest
      || normalizedInput.rawRequest
      || input.naturalRequest
      || input.rawRequest
  );
  const schoolStage = compiledRequestContext?.audience?.schoolStage
    || normalizedInput?.schoolContext?.schoolStage
    || input?.schoolContext?.schoolStage
    || "unknown";
  const gradeDetail = compiledRequestContext?.audience?.gradeDetail
    || normalizedInput?.schoolContext?.gradeDetail
    || input?.schoolContext?.gradeDetail
    || "unknown";
  const targetAudience = compiledRequestContext?.audience?.targetAudience
    || normalizedInput?.schoolContext?.targetAudience
    || input?.schoolContext?.targetAudience
    || "unknown";
  const channelType = inferChannelType(requestText, normalizedInput.operatorPreferences || input.operatorPreferences);
  const tone = inferTone(requestText, normalizedInput.operatorPreferences || input.operatorPreferences);
  const lengthBudget = inferLengthBudget(requestText, normalizedInput.operatorPreferences || input.operatorPreferences);
  const durationMinutes = Number.isFinite(compiledRequestContext?.time?.durationMinutes)
    ? compiledRequestContext.time.durationMinutes
    : (
      normalizedInput?.timeContext?.durationMinutes
      ?? input?.timeContext?.durationMinutes
      ?? null
    );
  const preservedScene = compiledRequestContext?.time?.scene
    || normalizedInput?.timeContext?.scene
    || input?.timeContext?.scene
    || input?.scene
    || null;
  const currentTimeTag = compiledRequestContext?.time?.currentTimeTag
    || normalizedInput?.timeContext?.currentTimeTag
    || input?.timeContext?.currentTimeTag
    || null;
  const timeHints = inferTimeAwareness({
    text: requestText,
    datetime: compiledRequestContext?.time?.datetime
      || normalizedInput?.timeContext?.datetime
      || input?.timeContext?.requestTime
      || input?.datetime
      || null,
    durationMinutes,
    scene: preservedScene || currentTimeTag || null
  });

  return {
    schemaVersion: PDE_RECOMMENDATION_KERNEL_INPUT_SCHEMA_VERSION,
    requestId: input.requestId,
    rawRequest: requestText,
    regionContext: {
      countryCode: normalizedInput?.regionContext?.countryCode || input?.regionContext?.countryCode || "CN",
      provinceCode: normalizedInput?.regionContext?.provinceCode || input?.regionContext?.provinceCode || null,
      cityCode: normalizedInput?.regionContext?.cityCode || input?.regionContext?.cityCode || null,
      districtCode: normalizedInput?.regionContext?.districtCode || input?.regionContext?.districtCode || null,
      streetCode: normalizedInput?.regionContext?.streetCode || input?.regionContext?.streetCode || null,
      campusCode: normalizedInput?.regionContext?.campusCode || input?.regionContext?.campusCode || null,
      regionPrecision: normalizedInput?.regionContext?.regionPrecision || input?.regionContext?.regionPrecision || "unknown"
    },
    audienceContext: {
      schoolStage,
      gradeDetail,
      targetAudience,
      campusLocale: normalizedInput?.schoolContext?.campusLocale || input?.schoolContext?.campusLocale || "unknown"
    },
    timeContext: {
      datetime: normalizedInput?.timeContext?.datetime || input?.timeContext?.requestTime || input?.datetime || null,
      scene: preservedScene,
      currentTimeTag,
      durationMinutes,
      termWeek: timeHints.termWeek,
      season: timeHints.season,
      memorialDay: timeHints.memorialDay,
      timeSlot: normalizedInput?.timeContext?.timeSlot || timeHints.timeSlot
    },
    recommendationSignals: buildRecommendationSignals({
      ...normalizedInput,
      naturalRequest: requestText,
      schoolContext: normalizedInput?.schoolContext || input?.schoolContext,
      regionContext: normalizedInput?.regionContext || input?.regionContext,
      timeContext: {
        ...(normalizedInput?.timeContext || input?.timeContext || {}),
        currentTimeTag: normalizedInput?.timeContext?.currentTimeTag || input?.timeContext?.currentTimeTag || input?.timeContext?.scene || null
      },
      verifiedDynamicFactDigest: normalizedInput?.verifiedDynamicFactDigest || input?.verifiedDynamicFactDigest || []
    }, pdeProfile, timeHints),
    frontendPromptFields: {
      datetime: normalizedInput?.frontendPromptFields?.datetime || input?.datetime || null,
      prv: normalizedInput?.frontendPromptFields?.prv || input?.prv || null,
      city: normalizedInput?.frontendPromptFields?.city || input?.city || null,
      grade: normalizedInput?.frontendPromptFields?.grade || input?.grade || null,
      scene: normalizedInput?.frontendPromptFields?.scene || preservedScene,
      appellation: normalizedInput?.frontendPromptFields?.appellation || input?.appellation || null,
      tagCount: normalizedInput?.frontendPromptFields?.tagCount ?? input?.tagCount ?? null,
      contentLenth: normalizedInput?.frontendPromptFields?.contentLenth ?? input?.contentLenth ?? null,
      contentLength: normalizedInput?.frontendPromptFields?.contentLength ?? input?.contentLength ?? null,
      historyContext: normalizedInput?.frontendPromptFields?.historyContext || input?.historyContext || null,
      durationMinutes,
      mode: normalizedInput?.frontendPromptFields?.mode || input?.mode || null,
      intent: normalizedInput?.frontendPromptFields?.intent || input?.intent || null,
      packKindHint: compiledRequestContext?.time?.packKindHint
        || normalizedInput?.frontendPromptFields?.packKindHint
        || inferStructuredPackKind(input)
        || null,
      currentTimeTag,
      timeSlot: normalizedInput?.timeContext?.timeSlot || timeHints.timeSlot || null,
      channelPreference: channelType,
      tonePreference: tone,
      lengthPreference: compiledRequestContext?.time?.lengthPreference || lengthBudget
    },
    packInput: normalizedInput?.packInput || input?.packInput || null,
    operatorPreferences: {
      channelPreference: channelType,
      tonePreference: tone,
      lengthPreference: lengthBudget
    }
  };
}

function buildAlternativeThemes(kernelResult) {
  return Object.entries(kernelResult?.debug?.themeScoreMap || {})
    .filter(([theme, score]) => score > 0 && theme !== kernelResult?.recommendedTheme)
    .sort((left, right) => right[1] - left[1])
    .map(([scenario, score]) => ({
      scenario,
      confidence: Number(Math.min(0.95, 0.5 + Number(score) * 0.08).toFixed(2)),
      reasonCodes: [`${scenario}_candidate_signal`]
    }));
}

function buildThemeCandidateLookup(items = []) {
  return items.reduce((result, item) => {
    if (!item?.scenario) {
      return result;
    }
    result[item.scenario] = item;
    return result;
  }, {});
}

function buildMultiThemeRecommendationPlan(kernelResult, compiledThemePlan) {
  if (!compiledThemePlan || !Array.isArray(compiledThemePlan.candidateThemePool) || compiledThemePlan.candidateThemePool.length === 0) {
    return null;
  }

  const primaryTheme = kernelResult?.recommendedTheme || null;
  const desiredThemeCount = Number(compiledThemePlan?.desiredThemeCount || 0);
  if (!primaryTheme || !Number.isFinite(desiredThemeCount) || desiredThemeCount <= 0) {
    return null;
  }

  const existingSecondary = Array.isArray(kernelResult?.secondaryWatchlist)
    ? kernelResult.secondaryWatchlist
    : [];
  const alternativeThemes = buildAlternativeThemes(kernelResult);
  const themeLookup = {
    ...buildThemeCandidateLookup(alternativeThemes),
    ...buildThemeCandidateLookup(existingSecondary)
  };
  const rankedThemes = unique([
    primaryTheme,
    ...existingSecondary.map((item) => item?.scenario),
    ...alternativeThemes.map((item) => item?.scenario),
    ...compiledThemePlan.candidateThemePool
  ]).filter(Boolean).slice(0, desiredThemeCount);

  const secondaryWatchlist = rankedThemes.slice(1).map((scenario) => {
    const existingItem = themeLookup[scenario];
    return {
      scenario,
      confidence: Number.isFinite(Number(existingItem?.confidence))
        ? Number(existingItem.confidence)
        : 0.58,
      urgency: existingItem?.urgency || kernelResult?.primaryRecommendation?.urgency || "medium",
      reasonCodes: unique([
        ...(Array.isArray(existingItem?.reasonCodes) ? existingItem.reasonCodes : []),
        "school_pack_multi_theme_plan"
      ]),
      sourceMeta: {
        ...(existingItem?.sourceMeta || {}),
        effectMode: "theme_plan"
      }
    };
  });

  return {
    schemaVersion: compiledThemePlan.schemaVersion || "school_safety_theme_recommendation_plan_v1",
    desiredThemeCount,
    resolvedPackKind: compiledThemePlan.resolvedPackKind || null,
    primaryTheme,
    themes: rankedThemes,
    candidateThemePool: compiledThemePlan.candidateThemePool.slice(),
    evidenceTerms: Array.isArray(compiledThemePlan.evidenceTerms)
      ? compiledThemePlan.evidenceTerms.slice()
      : [],
    secondaryWatchlist
  };
}

function buildClarificationNeeds(kernelResult) {
  if (!kernelResult?.clarification) {
    return [];
  }

  return [
    {
      fieldKey: "intent.scenario",
      reasonCode: kernelResult.clarification.reasonCode || "unclear_theme_signal",
      question: kernelResult.clarification.question || "当前更希望发哪类安全提醒？",
      blocking: true
    }
  ];
}

function buildPackRecommendation(kernelResult, pdeProfile, packKindOverride = null) {
  const effectivePackKind = packKindOverride || kernelResult?.recommendedPackKind || null;
  if (kernelResult?.decisionStatus !== "recommended" || !effectivePackKind) {
    return null;
  }

  const packConfig = getPackKindConfig(pdeProfile, effectivePackKind);
  const specialConsiderations = unique([
    ...(packConfig?.managedRequestHints?.specialConsiderations || []),
    `pack_kind:${effectivePackKind}`
  ]);

  return {
    packFamily: packConfig?.packFamily || kernelResult?.route?.packFamily || "default",
    packKind: effectivePackKind,
    specialConsiderations
  };
}

function buildReasonSummary(decisionStatus, kernelResult) {
  if (decisionStatus === "manual_review") {
    return "当前命中了需要人工确认的动态风险线索，不能直接自动下发具体主题。";
  }

  if (
    decisionStatus === "needs_clarification"
    && kernelResult?.recommendedTheme
    && !kernelResult?.recommendedPackKind
  ) {
    return "当前主题候选已出现，但默认位形未能保守闭合，需要补充 packKind 或更明确场景。";
  }

  if (decisionStatus !== "recommended") {
    return "当前自然需求还不足以由当前激活 Pack 保守自动确定主题。";
  }

  return `当前更适合先按当前激活 Pack 提供的 ${kernelResult.recommendedTheme} 主题执行，后续仍需由 TR 继续做规则与事实裁决。`;
}

async function buildRecommendationResult(input, options = {}) {
  const pdeProfile = resolvePackPolicyProfile(
    options.pdeProfile
    || options.packBundle?.pdeProfile
    || getActivePackPolicyProfile()
  );
  const adaptedInput = adaptRecommendationInput(input, {
    ...options,
    pdeProfile
  });
  const kernelResult = await runRecommendationKernel(adaptedInput, {
    ...options,
    profile: pdeProfile
  });
  const verifiedDynamicFacts = filterVerifiedDynamicFacts(input);
  const manualReviewByIncident =
    verifiedDynamicFacts.some((item) => item.factType === "ad_hoc_incident")
    && kernelResult.decisionStatus !== "recommended";
  const decisionStatus = manualReviewByIncident ? "manual_review" : kernelResult.decisionStatus;
  const businessPromptPackKind = adaptedInput?.frontendPromptFields?.packKindHint || null;
  const effectivePackKind = businessPromptPackKind || kernelResult.recommendedPackKind || null;
  const packKindMissing = decisionStatus === "recommended" && !effectivePackKind;
  const effectiveDecisionStatus = packKindMissing ? "needs_clarification" : decisionStatus;
  const clarificationNeeds = buildClarificationNeeds(kernelResult);
  const packRecommendation = effectiveDecisionStatus === "recommended"
    ? buildPackRecommendation(kernelResult, pdeProfile, effectivePackKind)
    : null;
  const routePackConfig = effectivePackKind
    ? getPackKindConfig(pdeProfile, effectivePackKind)
    : null;
  const compiledThemePlan = adaptedInput?.packInput?.school?.compiledRequestContext?.themeRecommendationPlan || null;
  const multiThemePlan = effectiveDecisionStatus === "recommended"
    ? buildMultiThemeRecommendationPlan(kernelResult, compiledThemePlan)
    : null;
  const effectiveSecondaryWatchlist = multiThemePlan?.secondaryWatchlist || kernelResult.secondaryWatchlist || [];
  const effectiveAlternativeThemes = effectiveDecisionStatus === "recommended"
    ? (
        multiThemePlan
          ? effectiveSecondaryWatchlist.map((item) => ({
              scenario: item.scenario,
              confidence: item.confidence,
              reasonCodes: item.reasonCodes
            }))
          : buildAlternativeThemes(kernelResult)
      )
    : [];

  return {
    adaptedInput,
    kernelResult,
    inferred: {
      schoolStage: adaptedInput.audienceContext.schoolStage,
      gradeDetail: adaptedInput.audienceContext.gradeDetail,
      targetAudience: adaptedInput.audienceContext.targetAudience,
      channelType: adaptedInput.operatorPreferences.channelPreference,
      tone: adaptedInput.operatorPreferences.tonePreference,
      lengthBudget: adaptedInput.operatorPreferences.lengthPreference,
      verifiedDynamicFacts,
      historyContext: input?.historyContext || null,
      routingSignalTags: kernelResult.routingSignalTags || [],
      recommendedPackKind: effectivePackKind,
      recommendedChannelType: kernelResult.recommendedChannelType || adaptedInput.operatorPreferences.channelPreference,
      audienceDepth: kernelResult.expressionPlan?.audienceDepth || null,
      packConfig: routePackConfig,
      route: kernelResult.route || null,
      pdeProfile,
      timeHints: adaptedInput.timeContext,
      recommendationSignals: adaptedInput.recommendationSignals,
      recommendationBoundaryAudit: kernelResult.recommendationBoundaryAudit || null,
      primaryRecommendation: kernelResult.primaryRecommendation || null,
      secondaryWatchlist: effectiveSecondaryWatchlist,
      themeRecommendationPlan: multiThemePlan
    },
    recommendation_result: {
      schemaVersion: RECOMMENDATION_RESULT_SCHEMA_VERSION,
      requestId: input.requestId,
      decisionStatus: effectiveDecisionStatus,
      recommendedTheme: {
        scenario: effectiveDecisionStatus === "recommended" ? kernelResult.recommendedTheme : null,
        confidence: effectiveDecisionStatus === "recommended" ? kernelResult.confidence : 0,
        reasonCodes: effectiveDecisionStatus === "recommended" ? (kernelResult.reasonCodes || []) : [],
        reasonSummary: buildReasonSummary(effectiveDecisionStatus, kernelResult)
      },
      packRecommendation: effectiveDecisionStatus === "recommended" ? packRecommendation : null,
      alternativeThemes: effectiveAlternativeThemes,
      primaryRecommendation: kernelResult.primaryRecommendation || null,
      secondaryWatchlist: effectiveSecondaryWatchlist,
      themeRecommendationPlan: multiThemePlan,
      recommendationBoundaryAudit: kernelResult.recommendationBoundaryAudit || null,
      needClarification: Boolean(kernelResult.needClarification),
      clarificationQuestion: kernelResult?.clarification?.question || null,
      clarificationNeeds: effectiveDecisionStatus === "manual_review" ? [] : clarificationNeeds,
      manualReviewHints: manualReviewByIncident
        ? [
            {
              reasonCode: "verified_ad_hoc_incident_out_of_scope",
              summary: "存在已核验突发事件线索，需人工确认当前激活 Pack 是否仍适合自动承接。"
            }
          ]
        : []
    }
  };
}

module.exports = {
  adaptRecommendationInput,
  buildRecommendationResult,
  filterVerifiedDynamicFacts
};
