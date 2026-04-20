"use strict";

const { resolveLlmNodeRouter } = require("../tr/llm-node-router");

function sortCandidates(scoreMap) {
  return Object.entries(scoreMap || {})
    .sort((left, right) => right[1] - left[1])
    .map(([key, score]) => ({ key, score }));
}

function buildClarification() {
  return {
    needClarification: true,
    question: "当前更希望发哪类安全提醒？",
    reasonCode: "unclear_theme_signal"
  };
}

async function arbitrateTheme({ themeScoreMap, packScoreMap, normalizedIntent }, options = {}) {
  const sortedThemes = sortCandidates(themeScoreMap);
  const sortedPacks = sortCandidates(packScoreMap);
  const topTheme = sortedThemes[0] || null;
  const secondTheme = sortedThemes[1] || null;
  const topPack = sortedPacks[0] || null;

  if (!topTheme || topTheme.score <= 0) {
    return {
      decisionStatus: "needs_clarification",
      recommendedTheme: null,
      recommendedPackKind: topPack?.score > 0 ? topPack.key : null,
      confidence: 0,
      reasonCodes: ["unclear_theme_signal"],
      clarification: buildClarification()
    };
  }

  const candidateThemes = sortedThemes.filter((item) => item.score > 0).map((item) => item.key);
  const llmNodeRouter = options.disableAssistantNodes ? null : resolveLlmNodeRouter(options);
  const llmDecision = (secondTheme && topTheme.score - secondTheme.score <= 1 && llmNodeRouter?.runNode)
    ? await llmNodeRouter.runNode({
        nodeId: "pde.theme_arbiter",
        payload: {
          candidateSet: {
            themes: sortedThemes,
            packs: sortedPacks
          },
          allowedEnums: {
            themes: candidateThemes,
            packKinds: sortedPacks.filter((item) => item.score > 0).map((item) => item.key)
          },
          normalizedIntent,
          forbiddenClaims: [
            "new_theme_outside_candidates",
            "verified_fact_conclusion"
          ],
          confidencePolicy: {
            lowConfidenceMustClarify: true
          }
        }
      })
    : null;

  if (
    llmDecision
    && llmDecision.decisionStatus === "recommended"
    && candidateThemes.includes(llmDecision.recommendedTheme)
    && Number(llmDecision.confidence) >= 0.75
  ) {
    return {
      decisionStatus: "recommended",
      recommendedTheme: llmDecision.recommendedTheme,
      recommendedPackKind: sortedPacks.some((item) => item.key === llmDecision.recommendedPackKind)
        ? llmDecision.recommendedPackKind
        : topPack?.score > 0 ? topPack.key : normalizedIntent.packCandidates?.[0] || null,
      confidence: Number(llmDecision.confidence.toFixed(2)),
      reasonCodes: Array.isArray(llmDecision.reasonCodes) && llmDecision.reasonCodes.length > 0
        ? llmDecision.reasonCodes
        : [`${llmDecision.recommendedTheme}_assistant_selected`],
      clarification: null
    };
  }

  if (secondTheme && topTheme.score - secondTheme.score <= 1) {
    return {
      decisionStatus: "needs_clarification",
      recommendedTheme: null,
      recommendedPackKind: topPack?.score > 0 ? topPack.key : null,
      confidence: 0.45,
      reasonCodes: ["multiple_theme_candidates"],
      clarification: buildClarification()
    };
  }

  const confidence = Number(Math.min(0.95, 0.5 + topTheme.score * 0.08).toFixed(2));

  return {
    decisionStatus: "recommended",
    recommendedTheme: topTheme.key,
    recommendedPackKind: topPack?.score > 0 ? topPack.key : normalizedIntent.packCandidates?.[0] || null,
    confidence,
    reasonCodes: [`${topTheme.key}_signal_selected`],
    clarification: null
  };
}

module.exports = {
  arbitrateTheme
};
