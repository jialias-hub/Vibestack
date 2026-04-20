"use strict";

const { resolvePackPolicyProfile } = require("./pack-policy-resolver");

function countMatches(text, keywords) {
  return (keywords || []).reduce((count, keyword) => count + (text.includes(keyword) ? 1 : 0), 0);
}

function buildThemeScoreMap(input, profile, normalizedIntent) {
  const resolvedProfile = resolvePackPolicyProfile(profile);
  const text = String(input.rawRequest || "");
  const scoreMap = {};

  for (const theme of resolvedProfile.themes || []) {
    let score = countMatches(text, theme.keywords || []);
    if ((normalizedIntent.themeCandidates || []).includes(theme.theme)) {
      score += 2;
    }
    scoreMap[theme.theme] = score;
  }

  return scoreMap;
}

function buildPackScoreMap(input, profile, normalizedIntent) {
  const resolvedProfile = resolvePackPolicyProfile(profile);
  const text = String(input.rawRequest || "");
  const scoreMap = {};

  for (const pack of resolvedProfile.packKinds || []) {
    let score = countMatches(text, pack.supportKeywords || []);
    if ((normalizedIntent.packCandidates || []).includes(pack.packKind)) {
      score += 2;
    }
    if (Number.isFinite(normalizedIntent.durationMinutes) && pack.durationMinutes === normalizedIntent.durationMinutes) {
      score += 2;
    }

    for (const boostRule of pack.timeSignalBoosts || []) {
      const fieldValue = normalizedIntent?.timeHints?.[boostRule.field] || null;
      if (boostRule.exists === true && fieldValue) {
        score += Number(boostRule.scoreBoost || 0);
        continue;
      }
      if (boostRule.value != null && fieldValue === boostRule.value) {
        score += Number(boostRule.scoreBoost || 0);
      }
    }

    scoreMap[pack.packKind] = score;
  }

  return scoreMap;
}

module.exports = {
  buildThemeScoreMap,
  buildPackScoreMap
};
