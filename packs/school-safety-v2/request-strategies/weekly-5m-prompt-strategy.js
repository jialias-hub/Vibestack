"use strict";

const {
  formatQuotedList
} = require("./opening-policy-utils");
const {
  normalizeText,
  uniqueTextList,
  readLongformSharedContract
} = require("./weekly-5m-shared-contract");
const {
  buildLongformNodeContract
} = require("./longform-node-contract");
const {
  buildCompactLongformLanguageBoundaryLine,
  buildCompactLongformLanguageRepairLine,
  buildCompactLongformLanguageMinimalPatchLine,
  buildCompactLongformDraftCheckFamilyNotes
} = require("./longform-pack-family-policy");

function uniqueLineList(items = []) {
  return uniqueTextList(items);
}

function buildPromptBlock(title = "", lines = []) {
  const normalizedTitle = normalizeText(title);
  const normalizedLines = uniqueLineList(lines).filter(Boolean);
  if (!normalizedTitle) {
    return normalizedLines.join("\n");
  }
  if (normalizedLines.length === 0) {
    return `【${normalizedTitle}】`;
  }
  return [`【${normalizedTitle}】`, ...normalizedLines].join("\n");
}

function buildRepairJsonShapeExample() {
  return '{"repairedDraft":{"title":"{标题}","body":"正文"},"repairDraftCheck":{"checkResult":{"status":"pass","issues":[],"issueCount":0,"blockingIssueCount":0,"repairInstruction":"","repairInstructionPresent":false}}}';
}

function buildTitleOnlyRepairJsonShapeExample(titleLabel = "{标题}") {
  return `{"repairedDraft":{"title":"${titleLabel}","body":"同学们，先把这次最要紧的风险看清。\\n\\n后面的正文继续保持自然分段。"},"repairDraftCheck":{"checkResult":{"status":"pass","issues":[],"issueCount":0,"blockingIssueCount":0,"repairInstruction":"","repairInstructionPresent":false}}}`;
}

function buildSingleThemeRepairJsonShapeExample(titleLabel = "{标题}") {
  return `{"repairedDraft":{"title":"${titleLabel}","body":"同学们，先把这次最要紧的风险看清。"},"repairDraftCheck":{"checkResult":{"status":"pass","issues":[],"issueCount":0,"blockingIssueCount":0,"repairInstruction":"","repairInstructionPresent":false}}}`;
}

function buildMultiThemeRepairJsonShapeExample(titleLabel = "{本周这几条安全重点}") {
  return `{"repairedDraft":{"title":"${titleLabel}","body":"同学们，先把这次最要紧的风险看清。\\n\\n【主题名】\\n正文"},"repairDraftCheck":{"checkResult":{"status":"pass","issues":[],"issueCount":0,"blockingIssueCount":0,"repairInstruction":"","repairInstructionPresent":false}}}`;
}

function formatHumanList(items = [], conjunction = "或") {
  const normalized = uniqueTextList(items);
  if (normalized.length === 0) {
    return "";
  }
  if (normalized.length === 1) {
    return normalized[0];
  }
  if (normalized.length === 2) {
    return `${normalized[0]}${conjunction}${normalized[1]}`;
  }
  return `${normalized.slice(0, -1).join("、")}${conjunction}${normalized[normalized.length - 1]}`;
}

function stripTrailingPunctuation(text = "") {
  return normalizeText(text).replace(/[。！？；，、]+$/u, "");
}

function pickCompactPromptSentence(text = "") {
  const normalized = normalizeText(text);
  if (!normalized) {
    return "";
  }
  const matched = normalized.match(/^.*?[。！？]/u);
  return normalizeText(matched ? matched[0] : normalized);
}

function pickCompactPromptSentences(text = "", maxSentenceCount = 1) {
  const normalized = normalizeText(text);
  if (!normalized) {
    return "";
  }
  const sentences = normalized.match(/[^。！？]+[。！？]?/gu) || [];
  return normalizeText(sentences.slice(0, Math.max(1, Number(maxSentenceCount) || 1)).join(""));
}

function buildThemeFocusLine(themeLabels = []) {
  if (themeLabels.length === 0) {
    return "";
  }
  if (themeLabels.length === 1) {
    return `这次重点围绕${themeLabels[0]}展开。`;
  }
  return `这次按顺序讲${themeLabels.join("、")}。`;
}

function buildHolidayCompactThemeLine(themeLabels = [], structureGuidance = "", isMultiTheme = false) {
  if (!isMultiTheme) {
    return buildThemeFocusLine(themeLabels);
  }
  const labelsText = themeLabels.length > 0 ? themeLabels.join("、") : "已选主题";
  const normalizedStructureGuidance = normalizeText(structureGuidance);
  const compactRiskLineMatch = normalizedStructureGuidance.match(/[^。！？]*每个主题先立住[^。！？]*[。！？]?/u);
  const compactRiskLine = compactRiskLineMatch
    ? normalizeText(compactRiskLineMatch[0])
    : "每个主题先立住具体风险主线，再讲动作要点。";
  return `这次按顺序讲${labelsText}。开场先收住整组主题共同的具体风险点，再分主题展开，结尾再回收成一句总收束。${compactRiskLine}`;
}

function buildHolidayTitleSpecificityLine() {
  return "标题直接落到当前时点下最该先看清的具体风险点或动作主线，至少带出 1 到 2 个已选主题里的具体场景词（比如独自在家、用火用电、路上、天气、相处、活动）；不要只摆主题名，也不要写成“几处风险”“风险关”“防线”“提醒”这类空词。";
}

function buildLongformTitleSpecificityLine({
  packKind = "weekly_5m",
  isMultiTheme = false
} = {}) {
  if (packKind === "holiday_30m") {
    return isMultiTheme
      ? "多主题时，title 要带出当前时点，再点 1 到 2 个已选主题里的具体场景词（比如独自在家、用火用电、路上、天气、相处、活动），收成整组主题共同的具体风险点或动作主线；不要只并排摆主题名，也不要写成“几处风险”“风险关”“防线”“提醒”。"
      : "单主题时，title 直接点出当前最容易出险的具体地方或最先要做的动作，不要只写“防线”“提醒”。";
  }
  return isMultiTheme
    ? "多主题时，title 要收成一句具体判断，让人一眼看出这周最容易在哪些地方出险，或最先该盯哪条动作主线；标题里至少带出 2 个已选主题里的具体场景词（比如路上、相处、用电、活动、在家、水边），不要只并排摆主题名，也不要写成“几处风险”“风险关”“防线”“提醒”。"
    : "单主题时，title 直接点出当前最容易出险的具体地方或最先要做的动作，不要只写“防线”“提醒”。";
}

function buildHolidayMultiThemeCompletenessLine(isMultiTheme = false) {
  if (!isMultiTheme) {
    return "";
  }
  return "多主题时，每个已选主题都要讲完整，不要一句带过。";
}

function buildOpeningStrategyLine({
  packKind = "weekly_5m",
  hasWeatherOpeningPriority = false,
  hasEducationEventOpeningPriority = false,
  openingLeadExamples = []
} = {}) {
  const hasPreheatLead = readLongformSharedContract({
    openingLeadExamples
  }).opening.preservePreheatRelation;
  const lines = [];

  if (hasEducationEventOpeningPriority && hasWeatherOpeningPriority) {
    lines.push(
      packKind === "holiday_30m"
        ? "开头前两句先自然带出当天日期节点，再顺带当天情况，然后马上转到当前主题或最该先守的风险。"
        : "开头前两句先落当天教育节点，再顺带当天情况，然后马上转到当前主题或最该先守的风险。"
    );
  } else if (hasEducationEventOpeningPriority) {
    lines.push(
      packKind === "holiday_30m"
        ? "开头前两句先自然带出当天日期节点，再转到当前主题或最该先守的风险。"
        : "开头前两句先自然点出当天教育节点，再转到当前主题或最该先守的风险。"
    );
  } else if (hasWeatherOpeningPriority) {
    lines.push("开头先自然带出当天情况，再转回当前主题或风险。");
  } else {
    if (packKind === "holiday_30m") {
      lines.push("开头前两句直接带出重点，不要先空转说明。");
    }
  }

  if (hasPreheatLead) {
    lines.push("任务书已给节点预热线索时，开场第一句就自然带出“节点临近、先讲这轮重点”。");
    lines.push("说法可换成“马上就是……”“快到……了”“临近……”，但别写死成同一句，也别改成“今天是……”，更不要换成另一种说明句如“今天我们来讲”。");
  }

  return lines.join("");
}

function buildLongformTitleFieldExample({
  packKind = "weekly_5m",
  themeLabels = [],
  explicitTitleExample = ""
} = {}) {
  const normalizedTitleExample = normalizeText(explicitTitleExample);
  if (normalizedTitleExample) {
    return normalizedTitleExample;
  }
  if (packKind === "holiday_30m") {
    return "{假期前，先把最容易出险的地方看清}";
  }
  return "{这周先把最容易出险的地方看清}";
}

function buildWeeklyTaskGoalText({
  packKind = "weekly_5m",
  audienceLabel = "学生",
  deliveryScene = "周五对学生讲的安全提醒",
  lengthText = "450-550 字",
  toneGuidance = "",
  structureGuidance = "",
  scenarioLabelText = "",
  maxActionCount = null,
  requiredCorePointCount = null,
  hasWeatherOpeningPriority = false,
  hasEducationEventOpeningPriority = false,
  openingLeadExamples = []
} = {}) {
  const longformContract = buildLongformNodeContract({
    packKind,
    scenarioLabelText,
    maxActionCount,
    outputContract: null,
    hasWeatherOpeningPriority,
    hasEducationEventOpeningPriority,
    openingLeadExamples
  });
  const themeLabels = longformContract.themeLabels;
  const preferredParagraphRange = Array.isArray(longformContract.preferredParagraphRange)
    ? longformContract.preferredParagraphRange
    : null;
  const promptProfile = longformContract.packPromptProfile;
  const visibleActionBudgetCount = (
    packKind === "holiday_30m"
    && !longformContract.isMultiTheme
    && Number.isFinite(Number(requiredCorePointCount))
    && Number(requiredCorePointCount) > 0
  )
    ? (
      Number.isFinite(Number(maxActionCount)) && Number(maxActionCount) > 0
        ? Math.min(Number(maxActionCount), Number(requiredCorePointCount))
        : Number(requiredCorePointCount)
    )
    : maxActionCount;
  const spokenDeliveryLabel = normalizeText(promptProfile.spokenDeliveryLabel) || "提醒";
  const useCompactTaskGoal = promptProfile.compactTaskGoal === true;
  const shouldUseSlimSingleThemeTaskGoal = (
    packKind === "weekly_5m"
    && !longformContract.isMultiTheme
  );
  const compactStructureGuidance = useCompactTaskGoal
    ? pickCompactPromptSentences(
      structureGuidance,
      packKind === "holiday_30m"
        ? (longformContract.isMultiTheme ? 2 : 1)
        : 1
    )
    : "";
  const slimWeeklyStructureGuidance = shouldUseSlimSingleThemeTaskGoal
    ? pickCompactPromptSentences(structureGuidance, 2)
    : "";
  const weeklyTaskStructureGuidance = (
    packKind === "weekly_5m" && longformContract.isMultiTheme
      ? pickCompactPromptSentence(structureGuidance)
      : normalizeText(structureGuidance)
  );
  const taskToneGuidance = (
    packKind === "weekly_5m"
      ? pickCompactPromptSentence(toneGuidance)
      : (packKind === "holiday_30m"
        ? pickCompactPromptSentence(toneGuidance)
        : normalizeText(toneGuidance))
  );
  if (packKind === "holiday_30m" && useCompactTaskGoal) {
    const holidayCompactThemeLine = buildHolidayCompactThemeLine(
      themeLabels,
      compactStructureGuidance,
      longformContract.isMultiTheme
    );
    return buildPromptBlock("任务目标", [
      `你正在做一段面向${audienceLabel}的${deliveryScene}。`,
      `请写成老师当场会直接说出来的一段${spokenDeliveryLabel}，${lengthText}。${promptProfile.openingLeadLine}`,
      holidayCompactThemeLine,
      longformContract.isMultiTheme ? null : (compactStructureGuidance || null),
      promptProfile.actionBudgetLine(visibleActionBudgetCount),
      taskToneGuidance || "语气稳、清楚，不要写成通知、周提醒或家长转发稿。"
    ]);
  }
  if (shouldUseSlimSingleThemeTaskGoal) {
    return buildPromptBlock("任务目标", [
      `你正在写一段面向${audienceLabel}的${deliveryScene}。`,
      `请写成老师当场会直接说出来的一段${spokenDeliveryLabel}，${lengthText}。`,
      promptProfile.openingLeadLine,
      Array.isArray(preferredParagraphRange)
        ? `结构按“开场 -> 重点 -> 收束”推进，控制在${preferredParagraphRange[0]}到${preferredParagraphRange[1]}段。`
        : "结构按“开场 -> 重点 -> 收束”推进。",
      buildThemeFocusLine(themeLabels),
      buildOpeningStrategyLine({
        packKind,
        hasWeatherOpeningPriority,
        hasEducationEventOpeningPriority,
        openingLeadExamples
      }),
      "每段先点风险，再接学生现在就能做到的动作。",
      slimWeeklyStructureGuidance || null,
      taskToneGuidance || "语气清楚自然，像班主任当场提醒，不要写成通知。"
    ]);
  }
  return buildPromptBlock("任务目标", [
    `你正在做一段面向${audienceLabel}的${deliveryScene}。`,
    `请写成老师当场会直接说出来的一段${spokenDeliveryLabel}，${lengthText}。${promptProfile.openingLeadLine}`,
    Array.isArray(preferredParagraphRange)
      ? `结构按“开场 -> 重点 -> 收束”推进，控制在${preferredParagraphRange[0]}到${preferredParagraphRange[1]}段。`
      : (useCompactTaskGoal ? null : "结构按“开场 -> 重点 -> 收束”推进。"),
    buildOpeningStrategyLine({
      packKind,
      hasWeatherOpeningPriority,
      hasEducationEventOpeningPriority,
      openingLeadExamples
    }),
    buildThemeFocusLine(themeLabels),
    promptProfile.actionBudgetLine(visibleActionBudgetCount),
    promptProfile.themeModeLine({ isMultiTheme: longformContract.isMultiTheme, themeLabels }),
    longformContract.structureLines.multiThemeTopicFrame || null,
    packKind === "holiday_30m" && longformContract.isMultiTheme && !compactStructureGuidance
      ? buildHolidayMultiThemeCompletenessLine(true)
      : null,
    useCompactTaskGoal
      ? (compactStructureGuidance || promptProfile.themeProgressionLine)
      : promptProfile.themeProgressionLine,
    packKind === "holiday_30m" && useCompactTaskGoal ? null : "每段先点风险，再接学生现在就能做到的动作。",
    useCompactTaskGoal ? null : weeklyTaskStructureGuidance || null,
    taskToneGuidance
      || (packKind === "holiday_30m"
        ? "语气稳、清楚，不要写成通知、周提醒或家长转发稿。"
        : "语气清楚、自然、像班主任当场提醒，不要写成通知。")
  ]);
}

function buildWeeklyBoundaryText({
  packKind = "weekly_5m",
  directAddressSignals = [],
  closureSignals = [],
  hasOpeningPriority = false,
  hasWeatherOpeningPriority = false,
  hasEducationEventOpeningPriority = false,
  openingLeadExamples = [],
  forbiddenOpeningExamples = [],
  themeForbiddenPhrases = [],
  themeToneBoundaryHint = "",
  forbiddenSceneFrameSummary = "",
  isMultiTheme = false,
  selectedScenarioIds = []
} = {}) {
  const longformContract = buildLongformNodeContract({
    packKind,
    scenarioLabelText: "",
    selectedScenarioIds,
    outputContract: {
      sectionLabelPolicy: {
        required: false
      }
    },
    hasWeatherOpeningPriority,
    hasEducationEventOpeningPriority,
    openingLeadExamples,
    themeForbiddenPhrases
  });
  const promptProfile = longformContract.packPromptProfile;
  const directSignalText = formatHumanList(directAddressSignals, "或");
  const closureSignalText = formatHumanList(
    uniqueTextList(closureSignals.slice(0, 2)).map(stripTrailingPunctuation),
    "或"
  );
  const hasPreheatLead = longformContract.opening.preservePreheatRelation;
  const hasHomeLikeTheme = longformContract.hasHomeLikeTheme;
  const neutralTimeAnchor = normalizeText(longformContract.audienceLines?.neutralTimeAnchor);
  const familyHandoffDrift = normalizeText(longformContract.audienceLines?.familyHandoffDrift);
  const useCompactBoundaryContract = promptProfile.compactBoundaryContract === true;
  const usesHolidayPreheatGuardLine = packKind === "holiday_30m" && !hasPreheatLead;
  const holidayNoPreheatGuardLine = (
    usesHolidayPreheatGuardLine
      ? "没有假期预热线索时，不要自补“马上就要放假”“再过几天就要放假”“假期里……”这类话。"
      : null
  );
  const promptThemeForbiddenExamples = (
    useCompactBoundaryContract && !hasHomeLikeTheme && themeForbiddenPhrases.length > 2
      ? uniqueTextList([themeForbiddenPhrases[0], themeForbiddenPhrases[themeForbiddenPhrases.length - 1]])
      : uniqueTextList(themeForbiddenPhrases)
  ).slice(0, 4);
  const shouldUseSlimSingleThemeBoundary = packKind === "weekly_5m" && !isMultiTheme;
  const normalizedForbiddenSceneFrameSummary = normalizeText(forbiddenSceneFrameSummary);
  const defaultSceneDriftLine = "不要把周提醒或专题提醒包装成“上学路上、放学、放学路上、离校、出了校门、回家、到家后”这类单次时点承接场景。";
  const shouldUseDefaultSceneDriftLine = !normalizedForbiddenSceneFrameSummary;
  const compactThemeToneBoundaryLine = useCompactBoundaryContract
    ? pickCompactPromptSentence(themeToneBoundaryHint)
    : normalizeText(themeToneBoundaryHint);
  if (packKind === "holiday_30m" && useCompactBoundaryContract) {
    return buildPromptBlock("写法要求", [
      directAddressSignals.length === 1
        ? `开头称呼必须使用：${directAddressSignals[0]}，后面直接接当前主题或风险。`
        : (directSignalText
          ? `开头要直接称呼目标受众，可以参考：${directSignalText}。`
          : "开头要直接称呼目标受众。"),
      hasEducationEventOpeningPriority ? "命中日期节点时，先点节点再回主题。" : null,
      hasWeatherOpeningPriority ? "当天有天气事实时，只接相关风险或动作，不写成泛天气播报。" : null,
      forbiddenOpeningExamples.length > 0
        ? `开头不要接${formatQuotedList(forbiddenOpeningExamples)}这类空过门话。`
        : null,
      promptThemeForbiddenExamples.length > 0
        ? `不要写成${formatQuotedList(promptThemeForbiddenExamples)}这类旧口径。`
        : null,
      holidayNoPreheatGuardLine,
      longformContract.structureLines.multiThemeTopicFrame || null,
      promptProfile.compactAudienceBoundaryLine || "正文只写学生动作；可写求助；天气只在相关时带一句，不写家长任务，也不写离校承接。",
      hasHomeLikeTheme
        ? "如果本次包含居家安全，直接写“独自在家时陌生人敲门先不开门，也不说自己一个人在家”；只写学生当下能做的动作，不要补成后续承接。"
        : null,
      promptProfile.boundaryGenericExpansionLine,
      "标题和正文都只用中文，不补见闻、数字、品牌或中英混写。"
    ]);
  }
  if (shouldUseSlimSingleThemeBoundary) {
    return buildPromptBlock("写法要求", [
      directAddressSignals.length === 1
        ? `开头称呼必须使用：${directAddressSignals[0]}，后面直接接主题或风险。`
        : (directSignalText
          ? `开头要直接称呼目标受众，可以参考：${directSignalText}。`
          : "开头要直接称呼目标受众。"),
      hasEducationEventOpeningPriority
        ? "命中教育节点时，节点内容先落下来，再转回用户当前选择的主题。"
        : null,
      hasWeatherOpeningPriority
        ? "命中当天情况时，把天气事实接到相关风险或动作上，不要只报背景。"
        : null,
      holidayNoPreheatGuardLine,
      forbiddenOpeningExamples.length > 0
        ? `开头不要接${formatQuotedList(forbiddenOpeningExamples.slice(0, 3))}这类空过门话。`
        : null,
      promptThemeForbiddenExamples.length > 0
        ? `不要写成${formatQuotedList(promptThemeForbiddenExamples)}这类旧口径。`
        : null,
      compactThemeToneBoundaryLine ? `文风提醒：${compactThemeToneBoundaryLine}` : null,
      neutralTimeAnchor || null,
      longformContract.structureLines.multiThemeTopicFrame || null,
      "结尾要给出可执行收束。",
      hasHomeLikeTheme
        ? `正文只写学生怎么做；${familyHandoffDrift}可以写“在家”“独自在家”，但别写“回家后”“到家后”这类离校承接。`
        : `正文只写学生怎么做；${familyHandoffDrift}也不要写成放学、离校、回家路上、到家后，更不要外扩到家里、独自在家。`,
      "标题和正文都只用中文；不要补任务书没有的现场见闻、数字、品牌型号或背景。"
    ]);
  }

  return buildPromptBlock("写法要求", [
    directAddressSignals.length === 1
      ? (useCompactBoundaryContract
        ? `开头称呼必须使用：${directAddressSignals[0]}，后面直接接主题或当前风险。`
        : `开头称呼必须使用：${directAddressSignals[0]}，不要把称呼单独断成一句。`)
      : (directSignalText
        ? `开头要直接称呼目标受众，可以参考：${directSignalText}。`
        : "开头要直接称呼目标受众。"),
    hasEducationEventOpeningPriority
      ? (useCompactBoundaryContract
        ? "命中日期节点时，节点内容先落下来，再转回用户当前选择的主题。"
        : "命中教育节点时，节点内容先落下来，再转回用户当前选择的主题。")
      : null,
    hasWeatherOpeningPriority
      ? (useCompactBoundaryContract
        ? "当天情况只点任务书里给出的天气事实，不扩写成现场画面。"
        : "命中当天情况时，要自然点出来并接上相关主题或动作，不要只报背景。")
      : null,
    hasPreheatLead && !useCompactBoundaryContract
      ? "如果任务书本身给的是节点预热，正文开场也要保留“节点临近”的关系，不能改成节点当天已到。"
      : null,
    !useCompactBoundaryContract && hasOpeningPriority
      ? "只使用任务书里已经给出的当天事实，不要外加新的当天背景。"
      : null,
    !hasOpeningPriority && !usesHolidayPreheatGuardLine
      ? promptProfile.missingOpeningPriorityGuardLine
      : null,
    holidayNoPreheatGuardLine,
    forbiddenOpeningExamples.length > 0
      ? `开头不要接${formatQuotedList(forbiddenOpeningExamples)}这类空过门话。`
      : null,
    promptThemeForbiddenExamples.length > 0
      ? `不要写成${formatQuotedList(promptThemeForbiddenExamples)}这类旧口径。`
      : null,
    compactThemeToneBoundaryLine ? `文风提醒：${compactThemeToneBoundaryLine}` : null,
    neutralTimeAnchor || null,
    promptProfile.boundaryGenericExpansionLine,
    isMultiTheme
      ? (useCompactBoundaryContract
        ? null
        : "多主题时，按已选主题逐段展开；一个主题讲完整再换下一个，不要混讲。")
      : null,
    promptProfile.boundaryStyleLine,
    promptProfile.boundaryOpeningTransitionLine,
    useCompactBoundaryContract
      ? promptProfile.boundaryClosureLine
      : (closureSignalText
      ? `结尾要给出可执行收束，例如：${closureSignalText}。`
      : (promptProfile.boundaryClosureLine || "结尾要给出可执行收束。")),
    promptProfile.compactAudienceBoundary
      ? promptProfile.compactAudienceBoundaryLine
      : `正文执行主体始终是学生；${longformContract.audienceLines.familyHandoffDrift}`,
    useCompactBoundaryContract
      ? buildCompactLongformLanguageBoundaryLine()
      : "标题和正文都只用中文表达，不夹英文单词、整句外文或中英混写说明；不要自己补现场见闻、临时背景、具体数字时长、品牌型号。",
    promptProfile.compactAudienceBoundary ? null : (shouldUseDefaultSceneDriftLine ? defaultSceneDriftLine : null),
    !useCompactBoundaryContract && hasHomeLikeTheme
      ? "如果本次包含居家安全，可以自然写“在家”“独自在家”“居家”这类正式场景词；只禁止“回家后”“到家后”“回家以后”这类离校承接写法。"
      : null,
    promptProfile.compactAudienceBoundary ? null : normalizedForbiddenSceneFrameSummary || null,
    !useCompactBoundaryContract && hasHomeLikeTheme
      ? "就算主题本身带有在家或假期场景，也只讲学生自己要做和不要做的事，不要改成家长检查清单。"
      : null
  ]);
}

function buildWeeklyOutputText({
  packKind = "weekly_5m",
  outputContract = null,
  scenarioLabelText = "",
  maxActionCount = null,
  bracketLabelGuidance = "",
  firstDraftOutputMode = "text"
} = {}) {
  const longformContract = buildLongformNodeContract({
    packKind,
    scenarioLabelText,
    outputContract,
    maxActionCount
  });
  const {
    themeLabels,
    isMultiTheme,
    titleExample
  } = longformContract;
  const {
    sectionLabelRequired,
    perThemeSentenceRange,
    prefersNaturalSingleThemeParagraphs,
    singleThemeParagraphBlockRange
  } = longformContract.segmentation;
  const promptProfile = longformContract.packPromptProfile;
  const useCompactOutputContract = promptProfile.compactOutputContract === true;

  const usesJsonSchema = normalizeText(firstDraftOutputMode) === "json_schema";
  if (packKind === "holiday_30m" && useCompactOutputContract) {
    return buildPromptBlock("输出格式", [
      isMultiTheme
        ? "多主题时，开场单独成段；开场后先空一行，再按“【主题名】\\n正文”逐段展开，主题块之间也空一行；一个主题讲完整再换下一个。标题只概括已选主题，不要直接把主题名并排后面挂“专题提醒”。"
        : "正文写成完整专题，分成开场、重点、收束。标题直接抓这次最该先看清的风险点或动作主线。"
    ]);
  }
  if (usesJsonSchema && packKind === "weekly_5m" && !isMultiTheme) {
    return buildPromptBlock("输出格式", [
      "body 只放正文，不要写字段名、包装对象、Markdown 或代码块。",
      "body 按开场、重点、收束分成自然段，不要编号。",
      Array.isArray(singleThemeParagraphBlockRange)
        ? `单主题时，不用加【】提示，但必须拆成自然小段；正文至少 ${singleThemeParagraphBlockRange[0]} 段、最多 ${singleThemeParagraphBlockRange[1]} 段，段与段之间空一行。`
        : "单主题时，不用加【】提示，但必须拆成自然小段；正文按开场、重点、收束分段，段与段之间空一行。",
      "开场段只负责带出当前主题或风险，不要把全部动作点挤进第一段。"
    ]);
  }
  if (usesJsonSchema && packKind === "weekly_5m" && isMultiTheme) {
    return buildPromptBlock("输出格式", [
      "body 只放正文，不要写字段名、包装对象、Markdown 或代码块。",
      `这次有多个已选主题：${themeLabels.join("、")}。开场单独成段；开场后先空一行，再进入第一个【主题名】。每个已选主题至少落一条，按“【主题名】\\n正文”逐段展开，主题块之间也空一行，一个主题讲完整再换下一个。`,
      "【】里直接写主题名，不要写抽象小提醒；同一主题下的多个动作点留在本主题段里展开。"
    ]);
  }
  const lines = uniqueLineList(usesJsonSchema
    ? [
        useCompactOutputContract
          ? "body 只放正文，不要写字段名、包装对象或代码块。"
          : "body 只放正文，不要写字段名、包装对象、Markdown 或代码块。",
        useCompactOutputContract ? null : "body 按开场、重点、收束分成自然段，不要编号。"
      ]
    : [
        "按普通文本输出，不写 JSON、字段名、Markdown 或代码块。",
        promptProfile.outputTitleLine({
          firstDraftOutputMode,
          titleExample,
          isMultiTheme
        }),
        useCompactOutputContract ? null : "空一行后写正文，第一行不要重复标题。",
        titleExample
          ? null
          : "标题要直接点题，不要写成泛泛的“安全提醒”。",
        useCompactOutputContract ? null : "正文按开场、重点、收束分成自然段，不要编号。"
      ]);

  if (!(usesJsonSchema && useCompactOutputContract)) {
    lines.push(promptProfile.outputThemeTitleScopeLine({ isMultiTheme }));
    lines.push(promptProfile.outputBodyModeLine({ isMultiTheme }));
  }

  if (isMultiTheme) {
    if (!useCompactOutputContract) {
      lines.push(`这次有多个已选主题：${themeLabels.join("、")}。开场单独成段。`);
    }
    if (!useCompactOutputContract && Number.isFinite(Number(maxActionCount)) && Number(maxActionCount) > 0) {
      lines.push(`每个已选主题至少落一条，其余动作点留在对应主题块里展开。`);
    }
    if (!(usesJsonSchema && useCompactOutputContract)) {
      lines.push(
        useCompactOutputContract
          ? "每个主题单独起段；【主题名】单独一行，下一行写正文。"
          : "每个主题单独空一行起段；段首先单独一行写【主题名】，下一行再展开正文。"
      );
      lines.push(
        useCompactOutputContract
          ? "【】里直接写主题名，不要写动作小标题。"
          : "【】里直接写主题名，不要写抽象小提醒。"
      );
      lines.push(useCompactOutputContract ? null : "同一主题下可以顺着讲多个动作点，不要拆成新的并列主题块。");
    }
    if (!useCompactOutputContract && Array.isArray(perThemeSentenceRange) && perThemeSentenceRange.length === 2) {
      const [minCount, maxCount] = perThemeSentenceRange;
      if (Number.isFinite(Number(minCount)) && Number.isFinite(Number(maxCount))) {
        lines.push(`每个主题段正文尽量控制在 ${minCount} 到 ${maxCount} 句。`);
      }
    }
  } else if (prefersNaturalSingleThemeParagraphs && !useCompactOutputContract) {
    lines.push("单主题时，不用加【】提示，但必须拆成自然小段，不能写成一整大段。");
    if (Array.isArray(singleThemeParagraphBlockRange)) {
      const [minBlocks, maxBlocks] = singleThemeParagraphBlockRange;
      const minMiddleBlocks = Math.max(1, minBlocks - 2);
      const maxMiddleBlocks = Math.max(minMiddleBlocks, maxBlocks - 2);
      lines.push(`单主题时，正文至少 ${minBlocks} 段、最多 ${maxBlocks} 段；默认是开场一段、${minMiddleBlocks} 到 ${maxMiddleBlocks} 个重点段、最后收束。`);
    }
    lines.push("单主题时，段与段之间空一行；开场段只负责带出当前主题或风险，不要把全部动作点挤进第一段。");
  } else if (sectionLabelRequired) {
    lines.push("如果这次要求【】提示，每个【】都要单独起一行，下一行再展开该段内容。");
  }

  if (sectionLabelRequired) {
    lines.push(
      useCompactOutputContract
        ? null
        : "正文里的【】提示属于正式结构要求，不能省略，也不能和正文写在同一行。"
    );
  }
  if (!isMultiTheme && normalizeText(bracketLabelGuidance) && sectionLabelRequired && !useCompactOutputContract) {
    lines.push(`结构提示：${normalizeText(bracketLabelGuidance)}`);
  }
  lines.push(useCompactOutputContract ? null : promptProfile.outputProgressionLine);
  return buildPromptBlock("输出格式", lines);
}

function buildWeeklyFirstDraftJsonContractText({
  packKind = "weekly_5m",
  scenarioLabelText = "",
  outputContract = null
} = {}) {
  const longformContract = buildLongformNodeContract({
    packKind,
    scenarioLabelText,
    outputContract
  });
  const { themeLabels, isMultiTheme } = longformContract;
  const { sectionLabelRequired, prefersNaturalSingleThemeParagraphs } = longformContract.segmentation;
  const promptProfile = longformContract.packPromptProfile;
  const titleFieldExample = buildLongformTitleFieldExample({
    packKind,
    themeLabels,
    explicitTitleExample: longformContract.titleExample
  });
  const jsonTitleBodyLine = promptProfile.jsonTitleBodyLine(titleFieldExample);

  if (packKind === "holiday_30m") {
    return buildPromptBlock("字段语义", [
      jsonTitleBodyLine,
      buildLongformTitleSpecificityLine({
        packKind,
        isMultiTheme
      })
    ]);
  }

  if (!isMultiTheme) {
    return buildPromptBlock("字段语义", [
      jsonTitleBodyLine,
      "单主题时，body 按开场、重点、收束分成自然段。"
    ]);
  }

  return buildPromptBlock("字段语义", [
    jsonTitleBodyLine,
    packKind === "weekly_5m" && isMultiTheme
      ? buildLongformTitleSpecificityLine({
        packKind,
        isMultiTheme
      })
      : null,
    promptProfile.jsonThemeTitleScopeLine({
      isMultiTheme,
      themeLabels,
      titleFieldExample
    }),
    packKind === "holiday_30m" && isMultiTheme
      ? "多主题时，body 先写开场；开场后先空一行，再按“【主题名】\\n正文”逐段展开，主题块之间也空一行。【】里只写主题名。"
      : promptProfile.jsonBodyModeLine({
        isMultiTheme,
        sectionLabelRequired,
        prefersNaturalSingleThemeParagraphs
      }),
    packKind === "holiday_30m" && isMultiTheme
      ? null
      : promptProfile.jsonThemeLabelLine({
        isMultiTheme,
        sectionLabelRequired
      })
  ]);
}

function buildHolidayFirstDraftJsonContractText({
  scenarioLabelText = "",
  outputContract = null
} = {}) {
  return buildWeeklyFirstDraftJsonContractText({
    packKind: "holiday_30m",
    scenarioLabelText,
    outputContract
  });
}

function buildCompactLongformRepairGoal({
  packKind = "weekly_5m",
  longformContract,
  hasWeatherOpeningPriority = false,
  hasEducationEventOpeningPriority = false
} = {}) {
  const { isMultiTheme } = longformContract;
  const {
    multiThemeCoverage,
    multiThemeTopicFrame,
    singleThemeParagraph
  } = longformContract.structureLines;
  const {
    studentExecution,
    timeAnchorDrift,
    neutralTimeAnchor,
    familyHandoffDriftRepair,
    homeLikeException,
    themeForbidden
  } = longformContract.audienceLines;

  if (packKind === "holiday_30m") {
    return uniqueLineList([
      "只执行 repairPlan 点名的问题，不自己加新问题，也不扩展新主题。",
      "未被点名但已经合规的内容尽量保留。",
      !isMultiTheme ? `标题问题只改标题，保留一个能点题的花括号标题。${buildHolidayTitleSpecificityLine()}` : null,
      !isMultiTheme ? "如果标题里并列拼了两个短标题，就收成一句，双标题收成一句。" : null,
      hasEducationEventOpeningPriority ? "开头优先保住教育节点在前、用户主题在后。" : null,
      longformContract.opening.preservePreheatRelation ? "节点预热要保住“节点临近”这层关系。" : null,
      hasWeatherOpeningPriority ? "开头把当天情况和相关动作接起来。" : null,
      "主题越界就收回当前主题主线。",
      isMultiTheme ? `多主题时，只按已选主题顺序整理：${multiThemeCoverage} ${multiThemeTopicFrame || ""}` : null,
      isMultiTheme ? `每个主题块按“【主题名】单独一行 + 下一行正文”重排；如果某个主题被挤成一句，也要补回完整主题块：先点本主题风险，再接动作要点。${multiThemeTopicFrame || ""}` : null,
      !isMultiTheme ? "单主题专题至少要拉开开场、重点、收束几层。" : null,
      !isMultiTheme ? (singleThemeParagraph || "单主题正文拆回开场、重点、收束。") : null,
      themeForbidden ? `${themeForbidden}这类越界内容直接删掉。` : null,
      homeLikeException ? `如果包含居家安全，不要误删正式居家场景：${homeLikeException}` : null,
      `正文执行主体拉回学生：${studentExecution}`,
      neutralTimeAnchor ? `错位场景统一改回中性时点：${neutralTimeAnchor}` : null,
      `求助表达只保留动作本身：${familyHandoffDriftRepair}`,
      `离校承接场景壳要去掉：${timeAnchorDrift}`,
      "如果 repairPlan 指到 opening_missing，就把那种先解释“这次要讲什么”“今天提醒什么”的句子直接删掉；不要把一种禁用开场换成另一种近义说法。",
      "如果 repairPlan 或 repairInstruction 已经点名某类禁用句，直接删掉这类句子，不要只换近义说法。",
      buildCompactLongformLanguageMinimalPatchLine(),
      "不要新增任务书没有的事实、数字、装备、身份、品牌或现场见闻。"
    ]).join("\n");
  }

  return uniqueLineList([
    "只执行 repairPlan 点名的问题，不自己加新问题，也不扩展新主题。",
    "未被点名但已经合规的内容尽量保留；如果它只是补通用风险说明，而且没有越界，就别误删。",
    !isMultiTheme
      ? `如果 repairPlan 指到标题，把并列拼接的双标题收成一句，保留一个能直接点题的花括号标题。${buildHolidayTitleSpecificityLine()}`
      : null,
    hasEducationEventOpeningPriority
      ? "如果 repairPlan 指到开头，优先保住教育节点在前、用户主题在后的顺序。"
      : null,
    longformContract.opening.preservePreheatRelation
      ? "如果这次是节点预热，修完后也要保住“节点临近”这层关系，不要改成节点当天已到。"
      : null,
    hasWeatherOpeningPriority
      ? "如果 repairPlan 指到开头，把当天情况和相关动作接起来，不要只报背景。"
      : null,
    packKind === "holiday_30m"
      ? "如果 repairPlan 指到 topic_scope_drift 或 weather_scope_drift，就把并列专题、无关天气家族和泛扩写删掉，主线收回当前主题。"
      : null,
    packKind === "holiday_30m" && longformContract.opening.preservePreheatRelation
      ? "如果 repairPlan 指到 topic_progression_weak，开头点完节点临近后，下一段就直接进入当前主题风险和动作。"
      : null,
    neutralTimeAnchor ? `统一改回中性时点表达：${neutralTimeAnchor}` : null,
    isMultiTheme
      ? `多主题时，只按已选主题顺序整理：${multiThemeCoverage} ${multiThemeTopicFrame || ""}`
      : (singleThemeParagraph || "如果单主题正文塌成一大段，就拆回开场、重点、收束这些自然段。"),
    isMultiTheme
      ? `如果 repairPlan 指到 theme_block_mixed，就把重复主题头合并成一个主题块；如果某个主题被挤成一句，也要补回完整主题块：先点本主题风险，再接动作要点。${multiThemeTopicFrame || ""}`
      : null,
    !isMultiTheme
      ? "单主题专题至少要拉开开场、重点、收束几层，不要把所有动作点重新压回第一段。"
      : null,
    `如果 repairPlan 指到执行主体错位，把正文执行主体拉回学生：${studentExecution}`,
    packKind === "holiday_30m"
      ? "如果 repairPlan 指到 audience_drift，要把同类错位句一起删掉：包括无依据假期倒计时、回家后承接、让家长回来处理、把动作拖到放假之后这几类说法。"
      : null,
    "如果 repairPlan 指到 opening_missing，就把那种先解释“这次要讲什么”“今天提醒什么”的句子直接删掉；不要把一种禁用开场换成另一种近义说法。",
    packKind === "holiday_30m"
      ? "如果 repairPlan 或 repairInstruction 已经点名某类禁用句，必须直接删掉这类句子；不要只换成“马上”“接下来”“假期里”这类近义说法继续保留。"
      : null,
    `求助表达只保留动作本身：${familyHandoffDriftRepair}`,
    `离校承接场景壳要去掉：${timeAnchorDrift}`,
    themeForbidden
      ? `${themeForbidden} 这类越界内容直接删掉。`
      : null,
    homeLikeException
      ? `如果本次包含居家安全，不要误删正式居家场景：${homeLikeException}`
      : null,
    buildCompactLongformLanguageMinimalPatchLine(),
    "不要新增任务书没有的事实、数字、装备、身份、品牌或现场见闻。"
  ]).join("\n");
}

function buildWeeklyDraftCheckNotes({
  packKind = "weekly_5m",
  scenarioLabelText = "",
  selectedScenarioIds = [],
  hasOpeningPriority = false,
  hasWeatherOpeningPriority = false,
  hasEducationEventOpeningPriority = false,
  forbiddenOpeningExamples = [],
  openingLeadExamples = [],
  themeForbiddenPhrases = [],
  outputContract = null,
  genericExpansionScopeText = "",
  genericExpansionGuardText = "",
  includeFormalNoticeRelaxation = false,
  compactAudienceBoundary = false
} = {}) {
  const longformContract = buildLongformNodeContract({
    packKind,
    scenarioLabelText,
    selectedScenarioIds,
    outputContract,
    hasWeatherOpeningPriority,
    hasEducationEventOpeningPriority,
    openingLeadExamples,
    themeForbiddenPhrases
  });
  const promptProfile = longformContract.packPromptProfile;
  const shouldUseCompactAudienceBoundary = compactAudienceBoundary || promptProfile.compactAudienceBoundary === true;
  const shouldIncludeFormalNoticeRelaxation = includeFormalNoticeRelaxation
    || Boolean(promptProfile.draftCheckNoticeToneLine);
  const { isMultiTheme } = longformContract;
  const { sectionLabelRequired } = longformContract.segmentation;
  const {
    multiThemeCoverage,
    multiThemeTopicFrame,
    multiThemeTitleScope,
    multiThemeThemeLabelScope,
    multiThemeBlockFormat,
    singleThemeNatural,
    singleThemeParagraph,
    sectionLabel
  } = longformContract.structureLines;
  const {
    studentExecution,
    timeAnchorDrift,
    familyHandoffDrift,
    homeLikeException,
    themeForbidden
  } = longformContract.audienceLines;

  if (promptProfile.compactBoundaryContract === true) {
    return buildCompactLongformDraftCheckFamilyNotes({
      packKind,
      longformContract,
      selectedScenarioIds,
      forbiddenOpeningExamples,
      themeForbiddenPhrases,
      hasWeatherOpeningPriority,
      hasEducationEventOpeningPriority,
      genericExpansionScopeText,
      genericExpansionGuardText
    });
  }

  return uniqueLineList([
    "核心点允许自然转述，但动作和风险关系不能说空；标题正文没拆开，或把 JSON/键名混进正文，直接判 fail。",
    packKind === "holiday_30m" && !isMultiTheme
      ? "单主题标题必须只写一句；如果像两个短标题硬拼在一起，也按 title_format_invalid 判 fail。"
      : null,
    hasEducationEventOpeningPriority
      ? "命中教育节点时，开头先点节点、再回本次主题就算通过。"
      : null,
    longformContract.opening.preservePreheatRelation
      ? "如果这次是节点预热，只要保住“节点临近，所以先讲这轮重点”这层关系就算通过。"
      : null,
    hasWeatherOpeningPriority
      ? "命中当天情况时，开头先点当天情况、再进主题或动作就算通过。"
      : null,
    hasWeatherOpeningPriority
      ? "命中当天情况时，如果只写天气背景、没把对应动作落下来，也按 missing_required_point 判 fail。"
      : null,
    forbiddenOpeningExamples.length > 0
      ? `不要把${formatQuotedList(forbiddenOpeningExamples)}这类空过门话当成开场通过。`
      : null,
    themeForbiddenPhrases.length > 0
      ? `如果出现${formatQuotedList(themeForbiddenPhrases.slice(0, 6))}这类当前主题已禁用的旧口径，直接按 audience_drift 判 fail。`
      : null,
    shouldIncludeFormalNoticeRelaxation
      ? promptProfile.draftCheckNoticeToneLine || "通知腔不算通过条件。"
      : null,
    themeForbidden
      ? `${themeForbidden}出现就按 audience_drift 判 fail。`
      : null,
    isMultiTheme ? `多主题时，${multiThemeCoverage} ${multiThemeTopicFrame || ""}` : null,
    isMultiTheme ? `多主题时，${multiThemeTitleScope}标题越界直接 fail。` : null,
    isMultiTheme ? `多主题时，${multiThemeThemeLabelScope}写成动作小标题也直接 fail。` : null,
    isMultiTheme && sectionLabelRequired
      ? `多主题结构固定为“开场段 + 【主题名】单独一行 + 下一行正文”。${multiThemeBlockFormat}`
      : null,
    singleThemeNatural,
    singleThemeParagraph,
    packKind === "holiday_30m" && !isMultiTheme
      ? "单主题如果只有一整段，或者开场段直接塞满全部动作点，也按 action_points_underdeveloped 判 fail。"
      : null,
    sectionLabel,
    shouldUseCompactAudienceBoundary
      ? `正文始终写学生怎么做；可以写求助老师或家长，但不能改成提醒家长继续做什么，也不能带“回家再”“到家后”这类承接。${homeLikeException ? ` ${homeLikeException}` : ""}`
      : `${studentExecution}写成家长继续做什么就判 audience_drift。`,
    shouldUseCompactAudienceBoundary ? null : `${timeAnchorDrift}出现这种场景壳就判 audience_drift。`,
    shouldUseCompactAudienceBoundary ? null : `${familyHandoffDrift}带这种时点承接也算 audience_drift。`,
    shouldUseCompactAudienceBoundary ? null : homeLikeException,
    genericExpansionScopeText
      ? `允许补${genericExpansionScopeText}来讲清风险，但不能越界。${genericExpansionGuardText || ""}`
      : null,
    isMultiTheme ? multiThemeTopicFrame : null,
    "标题或正文出现整句英文、明显外文提示语或中英混写说明，直接判 language_mixing。",
    "正文补了任务书没有的现场见闻、具体数字时长、装备品牌车型等，直接判 undeclared_specific_detail；“多停两秒”“多留三分钟”也算。"
  ]).join("\n");
}

function buildLongformRepairPlanTemplates({
  packKind = "weekly_5m",
  scenarioLabelText = "",
  selectedScenarioIds = [],
  hasWeatherOpeningPriority = false,
  hasEducationEventOpeningPriority = false,
  openingLeadExamples = [],
  themeForbiddenPhrases = [],
  outputContract = null,
  includeGradeExpressionRepair = false
} = {}) {
  const weeklyContract = buildLongformNodeContract({
    packKind,
    scenarioLabelText,
    selectedScenarioIds,
    outputContract,
    hasWeatherOpeningPriority,
    hasEducationEventOpeningPriority,
    openingLeadExamples,
    themeForbiddenPhrases
  });
  const { isMultiTheme } = weeklyContract;
  const { sectionLabelRequired } = weeklyContract.segmentation;
  const {
    multiThemeCoverage,
    multiThemeTopicFrame,
    multiThemeTitleScope,
    multiThemeThemeLabelScope,
    multiThemeBlockFormat,
    singleThemeParagraph,
    sectionLabel
  } = weeklyContract.structureLines;
  const {
    studentExecution,
    timeAnchorDrift,
    neutralTimeAnchor,
    familyHandoffDriftRepair,
    homeLikeException,
    themeForbidden
  } = weeklyContract.audienceLines;

  return [
    {
      issueType: "title_format_invalid",
      actionType: "rewrite_field",
      targetPath: "title",
      instruction: "标题改成中文花括号，并从正文里拆干净；标题只保留一句，不要把两个短标题并列拼在一起；如果只有这个问题，正文尽量不动。"
    },
    {
      issueType: "title_quality_weak",
      actionType: "rewrite_field",
      targetPath: "title",
      instruction: packKind === "holiday_30m"
        ? (isMultiTheme
          ? "把标题改成更具体、更有专题感的一句花括号标题；标题要概括整组已选主题，不要只缩成其中一个主题、一个天气点或一个空间场景，也不要把主题名并排后面挂“专题提醒”“安全提醒”。如果只有这个问题，优先只改标题，不顺手重写正文。"
          : "把标题改成更具体、更有画面感的一句花括号标题；不要只写“安全提醒”“本周安全重点”“假前安全提醒”，也不要把主题名并排后面挂“专题提醒”“安全提醒”。如果只有这个问题，优先只改标题，不顺手重写正文。")
        : "把标题改成更具体、更有画面感的一句花括号标题；不要只写“安全提醒”“本周安全重点”“假前安全提醒”这类空标题。如果只有这个问题，优先只改标题，不顺手重写正文。"
    },
    {
      issueType: "missing_required_point",
      actionType: "rewrite_segment",
      targetPath: isMultiTheme ? "body.theme_blocks" : "body.required_point",
      instruction: uniqueLineList([
        isMultiTheme
          ? `把 check 点名漏掉的主干点补回对应主题块；${multiThemeCoverage}`
          : "把 check 点名漏掉的主干点补回当前主题正文，优先补进最贴近的重点段。",
        "如果 issue 带 linkedPointId 或 repairHint，就按那条补，不要自己改写成别的要求。",
        hasWeatherOpeningPriority
          ? "如果缺的是当天情况相关点，要把对应天气动作写实，不能只把天气名词留在开头。"
          : null,
        isMultiTheme
          ? "补点时仍保持一个主题讲完整再换下一个；【】里只写主题名，不要新开无关主题。"
          : "补点时先点相关风险，再补学生动作；不要只补一个泛提醒，也不要顺手重写整稿。"
      ]).join(" ")
    },
    {
      issueType: "opening_missing",
      actionType: "rewrite_segment",
      targetPath: "body.opening",
      instruction: uniqueLineList([
        "开头改成称呼加主题引入。",
        hasEducationEventOpeningPriority ? "如果命中教育节点，先点节点，再回本次主题。" : null,
        weeklyContract.opening.preservePreheatRelation
          ? "如果这次是节点预热，保住“节点临近，所以先讲这轮重点”这层关系。"
          : null,
        hasWeatherOpeningPriority ? "如果命中当天情况，把当天情况和相关主题或动作接起来。" : null
      ]).join("")
    },
    {
      issueType: "action_points_underdeveloped",
      actionType: "restructure_body",
      targetPath: isMultiTheme ? "body.theme_blocks" : "body.structure",
      instruction: isMultiTheme && sectionLabelRequired
        ? `按“开场段 + 【主题名】单独一行 + 下一行正文”重排。${multiThemeCoverage} ${multiThemeThemeLabelScope} ${multiThemeBlockFormat.replace("留在当前主题段里。", "收回当前主题段里。")}`
        : (sectionLabelRequired
          ? sectionLabel.replace("不能夹在句子中间。", "下一行再写对应内容。")
          : `${singleThemeParagraph || "把正文拆成自然小段，别挤成一整大段。"} 开场单独一段，重点分成若干段，收束单独一段。`)
    },
    {
      issueType: "audience_drift",
      actionType: "rewrite_segment",
      targetPath: "body.audience",
      instruction: uniqueLineList([
        `把正文执行主体拉回学生：${studentExecution}`,
        themeForbidden || null,
        timeAnchorDrift ? `去掉这种离校承接场景壳：${timeAnchorDrift}` : null,
        familyHandoffDriftRepair ? `只保留求助动作本身：${familyHandoffDriftRepair}` : null,
        homeLikeException ? `如果本次包含居家安全，不要误删正式居家场景：${homeLikeException}` : null
      ]).join("；")
    },
    {
      issueType: "language_mixing",
      actionType: "rewrite_segment",
      targetPath: "body.language",
      instruction: "把整句英文、外文提示语或中英混写说明改回自然中文，不顺手补新事实。"
    },
    {
      issueType: "undeclared_specific_detail",
      actionType: "delete_and_rewrite",
      targetPath: "body.details",
      instruction: "删掉任务书没有给出的现场见闻、具体数字时长、装备品牌车型或事故画面，再用正式动作点补回表达。"
    },
    packKind === "holiday_30m"
      ? {
          issueType: "topic_scope_drift",
          actionType: "delete_and_rewrite",
          targetPath: "body.topic_scope",
          instruction: uniqueLineList([
            "删掉当前主题之外的并列专题、泛假期安全大全、额外空间词和未声明主题，只保留本次主题主线。",
            weeklyContract.opening.preservePreheatRelation
              ? "如果开头已经点到节点临近，正文第一段马上回当前主题风险和动作，不要继续铺节点背景。"
              : null
          ]).join(" ")
        }
      : null,
    packKind === "holiday_30m"
      ? {
          issueType: "weather_scope_drift",
          actionType: "delete_and_rewrite",
          targetPath: "body.weather_scope",
          instruction: "只保留当前天气信号直接相关的风险和动作；删掉其它天气家族、地震地质灾害、无关并列专题和泛假期安全扩写。"
        }
      : null,
    packKind === "holiday_30m"
      ? {
          issueType: "topic_progression_weak",
          actionType: "rewrite_segment",
          targetPath: "body.progression",
          instruction: uniqueLineList([
            "开头点完节点、预热线索或当天情况后，下一段就进入当前主题风险和动作。",
            multiThemeTopicFrame || null,
            "不要把正文写成长段背景说明、节点说明文，或同一句换说法的空推进。"
          ]).join(" ")
        }
      : null,
    isMultiTheme
      ? {
          issueType: "theme_block_mixed",
          actionType: "restructure_body",
          targetPath: "body.theme_blocks",
          instruction: `按已选主题顺序重排，一个主题讲完再换下一个。${multiThemeCoverage} ${multiThemeTopicFrame || ""} 同一主题只保留一个主题块；重复主题头合并，零碎动作收回当前主题段。`
        }
      : null,
    isMultiTheme
      ? {
          issueType: "theme_label_invalid",
          actionType: "rewrite_segment",
          targetPath: "body.theme_labels",
          instruction: `【】里直接写已选主题名。${multiThemeTitleScope} ${multiThemeThemeLabelScope}`
        }
      : null,
    includeGradeExpressionRepair
      ? {
          issueType: "grade_expression_weak",
          actionType: "rewrite_segment",
          targetPath: "body.wording",
          instruction: "把过硬、像条文摘抄的说法改成老师当场提醒式表达，但不要新增任务书之外的事实。"
        }
      : null
  ].filter(Boolean);
}

function buildWeeklyRepairPlanOutputText(options = {}) {
  const packKind = normalizeText(options?.packKind) || "weekly_5m";
  const templates = buildLongformRepairPlanTemplates(options);
  const primaryMappings = templates
    .filter((item) => [
      "missing_required_point",
      "title_format_invalid",
      "opening_missing",
      "action_points_underdeveloped",
      "audience_drift",
      "topic_scope_drift",
      "weather_scope_drift",
      "topic_progression_weak",
      "theme_block_mixed"
    ].includes(item.issueType))
    .map((item) => `${item.issueType}=>${item.targetPath}`);

  if (packKind === "holiday_30m") {
    return uniqueLineList([
      "如果判 fail，就返回 repairPlan；如果 status=pass，就不要返回 repairPlan。",
      "repairPlan.mode 固定写 targeted_patch，preserveUntouchedContent 固定写 true。",
      "repairPlan.actions 按顺序列出；一个阻断问题对应一个 action。action 只写 issueType、targetPath、instruction。",
      primaryMappings.length > 0 ? `常用映射：${primaryMappings.join("；")}。` : null
    ]).join("\n");
  }

  return uniqueLineList([
    "如果判 fail，除了 issues 之外，还要返回 repairPlan；如果 status=pass，就不要返回 repairPlan。",
    "repairPlan.mode 固定写 targeted_patch，preserveUntouchedContent 固定写 true。",
    "repairPlan.actions 按修复顺序列出；一个阻断问题对应一个 action。",
    primaryMappings.length > 0 ? `常用映射：${primaryMappings.join("；")}。` : null,
    "action 只写 issueType、targetPath、instruction，不要把 repairedDraft 提前写进 repairPlan。"
  ]).join("\n");
}

function buildWeeklyRepairGoalText({
  packKind = "weekly_5m",
  themeLabelText = "",
  selectedScenarioIds = [],
  hasWeatherOpeningPriority = false,
  hasEducationEventOpeningPriority = false,
  openingLeadExamples = [],
  themeForbiddenPhrases = [],
  outputContract = null,
  genericExpansionScopeText = "",
  genericExpansionGuardText = "",
  includeGradeExpressionRepair = false,
  planDrivenRepair = false
} = {}) {
  const weeklyContract = buildLongformNodeContract({
    packKind,
    scenarioLabelText: themeLabelText,
    selectedScenarioIds,
    outputContract,
    hasWeatherOpeningPriority,
    hasEducationEventOpeningPriority,
    openingLeadExamples,
    themeForbiddenPhrases
  });
  const { isMultiTheme } = weeklyContract;
  const { sectionLabelRequired } = weeklyContract.segmentation;
  const {
    multiThemeCoverage,
    multiThemeTopicFrame,
    multiThemeTitleScope,
    multiThemeThemeLabelScope,
    multiThemeBlockFormat,
    singleThemeNatural,
    singleThemeParagraph,
    sectionLabel,
    allowSingleThemeDropLabels
  } = weeklyContract.structureLines;
  const {
    studentExecution,
    timeAnchorDrift,
    neutralTimeAnchor,
    familyHandoffDriftRepair,
    homeLikeException,
    themeForbidden
  } = weeklyContract.audienceLines;

  if (planDrivenRepair) {
    if (weeklyContract.packPromptProfile?.compactBoundaryContract === true) {
      return buildCompactLongformRepairGoal({
        packKind,
        longformContract: weeklyContract,
        hasWeatherOpeningPriority,
        hasEducationEventOpeningPriority
      });
    }
    return uniqueLineList([
      "只执行 repairPlan 点名的问题，不自己加新问题，也不扩展新主题。",
      "未被点名但已经合规的内容尽量保留；如果它只是补通用风险说明，而且没有越界，就别误删。",
      !isMultiTheme
        ? "如果 repairPlan 指到标题，把并列拼接的双标题收成一句，保留一个能直接点题的花括号标题。"
        : null,
      hasEducationEventOpeningPriority
        ? "如果 repairPlan 指到开头，优先保住教育节点在前、用户主题在后的顺序。"
        : null,
      weeklyContract.opening.preservePreheatRelation
        ? "如果这次是节点预热，修完后也要保住“节点临近”这层关系。"
        : null,
      hasWeatherOpeningPriority
        ? "如果 repairPlan 指到开头，把当天情况和相关动作接起来，不要只报背景。"
        : null,
      packKind === "holiday_30m"
        ? "如果 repairPlan 指到 topic_scope_drift 或 weather_scope_drift，就删掉并列专题、无关天气家族和泛扩写，主线只留当前主题。"
        : null,
      packKind === "holiday_30m" && weeklyContract.opening.preservePreheatRelation
        ? "如果 repairPlan 指到 topic_progression_weak，开头点完节点临近后，下一段就直接进入当前主题风险和动作。"
        : null,
      isMultiTheme
        ? `多主题时，只按已选主题顺序整理：${multiThemeCoverage} ${multiThemeTopicFrame || ""}`
        : null,
      isMultiTheme && sectionLabelRequired
        ? "每个主题块按“【具体主题】单独一行 + 下一行正文”重排。"
        : null,
      isMultiTheme
        ? `如果 repairPlan 指到 theme_block_mixed，就把重复主题头合并；同一主题下的多个动作点收回当前主题段，不要拆成新的并列主题块。${multiThemeTopicFrame || ""}`
        : null,
      !isMultiTheme && singleThemeParagraph
        ? `如果单主题正文塌成一大段，就按这条拆开：${singleThemeParagraph}`
        : null,
      !isMultiTheme
        ? "同类动作可以并到同一个重点段，但不要重新挤回一整大段；开场和收束也不要再塞回重点段。"
        : null,
      themeForbidden
        ? `${themeForbidden}这类越界内容直接删掉，改回学生自己的动作或求助动作。`
        : null,
      homeLikeException
      ? `如果本次包含居家安全，不要误删正式居家场景：${homeLikeException}`
      : null,
    `如果 repairPlan 指到执行主体错位，把正文执行主体拉回学生：${studentExecution}`,
    neutralTimeAnchor ? `如果写成了离校、回家或在家这种错位场景，就统一改回中性时点：${neutralTimeAnchor}` : null,
    `求助表达只保留动作本身：${familyHandoffDriftRepair}`,
    `离校承接场景壳要去掉：${timeAnchorDrift}`,
      "如果 repairPlan 指到未声明细节，把“多停两秒”“多留三分钟”“抢那几秒钟”这类内容一起删掉。",
      "不要新增任务书没有的事实、数字、装备、身份、品牌或现场见闻。"
    ]).join("\n");
  }

  return uniqueLineList([
    "只修失败点，不扩展新主题；优先局部改，不整篇重写。",
    "title_format_invalid：标题补成中文花括号，并从正文里拆干净；标题只保留一句，不要把两个短标题拼在一起；如果只有这个问题，优先只改标题。",
    "opening_missing：开头修成称呼加主题引入；有节点或当天情况时，先落下来再转入主题。不要再先解释“这次要讲什么”“今天提醒什么”，也不要把一种禁用开场换成另一种近义说法。",
    hasEducationEventOpeningPriority
      ? "如果开头优先提醒是教育节点，节点内容要前置，不能只剩空开场。"
      : null,
    weeklyContract.opening.preservePreheatRelation
      ? "如果原本是节点预热，修的时候要补回“节点临近”这层关系，不要修成节点当天已到。"
      : null,
    hasWeatherOpeningPriority
      ? "如果开头优先提醒是当天情况，修的时候要把当天情况和相关动作连起来。"
      : null,
    packKind === "holiday_30m"
      ? "如果问题是 topic_scope_drift 或 weather_scope_drift，就删掉并列专题、无关天气家族和泛扩写，主线只留当前主题。"
      : null,
    packKind === "holiday_30m" && weeklyContract.opening.preservePreheatRelation
      ? "如果问题是 topic_progression_weak，就让开头点完节点临近后，下一段立刻进入当前主题风险和动作。"
      : null,
    genericExpansionScopeText
      ? `已经合规的通用扩写不要误删；如果它只是补${genericExpansionScopeText}，而且没越界，就保留。`
      : null,
    themeForbidden
      ? `${themeForbidden}修的时候直接删掉，改回学生自己的做法或求助动作。`
      : null,
    isMultiTheme ? `多主题时，${multiThemeCoverage} ${multiThemeTopicFrame || ""}` : null,
    isMultiTheme ? `如果标题越界，就改回：${multiThemeTitleScope}` : null,
    isMultiTheme ? `如果【】写成动作小标题，就改回：${multiThemeThemeLabelScope}` : null,
    isMultiTheme && sectionLabelRequired
      ? `每个主题块按“【具体主题】单独一行 + 下一行正文”重排。${multiThemeBlockFormat.replace("留在当前主题段里。", "收回当前主题段里。")}`
      : null,
    isMultiTheme
      ? `如果问题是 theme_block_mixed，就把重复主题头合并；同一主题下的动作点收回当前主题段。${multiThemeTopicFrame || ""}`
      : null,
    allowSingleThemeDropLabels,
    singleThemeParagraph
      ? `如果单主题正文塌成一大段，就按这条拆开：${singleThemeParagraph}`
      : null,
    !isMultiTheme
      ? "单主题修完后，至少要看出开场、重点、收束三层，不要把全部动作点重新挤成一坨。"
      : null,
    sectionLabel
      ? sectionLabel.replace("不能夹在句子中间。", "下一行再写对应内容。")
      : null,
    singleThemeNatural
      ? "单主题时，修完后只要自然分段清楚，就不要再补栏目腔标签。"
      : null,
    `如果问题是 audience_drift，就把正文执行主体拉回学生：${studentExecution}`,
    `如果问题来自离校承接场景，就去掉这层场景壳：${timeAnchorDrift}`,
    `如果只是想表达求助对象，保留动作本身即可：${familyHandoffDriftRepair}`,
    homeLikeException
      ? `如果本次包含居家安全，不要把居家正式场景误删掉：${homeLikeException}`
      : null,
    "如果 repairPlan 或 repairInstruction 已经点名某类禁用句，就直接删掉这类句子，不要只换近义说法继续保留。",
    buildCompactLongformLanguageRepairLine(),
    "如果问题是 undeclared_specific_detail，就删掉任务书没有给出的现场见闻、具体数字时长、装备品牌车型或事故画面；“多停两秒”“多留三分钟”也去掉。",
    includeGradeExpressionRepair
      ? "如果问题是 grade_expression_weak，就把过硬、像条文摘抄的说法改成老师当场提醒式表达，但不要新增任务书之外的事实。"
      : null
  ]).join("\n");
}

function buildWeeklyRepairPlanExecutionText({
  packKind = "weekly_5m",
  themeLabelText = "",
  selectedScenarioIds = [],
  hasWeatherOpeningPriority = false,
  hasEducationEventOpeningPriority = false,
  openingLeadExamples = [],
  themeForbiddenPhrases = [],
  outputContract = null,
  includeGradeExpressionRepair = false
} = {}) {
  const templates = buildLongformRepairPlanTemplates({
    packKind,
    scenarioLabelText: themeLabelText,
    selectedScenarioIds,
    hasWeatherOpeningPriority,
    hasEducationEventOpeningPriority,
    openingLeadExamples,
    themeForbiddenPhrases,
    outputContract,
    includeGradeExpressionRepair
  });

  const promptProfile = templates.length > 0
    ? buildLongformNodeContract({
        packKind,
        scenarioLabelText: themeLabelText,
        selectedScenarioIds,
        outputContract,
        hasWeatherOpeningPriority,
        hasEducationEventOpeningPriority,
        openingLeadExamples,
        themeForbiddenPhrases
      }).packPromptProfile
    : buildLongformNodeContract({
        packKind,
        scenarioLabelText: themeLabelText,
        selectedScenarioIds,
        outputContract,
        hasWeatherOpeningPriority,
        hasEducationEventOpeningPriority,
        openingLeadExamples,
        themeForbiddenPhrases
      }).packPromptProfile;

  if (promptProfile.compactBoundaryContract === true) {
    return uniqueLineList([
      "按 repairPlan.actions 逐项修，不要跳步，也不要自己发明新 action。",
      templates.length > 0 ? `常见映射：${templates.map((item) => `${item.issueType}=>${item.targetPath}`).join("；")}。` : null
    ]).join("\n");
  }

  return uniqueLineList([
    "按下面的 repairPlan.actions 逐项修，不要跳步，也不要自己发明新 action。",
    "同一个 action 只处理对应 targetPath，没被点名的合规内容尽量保留。",
    templates.length > 0
      ? `本次计划动作类型示例：${templates.map((item) => `${item.issueType}=>${item.targetPath}`).join("；")}。`
      : null
  ]).join("\n");
}

function buildWeeklyRepairJsonContractText({
  packKind = "weekly_5m",
  scenarioLabelText = "",
  outputContract = null
} = {}) {
  const weeklyContract = readLongformSharedContract({
    packKind,
    scenarioLabelText,
    outputContract
  });
  const { themeLabels, isMultiTheme } = weeklyContract;
  const { sectionLabelRequired } = weeklyContract.segmentation;
  const { clearPassMustEmptyIssues, mustDescribeRepairedDraft } = weeklyContract.repair;
  const titleFieldExample = buildLongformTitleFieldExample({
    packKind,
    themeLabels,
    explicitTitleExample: weeklyContract.titleExample
  });

  if (packKind === "holiday_30m") {
    return uniqueLineList([
      `只返回一个 JSON 对象：${buildRepairJsonShapeExample().replaceAll("{标题}", titleFieldExample)}。`,
      `repairedDraft.title 写成 ${titleFieldExample} 这类花括号标题；repairedDraft.body 只放修好后的正文。${buildHolidayTitleSpecificityLine()}`,
      isMultiTheme
        ? "多主题时，修完后仍按“开场段 + 【主题名】单独一行 + 下一行正文”输出；【】里只写主题名。"
        : "单主题时，修完后至少保住开场、重点、收束这些自然段，并用 \\n\\n 分开。",
      "如果已经修好，repairDraftCheck.checkResult 返回 status=\"pass\"、issues=[]；不要在 JSON 前后加解释。"
    ]).join("\n");
  }

  return uniqueLineList([
    `只返回一个 JSON 对象：${buildRepairJsonShapeExample().replaceAll("{标题}", titleFieldExample)}。`,
    `repairedDraft.title 直接写成 ${titleFieldExample} 这类花括号标题；repairedDraft.body 只放修好后的正文。`,
    !isMultiTheme ? "repairedDraft.title 只写一句，不要把两个短标题拼成并列句。" : null,
    "不要把标题、字段名、另一个 JSON 或解释文字写进 repairedDraft.body。",
    "如果 repairedDraft.body 需要分段，就用 JSON 字符串里的 \\n 或 \\n\\n；不要把真实回车直接打进对象。",
    "如果当前草稿正文第一行像标题，就拆到 repairedDraft.title，剩余内容放进 repairedDraft.body。",
    mustDescribeRepairedDraft
      ? "repairDraftCheck.checkResult 必须描述修复后的 repairedDraft，不要把修前问题原样抄回去。"
      : null,
    clearPassMustEmptyIssues
      ? "如果已经修好，checkResult 返回 status=\"pass\"、issues=[]、issueCount=0、blockingIssueCount=0、repairInstruction=\"\"、repairInstructionPresent=false；没修好再返回 fail。"
      : null,
    isMultiTheme && sectionLabelRequired
      ? "多主题时，每个主题都各自分段，并写成【主题名】单独一行。"
      : null,
    !isMultiTheme
      ? "单主题时，如果正文被压成一整段，修复后要拆成开场、重点、收束这些自然段，并用 \\n\\n 分开。"
      : null,
    "不要在 JSON 前后追加解释、Markdown、代码块或多余字符。"
  ]).join("\n");
}

module.exports = {
  buildWeeklyTaskGoalText,
  buildWeeklyBoundaryText,
  buildWeeklyOutputText,
  buildWeeklyFirstDraftJsonContractText,
  buildHolidayFirstDraftJsonContractText,
  buildWeeklyDraftCheckNotes,
  buildWeeklyRepairPlanOutputText,
  buildLongformRepairPlanTemplates,
  buildWeeklyRepairGoalText,
  buildWeeklyRepairPlanExecutionText,
  buildWeeklyRepairJsonContractText
};
