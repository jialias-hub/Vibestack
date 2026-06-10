"use strict";

const {
  normalizeText,
  readLongformSharedContract,
  uniqueTextList
} = require("./weekly-5m-shared-contract");
const {
  buildLongformFamilyHandoffDriftBoundaryLine,
  buildLongformFamilyHandoffDriftRepairLine
} = require("./longform-pack-family-policy");

const LONGFORM_PACK_PROMPT_PROFILE = {
  weekly_5m: Object.freeze({
    spokenDeliveryLabel: "提醒",
    openingLeadLine: "正文先用称呼开口，前两句直接带出这轮重点，再进入当前主题、风险或动作。",
    deliveryIdentityLine: "这是周五面对学生当场讲的一段周提醒，不写成通知或家长转发稿。",
    missingOpeningPriorityGuardLine: null,
    compactTaskGoal: false,
    compactOutputContract: false,
    compactBoundaryContract: false,
    actionPointUnit: "重点动作",
    actionBudgetLine(maxActionCount) {
      return null;
    },
    themeModeLine({ isMultiTheme }) {
      return null;
    },
    themeProgressionLine: null,
    boundaryStyleLine: null,
    boundaryOpeningTransitionLine: null,
    boundaryGenericExpansionLine: null,
    boundaryClosureLine: null,
    compactAudienceBoundaryLine: null,
    outputTitleLine({
      firstDraftOutputMode,
      titleExample,
      isMultiTheme
    }) {
      return normalizeText(firstDraftOutputMode) === "json_schema"
        ? null
        : `第一行只写一个带中文花括号的标题，例如 ${titleExample || "{这周先把最容易出险的地方看清}"}；花括号 { 和 } 必须真的出现在第一行。`;
    },
    outputThemeTitleScopeLine() {
      return null;
    },
    outputBodyModeLine() {
      return null;
    },
    outputProgressionLine: null,
    jsonTitleSuffix: "风险看清",
    jsonContractIntroLine(titleFieldExample) {
      return "字段只分 title 和 body；body 里不要再包一层对象。";
    },
    jsonTitleBodyLine(titleFieldExample) {
      return `title 直接写带中文花括号的标题，例如 ${titleFieldExample}；body 只放正文，不重复标题，也不要再包一层对象。title 不要再套“周五安全提醒：”“安全提醒：”这类壳。`;
    },
    jsonThemeTitleScopeLine({ isMultiTheme }) {
      return null;
    },
    jsonBodyModeLine({ isMultiTheme, sectionLabelRequired, prefersNaturalSingleThemeParagraphs }) {
      if (prefersNaturalSingleThemeParagraphs) {
        return "单主题时，body 仍要按开场、重点、收束分成自然段，段与段之间空一行；如果写了【】提示，也必须单独成行。";
      }
      if (isMultiTheme && sectionLabelRequired) {
        return '多主题时，body 先写开场；开场后先空一行，再按“【主题名】\\n正文”逐段展开，主题块之间也空一行。';
      }
      return null;
    },
    jsonThemeLabelLine({ isMultiTheme }) {
      return isMultiTheme
        ? "多主题时，【】里直接写主题名；每个主题讲完整再换下一个。"
        : null;
    },
    draftCheckNoticeToneLine: null,
    compactAudienceBoundary: false
  }),
  holiday_30m: Object.freeze({
    spokenDeliveryLabel: "专题提醒",
    openingLeadLine: "正文先用称呼开口，再直接点当前要守的风险或动作。",
    deliveryIdentityLine: null,
    missingOpeningPriorityGuardLine: "没有节点、当天事实或预热线索时，不要自补假期倒计时。",
    compactTaskGoal: true,
    compactOutputContract: true,
    compactBoundaryContract: true,
    actionPointUnit: "安全要点",
    actionBudgetLine(maxActionCount) {
      if (Number.isFinite(Number(maxActionCount)) && Number(maxActionCount) > 0) {
        return `整体围绕 ${Number(maxActionCount)} 条左右安全要点展开；每段按风险→动作推进。`;
      }
      return null;
    },
    themeModeLine({ isMultiTheme }) {
      return isMultiTheme
        ? null
        : "单主题时，写成完整专题，不要缩成几句短提醒。";
    },
    themeProgressionLine: null,
    boundaryStyleLine: null,
    boundaryOpeningTransitionLine: "开头点完当天情况就进风险或动作，不要再绕。",
    boundaryGenericExpansionLine: "上面没点名的动作不要另起新段；真要补，只能并到已有主干点后面一句带过，不补见闻、数字或新主题。",
    boundaryClosureLine: "结尾用一句收住。",
    compactAudienceBoundaryLine: "正文只写学生动作；可写求助老师或可信大人，但求助只保留动作本身，不写成找大人来处理，也不要编造家里谁在不在、什么时候回来、大人在休息、隔着门怎么解释这类门外应对话术，更不要拖到回家后或放假之后再说。",
    outputTitleLine({
      firstDraftOutputMode
    }) {
      return normalizeText(firstDraftOutputMode) === "json_schema"
        ? "title 写 {标题}；body 只写正文，不要把标题重复进 body。"
        : "标题直接写成 {标题}；正文不要重复标题。";
    },
    outputThemeTitleScopeLine({ isMultiTheme }) {
      return isMultiTheme
        ? "标题只概括已选主题。"
        : "标题直接点出这次主题。";
    },
    outputBodyModeLine({ isMultiTheme }) {
      return isMultiTheme
        ? null
        : "body 写成完整专题，自然分成开场、重点和收束。";
    },
    outputProgressionLine: "每一段都要往下推进一点新内容，不要把相邻两段写成同一句话换个说法。",
    jsonTitleSuffix: "假前风险看清",
    jsonContractIntroLine(titleFieldExample) {
      return "字段只分 title 和 body；body 里不要再包一层对象。";
    },
    jsonTitleBodyLine() {
      return "title 写 {标题}；body 只放正文，不重复标题，也不要再包一层对象。";
    },
    jsonThemeTitleScopeLine({ isMultiTheme }) {
      return isMultiTheme ? "多主题时，title 只概括已选主题。" : null;
    },
    jsonBodyModeLine({ isMultiTheme }) {
      return isMultiTheme
        ? "多主题时，body 先写开场；开场后先空一行，再按【主题名】逐段展开，主题块之间也空一行，一个主题讲完整再换下一个。"
        : "单主题时，body 写成完整专题，分成开场、重点和收束。";
    },
    jsonThemeLabelLine({ isMultiTheme }) {
      return isMultiTheme
        ? "【】里只写主题名，不写动作小标题。"
        : null;
    },
    draftCheckNoticeToneLine: "通知腔不算通过条件。",
    compactAudienceBoundary: true
  })
};

function readLongformPackPromptProfile(packKind = "weekly_5m") {
  return LONGFORM_PACK_PROMPT_PROFILE[normalizeText(packKind)] || LONGFORM_PACK_PROMPT_PROFILE.weekly_5m;
}

function buildLongformNodeContract({
  packKind = "weekly_5m",
  scenarioLabelText = "",
  selectedScenarioIds = [],
  outputContract = null,
  maxActionCount = null,
  openingLeadExamples = [],
  hasWeatherOpeningPriority = false,
  hasEducationEventOpeningPriority = false,
  themeForbiddenPhrases = []
} = {}) {
  const longformSharedContract = readLongformSharedContract({
    packKind,
    scenarioLabelText,
    outputContract,
    maxActionCount,
    hasWeatherOpeningPriority,
    hasEducationEventOpeningPriority,
    openingLeadExamples
  });
  const {
    themeLabels,
    isMultiTheme
  } = longformSharedContract;
  const {
    sectionLabelRequired,
    prefersNaturalSingleThemeParagraphs,
    singleThemeParagraphBreakRequired
  } = longformSharedContract.segmentation;
  const {
    allowSingleThemeDropLabels
  } = longformSharedContract.repair;
  const normalizedScenarioIds = uniqueTextList(selectedScenarioIds);
  const hasHomeLikeTheme = normalizedScenarioIds.includes("home_safety");
  const multiThemeLabelsText = themeLabels.join("、");
  const multiThemeReferenceText = isMultiTheme
    ? (themeLabels.length <= 3 ? multiThemeLabelsText : "已选主题")
    : "";
  const normalizedThemeForbiddenPhrases = uniqueTextList(themeForbiddenPhrases).slice(0, 4);
  const packPromptProfile = readLongformPackPromptProfile(packKind);

  return {
    ...longformSharedContract,
    themeLabelsText: multiThemeLabelsText,
    hasHomeLikeTheme,
    packPromptProfile,
    structureLines: {
      multiThemeCoverage: isMultiTheme
        ? `${multiThemeReferenceText}都要真正落进正文；一个主题讲完整再换下一个，开场段后空一行再进入第一个【主题名】；每个主题块先点风险，再给学生动作。`
        : null,
      multiThemeTopicFrame: isMultiTheme
        ? "开场先收住整组主题共同的风险点，再分主题展开；结尾再用一句把整组专题收回同一层提醒。"
        : null,
      multiThemeTitleScope: isMultiTheme
        ? `标题只概括已选主题；不要额外带入未选主题词、未声明场景词或额外空间词，也不要把整组主题缩成其中一个主题、一个天气点或一个空间场景。`
        : null,
      multiThemeThemeLabelScope: isMultiTheme
        ? "【】里直接写已选主题名；不要改成动作小标题。"
        : null,
      multiThemeBlockFormat: isMultiTheme && sectionLabelRequired
        ? "每个主题块都必须写成【主题名】单独一行，下一行再写本主题正文；同一主题下的多个动作点留在当前主题段里，段内先风险后动作。"
        : null,
      singleThemeNatural: prefersNaturalSingleThemeParagraphs
        ? "单主题时，没有【】也算合格，但不能整篇只挤成一大段。"
        : null,
      singleThemeParagraph: singleThemeParagraphBreakRequired
        ? "单主题正文至少有开场段、重点段、收束段；段与段之间空一行。同类动作可以并到同一个重点段，但不能把所有动作点都压成一段。"
        : null,
      sectionLabel: sectionLabelRequired
        ? "【】属于正式结构要求：每个【】单独起一行，不能夹在句子中间。"
        : null,
      allowSingleThemeDropLabels: allowSingleThemeDropLabels
        ? "单主题默认不用硬保留【】；如果【】本身造成结构问题，可以直接改回自然段。"
        : null
    },
    audienceLines: {
      studentExecution: "正文执行主体始终是学生，不要改成家长任务。",
      familyHandoffDrift: buildLongformFamilyHandoffDriftBoundaryLine(),
      timeAnchorDrift: "不要写成“上下学、上学路上、放学、放学路上、离校、出了校门、回家、到家后”这类学校时段承接场景，也不要用“不管上学还是放学”这类模板收尾。",
      neutralTimeAnchor: hasHomeLikeTheme
        ? "居家主题更适合写“在家时”“独自在家时”“发现异常时”，不要写成“回家后”“到家后”。"
        : "更适合写“出行时”“过路口时”“乘车时”“步行时”“遇到坏天气时”，不要写成“放学时”“离校时”“回家路上”。",
      familyHandoffDriftRepair: buildLongformFamilyHandoffDriftRepairLine(),
      homeLikeException: hasHomeLikeTheme
        ? "如果本次包含居家安全，“在家”“独自在家”“居家”本身不算越界；只去掉“回家后”“到家后”这类离校承接写法。"
        : null,
      themeForbidden: normalizedThemeForbiddenPhrases.length > 0
        ? "如果出现当前主题声明的禁用说法，就说明已经偏成旧口径或家庭承接。"
        : null
    }
  };
}

function buildLongformStudentAudienceBoundaryLines(options = {}) {
  const contract = buildLongformNodeContract(options);
  const lines = [
    contract.audienceLines.studentExecution,
    contract.audienceLines.familyHandoffDrift,
    contract.hasHomeLikeTheme
      ? "就算主题本身带有在家或假期场景，也只讲学生自己要做和不要做的事，不要改成家长检查清单、家里继续怎么做，或回家后再承接一轮提醒。"
      : "不要把正文写成提醒家长、提醒家人、家里一起检查，或回家后继续怎么做的承接任务；没有明确命中居家主题时，也不要把场景外扩到家里、家中、独自在家这类居家空间。",
    contract.audienceLines.neutralTimeAnchor,
    contract.audienceLines.timeAnchorDrift
  ];
  return lines.filter((line) => normalizeText(line));
}

module.exports = {
  buildLongformNodeContract,
  readLongformPackPromptProfile,
  buildLongformStudentAudienceBoundaryLines
};
