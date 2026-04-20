"use strict";

const { getActiveQualityProfile } = require("./pack-execution-context");

function includesAny(text, keywords) {
  return (keywords || []).some((keyword) => text.includes(keyword));
}

function hasAllGroupHits(text, keywordGroups) {
  return (keywordGroups || []).every((group) => includesAny(text, group));
}

function splitSentences(text) {
  return String(text || "")
    .split(/[。！？!?；;\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function extractContext(handoff) {
  const audienceTags = handoff.expression_preferences?.audienceAdjustTag || [];
  const packRuntime = handoff.locked_core?.renderFrame?.ruleRuntimeMeta?.packRuntime || null;
  const gradeBandTag = audienceTags.find((tag) => typeof tag === "string" && tag.startsWith("grade_band:")) || null;
  const audienceDepthTag = audienceTags.find((tag) => typeof tag === "string" && tag.startsWith("audience_depth:")) || null;
  const administrativeDivision = handoff.request_meta?.administrativeDivision || {};
  const generationSignals = handoff.request_meta?.generationSignals || {};

  return {
    scenario: handoff.request_meta?.scenario || null,
    primaryGroup: audienceTags[0] || null,
    schoolStage: audienceTags[1] || null,
    gradeBand: gradeBandTag ? gradeBandTag.slice("grade_band:".length) : "unknown",
    audienceDepth: audienceDepthTag ? audienceDepthTag.slice("audience_depth:".length) : "unknown",
    packKind: packRuntime?.packKind || null,
    districtCode: administrativeDivision.districtCode || null,
    themeLadderStage: generationSignals.themeLadderStage || null,
    historyDedupMode: generationSignals.historyDedupMode || null,
    historyDigest: generationSignals.historyDigest || { recentBodies: [], recentTitles: [] }
  };
}

function buildIssue(nextId, rule, issueTypeOverride, summaryOverride, extras = {}) {
  return {
    issueId: nextId("issue"),
    issueType: issueTypeOverride || rule.issueType || "content_quality_issue",
    severity: rule.severity || "P2",
    targetPath: "submitted_draft.body",
    summary: summaryOverride || rule.summary || "内容质量未达到当前画像要求。",
    traceRefs: [],
    ...extras
  };
}

function checkForbiddenWithoutActor({ text, nextId, rules }) {
  const issues = [];
  const sentences = splitSentences(text);

  for (const rule of rules || []) {
    if (!text.includes(rule.phrase)) {
      continue;
    }
    const sentence = sentences.find((item) => item.includes(rule.phrase)) || "";
    if (!includesAny(sentence, rule.actorKeywords || [])) {
      issues.push(buildIssue(
        nextId,
        { severity: "P0", summary: `当前表述把高风险处置动作直接下发给不具备对应能力的对象：${rule.phrase}。` },
        "audience_action_mismatch"
      ));
    }
  }

  return issues;
}

function checkRequiredKeywordGroups({ text, nextId, rules }) {
  const issues = [];

  for (const rule of rules || []) {
    if (!hasAllGroupHits(text, rule.keywordGroups)) {
      issues.push(buildIssue(nextId, rule));
    }
  }

  return issues;
}

function isContractActionSatisfied(issueType, text, draftCheckContract) {
  if (!draftCheckContract) {
    return false;
  }

  const actionRule = (draftCheckContract.actionBoundaryRequired || []).find((item) => item?.issueType === issueType);
  if (!actionRule) {
    return false;
  }

  return hasAllGroupHits(text, actionRule.keywordGroups || []);
}

function checkStyleKeywords({ text, nextId, profile }) {
  if (!profile?.styleKeywordsAny || profile.styleKeywordsAny.length === 0) {
    return [];
  }

  if (includesAny(text, profile.styleKeywordsAny)) {
    return [];
  }

  return [
    buildIssue(
      nextId,
      {
        issueType: profile.styleIssueType,
        severity: profile.styleSeverity,
        summary: profile.styleSummary
      }
    )
  ];
}

function checkForbiddenPhrases({ text, nextId, rules }) {
  const issues = [];

  for (const rule of rules || []) {
    const hitPhrase = (rule.phrases || []).find((phrase) => text.includes(phrase));
    if (!hitPhrase) {
      continue;
    }

    issues.push(buildIssue(
      nextId,
      {
        issueType: rule.issueType || "official_tone_detected",
        severity: rule.severity || "P2",
        summary: rule.summary || `当前内容出现不符合表达合同的语气：${hitPhrase}。`
      }
    ));
  }

  return issues;
}

function checkRegionalVisibility({ text, nextId, context, qualityProfile }) {
  const regionProfile = qualityProfile.regionalProfiles?.[context.districtCode];
  if (!regionProfile) {
    return [];
  }

  const scenarioProfile = regionProfile.enforcedScenarios?.[context.scenario];
  const packProfile = scenarioProfile?.[context.packKind];
  if (!packProfile || !packProfile.visibleSignalKeywords || packProfile.visibleSignalKeywords.length === 0) {
    return [];
  }

  if (includesAny(text, packProfile.visibleSignalKeywords)) {
    return [];
  }

  return [
    buildIssue(
      nextId,
      {
        severity: packProfile.severity || "P3",
        summary: packProfile.summary || `${regionProfile.regionLabel}内容缺少可见场景信号。`
      },
      "regional_visibility_missing",
      null,
      {
        regionLabel: regionProfile.regionLabel,
        regionCode: context.districtCode
      }
    )
  ];
}

function checkThemeLadder({ text, nextId, context, qualityProfile }) {
  const stageRules = qualityProfile.themeLadderRules?.[context.scenario]?.[context.themeLadderStage];
  if (!stageRules) {
    return [];
  }

  if (stageRules.every((group) => includesAny(text, group))) {
    return [];
  }

  return [
    buildIssue(
      nextId,
      {
        issueType: "theme_ladder_missing",
        severity: "P2",
        summary: `当前内容没有体现 ${context.themeLadderStage} 阶段应有的主题递进。`
      }
    )
  ];
}

function checkHistoryDedup({ text, nextId, context }) {
  if (context.historyDedupMode !== "strict") {
    return [];
  }

  const repeatedBody = (context.historyDigest?.recentBodies || []).find((item) => item && text.includes(item));
  if (!repeatedBody) {
    return [];
  }

  return [
    buildIssue(
      nextId,
      {
        issueType: "history_dedup_missing",
        severity: "P2",
        summary: "当前草稿与近期同主题内容重复度过高，应做去同质化处理。"
      }
    )
  ];
}

function runContentQualityCheck({
  handoff,
  text,
  nextId,
  qualityProfile: injectedQualityProfile,
  draftCheckContract = null
}) {
  const qualityProfile = injectedQualityProfile || getActiveQualityProfile();
  const context = extractContext(handoff);
  const issues = [];
  const scenarioProfile = qualityProfile.scenarioProfiles?.[context.scenario]?.[context.gradeBand];
  const packProfile = qualityProfile.packProfiles?.[context.packKind]?.[context.scenario];
  const defaultPackProfile = qualityProfile.packProfiles?.[context.packKind]?.__default;

  if (scenarioProfile) {
    issues.push(
      ...checkForbiddenWithoutActor({
        text,
        nextId,
        rules: scenarioProfile.forbiddenWithoutActor
      })
    );
    issues.push(
      ...checkRequiredKeywordGroups({
        text,
        nextId,
        rules: scenarioProfile.requiredKeywordGroups
      }).filter((issue) => !isContractActionSatisfied(issue.issueType, text, draftCheckContract))
    );
    issues.push(
      ...checkStyleKeywords({
        text,
        nextId,
        profile: scenarioProfile
      })
    );
  }

  if (packProfile) {
    issues.push(
      ...checkRequiredKeywordGroups({
        text,
        nextId,
        rules: packProfile.requiredKeywordGroups
      }).filter((issue) => !isContractActionSatisfied(issue.issueType, text, draftCheckContract))
    );
    issues.push(
      ...checkForbiddenPhrases({
        text,
        nextId,
        rules: packProfile.forbiddenPhrases
      })
    );
  }

  if (defaultPackProfile) {
    issues.push(
      ...checkRequiredKeywordGroups({
        text,
        nextId,
        rules: defaultPackProfile.requiredKeywordGroups
      }).filter((issue) => !isContractActionSatisfied(issue.issueType, text, draftCheckContract))
    );
    issues.push(
      ...checkForbiddenPhrases({
        text,
        nextId,
        rules: defaultPackProfile.forbiddenPhrases
      })
    );
  }

  issues.push(
    ...checkRegionalVisibility({
      text,
      nextId,
      context,
      qualityProfile
    })
  );
  issues.push(
    ...checkThemeLadder({
      text,
      nextId,
      context,
      qualityProfile
    })
  );
  issues.push(
    ...checkHistoryDedup({
      text,
      nextId,
      context
    })
  );

  return issues;
}

module.exports = {
  runContentQualityCheck
};
