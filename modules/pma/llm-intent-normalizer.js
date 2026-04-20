"use strict";

const { resolveLlmNodeRouter } = require("../tr/llm-node-router");
const { resolvePackPolicyProfile } = require("./pack-policy-resolver");
const {
  unique,
  normalizeText,
  inferTimeAwareness,
  deriveAudienceDepth,
  buildHistoryDigest
} = require("../../shared/recommendation-signal-utils");

function inferDurationMinutes(input) {
  const duration = input?.frontendPromptFields?.durationMinutes;
  if (Number.isFinite(duration)) {
    return duration;
  }

  const text = normalizeText(input?.rawRequest);
  if (text.includes("30分钟")) {
    return 30;
  }
  if (text.includes("5分钟")) {
    return 5;
  }
  if (text.includes("1分钟")) {
    return 1;
  }
  return null;
}

function buildThemeCandidates(input, profile) {
  const resolvedProfile = resolvePackPolicyProfile(profile);
  const text = normalizeText(input.rawRequest);
  return unique(
    (resolvedProfile.themes || [])
      .filter((theme) => (theme.keywords || []).some((keyword) => text.includes(keyword)))
      .map((theme) => theme.theme)
  );
}

function buildPackCandidates(input, profile, durationMinutes) {
  const resolvedProfile = resolvePackPolicyProfile(profile);
  const text = normalizeText(input.rawRequest);
  const matchedByKeyword = (resolvedProfile.packKinds || [])
    .filter((pack) => (pack.requiredKeywords || []).some((keyword) => text.includes(keyword)))
    .map((pack) => pack.packKind);

  if (matchedByKeyword.length > 0) {
    return unique(matchedByKeyword);
  }

  return unique(
    (resolvedProfile.packKinds || [])
      .filter((pack) => Number.isFinite(durationMinutes) && pack.durationMinutes === durationMinutes)
      .map((pack) => pack.packKind)
  );
}

function filterAllowedThemeCandidates(themeCandidates, heuristicCandidates, profile, rawRequest) {
  const resolvedProfile = resolvePackPolicyProfile(profile);
  const allowedThemes = new Set((resolvedProfile.themes || []).map((theme) => theme.theme));
  const heuristicSet = new Set(heuristicCandidates || []);

  return unique((themeCandidates || []).filter((theme) => {
    if (!allowedThemes.has(theme)) {
      return false;
    }

    if (heuristicSet.has(theme)) {
      return true;
    }

    const profileTheme = (resolvedProfile.themes || []).find((item) => item.theme === theme);
    return (profileTheme?.keywords || []).some((keyword) => normalizeText(rawRequest).includes(keyword));
  }));
}

async function normalizeIntent(input, profile, options = {}) {
  const resolvedProfile = resolvePackPolicyProfile(profile);
  const durationMinutes = inferDurationMinutes(input);
  const heuristicThemeCandidates = buildThemeCandidates(input, resolvedProfile);
  const heuristicPackCandidates = buildPackCandidates(input, resolvedProfile, durationMinutes);
  const timeAwareness = inferTimeAwareness({
    text: input.rawRequest,
    datetime: input?.timeContext?.datetime,
    durationMinutes,
    scene: input?.timeContext?.scene
  });
  const historyDigest = buildHistoryDigest(input?.frontendPromptFields?.historyContext, null);
  const heuristic = {
    durationMinutes,
    themeCandidates: heuristicThemeCandidates,
    packCandidates: heuristicPackCandidates,
    audienceHints: {
      schoolStage: input?.audienceContext?.schoolStage || "unknown",
      gradeDetail: input?.audienceContext?.gradeDetail || "unknown",
      audienceDepth: deriveAudienceDepth(
        input?.audienceContext?.schoolStage || "unknown",
        input?.audienceContext?.gradeDetail || "unknown"
      )
    },
    channelHints: {
      preferredChannelType: input?.operatorPreferences?.channelPreference || "unknown"
    },
    timeHints: {
      scene: input?.timeContext?.scene || null,
      termWeek: timeAwareness.termWeek || input?.timeContext?.termWeek || null,
      season: timeAwareness.season || input?.timeContext?.season || null,
      memorialDay: timeAwareness.memorialDay || input?.timeContext?.memorialDay || null,
      timeSlot: timeAwareness.timeSlot || input?.timeContext?.timeSlot || null
    },
    historyHints: {
      recentDraftCount: historyDigest.recentDraftCount,
      scenarioRecentCount: historyDigest.scenarioRecentCount,
      recentKeywords: historyDigest.recentKeywords
    }
  };

  const llmNodeRouter = options.disableAssistantNodes ? null : resolveLlmNodeRouter(options);
  const llmOutput = llmNodeRouter?.runNode
    ? await llmNodeRouter.runNode({
        nodeId: "pde.intent_normalizer",
        payload: {
          requestId: input.requestId,
          rawRequest: input.rawRequest,
          heuristic,
          candidateSet: heuristic,
          allowedEnums: {
            themes: (resolvedProfile.themes || []).map((item) => item.theme),
            packKinds: (resolvedProfile.packKinds || []).map((item) => item.packKind),
            channelTypes: resolvedProfile.channelTypes
          },
          forbiddenClaims: [
            "new_theme_outside_profile",
            "new_region_fact",
            "verified_fact_conclusion"
          ],
          confidencePolicy: {
            mustReturnEmptyThemeCandidatesWhenSignalWeak: true
          }
        },
        profile: resolvedProfile
      })
    : null;

  return {
    ...heuristic,
    themeCandidates: filterAllowedThemeCandidates(
      llmOutput?.themeCandidates || heuristicThemeCandidates,
      heuristicThemeCandidates,
      resolvedProfile,
      input.rawRequest
    ),
    packCandidates: unique([
      ...heuristicPackCandidates,
      ...((llmOutput?.packCandidates || []).filter((packKind) => (resolvedProfile.packKinds || []).some((item) => item.packKind === packKind)))
    ]),
    audienceHints: {
      ...heuristic.audienceHints,
      ...((llmOutput?.audienceHints && typeof llmOutput.audienceHints === "object") ? llmOutput.audienceHints : {})
    },
    channelHints: {
      ...heuristic.channelHints,
      ...((llmOutput?.channelHints && typeof llmOutput.channelHints === "object") ? llmOutput.channelHints : {})
    },
    timeHints: {
      ...heuristic.timeHints,
      ...((llmOutput?.timeHints && typeof llmOutput.timeHints === "object") ? llmOutput.timeHints : {})
    },
    historyHints: heuristic.historyHints,
    assistantDecision: llmOutput ? {
      used: true,
      confidence: llmOutput.confidence || null,
      reasonCodes: Array.isArray(llmOutput.reasonCodes) ? llmOutput.reasonCodes : []
    } : {
      used: false,
      confidence: null,
      reasonCodes: []
    }
  };
}

module.exports = {
  normalizeIntent
};
