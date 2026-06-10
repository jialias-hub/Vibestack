"use strict";

const expressionContract = require("../profiles/school-safety-1530-expression-contract-v1.json");
const { getSchoolPackKindSharedConfigMap } = require("./packkind-shared-config");

const LIGHTWEIGHT_FIRST_DRAFT_PROMPT_SCHEMA_VERSION = "school_safety_lightweight_first_draft_prompt_candidate_v1";
const LIGHTWEIGHT_FIRST_DRAFT_ENV = "SCHOOL_SAFETY_LIGHTWEIGHT_FIRST_DRAFT_ENABLED";
const PACKKIND_SHARED_CONFIG_MAP = getSchoolPackKindSharedConfigMap();

const THEME_LABEL_BY_ID = {
  traffic_safety: "交通安全",
  anti_drowning: "防溺水",
  food_safety: "食品安全",
  fire_emergency_safety: "消防安全",
  anti_drug_safety: "禁毒安全",
  anti_bullying: "防欺凌",
  home_safety: "居家安全",
  network_safety: "网络安全",
  national_security: "国家安全",
  mental_health: "心理安全",
  extreme_weather_general_safety: "极端天气安全",
  holiday_travel_safety: "假期出行安全",
  activity_sports_safety: "课间体育与活动安全"
};

function isObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeText(value) {
  return String(value || "").trim();
}

function compactObject(value) {
  return Object.fromEntries(
    Object.entries(value || {}).filter(([, item]) => {
      if (item === null || item === undefined) {
        return false;
      }
      if (Array.isArray(item)) {
        return item.length > 0;
      }
      if (typeof item === "string") {
        return item.length > 0;
      }
      if (typeof item === "object") {
        return Object.keys(item).length > 0;
      }
      return true;
    })
  );
}

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function stripBraceTitle(value) {
  return normalizeText(value).replace(/^\{/, "").replace(/\}$/, "");
}

function hasChineseText(value) {
  return /[\u4e00-\u9fff]/.test(normalizeText(value));
}

function looksLikeRawThemeCodeTitle(value) {
  const text = stripBraceTitle(value);
  return Boolean(text) && (/_/.test(text) || (!hasChineseText(text) && /[A-Za-z]/.test(text)));
}

function resolveThemeSelection(themeId, sceneFocus) {
  const themeKey = normalizeText(themeId);
  const themeLabel = normalizeText(THEME_LABEL_BY_ID[themeKey] || sceneFocus || themeKey);
  return {
    themeId: themeKey || null,
    themeLabel: themeLabel || null
  };
}

function resolveFrontendField(input, adaptedInput, key) {
  if (adaptedInput?.frontendPromptFields?.[key] != null) {
    return adaptedInput.frontendPromptFields[key];
  }
  if (input?.frontendPromptFields?.[key] != null) {
    return input.frontendPromptFields[key];
  }
  if (input?.packInput?.school?.[key] != null) {
    return input.packInput.school[key];
  }
  if (input?.[key] != null) {
    return input[key];
  }
  return null;
}

function resolveContentLength(input, adaptedInput, plan) {
  const direct = Number(resolveFrontendField(input, adaptedInput, "contentLength"));
  if (Number.isFinite(direct) && direct > 0) {
    return Math.floor(direct);
  }
  const frontendSpellingValue = Number(resolveFrontendField(input, adaptedInput, "contentLenth"));
  if (Number.isFinite(frontendSpellingValue) && frontendSpellingValue > 0) {
    return Math.floor(frontendSpellingValue);
  }
  const compiled = Number(plan?.outputContract?.targetContentLength);
  if (Number.isFinite(compiled) && compiled > 0) {
    return Math.floor(compiled);
  }
  const packKindDefault = Number(PACKKIND_SHARED_CONFIG_MAP?.[plan?.lockedPackKind]?.defaultContentLength);
  return Number.isFinite(packKindDefault) && packKindDefault > 0 ? Math.floor(packKindDefault) : 200;
}

function resolveLockedTitle(plan) {
  const titleCandidates = Array.isArray(plan?.outputContract?.titleExamples)
    ? plan.outputContract.titleExamples.map((item) => normalizeText(item)).filter(Boolean)
    : [];
  const title = normalizeText(titleCandidates[0] || plan?.outputContract?.titleExample);
  const resolvedThemeLabel = normalizeText(
    resolveThemeSelection(plan?.lockedTheme, plan?.selectedScene?.sceneFocus)?.themeLabel
    || plan?.selectedScene?.sceneFocus
    || plan?.lockedTheme
  );
  if (title) {
    if (/^\{.+\}$/u.test(title)) {
      return title;
    }
    const rawInner = stripBraceTitle(title);
    const inner = looksLikeRawThemeCodeTitle(rawInner) && resolvedThemeLabel ? resolvedThemeLabel : rawInner;
    if (/提醒/.test(inner)) {
      return `{${inner}}`;
    }
    if (/安全/.test(inner)) {
      return `{${inner}提醒}`;
    }
    return `{${inner}安全提醒}`;
  }
  const sceneFocus = resolvedThemeLabel || normalizeText(plan?.selectedScene?.sceneFocus || plan?.lockedTheme);
  const inner = sceneFocus || "安全";
  return /提醒/.test(inner) ? `{${inner}}` : `{${inner}提醒}`;
}

function resolveTitleInstruction(plan) {
  const titleExample = normalizeText(plan?.outputContract?.titleExample);
  if (!titleExample) {
    return null;
  }
  return `标题只把${titleExample}当语气参考；自己重写成一句完整题眼，不要逐字照抄，也不要写成“安全提醒”“专题提醒”这类栏目名。`;
}

function actionPointToSummary(point) {
  if (!isObject(point)) {
    return null;
  }
  const compiledExpression = normalizeText(
    point.oralRenderingHint
    || point.coreMeaning
    || point.expression
  );
  if (!compiledExpression) {
    return null;
  }
  return compactObject({
    pointId: normalizeText(point.pointId) || null,
    coreMeaning: normalizeText(point.coreMeaning) || compiledExpression,
    oralRenderingHint: normalizeText(point.oralRenderingHint) || null,
    sceneRole: normalizeText(point.sceneRole) || null,
    sceneFit: Array.isArray(point.sceneFit) ? point.sceneFit.slice(0, 4) : [],
    compiledExpression
  });
}

function collectActionPointSummaries(plan) {
  return [
    ...(Array.isArray(plan?.selectedActionPoints) ? plan.selectedActionPoints : []),
    ...(Array.isArray(plan?.weatherActionPoints) ? plan.weatherActionPoints : []),
    ...(Array.isArray(plan?.localityActionPoints) ? plan.localityActionPoints : [])
  ]
    .map((item) => actionPointToSummary(item))
    .filter(Boolean);
}

function buildActionPointLines(actionPointSummaries) {
  return actionPointSummaries
    .map((item, index) => `${index + 1}. ${item.oralRenderingHint || item.coreMeaning || item.compiledExpression}`)
    .filter(Boolean);
}

function buildStylePlanLines(plan) {
  const promptPolicy = getSchoolLightweightFirstDraftPromptPolicy()?.[plan?.lockedPackKind] || null;
  const expressionEntry = expressionContract?.contracts?.[plan?.lockedPackKind] || {};
  const gradePlan = isObject(plan?.gradeOralStylePlan) ? plan.gradeOralStylePlan : null;
  const openingPlan = isObject(plan?.sceneOpeningPlan) ? plan.sceneOpeningPlan : null;
  const fusionPlan = isObject(plan?.actionFusionPlan) ? plan.actionFusionPlan : plan?.actionPointFusionPlan;
  const weatherFactSummary = isObject(plan?.weatherFactSummary) ? plan.weatherFactSummary : null;
  const lines = [];

  if (gradePlan) {
    lines.push(`学段表达策略：${[
      gradePlan.gradeBand ? `gradeBand=${gradePlan.gradeBand}` : null,
      gradePlan.oralTone ? `oralTone=${gradePlan.oralTone}` : null,
      gradePlan.sentenceRhythm ? `sentenceRhythm=${gradePlan.sentenceRhythm}` : null
    ].filter(Boolean).join("；")}`);
  }
  if (openingPlan) {
    lines.push(`开场策略：openingType=${openingPlan.openingType || "scene_first"}；triggerSource=${openingPlan.triggerSource || "default_scene"}`);
    if (Array.isArray(openingPlan.sceneFactsAllowed) && openingPlan.sceneFactsAllowed.length > 0) {
      lines.push(`只能使用这些开场场景事实：${openingPlan.sceneFactsAllowed.slice(0, 5).join("、")}`);
    }
  }
  if (promptPolicy?.packKindGoal) {
    lines.push(`本次表达目标：${promptPolicy.packKindGoal}`);
  }
  if (expressionEntry?.voice?.styleGoalByAudienceMode?.[plan?.lockedAudienceMode] || expressionEntry?.voice?.styleGoal) {
    lines.push(`文风目标：${expressionEntry?.voice?.styleGoalByAudienceMode?.[plan?.lockedAudienceMode] || expressionEntry?.voice?.styleGoal}`);
  }
  if (Array.isArray(expressionEntry?.structure) && expressionEntry.structure.length > 0) {
    lines.push(`结构提示：${expressionEntry.structure.join("、")}`);
  }
  if (weatherFactSummary?.condition) {
    lines.push(`已核验天气事实：condition=${weatherFactSummary.condition}${weatherFactSummary.regionScope ? `；region=${weatherFactSummary.regionScope}` : ""}`);
  }
  if (fusionPlan) {
    lines.push("动作融合策略：允许自然改写和合并相近动作，但必须覆盖核心语义，不要写成清单。");
  }
  if (normalizeText(plan?.themeStyleDetails?.toneBoundaryHint)) {
    lines.push(`文风提醒：${normalizeText(plan.themeStyleDetails.toneBoundaryHint)}`);
  }

  return lines;
}

function getSchoolLightweightFirstDraftPromptPolicy() {
  return {
    dismissal_1m: {
      candidateMode: "lightweight_business_prompt",
      enabledByDefault: false,
      runtimeEnableEnv: LIGHTWEIGHT_FIRST_DRAFT_ENV,
      defaultRuntimeEnabled: false,
      packKindGoal: "写成老师当场说得出口的短提醒，先把眼前最要紧的风险说出来，再落到孩子马上能做的动作。",
      sceneFallbackLabel: "路上安全提醒",
      reservedPolishPath: {
        enabledByDefault: false,
        realtimeDraftModelRole: "character_realtime_first_draft",
        asyncQualityPolishModelRole: "deepseek_quality_polish_candidate",
        defaultRuntimeEnabled: false
      }
    },
    weekly_5m: {
      candidateMode: "lightweight_business_prompt",
      enabledByDefault: false,
      runtimeEnableEnv: LIGHTWEIGHT_FIRST_DRAFT_ENV,
      defaultRuntimeEnabled: false,
      packKindGoal: "先自然带出这周最该记住的重点，再按 5 条左右逐条展开；若正式主题超过 5 个，就按实际主题数写，每条都讲清风险和正确做法。",
      sceneFallbackLabel: "每周安全提醒",
      reservedPolishPath: {
        enabledByDefault: false,
        realtimeDraftModelRole: "character_realtime_first_draft",
        asyncQualityPolishModelRole: "deepseek_quality_polish_candidate",
        defaultRuntimeEnabled: false
      }
    },
    holiday_30m: {
      candidateMode: "lightweight_business_prompt",
      enabledByDefault: false,
      runtimeEnableEnv: LIGHTWEIGHT_FIRST_DRAFT_ENV,
      defaultRuntimeEnabled: false,
      packKindGoal: "先立起假前风险锚点，再按模块展开，把为什么、怎么做、遇到情况先做什么讲清楚；整篇要像完整专题宣讲，不要写成加长版每周重点提醒。",
      sceneFallbackLabel: "假前安全提醒",
      reservedPolishPath: {
        enabledByDefault: false,
        realtimeDraftModelRole: "character_realtime_first_draft",
        asyncQualityPolishModelRole: "deepseek_quality_polish_candidate",
        defaultRuntimeEnabled: false
      }
    }
  };
}

function buildSchoolLightweightFirstDraftPromptCandidate({
  compiledGenerationTaskPlan,
  input,
  adaptedInput
} = {}) {
  const plan = compiledGenerationTaskPlan || {};
  const promptPolicyMap = getSchoolLightweightFirstDraftPromptPolicy();
  if (!promptPolicyMap?.[plan.lockedPackKind]) {
    return null;
  }

  const policy = promptPolicyMap[plan.lockedPackKind];
  const lockedTitle = resolveLockedTitle(plan);
  const titleLabel = stripBraceTitle(lockedTitle);
  const grade = normalizeText(resolveFrontendField(input, adaptedInput, "grade"))
    || normalizeText(plan?.gradeExpressionPlan?.gradeLabel)
    || "当前年级";
  const scene = normalizeText(resolveFrontendField(input, adaptedInput, "scene"))
    || normalizeText(plan?.selectedScene?.timeWindow)
    || policy.sceneFallbackLabel
    || "安全提醒";
  const appellation = normalizeText(plan?.appellation || resolveFrontendField(input, adaptedInput, "appellation"))
    || (plan.lockedAudienceMode === "parent_group" ? "各位家长" : "同学们");
  const contentLength = resolveContentLength(input, adaptedInput, plan);
  const titleInstruction = resolveTitleInstruction(plan);
  const actionPointSummaries = collectActionPointSummaries(plan);
  const actionPointLines = buildActionPointLines(actionPointSummaries);
  const weatherOrLocalityPoints = actionPointSummaries
    .filter((item) => /weather|locality|route_risk|水边|积水|低洼|天气/.test([
      item.pointId,
      item.sceneRole,
      item.coreMeaning,
      item.oralRenderingHint
    ].join(" ")))
    .map((item) => item.oralRenderingHint || item.coreMeaning || item.compiledExpression)
    .filter(Boolean);
  const stylePlanLines = buildStylePlanLines(plan);

  const promptLines = [
    `请以老师身份，对${grade}做一段${scene}。`,
    "",
    `当前主题：${titleLabel}`,
    `当前称呼：${appellation}`,
    `标题必须固定输出：${lockedTitle}`,
    titleInstruction ? titleInstruction : null,
    `正文不超过${contentLength}字。`,
    policy.packKindGoal ? `写作重点：${policy.packKindGoal}` : null,
    weatherOrLocalityPoints.length > 0 ? "如果命中了当天事实，正文开头第一句先顺着点出来，不要拖到后面。" : null,
    stylePlanLines.length > 0 ? "" : null,
    ...stylePlanLines,
    "",
    "请自然覆盖以下已编译要点，不要逐条照抄：",
    ...actionPointLines,
    weatherOrLocalityPoints.length > 0 ? "" : null,
    weatherOrLocalityPoints.length > 0 ? "如果有天气或属地要点，只能按下面内容自然融入：" : null,
    ...weatherOrLocalityPoints.map((item) => `- ${item}`),
    "",
    "要求：",
    `- 第一行必须原样输出：${lockedTitle}`,
    "- 第二行开始正文",
    "- 正文不要出现日期，除非当前主题就是节日或纪念日",
    "- 不要写“总结：”“备注：”“字数：”",
    "- 不要出现具体新闻事件、事故细节或未编译的事实",
    "- 不要新增未编译的安全主题或动作点",
    `- 只写适合${grade}的内容`,
    `- 以${appellation}为称呼`,
    "- 结尾用一句自然的话收束，但不要总重复同一种结尾模板",
    "- 不要输出解释或多版本"
  ].filter(Boolean);

  return compactObject({
    schemaVersion: LIGHTWEIGHT_FIRST_DRAFT_PROMPT_SCHEMA_VERSION,
    mode: "lightweight_business_prompt_candidate",
    candidateMode: policy.candidateMode,
    source: "packs/school-safety-v2/request-strategies/lightweight-first-draft-prompt-policy.js",
    enabledByDefault: policy.enabledByDefault,
    runtimeEnableEnv: policy.runtimeEnableEnv,
    reservedPolishPath: policy.reservedPolishPath,
    lockedTitle,
    packKind: plan.lockedPackKind,
    audienceMode: plan.lockedAudienceMode,
    prompt: promptLines.join("\n"),
    promptLength: promptLines.join("\n").length,
    fields: compactObject({
      grade,
      scene,
      theme: titleLabel,
      contentLength,
      appellation,
      lockedTitle,
      gradeBand: plan?.gradeOralStylePlan?.gradeBand || plan?.gradeExpressionPlan?.gradeBand || null,
      openingType: plan?.sceneOpeningPlan?.openingType || null
    }),
    guardrails: {
      noDateForNonHoliday: true,
      forbiddenMetaMarkers: ["总结：", "备注：", "字数：", "总结:", "备注:", "字数:"],
      noUncompiledFacts: true,
      noUncompiledThemesOrActions: true
    },
    actionPointSummaries,
    compiledActionPointIds: unique(actionPointSummaries.map((item) => item.pointId)),
    promptConstructionPolicy: {
      usesCompiledActionPointsOnly: true,
      excludesCanonicalExpression: true,
      doesNotReplaceMainlineByDefault: true,
      usesGradeOralStylePlan: Boolean(plan?.gradeOralStylePlan),
      usesSceneOpeningPlan: Boolean(plan?.sceneOpeningPlan)
    }
  });
}

module.exports = {
  LIGHTWEIGHT_FIRST_DRAFT_ENV,
  LIGHTWEIGHT_FIRST_DRAFT_PROMPT_SCHEMA_VERSION,
  buildSchoolLightweightFirstDraftPromptCandidate,
  getSchoolLightweightFirstDraftPromptPolicy
};
