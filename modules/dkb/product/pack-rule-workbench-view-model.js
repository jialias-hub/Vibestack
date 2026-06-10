"use strict";

const DRAFT_SAFETY_BOUNDARY = Object.freeze({
  canAffectPack: false,
  requiresHumanReview: true,
  canWritePackFile: false,
  canPublish: false,
  emitsPatchArtifact: false,
  emitsCompiledArtifact: false
});

function cloneJson(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function uniqueTextList(items = []) {
  const list = Array.isArray(items)
    ? items
    : String(items || "").split(/\r?\n/u);
  return Array.from(new Set(list.map(normalizeText).filter(Boolean)));
}

function compactObject(value = {}) {
  return Object.fromEntries(
    Object.entries(value).filter(([, item]) => {
      if (item === null || item === undefined) {
        return false;
      }
      if (Array.isArray(item)) {
        return item.length > 0;
      }
      if (typeof item === "string") {
        return item.trim().length > 0;
      }
      if (typeof item === "object") {
        return Object.keys(item).length > 0;
      }
      return true;
    })
  );
}

function normalizeAdapterRegistry(adapters = {}) {
  if (Array.isArray(adapters)) {
    return Object.fromEntries(adapters
      .filter((adapter) => adapter?.targetPackRef)
      .map((adapter) => [adapter.targetPackRef, adapter]));
  }
  if (adapters && typeof adapters === "object") {
    return adapters;
  }
  return {};
}

function resolveWorkbenchAdapter({ targetPackRef = null, adapters = {} } = {}) {
  const registry = normalizeAdapterRegistry(adapters);
  const registeredRefs = Object.keys(registry);
  const requestedRef = normalizeText(targetPackRef) || registeredRefs[0] || null;
  const adapter = requestedRef ? registry[requestedRef] : null;

  if (!adapter) {
    throw new Error(`unsupported_pack_rule_workbench_target:${requestedRef || "missing_target_pack_ref"}`);
  }
  for (const methodName of [
    "loadSourceAssets",
    "normalizeSelection",
    "buildSelectorOptions",
    "buildFactCapabilityTemplates",
    "buildPrepare",
    "applyRuleDraft"
  ]) {
    if (typeof adapter[methodName] !== "function") {
      throw new Error(`invalid_pack_rule_workbench_adapter:${requestedRef}:${methodName}`);
    }
  }

  return adapter;
}

function pointText(point = {}) {
  return normalizeText(point.coreMeaning || point.semanticLabel || point.expressionHint || point.text);
}

function mapPoint(point = {}, options = {}) {
  const draftPreview = options.draftPreview === true;
  return {
    pointId: point.pointId || null,
    text: pointText(point),
    authorityLevel: draftPreview ? "draft_preview" : point.authorityLevel || null,
    obligationStrength: point.obligationStrength || null,
    blockingEligible: point.blockingEligible === true,
    requiresHumanReview: draftPreview ? true : point.requiresHumanReview === true,
    canAffectPack: draftPreview ? false : point.canAffectPack === true
  };
}

function readRuleSetFromPrepare(prepare, options = {}) {
  const firstDraftCard = prepare.runtimeExecutionBundleV2?.firstDraftCard || {};
  const draftCheckCard = prepare.runtimeExecutionBundleV2?.draftCheckCard || {};
  const generation = firstDraftCard.generationObligations || {};
  const output = generation.outputContract || {};
  const expressionPolicy = generation.expressionPolicy || {};
  const validation = draftCheckCard.validationObligations || {};
  const messages = prepare.firstDraftNodeResult?.modelMessageContract?.messages || [];

  return {
    source: "pack_policy",
    requiredCorePoints: (Array.isArray(generation.requiredCorePoints)
      ? generation.requiredCorePoints
      : []).map((point) => mapPoint(point, options)),
    candidateCorePoints: (Array.isArray(generation.candidateCorePoints)
      ? generation.candidateCorePoints
      : []).map((point) => mapPoint(point, options)),
    optionalSupportPoints: (Array.isArray(generation.optionalSupportPoints)
      ? generation.optionalSupportPoints
      : []).map((point) => mapPoint(point, options)),
    deliveryProfile: {
      titleInstruction: output.titleInstruction || null,
      targetLengthRange: Array.isArray(output.targetLengthRange) ? output.targetLengthRange.slice() : [],
      maxActionPointCount: output.maxActionPointCount || null
    },
    audienceProfile: {
      toneRequirement: generation.audienceExecutionContract?.toneRequirement || null,
      addressSignals: Array.isArray(generation.audienceExecutionContract?.directAddressSignals)
        ? generation.audienceExecutionContract.directAddressSignals.slice()
        : [],
      openingSignals: Array.isArray(generation.openingRequirement?.acceptedSignals)
        ? generation.openingRequirement.acceptedSignals.slice()
        : []
    },
    expressionPolicy: {
      contextualTaskLabel: expressionPolicy.taskSceneLabel || null,
      toneGuidance: expressionPolicy.toneGuidance || null,
      bannedExpressionSignals: Array.isArray(expressionPolicy.forbiddenSceneFrames)
        ? expressionPolicy.forbiddenSceneFrames.slice()
        : [],
      forbiddenOpeningFrames: [],
      replacementExpressionSignals: []
    },
    dynamicFactRequirements: [],
    contextualContent: [],
    validationSummary: {
      requiredPointIds: Array.isArray(validation.requiredPointIds) ? validation.requiredPointIds.slice() : [],
      candidatePointIds: Array.isArray(validation.candidatePointIds) ? validation.candidatePointIds.slice() : [],
      blockingIssueTypes: Array.isArray(validation.blockingIssueTypes) ? validation.blockingIssueTypes.slice() : []
    },
    firstDraftPrompt: {
      system: messages.find((message) => message?.role === "system")?.content || "",
      user: messages.find((message) => message?.role === "user")?.content || ""
    }
  };
}

function draftFromRuleSet(ruleSet) {
  return {
    requiredCorePointTexts: ruleSet.requiredCorePoints.map((point) => point.text),
    candidateCorePointTexts: ruleSet.candidateCorePoints.map((point) => point.text),
    optionalSupportPointTexts: ruleSet.optionalSupportPoints.map((point) => point.text),
    deliveryProfileDraft: {
      targetWordCount: Array.isArray(ruleSet.deliveryProfile.targetLengthRange)
        ? ruleSet.deliveryProfile.targetLengthRange[1] || ruleSet.deliveryProfile.targetLengthRange[0] || null
        : null,
      hardCeiling: Array.isArray(ruleSet.deliveryProfile.targetLengthRange)
        ? ruleSet.deliveryProfile.targetLengthRange[1] || null
        : null,
      maxActionPointCount: ruleSet.deliveryProfile.maxActionPointCount || null
    },
    audienceProfileOverrides: {
      toneRequirement: ruleSet.audienceProfile.toneRequirement || "",
      preferredAddressSignals: ruleSet.audienceProfile.addressSignals.slice(),
      openingSignals: ruleSet.audienceProfile.openingSignals.slice()
    },
    expressionPolicyDraft: {
      contextualTaskLabel: ruleSet.expressionPolicy.contextualTaskLabel || "",
      toneGuidance: ruleSet.expressionPolicy.toneGuidance || "",
      bannedExpressionSignals: ruleSet.expressionPolicy.bannedExpressionSignals.slice(),
      forbiddenOpeningFrames: [],
      replacementExpressionSignals: []
    },
    dynamicFactRequirementsDraft: [],
    contextualContentDraft: []
  };
}

function normalizeReplacementSignals(items = []) {
  if (!Array.isArray(items)) {
    return [];
  }
  return items.map((item) => {
    if (typeof item === "string") {
      const [targetSignal, replacementSignal] = item.split("=>").map(normalizeText);
      return compactObject({
        targetSignal,
        replacementSignal
      });
    }
    if (!item || typeof item !== "object") {
      return null;
    }
    return compactObject({
      targetSignal: normalizeText(item.targetSignal),
      replacementSignal: normalizeText(item.replacementSignal),
      replacementReason: normalizeText(item.replacementReason)
    });
  }).filter((item) => item && (item.targetSignal || item.replacementSignal));
}

function normalizeDraftObjects(items = [], prefix, normalizer) {
  if (!Array.isArray(items)) {
    return [];
  }
  return items.map((item, index) => {
    const raw = typeof item === "string" ? { description: item } : item;
    if (!raw || typeof raw !== "object") {
      return null;
    }
    return normalizer(raw, `${prefix}_${String(index + 1).padStart(2, "0")}`);
  }).filter(Boolean);
}

function normalizeTemplateDraft(draft = {}) {
  const source = draft && typeof draft === "object" ? draft : {};
  return compactObject({
    dynamicFactRequirementsDraft: normalizeDynamicFactRequirements(source.dynamicFactRequirementsDraft || []),
    contextualContentDraft: normalizeContextualContent(source.contextualContentDraft || [])
  });
}

function normalizeFactCapabilityTemplates(items = []) {
  if (!Array.isArray(items)) {
    return [];
  }
  return items.map((item) => {
    if (!item || typeof item !== "object") {
      return null;
    }
    const templateId = normalizeText(item.templateId || item.templateRef || item.id);
    if (!templateId) {
      return null;
    }
    return compactObject({
      templateId,
      label: normalizeText(item.label || templateId),
      description: normalizeText(item.description),
      capabilityKind: normalizeText(item.capabilityKind),
      sourcePolicy: item.sourcePolicy && typeof item.sourcePolicy === "object" ? cloneJson(item.sourcePolicy) : null,
      draft: normalizeTemplateDraft(item.draft || {})
    });
  }).filter(Boolean);
}

function normalizeDynamicFactRequirements(items = []) {
  return normalizeDraftObjects(items, "fact_requirement", (item, generatedId) => compactObject({
    requirementId: normalizeText(item.requirementId) || generatedId,
    templateId: normalizeText(item.templateId || item.templateRef),
    factRequirementType: normalizeText(item.factRequirementType || item.requirementType || item.description),
    verificationIntent: normalizeText(item.verificationIntent) || "verify_before_model_use",
    freshnessPolicy: normalizeText(item.freshnessPolicy) || "requires_current_evidence",
    contextSignal: normalizeText(item.contextSignal),
    deliveryProfileRef: normalizeText(item.deliveryProfileRef),
    factBinding: item.factBinding && typeof item.factBinding === "object" ? cloneJson(item.factBinding) : null,
    applicabilityScope: item.applicabilityScope && typeof item.applicabilityScope === "object" ? cloneJson(item.applicabilityScope) : null,
    sourcePolicy: item.sourcePolicy && typeof item.sourcePolicy === "object" ? cloneJson(item.sourcePolicy) : null,
    canAffectPack: false,
    requiresHumanReview: true
  }));
}

function normalizeContextualContent(items = []) {
  return normalizeDraftObjects(items, "contextual_content", (item, generatedId) => compactObject({
    contentId: normalizeText(item.contentId) || generatedId,
    templateId: normalizeText(item.templateId || item.templateRef),
    contextSignal: normalizeText(item.contextSignal || item.description),
    contentRole: normalizeText(item.contentRole) || "model_facing_context_hint",
    modelFacingInstruction: normalizeText(item.modelFacingInstruction || item.instruction || item.description),
    factBinding: item.factBinding && typeof item.factBinding === "object" ? cloneJson(item.factBinding) : null,
    applicabilityScope: item.applicabilityScope && typeof item.applicabilityScope === "object" ? cloneJson(item.applicabilityScope) : null,
    sourcePolicy: item.sourcePolicy && typeof item.sourcePolicy === "object" ? cloneJson(item.sourcePolicy) : null,
    canAffectPack: false,
    requiresHumanReview: true
  }));
}

function normalizeRuleDraft(ruleDraft, baseDraft) {
  const source = ruleDraft && typeof ruleDraft === "object" ? ruleDraft : {};
  const base = baseDraft || {};
  const expressionDraft = source.expressionPolicyDraft || {};

  return {
    requiredCorePointTexts: Array.isArray(source.requiredCorePointTexts)
      ? uniqueTextList(source.requiredCorePointTexts)
      : (base.requiredCorePointTexts || []).slice(),
    candidateCorePointTexts: Array.isArray(source.candidateCorePointTexts)
      ? uniqueTextList(source.candidateCorePointTexts)
      : (base.candidateCorePointTexts || []).slice(),
    optionalSupportPointTexts: Array.isArray(source.optionalSupportPointTexts)
      ? uniqueTextList(source.optionalSupportPointTexts)
      : (base.optionalSupportPointTexts || []).slice(),
    deliveryProfileDraft: {
      ...(base.deliveryProfileDraft || {}),
      ...(source.deliveryProfileDraft && typeof source.deliveryProfileDraft === "object" ? source.deliveryProfileDraft : {})
    },
    audienceProfileOverrides: {
      ...(base.audienceProfileOverrides || {}),
      ...(source.audienceProfileOverrides && typeof source.audienceProfileOverrides === "object" ? source.audienceProfileOverrides : {})
    },
    expressionPolicyDraft: {
      ...(base.expressionPolicyDraft || {}),
      ...(expressionDraft && typeof expressionDraft === "object" ? expressionDraft : {}),
      replacementExpressionSignals: normalizeReplacementSignals(expressionDraft.replacementExpressionSignals || base.expressionPolicyDraft?.replacementExpressionSignals || [])
    },
    dynamicFactRequirementsDraft: normalizeDynamicFactRequirements(
      source.dynamicFactRequirementsDraft || base.dynamicFactRequirementsDraft || []
    ),
    contextualContentDraft: normalizeContextualContent(
      source.contextualContentDraft || base.contextualContentDraft || []
    )
  };
}

function buildCompileDiagnostics(prepare) {
  return {
    formalMainlineStatus: prepare.formalMainlineStatus || null,
    bundlePresent: prepare.bundleSummaryV2?.bundlePresent === true,
    missingContracts: Array.isArray(prepare.bundleSummaryV2?.missingContracts)
      ? prepare.bundleSummaryV2.missingContracts.slice()
      : [],
    firstDraftMessageStatus: prepare.firstDraftNodeResult?.modelMessageContract?.messageContractStatus || null,
    activeContextStatus: prepare.activeContextV2?.formalInputStatus || null
  };
}

function validateDraft({ currentRuleSet, previewRuleSet, ruleDraft }) {
  const issues = [];
  const requiredTexts = Array.isArray(ruleDraft.requiredCorePointTexts)
    ? uniqueTextList(ruleDraft.requiredCorePointTexts)
    : previewRuleSet.requiredCorePoints.map((point) => point.text);
  const candidateTexts = Array.isArray(ruleDraft.candidateCorePointTexts)
    ? uniqueTextList(ruleDraft.candidateCorePointTexts)
    : previewRuleSet.candidateCorePoints.map((point) => point.text);

  if (requiredTexts.length === 0 && candidateTexts.length === 0) {
    issues.push({
      issueType: "empty_generation_points",
      severity: "blocking",
      message: "强规则和候选核心点不能同时为空。"
    });
  }

  const maxActionPointCount = previewRuleSet.deliveryProfile.maxActionPointCount;
  if (maxActionPointCount && requiredTexts.length > maxActionPointCount) {
    issues.push({
      issueType: "required_points_exceed_action_limit",
      severity: "warning",
      message: `强规则数量 ${requiredTexts.length} 超过主要行动点上限 ${maxActionPointCount}，模型可能会写得拥挤。`
    });
  }

  if (Array.isArray(ruleDraft.requiredCorePointTexts) && requiredTexts.length !== currentRuleSet.requiredCorePoints.length) {
    issues.push({
      issueType: "required_rule_count_changed",
      severity: "review",
      message: "强规则数量发生变化，需要人工确认后才能进入正式 Pack。"
    });
  }

  for (const requirement of ruleDraft.dynamicFactRequirementsDraft || []) {
    if (!requirement.factRequirementType && !requirement.factBinding) {
      issues.push({
        issueType: "dynamic_fact_requirement_incomplete",
        severity: "review",
        message: "动态事实需求需要声明需求类型或 factBinding，才能进入人工审查。"
      });
    }
  }

  return issues;
}

function stringifyDraftValue(value) {
  if (value === null || value === undefined) {
    return "";
  }
  if (typeof value === "string") {
    return value;
  }
  return JSON.stringify(value);
}

function buildDraftSection(sectionId, title, lines) {
  const cleanLines = uniqueTextList(lines);
  if (cleanLines.length === 0) {
    return null;
  }
  return {
    sectionId,
    title,
    lines: cleanLines,
    canAffectPack: false,
    requiresHumanReview: true
  };
}

function buildExpressionDraftSection(ruleDraft) {
  const expressionDraft = ruleDraft.expressionPolicyDraft || {};
  const audienceOverrides = ruleDraft.audienceProfileOverrides || {};
  const replacementSignals = normalizeReplacementSignals(expressionDraft.replacementExpressionSignals);
  const lines = [
    normalizeText(audienceOverrides.toneRequirement).length > 0
      ? `语气要求：${normalizeText(audienceOverrides.toneRequirement)}`
      : null,
    normalizeText(expressionDraft.toneGuidance).length > 0
      ? `语气说明：${normalizeText(expressionDraft.toneGuidance)}`
      : null,
    ...uniqueTextList(audienceOverrides.preferredAddressSignals).map((item) => `优先称呼：${item}`),
    ...uniqueTextList(audienceOverrides.openingSignals).map((item) => `开头参考：${item}`),
    ...uniqueTextList(expressionDraft.bannedExpressionSignals).map((item) => `禁用表达：${item}`),
    ...uniqueTextList(expressionDraft.forbiddenOpeningFrames).map((item) => `禁用开头框架：${item}`),
    ...replacementSignals.map((item) => [
      item.targetSignal ? `替换目标：${item.targetSignal}` : null,
      item.replacementSignal ? `替换为：${item.replacementSignal}` : null,
      item.replacementReason ? `原因：${item.replacementReason}` : null
    ].filter(Boolean).join("；"))
  ];
  return buildDraftSection("expression_policy_draft", "表达策略草案", lines);
}

function buildDynamicFactDraftSection(ruleDraft) {
  const lines = (ruleDraft.dynamicFactRequirementsDraft || []).map((item) => [
    `需求：${item.requirementId}`,
    item.templateId ? `模板：${item.templateId}` : null,
    item.factRequirementType ? `类型：${item.factRequirementType}` : null,
    item.verificationIntent ? `核验意图：${item.verificationIntent}` : null,
    item.freshnessPolicy ? `时效策略：${item.freshnessPolicy}` : null,
    item.contextSignal ? `上下文信号：${item.contextSignal}` : null,
    item.factBinding ? `事实绑定：${stringifyDraftValue(item.factBinding)}` : null,
    item.applicabilityScope ? `适用范围：${stringifyDraftValue(item.applicabilityScope)}` : null,
    item.sourcePolicy ? `来源策略：${stringifyDraftValue(item.sourcePolicy)}` : null
  ].filter(Boolean).join("；"));
  return buildDraftSection("dynamic_fact_requirements_draft", "动态事实需求草案", lines);
}

function buildContextualContentDraftSection(ruleDraft) {
  const lines = (ruleDraft.contextualContentDraft || []).map((item) => [
    `内容：${item.contentId}`,
    item.templateId ? `模板：${item.templateId}` : null,
    item.contextSignal ? `上下文信号：${item.contextSignal}` : null,
    item.contentRole ? `内容角色：${item.contentRole}` : null,
    item.modelFacingInstruction ? `模型侧说明：${item.modelFacingInstruction}` : null,
    item.factBinding ? `事实绑定：${stringifyDraftValue(item.factBinding)}` : null,
    item.applicabilityScope ? `适用范围：${stringifyDraftValue(item.applicabilityScope)}` : null,
    item.sourcePolicy ? `来源策略：${stringifyDraftValue(item.sourcePolicy)}` : null
  ].filter(Boolean).join("；"));
  return buildDraftSection("contextual_content_draft", "上下文特色内容草案", lines);
}

function buildModelFacingDraftPreview({ basePrompt, ruleDraft, includeDraftSections }) {
  const sections = [
    buildDraftSection("draft_safety_boundary", "草案边界", [
      "本预览只用于人工审查，不写入正式 Pack。",
      "所有草案项 canAffectPack=false，requiresHumanReview=true。"
    ]),
    includeDraftSections ? buildExpressionDraftSection(ruleDraft) : null,
    includeDraftSections ? buildDynamicFactDraftSection(ruleDraft) : null,
    includeDraftSections ? buildContextualContentDraftSection(ruleDraft) : null
  ].filter(Boolean);
  const draftAppendix = sections.map((section) => [
    `【${section.title}】`,
    ...section.lines.map((line) => `- ${line}`)
  ].join("\n")).join("\n\n");
  const user = [basePrompt.user, draftAppendix].filter(Boolean).join("\n\n");

  return {
    source: "pack_rule_workbench_draft",
    canAffectPack: false,
    requiresHumanReview: true,
    messages: [
      {
        role: "system",
        content: basePrompt.system
      },
      {
        role: "user",
        content: user
      }
    ],
    sections
  };
}

function attachModelFacingDraft(ruleSet, ruleDraft, includeDraftSections) {
  const modelFacingDraft = buildModelFacingDraftPreview({
    basePrompt: ruleSet.firstDraftPrompt,
    ruleDraft,
    includeDraftSections
  });
  const userMessage = modelFacingDraft.messages.find((message) => message.role === "user")?.content || "";
  const systemMessage = modelFacingDraft.messages.find((message) => message.role === "system")?.content || "";

  return {
    ...ruleSet,
    dynamicFactRequirements: (ruleDraft.dynamicFactRequirementsDraft || []).map(cloneJson),
    contextualContent: (ruleDraft.contextualContentDraft || []).map(cloneJson),
    firstDraftPrompt: {
      system: systemMessage,
      user: userMessage
    },
    modelFacingDraft
  };
}

function applyDraftPreviewOverrides(ruleSet, ruleDraft) {
  const audienceOverrides = ruleDraft?.audienceProfileOverrides || {};
  const expressionDraft = ruleDraft?.expressionPolicyDraft || {};
  const deliveryDraft = ruleDraft?.deliveryProfileDraft || {};

  const audienceProfile = {
    ...(ruleSet?.audienceProfile || {}),
    toneRequirement: normalizeText(audienceOverrides.toneRequirement)
      || ruleSet?.audienceProfile?.toneRequirement
      || null,
    addressSignals: Array.isArray(audienceOverrides.preferredAddressSignals)
      ? uniqueTextList(audienceOverrides.preferredAddressSignals)
      : (Array.isArray(ruleSet?.audienceProfile?.addressSignals)
        ? ruleSet.audienceProfile.addressSignals.slice()
        : []),
    openingSignals: Array.isArray(audienceOverrides.openingSignals)
      ? uniqueTextList(audienceOverrides.openingSignals)
      : (Array.isArray(ruleSet?.audienceProfile?.openingSignals)
        ? ruleSet.audienceProfile.openingSignals.slice()
        : [])
  };

  const expressionPolicy = {
    ...(ruleSet?.expressionPolicy || {}),
    contextualTaskLabel: normalizeText(expressionDraft.contextualTaskLabel)
      || ruleSet?.expressionPolicy?.contextualTaskLabel
      || null,
    toneGuidance: normalizeText(expressionDraft.toneGuidance)
      || ruleSet?.expressionPolicy?.toneGuidance
      || null,
    bannedExpressionSignals: Array.isArray(expressionDraft.bannedExpressionSignals)
      ? uniqueTextList(expressionDraft.bannedExpressionSignals)
      : (Array.isArray(ruleSet?.expressionPolicy?.bannedExpressionSignals)
        ? ruleSet.expressionPolicy.bannedExpressionSignals.slice()
        : []),
    forbiddenOpeningFrames: Array.isArray(expressionDraft.forbiddenOpeningFrames)
      ? uniqueTextList(expressionDraft.forbiddenOpeningFrames)
      : (Array.isArray(ruleSet?.expressionPolicy?.forbiddenOpeningFrames)
        ? ruleSet.expressionPolicy.forbiddenOpeningFrames.slice()
        : []),
    replacementExpressionSignals: Array.isArray(expressionDraft.replacementExpressionSignals)
      ? normalizeReplacementSignals(expressionDraft.replacementExpressionSignals)
      : (Array.isArray(ruleSet?.expressionPolicy?.replacementExpressionSignals)
        ? ruleSet.expressionPolicy.replacementExpressionSignals.slice()
        : [])
  };

  const deliveryProfile = {
    ...(ruleSet?.deliveryProfile || {}),
    targetWordCount: deliveryDraft.targetWordCount ?? ruleSet?.deliveryProfile?.targetWordCount ?? null,
    hardCeiling: deliveryDraft.hardCeiling ?? ruleSet?.deliveryProfile?.hardCeiling ?? null,
    maxActionPointCount: deliveryDraft.maxActionPointCount ?? ruleSet?.deliveryProfile?.maxActionPointCount ?? null
  };

  return {
    ...ruleSet,
    audienceProfile,
    expressionPolicy,
    deliveryProfile
  };
}

function textListChanged(left = [], right = []) {
  return JSON.stringify(left) !== JSON.stringify(right);
}

function buildDiffSummary({ currentRuleSet, previewRuleSet, ruleDraft, hasExplicitDraft }) {
  return {
    requiredChanged: textListChanged(
      currentRuleSet.requiredCorePoints.map((point) => point.text),
      previewRuleSet.requiredCorePoints.map((point) => point.text)
    ),
    candidateChanged: textListChanged(
      currentRuleSet.candidateCorePoints.map((point) => point.text),
      previewRuleSet.candidateCorePoints.map((point) => point.text)
    ),
    optionalChanged: textListChanged(
      currentRuleSet.optionalSupportPoints.map((point) => point.text),
      previewRuleSet.optionalSupportPoints.map((point) => point.text)
    ),
    deliveryProfileChanged: JSON.stringify(currentRuleSet.deliveryProfile)
      !== JSON.stringify(previewRuleSet.deliveryProfile),
    audienceProfileChanged: JSON.stringify(currentRuleSet.audienceProfile)
      !== JSON.stringify(previewRuleSet.audienceProfile),
    expressionPolicyChanged: JSON.stringify(currentRuleSet.expressionPolicy)
      !== JSON.stringify(previewRuleSet.expressionPolicy),
    dynamicFactRequirementsChanged: hasExplicitDraft && (ruleDraft.dynamicFactRequirementsDraft || []).length > 0,
    contextualContentChanged: hasExplicitDraft && (ruleDraft.contextualContentDraft || []).length > 0
  };
}

function buildPackRuleWorkbenchViewModel({
  targetPackRef = null,
  selection: rawSelection = {},
  ruleDraft: rawRuleDraft = null,
  adapters = {}
} = {}) {
  const adapter = resolveWorkbenchAdapter({ targetPackRef, adapters });
  const sourceAssets = adapter.loadSourceAssets();
  const selection = adapter.normalizeSelection(rawSelection, sourceAssets);
  const currentPrepare = adapter.buildPrepare({ assets: sourceAssets, selection });
  const currentRuleSet = readRuleSetFromPrepare(currentPrepare);
  const currentRuleDraft = draftFromRuleSet(currentRuleSet);
  const selectorOptions = {
    ...adapter.buildSelectorOptions(sourceAssets),
    factCapabilityTemplates: normalizeFactCapabilityTemplates(
      adapter.buildFactCapabilityTemplates({ assets: sourceAssets, selection })
    )
  };
  const hasExplicitDraft = rawRuleDraft !== null && rawRuleDraft !== undefined;
  const ruleDraft = normalizeRuleDraft(hasExplicitDraft ? rawRuleDraft : currentRuleDraft, currentRuleDraft);
  const draftAssets = adapter.applyRuleDraft({
    assets: sourceAssets,
    selection,
    ruleDraft
  });
  const previewPrepare = adapter.buildPrepare({ assets: draftAssets, selection });
  const rawPreviewRuleSet = readRuleSetFromPrepare(previewPrepare, { draftPreview: hasExplicitDraft });
  const previewRuleSet = attachModelFacingDraft(
    applyDraftPreviewOverrides(rawPreviewRuleSet, ruleDraft),
    ruleDraft,
    hasExplicitDraft
  );
  const validationIssues = validateDraft({
    currentRuleSet,
    previewRuleSet,
    ruleDraft
  });

  return {
    schemaVersion: "tad_os_pack_rule_workbench_view_model_v2",
    generatedAt: new Date().toISOString(),
    targetPack: {
      targetPackRef: adapter.targetPackRef,
      version: adapter.version || null,
      editableScope: "draft_preview_only"
    },
    selection,
    selectorOptions,
    currentRuleSet,
    currentRuleDraft,
    ruleDraft,
    preview: {
      ruleSet: previewRuleSet,
      modelFacingDraft: previewRuleSet.modelFacingDraft,
      draftSafetyBoundary: { ...DRAFT_SAFETY_BOUNDARY }
    },
    diffSummary: buildDiffSummary({
      currentRuleSet,
      previewRuleSet,
      ruleDraft,
      hasExplicitDraft
    }),
    reviewBoundary: {
      ...DRAFT_SAFETY_BOUNDARY,
      note: "当前工作台只生成 Pack 规则草案预览，不直接修改正式 Pack 文件。"
    },
    diagnostics: {
      current: buildCompileDiagnostics(currentPrepare),
      preview: buildCompileDiagnostics(previewPrepare),
      validationIssues
    }
  };
}

module.exports = {
  buildPackRuleWorkbenchViewModel,
  normalizeAdapterRegistry,
  DRAFT_SAFETY_BOUNDARY
};
