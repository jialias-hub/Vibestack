"use strict";

const { resolveLlmNodeRouter } = require("../tr/llm-node-router");
const { resolvePackPolicyProfile, getPackKindConfig } = require("./pack-policy-resolver");
const {
  deriveAudienceDepth,
  buildHistoryDigest,
  deriveThemeLadderStage
} = require("../../shared/recommendation-signal-utils");

function buildAudiencePosture(audienceContext, profile) {
  const resolvedProfile = resolvePackPolicyProfile(profile);
  for (const rule of resolvedProfile.expressionPlanner?.audiencePostureRules || []) {
    if (Array.isArray(rule.gradeDetails) && rule.gradeDetails.includes(audienceContext?.gradeDetail)) {
      return rule.posture;
    }
    if (Array.isArray(rule.schoolStages) && rule.schoolStages.includes(audienceContext?.schoolStage)) {
      return rule.posture;
    }
  }
  return audienceContext?.schoolStage || "unknown";
}

async function planExpression(input, profile, arbitration, options = {}) {
  const resolvedProfile = resolvePackPolicyProfile(profile);
  const pack = getPackKindConfig(resolvedProfile, arbitration.recommendedPackKind);
  const heuristicChannelType = input?.operatorPreferences?.channelPreference && input.operatorPreferences.channelPreference !== "unknown"
    ? input.operatorPreferences.channelPreference
    : pack?.defaultChannelType || "broadcast";
  const audiencePosture = buildAudiencePosture(input.audienceContext, resolvedProfile);
  const audienceDepth = deriveAudienceDepth(
    input?.audienceContext?.schoolStage || "unknown",
    input?.audienceContext?.gradeDetail || "unknown"
  );
  const historyDigest = buildHistoryDigest(input?.frontendPromptFields?.historyContext, arbitration.recommendedTheme);
  const themeLadderStage = deriveThemeLadderStage({
    scenario: arbitration.recommendedTheme,
    historyDigest,
    timeAwareness: normalizedTimeHints(input)
  });

  const heuristic = {
    recommendedPackKind: arbitration.recommendedPackKind,
    recommendedChannelType: heuristicChannelType,
    audiencePosture,
    audienceDepth,
    preferredStructure: pack?.preferredStructure || [],
    tone: input?.operatorPreferences?.tonePreference && input.operatorPreferences.tonePreference !== "unknown"
      ? input.operatorPreferences.tonePreference
      : "neutral",
    themeLadderStage,
    historyDedup: {
      enabled: historyDigest.scenarioRecentCount > 0,
      scenarioRecentCount: historyDigest.scenarioRecentCount,
      recentKeywords: historyDigest.recentKeywords
    }
  };

  const llmNodeRouter = resolveLlmNodeRouter(options);
  const llmOutput = llmNodeRouter?.runNode
    ? await llmNodeRouter.runNode({
        nodeId: "pde.expression_planner",
        payload: {
          requestId: input.requestId,
          theme: arbitration.recommendedTheme,
          candidateSet: heuristic,
          allowedEnums: {
            packKinds: (resolvedProfile.packKinds || []).map((item) => item.packKind),
            channelTypes: resolvedProfile.channelTypes.filter((item) => item !== "unknown"),
            preferredStructure: pack?.preferredStructure || []
          },
          forbiddenClaims: [
            "final_draft_body",
            "immutable_segment_override"
          ],
          confidencePolicy: {
            keepPackStableWhenLowConfidence: true
          }
        },
        profile: resolvedProfile
      })
    : null;

  return {
    ...heuristic,
    recommendedPackKind: (resolvedProfile.packKinds || []).some((item) => item.packKind === llmOutput?.recommendedPackKind)
      ? llmOutput.recommendedPackKind
      : heuristic.recommendedPackKind,
    recommendedChannelType: resolvedProfile.channelTypes.filter((item) => item !== "unknown").includes(llmOutput?.recommendedChannelType)
      ? llmOutput.recommendedChannelType
      : heuristic.recommendedChannelType,
    preferredStructure: Array.isArray(llmOutput?.preferredStructure) && llmOutput.preferredStructure.length > 0
      ? llmOutput.preferredStructure.filter((section) => (pack?.preferredStructure || []).includes(section))
      : heuristic.preferredStructure,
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

function normalizedTimeHints(input) {
  return {
    termWeek: input?.timeContext?.termWeek || null,
    season: input?.timeContext?.season || null,
    memorialDay: input?.timeContext?.memorialDay || null,
    timeSlot: input?.timeContext?.timeSlot || null
  };
}

module.exports = {
  planExpression
};
