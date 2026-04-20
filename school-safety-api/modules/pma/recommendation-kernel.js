"use strict";

const {
  PDE_RECOMMENDATION_KERNEL_OUTPUT_SCHEMA_VERSION,
  validateKernelInput
} = require("./kernel-contracts");
const { normalizeIntent } = require("./llm-intent-normalizer");
const { buildThemeScoreMap, buildPackScoreMap } = require("./signal-scoring");
const { arbitrateTheme } = require("./llm-theme-arbiter");
const { planExpression } = require("./llm-expression-planner");
const { routePack } = require("./pack-router");
const { resolvePackPolicyProfile, getThemeConfig } = require("./pack-policy-resolver");
const {
  buildHistoryDigest,
  buildRoutingSignalTags
} = require("../../shared/recommendation-signal-utils");

const STRONG_SIGNAL_ORDER = [
  "temporary_notice",
  "warning_status",
  "holiday_window",
  "special_campaign_window"
];

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeExplicitThemeIntent(explicitThemeIntent) {
  if (!explicitThemeIntent || typeof explicitThemeIntent !== "object" || Array.isArray(explicitThemeIntent)) {
    return null;
  }

  return {
    policyId: explicitThemeIntent.policyId || null,
    declaredThemeCandidate: explicitThemeIntent.declaredThemeCandidate || null,
    confidence: Number.isFinite(Number(explicitThemeIntent.confidence))
      ? Number(explicitThemeIntent.confidence)
      : 0,
    evidenceTerms: unique(explicitThemeIntent.evidenceTerms || []),
    source: explicitThemeIntent.source || "natural_request",
    protectFromLayers: unique(explicitThemeIntent.protectFromLayers || []),
    p1Override: {
      requireVerifiedSource: explicitThemeIntent?.p1Override?.requireVerifiedSource !== false,
      minimumSignalStrength: explicitThemeIntent?.p1Override?.minimumSignalStrength || "strong"
    }
  };
}

function hasAnchoredTimeSlot(normalizedIntent) {
  const timeSlot = normalizedIntent?.timeHints?.timeSlot || null;
  return Boolean(timeSlot && timeSlot !== "default");
}

function hasThemeOrPackSceneSignal(signals) {
  return (signals?.generalSceneSignals || []).some((signal) => Boolean(
    signal?.themeHint
    || (Array.isArray(signal?.themeHints) && signal.themeHints.length > 0)
    || signal?.packKindHint
  ));
}

function hasSpecificThemeSignal(signals, normalizedIntent) {
  if ((signals?.generalSceneSignals || []).some((signal) => Boolean(
    signal?.themeHint
    || (Array.isArray(signal?.themeHints) && signal.themeHints.length > 0)
  ))) {
    return true;
  }

  return Array.isArray(normalizedIntent?.themeCandidates) && normalizedIntent.themeCandidates.length > 0;
}

function hasVerifiedWeatherSignal(signals) {
  return (signals?.weatherSignals || []).some((signal) => Boolean(signal?.isVerifiedSource));
}

function shouldClarifyUnverifiedWeatherRequest({ normalizedIntent, signals, explicitThemeIntent }) {
  const weatherSignals = signals?.weatherSignals || [];
  if (weatherSignals.length === 0) {
    return false;
  }
  if (explicitThemeIntent?.declaredThemeCandidate) {
    return false;
  }
  if (hasAnchoredTimeSlot(normalizedIntent) || (signals?.strongSignals || []).length > 0) {
    return false;
  }

  const hasOtherSceneSignal = (signals?.generalSceneSignals || []).some((signal) => signal?.signalType && signal.signalType !== "weather_general_keywords");
  if (hasOtherSceneSignal) {
    return false;
  }

  return weatherSignals.every((signal) => !signal.isVerifiedSource);
}

function shouldClarifyWeakGenericRequest({ normalizedIntent, signals, explicitThemeIntent }) {
  if (explicitThemeIntent?.declaredThemeCandidate) {
    return false;
  }

  if (hasAnchoredTimeSlot(normalizedIntent)) {
    return false;
  }

  if ((signals?.strongSignals || []).length > 0) {
    return false;
  }

  if (hasVerifiedWeatherSignal(signals)) {
    return false;
  }

  if (hasThemeOrPackSceneSignal(signals)) {
    return false;
  }

  return true;
}

function shouldProtectExplicitIntent(explicitThemeIntent, layer) {
  return Boolean(explicitThemeIntent?.declaredThemeCandidate)
    && (explicitThemeIntent.protectFromLayers || []).includes(layer);
}

function isSignalStrengthAtLeast(actual, minimum) {
  const weight = {
    none: 0,
    background: 1,
    strong: 2
  };

  return Number(weight[actual] || 0) >= Number(weight[minimum] || 0);
}

function normalizeWeatherStrengthTier(value) {
  if (value === "strong" || value === "medium" || value === "weak") {
    return value;
  }
  return "weak";
}

function isWeatherStrengthTierAtLeast(actual, minimum) {
  const rank = {
    weak: 1,
    medium: 2,
    strong: 3
  };

  return Number(rank[normalizeWeatherStrengthTier(actual)] || 0) >= Number(rank[normalizeWeatherStrengthTier(minimum)] || 0);
}

function canP1OverrideExplicitIntent(signal, explicitThemeIntent) {
  if (!explicitThemeIntent?.declaredThemeCandidate) {
    return true;
  }

  const overridePolicy = explicitThemeIntent.p1Override || {};
  if (overridePolicy.requireVerifiedSource && !signal?.isVerifiedSource) {
    return false;
  }

  return isSignalStrengthAtLeast(signal?.signalStrength || "none", overridePolicy.minimumSignalStrength || "strong");
}

function scoreEntries(scoreMap) {
  return Object.entries(scoreMap || {})
    .sort((left, right) => right[1] - left[1])
    .map(([key, score]) => ({ key, score }));
}

function hasTheme(profile, themeKey) {
  return (profile.themes || []).some((item) => item.theme === themeKey);
}

function hasPack(profile, packKind) {
  return (profile.packKinds || []).some((item) => item.packKind === packKind);
}

function chooseTopScored(scoreMap, allowZero = false) {
  const top = scoreEntries(scoreMap)[0] || null;
  if (!top) {
    return null;
  }
  if (!allowZero && Number(top.score) <= 0) {
    return null;
  }
  return top.key;
}

function selectTheme({
  profile,
  themeHints = [],
  themeScoreMap,
  normalizedIntent,
  fallbackTheme = null
}) {
  const allowedThemeHints = unique(themeHints).filter((theme) => hasTheme(profile, theme));
  if (allowedThemeHints.length > 0) {
    return allowedThemeHints.sort((left, right) => (themeScoreMap[right] || 0) - (themeScoreMap[left] || 0))[0];
  }

  const heuristicCandidates = unique(normalizedIntent?.themeCandidates || []).filter((theme) => hasTheme(profile, theme));
  if (heuristicCandidates.length === 1) {
    return heuristicCandidates[0];
  }

  if (fallbackTheme && hasTheme(profile, fallbackTheme)) {
    return fallbackTheme;
  }

  return chooseTopScored(themeScoreMap);
}

function getThemeDefaultPackKind(profile, theme) {
  if (!theme) {
    return null;
  }

  const themeConfig = getThemeConfig(profile, theme);
  return themeConfig?.defaultPackKind || null;
}

function selectPackKind({
  profile,
  packKindHints = [],
  packScoreMap,
  normalizedIntent,
  fallbackPackKind = null,
  fallbackTheme = null
}) {
  const allowedHints = unique(packKindHints).filter((packKind) => hasPack(profile, packKind));
  if (allowedHints.length > 0) {
    return allowedHints.sort((left, right) => (packScoreMap[right] || 0) - (packScoreMap[left] || 0))[0];
  }

  const heuristicCandidates = unique(normalizedIntent?.packCandidates || []).filter((packKind) => hasPack(profile, packKind));
  if (heuristicCandidates.length > 0) {
    return heuristicCandidates.sort((left, right) => (packScoreMap[right] || 0) - (packScoreMap[left] || 0))[0];
  }

  const themeDefaultPackKind = getThemeDefaultPackKind(profile, fallbackTheme);
  if (themeDefaultPackKind && hasPack(profile, themeDefaultPackKind)) {
    return themeDefaultPackKind;
  }

  if (fallbackPackKind && hasPack(profile, fallbackPackKind)) {
    return fallbackPackKind;
  }

  return chooseTopScored(packScoreMap);
}

function buildClarification(question) {
  return {
    needClarification: true,
    question: question || "当前更希望先发哪类安全提醒？",
    reasonCode: "unclear_theme_signal"
  };
}

function getWeatherThemeConfig(profile, category) {
  return profile?.routingConfig?.weatherThemeByCategory?.[category] || null;
}

function createWatchlistItem({
  signalType,
  reasonCode,
  summary,
  decisionLayer,
  urgency = null,
  sourceMeta = null
}) {
  return {
    signalType,
    reasonCode,
    summary: summary || null,
    decisionLayer,
    urgency,
    ...(sourceMeta ? { sourceMeta } : {})
  };
}

function normalizeLocalityRiskBaseline(localityRiskBaseline) {
  if (!localityRiskBaseline) {
    return null;
  }

  if (localityRiskBaseline.primaryBaseline || Array.isArray(localityRiskBaseline.matchedBaselines)) {
    return localityRiskBaseline;
  }

  const legacyBaselineId = localityRiskBaseline.baselineId
    || localityRiskBaseline.ruleId
    || "legacy_locality_baseline";
  const legacyPackKindHint = localityRiskBaseline.packKindHint || null;
  const primaryBaseline = localityRiskBaseline.priorityTheme
    ? {
        baselineId: legacyBaselineId,
        priorityTheme: localityRiskBaseline.priorityTheme,
        reasonCode: localityRiskBaseline.reasonCode || "locality_risk_baseline_matched",
        urgencyFloor: localityRiskBaseline.urgencyFloor || "medium",
        packKindHint: legacyPackKindHint,
        watchlist: Array.isArray(localityRiskBaseline.watchlist) ? localityRiskBaseline.watchlist : [],
        appliedFactors: []
      }
    : null;

  return {
    ...localityRiskBaseline,
    matchedPortraits: [],
    matchedBaselines: primaryBaseline ? [primaryBaseline] : [],
    matchedPortraitIds: [],
    matchedBaselineIds: primaryBaseline ? [primaryBaseline.baselineId] : [],
    primaryBaseline,
    appliedFactors: Array.isArray(localityRiskBaseline.appliedFactors) ? localityRiskBaseline.appliedFactors : [],
    secondaryEntries: Array.isArray(localityRiskBaseline.watchlist)
      ? localityRiskBaseline.watchlist.map((item) => ({
          signalType: item,
          reasonCode: localityRiskBaseline.reasonCode || "locality_watch",
          summary: item,
          decisionLayer: "P2",
          urgency: localityRiskBaseline.urgencyFloor || null,
          baselineId: legacyBaselineId,
          portraitIds: [],
          factors: [],
          effectMode: "primary_candidate"
        }))
      : []
  };
}

function buildSecondaryWatchlist(signals = {}) {
  const strongSignalItems = (signals.strongSignals || []).map((signal) => createWatchlistItem({
    signalType: signal.factType,
    reasonCode: `${signal.factType}_watch`,
    summary: signal.summaryText,
    decisionLayer: "P0"
  }));
  const weatherSignalItems = (signals.weatherSignals || [])
    .flatMap((signal) => (signal.categories || []).map((category) => createWatchlistItem({
      signalType: category,
      reasonCode: `weather_${category}_watch`,
      summary: signal.summaryText,
      decisionLayer: "P1"
    })));
  const localityRiskBaseline = normalizeLocalityRiskBaseline(signals.localityRiskBaseline);
  const localityItems = localityRiskBaseline
    ? (localityRiskBaseline.secondaryEntries || []).map((item) => createWatchlistItem({
        signalType: item.signalType,
        reasonCode: item.reasonCode,
        summary: item.summary,
        decisionLayer: "P2",
        urgency: item.urgency,
        sourceMeta: {
          baselineId: item.baselineId || null,
          portraitIds: Array.isArray(item.portraitIds) ? item.portraitIds : [],
          factors: Array.isArray(item.factors) ? item.factors : [],
          themeCandidates: Array.isArray(item.themeCandidates) ? item.themeCandidates : [],
          regionalExpression: Array.isArray(item.regionalExpression) ? item.regionalExpression : [],
          policyFocus: Array.isArray(item.policyFocus) ? item.policyFocus : [],
          timeWindowBias: Array.isArray(item.timeWindowBias) ? item.timeWindowBias : [],
          effectMode: item.effectMode || "watchlist_only"
        }
      }))
    : [];

  return unique([...strongSignalItems, ...weatherSignalItems, ...localityItems].map((item) => JSON.stringify(item)))
    .map((item) => JSON.parse(item));
}

function limitSecondaryWatchlist(watchlist, packKind) {
  const max = packKind === "holiday_30m"
    ? 5
    : (packKind === "weekly_5m" ? 3 : 0);

  if (max <= 0) {
    return [];
  }

  return (watchlist || []).slice(0, max);
}

function buildLayerDecision({
  layer,
  signalType,
  recommendedTheme,
  recommendedPackKind,
  recommendedChannelType = null,
  confidence,
  urgency,
  reasonCodes,
  summary,
  secondaryWatchlist,
  primaryMeta = null
}) {
  return {
    decisionStatus: "recommended",
    recommendedTheme,
    recommendedPackKind,
    recommendedChannelType,
    confidence,
    reasonCodes,
    needClarification: false,
    clarification: null,
    urgency,
    primaryRecommendation: {
      theme: recommendedTheme,
      packKind: recommendedPackKind,
      urgency,
      signalType,
      decisionLayer: layer,
      summary: summary || null,
      ...(primaryMeta ? { sourceMeta: primaryMeta } : {})
    },
    secondaryWatchlist: secondaryWatchlist || []
  };
}

function evaluateStrongSignals({ profile, normalizedIntent, themeScoreMap, packScoreMap, signals }) {
  const baseWatchlist = buildSecondaryWatchlist(signals);
  const explicitThemeIntent = normalizeExplicitThemeIntent(signals.explicitThemeIntent);

  for (const factType of STRONG_SIGNAL_ORDER) {
    const signal = (signals.strongSignals || []).find((item) => item.factType === factType);
    if (!signal) {
      continue;
    }

    const fallbackTheme = factType === "warning_status"
      ? "extreme_weather_general_safety"
      : (factType === "holiday_window" ? "holiday_travel_safety" : null);
    const defaultPackKind = factType === "holiday_window"
      ? "holiday_30m"
      : (factType === "warning_status" ? "dismissal_1m" : null);
    let recommendedTheme = selectTheme({
      profile,
      themeHints: signal.themeHints,
      themeScoreMap,
      normalizedIntent,
      fallbackTheme
    });

    if (!recommendedTheme) {
      continue;
    }

    if ((factType === "warning_status" || factType === "holiday_window")
      && (!Array.isArray(signal.themeHints) || signal.themeHints.length === 0)
      && fallbackTheme) {
      recommendedTheme = fallbackTheme;
    }

    if (
      explicitThemeIntent?.declaredThemeCandidate
      && hasTheme(profile, explicitThemeIntent.declaredThemeCandidate)
      && (factType === "holiday_window" || factType === "special_campaign_window")
    ) {
      const explicitThemeSupported = (signal.themeHints || []).includes(explicitThemeIntent.declaredThemeCandidate)
        || Number(themeScoreMap[explicitThemeIntent.declaredThemeCandidate] || 0) > 0;
      if (explicitThemeSupported) {
        recommendedTheme = explicitThemeIntent.declaredThemeCandidate;
      }
    }

    const recommendedPackKind = selectPackKind({
      profile,
      packKindHints: signal.packKindHints,
      packScoreMap,
      normalizedIntent,
      fallbackPackKind: defaultPackKind,
      fallbackTheme: recommendedTheme
    });

    return buildLayerDecision({
      layer: "P0",
      signalType: factType,
      recommendedTheme,
      recommendedPackKind,
      confidence: factType === "holiday_window" ? 0.93 : 0.9,
      urgency: factType === "warning_status" ? "high" : "medium_high",
      reasonCodes: [`${factType}_dominant_signal`],
      summary: signal.summaryText,
      secondaryWatchlist: limitSecondaryWatchlist(
        baseWatchlist.filter((item) => item.signalType !== factType),
        recommendedPackKind
      )
    });
  }

  return null;
}

function resolveWeatherPackKind(category, normalizedIntent) {
  const timeSlot = normalizedIntent?.timeHints?.timeSlot || null;
  if (timeSlot === "dismissal_window") {
    return "dismissal_1m";
  }
  if (timeSlot === "weekly_window") {
    return "weekly_5m";
  }
  if (timeSlot === "holiday_anchor_window") {
    return "holiday_30m";
  }

  if (Number.isFinite(normalizedIntent?.durationMinutes)) {
    if (normalizedIntent.durationMinutes === 1) {
      return "dismissal_1m";
    }
    if (normalizedIntent.durationMinutes === 5) {
      return "weekly_5m";
    }
    if (normalizedIntent.durationMinutes === 30) {
      return "holiday_30m";
    }
  }

  if (category === "high_temperature") {
    return "weekly_5m";
  }

  return "weekly_5m";
}

function evaluateWeatherSignals({ profile, normalizedIntent, themeScoreMap, packScoreMap, signals }) {
  const weatherSignals = signals.weatherSignals || [];
  const localityRiskBaseline = normalizeLocalityRiskBaseline(signals.localityRiskBaseline);
  const explicitThemeIntent = normalizeExplicitThemeIntent(signals.explicitThemeIntent);
  const baseWatchlist = buildSecondaryWatchlist(signals);

  for (const signal of weatherSignals) {
    if (!signal.isVerifiedSource) {
      continue;
    }
    if (!isWeatherStrengthTierAtLeast(signal.weatherStrengthTier, "strong")) {
      continue;
    }

    if (!Array.isArray(signal.categories) || signal.categories.length === 0 || signal.genericOnly) {
      if (!hasAnchoredTimeSlot(normalizedIntent)) {
        continue;
      }

      let recommendedTheme = selectTheme({
        profile,
        themeHints: signal.themeHints,
        themeScoreMap,
        normalizedIntent,
        fallbackTheme: "extreme_weather_general_safety"
      });

      if (!recommendedTheme && hasTheme(profile, "extreme_weather_general_safety")) {
        recommendedTheme = "extreme_weather_general_safety";
      }

      if (!recommendedTheme) {
        continue;
      }

      if (explicitThemeIntent?.declaredThemeCandidate
        && recommendedTheme !== explicitThemeIntent.declaredThemeCandidate
        && !canP1OverrideExplicitIntent(signal, explicitThemeIntent)) {
        continue;
      }

      const recommendedPackKind = selectPackKind({
        profile,
        packKindHints: [resolveWeatherPackKind(null, normalizedIntent)],
        packScoreMap,
        normalizedIntent,
        fallbackTheme: recommendedTheme
      });

      return buildLayerDecision({
        layer: "P1",
        signalType: "weather_now",
        recommendedTheme,
        recommendedPackKind,
        confidence: 0.78,
        urgency: "medium",
        reasonCodes: ["weather_now_verified_contextual_convergence"],
        summary: signal.summaryText,
        secondaryWatchlist: limitSecondaryWatchlist(baseWatchlist, recommendedPackKind)
      });
    }

    for (const category of signal.categories) {
      const hasLocalitySupport = localityRiskBaseline
        && (
          (localityRiskBaseline.matchedBaselineIds || []).length > 0
          || Boolean(localityRiskBaseline.priorityTheme)
        );
      const weatherThemeConfig = getWeatherThemeConfig(profile, category);
      const categoryThemeHint = weatherThemeConfig?.theme || null;

      if (
        category === "high_temperature"
        && !hasLocalitySupport
        && !categoryThemeHint
        && (themeScoreMap.anti_drowning || 0) <= 0
      ) {
        continue;
      }

      let recommendedTheme = selectTheme({
        profile,
        themeHints: unique([
          ...(signal.themeHints || []),
          ...(categoryThemeHint ? [categoryThemeHint] : [])
        ]),
        themeScoreMap,
        normalizedIntent
      });

      if (!recommendedTheme) {
        continue;
      }

      if (explicitThemeIntent?.declaredThemeCandidate) {
        if (recommendedTheme === explicitThemeIntent.declaredThemeCandidate) {
          continue;
        }
        if (!canP1OverrideExplicitIntent(signal, explicitThemeIntent)) {
          continue;
        }
        if (categoryThemeHint && hasTheme(profile, categoryThemeHint)) {
          recommendedTheme = categoryThemeHint;
        }
      }

      const recommendedPackKind = selectPackKind({
        profile,
        packKindHints: [resolveWeatherPackKind(category, normalizedIntent)],
        packScoreMap,
        normalizedIntent,
        fallbackTheme: recommendedTheme
      });

      return buildLayerDecision({
        layer: "P1",
        signalType: "weather_now",
        recommendedTheme,
        recommendedPackKind,
        confidence: category === "high_temperature" ? 0.82 : 0.88,
        urgency: weatherThemeConfig?.urgency || (category === "high_temperature" ? "medium_high" : "high"),
        reasonCodes: [`weather_now_${category}_dominant_signal`],
        summary: signal.summaryText,
        secondaryWatchlist: limitSecondaryWatchlist(
          baseWatchlist.filter((item) => item.reasonCode !== `weather_${category}_watch`),
          recommendedPackKind
        )
      });
    }
  }

  return null;
}

function evaluateLocalityBaseline({ profile, normalizedIntent, themeScoreMap, packScoreMap, signals }) {
  const localityRiskBaseline = normalizeLocalityRiskBaseline(signals.localityRiskBaseline);
  const explicitThemeIntent = normalizeExplicitThemeIntent(signals.explicitThemeIntent);
  const primaryBaseline = localityRiskBaseline?.primaryBaseline || null;

  if (!primaryBaseline?.priorityTheme) {
    return null;
  }

  if (shouldProtectExplicitIntent(explicitThemeIntent, "P2")) {
    return null;
  }

  const topThemeByText = chooseTopScored(themeScoreMap);
  if (topThemeByText && topThemeByText !== primaryBaseline.priorityTheme && Number(themeScoreMap[topThemeByText] || 0) > 0) {
    return null;
  }

  const recommendedTheme = selectTheme({
    profile,
    themeHints: [primaryBaseline.priorityTheme],
    themeScoreMap,
    normalizedIntent,
    fallbackTheme: primaryBaseline.priorityTheme
  });
  const recommendedPackKind = selectPackKind({
    profile,
    packKindHints: [primaryBaseline.packKindHint || localityRiskBaseline.packKindHint],
    packScoreMap,
    normalizedIntent,
    fallbackPackKind: primaryBaseline.packKindHint || localityRiskBaseline.packKindHint,
    fallbackTheme: recommendedTheme
  });

  if (!recommendedTheme || !recommendedPackKind) {
    return null;
  }

  return buildLayerDecision({
      layer: "P2",
      signalType: "locality_risk_baseline",
      recommendedTheme,
      recommendedPackKind,
      confidence: 0.78,
      urgency: primaryBaseline.urgencyFloor || localityRiskBaseline.urgencyFloor || "medium",
      reasonCodes: [primaryBaseline.reasonCode || localityRiskBaseline.reasonCode || "locality_risk_baseline_selected"],
      summary: `属地底板命中 ${primaryBaseline.baselineId || "locality_baseline"}`,
      secondaryWatchlist: limitSecondaryWatchlist(buildSecondaryWatchlist(signals), recommendedPackKind),
      primaryMeta: {
        baselineId: primaryBaseline.baselineId || null,
        portraitIds: Array.isArray(primaryBaseline.portraitRefs)
          ? primaryBaseline.portraitRefs
          : (localityRiskBaseline.matchedPortraitIds || []),
        matchedBaselineIds: localityRiskBaseline.matchedBaselineIds || [],
        factors: localityRiskBaseline.appliedFactors || [],
        effectMode: "primary"
      }
    });
}

function evaluateHolidayWindowDefault({ profile, normalizedIntent, themeScoreMap, packScoreMap, signals }) {
  const explicitThemeIntent = normalizeExplicitThemeIntent(signals.explicitThemeIntent);
  const holidayTimeSlot = normalizedIntent?.timeHints?.timeSlot === "holiday_anchor_window"
    || (signals.generalSceneSignals || []).some((signal) => signal.signalType === "holiday_anchor_window");

  if (!holidayTimeSlot || explicitThemeIntent?.declaredThemeCandidate || hasSpecificThemeSignal(signals, normalizedIntent)) {
    return null;
  }

  const recommendedTheme = selectTheme({
    profile,
    themeHints: ["holiday_travel_safety"],
    themeScoreMap,
    normalizedIntent,
    fallbackTheme: "holiday_travel_safety"
  });
  const recommendedPackKind = selectPackKind({
    profile,
    packKindHints: ["holiday_30m"],
    packScoreMap,
    normalizedIntent,
    fallbackPackKind: "holiday_30m",
    fallbackTheme: recommendedTheme
  });

  if (!recommendedTheme || !recommendedPackKind) {
    return null;
  }

  return buildLayerDecision({
    layer: "P2",
    signalType: "holiday_anchor_window",
    recommendedTheme,
    recommendedPackKind,
    confidence: 0.84,
    urgency: "medium_high",
    reasonCodes: ["holiday_window_default"],
    summary: "假前窗口默认主导 holiday_travel_safety",
    secondaryWatchlist: limitSecondaryWatchlist(buildSecondaryWatchlist(signals), recommendedPackKind)
  });
}

function applyGeneralSceneBoosts(themeScoreMap, packScoreMap, signals, normalizedIntent) {
  const boostedThemeScoreMap = { ...themeScoreMap };
  const boostedPackScoreMap = { ...packScoreMap };
  const explicitThemeIntent = normalizeExplicitThemeIntent(signals.explicitThemeIntent);

  for (const signal of signals.generalSceneSignals || []) {
    const themeHints = unique([
      signal.themeHint || null,
      ...(Array.isArray(signal.themeHints) ? signal.themeHints : [])
    ]);
    const themeBoost = signal.themeHint
      ? 1.5
      : (themeHints.length > 0 ? (signal.conservativeFallbackEligible ? 0.75 : 0.45) : 0);
    for (const themeHint of themeHints) {
      boostedThemeScoreMap[themeHint] = Number(boostedThemeScoreMap[themeHint] || 0) + themeBoost;
    }
    if (signal.packKindHint) {
      boostedPackScoreMap[signal.packKindHint] = Number(boostedPackScoreMap[signal.packKindHint] || 0) + 1.5;
    }
  }

  for (const signal of signals.weatherSignals || []) {
    if (!signal.isVerifiedSource) {
      continue;
    }

    if (explicitThemeIntent?.declaredThemeCandidate) {
      continue;
    }

    const tier = normalizeWeatherStrengthTier(signal.weatherStrengthTier);
    if (tier === "weak") {
      continue;
    }

    const themeBoost = tier === "strong" ? 1.4 : 0.85;
    const packBoost = tier === "strong" ? 1.2 : 0.65;
    const themeHints = unique(signal.themeHints || []);

    for (const themeHint of themeHints) {
      boostedThemeScoreMap[themeHint] = Number(boostedThemeScoreMap[themeHint] || 0) + themeBoost;
    }

    const weatherPackKindHint = resolveWeatherPackKind(
      Array.isArray(signal.categories) && signal.categories.length > 0 ? signal.categories[0] : null,
      normalizedIntent
    );
    if (weatherPackKindHint) {
      boostedPackScoreMap[weatherPackKindHint] = Number(boostedPackScoreMap[weatherPackKindHint] || 0) + packBoost;
    }
  }

  if (explicitThemeIntent?.declaredThemeCandidate) {
    boostedThemeScoreMap[explicitThemeIntent.declaredThemeCandidate] = Number(
      boostedThemeScoreMap[explicitThemeIntent.declaredThemeCandidate] || 0
    ) + Math.max(2.5, Number(explicitThemeIntent.confidence || 0) * 2);
  }

  return {
    boostedThemeScoreMap,
    boostedPackScoreMap
  };
}

async function evaluateGeneralScenes({ input, profile, normalizedIntent, themeScoreMap, packScoreMap, options, signals }) {
  const { boostedThemeScoreMap, boostedPackScoreMap } = applyGeneralSceneBoosts(themeScoreMap, packScoreMap, signals, normalizedIntent);
  const arbitration = await arbitrateTheme(
    {
      themeScoreMap: boostedThemeScoreMap,
      packScoreMap: boostedPackScoreMap,
      normalizedIntent
    },
    {
      ...options,
      disableAssistantNodes: true
    }
  );
  const compiledThemePlan = input?.packInput?.school?.compiledRequestContext?.themeRecommendationPlan || null;

  if (arbitration.decisionStatus !== "recommended") {
    const topBoostedTheme = chooseTopScored(boostedThemeScoreMap);
    const topBoostedPackKind = chooseTopScored(boostedPackScoreMap);
    const hasVerifiedWeatherContext = (signals.weatherSignals || []).some((signal) => Boolean(signal?.isVerifiedSource));
    const hasConservativeSceneFallback = (signals.generalSceneSignals || []).some((signal) => Boolean(signal?.conservativeFallbackEligible));

    if (hasVerifiedWeatherContext && topBoostedTheme && topBoostedPackKind) {
      return buildLayerDecision({
        layer: "P3",
        signalType: "general_scene_weather_context",
        recommendedTheme: topBoostedTheme,
        recommendedPackKind: topBoostedPackKind,
        confidence: 0.68,
        urgency: normalizedIntent?.timeHints?.timeSlot === "dismissal_window" ? "medium_high" : "medium",
        reasonCodes: ["verified_weather_context_fallback"],
        summary: "一般场景层按已核验天气上下文补足主题与位形",
        secondaryWatchlist: limitSecondaryWatchlist(buildSecondaryWatchlist(signals), topBoostedPackKind),
        primaryMeta: {
          fallbackMode: "verified_weather_context"
        }
      });
    }

    if (hasConservativeSceneFallback && topBoostedTheme && topBoostedPackKind) {
      return buildLayerDecision({
        layer: "P3",
        signalType: "general_scene_anchor_context",
        recommendedTheme: topBoostedTheme,
        recommendedPackKind: topBoostedPackKind,
        confidence: 0.64,
        urgency: normalizedIntent?.timeHints?.timeSlot === "dismissal_window" ? "medium_high" : "medium",
        reasonCodes: ["conservative_scene_anchor_fallback"],
        summary: "一般场景层按明确地区或年级锚点保守推进主推荐",
        secondaryWatchlist: limitSecondaryWatchlist(buildSecondaryWatchlist(signals), topBoostedPackKind),
        primaryMeta: {
          fallbackMode: "conservative_scene_anchor"
        }
      });
    }

    const compiledPlanTheme = Array.isArray(compiledThemePlan?.candidateThemePool)
      ? compiledThemePlan.candidateThemePool.find((theme) => hasTheme(profile, theme))
      : null;
    const compiledPlanPackKind = compiledThemePlan?.resolvedPackKind || null;

    if (compiledPlanTheme && compiledPlanPackKind) {
      return buildLayerDecision({
        layer: "P3",
        signalType: "general_scene_theme_plan",
        recommendedTheme: compiledPlanTheme,
        recommendedPackKind: compiledPlanPackKind,
        confidence: 0.66,
        urgency: normalizedIntent?.timeHints?.timeSlot === "dismissal_window" ? "medium_high" : "medium",
        reasonCodes: ["compiled_theme_plan_fallback"],
        summary: "一般场景层按 Pack 编译主题计划选择首个候选主题",
        secondaryWatchlist: limitSecondaryWatchlist(buildSecondaryWatchlist(signals), compiledPlanPackKind),
        primaryMeta: {
          fallbackMode: "compiled_theme_plan",
          candidateThemePool: Array.isArray(compiledThemePlan?.candidateThemePool)
            ? compiledThemePlan.candidateThemePool.slice(0, 7)
            : []
        }
      });
    }

    return {
      decisionStatus: "needs_clarification",
      recommendedTheme: null,
      recommendedPackKind: arbitration.recommendedPackKind,
      recommendedChannelType: null,
      confidence: arbitration.confidence,
      reasonCodes: arbitration.reasonCodes,
      needClarification: true,
      clarification: buildClarification(profile.routingConfig?.clarificationQuestion),
      urgency: null,
      primaryRecommendation: null,
      secondaryWatchlist: limitSecondaryWatchlist(
        buildSecondaryWatchlist(signals),
        arbitration.recommendedPackKind
      ),
      debug: {
        boostedThemeScoreMap,
        boostedPackScoreMap
      }
    };
  }

  const recommendedPackKind = arbitration.recommendedPackKind || selectPackKind({
    profile,
    packKindHints: [],
    packScoreMap: boostedPackScoreMap,
    normalizedIntent,
    fallbackTheme: arbitration.recommendedTheme
  });

  return buildLayerDecision({
    layer: "P3",
    signalType: "general_scene",
    recommendedTheme: arbitration.recommendedTheme,
    recommendedPackKind,
    confidence: arbitration.confidence,
    urgency: normalizedIntent?.timeHints?.timeSlot === "dismissal_window" ? "medium_high" : "medium",
    reasonCodes: arbitration.reasonCodes,
    summary: "一般场景层完成兜底裁决",
    secondaryWatchlist: limitSecondaryWatchlist(buildSecondaryWatchlist(signals), recommendedPackKind)
  });
}

function buildRecommendationBoundaryAudit({ profile, signals, finalDecision }) {
  const explicitThemeIntent = normalizeExplicitThemeIntent(signals.explicitThemeIntent);
  if (!explicitThemeIntent?.declaredThemeCandidate) {
    return null;
  }

  const downgradedSignals = [];
  const localityRiskBaseline = normalizeLocalityRiskBaseline(signals.localityRiskBaseline);
  const primaryBaseline = localityRiskBaseline?.primaryBaseline || null;

  if (
    shouldProtectExplicitIntent(explicitThemeIntent, "P2")
    && primaryBaseline?.priorityTheme
    && primaryBaseline.priorityTheme !== finalDecision?.recommendedTheme
  ) {
    downgradedSignals.push({
      layer: "P2",
      signalType: "locality_risk_baseline",
      reasonCode: "explicit_theme_intent_preserved",
      downgradedTo: "watchlist_only",
      originalTheme: primaryBaseline.priorityTheme,
      baselineId: primaryBaseline.baselineId || null
    });
  }

  for (const signal of signals.weatherSignals || []) {
    for (const category of signal.categories || []) {
      const weatherTheme = getWeatherThemeConfig(profile, category)?.theme || null;
      if (!weatherTheme || weatherTheme === finalDecision?.recommendedTheme) {
        continue;
      }
      if (canP1OverrideExplicitIntent(signal, explicitThemeIntent)) {
        continue;
      }

      downgradedSignals.push({
        layer: "P1",
        signalType: "weather_now",
        reasonCode: "explicit_theme_intent_preserved",
        downgradedTo: "watchlist_only",
        originalTheme: weatherTheme,
        category,
        signalStrength: signal.signalStrength || "background",
        verifiedSource: Boolean(signal.isVerifiedSource),
        matchedStrengthTerms: Array.isArray(signal.matchedStrengthTerms) ? signal.matchedStrengthTerms : []
      });
    }
  }

  return {
    explicitThemeIntent,
    retainedPrimaryTheme: finalDecision?.recommendedTheme === explicitThemeIntent.declaredThemeCandidate
      ? explicitThemeIntent.declaredThemeCandidate
      : null,
    downgradedSignals
  };
}

async function runRecommendationKernel(input, options = {}) {
  const errors = validateKernelInput(input);
  if (errors.length > 0) {
    return {
      schemaVersion: PDE_RECOMMENDATION_KERNEL_OUTPUT_SCHEMA_VERSION,
      requestId: input?.requestId || null,
      decisionStatus: "manual_review",
      recommendedTheme: null,
      recommendedPackKind: null,
      recommendedChannelType: null,
      confidence: 0,
      reasonCodes: ["invalid_kernel_input"],
      needClarification: false,
      fallbackPolicy: "manual_review",
      errors
    };
  }

  const profile = resolvePackPolicyProfile(
    options.profile
    || options.packBundle?.pdeProfile
    || { domain: "unknown", themes: [], packKinds: [] }
  );
  const normalizedIntent = await normalizeIntent(input, profile, {
    ...options,
    disableAssistantNodes: true
  });
  const themeScoreMap = buildThemeScoreMap(input, profile, normalizedIntent);
  const packScoreMap = buildPackScoreMap(input, profile, normalizedIntent);
  const signals = input?.recommendationSignals || {
    strongSignals: [],
    weatherSignals: [],
    localityRiskBaseline: null,
    generalSceneSignals: []
  };

  const p0Decision = evaluateStrongSignals({
    profile,
    normalizedIntent,
    themeScoreMap,
    packScoreMap,
    signals
  });
  const p1Decision = p0Decision ? null : evaluateWeatherSignals({
    profile,
    normalizedIntent,
    themeScoreMap,
    packScoreMap,
    signals
  });
  const explicitThemeIntent = normalizeExplicitThemeIntent(signals.explicitThemeIntent);
  const p1Clarification = !p0Decision && !p1Decision && !explicitThemeIntent?.declaredThemeCandidate && shouldClarifyUnverifiedWeatherRequest({
    normalizedIntent,
    signals,
    explicitThemeIntent
  })
    ? {
        decisionStatus: "needs_clarification",
        recommendedTheme: null,
        recommendedPackKind: null,
        recommendedChannelType: null,
        confidence: 0,
        reasonCodes: ["unverified_weather_signal"],
        needClarification: true,
        clarification: buildClarification(profile.routingConfig?.clarificationQuestion, "unverified_weather_signal"),
        urgency: null,
        primaryRecommendation: null,
        secondaryWatchlist: limitSecondaryWatchlist(
          buildSecondaryWatchlist(signals),
          normalizedIntent?.timeHints?.timeSlot === "holiday_anchor_window" ? "holiday_30m" : null
        ),
        debug: {
          themeScoreMap,
          packScoreMap
        }
      }
    : null;
  const genericClarification = !p0Decision && !p1Decision && !p1Clarification && shouldClarifyWeakGenericRequest({
    normalizedIntent,
    signals,
    explicitThemeIntent
  })
    ? {
        decisionStatus: "needs_clarification",
        recommendedTheme: null,
        recommendedPackKind: null,
        recommendedChannelType: null,
        confidence: 0,
        reasonCodes: ["weak_generic_request"],
        needClarification: true,
        clarification: buildClarification(profile.routingConfig?.clarificationQuestion, "weak_generic_request"),
        urgency: null,
        primaryRecommendation: null,
        secondaryWatchlist: [],
        debug: {
          themeScoreMap,
          packScoreMap
        }
      }
    : null;
  const holidayDefaultDecision = p0Decision || p1Decision || p1Clarification || genericClarification
    ? null
    : evaluateHolidayWindowDefault({
        profile,
        normalizedIntent,
        themeScoreMap,
        packScoreMap,
        signals
      });
  const p2Decision = p0Decision || p1Decision || p1Clarification || genericClarification || holidayDefaultDecision
    ? null
    : evaluateLocalityBaseline({
        profile,
        normalizedIntent,
        themeScoreMap,
        packScoreMap,
        signals
      });
  const p3Decision = p0Decision || p1Decision || p2Decision
    ? null
    : await evaluateGeneralScenes({
        input,
        profile,
        normalizedIntent,
        themeScoreMap,
        packScoreMap,
        options,
        signals
      });
  const finalDecision = p0Decision || p1Decision || p2Decision || p3Decision;
  const clearDecision = p1Clarification || genericClarification || holidayDefaultDecision || finalDecision;

  if (clearDecision?.decisionStatus === "recommended" && !clearDecision?.recommendedPackKind) {
    return {
      schemaVersion: PDE_RECOMMENDATION_KERNEL_OUTPUT_SCHEMA_VERSION,
      requestId: input.requestId,
      decisionStatus: "needs_clarification",
      recommendedTheme: null,
      recommendedPackKind: null,
      recommendedChannelType: null,
      confidence: 0,
      reasonCodes: ["missing_pack_kind_for_recommended_theme"],
      needClarification: true,
      clarification: buildClarification(profile.routingConfig?.clarificationQuestion, "missing_pack_kind_for_recommended_theme"),
      fallbackPolicy: "needs_clarification",
      primaryRecommendation: null,
      secondaryWatchlist: clearDecision?.secondaryWatchlist || [],
      debug: {
        normalizedIntent,
        themeScoreMap,
        packScoreMap,
        recommendationSignals: signals
      }
    };
  }

  if (clearDecision.decisionStatus !== "recommended") {
    return {
      schemaVersion: PDE_RECOMMENDATION_KERNEL_OUTPUT_SCHEMA_VERSION,
      requestId: input.requestId,
      decisionStatus: clearDecision.decisionStatus,
      recommendedTheme: null,
      recommendedPackKind: clearDecision.recommendedPackKind,
      recommendedChannelType: null,
      confidence: clearDecision.confidence,
      reasonCodes: clearDecision.reasonCodes,
      needClarification: Boolean(clearDecision.needClarification),
      clarification: clearDecision.clarification,
      fallbackPolicy: clearDecision.decisionStatus,
      primaryRecommendation: clearDecision.primaryRecommendation,
      secondaryWatchlist: clearDecision.secondaryWatchlist || [],
      debug: {
        normalizedIntent,
        themeScoreMap,
        packScoreMap,
        recommendationSignals: signals,
        generalScene: clearDecision.debug || null
      }
    };
  }

  const stableDecision = {
    decisionStatus: "recommended",
    recommendedTheme: clearDecision.recommendedTheme,
    recommendedPackKind: clearDecision.recommendedPackKind,
    confidence: clearDecision.confidence,
    reasonCodes: clearDecision.reasonCodes
  };
  const expressionPlanDraft = await planExpression(input, profile, stableDecision, options);
  const expressionPlan = {
    ...expressionPlanDraft,
    recommendedPackKind: clearDecision.recommendedPackKind
  };
  const route = routePack(input, profile, stableDecision, expressionPlan);
  const historyDigest = buildHistoryDigest(
    input?.frontendPromptFields?.historyContext,
    finalDecision.recommendedTheme
  );
  const routingSignalTags = buildRoutingSignalTags({
    timeAwareness: normalizedIntent.timeHints,
    historyDigest,
    themeLadderStage: expressionPlan.themeLadderStage
  });
  const recommendationBoundaryAudit = buildRecommendationBoundaryAudit({
    profile,
    signals,
    finalDecision: clearDecision
  });

  return {
    schemaVersion: PDE_RECOMMENDATION_KERNEL_OUTPUT_SCHEMA_VERSION,
    requestId: input.requestId,
    decisionStatus: "recommended",
    recommendedTheme: clearDecision.recommendedTheme,
    recommendedPackKind: clearDecision.recommendedPackKind,
    recommendedChannelType: expressionPlan.recommendedChannelType,
    confidence: clearDecision.confidence,
    reasonCodes: clearDecision.reasonCodes,
    needClarification: false,
    fallbackPolicy: "none",
    expressionPlan,
    routingSignalTags,
    route,
    primaryRecommendation: clearDecision.primaryRecommendation,
    secondaryWatchlist: clearDecision.secondaryWatchlist || [],
    recommendationBoundaryAudit,
    debug: {
      normalizedIntent,
      themeScoreMap,
      packScoreMap,
      recommendationSignals: signals
    }
  };
}

module.exports = {
  runRecommendationKernel
};
