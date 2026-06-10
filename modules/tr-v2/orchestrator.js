"use strict";

const { prepareRuntimeSession } = require("./prepare-runtime-session");
const { loadRuntimeExecutionBundle } = require("./load-runtime-execution-bundle");
const { runFirstDraftNode } = require("./run-first-draft-node");
const {
  runDraftCheckNode,
  buildSyntheticDraftCheckExecutionResult
} = require("./run-draft-check-node");
const { runRepairNode } = require("./run-repair-node");
const { runFinisherNode } = require("./run-finisher-node");
const { buildRuntimeDiagnostics } = require("./runtime-diagnostics");
const { renderModelFacingPrompt } = require("./model-facing-prompt-renderer");
const {
  readTitleWrapperPolicy,
  requiresConfiguredTitleWrapper
} = require("./title-quality-utils");
const {
  evaluateDeterministicDraftCheck,
  buildDeterministicRepairResult,
  applyDeterministicRepairPatch,
  isDeterministicDraftCheckMode,
  isHybridDraftCheckMode,
  isMicroDraftCheckMode,
  isRationalDraftCheckMode,
  isProfessionalDraftCheckMode,
  isDeterministicRepairMode,
  isCompactLlmRepairMode,
  isHybridRepairMode,
  isMicroRepairMode,
  isRationalRepairMode,
  isProfessionalRepairMode,
  isDeterministicRepairIssue,
  isTitleOnlyRepairIssueSet,
  readDraft
} = require("./lightweight-runtime-strategy");

function buildFormalFirstDraftInput(firstDraftNodeResult = null) {
  if (!firstDraftNodeResult || typeof firstDraftNodeResult !== "object") {
    return null;
  }
  return {
    promptContract: firstDraftNodeResult.promptContract || null,
    executablePromptPayload: firstDraftNodeResult.executablePromptPayload || null,
    modelMessageContract: firstDraftNodeResult.modelMessageContract || null,
    firstDraftInputSourceTrace: firstDraftNodeResult.inputSourceTrace || null
  };
}

function isPromiseLike(value) {
  return Boolean(value) && typeof value.then === "function";
}

function compactObject(value = {}) {
  return Object.fromEntries(
    Object.entries(value || {}).filter(([, item]) => {
      if (item === null || item === undefined) {
        return false;
      }
      if (Array.isArray(item)) {
        return item.length > 0;
      }
      if (typeof item === "object") {
        return Object.keys(item).length > 0;
      }
      return true;
    })
  );
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function cloneJson(value) {
  if (value === null || value === undefined) {
    return value;
  }
  return JSON.parse(JSON.stringify(value));
}

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function buildRepairInstructionFromIssues(issues = []) {
  const normalizedIssues = Array.isArray(issues) ? issues : [];
  return normalizedIssues.length > 0
    ? normalizedIssues
      .map((item, index) => `${index + 1}. ${normalizeText(item?.repairHint) || normalizeText(item?.issueType) || "请修正阻断点"}`)
      .join("\n")
    : "";
}

function filterRemainingRepairPlanActions(checkResult = null, remainingIssues = []) {
  const repairPlan = isPlainObject(checkResult?.repairPlan) ? checkResult.repairPlan : null;
  if (!repairPlan || !Array.isArray(repairPlan.actions)) {
    return null;
  }

  const remainingIssueTypes = new Set(
    (Array.isArray(remainingIssues) ? remainingIssues : [])
      .map((item) => normalizeText(item?.issueType))
      .filter(Boolean)
  );
  if (remainingIssueTypes.size === 0) {
    return null;
  }

  const actions = repairPlan.actions
    .filter((item) => remainingIssueTypes.has(normalizeText(item?.issueType)))
    .map((item) => cloneJson(item))
    .filter(Boolean);
  if (actions.length === 0) {
    return null;
  }

  return compactObject({
    ...cloneJson(repairPlan),
    actions
  });
}

function buildPartialDeterministicRepairContext({
  currentDraft = null,
  generationContract = null,
  draftCheckExecutionResult = null
} = {}) {
  const checkResult = draftCheckExecutionResult?.checkResult || null;
  const issues = Array.isArray(checkResult?.issues) ? checkResult.issues : [];
  if (issues.length < 2) {
    return null;
  }

  const canRepairIssueLocally = (issue = {}) => {
    const issueType = normalizeText(issue?.issueType);
    if ([
      "title_format_invalid",
      "title_quality_weak",
      "title_quality_weak_aux"
    ].includes(issueType)) {
      return true;
    }
    if (issueType === "audience_drift") {
      return (generationContract?.audienceExecutionContract?.forbiddenAudienceDrift || [])
        .some((item) => Array.isArray(item?.normalizationRules) && item.normalizationRules.length > 0);
    }
    if (issueType === "action_points_underdeveloped") {
      return Boolean(
        generationContract?.outputContract?.sectionLabelPolicy?.labelWrapper
        || generationContract?.outputContract?.paragraphPolicy
      );
    }
    return false;
  };

  const deterministicIssues = issues.filter((item) => isDeterministicRepairIssue(item) && canRepairIssueLocally(item));
  const remainingIssues = issues.filter((item) => !(isDeterministicRepairIssue(item) && canRepairIssueLocally(item)));
  if (deterministicIssues.length === 0 || remainingIssues.length === 0) {
    return null;
  }

  const deterministicPatch = applyDeterministicRepairPatch({
    currentDraft,
    generation: generationContract,
    repairIssues: deterministicIssues
  });
  if (!deterministicPatch.resolved || !deterministicPatch.repairedDraft) {
    return null;
  }

  return {
    currentDraft: deterministicPatch.repairedDraft,
    draftCheckExecutionResult: {
      ...cloneJson(draftCheckExecutionResult),
      checkResult: compactObject({
        ...cloneJson(checkResult),
        status: "fail",
        issues: cloneJson(remainingIssues),
        issueCount: remainingIssues.length,
        blockingIssueCount: remainingIssues.filter((item) => item?.blocksDirectPass === true).length,
        repairInstruction: buildRepairInstructionFromIssues(remainingIssues),
        repairInstructionPresent: remainingIssues.length > 0,
        repairPlan: filterRemainingRepairPlanActions(checkResult, remainingIssues)
      })
    }
  };
}

function normalizeRuntimeV2ComparableText(value) {
  if (typeof value !== "string") {
    return value;
  }

  return value
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function splitThemeLabels(generation = null) {
  const sectionLabelPolicy = generation?.outputContract?.sectionLabelPolicy || {};
  const explicitLabels = [
    generation?.outputContract?.themeLabels,
    generation?.outputContract?.expectedThemeLabels,
    sectionLabelPolicy.expectedLabels,
    sectionLabelPolicy.themeLabels,
    generation?.selectedThemeLabels
  ].find((item) => Array.isArray(item) && item.length > 0);
  if (explicitLabels) {
    return explicitLabels.map((item) => normalizeText(item)).filter(Boolean);
  }
  return [];
}

function summarizeRequiredPoint(point = {}) {
  const pointId = normalizeText(point?.pointId);
  const coreMeaning = normalizeText(point?.coreMeaning);
  const expressionHint = normalizeText(point?.expressionHint);
  const validationMode = normalizeText(point?.validationMode);
  const evidenceSlots = Array.isArray(point?.requiredEvidenceSlots)
    ? point.requiredEvidenceSlots.map((item) => normalizeText(item)).filter(Boolean)
    : [];
  return compactObject({
    pointId,
    coreMeaning,
    expressionHint,
    validationMode,
    evidenceSlots
  });
}

function summarizeCheckIssue(issue = {}) {
  return compactObject({
    issueType: normalizeText(issue?.issueType) || null,
    severity: normalizeText(issue?.severity) || null,
    linkedPointId: normalizeText(issue?.linkedPointId || issue?.pointId) || null,
    repairHint: normalizeText(issue?.repairHint) || null
  });
}

function summarizeRepairPlanAction(action = {}) {
  return compactObject({
    issueType: normalizeText(action?.issueType) || null,
    targetPath: normalizeText(action?.targetPath) || null,
    actionType: normalizeText(action?.actionType) || null,
    instruction: normalizeText(action?.instruction) || null
  });
}

function listRequiredPoints(validationContract = null) {
  return Array.isArray(validationContract?.requiredPoints)
    ? validationContract.requiredPoints.map(summarizeRequiredPoint).filter((item) => Object.keys(item).length > 0)
    : [];
}

function hasDistinctExpressionHint(point = {}) {
  const coreMeaning = normalizeText(point?.coreMeaning);
  const expressionHint = normalizeText(point?.expressionHint);
  return Boolean(expressionHint) && expressionHint !== coreMeaning;
}

function listStructuralDraftCheckIssues(checkResult = null) {
  return Array.isArray(checkResult?.issues)
    ? checkResult.issues
      .filter((item) => normalizeText(item?.issueType) !== "missing_required_point")
      .map((item) => summarizeCheckIssue(item))
      .filter((item) => Object.keys(item).length > 0)
    : [];
}

function listRepairPlanActions(checkResult = null) {
  return Array.isArray(checkResult?.repairPlan?.actions)
    ? checkResult.repairPlan.actions
      .map((item) => summarizeRepairPlanAction(item))
      .filter((item) => Object.keys(item).length > 0)
    : [];
}

function isTitleTargetPath(targetPath = "") {
  return /(^|\.)(title)(\.|$)/u.test(normalizeText(targetPath));
}

function buildCompactRepairScopeRules({ issues = [], repairPlanActions = [] } = {}) {
  const rules = [];
  const hasRepairPlanActions = repairPlanActions.length > 0;
  const titleOnlyRepair = isTitleOnlyRepairIssueSet(issues);
  const touchesTitle = titleOnlyRepair
    || repairPlanActions.some((action) => isTitleTargetPath(action?.targetPath));

  if (hasRepairPlanActions) {
    rules.push("- 若提供 repairPlan.actions，只按 actions 执行；上面的 issues 只用于说明为什么要改。");
    rules.push("- 只改 action 指向的片段，未指向内容保持不动，不要重写整稿。");
  } else {
    rules.push("- 只依据上面的 issues 做最小改动，不要重写整稿。");
  }

  if (titleOnlyRepair) {
    rules.push("- 本次只改标题，body 原样保留。");
  } else if (!touchesTitle) {
    rules.push("- 不要改标题。");
  }

  if (!titleOnlyRepair
    && issues.length === 1
    && normalizeText(issues[0]?.issueType) === "missing_required_point") {
    rules.push("- 只在最相关位置补最小一句或一小段，把缺口补齐。");
  }

  rules.push("- 不要引入新事实、新角色、新场景、新任务，也不要自行补一套额外规则。");
  return rules;
}

function listHybridTargetRequiredPointIds(deterministicCheck = null) {
  const evaluations = Array.isArray(deterministicCheck?.diagnostics?.requiredPointEvaluations)
    ? deterministicCheck.diagnostics.requiredPointEvaluations
    : [];
  return Array.from(new Set(
    evaluations
      .filter((item) => normalizeText(item?.status) !== "covered")
      .map((item) => normalizeText(item?.pointId))
      .filter(Boolean)
  ));
}

function buildFilteredValidationContract(validationContract = null, pointIds = []) {
  const pointIdSet = new Set((Array.isArray(pointIds) ? pointIds : []).map((item) => normalizeText(item)).filter(Boolean));
  if (pointIdSet.size === 0 || !isPlainObject(validationContract)) {
    return validationContract;
  }

  const filteredRequiredPoints = Array.isArray(validationContract.requiredPoints)
    ? validationContract.requiredPoints.filter((point) => pointIdSet.has(normalizeText(point?.pointId)))
    : [];
  const filteredRequiredPointIds = Array.isArray(validationContract.requiredPointIds)
    ? validationContract.requiredPointIds.filter((pointId) => pointIdSet.has(normalizeText(pointId)))
    : [];

  return compactObject({
    ...cloneJson(validationContract),
    requiredPoints: filteredRequiredPoints,
    requiredPointIds: filteredRequiredPointIds
  });
}

function hasOnlyStructuralDraftCheckIssues(checkResult = null) {
  const issues = Array.isArray(checkResult?.issues) ? checkResult.issues : [];
  return issues.length > 0
    && issues.every((item) => normalizeText(item?.issueType) !== "missing_required_point");
}

function buildCompactIssueTypeNotes({ includeStructure = false } = {}) {
  const issueTypes = includeStructure
    ? [
      "missing_required_point",
      "title_format_invalid",
      "title_quality_weak",
      "opening_missing",
      "missing_closure",
      "audience_drift",
      "action_points_underdeveloped",
      "fact_conflict"
    ]
    : [
      "missing_required_point",
      "fact_conflict"
    ];
  return issueTypes.join("、");
}

function buildCompactDraftCheckMessages({
  mode = null,
  currentDraft = null,
  validationContract = null,
  generation = null,
  structuralIssues = [],
  draftCheckFocus = "all_required_points"
} = {}) {
  const draft = readDraft(currentDraft) || {};
  const requiredPoints = listRequiredPoints(validationContract);
  const themeLabels = splitThemeLabels(generation);
  const includeStructure = isMicroDraftCheckMode(mode);
  const openingRequired = generation?.openingRequirement?.required === true;
  const openingSignals = Array.isArray(generation?.openingRequirement?.acceptedSignals)
    ? generation.openingRequirement.acceptedSignals.map((item) => normalizeText(item)).filter(Boolean)
    : [];
  const closureRequired = generation?.closureRequirement?.required === true;
  const closureSignals = Array.isArray(generation?.closureRequirement?.acceptedSignals)
    ? generation.closureRequirement.acceptedSignals.map((item) => normalizeText(item)).filter(Boolean)
    : [];
  const forbiddenScenes = Array.isArray(generation?.expressionPolicy?.forbiddenSceneFrames)
    ? generation.expressionPolicy.forbiddenSceneFrames.map((item) => normalizeText(item)).filter(Boolean)
    : [];
  const forbiddenSceneSummary = normalizeText(generation?.expressionPolicy?.forbiddenSceneFrameSummary);
  const titleWrapperPolicy = readTitleWrapperPolicy(generation);
  const sectionLabelPolicy = generation?.outputContract?.sectionLabelPolicy || null;
  const shouldRenderEvidenceSignals = includeStructure;
  const shouldRenderValidationMode = includeStructure;
  const lines = [];

  lines.push(includeStructure
    ? "请做超轻量草稿核查，覆盖结构要求和必要动作点。"
    : "请做混合核查中的微型 LLM 复核，只判断必要动作点与事实义务是否真正命中。");
  lines.push(`当前模式：${normalizeText(mode) || "draft_check"}`);
  lines.push(`核查焦点：${draftCheckFocus}`);
  lines.push("");
  lines.push("当前草稿：");
  lines.push(`标题：${normalizeText(draft.title) || "(空)"}`);
  lines.push("正文：");
  lines.push(normalizeRuntimeV2ComparableText(draft.body || "") || "(空)");
  lines.push("");

  if (includeStructure) {
    lines.push("结构要求：");
    lines.push(`- 标题必须符合 pack 标题包裹格式：${requiresConfiguredTitleWrapper(generation) ? `${titleWrapperPolicy?.left || ""}title${titleWrapperPolicy?.right || ""}` : "否"}`);
    lines.push(`- 开头必须符合 pack 开场信号：${openingRequired ? "是" : "否"}`);
    if (openingRequired && openingSignals.length > 0) {
      lines.push(`- 可接受开头信号：${openingSignals.join("、")}`);
    }
    lines.push(`- 结尾必须有行动或求助收束：${closureRequired ? "是" : "否"}`);
    if (closureRequired && closureSignals.length > 0) {
      lines.push(`- 可接受结尾信号：${closureSignals.join("、")}`);
    }
    if (forbiddenScenes.length > 0) {
      lines.push(`- 禁止场景词：${forbiddenScenes.join("、")}`);
    }
    if (forbiddenSceneSummary) {
      lines.push(`- 场景限制说明：${forbiddenSceneSummary}`);
    }
    if (themeLabels.length > 1) {
      lines.push(`- 多主题必须按 pack 声明分段，主题顺序：${themeLabels.join("、")}`);
    }
    if (sectionLabelPolicy?.required === true) {
      lines.push(`- 段首标签要求：${normalizeText(sectionLabelPolicy.repairHint) || normalizeText(sectionLabelPolicy.mode) || "pack 声明的独立标签"}`);
    }
    lines.push("");
  } else if (structuralIssues.length > 0) {
    lines.push("结构类问题已由快检接管；本轮忽略标题、开头和场景限制，只核对下面义务点是否成立。");
    lines.push("");
  }

  lines.push("必要动作点与事实义务：");
  if (requiredPoints.length === 0) {
    lines.push("- 无");
  } else {
    requiredPoints.forEach((point, index) => {
      const pointLine = [
        `${index + 1}.`,
        point.pointId ? `[${point.pointId}]` : null,
        point.coreMeaning || point.expressionHint || "未命名义务"
      ].filter(Boolean).join(" ");
      lines.push(pointLine);
      if (hasDistinctExpressionHint(point)) {
        lines.push(`   可接受表达：${point.expressionHint}`);
      }
      if (shouldRenderEvidenceSignals && point.evidenceSlots && point.evidenceSlots.length > 0) {
        lines.push(`   证据信号：${point.evidenceSlots.join("；")}`);
      }
      if (shouldRenderValidationMode && point.validationMode) {
        lines.push(`   判定强度：${point.validationMode}`);
      }
    });
  }
  lines.push("");
  lines.push("判定原则：");
  lines.push("- 允许自然转述，不要求逐字复述。");
  lines.push("- 只有真正缺失、冲突或不成立时才报 issue；不要把已经成立的自然表达误判成缺失。");
  lines.push(`- issueType 仅使用：${buildCompactIssueTypeNotes({ includeStructure })}`);
  lines.push("- 只返回合法 JSON，并完整填写：status、issues、issueCount、blockingIssueCount、repairInstruction、repairInstructionPresent。");
  lines.push("- issues 每项都要有 issueType、severity、blocksDirectPass、repairHint；blockingIssueCount 等于 issues 里 blocksDirectPass=true 的数量。");
  lines.push("- status=pass 时 issues=[]、issueCount=0、blockingIssueCount=0、repairInstruction=\"\"、repairInstructionPresent=false；status=fail 时至少给一个阻断 issue，并返回 repairInstruction，repairInstructionPresent=true。");
  lines.push("- 输出必须是一个合法 JSON 对象，不要输出解释。");

  return [
    {
      role: "system",
      content: "你是草稿校验器。只依据给定草稿和核查义务输出 JSON 结果，不补充新事实。"
    },
    {
      role: "user",
      content: lines.join("\n")
    }
  ];
}

function buildCompactRepairMessages({
  currentDraft = null,
  draftCheckExecutionResult = null
} = {}) {
  const draft = readDraft(currentDraft) || {};
  const issues = Array.isArray(draftCheckExecutionResult?.checkResult?.issues)
    ? draftCheckExecutionResult.checkResult.issues.map((item) => summarizeCheckIssue(item)).filter((item) => Object.keys(item).length > 0)
    : [];
  const repairPlanActions = listRepairPlanActions(draftCheckExecutionResult?.checkResult);
  const lines = [];
  const hasRepairPlanActions = repairPlanActions.length > 0;

  lines.push("请按最小改动修这份稿。");
  lines.push("");
  lines.push("当前稿：");
  lines.push(`title: ${normalizeText(draft.title) || "(空)"}`);
  lines.push("body:");
  lines.push(normalizeRuntimeV2ComparableText(draft.body || "") || "(空)");
  lines.push("");
  if (hasRepairPlanActions) {
    lines.push("修复动作：");
    repairPlanActions.forEach((action, index) => {
      const actionParts = [
        action.issueType || "issue",
        action.targetPath ? `target=${action.targetPath}` : null,
        action.actionType ? `action=${action.actionType}` : null
      ].filter(Boolean).join(" / ");
      lines.push(`${index + 1}. ${actionParts}`);
      if (action.instruction) {
        lines.push(`   ${action.instruction}`);
      }
    });
  } else {
    lines.push("必须修复的问题：");
    if (issues.length === 0) {
      lines.push("- 无");
    } else {
      issues.forEach((issue, index) => {
        lines.push(`${index + 1}. ${issue.issueType || "issue"}：${issue.repairHint || "请修复"}`);
      });
    }
  }
  lines.push("");
  lines.push("修改范围：");
  buildCompactRepairScopeRules({ issues, repairPlanActions })
    .map((rule) => rule.replace(/^-\s*/u, "- "))
    .forEach((rule) => lines.push(rule));
  lines.push("");
  lines.push("最小输出合同：");
  lines.push("- 只返回一个 JSON 对象，不要输出解释。");
  lines.push("- 形状固定为 {\"repairedDraft\":{\"title\":\"...\",\"body\":\"...\"},\"repairDraftCheck\":{\"checkResult\":{\"status\":\"pass|fail\",\"issues\":[...]}}}。");
  lines.push("- body 只放修好后的正文；需要分段时用 \\n 或 \\n\\n。");
  lines.push("- 修好后返回 status=\"pass\" 且 issues=[]；没修好再返回 fail，并且只保留没修好的 issues。");

  return [
    {
      role: "system",
      content: "你是定点修补器。只依据当前稿和修复动作做最小改动，只输出 JSON。"
    },
    {
      role: "user",
      content: lines.join("\n")
    }
  ];
}

function normalizeRuntimeV2ComparableValue(value) {
  if (typeof value === "string") {
    return normalizeRuntimeV2ComparableText(value);
  }

  if (Array.isArray(value)) {
    return value.map((item) => normalizeRuntimeV2ComparableValue(item));
  }

  if (!isPlainObject(value)) {
    return value;
  }

  return Object.keys(value)
    .sort()
    .reduce((result, key) => {
      result[key] = normalizeRuntimeV2ComparableValue(value[key]);
      return result;
    }, {});
}

function normalizeRuntimeV2ComparableDraft(value = null) {
  const normalizedDraft = readDraft(value);
  if (!normalizedDraft) {
    return null;
  }

  return compactObject({
    title: normalizeRuntimeV2ComparableText(normalizedDraft.title || ""),
    body: normalizeRuntimeV2ComparableText(normalizedDraft.body || "")
  });
}

function areRuntimeV2ComparableDraftsEqual(left = null, right = null) {
  const normalizedLeftDraft = normalizeRuntimeV2ComparableDraft(left);
  const normalizedRightDraft = normalizeRuntimeV2ComparableDraft(right);
  if (normalizedLeftDraft || normalizedRightDraft) {
    return JSON.stringify(normalizedLeftDraft) === JSON.stringify(normalizedRightDraft);
  }

  return JSON.stringify(normalizeRuntimeV2ComparableValue(left))
    === JSON.stringify(normalizeRuntimeV2ComparableValue(right));
}

function areRuntimeV2ComparableValuesEqual(left = null, right = null) {
  return JSON.stringify(normalizeRuntimeV2ComparableValue(left))
    === JSON.stringify(normalizeRuntimeV2ComparableValue(right));
}

function buildRuntimeV2AssistantClient(dependencies = {}) {
  if (dependencies.assistantLlmClient && typeof dependencies.assistantLlmClient.invokeJsonDetailed === "function") {
    return dependencies.assistantLlmClient;
  }

  if (dependencies.assistantLlmClient && typeof dependencies.assistantLlmClient.invokeJson === "function") {
    return dependencies.assistantLlmClient;
  }

  return null;
}

function normalizeDraftForModelFacing(draft = null) {
  if (typeof draft === "string") {
    return compactObject({
      body: draft.trim()
    });
  }
  if (!isPlainObject(draft)) {
    return null;
  }

  return cloneJson(draft);
}

function buildRuntimeV2DraftCheckModelFacingSections({
  currentDraft = null,
  generationContract = null,
  validationContract = null,
  firstDraftExecutionResult = null
} = {}) {
  return compactObject({
    currentDraft: normalizeDraftForModelFacing(currentDraft),
    formalObligations: compactObject({
      generation: generationContract || null,
      validation: validationContract || null
    }),
    firstDraft: summarizeFirstDraftForRuntimePayload(firstDraftExecutionResult)
  });
}

function buildRuntimeV2RepairModelFacingSections({
  currentDraft = null,
  firstDraftExecutionResult = null,
  draftCheckExecutionResult = null,
  repairDecision = null,
  generationContract = null,
  validationContract = null
} = {}) {
  return compactObject({
    currentDraft: normalizeDraftForModelFacing(currentDraft),
    formalObligations: compactObject({
      generation: generationContract || null,
      validation: validationContract || null
    }),
    firstDraft: summarizeFirstDraftForRuntimePayload(firstDraftExecutionResult),
    draftCheck: summarizeCheckResultForRuntimePayload(draftCheckExecutionResult?.checkResult || null),
    repairDecision: summarizeRepairDecisionForRuntimePayload(repairDecision)
  });
}

function buildRuntimeV2FinisherModelFacingSections({
  currentDraft = null,
  firstDraftExecutionResult = null,
  draftCheckExecutionResult = null,
  repairExecutionResult = null,
  deliveryDecision = null,
  generationContract = null,
  validationContract = null
} = {}) {
  return compactObject({
    currentDraft: normalizeDraftForModelFacing(currentDraft),
    formalObligations: compactObject({
      generation: generationContract || null,
      validation: validationContract || null
    }),
    firstDraft: summarizeFirstDraftForRuntimePayload(firstDraftExecutionResult),
    draftCheck: summarizeCheckResultForRuntimePayload(draftCheckExecutionResult?.checkResult || null),
    repair: summarizeRepairForRuntimePayload(repairExecutionResult),
    deliveryDecision: deliveryDecision || null
  });
}

function readModelFacingMessagePolicy(...contracts) {
  for (const contract of contracts) {
    if (!contract || typeof contract !== "object") {
      continue;
    }
    if (contract.rendererPolicy && typeof contract.rendererPolicy === "object") {
      return contract;
    }
    if (contract.modelMessageContract && typeof contract.modelMessageContract === "object") {
      return contract.modelMessageContract;
    }
  }

  return null;
}

function renderNodeTaskMessages({ modelFacingSections = {}, modelMessagePolicy = null } = {}) {
  const rendered = renderModelFacingPrompt({
    modelFacingSections,
    modelMessagePolicy
  });
  return rendered.status === "ready" && Array.isArray(rendered.messages) ? rendered.messages : [];
}

function normalizeRuntimeIssueForPayload(issue = null) {
  if (!isPlainObject(issue)) {
    return null;
  }

  const normalized = cloneJson(issue);
  if (!normalized.linkedPointId && typeof normalized.pointId === "string") {
    normalized.linkedPointId = normalized.pointId;
  }
  return Object.keys(normalized).length > 0 ? normalized : null;
}

function summarizeCheckResultForRuntimePayload(checkResult = null) {
  if (!isPlainObject(checkResult)) {
    return null;
  }

  const issues = Array.isArray(checkResult.issues)
    ? checkResult.issues.map((issue) => normalizeRuntimeIssueForPayload(issue)).filter(Boolean)
    : [];

  const normalized = cloneJson(checkResult);
  normalized.status = typeof checkResult.status === "string" ? checkResult.status : null;
  normalized.issueCount = Number.isFinite(Number(checkResult.issueCount))
    ? Number(checkResult.issueCount)
    : issues.length;
  normalized.blockingIssueCount = Number.isFinite(Number(checkResult.blockingIssueCount))
    ? Number(checkResult.blockingIssueCount)
    : issues.filter((issue) => issue.blocksDirectPass === true).length;
  normalized.issues = issues;
  normalized.repairInstruction = Object.prototype.hasOwnProperty.call(checkResult, "repairInstruction")
    ? cloneJson(checkResult.repairInstruction)
    : null;
  normalized.repairInstructionPresent = checkResult.repairInstructionPresent === true
    || (Object.prototype.hasOwnProperty.call(checkResult, "repairInstruction")
      && checkResult.repairInstruction !== null
      && checkResult.repairInstruction !== undefined);

  return normalized;
}

function summarizeFirstDraftForRuntimePayload(firstDraftExecutionResult = null) {
  if (!firstDraftExecutionResult || typeof firstDraftExecutionResult !== "object") {
    return null;
  }

  return compactObject({
    status: firstDraftExecutionResult.status || null,
    generatedDraft: firstDraftExecutionResult.generatedDraft || null,
    failureClass: firstDraftExecutionResult.failureClass || null,
    failureReason: firstDraftExecutionResult.failureReason || null,
    source: firstDraftExecutionResult.source || null
  });
}

function summarizeDraftCheckForRuntimePayload(draftCheckExecutionResult = null) {
  if (!draftCheckExecutionResult || typeof draftCheckExecutionResult !== "object") {
    return null;
  }

  return compactObject({
    status: draftCheckExecutionResult.status || null,
    checkResult: summarizeCheckResultForRuntimePayload(draftCheckExecutionResult.checkResult || null),
    failureClass: draftCheckExecutionResult.failureClass || null,
    failureReason: draftCheckExecutionResult.failureReason || null,
    source: draftCheckExecutionResult.source || null
  });
}

function summarizeRepairForRuntimePayload(repairExecutionResult = null) {
  if (!repairExecutionResult || typeof repairExecutionResult !== "object") {
    return null;
  }

  return compactObject({
    status: repairExecutionResult.status || null,
    repairedDraft: repairExecutionResult.repairedDraft || null,
    draftCheck: summarizeCheckResultForRuntimePayload(
      readRuntimeV2RepairClearCheckResult(repairExecutionResult)
    ),
    failureClass: repairExecutionResult.failureClass || null,
    failureReason: repairExecutionResult.failureReason || null,
    source: repairExecutionResult.source || null
  });
}

function summarizeRepairDecisionForRuntimePayload(repairDecision = null) {
  if (!repairDecision || typeof repairDecision !== "object") {
    return null;
  }

  return compactObject({
    syncRepairAllowed: repairDecision.syncRepairAllowed === true,
    maxRepairRounds: Number.isFinite(Number(repairDecision.maxRepairRounds))
      ? Number(repairDecision.maxRepairRounds)
      : null,
    repairPolicySource: repairDecision.repairPolicySource || null,
    failurePolicySource: repairDecision.failurePolicySource || null,
    syncRepairDecisionSource: repairDecision.syncRepairDecisionSource || null
  });
}

function buildMissingNodeMessageContractResult(nodeId) {
  return {
    routeMeta: {
      ok: false,
      failureClass: "missing_node_message_contract",
      mappedFailureClass: "missing_node_message_contract",
      rawFailureClass: "missing_node_message_contract"
    },
    nodeId,
    failureReason: "missing_node_message_contract"
  };
}

async function invokeRuntimeV2AssistantClient({
  assistantLlmClient = null,
  messages = [],
  config = {}
} = {}) {
  if (!assistantLlmClient) {
    return {
      modelOutput: null,
      routeMeta: {
        ok: false,
        failureClass: "assistant_client_unavailable",
        mappedFailureClass: "assistant_client_unavailable",
        rawFailureClass: "assistant_client_unavailable"
      }
    };
  }

  if (typeof assistantLlmClient.invokeJsonDetailed === "function") {
    return assistantLlmClient.invokeJsonDetailed({
      messages,
      config
    });
  }

  if (typeof assistantLlmClient.invokeJson === "function") {
    const modelOutput = await assistantLlmClient.invokeJson({
      messages,
      config
    });
    return {
      modelOutput,
      routeMeta: {
        ok: true,
        failureClass: null,
        mappedFailureClass: null,
        rawFailureClass: null
      }
    };
  }

  return {
    modelOutput: null,
    routeMeta: {
      ok: false,
      failureClass: "assistant_client_unavailable",
      mappedFailureClass: "assistant_client_unavailable",
      rawFailureClass: "assistant_client_unavailable"
    }
  };
}

function buildRuntimeV2FormalProviderConfig({
  nodeId = null,
  nodeRuntimeConfig = null
} = {}) {
  const sourceConfig = nodeRuntimeConfig && typeof nodeRuntimeConfig === "object"
    ? nodeRuntimeConfig
    : {};
  const structuredOutput = isPlainObject(sourceConfig.structuredOutput)
    && sourceConfig.structuredOutput.source === "pack_policy"
    ? sourceConfig.structuredOutput
    : null;
  const modelName = sourceConfig.modelName || sourceConfig.model || null;
  const thinkingType = sourceConfig.thinkingType
    || sourceConfig.reasoningMode
    || sourceConfig.thinking?.type
    || null;
  const mode = sourceConfig.mode || sourceConfig.executionMode || null;
  const runtimeConfig = {
    provider: sourceConfig.provider || null,
    modelName,
    model: modelName,
    timeoutMs: sourceConfig.timeoutMs || null,
    maxTokens: sourceConfig.maxTokens || null,
    thinkingType,
    thinking: thinkingType ? { type: thinkingType } : null,
    mode,
    policySource: sourceConfig.source || null,
    runtimeStrategySource: sourceConfig.runtimeStrategySource || null
  };

  if (nodeId) {
    runtimeConfig.nodeId = nodeId;
  }
  if (structuredOutput) {
    runtimeConfig.outputMode = structuredOutput.outputMode || null;
    runtimeConfig.responseFormat = structuredOutput.responseFormat || null;
    runtimeConfig.responseSchema = isPlainObject(structuredOutput.responseSchema)
      ? structuredOutput.responseSchema
      : null;
    runtimeConfig.structuredOutput = compactObject({
      outputMode: structuredOutput.outputMode || null,
      responseFormat: structuredOutput.responseFormat || null,
      responseSchema: isPlainObject(structuredOutput.responseSchema)
        ? structuredOutput.responseSchema
        : null,
      strict: structuredOutput.strict === true,
      providerOptions: isPlainObject(structuredOutput.providerOptions)
        ? structuredOutput.providerOptions
        : null,
      policySource: structuredOutput.source || null,
      policyId: structuredOutput.policyId || null,
      sourceSetId: structuredOutput.sourceSetId || null
    });
  }

  return runtimeConfig;
}

function buildRuntimeV2FirstDraftInvoker({
  assistantLlmClient = null,
  dependencies = {}
} = {}) {
  return async (invokerInput = {}) => {
    const messages = Array.isArray(invokerInput?.modelMessageContract?.messages)
      ? invokerInput.modelMessageContract.messages
      : [];
    const runtimeProviderConfig = buildRuntimeV2FormalProviderConfig({
      nodeId: "tr-v2.first_draft",
      nodeRuntimeConfig: invokerInput?.nodeRuntimeConfig || null
    });
    const result = await invokeRuntimeV2AssistantClient({
      assistantLlmClient,
      messages,
      config: runtimeProviderConfig
    });

    return {
      routeMeta: result?.routeMeta || null,
      providerRequest: result?.routeMeta?.requestConfigSummary || runtimeProviderConfig,
      providerResponse: result?.routeMeta ? {
        httpStatus: result.routeMeta.httpStatus ?? null,
        elapsedMs: result.routeMeta.elapsedMs ?? null,
        contentLength: result.routeMeta.contentLength ?? null
      } : null,
      modelRequest: {
        messages
      },
      modelResponse: result?.modelOutput || null,
      generatedDraft: result?.modelOutput || null,
      failureReason: result?.routeMeta?.errorMessage || null
    };
  };
}

function buildRuntimeV2DraftCheckMessages({
  currentDraft = null,
  generationContract = null,
  validationContract = null,
  checkContract = null,
  firstDraftExecutionResult = null
} = {}) {
  const modelMessagePolicy = readModelFacingMessagePolicy(checkContract);

  return renderNodeTaskMessages({
    modelMessagePolicy,
    modelFacingSections: buildRuntimeV2DraftCheckModelFacingSections({
      currentDraft,
      generationContract,
      validationContract,
      firstDraftExecutionResult
    })
  });
}

function buildDraftCheckResultFromIssues(issues = []) {
  const normalizedIssues = Array.isArray(issues) ? issues.filter(Boolean) : [];
  const blockingIssueCount = normalizedIssues.filter((item) => item?.blocksDirectPass === true).length;
  return {
    status: normalizedIssues.length > 0 ? "fail" : "pass",
    issues: normalizedIssues,
    issueCount: normalizedIssues.length,
    blockingIssueCount,
    repairInstruction: normalizedIssues.length > 0
      ? normalizedIssues
        .map((item, index) => `${index + 1}. ${item?.repairHint || item?.issueType || "请修正阻断点"}`)
        .join("\n")
      : ""
  };
}

function buildRuntimeV2DraftCheckInvoker({
  assistantLlmClient = null,
  dependencies = {}
  } = {}) {
  return async (invokerInput = {}) => {
    const currentDraft = invokerInput?.currentDraft || null;
    if (!currentDraft) {
      return {
        routeMeta: {
          ok: false,
          failureClass: "missing_current_draft",
          mappedFailureClass: "missing_current_draft",
          rawFailureClass: "missing_current_draft"
        },
        checkerRequest: null,
        checkerResponse: null,
        checkResult: null,
        failureReason: "missing_current_draft"
      };
    }

    const admittedGenerationObligations = invokerInput?.generationContract || null;
    const admittedValidationContract = invokerInput?.validationContract || null;
    const admittedGenerationSourceSetId = admittedGenerationObligations?.source?.sourceSetId || null;
    const admittedValidationSourceSetId = admittedValidationContract?.source?.sourceSetId || null;

    if (!admittedGenerationObligations) {
      return {
        routeMeta: {
          ok: false,
          failureClass: "missing_generation_obligations",
          mappedFailureClass: "missing_generation_obligations",
          rawFailureClass: "missing_generation_obligations"
        },
        checkerRequest: null,
        checkerResponse: null,
        checkResult: null,
        failureReason: "missing_draft_check_generation_obligations"
      };
    }

    if (!admittedValidationContract) {
      return {
        routeMeta: {
          ok: false,
          failureClass: "missing_validation_obligations",
          mappedFailureClass: "missing_validation_obligations",
          rawFailureClass: "missing_validation_obligations"
        },
        checkerRequest: null,
        checkerResponse: null,
        checkResult: null,
        failureReason: "missing_draft_check_validation_obligations"
      };
    }

    if (!admittedGenerationSourceSetId || !admittedValidationSourceSetId) {
      return {
        routeMeta: {
          ok: false,
          failureClass: "missing_obligation_source",
          mappedFailureClass: "missing_obligation_source",
          rawFailureClass: "missing_obligation_source"
        },
        checkerRequest: null,
        checkerResponse: null,
        checkResult: null,
        failureReason: "missing_draft_check_obligation_source"
      };
    }

    if (admittedGenerationSourceSetId !== admittedValidationSourceSetId) {
      return {
        routeMeta: {
          ok: false,
          failureClass: "obligation_source_mismatch",
          mappedFailureClass: "obligation_source_mismatch",
          rawFailureClass: "obligation_source_mismatch"
        },
        checkerRequest: null,
        checkerResponse: null,
        checkResult: null,
        failureReason: "draft_check_obligation_source_mismatch"
      };
    }

    const runtimeProviderConfig = buildRuntimeV2FormalProviderConfig({
      nodeId: "tr-v2.draft_check",
      nodeRuntimeConfig: invokerInput?.nodeRuntimeConfig || null
    });
    const draftCheckMode = normalizeText(runtimeProviderConfig.mode);
    const deterministicCheck = evaluateDeterministicDraftCheck({
      currentDraft,
      generation: admittedGenerationObligations,
      validation: admittedValidationContract
    });
    const structuralIssues = deterministicCheck?.resolved
      ? listStructuralDraftCheckIssues(deterministicCheck.checkResult)
      : [];
    const hybridTargetPointIds = listHybridTargetRequiredPointIds(deterministicCheck);
    const usesMicroMode = isMicroDraftCheckMode(runtimeProviderConfig.mode);
    const usesHybridMode = isHybridDraftCheckMode(runtimeProviderConfig.mode);
    const usesDeterministicMode = isDeterministicDraftCheckMode(runtimeProviderConfig.mode);
    const usesRationalMode = isRationalDraftCheckMode(runtimeProviderConfig.mode);
    const usesProfessionalMode = isProfessionalDraftCheckMode(runtimeProviderConfig.mode);

    if (usesDeterministicMode) {
      return {
        routeMeta: {
          ok: true,
          providerInvoked: false,
          transportInvoked: false,
          httpStatus: null,
          elapsedMs: 0,
          contentLength: 0,
          failureClass: null,
          mappedFailureClass: null,
          rawFailureClass: null
        },
        checkerRequest: {
          checkerName: "tr-v2.draft-check",
          checkMode: draftCheckMode || "deterministic_check",
          provider: "deterministic",
          modelName: null
        },
        checkerResponse: {
          httpStatus: null,
          elapsedMs: 0,
          contentLength: 0,
          deterministic: true
        },
        checkResult: deterministicCheck.checkResult,
        failureReason: null
      };
    }

    if (usesHybridMode) {
      const deterministicPass = deterministicCheck?.resolved === true
        && deterministicCheck?.checkResult?.status === "pass";
      const deterministicStructuralFail = deterministicCheck?.resolved === true
        && hasOnlyStructuralDraftCheckIssues(deterministicCheck.checkResult);
      const hybridCanShortCircuitPass = deterministicPass;

      if (hybridCanShortCircuitPass || deterministicStructuralFail) {
        return {
          routeMeta: {
            ok: true,
            providerInvoked: false,
            transportInvoked: false,
            httpStatus: null,
            elapsedMs: 0,
            contentLength: 0,
            failureClass: null,
            mappedFailureClass: null,
            rawFailureClass: null
          },
          checkerRequest: {
            checkerName: "tr-v2.draft-check",
            checkMode: draftCheckMode || "hybrid_check",
            provider: "deterministic",
            modelName: null,
            semanticAssistUsed: true,
            promptProfile: "hybrid_fast_audit_short_circuit"
          },
          checkerResponse: {
            httpStatus: null,
            elapsedMs: 0,
            contentLength: 0,
            deterministic: true,
            semanticAssistUsed: true,
            localStructuralIssueCount: structuralIssues.length,
            localRequiredPointReviewCount: hybridTargetPointIds.length,
            semanticResolution: hybridCanShortCircuitPass ? "pass_short_circuit" : "structural_fail_short_circuit"
          },
          checkResult: deterministicCheck.checkResult || {
            status: "pass",
            issues: [],
            issueCount: 0,
            blockingIssueCount: 0,
            repairInstruction: ""
          },
          failureReason: null
        };
      }
    }

    const llmValidationContract = usesHybridMode
      ? buildFilteredValidationContract(admittedValidationContract, hybridTargetPointIds)
      : admittedValidationContract;

    const messages = (usesHybridMode || usesMicroMode)
      ? buildCompactDraftCheckMessages({
        mode: draftCheckMode,
        currentDraft,
        validationContract: llmValidationContract,
        generation: admittedGenerationObligations,
        structuralIssues,
        draftCheckFocus: usesHybridMode ? "required_points_with_fast_audit" : "structure_and_required_points"
      })
      : buildRuntimeV2DraftCheckMessages({
        currentDraft,
        generationContract: admittedGenerationObligations,
        validationContract: llmValidationContract,
        checkContract: invokerInput?.checkContract || null,
        firstDraftExecutionResult: invokerInput?.firstDraftExecutionResult || null
      });
    if (messages.length === 0) {
      return {
        ...buildMissingNodeMessageContractResult("tr-v2.draft_check"),
        checkerRequest: null,
        checkerResponse: null,
        checkResult: null
      };
    }
    const result = await invokeRuntimeV2AssistantClient({
      assistantLlmClient,
      messages,
      config: runtimeProviderConfig
    });
    const llmCheckResult = result?.modelOutput || null;
    const modelOutput = usesHybridMode
      ? buildDraftCheckResultFromIssues([
        ...structuralIssues,
        ...(Array.isArray(llmCheckResult?.issues) ? llmCheckResult.issues : [])
      ])
      : llmCheckResult;

    return {
      routeMeta: result?.routeMeta || null,
      checkerRequest: {
        checkerName: "tr-v2.draft-check",
        checkMode: draftCheckMode || "formal_chain",
        provider: runtimeProviderConfig.provider || null,
        modelName: runtimeProviderConfig.modelName || null,
        semanticAssistUsed: usesHybridMode,
        promptProfile: usesHybridMode
          ? "hybrid_fast_audit_plus_micro_llm"
          : (usesMicroMode ? "micro_llm_only" : (usesProfessionalMode ? "professional_llm" : (usesRationalMode ? "rational_llm" : "llm")))
      },
      checkerResponse: result?.routeMeta ? {
        httpStatus: result.routeMeta.httpStatus ?? null,
        elapsedMs: result.routeMeta.elapsedMs ?? null,
        contentLength: result.routeMeta.contentLength ?? null,
        semanticAssistUsed: usesHybridMode,
        localStructuralIssueCount: structuralIssues.length,
        localRequiredPointReviewCount: usesHybridMode ? hybridTargetPointIds.length : 0,
        semanticResolution: usesHybridMode ? "llm_required" : null
      } : null,
      checkResult: modelOutput,
      failureReason: result?.routeMeta?.errorMessage || null
    };
  };
}

function buildRuntimeV2RepairMessages({
  currentDraft = null,
  firstDraftExecutionResult = null,
  draftCheckExecutionResult = null,
  repairContract = null,
  repairDecision = null,
  generationContract = null,
  validationContract = null
} = {}) {
  const modelMessagePolicy = readModelFacingMessagePolicy(
    repairContract
  );

  return renderNodeTaskMessages({
    modelMessagePolicy,
    modelFacingSections: buildRuntimeV2RepairModelFacingSections({
      currentDraft,
      firstDraftExecutionResult,
      draftCheckExecutionResult,
      repairDecision,
      generationContract,
      validationContract
    })
  });
}

function buildRuntimeV2RepairInvoker({
  assistantLlmClient = null,
  dependencies = {}
} = {}) {
  return async (invokerInput = {}) => {
    const currentDraft = invokerInput?.currentDraft || null;
    if (!currentDraft) {
      return {
        routeMeta: {
          ok: false,
          failureClass: "missing_current_draft",
          mappedFailureClass: "missing_current_draft",
          rawFailureClass: "missing_current_draft"
        },
        repairRequest: null,
        repairResponse: null,
        repairedDraft: null,
        failureReason: "missing_current_draft"
      };
    }

    const runtimeProviderConfig = buildRuntimeV2FormalProviderConfig({
      nodeId: "tr-v2.repair",
      nodeRuntimeConfig: invokerInput?.nodeRuntimeConfig || null
    });
    const draftCheckResult = invokerInput?.draftCheckExecutionResult?.checkResult || null;
    const deterministicRepair = buildDeterministicRepairResult({
      currentDraft,
      generation: invokerInput?.generationContract || null,
      draftCheckResult
    });
    const repairMode = normalizeText(runtimeProviderConfig.mode);
    const usesDeterministicMode = isDeterministicRepairMode(runtimeProviderConfig.mode);
    const usesMicroMode = isMicroRepairMode(runtimeProviderConfig.mode);
    const usesHybridMode = isHybridRepairMode(runtimeProviderConfig.mode);
    const usesCompactLlmMode = isCompactLlmRepairMode(runtimeProviderConfig.mode);
    const usesRationalMode = isRationalRepairMode(runtimeProviderConfig.mode);
    const usesProfessionalMode = isProfessionalRepairMode(runtimeProviderConfig.mode);

    if (deterministicRepair.resolved) {
      return {
        routeMeta: {
          ok: true,
          providerInvoked: false,
          transportInvoked: false,
          httpStatus: null,
          elapsedMs: 0,
          contentLength: 0,
          failureClass: null,
          mappedFailureClass: null,
          rawFailureClass: null
        },
        repairRequest: {
          repairMode: repairMode || "deterministic_repair",
          provider: "deterministic",
          modelName: null,
          source: "tr-v2.repair.deterministic"
        },
        repairResponse: {
          httpStatus: null,
          elapsedMs: 0,
          contentLength: 0,
          deterministic: true,
          promptProfile: "deterministic_fast_repair_short_circuit"
        },
        repairedDraft: deterministicRepair.repairedDraft,
        modelOutput: {
          repairedDraft: deterministicRepair.repairedDraft,
          repairDraftCheck: deterministicRepair.repairDraftCheck
        },
        failureReason: null
      };
    }

    if (usesDeterministicMode) {
      return {
        routeMeta: {
          ok: false,
          providerInvoked: false,
          transportInvoked: false,
          failureClass: "deterministic_repair_inconclusive",
          mappedFailureClass: "deterministic_repair_inconclusive",
          rawFailureClass: "deterministic_repair_inconclusive",
          elapsedMs: 0
        },
        repairRequest: {
          repairMode: repairMode || "deterministic_repair",
          provider: "deterministic",
          modelName: null,
          source: "tr-v2.repair.deterministic"
        },
        repairResponse: {
          httpStatus: null,
          elapsedMs: 0,
          contentLength: 0,
          deterministic: true
        },
        repairedDraft: null,
        modelOutput: null,
        failureReason: deterministicRepair.reason || "deterministic_repair_inconclusive"
      };
    }

    const partialDeterministicRepairContext = buildPartialDeterministicRepairContext({
      currentDraft,
      generationContract: invokerInput?.generationContract || null,
      draftCheckExecutionResult: invokerInput?.draftCheckExecutionResult || null
    });
    const effectiveCurrentDraft = partialDeterministicRepairContext?.currentDraft || currentDraft;
    const effectiveDraftCheckExecutionResult = partialDeterministicRepairContext?.draftCheckExecutionResult
      || invokerInput?.draftCheckExecutionResult
      || null;

    const messages = usesCompactLlmMode
      ? buildCompactRepairMessages({
        currentDraft: effectiveCurrentDraft,
        draftCheckExecutionResult: effectiveDraftCheckExecutionResult
      })
      : buildRuntimeV2RepairMessages({
        currentDraft: effectiveCurrentDraft,
        firstDraftExecutionResult: invokerInput?.firstDraftExecutionResult || null,
        draftCheckExecutionResult: effectiveDraftCheckExecutionResult,
        repairContract: invokerInput?.repairContract || null,
        repairDecision: invokerInput?.repairDecision || null,
        generationContract: invokerInput?.generationContract || null,
        validationContract: invokerInput?.validationContract || null
      });
    if (messages.length === 0) {
      return {
        ...buildMissingNodeMessageContractResult("tr-v2.repair"),
        repairRequest: null,
        repairResponse: null,
        repairedDraft: null
      };
    }
    const result = await invokeRuntimeV2AssistantClient({
      assistantLlmClient,
      messages,
      config: runtimeProviderConfig
    });
    const modelOutput = result?.modelOutput || null;

    return {
      routeMeta: result?.routeMeta || null,
      repairRequest: {
        repairMode: repairMode || "formal_chain",
        provider: runtimeProviderConfig.provider || null,
        modelName: runtimeProviderConfig.modelName || null,
        source: "tr-v2.repair"
      },
      repairResponse: result?.routeMeta ? {
        httpStatus: result.routeMeta.httpStatus ?? null,
        elapsedMs: result.routeMeta.elapsedMs ?? null,
        contentLength: result.routeMeta.contentLength ?? null,
        promptProfile: usesCompactLlmMode
          ? "compact_issue_scoped_repair"
          : (usesProfessionalMode ? "professional_llm_repair" : (usesRationalMode ? "rational_llm_repair" : (usesHybridMode ? "hybrid_llm_repair" : (usesMicroMode ? "micro_llm_repair" : "llm_repair"))))
      } : null,
      repairedDraft: modelOutput?.repairedDraft || modelOutput || null,
      modelOutput,
      failureReason: result?.routeMeta?.errorMessage || null
    };
  };
}

function buildRuntimeV2FinisherMessages({
  currentDraft = null,
  firstDraftExecutionResult = null,
  draftCheckExecutionResult = null,
  repairExecutionResult = null,
  deliveryDecision = null,
  finisherContract = null,
  generationContract = null,
  validationContract = null
} = {}) {
  const modelMessagePolicy = readModelFacingMessagePolicy(
    finisherContract
  );

  return renderNodeTaskMessages({
    modelMessagePolicy,
    modelFacingSections: buildRuntimeV2FinisherModelFacingSections({
      currentDraft,
      firstDraftExecutionResult,
      draftCheckExecutionResult,
      repairExecutionResult,
      deliveryDecision,
      generationContract,
      validationContract
    })
  });
}

function buildRuntimeV2FinisherInvoker({
  assistantLlmClient = null,
  dependencies = {}
} = {}) {
  return async (invokerInput = {}) => {
    const currentDraft = invokerInput?.currentDraft || null;
    if (!currentDraft) {
      return {
        routeMeta: {
          ok: false,
          failureClass: "missing_current_draft",
          mappedFailureClass: "missing_current_draft",
          rawFailureClass: "missing_current_draft"
        },
        finisherRequest: null,
        finisherResponse: null,
        finalDraft: null,
        failureReason: "missing_current_draft"
      };
    }

    const messages = buildRuntimeV2FinisherMessages({
      currentDraft,
      firstDraftExecutionResult: invokerInput?.firstDraftExecutionResult || null,
      draftCheckExecutionResult: invokerInput?.draftCheckExecutionResult || null,
      repairExecutionResult: invokerInput?.repairExecutionResult || null,
      deliveryDecision: invokerInput?.deliveryDecision || null,
      finisherContract: invokerInput?.finisherContract || null,
      generationContract: invokerInput?.generationContract || null,
      validationContract: invokerInput?.validationContract || null
    });
    if (messages.length === 0) {
      return {
        ...buildMissingNodeMessageContractResult("tr-v2.finisher"),
        finisherRequest: null,
        finisherResponse: null,
        finalDraft: null
      };
    }
    const runtimeProviderConfig = buildRuntimeV2FormalProviderConfig({
      nodeId: "tr-v2.finisher",
      nodeRuntimeConfig: invokerInput?.nodeRuntimeConfig || null
    });
    const result = await invokeRuntimeV2AssistantClient({
      assistantLlmClient,
      messages,
      config: runtimeProviderConfig
    });
    const modelOutput = result?.modelOutput || null;

    return {
      routeMeta: result?.routeMeta || null,
      finisherRequest: {
        finisherMode: runtimeProviderConfig.mode || "formal_chain",
        provider: runtimeProviderConfig.provider || null,
        modelName: runtimeProviderConfig.modelName || null,
        source: "tr-v2.finisher"
      },
      finisherResponse: result?.routeMeta ? {
        httpStatus: result.routeMeta.httpStatus ?? null,
        elapsedMs: result.routeMeta.elapsedMs ?? null,
        contentLength: result.routeMeta.contentLength ?? null
      } : null,
      finalDraft: modelOutput?.finalDraft || modelOutput || null,
      deliveryDraft: modelOutput?.finalDraft || modelOutput || null,
      modelOutput,
      failureReason: result?.routeMeta?.errorMessage || null
    };
  };
}

function buildRuntimeV2FormalChainInvokers({
  dependencies = {}
} = {}) {
  const assistantLlmClient = buildRuntimeV2AssistantClient(dependencies);
  return {
    providerInvoker: buildRuntimeV2FirstDraftInvoker({
      assistantLlmClient,
      dependencies
    }),
    checkerInvoker: buildRuntimeV2DraftCheckInvoker({
      assistantLlmClient,
      dependencies
    }),
    repairInvoker: buildRuntimeV2RepairInvoker({
      assistantLlmClient,
      dependencies
    }),
    finisherInvoker: buildRuntimeV2FinisherInvoker({
      assistantLlmClient,
      dependencies
    })
  };
}

function normalizeRuntimeV2IssueTypes(checkResult = null) {
  const issues = Array.isArray(checkResult?.issues) ? checkResult.issues : [];
  return Array.from(new Set(issues.map((item) => item?.issueType).filter(Boolean)));
}

function hasRuntimeV2BlockingIssues(checkResult = null) {
  if (!checkResult || typeof checkResult !== "object") {
    return false;
  }

  if (Number(checkResult.blockingIssueCount || 0) > 0) {
    return true;
  }

  return Array.isArray(checkResult.issues)
    && checkResult.issues.some((issue) => issue?.blocksDirectPass === true);
}

function readRuntimeV2RepairClearCheckResult(repairExecution = null) {
  return repairExecution?.repairDraftCheck?.checkResult || null;
}

function readRuntimeV2RepairCheckExecution(repairExecution = null) {
  if (!isPlainObject(repairExecution?.repairDraftCheck?.checkResult)) {
    return null;
  }

  return {
    ...(isPlainObject(repairExecution?.repairDraftCheck) ? repairExecution.repairDraftCheck : {}),
    status: repairExecution?.repairDraftCheck?.status || "executed",
    checkResult: repairExecution.repairDraftCheck.checkResult,
    source: repairExecution?.repairDraftCheck?.source || "tr-v2.repair.clear-check"
  };
}

function hasRuntimeV2PassingCheckExecution(checkExecution = null) {
  const checkResult = checkExecution?.checkResult || null;
  return checkExecution?.status === "executed"
    && isPlainObject(checkResult)
    && checkResult.status === "pass"
    && !hasRuntimeV2BlockingIssues(checkResult);
}

function hasRuntimeV2RepairClearance(repairExecution = null) {
  if (repairExecution?.status !== "executed") {
    return false;
  }

  const clearCheckResult = readRuntimeV2RepairClearCheckResult(repairExecution);
  if (!clearCheckResult || typeof clearCheckResult !== "object") {
    return false;
  }

  return hasRuntimeV2PassingCheckExecution({
    status: "executed",
    checkResult: clearCheckResult
  });
}

function hasRuntimeV2UnclearedCheckFailure({
  draftCheckExecution = null,
  repairExecution = null
} = {}) {
  if (hasRuntimeV2PassingCheckExecution(draftCheckExecution)) {
    return repairExecution?.status === "executed"
      ? !hasRuntimeV2RepairClearance(repairExecution)
      : false;
  }

  return !hasRuntimeV2RepairClearance(repairExecution);
}

function readPostFinisherCheckMode({
  runtimeExecutionBundleV2 = null,
  finisherNodeResult = null
} = {}) {
  return normalizeText(
    finisherNodeResult?.runtimeStrategyPack?.guardrail?.postFinisherCheckMode
    || runtimeExecutionBundleV2?.finisherCard?.runtimeStrategyPack?.guardrail?.postFinisherCheckMode
    || "always"
  );
}

function isDeterministicFinisherExecution(finisherNodeResult = null) {
  const mode = normalizeText(
    finisherNodeResult?.nodeRuntimeConfig?.mode
    || finisherNodeResult?.nodeRuntimeConfig?.executionMode
    || finisherNodeResult?.finisherRequest?.finisherMode
    || finisherNodeResult?.runtimeStrategyPack?.nodeStrategies?.finisher?.mode
  );
  return mode === "deterministic" || mode === "deterministic_finalize";
}

function buildDeterministicPostFinisherReuseResult(draftCheckNodeResult = null) {
  if (!isPlainObject(draftCheckNodeResult)) {
    return draftCheckNodeResult;
  }

  const reusedResult = cloneJson(draftCheckNodeResult);
  const checkerRequest = isPlainObject(reusedResult.checkerRequest)
    ? reusedResult.checkerRequest
    : {};
  const checkerResponse = isPlainObject(reusedResult.checkerResponse)
    ? reusedResult.checkerResponse
    : {};

  reusedResult.status = "executed";
  reusedResult.failureClass = null;
  reusedResult.failureReason = null;
  reusedResult.reusePolicy = "reuse_pre_finisher_pass_when_deterministic";
  reusedResult.source = "tr-v2.post-finisher-check.deterministic-reuse";
  reusedResult.checkerRequest = {
    ...checkerRequest,
    checkMode: "deterministic_check",
    provider: "deterministic",
    modelName: null
  };
  reusedResult.checkerResponse = {
    ...checkerResponse,
    elapsedMs: 0,
    httpStatus: null,
    contentLength: null,
    semanticAssistUsed: false,
    semanticResolution: "reused_pre_finisher_pass"
  };

  return reusedResult;
}

function shouldAttemptDeterministicPostFinisherReuse({
  runtimeExecutionBundleV2 = null,
  finisherNodeResult = null,
  draftCheckNodeResult = null
} = {}) {
  return readPostFinisherCheckMode({
    runtimeExecutionBundleV2,
    finisherNodeResult
  }) === "reuse_pre_finisher_pass_when_deterministic"
    && finisherNodeResult?.status === "executed"
    && Boolean(finisherNodeResult?.finalDraft)
    && isDeterministicFinisherExecution(finisherNodeResult)
    && hasRuntimeV2PassingCheckExecution(draftCheckNodeResult);
}

function runPostFinisherCheckNode({
  runtimeExecutionBundleV2,
  currentDraft,
  firstDraftExecutionResult,
  checkerInvoker,
  finisherNodeResult = null,
  draftCheckNodeResult = null
}) {
  const runStandardPostFinisherCheck = () => runDraftCheckNode({
    runtimeExecutionBundleV2,
    currentDraft,
    firstDraftExecutionResult,
    checkerInvoker
  });

  if (!shouldAttemptDeterministicPostFinisherReuse({
    runtimeExecutionBundleV2,
    finisherNodeResult,
    draftCheckNodeResult
  })) {
    return runStandardPostFinisherCheck();
  }

  return buildDeterministicPostFinisherReuseResult(draftCheckNodeResult);
}

function evaluateRuntimeV2FinalReleaseGate({
  chainCompleted = false,
  finalDraft = null,
  draftCheckExecution = null,
  repairExecution = null,
  postFinisherCheckExecution = null,
  runtimeStrategyPack = null,
  nodeRuntimeConfig = null
} = {}) {
  const deliveryPolicyMode = runtimeStrategyPack?.delivery?.mode
    || null;
  const finisherMode = nodeRuntimeConfig?.mode
    || nodeRuntimeConfig?.executionMode
    || null;
  const guardrailMode = runtimeStrategyPack?.guardrail?.mode
    || null;

  if (!chainCompleted) {
    return {
      allowed: false,
      decisionCode: "runtime_v2_not_completed",
      failureReason: "runtime_v2_not_completed",
      deliveryPolicyMode,
      guardrailMode,
      finisherMode
    };
  }

  if (!finalDraft) {
    return {
      allowed: false,
      decisionCode: "missing_final_draft",
      failureReason: "missing_final_draft",
      deliveryPolicyMode,
      guardrailMode,
      finisherMode
    };
  }

  if (draftCheckExecution?.status !== "executed") {
    return {
      allowed: false,
      decisionCode: "draft_check_not_executed",
      failureReason: draftCheckExecution?.failureReason || "draft_check_not_executed",
      deliveryPolicyMode,
      guardrailMode,
      finisherMode
    };
  }

  if (hasRuntimeV2UnclearedCheckFailure({ draftCheckExecution, repairExecution })) {
    return {
      allowed: false,
      decisionCode: "draft_check_failure_not_cleared",
      failureReason: "draft_check_failure_not_cleared",
      deliveryPolicyMode,
      guardrailMode,
      finisherMode
    };
  }

  if (postFinisherCheckExecution?.status !== "executed") {
    return {
      allowed: false,
      decisionCode: "post_finisher_check_not_executed",
      failureReason: postFinisherCheckExecution?.failureReason || "post_finisher_check_not_executed",
      deliveryPolicyMode,
      guardrailMode,
      finisherMode
    };
  }

  if (!hasRuntimeV2PassingCheckExecution(postFinisherCheckExecution)) {
    return {
      allowed: false,
      decisionCode: "post_finisher_check_failed",
      failureReason: "post_finisher_check_failed",
      deliveryPolicyMode,
      guardrailMode,
      finisherMode
    };
  }

  return {
    allowed: true,
    decisionCode: "runtime_v2_completed",
    failureReason: null,
    deliveryPolicyMode,
    guardrailMode,
    finisherMode
  };
}

function buildRuntimeV2FormalChainPlan() {
  return [
    {
      stepId: "runtime_v2_formal_entry",
      status: "completed",
      owner: "tr-v2"
    }
  ];
}

async function runRuntimeV2FormalMainChain({
  sessionRecord,
  dependencies = {}
} = {}) {
  const requestId = sessionRecord?.requestId || null;
  const sessionId = sessionRecord?.sessionId || null;
  const traceId = sessionRecord?.traceId || null;
  const {
    providerInvoker,
    checkerInvoker,
    repairInvoker,
    finisherInvoker
  } = buildRuntimeV2FormalChainInvokers({
    dependencies
  });
  const runtimeV2FormalChain = await buildRuntimeV2FormalChain({
    sessionRecord,
    providerInvoker,
    checkerInvoker,
    repairInvoker,
    finisherInvoker
  });
  const nodeResults = runtimeV2FormalChain?.formalMainline?.nodeResults || null;
  const firstDraftExecution = nodeResults?.firstDraft || null;
  const firstDraft = nodeResults?.firstDraft?.generatedDraft || null;
  const firstDraftCheck = nodeResults?.draftCheck?.checkResult || null;
  const repairExecution = nodeResults?.repair || null;
  const repairedDraft = repairExecution?.status === "executed"
    ? (repairExecution?.repairedDraft || null)
    : null;
  const repairDraftCheck = readRuntimeV2RepairClearCheckResult(repairExecution);
  const finisherExecution = nodeResults?.finisher || null;
  const postFinisherCheckExecution = nodeResults?.postFinisherCheck || null;
  const finalDraft = finisherExecution?.status === "executed"
    ? (finisherExecution?.finalDraft || null)
    : null;
  const deliveryMode = finisherExecution?.deliveryDecision?.mode || null;
  const runtimeStrategyPack = finisherExecution?.runtimeStrategyPack || null;
  const deliveryPolicyMode = runtimeStrategyPack?.delivery?.mode
    || null;
  const guardrailMode = runtimeStrategyPack?.guardrail?.mode
    || null;
  const chainCompleted = runtimeV2FormalChain?.formalMainline?.status === "completed"
    && runtimeV2FormalChain?.formalStatus === "completed";
  const repairRoundLimit = nodeResults?.repair?.repairDecision?.maxRepairRounds ?? null;
  const finalReleaseGate = evaluateRuntimeV2FinalReleaseGate({
    chainCompleted,
    finalDraft,
    draftCheckExecution: nodeResults?.draftCheck || null,
    repairExecution,
    postFinisherCheckExecution,
    runtimeStrategyPack,
    nodeRuntimeConfig: finisherExecution?.nodeRuntimeConfig || null
  });
  const finalAllowed = finalReleaseGate.allowed;
  const finalGuardrailDecision = {
    owner: "tr-v2.formal_chain",
    phase: "final_release",
    nodeId: "tr-v2.final_release",
    allowed: finalAllowed,
    decisionCode: finalReleaseGate.decisionCode,
    deliveryPolicyMode: finalReleaseGate.deliveryPolicyMode || null,
    guardrailMode: finalReleaseGate.guardrailMode || null,
    finisherMode: finalReleaseGate.finisherMode || null,
    summary: finalAllowed
      ? "TR-v2 formal chain 已完成并产出最终草稿。"
      : "TR-v2 formal chain 未完成或未产出最终草稿。",
    failureStage: runtimeV2FormalChain?.formalMainline?.failureStage || null,
    failureReason: runtimeV2FormalChain?.formalMainline?.failureReason || finalReleaseGate.failureReason || null
  };
  const finalDeliveryCandidate = {
    candidateStatus: finalAllowed ? "runtime_v2_ready" : "runtime_v2_blocked",
    deliveryReadiness: finalAllowed ? "ready" : "blocked",
    deliveryBucket: finalAllowed ? "ready" : "not_ready",
    deliveryBucketCode: finalAllowed ? "ready" : "not_ready",
    deliveryTier: finalAllowed ? "formal_chain_ready" : "formal_chain_blocked",
    firstDraftPresent: Boolean(firstDraft),
    finalDraftPresent: Boolean(finalDraft),
    firstDraftStatus: nodeResults?.firstDraft?.status || null,
    draftCheckStatus: nodeResults?.draftCheck?.status || null,
    repairStatus: nodeResults?.repair?.status || null,
    finisherStatus: nodeResults?.finisher?.status || null,
    postFinisherCheckStatus: postFinisherCheckExecution?.status || null,
    deliveryPolicyMode,
    guardrailMode,
    source: "tr-v2.formal-chain-delivery-candidate"
  };
  const deliveryDiagnostics = {
    deliveryMode,
    deliveryPolicyMode,
    guardrailMode,
    finalSource: finalDraft ? "finisher" : null,
    finalStatus: finalGuardrailDecision.allowed ? "passed" : "failed",
    pipelineComplete: runtimeV2FormalChain?.formalStatus === "completed",
    repairRoundCount: repairExecution?.repairRoundCount
      ?? (repairExecution?.status === "executed" ? 1 : 0),
    maxRepairRounds: repairRoundLimit,
    repairStopReason: null,
    firstDraftCheckStatus: firstDraftCheck?.status || null,
    repairChecks: [],
    issueEvolution: [],
    finalIssueTypes: normalizeRuntimeV2IssueTypes(postFinisherCheckExecution?.checkResult || firstDraftCheck),
    finalDeliveryBucket: finalDeliveryCandidate?.deliveryBucket || "not_ready",
    deliveryDecisionSource: finalGuardrailDecision.allowed
      ? "runtime_v2_formal_chain_completed"
      : finalGuardrailDecision.decisionCode
  };

  return attachRuntimeV2FormalChain({
    executionRefs: {
      requestId,
      sessionId,
      traceId,
      responseContextId: sessionRecord?.responseContextId || null
    },
    deliveryMode,
    chainPlan: buildRuntimeV2FormalChainPlan(),
    firstDraft: {
      execution: firstDraftExecution,
      draft: firstDraft,
      draftCheck: firstDraftCheck
    },
    repair: {
      execution: repairExecution,
      draft: repairedDraft,
      draftCheck: repairDraftCheck,
      repairExecutionResult: repairExecution,
      repairExecutionTrace: null,
      providerFailureClass: repairExecution?.failureClass || null,
      providerErrorCode: null,
      providerErrorMessageClass: null,
      sameSignatureReason: null
    },
    finalDraft: {
      execution: finisherExecution,
      draft: finalDraft
    },
    finalGuardrailDecision,
    deliveryCandidate: finalDeliveryCandidate,
    deliveryDiagnostics,
    audit: {
      events: [],
      trace: []
    }
  }, runtimeV2FormalChain);
}

function wrapDraftCheckInvoker(checkerInvoker, firstDraftNodeResult = null, currentDraftOverride = null) {
  if (typeof checkerInvoker !== "function") {
    return null;
  }

  return (draftCheckInput) => checkerInvoker({
    ...draftCheckInput,
    currentDraft: currentDraftOverride || firstDraftNodeResult?.generatedDraft || null,
    firstDraftExecutionResult: firstDraftNodeResult || null
  });
}

function wrapRepairInvoker(repairInvoker, firstDraftNodeResult = null, draftCheckNodeResult = null) {
  if (typeof repairInvoker !== "function") {
    return null;
  }

  return (repairInput) => repairInvoker({
    ...repairInput,
    currentDraft: repairInput?.currentDraft || firstDraftNodeResult?.generatedDraft || null,
    firstDraftExecutionResult: firstDraftNodeResult || null,
    draftCheckExecutionResult: draftCheckNodeResult || null
  });
}

function wrapFinisherInvoker(
  finisherInvoker,
  firstDraftNodeResult = null,
  draftCheckNodeResult = null,
  repairNodeResult = null
) {
  if (typeof finisherInvoker !== "function") {
    return null;
  }

  return (finisherInput) => finisherInvoker({
    ...finisherInput,
    currentDraft: repairNodeResult?.status === "executed"
      ? (repairNodeResult?.repairedDraft || null)
      : (firstDraftNodeResult?.generatedDraft || null),
    firstDraftExecutionResult: firstDraftNodeResult || null,
    draftCheckExecutionResult: draftCheckNodeResult || null,
    repairExecutionResult: repairNodeResult || null
  });
}

function isFirstDraftNodeFailure(firstDraftNodeResult = null) {
  return firstDraftNodeResult?.status === "failed";
}

function isRecoverableFirstDraftSchemaFailure(firstDraftNodeResult = null, runtimeExecutionBundleV2 = null) {
  if (!isFirstDraftNodeFailure(firstDraftNodeResult)) {
    return false;
  }

  const onSchemaFailure = normalizeText(
    runtimeExecutionBundleV2?.runtimeStrategyPack?.recovery?.onSchemaFailure
    || runtimeExecutionBundleV2?.firstDraftCard?.runtimeStrategyPack?.recovery?.onSchemaFailure
    || ""
  );

  return firstDraftNodeResult?.failureReason === "invalid_generated_draft_schema"
    && /^retry_repair/u.test(onSchemaFailure);
}

function buildSchemaFailureDraftCheckResult(firstDraftNodeResult = null, runtimeExecutionBundleV2 = null) {
  const missingContracts = Array.isArray(firstDraftNodeResult?.missingContracts)
    ? firstDraftNodeResult.missingContracts.slice()
    : [];
  const repairHint = missingContracts.length > 0
    ? `首稿结构不合法，先把缺失或错位的字段补回合法 title/body；缺口：${missingContracts.join("、")}`
    : "首稿结构不合法，先把 title/body 拆回合法结构。";

  return buildSyntheticDraftCheckExecutionResult({
    runtimeExecutionBundleV2,
    issues: [
      {
        issueType: "invalid_generated_draft_schema",
        severity: "blocking",
        blocksDirectPass: true,
        repairHint
      }
    ],
    repairPlan: {
      mode: "targeted_patch",
      preserveUntouchedContent: true,
      actions: [
        {
          issueType: "invalid_generated_draft_schema",
          targetPath: "draft",
          actionType: "rewrite_structure",
          instruction: repairHint,
          constraints: [
            "只修 title/body 结构，不扩写无关内容",
            "除结构纠正外，其余表达尽量保持原意"
          ]
        }
      ]
    },
    checkerRequest: {
      checkerName: "tr-v2.synthetic-draft-check",
      checkMode: "first_draft_schema_recovery",
      provider: "deterministic",
      modelName: null
    },
    checkerResponse: {
      elapsedMs: 0,
      httpStatus: null,
      semanticAssistUsed: true,
      semanticResolution: "first_draft_schema_recovery"
    },
    source: "tr-v2.first_draft.schema_recovery"
  });
}

function isRecoverableRepairSchemaFailure(repairNodeResult = null) {
  if (!isRepairNodeFailure(repairNodeResult)) {
    return false;
  }

  return [
    "invalid_repaired_draft_schema",
    "missing_repaired_draft",
    "invalid_repaired_draft_content_missing"
  ].includes(normalizeText(repairNodeResult?.failureReason));
}

function buildRepairSchemaFailureDraftCheckResult({
  runtimeExecutionBundleV2 = null,
  repairNodeResult = null,
  draftCheckNodeResult = null
} = {}) {
  const missingContracts = Array.isArray(repairNodeResult?.missingContracts)
    ? repairNodeResult.missingContracts.slice()
    : [];
  const repairHint = missingContracts.length > 0
    ? `repair 返回结构不合法，先把缺失或错位的字段补回合法 JSON；缺口：${missingContracts.join("、")}`
    : "repair 返回结构不合法，先把 repairedDraft.title、repairedDraft.body 和 repairDraftCheck.checkResult 拆回合法 JSON。";
  const priorCheckResult = draftCheckNodeResult?.checkResult || null;
  const priorIssues = Array.isArray(priorCheckResult?.issues)
    ? priorCheckResult.issues
      .map((item) => cloneJson(item))
      .filter(Boolean)
      .filter((item) => normalizeText(item?.issueType) !== "invalid_repaired_draft_schema")
    : [];
  const priorRepairPlan = isPlainObject(priorCheckResult?.repairPlan)
    ? cloneJson(priorCheckResult.repairPlan)
    : null;
  const priorActions = Array.isArray(priorRepairPlan?.actions)
    ? priorRepairPlan.actions
      .map((item) => cloneJson(item))
      .filter(Boolean)
      .filter((item) => normalizeText(item?.issueType) !== "invalid_repaired_draft_schema")
      .filter((item) => normalizeText(item?.targetPath) !== "output.schema")
    : [];

  return buildSyntheticDraftCheckExecutionResult({
    runtimeExecutionBundleV2,
    issues: [
      {
        issueType: "invalid_repaired_draft_schema",
        severity: "blocking",
        blocksDirectPass: true,
        repairHint
      },
      ...priorIssues
    ],
    repairPlan: compactObject({
      mode: normalizeText(priorRepairPlan?.mode) || "targeted_patch",
      preserveUntouchedContent: priorRepairPlan?.preserveUntouchedContent !== false,
      actions: [
        {
          issueType: "invalid_repaired_draft_schema",
          targetPath: "output.schema",
          actionType: "rewrite_structure",
          instruction: repairHint,
          constraints: [
            "顶层同时返回 repairedDraft 和 repairDraftCheck",
            "repairedDraft.title 与 repairedDraft.body 分开返回",
            "不要把 JSON、字段名或解释文字塞进 repairedDraft.body",
            "除结构纠正和既有 action 外，其余表达尽量保持原意"
          ]
        },
        ...priorActions
      ]
    }),
    checkerRequest: {
      checkerName: "tr-v2.synthetic-draft-check",
      checkMode: "repair_schema_recovery",
      provider: "deterministic",
      modelName: null
    },
    checkerResponse: {
      elapsedMs: 0,
      httpStatus: null,
      semanticAssistUsed: true,
      semanticResolution: "repair_schema_recovery"
    },
    source: "tr-v2.repair.schema_recovery"
  });
}

function isDraftCheckNodeFailure(draftCheckNodeResult = null) {
  return draftCheckNodeResult?.status === "failed";
}

function isRepairNodeFailure(repairNodeResult = null) {
  return repairNodeResult?.status === "failed";
}

function isFinisherNodeFailure(finisherNodeResult = null) {
  return finisherNodeResult?.status === "failed";
}

function isFailedDraftCheckResult(draftCheckNodeResult = null) {
  return draftCheckNodeResult?.status === "executed"
    && draftCheckNodeResult?.checkResult?.status === "fail";
}

function hasRepairClearedFailedDraftCheck(repairNodeResult = null) {
  if (repairNodeResult?.status !== "executed" || !isPlainObject(repairNodeResult?.repairedDraft)) {
    return false;
  }

  const clearCheckResult = readRuntimeV2RepairClearCheckResult(repairNodeResult);
  return isPlainObject(clearCheckResult)
    && clearCheckResult.status === "pass"
    && !hasRuntimeV2BlockingIssues(clearCheckResult);
}

function readRepairNodeRuntimeConfig(runtimeExecutionBundleV2 = null) {
  const nodeRuntimeConfig = runtimeExecutionBundleV2?.repairCard?.nodeRuntimeConfig || null;
  return isPlainObject(nodeRuntimeConfig) ? nodeRuntimeConfig : null;
}

function readRepairTriggerPolicy(runtimeExecutionBundleV2 = null) {
  const nodeRuntimeConfig = readRepairNodeRuntimeConfig(runtimeExecutionBundleV2);
  return isPlainObject(nodeRuntimeConfig?.activationPolicy)
    ? nodeRuntimeConfig.activationPolicy
    : null;
}

function readRepairRoundLimit(runtimeExecutionBundleV2 = null) {
  const nodeRuntimeConfig = readRepairNodeRuntimeConfig(runtimeExecutionBundleV2);
  const candidateValues = [
    nodeRuntimeConfig?.maxRounds,
    nodeRuntimeConfig?.maxRepairRounds,
    runtimeExecutionBundleV2?.runtimeStrategyPack?.recovery?.maxRepairRounds
  ];

  for (const candidate of candidateValues) {
    const parsed = Number(candidate);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }

  return 1;
}

function isSyncRepairAllowed(runtimeExecutionBundleV2 = null) {
  const nodeRuntimeConfig = readRepairNodeRuntimeConfig(runtimeExecutionBundleV2);
  return nodeRuntimeConfig?.syncRepairAllowed === true;
}

function shouldTriggerRepairExecution({
  runtimeExecutionBundleV2 = null,
  draftCheckNodeResult = null
}) {
  const triggerPolicy = readRepairTriggerPolicy(runtimeExecutionBundleV2);
  const syncRepairAllowed = isSyncRepairAllowed(runtimeExecutionBundleV2);
  const checkResult = draftCheckNodeResult?.checkResult || null;
  const draftCheckExecuted = draftCheckNodeResult?.status === "executed";
  if (!syncRepairAllowed || !triggerPolicy || typeof triggerPolicy !== "object") {
    return false;
  }

  const allowedStatuses = Array.isArray(triggerPolicy.statuses)
    ? triggerPolicy.statuses
    : [];
  const allowedIssueCounts = Array.isArray(triggerPolicy.issueCountFields)
    ? triggerPolicy.issueCountFields
    : [];
  const statusMatched = allowedStatuses.length > 0
    && typeof checkResult?.status === "string"
    && allowedStatuses.includes(checkResult.status);
  const issueCountMatched = allowedIssueCounts.some(
    (fieldName) => Number(checkResult?.[fieldName] || 0) > 0
  );
  const instructionMatched = triggerPolicy.requiresRepairInstruction === true
    ? checkResult?.repairInstructionPresent === true
    : false;

  return draftCheckExecuted && (statusMatched || issueCountMatched || instructionMatched);
}

function buildSkippedRepairNodeResult({
  runtimeExecutionBundleV2 = null,
  draftCheckNodeResult = null
}) {
  const baseResult = runRepairNode({
    runtimeExecutionBundleV2
  });

  if (baseResult.status !== "execution_not_configured") {
    return baseResult;
  }

  const syncRepairAllowed = isSyncRepairAllowed(runtimeExecutionBundleV2);
  const triggerPolicy = readRepairTriggerPolicy(runtimeExecutionBundleV2);
  const checkResultStatus = draftCheckNodeResult?.checkResult?.status || null;
  const failureReason = !syncRepairAllowed
    ? "repair_sync_policy_not_enabled"
    : (!triggerPolicy ? "repair_trigger_policy_missing" : "draft_check_no_repair_signal");

  return {
    ...baseResult,
    failureClass: "repair_not_triggered",
    failureReason,
    inputSourceTrace: {
      ...(baseResult.inputSourceTrace || {}),
      draftCheckResultStatus: checkResultStatus
    }
  };
}

function buildFormalMainlineChainSuccess({
  runtimeExecutionBundleV2,
  activeContextV2,
  prepareResult,
  bundleLoadResult,
  firstDraftNodeResult,
  draftCheckNodeResult,
  repairNodeResult,
  finisherNodeResult,
  postFinisherCheckNodeResult = null
}) {
  const nodeResults = {
    prepare: prepareResult,
    bundleLoad: bundleLoadResult,
    firstDraft: firstDraftNodeResult,
    draftCheck: draftCheckNodeResult,
    repair: repairNodeResult,
    finisher: finisherNodeResult,
    postFinisherCheck: postFinisherCheckNodeResult
  };
  const diagnostics = buildRuntimeDiagnostics({
    activeContextV2,
    runtimeExecutionBundleV2,
    nodeResults
  });

  return {
    status: "completed",
    failureStage: null,
    failureReason: null,
    nodeResults,
    diagnostics,
    firstDraftInput: buildFormalFirstDraftInput(firstDraftNodeResult)
  };
}

function buildFormalMainlineChainFailure({
  runtimeExecutionBundleV2,
  activeContextV2,
  prepareResult,
  bundleLoadResult,
  firstDraftNodeResult,
  draftCheckNodeResult,
  repairNodeResult,
  finisherNodeResult,
  postFinisherCheckNodeResult = null,
  failureStage,
  failureReason
}) {
  const nodeResults = {
    prepare: prepareResult,
    bundleLoad: bundleLoadResult,
    firstDraft: firstDraftNodeResult,
    draftCheck: draftCheckNodeResult,
    repair: repairNodeResult,
    finisher: finisherNodeResult,
    postFinisherCheck: postFinisherCheckNodeResult
  };
  const diagnostics = buildRuntimeDiagnostics({
    activeContextV2,
    runtimeExecutionBundleV2,
    nodeResults
  });

  return {
    status: "failed",
    failureStage,
    failureReason,
    nodeResults,
    diagnostics,
    firstDraftInput: buildFormalFirstDraftInput(firstDraftNodeResult)
  };
}

function buildRepairExecutionFailure({
  runtimeExecutionBundleV2,
  activeContextV2,
  prepareResult,
  bundleLoadResult,
  firstDraftNodeResult,
  draftCheckNodeResult,
  repairNodeResult,
  finisherNodeResult,
  failureReason
}) {
  return buildFormalMainlineChainFailure({
    runtimeExecutionBundleV2,
    activeContextV2,
    prepareResult,
    bundleLoadResult,
    firstDraftNodeResult,
    draftCheckNodeResult,
    repairNodeResult,
    finisherNodeResult,
    failureStage: "repair_execution",
    failureReason
  });
}

function buildFinisherExecutionFailure({
  runtimeExecutionBundleV2,
  activeContextV2,
  prepareResult,
  bundleLoadResult,
  firstDraftNodeResult,
  draftCheckNodeResult,
  repairNodeResult,
  finisherNodeResult,
  failureReason
}) {
  return buildFormalMainlineChainFailure({
    runtimeExecutionBundleV2,
    activeContextV2,
    prepareResult,
    bundleLoadResult,
    firstDraftNodeResult,
    draftCheckNodeResult,
    repairNodeResult,
    finisherNodeResult,
    failureStage: "finisher_execution",
    failureReason
  });
}

function buildPostFinisherCheckFailure({
  runtimeExecutionBundleV2,
  activeContextV2,
  prepareResult,
  bundleLoadResult,
  firstDraftNodeResult,
  draftCheckNodeResult,
  repairNodeResult,
  finisherNodeResult,
  postFinisherCheckNodeResult,
  failureReason
}) {
  return buildFormalMainlineChainFailure({
    runtimeExecutionBundleV2,
    activeContextV2,
    prepareResult,
    bundleLoadResult,
    firstDraftNodeResult,
    draftCheckNodeResult,
    repairNodeResult,
    finisherNodeResult,
    postFinisherCheckNodeResult,
    failureStage: "post_finisher_check",
    failureReason
  });
}

async function continueWithRepairAndFinisher({
  runtimeExecutionBundleV2,
  activeContextV2,
  prepareResult,
  bundleLoadResult,
  firstDraftNodeResult,
  draftCheckNodeResult,
  repairInvoker,
  checkerInvoker,
  finisherInvoker
}) {
  const repairRoundLimit = readRepairRoundLimit(runtimeExecutionBundleV2);
  let currentDraft = firstDraftNodeResult?.generatedDraft || null;
  let currentDraftCheckNodeResult = draftCheckNodeResult || null;
  const initialDraftCheckNodeResult = draftCheckNodeResult || null;
  let repairNodeResult = null;
  let finisherNodeResult = null;
  let postFinisherCheckNodeResult = null;
  let repairRoundCount = 0;

  while (true) {
    const shouldExecuteRepair = shouldTriggerRepairExecution({
      runtimeExecutionBundleV2,
      draftCheckNodeResult: currentDraftCheckNodeResult
    });

    if (!shouldExecuteRepair && !repairNodeResult) {
      repairNodeResult = buildSkippedRepairNodeResult({
        runtimeExecutionBundleV2,
        draftCheckNodeResult: currentDraftCheckNodeResult
      });
    }

    if (shouldExecuteRepair) {
      if (repairRoundCount >= repairRoundLimit) {
        return buildFormalMainlineChainFailure({
          runtimeExecutionBundleV2,
          activeContextV2,
          prepareResult,
          bundleLoadResult,
          firstDraftNodeResult,
          draftCheckNodeResult: initialDraftCheckNodeResult,
          repairNodeResult,
          finisherNodeResult,
          failureStage: "repair_round_limit_exhausted",
          failureReason: "repair_round_limit_exhausted"
        });
      }

      const attemptedRepairRoundCount = repairRoundCount + 1;
      repairNodeResult = runRepairNode({
        runtimeExecutionBundleV2,
        currentDraft,
        firstDraftExecutionResult: firstDraftNodeResult,
        draftCheckExecutionResult: currentDraftCheckNodeResult,
        repairInvoker: wrapRepairInvoker(
          repairInvoker,
          firstDraftNodeResult,
          currentDraftCheckNodeResult,
          currentDraft
        )
      });
      if (isPromiseLike(repairNodeResult)) {
        repairNodeResult = await repairNodeResult;
      }
      repairNodeResult = {
        ...repairNodeResult,
        repairRoundCount: attemptedRepairRoundCount
      };
      if (isRepairNodeFailure(repairNodeResult)) {
        if (attemptedRepairRoundCount < repairRoundLimit
          && isRecoverableRepairSchemaFailure(repairNodeResult)) {
          repairRoundCount = attemptedRepairRoundCount;
          currentDraftCheckNodeResult = buildRepairSchemaFailureDraftCheckResult({
            runtimeExecutionBundleV2,
            repairNodeResult,
            draftCheckNodeResult: currentDraftCheckNodeResult
          });
          continue;
        }
        return buildRepairExecutionFailure({
          runtimeExecutionBundleV2,
          activeContextV2,
          prepareResult,
          bundleLoadResult,
          firstDraftNodeResult,
          draftCheckNodeResult: initialDraftCheckNodeResult,
          repairNodeResult,
          finisherNodeResult: null,
          failureReason: repairNodeResult.failureReason || "repair_execution_failed"
        });
      }

      repairRoundCount = attemptedRepairRoundCount;
      currentDraft = repairNodeResult?.repairedDraft || currentDraft;
      currentDraftCheckNodeResult = readRuntimeV2RepairCheckExecution(repairNodeResult) || currentDraftCheckNodeResult;
      if (isFailedDraftCheckResult(currentDraftCheckNodeResult)) {
        continue;
      }
    }

    finisherNodeResult = runFinisherNode({
      runtimeExecutionBundleV2,
      currentDraft,
      firstDraftExecutionResult: firstDraftNodeResult,
      draftCheckExecutionResult: currentDraftCheckNodeResult,
      repairExecutionResult: repairNodeResult,
      finisherInvoker: wrapFinisherInvoker(
        finisherInvoker,
        firstDraftNodeResult,
        currentDraftCheckNodeResult,
        repairNodeResult
      )
    });
    if (isPromiseLike(finisherNodeResult)) {
      finisherNodeResult = await finisherNodeResult;
    }
    if (isFinisherNodeFailure(finisherNodeResult)) {
      return buildFinisherExecutionFailure({
        runtimeExecutionBundleV2,
        activeContextV2,
        prepareResult,
        bundleLoadResult,
        firstDraftNodeResult,
        draftCheckNodeResult: initialDraftCheckNodeResult,
        repairNodeResult,
        finisherNodeResult,
        failureReason: finisherNodeResult.failureReason || "finisher_execution_failed"
      });
    }

    postFinisherCheckNodeResult = runPostFinisherCheckNode({
      runtimeExecutionBundleV2,
      currentDraft: finisherNodeResult?.finalDraft || null,
      firstDraftExecutionResult: firstDraftNodeResult,
      checkerInvoker,
      finisherNodeResult,
      draftCheckNodeResult: currentDraftCheckNodeResult
    });
    if (isPromiseLike(postFinisherCheckNodeResult)) {
      postFinisherCheckNodeResult = await postFinisherCheckNodeResult;
    }
    if (isDraftCheckNodeFailure(postFinisherCheckNodeResult)) {
      return buildPostFinisherCheckFailure({
        runtimeExecutionBundleV2,
        activeContextV2,
        prepareResult,
        bundleLoadResult,
        firstDraftNodeResult,
        draftCheckNodeResult: initialDraftCheckNodeResult,
        repairNodeResult,
        finisherNodeResult,
        postFinisherCheckNodeResult,
        failureReason: postFinisherCheckNodeResult.failureReason || "post_finisher_check_execution_failed"
      });
    }
    if (hasRuntimeV2UnclearedCheckFailure({
      draftCheckExecution: postFinisherCheckNodeResult,
      repairExecution: null
    })) {
      if (repairRoundCount >= repairRoundLimit) {
        return buildPostFinisherCheckFailure({
          runtimeExecutionBundleV2,
          activeContextV2,
          prepareResult,
          bundleLoadResult,
          firstDraftNodeResult,
          draftCheckNodeResult: initialDraftCheckNodeResult,
          repairNodeResult,
          finisherNodeResult,
          postFinisherCheckNodeResult,
          failureReason: "repair_round_limit_exhausted"
        });
      }

      currentDraft = finisherNodeResult?.finalDraft || currentDraft;
      currentDraftCheckNodeResult = postFinisherCheckNodeResult;
      continue;
    }

    return buildFormalMainlineChainSuccess({
      runtimeExecutionBundleV2,
      activeContextV2,
      prepareResult,
      bundleLoadResult,
      firstDraftNodeResult,
      draftCheckNodeResult: initialDraftCheckNodeResult,
      repairNodeResult,
      finisherNodeResult,
      postFinisherCheckNodeResult
    });
  }
}

function runRuntimeV2FormalMainlineChain({
  runtimeExecutionBundleV2 = null,
  managedRequestV2 = null,
  activeContextV2 = null,
  providerInvoker = null,
  modelInvoker = null,
  checkerInvoker = null,
  repairInvoker = null,
  finisherInvoker = null
} = {}) {
  let prepareResult = null;
  let bundleLoadResult = null;
  let firstDraftNodeResult = null;
  let draftCheckNodeResult = null;
  let repairNodeResult = null;
  let finisherNodeResult = null;

  try {
    prepareResult = prepareRuntimeSession({
      managedRequestV2,
      activeContextV2,
      runtimeExecutionBundleV2
    });
    bundleLoadResult = loadRuntimeExecutionBundle({
      runtimeExecutionBundleV2
    });
    firstDraftNodeResult = runFirstDraftNode({
      runtimeExecutionBundleV2,
      activeContextV2,
      providerInvoker,
      modelInvoker
    });
    if (isPromiseLike(firstDraftNodeResult)) {
      return firstDraftNodeResult
        .then((resolvedFirstDraftNodeResult) => {
          firstDraftNodeResult = resolvedFirstDraftNodeResult;
          if (isFirstDraftNodeFailure(firstDraftNodeResult)) {
            if (isRecoverableFirstDraftSchemaFailure(firstDraftNodeResult, runtimeExecutionBundleV2)) {
              draftCheckNodeResult = buildSchemaFailureDraftCheckResult(firstDraftNodeResult, runtimeExecutionBundleV2);
              return continueWithRepairAndFinisher({
                runtimeExecutionBundleV2,
                activeContextV2,
                prepareResult,
                bundleLoadResult,
                firstDraftNodeResult,
                draftCheckNodeResult,
                repairInvoker,
                checkerInvoker,
                finisherInvoker
              });
            }
            return buildFormalMainlineChainFailure({
              runtimeExecutionBundleV2,
              activeContextV2,
              prepareResult,
              bundleLoadResult,
              firstDraftNodeResult,
              draftCheckNodeResult,
              repairNodeResult,
              finisherNodeResult,
              failureStage: "first_draft_execution",
              failureReason: firstDraftNodeResult.failureReason || "first_draft_execution_failed"
            });
          }
          draftCheckNodeResult = runDraftCheckNode({
            runtimeExecutionBundleV2,
            checkerInvoker: wrapDraftCheckInvoker(checkerInvoker, firstDraftNodeResult)
          });
          if (isPromiseLike(draftCheckNodeResult)) {
            return draftCheckNodeResult
              .then((resolvedDraftCheckNodeResult) => {
                draftCheckNodeResult = resolvedDraftCheckNodeResult;
                if (isDraftCheckNodeFailure(draftCheckNodeResult)) {
                  return buildFormalMainlineChainFailure({
                    runtimeExecutionBundleV2,
                    activeContextV2,
                    prepareResult,
                    bundleLoadResult,
                    firstDraftNodeResult,
                    draftCheckNodeResult,
                    repairNodeResult,
                    finisherNodeResult,
                    failureStage: "draft_check_execution",
                    failureReason: draftCheckNodeResult.failureReason || "draft_check_execution_failed"
                  });
                }
                return continueWithRepairAndFinisher({
                  runtimeExecutionBundleV2,
                  activeContextV2,
                  prepareResult,
                  bundleLoadResult,
                  firstDraftNodeResult,
                  draftCheckNodeResult,
                  repairInvoker,
                  checkerInvoker,
                  finisherInvoker
                });
              })
              .catch((error) => buildFormalMainlineChainFailure({
                runtimeExecutionBundleV2,
                activeContextV2,
                prepareResult,
                bundleLoadResult,
                firstDraftNodeResult,
                draftCheckNodeResult,
                repairNodeResult,
                finisherNodeResult,
                failureStage: "draft_check_execution",
                failureReason: error instanceof Error ? error.message : String(error || "draft_check_execution_failed")
              }));
          }
          if (isDraftCheckNodeFailure(draftCheckNodeResult)) {
            return buildFormalMainlineChainFailure({
              runtimeExecutionBundleV2,
              activeContextV2,
              prepareResult,
              bundleLoadResult,
              firstDraftNodeResult,
              draftCheckNodeResult,
              repairNodeResult: null,
              finisherNodeResult: null,
              failureStage: "draft_check_execution",
              failureReason: draftCheckNodeResult.failureReason || "draft_check_execution_failed"
            });
          }
          return continueWithRepairAndFinisher({
            runtimeExecutionBundleV2,
            activeContextV2,
            prepareResult,
            bundleLoadResult,
            firstDraftNodeResult,
            draftCheckNodeResult,
            repairInvoker,
            checkerInvoker,
            finisherInvoker
          });
        })
        .catch((error) => {
          return buildFormalMainlineChainFailure({
            runtimeExecutionBundleV2,
            activeContextV2,
            prepareResult,
            bundleLoadResult,
            firstDraftNodeResult,
            draftCheckNodeResult,
            repairNodeResult,
            finisherNodeResult,
            failureStage: "first_draft_execution",
            failureReason: error instanceof Error ? error.message : String(error || "first_draft_execution_failed")
          });
        });
    }
    if (isFirstDraftNodeFailure(firstDraftNodeResult)) {
      if (isRecoverableFirstDraftSchemaFailure(firstDraftNodeResult, runtimeExecutionBundleV2)) {
        draftCheckNodeResult = buildSchemaFailureDraftCheckResult(firstDraftNodeResult, runtimeExecutionBundleV2);
        return continueWithRepairAndFinisher({
          runtimeExecutionBundleV2,
          activeContextV2,
          prepareResult,
          bundleLoadResult,
          firstDraftNodeResult,
          draftCheckNodeResult,
          repairInvoker,
          checkerInvoker,
          finisherInvoker
        });
      }
      return buildFormalMainlineChainFailure({
        runtimeExecutionBundleV2,
        activeContextV2,
        prepareResult,
        bundleLoadResult,
        firstDraftNodeResult,
        draftCheckNodeResult,
        repairNodeResult,
        finisherNodeResult,
        failureStage: "first_draft_execution",
        failureReason: firstDraftNodeResult.failureReason || "first_draft_execution_failed"
      });
    }
    draftCheckNodeResult = runDraftCheckNode({
      runtimeExecutionBundleV2,
      checkerInvoker: wrapDraftCheckInvoker(checkerInvoker, firstDraftNodeResult)
    });
    if (isPromiseLike(draftCheckNodeResult)) {
      return draftCheckNodeResult
        .then((resolvedDraftCheckNodeResult) => {
          draftCheckNodeResult = resolvedDraftCheckNodeResult;
          if (isDraftCheckNodeFailure(draftCheckNodeResult)) {
            return buildFormalMainlineChainFailure({
              runtimeExecutionBundleV2,
              activeContextV2,
              prepareResult,
              bundleLoadResult,
              firstDraftNodeResult,
              draftCheckNodeResult,
              repairNodeResult,
              finisherNodeResult,
              failureStage: "draft_check_execution",
              failureReason: draftCheckNodeResult.failureReason || "draft_check_execution_failed"
            });
          }
          return continueWithRepairAndFinisher({
            runtimeExecutionBundleV2,
            activeContextV2,
            prepareResult,
            bundleLoadResult,
            firstDraftNodeResult,
            draftCheckNodeResult,
            repairInvoker,
            checkerInvoker,
            finisherInvoker
          });
        })
        .catch((error) => buildFormalMainlineChainFailure({
          runtimeExecutionBundleV2,
          activeContextV2,
          prepareResult,
          bundleLoadResult,
          firstDraftNodeResult,
          draftCheckNodeResult,
          repairNodeResult,
          finisherNodeResult,
          failureStage: "draft_check_execution",
          failureReason: error instanceof Error ? error.message : String(error || "draft_check_execution_failed")
        }));
    }
    if (isDraftCheckNodeFailure(draftCheckNodeResult)) {
      return buildFormalMainlineChainFailure({
        runtimeExecutionBundleV2,
        activeContextV2,
        prepareResult,
        bundleLoadResult,
        firstDraftNodeResult,
        draftCheckNodeResult,
        repairNodeResult,
        finisherNodeResult,
        failureStage: "draft_check_execution",
        failureReason: draftCheckNodeResult.failureReason || "draft_check_execution_failed"
      });
    }
    return continueWithRepairAndFinisher({
      runtimeExecutionBundleV2,
      activeContextV2,
      prepareResult,
      bundleLoadResult,
      firstDraftNodeResult,
      draftCheckNodeResult,
      repairInvoker,
      checkerInvoker,
      finisherInvoker
    });
  } catch (error) {
    return buildFormalMainlineChainFailure({
      runtimeExecutionBundleV2,
      activeContextV2,
      prepareResult,
      bundleLoadResult,
      firstDraftNodeResult,
      draftCheckNodeResult,
      repairNodeResult,
      finisherNodeResult,
      failureStage: "runtime_v2_formal_chain",
      failureReason: error instanceof Error ? error.message : String(error || "runtime_v2_formal_chain_failed")
    });
  }
}

function buildRuntimeV2FormalPrepareView(formalPrepare) {
  if (!formalPrepare) {
    return null;
  }

  const formalMainlineStatus = formalPrepare.formalMainlineStatus || "not_started";
  const bundleSummaryV2 = formalPrepare.bundleSummaryV2 || null;

  return {
    formalStatus: formalPrepare.formalStatus,
    factAdmissionSnapshotPresent: formalPrepare.factAdmissionSnapshotPresent,
    managedRequestV2Present: formalPrepare.managedRequestV2Present,
    packSelectionPresent: formalPrepare.packSelectionPresent,
    requestAdaptationPresent: formalPrepare.requestAdaptationPresent,
    activeContextDiagnostics: formalPrepare.activeContextDiagnostics || null,
    formalMainlineStatus,
    formalMainlineFailureStage: formalPrepare.formalMainlineFailureStage || null,
    formalMainlineFailureReason: formalPrepare.formalMainlineFailureReason || null,
    formalMainline: {
      status: formalMainlineStatus,
      failureStage: formalPrepare.formalMainlineFailureStage || null,
      failureReason: formalPrepare.formalMainlineFailureReason || null,
      bundlePresent: formalPrepare.formalBundlePresent === true,
      bundleSummaryV2,
      activeContextV2: formalPrepare.activeContextV2 || null,
      activeContextV2Summary: formalPrepare.activeContextV2Summary || null,
      runtimeExecutionBundleV2: formalPrepare.runtimeExecutionBundleV2 || null,
      firstDraftInput: formalPrepare.firstDraftInput || null
    },
    failureStage: formalPrepare.failureStage,
    failureReason: formalPrepare.failureReason
  };
}

function buildRuntimeV2FormalChain({
  sessionRecord,
  providerInvoker = null,
  modelInvoker = null,
  checkerInvoker = null,
  repairInvoker = null,
  finisherInvoker = null
} = {}) {
  const prepareContext = sessionRecord?.prepareContext || {};
  const formalPrepare = prepareContext.runtimeV2FormalPrepare || null;
  if (!formalPrepare) {
    return null;
  }

  const runtimeExecutionBundleV2 = formalPrepare.runtimeExecutionBundleV2 || null;
  const activeContextV2 = formalPrepare.activeContextV2 || null;
  const managedRequestV2 = formalPrepare.preparedRequestV2 || null;
  const formalMainlineBundlePresent = Boolean(
    formalPrepare.formalBundlePresent === true
    && runtimeExecutionBundleV2?.bundleSummary?.bundlePresent
  );
  const formalMainlineBundleMissing = !runtimeExecutionBundleV2;
  const formalMainlineStatus = formalMainlineBundlePresent
    ? (formalPrepare.formalMainlineStatus || "prepared")
    : "failed";
  const formalMainlineFailureStage = formalMainlineBundleMissing
    ? "runtime_execution_bundle_v2"
    : (formalPrepare.formalMainlineFailureStage || null);
  const formalMainlineFailureReason = formalMainlineBundleMissing
    ? "missing_runtime_execution_bundle_v2"
    : (formalPrepare.formalMainlineFailureReason || null);
  const baseChain = {
    formalStatus: formalMainlineBundlePresent ? "skipped" : "failed",
    activeContextDiagnostics: formalPrepare.activeContextDiagnostics || null,
    failureStage: formalMainlineBundlePresent ? null : formalMainlineFailureStage,
    failureReason: formalMainlineBundlePresent ? null : formalMainlineFailureReason,
    nodeResults: null,
    diagnostics: null,
    formalMainlineStatus,
    formalMainline: {
      status: formalMainlineBundlePresent ? "ready" : formalMainlineStatus,
      failureStage: formalMainlineFailureStage,
      failureReason: formalMainlineFailureReason,
      bundlePresent: formalMainlineBundlePresent,
      bundleSummaryV2: formalPrepare.bundleSummaryV2 || null,
      activeContextV2Summary: formalPrepare.activeContextV2Summary || null,
      firstDraftCardPresent: Boolean(runtimeExecutionBundleV2?.firstDraftCard),
      draftCheckCardPresent: Boolean(runtimeExecutionBundleV2?.draftCheckCard),
      repairCardPresent: Boolean(runtimeExecutionBundleV2?.repairCard),
      finisherCardPresent: Boolean(runtimeExecutionBundleV2?.finisherCard),
      firstDraftInput: null,
      nodeResults: null
    }
  };

  if (!formalMainlineBundlePresent) {
    return baseChain;
  }

  const formalChainResult = runRuntimeV2FormalMainlineChain({
    runtimeExecutionBundleV2,
    managedRequestV2,
    activeContextV2,
    providerInvoker,
    modelInvoker,
    checkerInvoker,
    repairInvoker,
    finisherInvoker
  });

  if (isPromiseLike(formalChainResult)) {
    return formalChainResult.then((resolvedFormalChainResult) => buildRuntimeV2FormalChainResult({
      baseChain,
      formalChainResult: resolvedFormalChainResult
    }));
  }

  return buildRuntimeV2FormalChainResult({
    baseChain,
    formalChainResult
  });
}

function buildRuntimeV2FormalChainResult({ baseChain, formalChainResult }) {
  if (formalChainResult.status === "completed") {
    return {
      ...baseChain,
      formalStatus: "completed",
      nodeResults: formalChainResult.nodeResults,
      diagnostics: formalChainResult.diagnostics,
      formalMainlineStatus: "completed",
      formalMainline: {
        ...baseChain.formalMainline,
        status: "completed",
        firstDraftInput: formalChainResult.firstDraftInput || null,
        nodeResults: formalChainResult.nodeResults
      }
    };
  }

  return {
    ...baseChain,
    formalStatus: "failed",
    failureStage: formalChainResult.failureStage,
    failureReason: formalChainResult.failureReason,
    nodeResults: formalChainResult.nodeResults,
    diagnostics: formalChainResult.diagnostics,
    formalMainlineStatus: "failed",
    formalMainline: {
      ...baseChain.formalMainline,
      status: "failed",
      failureStage: formalChainResult.failureStage,
      failureReason: formalChainResult.failureReason,
      firstDraftInput: formalChainResult.firstDraftInput || null,
      nodeResults: formalChainResult.nodeResults
    }
  };
}

function attachRuntimeV2FormalChain(result, runtimeV2FormalChain) {
  if (!runtimeV2FormalChain) {
    return result;
  }
  return {
    ...result,
    runtimeV2Formal: {
      chain: runtimeV2FormalChain
    }
  };
}

module.exports = {
  buildFormalFirstDraftInput,
  buildRuntimeV2FormalChainInvokers,
  evaluateRuntimeV2FinalReleaseGate,
  runRuntimeV2FormalMainChain,
  runRuntimeV2FormalMainlineChain,
  buildRuntimeV2FormalPrepareView,
  buildRuntimeV2FormalChain,
  attachRuntimeV2FormalChain
};
