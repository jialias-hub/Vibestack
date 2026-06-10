"use strict";

const {
  normalizeText,
  uniqueTextList
} = require("./weekly-5m-shared-contract");
const {
  formatQuotedList
} = require("./opening-policy-utils");

const LONGFORM_SCENE_SENTINELS = Object.freeze([
  "放学",
  "离校",
  "回家路上",
  "到家后"
]);

const LONGFORM_NON_HOME_SCENE_SENTINELS = Object.freeze([
  "在家的时候",
  "独自在家的时候"
]);

const LONGFORM_HOLIDAY_GENERIC_COUNTDOWN_SENTINELS = Object.freeze([
  "马上就要放长假",
  "马上就要放假",
  "就要放长假",
  "就要放假",
  "就要放假期",
  "再过几天就要放长假",
  "再过几天就要放假",
  "再过几天就要放短假",
  "再过两天就要放长假",
  "再过两天就要放假",
  "迎来假期",
  "放假之后"
]);

function usesHomeLikeTheme(selectedScenarioIds = []) {
  const normalizedScenarioIds = uniqueTextList(selectedScenarioIds);
  return normalizedScenarioIds.includes("home_safety");
}

function buildLongformConditionalForbiddenSceneFrames({
  selectedScenarioIds = []
} = {}) {
  if (usesHomeLikeTheme(selectedScenarioIds)) {
    return [];
  }
  return LONGFORM_NON_HOME_SCENE_SENTINELS.slice();
}

function buildLongformPromptFriendlyForbiddenSceneFrames({
  packKind = "",
  isLongformPack = false,
  mergedExpressionPolicy = null,
  selectedScenarioIds = []
} = {}) {
  const baseFrames = Array.isArray(mergedExpressionPolicy?.forbiddenSceneFrames)
    ? mergedExpressionPolicy.forbiddenSceneFrames
    : [];
  const conditionalFrames = buildLongformConditionalForbiddenSceneFrames({
    selectedScenarioIds
  });

  if (!isLongformPack) {
    return uniqueTextList([
      ...baseFrames,
      ...conditionalFrames,
      ...(normalizeText(packKind) === "holiday_30m" ? LONGFORM_HOLIDAY_GENERIC_COUNTDOWN_SENTINELS : [])
    ]);
  }

  return uniqueTextList([
    ...LONGFORM_SCENE_SENTINELS,
    ...conditionalFrames,
    ...(normalizeText(packKind) === "holiday_30m" ? LONGFORM_HOLIDAY_GENERIC_COUNTDOWN_SENTINELS : [])
  ]);
}

function buildCompactLongformLanguageBoundaryLine() {
  return "标题正文都只用中文常用表达；不要夹英文词、字母缩写或外文口头词，也不要自补现场见闻、具体数字或品牌型号。";
}

function buildCompactLongformLanguageRepairLine() {
  return "如果问题是 language_mixing，就把整句英文、外文提示语或中英混写说明改回自然中文；如果只是个别外文词混入，优先只改受影响的那一句。";
}

function buildCompactLongformLanguageMinimalPatchLine() {
  return "如果 repairPlan 只点到 language_mixing，就只改夹杂外文的那一句，其他段落顺序和已合规内容尽量不动。";
}

const LONGFORM_FAMILY_HANDOFF_DRIFT_PHRASES = Object.freeze([
  "等家长回来再处理",
  "找家长回来之后再处理",
  "让他等家长回来之后再来",
  "等家长回来之后再来",
  "回家再说",
  "回家以后再说",
  "到家后再说",
  "交给大人处理",
  "找老师或者家长来处理",
  "先找老师或者家长来处理",
  "家长在休息",
  "大人在休息",
  "家长不方便",
  "由家长处理",
  "找家里大人处理就好",
  "隔着门说大人不方便开门",
  "隔着门说你会转告家人",
  "你会转告家人",
  "让对方改时间再来"
]);

function buildLongformFamilyHandoffDriftBoundaryLine() {
  return "可以写“告诉老师”“告诉家长”“找爸爸妈妈说一说”这类求助句，但只保留动作本身，不写隔着门怎么解释、怎么转告家人、谁在不在、什么时候回来、大人在休息这类门外应对话术，也不要拖成家庭承接。";
}

function buildLongformFamilyHandoffDriftRepairLine() {
  return "如果问题是 family_handoff_drift，就保留求助动作本身，删掉等家长回来再处理、回家再说、交给大人处理、家长或大人在休息/不方便、隔着门怎么解释或转告家人，以及编造家里谁在不在、什么时候回来这类门外应对话术。";
}

function buildLongformFamilyHandoffDriftForbiddenPhrases() {
  return LONGFORM_FAMILY_HANDOFF_DRIFT_PHRASES.slice();
}

function buildCompactDraftCheckAxisLine(axisLabel = "", content = "") {
  const normalizedAxisLabel = normalizeText(axisLabel);
  const normalizedContent = normalizeText(content);
  if (!normalizedAxisLabel || !normalizedContent) {
    return "";
  }
  return `判定轴 ${normalizedAxisLabel}：${normalizedContent}`;
}

function buildCompactLongformDraftCheckFamilyNotes({
  packKind = "weekly_5m",
  longformContract,
  selectedScenarioIds = [],
  forbiddenOpeningExamples = [],
  themeForbiddenPhrases = [],
  hasWeatherOpeningPriority = false,
  hasEducationEventOpeningPriority = false,
  genericExpansionScopeText = "",
  genericExpansionGuardText = ""
} = {}) {
  const {
    isMultiTheme
  } = longformContract;
  const {
    multiThemeCoverage,
    multiThemeTopicFrame,
    multiThemeTitleScope,
    multiThemeThemeLabelScope,
    singleThemeParagraph
  } = longformContract.structureLines;
  const {
    homeLikeException
  } = longformContract.audienceLines;
  const normalizedScenarioIds = uniqueTextList(selectedScenarioIds);
  const isSingleTheme = !isMultiTheme;
  const isSingleWeatherTheme = isSingleTheme
    && normalizedScenarioIds.length === 1
    && normalizedScenarioIds.includes("extreme_weather_general_safety");

  const openingLeadTypes = uniqueTextList([
    hasEducationEventOpeningPriority || longformContract.opening.preservePreheatRelation
      ? "节点或预热线索"
      : null,
    hasWeatherOpeningPriority ? "当天情况" : null
  ]);
  const openingLeadLine = openingLeadTypes.length > 0
    ? `开头先点${openingLeadTypes.join("、")}，再直接回到当前主题或风险。`
    : null;
  const forbiddenOpeningLine = forbiddenOpeningExamples.length > 0
    ? `${formatQuotedList(forbiddenOpeningExamples)}这类空过门话不算开场。先解释这次要讲什么、今天提醒什么、今天为什么要讲，也都算 opening_missing。`
    : null;
  const forbiddenThemeLine = themeForbiddenPhrases.length > 0
    ? `出现${formatQuotedList(themeForbiddenPhrases.slice(0, isMultiTheme ? 2 : 4))}这类旧口径，按 audience_drift 判 fail。`
    : null;
  const scopeAxisLine = isMultiTheme
    ? buildCompactDraftCheckAxisLine("B 主题范围", uniqueTextList([
        "标题只概括已选主题，不要带入未选主题词、未声明场景词或额外空间词；标题越界直接记 title_format_invalid。",
        "如果多主题标题只缩到其中一个主题、一个天气点或一个空间场景，也按 title_quality_weak 判 fail。",
        "【】里只写主题名，不要写动作小标题；写成动作小标题直接记 theme_label_invalid。"
      ]).join(" "))
    : buildCompactDraftCheckAxisLine("B 专题范围", uniqueTextList([
        isSingleWeatherTheme
          ? "只围绕当前天气信号下的风险和动作展开，别扩到其它天气家族或无关专题。"
          : "单主题只守当前主题主线，别自然扩成并列专题、泛假期安全大全或未声明主题。",
        genericExpansionScopeText ? "允许补一点直接相关的通用场景，但不要越界。" : null
      ]).join(" "));
  const blockAxisLine = isMultiTheme
    ? buildCompactDraftCheckAxisLine("C 主题块完整度", uniqueTextList([
        "已选主题都要真正落进正文，讲完一个再换下一个。",
        "每个主题块先点风险，再给学生动作，不要只剩标签或单句概述。",
        "每个主题都写成【主题名】单独一行，下一行再写正文。",
        "同一主题别反复起【】、也别一句带过。",
        multiThemeTopicFrame
      ]).join(" "))
    : buildCompactDraftCheckAxisLine("C 段落骨架", uniqueTextList([
        "单主题正文至少拆出开场、重点、收束三层。",
        "单主题如果只有一整段，或开场段直接塞满全部动作点，也按 action_points_underdeveloped 判 fail。"
      ]).join(" "));
  const progressionAxisLine = longformContract.opening.preservePreheatRelation
    ? buildCompactDraftCheckAxisLine("D 节点推进", uniqueTextList([
        "开头点出节点临近后，下一段就要进入当前主题风险和动作。",
        multiThemeTopicFrame,
        "别把正文写成节点背景说明文。"
      ]).join(" "))
    : (hasWeatherOpeningPriority
      ? buildCompactDraftCheckAxisLine("D 开头推进", "点完当天情况后，要马上转到相关风险和动作；如果只提天气背景、没把对应动作真正落下来，也按 missing_required_point 判 fail。不要再接“借着这个状况”“借着这个天气”这类空过门解释句。")
      : null);
  const audienceAxisLine = buildCompactDraftCheckAxisLine("E 受众主体", uniqueTextList([
    "正文只写学生动作和求助，不改成家长任务；写成家长继续做什么就判 audience_drift。",
    longformContract.audienceLines.familyHandoffDrift,
    homeLikeException
  ]).join(" "));
  const deliveryAxisLine = buildCompactDraftCheckAxisLine("F 交付结构", uniqueTextList([
    packKind === "holiday_30m"
      ? "标题正文要拆开；标题如果只是主题名并列，或写成“XX专题提醒”“XX安全提醒”，也算问题。"
      : "标题正文要拆开；标题太泛或越界都算问题。",
    isSingleTheme ? "单主题标题只写一句。" : null,
    "标题正文出现英文混写，或自补见闻、数字、品牌型号，直接判 fail。",
    packKind === "holiday_30m" ? "多主题标题还要抓住整组主题共同的风险底线，不能只剩清单口吻。" : null
  ]).join(" "));
  const scopeRelaxationLine = genericExpansionScopeText
    ? `允许补${genericExpansionScopeText}，但不要越界。`
    : null;
  const blockingLine = packKind === "holiday_30m"
    ? "B、C、D、E 任一轴失败都算阻断；issues 直接写 blocksDirectPass=true。"
    : "只要还保留阻断问题，issues 每项都写 blocksDirectPass=true。";

  return uniqueTextList([
    buildCompactDraftCheckAxisLine("A 开场关系", openingLeadLine || "称呼后直接带主题，不要空转；不要先解释这次要讲什么、今天提醒什么，或换成另一种说明句。"),
    scopeAxisLine,
    blockAxisLine,
    progressionAxisLine,
    audienceAxisLine,
    deliveryAxisLine,
    blockingLine
  ]).join("\n");
}

module.exports = {
  LONGFORM_SCENE_SENTINELS,
  LONGFORM_NON_HOME_SCENE_SENTINELS,
  LONGFORM_FAMILY_HANDOFF_DRIFT_PHRASES,
  buildLongformConditionalForbiddenSceneFrames,
  buildLongformPromptFriendlyForbiddenSceneFrames,
  buildCompactLongformLanguageBoundaryLine,
  buildCompactLongformLanguageRepairLine,
  buildCompactLongformLanguageMinimalPatchLine,
  buildLongformFamilyHandoffDriftBoundaryLine,
  buildLongformFamilyHandoffDriftRepairLine,
  buildLongformFamilyHandoffDriftForbiddenPhrases,
  buildCompactLongformDraftCheckFamilyNotes
};
