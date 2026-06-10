"use strict";

const FORBIDDEN_TIMEPOINTS = ["趁着课间", "趁着这会儿", "趁这个间隙", "趁这个机会", "借这个机会", "刚刚"];
const {
  getDismissalAudienceProfile,
  getDismissalDeliveryContract,
  getDismissalOpeningPolicy,
  getDismissalValidationContract,
  getDismissalRepairContract,
  getDismissalObligation,
  resolveDismissalContentUnitLabel,
  summarizeDismissalValidationModes
} = require("./dismissal-1m-schema-policy");
const {
  formatQuotedList,
  listOpeningPolicyPromptExamples
} = require("./opening-policy-utils");
function normalizeText(value) {
  return String(value || "").trim();
}

function formatHumanList(items = [], conjunction = "或") {
  const normalized = Array.from(new Set(
    (Array.isArray(items) ? items : [])
      .map((item) => normalizeText(item))
      .filter(Boolean)
  ));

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

function uniqueTextList(items = []) {
  return Array.from(new Set(
    (Array.isArray(items) ? items : [])
      .map((item) => normalizeText(item))
      .filter(Boolean)
  ));
}

function uniqueLineList(items = []) {
  return Array.from(new Set(
    (Array.isArray(items) ? items : [])
      .map((item) => normalizeText(item))
      .filter(Boolean)
  ));
}

function buildForbiddenOpeningFillerLine() {
  return `开头不要接${formatQuotedList(listForbiddenOpeningFillerPromptExamples())}这类空过门话。`;
}

function listForbiddenOpeningFillerPromptExamples() {
  return listOpeningPolicyPromptExamples(getDismissalOpeningPolicy());
}

function resolveThemeLabels(scenarioIds = []) {
  return Array.from(new Set(
    (Array.isArray(scenarioIds) ? scenarioIds : [])
      .map((item) => normalizeText(resolveDismissalContentUnitLabel(item) || item))
      .filter(Boolean)
  ));
}

function readDismissalSharedContext({
  selectedScenarioIds = [],
  directAddressSignals = [],
  closureSignals = [],
  hasOpeningPriority = false,
  hasWeatherOpeningPriority = false,
  hasEducationEventOpeningPriority = false
} = {}) {
  const deliveryContract = getDismissalDeliveryContract() || {};
  const validationContract = getDismissalValidationContract() || {};
  const repairContract = getDismissalRepairContract() || {};
  const themeLabels = resolveThemeLabels(selectedScenarioIds);
  return {
    themeLabels,
    isMultiTheme: themeLabels.length > 1,
    directAddressSignals: uniqueTextList(directAddressSignals),
    closureSignals: uniqueTextList(closureSignals),
    hasOpeningPriority,
    hasWeatherOpeningPriority,
    hasEducationEventOpeningPriority,
    compositionPolicy: deliveryContract.compositionPolicy || {},
    bodyPolicy: deliveryContract.bodyPolicy || {},
    validationRuleGroups: validationContract.ruleGroups || {},
    repairPolicy: repairContract.repairPolicy || {}
  };
}

function buildDismissalStructureScopeLines(context = {}) {
  if (context.isMultiTheme) {
    return [
      "结构按开头、主题段、结尾走；开头单独成段，结尾只留一句收束。",
      `主题段按 ${context.themeLabels.join("、")} 分开写；一个主题讲完再换下一个。`
    ];
  }

  return [
    "结构按开头、重点、结尾走；开头单独成段，结尾只留一句收束。",
    "单主题正文围绕同一个重点展开，不要把动作点拆散后到处穿插。"
  ];
}

function buildDismissalGradeStyleHint(gradeBand = "") {
  const audienceProfile = getDismissalAudienceProfile(gradeBand);
  const register = normalizeText(audienceProfile?.tonePolicy?.register);
  if (gradeBand === "lower_primary") {
    return [
      register ? `说法以${register}为主。` : "",
      "多用短句和日常词，允许一点节奏感和对称句。",
      "不要故意卖萌，也不要用卡通比喻、游戏画面或摊位画面包装动作。"
    ].filter(Boolean).join("");
  }

  if (gradeBand === "upper_primary") {
    return [
      register ? `说法以${register}为主。` : "",
      "动作先讲明白，可顺带一句为什么。",
      "不要写成行政通知，也不要低幼卖萌。"
    ].filter(Boolean).join("");
  }

  if (gradeBand === "middle_school") {
    return [
      register ? `说法以${register}为主。` : "",
      "先讲该怎么做和不要怎么做，再轻点风险理由或后果。",
      "不要低幼化，也不要喊口号。"
    ].filter(Boolean).join("");
  }

  if (gradeBand === "high_school") {
    return [
      register ? `说法以${register}为主。` : "",
      "强调判断和责任感。",
      "不要居高临下，也不要幼化表达。"
    ].filter(Boolean).join("");
  }

  return "说法清楚自然，重点放在马上能做到的动作上。";
}

function buildDismissalThemeFocusLine(selectedScenarioIds = []) {
  const themeLabels = resolveThemeLabels(selectedScenarioIds);
  if (themeLabels.length === 0) {
    return "";
  }
  if (themeLabels.length === 1) {
    return `这次重点讲：${themeLabels[0]}。`;
  }
  return `这次要依次讲：${themeLabels.join("、")}。`;
}

function buildDismissalOpeningStrategyLine({
  hasWeatherOpeningPriority = false,
  hasEducationEventOpeningPriority = false
} = {}) {
  if (hasEducationEventOpeningPriority && hasWeatherOpeningPriority) {
    return "开头前两句先点当天教育节点，再顺带天气或其他当前事实，然后自然转入今天讲什么。";
  }
  if (hasEducationEventOpeningPriority) {
    return "开头前两句先自然点出当天教育节点，再顺势转入今天讲什么。";
  }
  if (hasWeatherOpeningPriority) {
    return "开头前两句先自然点出当天事实；如果天气会改变动作，要把相关动作一起带出来，不要只报天气。";
  }
  return "没有当天事实时，开头直接带出今天讲什么，不要自己补天气、节点、时段或现场见闻。";
}

function buildDismissalFactBoundaryLine({
  hasOpeningPriority = false,
  hasWeatherOpeningPriority = false,
  hasEducationEventOpeningPriority = false
} = {}) {
  if (hasEducationEventOpeningPriority && hasWeatherOpeningPriority) {
    return "只使用任务书里给出的教育节点和天气事实，不要额外补现场见闻、临时时点或别的当天背景。";
  }
  if (hasOpeningPriority || hasWeatherOpeningPriority || hasEducationEventOpeningPriority) {
    return "只使用任务书里给出的当天事实，不要额外补现场见闻、临时时点或别的背景。";
  }
  return "任务书没有给当天事实时，不要自己补天气、节点、时段、现场见闻或别的背景。";
}

function buildDismissalTaskGoalText({
  audienceLabel,
  deliveryScene,
  lengthText,
  toneGuidance,
  structureGuidance,
  gradeBand,
  isGuardianMessage = false,
  hasWeatherOpeningPriority = false,
  hasEducationEventOpeningPriority = false,
  selectedScenarioIds = []
  } = {}) {
  if (isGuardianMessage) {
    return uniqueLineList([
      `你正在写一段面向${audienceLabel}的${deliveryScene}。`,
      `请写成可以直接发送的短提醒，${lengthText}。语气清楚、自然、方便家长配合，不要像通知。`,
      buildDismissalThemeFocusLine(selectedScenarioIds),
      structureGuidance,
      toneGuidance
    ]).join("\n");
  }

  const gradeStyleHint = buildDismissalGradeStyleHint(gradeBand);
  const styleHint = normalizeText(toneGuidance) || gradeStyleHint;

  return uniqueLineList([
    `你正在做一段面向${audienceLabel}的${deliveryScene}。`,
    `请写成老师当场会直接说出来的一段提醒，${lengthText}。标题单独成行；正文先用称呼开口，再自然带出今天讲什么。`,
    buildDismissalThemeFocusLine(selectedScenarioIds),
    buildDismissalOpeningStrategyLine({
      hasWeatherOpeningPriority,
      hasEducationEventOpeningPriority
    }),
    styleHint ? `${styleHint} 场景和风险关系别丢。` : "场景和风险关系别丢。"
  ]).join("\n");
}

function buildDismissalBoundaryText({
  directAddressSignals = [],
  closureSignals = [],
  hasOpeningPriority = false,
  openingLeadExamples = [],
  hasWeatherOpeningPriority = false,
  hasEducationEventOpeningPriority = false
} = {}) {
  const context = readDismissalSharedContext({
    directAddressSignals,
    closureSignals,
    hasOpeningPriority,
    hasWeatherOpeningPriority,
    hasEducationEventOpeningPriority
  });
  const openingMustLeadTopic = context.compositionPolicy.openingMustLeadTopic !== false;
  const directSignals = formatHumanList(context.directAddressSignals, "或");
  const closureSignalText = formatHumanList(context.closureSignals.slice(0, 2), "或");

  return uniqueLineList([
    directAddressSignals.length === 1
      ? `开头称呼必须使用：${directAddressSignals[0]}，不要把称呼单独断成一句。`
      : (directSignals
        ? `开头要直接称呼目标受众，可以参考：${directSignals}。`
        : "开头要直接称呼目标受众。"),
    openingMustLeadTopic
      ? "称呼后先自然带出今天讲什么；称呼后别硬断句，优先用逗号。"
      : "称呼后直接进入提醒重点，不要自己补见闻。",
    hasEducationEventOpeningPriority
      ? "如果命中了教育节点，节点内容要先落下来，再转入用户选择主题。"
      : null,
    buildDismissalFactBoundaryLine({
      hasOpeningPriority,
      hasWeatherOpeningPriority,
      hasEducationEventOpeningPriority
    }),
    buildForbiddenOpeningFillerLine(),
    closureSignalText
      ? `结尾用一句行动或求助提醒收住，例如：${closureSignalText}。`
      : "结尾用一句行动或求助提醒收住。",
    "不要扩展新主题，不要补现场见闻，也不要写成放学、离校、出了校门、回家或到家场景。"
  ]).join("\n");
}

function buildDismissalOutputText({
  maxActionCount = null,
  bracketLabelGuidance = "",
  selectedScenarioIds = [],
  outputContract = null
} = {}) {
  const context = readDismissalSharedContext({ selectedScenarioIds });
  const deliveryContract = getDismissalDeliveryContract();
  const titleWrapper = normalizeText(deliveryContract?.titlePolicy?.wrapper) || "{}";
  const multiUnitSegmentationRequired = context.compositionPolicy.multiUnitSegmentationRequired !== false;
  const crossUnitMixingDisallowed = context.compositionPolicy.crossUnitMixingDisallowed !== false;
  const themeLabels = context.themeLabels;
  const isMultiTheme = context.isMultiTheme;
  const titleExample = normalizeText(outputContract?.titleExample);
  const lines = uniqueLineList([
    titleWrapper === "{}"
      ? "标题第一行单独输出，必须用 { 和 } 包住；不要写成【】、引号、全角｛｝，也不要写成“安全提醒”这类空标题。"
      : `标题第一行单独输出，用${titleWrapper}包住。`,
    titleExample
      ? `标题语气可参考${titleExample}这类直接点题的写法。`
      : null,
    isMultiTheme
      ? `标题要能看出${themeLabels.join("、")}这几个重点，不要只写泛标题，也不要在主题后面直接挂“安全提醒”“日常提醒”或“当场提醒”这类硬后缀。`
      : (themeLabels.length === 1
        ? `标题要直接扣住${themeLabels[0]}，不要在主题后面硬挂“安全提醒”“日常提醒”“当场提醒”这类后缀，更不要写成“安全安全提醒”。`
        : "标题要直接点出这次重点，不要只写“安全提醒”“日常提醒”或“当场提醒”。"),
    "正文写成 2 到 3 个自然小段，按开头、重点、结尾推进；不要写成长通知，也不要压成口令。"
  ]);

  if (maxActionCount) {
    lines.push(
      bracketLabelGuidance
        ? "每段一个重点，先讲风险再讲动作。"
        : (maxActionCount === 1
          ? "正文围绕 1 个主要行动点自然说清楚就行。"
          : "正文围绕 1 到 2 个最要紧的动作自然展开。")
    );
  }

  if (bracketLabelGuidance) {
    lines.push(isMultiTheme
      ? "正文必须使用【具体主题】段首提示；每个【】单独起一行，下一行再写说明，不能只写空泛的【主题】。"
      : "正文必须至少有一个【】小提醒；每个【】单独起一行，下一行再写说明。");
  }

  if (isMultiTheme && multiUnitSegmentationRequired) {
    lines.push(`这次有多个主题：${themeLabels.join("、")}。一主题一段，先讲完一个再换下一个。`);
    if (crossUnitMixingDisallowed) {
      lines.push("不同主题不要混在同一句或同一小段里。");
    }
    lines.push("开场说明单独成段；主题块之间空一行，可用【主题】起段。");
    if (Array.isArray(outputContract?.multiThemePolicy?.perThemeSentenceRange)
      && outputContract.multiThemePolicy.perThemeSentenceRange.length === 2) {
      const [minSentenceCount, maxSentenceCount] = outputContract.multiThemePolicy.perThemeSentenceRange;
      if (Number.isFinite(Number(minSentenceCount)) && Number.isFinite(Number(maxSentenceCount))) {
        lines.push(`每个主题段正文尽量控制在 ${minSentenceCount} 到 ${maxSentenceCount} 句，段与段之间空一行。`);
      }
    }
  }

  lines.push(...buildDismissalStructureScopeLines(context));

  lines.push("标题和正文都不要出现“放学、离校、回家、到家”这类场景词，也不要把提醒写成离校或到家后的场景。");
  if (bracketLabelGuidance) {
    lines.push("不要把【】插在一句话正中间，也不要只放标签不写说明。");
  }
  lines.push("不要补任务书没有的新事实、数字、装备或现场细节。");
  lines.push("不要输出 JSON、Markdown、代码块或项目符号。");
  return lines.join("\n");
}

function buildDismissalDraftCheckNotes({
  selectedScenarioIds = [],
  hasOpeningPriority = false,
  hasWeatherOpeningPriority = false,
  hasEducationEventOpeningPriority = false
} = {}) {
  const context = readDismissalSharedContext({
    selectedScenarioIds,
    hasOpeningPriority,
    hasWeatherOpeningPriority,
    hasEducationEventOpeningPriority
  });
  const validationContract = getDismissalValidationContract();
  const semanticFlexibleRulesMustAcceptNaturalParaphrase = validationContract?.passPolicy?.semanticFlexibleRulesMustAcceptNaturalParaphrase === true;
  const validationModeSummary = summarizeDismissalValidationModes(selectedScenarioIds);
  const flexibleText = validationModeSummary.flexibleUnitLabels.length > 0
    ? `像${validationModeSummary.flexibleUnitLabels.join("、")}这类内容，如果已经把同一层意思明确说出来，允许自然转述。`
    : null;
  const strictUnits = [
    ...validationModeSummary.strictUnitLabels,
    ...validationModeSummary.mixedUnitLabels
  ];
  const strictText = strictUnits.length > 0
    ? `像${strictUnits.join("、")}这类内容，要把动作要求真正说全。`
    : null;
  const mixedFoodHint = selectedScenarioIds.includes("food_safety")
    ? "像食品安全这类内容，动作要求类内容要说直接；习惯类、求助类或态度类表达允许自然转述。"
    : null;
  const forbiddenOpeningFillerText = formatQuotedList(listForbiddenOpeningFillerPromptExamples());
  const openingCheckLine = hasEducationEventOpeningPriority && hasWeatherOpeningPriority
    ? `命中教育节点时，前两句先落节点内容再转入用户主题；命中天气或其他当前事实时，前两句自然点出并接上今天讲什么或相关动作；只提名字、只报背景，或接${forbiddenOpeningFillerText}这类空过门话，也判 opening_missing。`
    : (hasEducationEventOpeningPriority
      ? `命中教育节点时，前两句先落节点内容，再转入用户主题；只提节点名字，或接${forbiddenOpeningFillerText}这类空过门话，也判 opening_missing。`
      : (hasWeatherOpeningPriority
        ? `命中天气或其他当前事实时，前两句自然点出并接上今天讲什么或相关动作；只报背景，或接${forbiddenOpeningFillerText}这类空过门话，也判 opening_missing。`
        : null));
  const eventPassLine = hasEducationEventOpeningPriority
    ? "只要开头已经做到先点当天教育节点、再转回本次主题，就算通过。"
    : null;
  const actionPointCheckLine = context.isMultiTheme
    ? `多主题时，${context.themeLabels.join("、")}都要落下来；一个主题讲完再换下一个。单主题至少一个【】；多主题每个主题一个【具体主题】。缺少【】、【】没有单独起行、只有标签没说明、一句里塞多个【】、多个【】连续堆在一起，或多主题混写在同一句或同一小段里，都判 action_points_underdeveloped。`
    : "单主题至少一个【】；多主题每个主题一个【具体主题】。缺少【】、【】没有单独起行、只有标签没说明、一句里塞多个【】、多个【】连续堆在一起，都判 action_points_underdeveloped。";

  return uniqueLineList([
    "只判阻断问题。最低必须核对主干点有没有真正落进正文；允许自然转述，但动作和风险关系不能说空。",
    semanticFlexibleRulesMustAcceptNaturalParaphrase
      ? "同一层意思已经说清时，不要因为没逐字复现就判 missing_required_point。"
      : null,
    flexibleText,
    strictText,
    mixedFoodHint,
    "标题必须是 {标题}，只接受 { 和 }，不接受全角｛｝；“安全提醒”“日常提醒”“安全当场提醒”“安全安全提醒”以及“XX安全提醒”“XX当场提醒”这类硬后缀都判 title_format_invalid。",
    "开头要直接称呼并带出今天讲什么；结尾留一句行动或求助提醒。",
    eventPassLine,
    openingCheckLine,
    !hasOpeningPriority
      ? `任务书没给当天事实时，不要自己补天气、车流、时段或${formatQuotedList([...FORBIDDEN_TIMEPOINTS, "这会儿"])}这类临时背景；否则判 audience_drift。`
      : null,
    "正文出现离校或到家类场景词，或补了任务书没有的现场细节、数字、装备、身份、品牌、车型等内容，都判 audience_drift。",
    "结构只看：标题花括号、【】独立起行、主题顺序、结尾一句收束。",
    actionPointCheckLine,
    "不要把通知腔当作通过条件；明显童话化、低幼化或条文堆叠，也不过。"
  ]).join("\n");
}

function buildDismissalRepairGoalText({
  isMultiTheme = false,
  themeLabelText = "",
  hasWeatherOpeningPriority = false,
  hasEducationEventOpeningPriority = false
} = {}) {
  return uniqueLineList([
    "只修复失败点，不扩展新主题。",
    "优先定点修补，只改出问题的位置，不整篇重写。",
    "title_format_invalid：标题改成单独一行的 {标题}；必须使用 { 和 }，不要写成全角｛｝，也不要写“安全提醒”“当场提醒”这类硬后缀。",
    `opening_missing：开头修成“称呼 + 今天讲什么 + 进入动作”；如果命中了节点或天气，要在前两句自然接进去；不要只有背景或动作，也去掉${formatQuotedList(listForbiddenOpeningFillerPromptExamples())}这类空过门话。`,
    hasEducationEventOpeningPriority
      ? "如果任务书给了当天教育节点，节点内容要前置，再转入用户主题。"
      : null,
    "如果问题是 action_points_underdeveloped，把缺失的【】段首提示补出来；每个【】都要带起对应内容，不要只留标签，也不要把【】塞进句中。多主题时把空泛的【主题】改成对应的【具体主题】。",
    isMultiTheme
      ? `多主题${themeLabelText ? `（${themeLabelText}）` : ""}时，一个主题讲完再换下一个，不要混写。`
      : null,
    "audience_drift：删掉任务书没给出的场景词、临时背景、现场见闻、数字、装备、身份、品牌、车型等细节。",
    "grade_expression_weak：改得更像老师当场提醒，但不要改硬成合同句。"
  ]).join("\n");
}

function buildDismissalRepairJsonContractText({
  isMultiTheme = false,
  hasForbiddenSceneWordGuard = false
} = {}) {
  return uniqueLineList([
    "只返回一个 JSON 对象。",
    "顶层同时返回 repairedDraft 和 repairDraftCheck。",
    "repairedDraft 有 title/body；checkResult 至少有 status/issues。",
    "如果阻断点清掉了，checkResult 返回 status=\"pass\"、issues=[].",
    "不要把 JSON、字段名或包装对象写进 body。",
    "正文第一行像标题就拆到 repairedDraft.title；title 只接受 {标题}，不要用全角｛｝。",
    "repairedDraft.title 不能只是“安全提醒”“当场提醒”，也不能写成“XX安全提醒”“XX当场提醒”或“安全安全提醒”。",
    hasForbiddenSceneWordGuard
      ? "禁止保留“放学、离校、回家、到家”这类场景词。"
      : null,
    "repairedDraft.body 要保留独立起行的【】；“【小提醒】后面直接接整句”要拆成两行。",
    isMultiTheme
      ? "多主题时，不同主题分段放；每个主题都要写成【具体主题】单独一行。"
      : null,
    "如果只修标题、开头或某一个主题段，其他段原样保留；结尾只留一句收束。",
    "不要在 JSON 前后追加解释、Markdown、代码块或多余字符。"
  ]).join("\n");
}

module.exports = {
  buildDismissalTaskGoalText,
  buildDismissalBoundaryText,
  buildDismissalOutputText,
  buildDismissalDraftCheckNotes,
  buildDismissalRepairGoalText,
  buildDismissalRepairJsonContractText,
  buildSchoolDismissalWritingGoalText: buildDismissalTaskGoalText,
  buildSchoolDismissalBoundaryText: buildDismissalBoundaryText,
  buildSchoolDraftCheckAcceptanceNotes: buildDismissalDraftCheckNotes
};
