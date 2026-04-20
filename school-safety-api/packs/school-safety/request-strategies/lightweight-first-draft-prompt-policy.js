"use strict";

const LIGHTWEIGHT_FIRST_DRAFT_PROMPT_SCHEMA_VERSION = "school_safety_lightweight_first_draft_prompt_candidate_v1";
const LIGHTWEIGHT_FIRST_DRAFT_ENV = "DISMISSAL_LIGHTWEIGHT_FIRST_DRAFT_ENABLED";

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
  const legacy = Number(resolveFrontendField(input, adaptedInput, "contentLenth"));
  if (Number.isFinite(legacy) && legacy > 0) {
    return Math.floor(legacy);
  }
  const compiled = Number(plan?.outputContract?.targetContentLength);
  return Number.isFinite(compiled) && compiled > 0 ? Math.floor(compiled) : 200;
}

function resolveLockedTitle(plan) {
  const title = normalizeText(plan?.outputContract?.titleExample);
  if (title) {
    const inner = stripBraceTitle(title);
    if (/提醒/.test(inner)) {
      return `{${inner}}`;
    }
    if (/安全/.test(inner)) {
      return `{${inner}提醒}`;
    }
    return `{${inner}安全提醒}`;
  }
  const sceneFocus = normalizeText(plan?.selectedScene?.sceneFocus || plan?.lockedTheme);
  const inner = sceneFocus || "安全";
  return /提醒/.test(inner) ? `{${inner}}` : `{${inner}提醒}`;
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

function getSchoolLightweightFirstDraftPromptPolicy() {
  return {
    dismissal_1m: {
      candidateMode: "lightweight_business_prompt",
      enabledByDefault: false,
      runtimeEnableEnv: LIGHTWEIGHT_FIRST_DRAFT_ENV,
      defaultRuntimeEnabled: false,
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
  if (plan.lockedPackKind !== "dismissal_1m") {
    return null;
  }

  const policy = getSchoolLightweightFirstDraftPromptPolicy().dismissal_1m;
  const lockedTitle = resolveLockedTitle(plan);
  const titleLabel = stripBraceTitle(lockedTitle);
  const grade = normalizeText(resolveFrontendField(input, adaptedInput, "grade"))
    || normalizeText(plan?.gradeExpressionPlan?.gradeLabel)
    || "当前年级";
  const scene = normalizeText(resolveFrontendField(input, adaptedInput, "scene"))
    || normalizeText(plan?.selectedScene?.timeWindow)
    || "放学前安全提醒";
  const appellation = normalizeText(plan?.appellation || resolveFrontendField(input, adaptedInput, "appellation"))
    || (plan.lockedAudienceMode === "parent_group" ? "各位家长" : "同学们");
  const contentLength = resolveContentLength(input, adaptedInput, plan);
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

  const promptLines = [
    `请以老师身份，对${grade}进行${scene}口头安全提醒。`,
    "",
    `当前主题：${titleLabel}`,
    `当前称呼：${appellation}`,
    `标题必须固定输出：${lockedTitle}`,
    `正文不超过${contentLength}字。`,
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
    "- 结尾用一句自然的话收束",
    "- 不要输出解释或多版本"
  ].filter(Boolean);

  return compactObject({
    schemaVersion: LIGHTWEIGHT_FIRST_DRAFT_PROMPT_SCHEMA_VERSION,
    mode: "lightweight_business_prompt_candidate",
    candidateMode: policy.candidateMode,
    source: "packs/school-safety/request-strategies/lightweight-first-draft-prompt-policy.js",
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
      lockedTitle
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
      doesNotReplaceMainlineByDefault: true
    }
  });
}

module.exports = {
  LIGHTWEIGHT_FIRST_DRAFT_ENV,
  LIGHTWEIGHT_FIRST_DRAFT_PROMPT_SCHEMA_VERSION,
  buildSchoolLightweightFirstDraftPromptCandidate,
  getSchoolLightweightFirstDraftPromptPolicy
};
