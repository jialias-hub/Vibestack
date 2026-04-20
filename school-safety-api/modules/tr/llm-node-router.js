"use strict";

const { AssistantLlmClient } = require("../pma/assistant-llm-client");

const PROMPT_CONTRACT_VERSION = "tr_prompt_contract_v1";

function deepMerge(base, override) {
  const left = base && typeof base === "object" && !Array.isArray(base) ? base : {};
  const right = override && typeof override === "object" && !Array.isArray(override) ? override : {};
  const merged = { ...left };

  for (const [key, value] of Object.entries(right)) {
    if (value && typeof value === "object" && !Array.isArray(value) && left[key] && typeof left[key] === "object" && !Array.isArray(left[key])) {
      merged[key] = deepMerge(left[key], value);
    } else {
      merged[key] = value;
    }
  }

  return merged;
}

function shortNodeName(nodeId) {
  return String(nodeId || "").split(".").slice(1).join(".") || String(nodeId || "");
}

function payloadRequiredPoints(payload) {
  if (Array.isArray(payload?.locked_core?.requiredPoints)) {
    return payload.locked_core.requiredPoints;
  }
  if (Array.isArray(payload?.locked_boundaries?.requiredPointChecklist)) {
    return payload.locked_boundaries.requiredPointChecklist;
  }
  if (Array.isArray(payload?.locked_boundaries?.focusedRequiredPointChecklist)) {
    return payload.locked_boundaries.focusedRequiredPointChecklist;
  }
  return [];
}

function payloadImmutableSegments(payload) {
  return Array.isArray(payload?.locked_core?.immutableSegments) ? payload.locked_core.immutableSegments : [];
}

function payloadSectionKinds(payload) {
  return Array.isArray(payload?.locked_core?.renderFrame?.sectionKinds)
    ? payload.locked_core.renderFrame.sectionKinds
    : [];
}

function getPackKind(payload) {
  return payload?.expression_preferences?.packExpressionContract?.packKind
    || payload?.locked_core?.renderFrame?.ruleRuntimeMeta?.packRuntime?.packKind
    || payload?.context_brief?.packKindDecision?.resolvedPackKind
    || payload?.pack_authoring_prompt?.packKind
    || payload?.execution_plan?.generationPlan?.packKind
    || null;
}

function isHoliday30mPayload(payload) {
  return getPackKind(payload) === "holiday_30m";
}

function trimText(value, maxLength = 160) {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) {
    return "";
  }
  if (text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, Math.max(0, maxLength - 1))}…`;
}

function compactObject(value) {
  const entries = Object.entries(value || {}).filter(([, item]) => {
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
  });

  return Object.fromEntries(entries);
}

function summarizeApiUrl(apiUrl) {
  const raw = String(apiUrl || "").trim();
  if (!raw) {
    return null;
  }

  try {
    const parsed = new URL(raw);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return raw.split("?")[0] || raw;
  }
}

function buildFallbackRouteMeta(modelOutput) {
  const hasOutput = Boolean(modelOutput);
  return {
    ok: hasOutput,
    httpStatus: null,
    elapsedMs: 0,
    contentLength: hasOutput ? safeJsonLength(modelOutput) : 0,
    nonEmptyContent: hasOutput,
    providerInvoked: hasOutput ? null : false,
    transportInvoked: false,
    isConfigured: null,
    skipReason: hasOutput ? null : "execution_skipped",
    responseStructureSummary: null,
    rawFailureClass: hasOutput ? null : "execution_skipped",
    failureClass: hasOutput ? null : "execution_skipped",
    mappedFailureClass: hasOutput ? null : "execution_skipped"
  };
}

function hasDraftLikeContent(modelOutput) {
  if (!modelOutput || typeof modelOutput !== "object") {
    return false;
  }

  const title = String(modelOutput.title || "").trim();
  const body = String(modelOutput.body || "").trim();
  const sections = Array.isArray(modelOutput.sections)
    ? modelOutput.sections.filter((item) => {
        if (typeof item === "string") {
          return Boolean(item.trim());
        }
        return Boolean(String(item?.content || "").trim());
      })
    : [];

  return Boolean(title || body || sections.length > 0);
}

function collectDraftTextParts(modelOutput) {
  if (!modelOutput) {
    return [];
  }
  if (typeof modelOutput === "string") {
    return [modelOutput];
  }
  if (typeof modelOutput !== "object") {
    return [];
  }

  const parts = [
    modelOutput.title,
    modelOutput.body
  ];
  if (Array.isArray(modelOutput.sections)) {
    for (const section of modelOutput.sections) {
      if (typeof section === "string") {
        parts.push(section);
      } else if (section && typeof section === "object") {
        parts.push(section.title, section.heading, section.content, section.body);
      }
    }
  }
  return parts.map((item) => String(item || "").trim()).filter(Boolean);
}

function collectPromptContractForbiddenPhrases(promptPayload) {
  return uniqueStrings([
    ...(Array.isArray(promptPayload?.locked_contract?.audienceBoundary?.forbiddenPhrases)
      ? promptPayload.locked_contract.audienceBoundary.forbiddenPhrases
      : []),
    ...(Array.isArray(promptPayload?.repair_scope?.audienceBoundaryGuardrail?.forbiddenPhrases)
      ? promptPayload.repair_scope.audienceBoundaryGuardrail.forbiddenPhrases
      : []),
    ...(Array.isArray(promptPayload?.allowed_materials?.audienceBoundaryGuardrail?.forbiddenPhrases)
      ? promptPayload.allowed_materials.audienceBoundaryGuardrail.forbiddenPhrases
      : [])
  ].map((item) => trimText(item, 40)).filter(Boolean)).slice(0, 16);
}

function shouldHideAudienceForbiddenPhrasesFromModel(promptPayload) {
  return Boolean(normalizeStructuredFirstDraftAudienceMode(promptPayload?.locked_contract?.audienceMode));
}

function redactAudienceGuardrailForModel(value) {
  if (!value || typeof value !== "object") {
    return value;
  }
  return compactObject({
    ...value,
    forbiddenPhrases: Array.isArray(value.forbiddenPhrases) && value.forbiddenPhrases.length > 0
      ? ["audience_boundary_forbidden_phrases_redacted_for_model"]
      : [],
    repairHint: value.repairHint ? "按当前 locked_contract.audienceMode 保持受众，不要切换受众。" : null
  });
}

function redactTextTokens(value, tokens) {
  let text = String(value || "");
  for (const token of tokens) {
    if (!token) {
      continue;
    }
    text = text.split(token).join("[受众边界词]");
  }
  return text;
}

function deepRedactTextTokens(value, tokens) {
  if (!tokens || tokens.length === 0) {
    return value;
  }
  if (typeof value === "string") {
    return redactTextTokens(value, tokens);
  }
  if (Array.isArray(value)) {
    return value.map((item) => deepRedactTextTokens(item, tokens));
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [
      key,
      deepRedactTextTokens(item, tokens)
    ]));
  }
  return value;
}

function buildModelPromptPayload(promptPayload) {
  if (!promptPayload || typeof promptPayload !== "object") {
    return promptPayload;
  }
  const taskPayload = promptPayload?.node === "tr.first_draft" && promptPayload?.compiled_generation_task
    ? stripFirstDraftCanonicalExpressions(promptPayload)
    : promptPayload;
  if (!shouldHideAudienceForbiddenPhrasesFromModel(taskPayload)) {
    return taskPayload;
  }
  const forbiddenTokens = collectPromptContractForbiddenPhrases(taskPayload);

  const redacted = compactObject({
    ...taskPayload,
    locked_contract: compactObject({
      ...taskPayload.locked_contract,
      audienceBoundary: redactAudienceGuardrailForModel(taskPayload.locked_contract?.audienceBoundary)
    }),
    allowed_materials: compactObject({
      ...taskPayload.allowed_materials,
      audienceBoundaryGuardrail: redactAudienceGuardrailForModel(taskPayload.allowed_materials?.audienceBoundaryGuardrail)
    }),
    repair_scope: compactObject({
      ...taskPayload.repair_scope,
      audienceBoundaryGuardrail: redactAudienceGuardrailForModel(taskPayload.repair_scope?.audienceBoundaryGuardrail)
    })
  });

  return deepRedactTextTokens(redacted, forbiddenTokens);
}

function stripActionPointCanonicalForModel(item) {
  if (!item || typeof item !== "object") {
    return item;
  }
  const {
    canonicalExpression,
    canonicalText,
    text,
    variants,
    ...rest
  } = item;
  return compactObject(rest);
}

function stripFirstDraftCanonicalExpressions(promptPayload) {
  const task = promptPayload?.compiled_generation_task;
  if (!task || typeof task !== "object") {
    return promptPayload;
  }
  return compactObject({
    ...promptPayload,
    compiled_generation_task: compactObject({
      ...task,
      selectedActionPoints: Array.isArray(task.selectedActionPoints)
        ? task.selectedActionPoints.map((item) => stripActionPointCanonicalForModel(item))
        : [],
      weatherActionPoints: Array.isArray(task.weatherActionPoints)
        ? task.weatherActionPoints.map((item) => stripActionPointCanonicalForModel(item))
        : [],
      localityActionPoints: Array.isArray(task.localityActionPoints)
        ? task.localityActionPoints.map((item) => stripActionPointCanonicalForModel(item))
        : []
    })
  });
}

function isTruthyEnv(value) {
  return ["1", "true", "yes", "on", "enabled"].includes(String(value || "").trim().toLowerCase());
}

function resolveLightweightBusinessPromptCandidate(plan) {
  if (!plan || typeof plan !== "object") {
    return null;
  }
  const candidate = plan.lightweightFirstDraftPromptCandidate;
  if (!candidate || typeof candidate !== "object" || !candidate.prompt) {
    return null;
  }
  return candidate;
}

function isLightweightBusinessPromptCandidateEnabled(candidate) {
  if (!candidate) {
    return false;
  }
  const envName = candidate.runtimeEnableEnv || "DISMISSAL_LIGHTWEIGHT_FIRST_DRAFT_ENABLED";
  if (isTruthyEnv(process.env[envName])) {
    return true;
  }
  return candidate.enabledByDefault === true;
}

function omitLightweightBusinessPromptCandidate(plan) {
  if (!plan || typeof plan !== "object") {
    return plan;
  }
  const {
    lightweightFirstDraftPromptCandidate,
    ...rest
  } = plan;
  return compactObject(rest);
}

function buildLightweightBusinessPromptCandidateUserPrompt(candidate, fragment = {}) {
  const lines = [
    "node=tr.first_draft",
    "prompt_contract：locked_contract 与 Pack 已编译短提示词共同约束本次首稿。",
    "执行方式：只使用下面 Pack 生成的短提示词；不要回读完整运行态大包，不要输出解释或多版本。",
    fragment.packSubject ? `当前注入 Pack：${fragment.packSubject}` : null,
    fragment.goal ? `当前节点目标：${fragment.goal}` : null,
    "",
    "Pack 生成的轻量首稿提示词：",
    candidate.prompt
  ];

  return lines.filter(Boolean).join("\n");
}

function buildAudiencePromptAudit(nodeId, promptPayload, userPrompt) {
  const audienceMode = normalizeStructuredFirstDraftAudienceMode(promptPayload?.locked_contract?.audienceMode)
    || normalizeStructuredFirstDraftAudienceMode(promptPayload?.audience?.mode)
    || null;
  const audienceModeMissing = !audienceMode;
  const audienceFallbackUsed = promptPayload?.audience?.modeSource === "fallback_default"
    || promptPayload?.audience?.audienceFallbackUsed === true;
  const auditTokens = audienceMode === "student_oral"
    ? collectPromptContractForbiddenPhrases(promptPayload)
    : [];
  const promptText = String(userPrompt || "");
  const hits = uniqueStrings(auditTokens.filter((token) => token && promptText.includes(token)));

  return compactObject({
    audienceModeMissing,
    audienceFallbackUsed,
    audienceMaterialDiagnostic: audienceModeMissing ? "audience_material_mode_missing" : null,
    parentFacingTokenHitsInFirstDraftPrompt: nodeId === "tr.first_draft" ? hits : [],
    parentFacingTokenHitsInRepairPrompt: nodeId === "tr.repair" ? hits : [],
    parentFacingTokenHitPaths: hits.length > 0 ? ["messages.user"] : []
  });
}

function buildAudienceSwitchGuard(modelOutput, promptPayload) {
  const forbiddenPhrases = collectPromptContractForbiddenPhrases(promptPayload);
  const draftText = collectDraftTextParts(modelOutput).join("\n");
  const forbiddenHits = forbiddenPhrases.filter((item) => draftText.includes(item));

  return compactObject({
    enabled: forbiddenPhrases.length > 0,
    triggered: forbiddenHits.length > 0,
    reasonCode: forbiddenHits.length > 0 ? "audience_switch_after_repair" : null,
    forbiddenHits,
    action: forbiddenHits.length > 0 ? "reject_model_output" : "allow"
  });
}

function resolveStageDeliveryLevel(nodeId, stageId, modelOutput) {
  if (!hasDraftLikeContent(modelOutput)) {
    return null;
  }
  if (nodeId === "tr.repair") {
    return "full_draft";
  }
  if (stageId === "outline_scaffold") {
    return "scaffold_draft";
  }
  return "full_draft";
}

function hasUsableRepairFallback(payload) {
  return hasDraftLikeContent(payload?.submitted_draft || null);
}

function buildFinalDeliveryLevel({ nodeId, selectedAttempt, payload }) {
  const selectedStageLevel = resolveStageDeliveryLevel(
    nodeId,
    selectedAttempt?.attemptSummary?.stageId || null,
    selectedAttempt?.modelOutput
  );

  if (selectedStageLevel) {
    return selectedStageLevel;
  }
  if (nodeId === "tr.repair" && hasUsableRepairFallback(payload)) {
    return "patch_failed_but_first_draft_usable";
  }
  return "failed";
}

function compactRequiredPointChecklist(payload) {
  const maxLength = isHoliday30mPayload(payload) ? 32 : 80;
  return (payload?.expression_preferences?.requiredPointChecklist || []).map((item) => compactObject({
    pointId: item.pointId || item.pointKey || null,
    compressedText: trimText(item.compressedText || "", maxLength)
  }));
}

function compactPackExpressionContractForPrompt(payload, packExpressionContract) {
  if (!packExpressionContract) {
    return null;
  }

  const holiday30m = isHoliday30mPayload(payload);
  return compactObject({
    packKind: packExpressionContract.packKind || null,
    targetAudience: trimText(packExpressionContract.targetAudience || "", holiday30m ? 40 : 80),
    voice: compactObject({
      styleGoal: trimText(packExpressionContract.voice?.styleGoal || "", holiday30m ? 56 : 90)
    }),
    structure: Array.isArray(packExpressionContract.structure)
      ? packExpressionContract.structure.slice(holiday30m ? 1 : 0, holiday30m ? 6 : 8)
      : [],
    lengthPolicy: compactObject({
      targetRange: Array.isArray(packExpressionContract.lengthPolicy?.targetRange)
        ? packExpressionContract.lengthPolicy.targetRange
        : [],
      softCeiling: packExpressionContract.lengthPolicy?.softCeiling || null,
      hardCeiling: packExpressionContract.lengthPolicy?.hardCeiling || null
    }),
    bannedPatterns: Array.isArray(packExpressionContract.bannedPatterns)
      ? packExpressionContract.bannedPatterns.slice(0, 2)
      : []
  });
}

function compactDraftingChecklist(payload, expressionPreferences, packExpressionContract) {
  const list = Array.isArray(expressionPreferences?.draftingChecklist)
    ? expressionPreferences.draftingChecklist
    : [];

  if (!isHoliday30mPayload(payload)) {
    return compactNonHolidayDraftingChecklist(list);
  }

  const keepPatterns = [
    /^必须逐条覆盖 requiredPointChecklist/,
    /^正文优先压到 /,
    /^immutableSegments /,
    /^fixedFacts /,
    /^holiday_30m 首稿先按 sectionKinds /,
    /^返回必须是非空 JSON/,
    /^anti_drowning\.parent_guardianship /,
    /^anti_drowning\.seek_help_first /,
    /^该句必须明确先呼救/,
    /^pack\.1530\.30m\.interaction_block /
  ];
  const filtered = list.filter((item) => keepPatterns.some((pattern) => pattern.test(item)));

  if (filtered.length > 0) {
    return appendCompiledActionBoundaryHints(filtered).slice(0, 8);
  }

  return appendCompiledActionBoundaryHints(list).slice(0, 8);
}

function appendCompiledActionBoundaryHints(list) {
  const hints = Array.isArray(list) ? list.filter(Boolean) : [];
  const hasSeekHelpPoint = hints.some((item) => /^anti_drowning\.seek_help_first /.test(item));
  const hasTeacherFamilyBoundary = hints.some((item) => /先呼救/.test(item) && /老师\/家长/.test(item));
  const hasNoBlindRescueBoundary = hints.some((item) => /不盲目施救/.test(item));

  if (hasSeekHelpPoint && hasTeacherFamilyBoundary && hasNoBlindRescueBoundary) {
    const compactBoundaryHint = "anti_drowning.seek_help_first 动作边界来自编译提示：先呼救找大人/老师/家长，不盲目施救。";
    const result = [];
    for (const item of hints) {
      result.push(item);
      if (/^anti_drowning\.seek_help_first /.test(item)) {
        result.push(compactBoundaryHint);
      }
    }
    return uniqueStrings(result);
  }

  return uniqueStrings(hints);
}

function uniqueStrings(items) {
  return Array.from(new Set((items || []).filter(Boolean)));
}

function compactNonHolidayDraftingChecklist(list) {
  const importantPatterns = [
    /^防欺凌短提醒必须/,
    /^防欺凌 1 分钟提醒/,
    /^anti_bullying\.not_acceptable /,
    /^anti_bullying\.seek_trusted_help /,
    /^shared\.school_family_coordination /,
    /^防欺凌边界句/,
    /^防溺水 1 分钟提醒/,
    /^anti_drowning\.no_private_water /,
    /^anti_drowning\.seek_help_first /
  ];
  const important = list.filter((item) => importantPatterns.some((pattern) => pattern.test(item)));

  const compacted = uniqueStrings([
    ...important,
    ...list.slice(0, 10)
  ]);

  if (compacted.some((item) => /^shared\.school_family_coordination /.test(item))) {
    const compactBoundaryHint = "shared.school_family_coordination 动作边界来自编译提示：老师/学校与家长/家庭共同提醒或配合。";
    const result = [];
    for (const item of compacted) {
      result.push(item);
      if (/^shared\.school_family_coordination /.test(item)) {
        result.push(compactBoundaryHint);
      }
    }
    return uniqueStrings(result).slice(0, 16);
  }

  return uniqueStrings(compacted).slice(0, 16);
}

function compactFixedFacts(payload) {
  return (payload?.locked_core?.fixedFacts || [])
    .map((item) => trimText(item.canonicalText || "", 90))
    .filter(Boolean);
}

function compactImmutableSegments(payload) {
  return (payload?.locked_core?.immutableSegments || []).map((item) => compactObject({
    kind: item.kind || null,
    content: trimText(item.content || "", 90)
  }));
}

function compactDynamicCheckedFacts(dynamicFacts = {}) {
  const compactList = (items, maxValueLength = 120) => (items || []).map((item) => {
    return compactObject({
      factType: item.factType || null,
      freshnessStatus: item.freshnessStatus || null,
      value: trimText(JSON.stringify(item.value || item, null, 0), maxValueLength)
    });
  });

  return compactObject({
    timeFacts: compactList(dynamicFacts.timeFacts, 100),
    warningFacts: compactList(dynamicFacts.warningFacts, 100),
    localRiskAlerts: compactList(dynamicFacts.localRiskAlerts, 120),
    holidayFacts: compactList(dynamicFacts.holidayFacts, 100)
  });
}

function compactRenderPayload(payload) {
  const renderPayload = payload?.render_payload || null;
  if (!renderPayload) {
    return null;
  }

  const holiday30m = isHoliday30mPayload(payload);
  const sectionSeeds = Array.isArray(renderPayload.sections)
    ? renderPayload.sections
      .filter((item) => !holiday30m || item.kind !== "title")
      .slice(0, holiday30m ? 5 : 8)
      .map((item) => compactObject({
        kind: item.kind || null,
        content: trimText(item.content || "", holiday30m ? 72 : 90)
      }))
    : [];

  return compactObject({
    sectionKinds: Array.isArray(renderPayload.sectionKinds)
      ? renderPayload.sectionKinds
      : (Array.isArray(renderPayload.sections) ? renderPayload.sections.map((item) => item.kind).filter(Boolean) : []),
    sectionSeeds
  });
}

function compactSubmittedDraft(payload) {
  const draft = payload?.submitted_draft || null;
  if (!draft) {
    return null;
  }

  const compactSectionText = (section) => {
    if (typeof section === "string") {
      return trimText(section, 80);
    }
    if (section && typeof section === "object") {
      return trimText(section.content || "", 80);
    }
    return "";
  };

  return compactObject({
    title: trimText(draft.title || "", 80),
    body: trimText(draft.body || "", 220),
    sections: Array.isArray(draft.sections)
      ? draft.sections.slice(0, 6).map((item) => compactSectionText(item)).filter(Boolean)
      : []
  });
}

function compactRepairInstruction(payload) {
  const repairInstruction = payload?.repair_instruction || null;
  if (!repairInstruction) {
    return null;
  }

  const issues = readRepairInstructionIssues(repairInstruction);
  const preferredOperations = readRepairPreferredOperations(repairInstruction);
  const requiredPointsToRestore = Array.isArray(repairInstruction.requiredPointsToRestore)
    ? repairInstruction.requiredPointsToRestore.slice(0, 6).map((item) => compactObject({
        pointId: item?.pointId || item?.pointKey || null,
        summary: trimText(item?.summary || item?.compressedText || item?.canonicalText || "", 100)
      }))
    : [];
  const requiredWeatherActions = Array.isArray(repairInstruction.requiredWeatherActions)
    ? repairInstruction.requiredWeatherActions.slice(0, 4).map((item) => trimText(item || "", 90)).filter(Boolean)
    : [];
  const requiredSceneBoundary = repairInstruction.requiredSceneBoundary && typeof repairInstruction.requiredSceneBoundary === "object"
    ? compactObject({
        primaryScene: repairInstruction.requiredSceneBoundary.primaryScene || null,
        boundaryHints: Array.isArray(repairInstruction.requiredSceneBoundary.boundaryHints)
          ? repairInstruction.requiredSceneBoundary.boundaryHints.slice(0, 4).map((item) => trimText(item || "", 90)).filter(Boolean)
          : []
      })
    : null;
  const audienceBoundaryGuardrail = repairInstruction.audienceBoundaryGuardrail
    && typeof repairInstruction.audienceBoundaryGuardrail === "object"
    ? compactObject({
        mode: repairInstruction.audienceBoundaryGuardrail.mode || null,
        repairHint: trimText(repairInstruction.audienceBoundaryGuardrail.repairHint || "", 110),
        requiredTone: trimText(repairInstruction.audienceBoundaryGuardrail.requiredTone || "", 90),
        forbiddenPhrases: Array.isArray(repairInstruction.audienceBoundaryGuardrail.forbiddenPhrases)
          ? repairInstruction.audienceBoundaryGuardrail.forbiddenPhrases.slice(0, 8).map((item) => trimText(item || "", 32)).filter(Boolean)
          : []
      })
    : null;
  const requiredPointRepairPolicy = repairInstruction.requiredPointRepairPolicy
    && typeof repairInstruction.requiredPointRepairPolicy === "object"
    ? compactObject({
        onlyRestoreListedPoints: Boolean(repairInstruction.requiredPointRepairPolicy.onlyRestoreListedPoints),
        mustUsePointSummaries: Boolean(repairInstruction.requiredPointRepairPolicy.mustUsePointSummaries),
        doNotRewriteUnrelatedSections: Boolean(repairInstruction.requiredPointRepairPolicy.doNotRewriteUnrelatedSections),
        targetPointCoverage: repairInstruction.requiredPointRepairPolicy.targetPointCoverage || null
      })
    : null;
  const repairPatchPolicy = repairInstruction.repairPatchPolicy
    && typeof repairInstruction.repairPatchPolicy === "object"
    ? compactObject({
        patchScope: repairInstruction.repairPatchPolicy.patchScope || null,
        preserveUnflaggedParagraphs: repairInstruction.repairPatchPolicy.preserveUnflaggedParagraphs ?? null,
        lockedParagraphBoundaries: repairInstruction.repairPatchPolicy.lockedParagraphBoundaries ?? null,
        allowFullRewrite: repairInstruction.repairPatchPolicy.allowFullRewrite ?? null,
        allowedRewriteTargets: Array.isArray(repairInstruction.repairPatchPolicy.allowedRewriteTargets)
          ? repairInstruction.repairPatchPolicy.allowedRewriteTargets.slice(0, 8)
          : []
      })
    : null;
  const finisherPatchPolicy = repairInstruction.finisherPatchPolicy
    && typeof repairInstruction.finisherPatchPolicy === "object"
    ? compactObject({
        patchScope: repairInstruction.finisherPatchPolicy.patchScope || null,
        preserveUnflaggedParagraphs: repairInstruction.finisherPatchPolicy.preserveUnflaggedParagraphs ?? null,
        lockedParagraphBoundaries: repairInstruction.finisherPatchPolicy.lockedParagraphBoundaries ?? null,
        allowFullRewrite: repairInstruction.finisherPatchPolicy.allowFullRewrite ?? null,
        allowedRewriteTargets: Array.isArray(repairInstruction.finisherPatchPolicy.allowedRewriteTargets)
          ? repairInstruction.finisherPatchPolicy.allowedRewriteTargets.slice(0, 8)
          : []
      })
    : null;
  const repairExpressionPolicy = repairInstruction.repairExpressionPolicy
    && typeof repairInstruction.repairExpressionPolicy === "object"
    ? compactObject({
        expressionMode: repairInstruction.repairExpressionPolicy.expressionMode || null,
        preserveNaturalExpression: repairInstruction.repairExpressionPolicy.preserveNaturalExpression ?? null,
        allowLocalPolishing: repairInstruction.repairExpressionPolicy.allowLocalPolishing ?? null,
        avoidMechanicalChecklist: repairInstruction.repairExpressionPolicy.avoidMechanicalChecklist ?? null,
        avoidRuleCompressionSentence: repairInstruction.repairExpressionPolicy.avoidRuleCompressionSentence ?? null,
        avoidFullTemplateRewrite: repairInstruction.repairExpressionPolicy.avoidFullTemplateRewrite ?? null
      })
    : null;
  const submittedParagraphSnapshot = repairInstruction.submittedParagraphSnapshot
    && typeof repairInstruction.submittedParagraphSnapshot === "object"
    ? compactObject({
        paragraphCount: Number(repairInstruction.submittedParagraphSnapshot.paragraphCount || 0) || null,
        paragraphs: Array.isArray(repairInstruction.submittedParagraphSnapshot.paragraphs)
          ? repairInstruction.submittedParagraphSnapshot.paragraphs.slice(0, 6).map((item) => compactObject({
              paragraphId: item?.paragraphId || null,
              index: Number.isFinite(Number(item?.index)) ? Number(item.index) : null,
              text: trimText(item?.text || "", 90)
            }))
          : []
      })
    : null;

  return compactObject({
    summary: trimText(repairInstruction.summary || "", 140),
    lockedPackKind: repairInstruction.lockedPackKind || null,
    lockedDeliveryMode: repairInstruction.lockedDeliveryMode || null,
    lockedAudienceMode: repairInstruction.lockedAudienceMode || null,
    lockedTheme: repairInstruction.lockedTheme || null,
    preferredOperations: preferredOperations.slice(0, 6),
    issues: issues.slice(0, 6).map((item) => compactObject({
      issueType: item.issueType || null,
      summary: trimText(item.summary || "", 100),
      linkedPointId: item.linkedPointId || null,
      targetPath: item.targetPath || null
    })),
    repairTargetIssues: issues.slice(0, 6).map((item) => item.issueType).filter(Boolean),
    requiredPointsToRestore,
    requiredWeatherActions,
    requiredSceneBoundary,
    themeBoundaryGuardrails: Array.isArray(repairInstruction.themeBoundaryGuardrails)
      ? repairInstruction.themeBoundaryGuardrails.slice(0, 4).map((item) => trimText(item || "", 110)).filter(Boolean)
      : [],
    audienceBoundaryGuardrail,
    requiredPointRepairPolicy,
    repairPatchPolicy,
    finisherPatchPolicy,
    repairExpressionPolicy,
    submittedParagraphSnapshot,
    forbiddenThemeSwitch: repairInstruction.forbiddenThemeSwitch ?? null,
    forbiddenAudienceSwitch: repairInstruction.forbiddenAudienceSwitch ?? null
  });
}

function sizeLevel(length = 0) {
  if (length >= 32000) {
    return "xlarge";
  }
  if (length >= 18000) {
    return "large";
  }
  if (length >= 9000) {
    return "medium";
  }
  if (length >= 3000) {
    return "small";
  }
  return "tiny";
}

function safeJsonLength(value) {
  try {
    return JSON.stringify(value || {}).length;
  } catch {
    return 0;
  }
}

function getRuntimeExecutionPlan(payload) {
  return payload?.expression_preferences?.runtimeExecutionPlan || null;
}

function getNodeExecutionPlan(payload, nodeId) {
  const runtimeExecutionPlan = getRuntimeExecutionPlan(payload);
  if (nodeId === "tr.first_draft") {
    return runtimeExecutionPlan?.nodeExecutionPlans?.firstDraft || null;
  }
  if (nodeId === "tr.repair") {
    return runtimeExecutionPlan?.nodeExecutionPlans?.repair || null;
  }
  return null;
}

function getExecutionTier(payload, nodeId) {
  return getNodeExecutionPlan(payload, nodeId)?.executionTier
    || getRuntimeExecutionPlan(payload)?.executionTier
    || (nodeId === "tr.repair" ? "medium" : "short");
}

function isRetryCompactMode(mode) {
  return mode === "retry_compact";
}

function isOutlineMode(mode) {
  return mode === "medium_outline" || mode === "long_outline";
}

function isExpandMode(mode) {
  return mode === "medium_expand" || mode === "long_expand";
}

function isRepairPatchMode(mode) {
  return mode === "repair_patch" || mode === "repair_patch_long";
}

function isMinimalDraftMode(mode) {
  return mode === "minimal_draft";
}

function isCompactContextMode(mode) {
  return isRetryCompactMode(mode) || isOutlineMode(mode) || isExpandMode(mode) || isRepairPatchMode(mode) || isMinimalDraftMode(mode);
}

function isCompactPackPromptMode(mode) {
  return isRetryCompactMode(mode) || isOutlineMode(mode) || isExpandMode(mode) || isRepairPatchMode(mode) || isMinimalDraftMode(mode);
}

function resolveContextBriefForPrompt(payload) {
  return payload?.context_brief || getRuntimeExecutionPlan(payload)?.contextBrief || null;
}

function resolvePackAuthoringPromptForPrompt(payload) {
  return payload?.pack_authoring_prompt || getRuntimeExecutionPlan(payload)?.packAuthoringPrompt || null;
}

function resolveGenerationPlanForPrompt(payload) {
  return getRuntimeExecutionPlan(payload)?.generationPlan || null;
}

function resolveThemeRecommendationPlanForPrompt(payload) {
  return getRuntimeExecutionPlan(payload)?.themeRecommendationPlan || null;
}

function readThemeScenario(item) {
  if (typeof item === "string") {
    return item;
  }
  if (item && typeof item === "object") {
    return item.scenario || item.theme || item.scenarioId || null;
  }
  return null;
}

function getPlannedThemeScenarios(payload) {
  const plan = resolveThemeRecommendationPlanForPrompt(payload)
    || payload?.context_brief?.topic?.themeRecommendationPlan
    || null;
  return uniqueStrings((Array.isArray(plan?.themes) ? plan.themes : [])
    .map((item) => readThemeScenario(item))
    .filter(Boolean));
}

function getPlannedThemeCount(payload) {
  const plan = resolveThemeRecommendationPlanForPrompt(payload)
    || payload?.context_brief?.topic?.themeRecommendationPlan
    || null;
  const explicitCount = Number(plan?.desiredThemeCount
    || payload?.context_brief?.topic?.plannedThemeCount
    || getRuntimeExecutionPlan(payload)?.generationPlan?.requestedThemeCount
    || 0);
  if (Number.isFinite(explicitCount) && explicitCount > 0) {
    return explicitCount;
  }
  return getPlannedThemeScenarios(payload).length;
}

function compactRepairDraftForPrompt(payload, mode = "repair_light") {
  const draft = payload?.submitted_draft || null;
  if (!draft) {
    return null;
  }

  const bodyMaxLength = isRetryCompactMode(mode)
    ? 220
    : (isRepairPatchMode(mode) ? 260 : 340);
  const sectionMaxLength = isRetryCompactMode(mode)
    ? 56
    : (isRepairPatchMode(mode) ? 72 : 96);

  return compactObject({
    title: trimText(draft.title || "", 120),
    body: trimText(draft.body || "", bodyMaxLength),
    sections: Array.isArray(draft.sections)
      ? draft.sections.slice(0, 8).map((item) => {
        if (typeof item === "string") {
          return trimText(item, sectionMaxLength);
        }
        return compactObject({
          kind: item?.kind || null,
          content: trimText(item?.content || "", sectionMaxLength)
        });
      }).filter(Boolean)
      : []
  });
}

function compactFirstDraftContextBrief(payload, mode = "standard") {
  const contextBrief = resolveContextBriefForPrompt(payload);
  if (!contextBrief) {
    return null;
  }

  if (isCompactContextMode(mode)) {
    return compactObject({
      packKindDecision: compactObject({
        resolvedPackKind: contextBrief.packKindDecision?.resolvedPackKind || null
      }),
      audience: compactObject({
        audienceLabel: contextBrief.audience?.audienceLabel || null,
        gradeLabel: contextBrief.audience?.gradeLabel || null,
        salutation: contextBrief.audience?.salutation || null,
        gradeWritingCue: trimText(contextBrief.audience?.gradeWritingCue || "", 80)
      }),
      timeWindow: compactObject({
        timeWindowLabel: contextBrief.timeWindow?.timeWindowLabel || null,
        reminderReason: trimText(contextBrief.timeWindow?.reminderReason || "", 80)
      }),
      topic: compactObject({
        primaryTheme: contextBrief.topic?.primaryTheme || null,
        plannedThemeCount: contextBrief.topic?.plannedThemeCount || null,
        plannedThemeSummary: trimText(contextBrief.topic?.plannedThemeSummary || "", 140),
        themeRecommendationPlan: contextBrief.topic?.themeRecommendationPlan
          ? compactObject({
              desiredThemeCount: contextBrief.topic.themeRecommendationPlan.desiredThemeCount || null,
              themes: Array.isArray(contextBrief.topic.themeRecommendationPlan.themes)
                ? contextBrief.topic.themeRecommendationPlan.themes.slice(0, 8)
                : []
            })
          : null,
        themeExecutionRule: trimText(contextBrief.topic?.themeExecutionRule || "", 140)
      }),
      dynamicFacts: compactObject({
        weatherRoleSummary: trimText(contextBrief.dynamicFacts?.weatherRoleSummary || "", 80)
      }),
      voice: compactObject({
        audienceFacingLabel: contextBrief.voice?.audienceFacingLabel || null,
        parentGroupToneGoal: trimText(contextBrief.voice?.parentGroupToneGoal || "", 80),
        targetWordLimit: contextBrief.voice?.targetWordLimit || null
      }),
      output: compactObject({
        titleRequired: contextBrief.output?.titleRequired ?? null,
        bodyRequired: contextBrief.output?.bodyRequired ?? null,
        noExtraNotes: contextBrief.output?.noExtraNotes ?? null
      })
    });
  }

  return contextBrief;
}

function compactRepairContextBrief(payload, mode = "repair_light") {
  const contextBrief = resolveContextBriefForPrompt(payload);
  if (!contextBrief) {
    return null;
  }
  const compactRepair = isRepairPatchMode(mode) || isRetryCompactMode(mode);

  return compactObject({
    packKindDecision: compactObject({
      resolvedPackKind: contextBrief.packKindDecision?.resolvedPackKind || null
    }),
    audience: compactObject({
      audienceLabel: contextBrief.audience?.audienceLabel || null,
      gradeLabel: contextBrief.audience?.gradeLabel || null,
      salutation: contextBrief.audience?.salutation || null,
      gradeWritingCue: trimText(contextBrief.audience?.gradeWritingCue || "", compactRepair ? 56 : 80)
    }),
    topic: compactObject({
      primaryTheme: contextBrief.topic?.primaryTheme || null
    }),
    voice: compactObject({
      targetWordLimit: contextBrief.voice?.targetWordLimit || null
    })
  });
}

function selectPromptLinesForExecution(promptLines, limit = 16) {
  const lines = Array.isArray(promptLines) ? promptLines.filter(Boolean) : [];
  if (lines.length <= limit) {
    return lines;
  }

  const keepPatterns = [
    /^业务原 Prompt 主干/,
    /^你是一位学校班主任/,
    /^今日是/,
    /^称呼：/,
    /^对象：/,
    /^时间情境：/,
    /^写作口吻：/,
    /^长度预算：/,
    /^输出格式：/,
    /^结构：/,
    /^必显信号：/,
    /^禁区：/,
    /^禁止：/,
    /^最多\d+个sections/,
    /^当前sectionKinds：/,
    /^默认位形：/
  ];

  const selected = [];
  const seen = new Set();
  const push = (line) => {
    if (!line || seen.has(line)) {
      return;
    }
    seen.add(line);
    selected.push(line);
  };

  for (const line of lines.slice(0, 6)) {
    push(line);
  }

  for (const line of lines) {
    if (keepPatterns.some((pattern) => pattern.test(line))) {
      push(line);
    }
  }

  for (const line of lines) {
    if (selected.length >= limit) {
      break;
    }
    push(line);
  }

  return selected.slice(0, limit);
}

function compactPackAuthoringPromptForExecution(payload, nodeId, mode = "standard") {
  const packAuthoringPrompt = resolvePackAuthoringPromptForPrompt(payload);
  if (!packAuthoringPrompt) {
    return null;
  }

  const selectedTemplate = packAuthoringPrompt.selectedTemplate || {};
  const isRepairNode = nodeId === "tr.repair" || shortNodeName(nodeId) === "repair";
  const promptLineLimit = isRepairNode
    ? 3
    : (isRetryCompactMode(mode)
    ? 9
    : (isCompactPackPromptMode(mode) ? 11 : 16));
  const promptLineTextLimit = isRepairNode
    ? 120
    : (isRetryCompactMode(mode) ? 220 : (isCompactPackPromptMode(mode) ? 280 : 360));
  const outputFormatSummaryLimit = isRepairNode
    ? 90
    : (isRetryCompactMode(mode) ? 220 : (isCompactPackPromptMode(mode) ? 320 : 480));

  return compactObject({
    packKind: packAuthoringPrompt.packKind || null,
    selectedTemplate: compactObject({
      templateId: selectedTemplate.templateId || null,
      promptLines: Array.isArray(selectedTemplate.promptLines)
        ? (isRepairNode ? [] : selectPromptLinesForExecution(selectedTemplate.promptLines, promptLineLimit))
          .map((item) => trimText(item, promptLineTextLimit))
          .filter(Boolean)
        : []
    }),
    resolvedContextSlots: compactObject({
      datetime: trimText(packAuthoringPrompt.resolvedContextSlots?.datetime || packAuthoringPrompt.resolvedContextSlots?.currentDate || "", 60),
      prv: trimText(packAuthoringPrompt.resolvedContextSlots?.prv || "", 32),
      city: trimText(packAuthoringPrompt.resolvedContextSlots?.city || "", 32),
      grade: trimText(packAuthoringPrompt.resolvedContextSlots?.grade || packAuthoringPrompt.resolvedContextSlots?.gradeLabel || "", 32),
      scene: trimText(packAuthoringPrompt.resolvedContextSlots?.scene || packAuthoringPrompt.resolvedContextSlots?.timeWindowLabel || "", isRetryCompactMode(mode) ? 60 : 90),
      appellation: trimText(packAuthoringPrompt.resolvedContextSlots?.appellation || packAuthoringPrompt.resolvedContextSlots?.salutation || "", 32),
      audienceLabel: trimText(packAuthoringPrompt.resolvedContextSlots?.audienceLabel || "", 40),
      regionLabel: isRepairNode ? "" : trimText(packAuthoringPrompt.resolvedContextSlots?.regionLabel || "", isRetryCompactMode(mode) ? 70 : 120),
      contentBudgetSummary: isRepairNode ? "" : trimText(packAuthoringPrompt.resolvedContextSlots?.contentBudgetSummary || "", isRetryCompactMode(mode) ? 80 : 140),
      outputFormatSummary: isRepairNode ? "" : trimText(packAuthoringPrompt.resolvedContextSlots?.outputFormatSummary || "", outputFormatSummaryLimit),
      tagCount: packAuthoringPrompt.resolvedContextSlots?.tagCount || packAuthoringPrompt.resolvedContextSlots?.promptTargetCount || null,
      contentLength: packAuthoringPrompt.resolvedContextSlots?.contentLength || packAuthoringPrompt.resolvedContextSlots?.contentLenth || packAuthoringPrompt.resolvedContextSlots?.targetWordLimit || null
    }),
    outputFormatRules: compactObject({
      allowedFields: Array.isArray(packAuthoringPrompt.outputFormatRules?.allowedFields)
        ? packAuthoringPrompt.outputFormatRules.allowedFields.slice(0, 6)
        : [],
      titleRequired: packAuthoringPrompt.outputFormatRules?.titleRequired ?? null,
      bodyRequired: packAuthoringPrompt.outputFormatRules?.bodyRequired ?? null,
      sectionsAllowed: packAuthoringPrompt.outputFormatRules?.sectionsAllowed ?? null,
      noExtraNotes: packAuthoringPrompt.outputFormatRules?.noExtraNotes ?? null,
      deliveryShape: packAuthoringPrompt.outputFormatRules?.deliveryShape || null,
      paragraphizationPolicy: packAuthoringPrompt.outputFormatRules?.paragraphizationPolicy || null,
      paragraphMergePolicy: packAuthoringPrompt.outputFormatRules?.paragraphMergePolicy || null
    }),
    repairStrategies: nodeId === "tr.repair"
      ? compactObject({
          repairPriority: Array.isArray(packAuthoringPrompt.repairStrategies?.repairPriority)
            ? packAuthoringPrompt.repairStrategies.repairPriority.slice(0, 8)
            : [],
          keepStable: Array.isArray(packAuthoringPrompt.repairStrategies?.keepStable)
            ? packAuthoringPrompt.repairStrategies.keepStable.slice(0, 8)
            : [],
          repairPatchPolicy: packAuthoringPrompt.repairStrategies?.repairPatchPolicy || null,
          finisherPatchPolicy: packAuthoringPrompt.repairStrategies?.finisherPatchPolicy || null,
          fallbackInstructions: Array.isArray(packAuthoringPrompt.repairStrategies?.fallbackInstructions)
            ? packAuthoringPrompt.repairStrategies.fallbackInstructions.slice(0, 4).map((item) => trimText(item, 100)).filter(Boolean)
            : []
        })
      : null
  });
}

function compactExecutionPlanForPrompt(payload) {
  const generationPlan = resolveGenerationPlanForPrompt(payload);
  const themeRecommendationPlan = resolveThemeRecommendationPlanForPrompt(payload);
  const runtimeExecutionPlan = getRuntimeExecutionPlan(payload);
  return compactObject({
    planAvailable: Boolean(generationPlan || themeRecommendationPlan),
    executionTier: runtimeExecutionPlan?.executionTier || null,
    nodeExecutionPlans: runtimeExecutionPlan?.nodeExecutionPlans
      ? compactObject({
          firstDraft: runtimeExecutionPlan.nodeExecutionPlans.firstDraft
            ? compactObject({
                strategy: runtimeExecutionPlan.nodeExecutionPlans.firstDraft.strategy || null,
                stages: Array.isArray(runtimeExecutionPlan.nodeExecutionPlans.firstDraft.stages)
                  ? runtimeExecutionPlan.nodeExecutionPlans.firstDraft.stages.map((item) => compactObject({
                      stageId: item.stageId || null,
                      mode: item.mode || null
                    }))
                  : []
              })
            : null,
          repair: runtimeExecutionPlan.nodeExecutionPlans.repair
            ? compactObject({
                strategy: runtimeExecutionPlan.nodeExecutionPlans.repair.strategy || null,
                stages: Array.isArray(runtimeExecutionPlan.nodeExecutionPlans.repair.stages)
                  ? runtimeExecutionPlan.nodeExecutionPlans.repair.stages.map((item) => compactObject({
                      stageId: item.stageId || null,
                      mode: item.mode || null
                    }))
                  : []
              })
            : null
        })
      : null,
    generationPlan: generationPlan ? compactObject({
      packKind: generationPlan.packKind || null,
      requestedThemeCount: generationPlan.requestedThemeCount || null,
      effectiveContentLength: generationPlan.effectiveContentLength || null,
      minSentencesPerTheme: generationPlan.minSentencesPerTheme || null,
      maxSentencesPerTheme: generationPlan.maxSentencesPerTheme || null,
      displayMode: generationPlan.displayMode || null
    }) : null,
    themeRecommendationPlan: themeRecommendationPlan ? compactObject({
      desiredThemeCount: themeRecommendationPlan.desiredThemeCount || null,
      themes: Array.isArray(themeRecommendationPlan.themes)
        ? themeRecommendationPlan.themes.slice(0, 8).map((item) => compactObject({
          scenario: item.scenario || null,
          weight: item.weight || null,
          priority: item.priority || null
        }))
        : []
    }) : null
  });
}

function readRepairInstructionIssues(repairInstruction) {
  if (Array.isArray(repairInstruction?.repairTargetIssues)) {
    return repairInstruction.repairTargetIssues;
  }
  if (Array.isArray(repairInstruction?.failedChecks)) {
    return repairInstruction.failedChecks;
  }
  if (Array.isArray(repairInstruction?.repairActions)) {
    return repairInstruction.repairActions;
  }
  return [];
}

function readRepairPreferredOperations(repairInstruction) {
  if (Array.isArray(repairInstruction?.preferredOperations) && repairInstruction.preferredOperations.length > 0) {
    return repairInstruction.preferredOperations.filter(Boolean);
  }
  return uniqueStrings((Array.isArray(repairInstruction?.repairActions) ? repairInstruction.repairActions : [])
    .map((item) => item?.operation || null)
    .filter(Boolean));
}

function collectRepairLinkedPointIds(payload) {
  const repairInstruction = payload?.repair_instruction || null;
  const issues = readRepairInstructionIssues(repairInstruction);
  return uniqueStrings(issues
    .map((item) => item?.linkedPointId || item?.pointId || null)
    .filter(Boolean));
}

function compactRepairRequiredPointChecklist(payload) {
  const requiredPoints = compactRequiredPointChecklist(payload);
  const linkedPointIds = collectRepairLinkedPointIds(payload);
  if (linkedPointIds.length === 0) {
    return requiredPoints.slice(0, 4);
  }

  const focused = requiredPoints.filter((item) => linkedPointIds.includes(item.pointId));
  return focused.length > 0 ? focused : requiredPoints.slice(0, 4);
}

function compactDraftScaffold(draftScaffold, mode = "medium_expand") {
  if (!draftScaffold || typeof draftScaffold !== "object") {
    return null;
  }

  const bodyLimit = mode === "long_expand" ? 220 : 180;
  const sectionLimit = mode === "long_expand" ? 72 : 60;
  return compactObject({
    title: trimText(draftScaffold.title || "", 80),
    body: trimText(draftScaffold.body || "", bodyLimit),
    sections: Array.isArray(draftScaffold.sections)
      ? draftScaffold.sections.slice(0, 6).map((item) => {
          if (typeof item === "string") {
            return trimText(item, sectionLimit);
          }
          return compactObject({
            kind: item?.kind || null,
            content: trimText(item?.content || "", sectionLimit)
          });
        }).filter(Boolean)
      : []
  });
}

function readPackAuthoringSlots(payload) {
  return payload?.pack_authoring_prompt?.resolvedContextSlots || {};
}

function readMinimalDraftTargetWordLimit(payload) {
  return payload?.expression_preferences?.targetWordLimit
    || payload?.expression_preferences?.wordLimit
    || payload?.context_brief?.voice?.targetWordLimit
    || readPackAuthoringSlots(payload).contentLength
    || readPackAuthoringSlots(payload).contentLenth
    || null;
}

function normalizeFirstDraftAudienceMode(value) {
  const text = String(value || "").trim().toLowerCase();
  if (!text) {
    return null;
  }
  if (/student|oral|classroom|pupil|学生|同学|课堂|口述/.test(text)) {
    return "student_oral";
  }
  if (/parent|guardian|family|group|家长|家庭|监护|群/.test(text)) {
    return "parent_group";
  }
  return text;
}

function normalizeStructuredFirstDraftAudienceMode(value) {
  const text = String(value || "").trim().toLowerCase();
  if (!text) {
    return null;
  }

  if ([
    "parent_group",
    "parent_group_sync",
    "guardian_group",
    "family_group",
    "student_action_parent_followup"
  ].includes(text)) {
    return "parent_group";
  }

  if ([
    "student_oral",
    "student_announcement",
    "classroom_oral",
    "student_classroom_oral"
  ].includes(text)) {
    return "student_oral";
  }

  if (/parent|guardian|family|group|家长|家庭|监护|群/.test(text)) {
    return "parent_group";
  }
  if (/student|oral|classroom|pupil|学生|同学|课堂|口述/.test(text)) {
    return "student_oral";
  }

  return normalizeFirstDraftAudienceMode(text);
}

function textLooksParentFacing(value) {
  return /家长|家庭|监护|父母|群/.test(String(value || ""));
}

function textLooksStudentFacing(value) {
  return /同学|学生|孩子们|课堂|口述/.test(String(value || ""));
}

function selectAudienceAlignedText(mode, values, maxLength = 60) {
  const list = Array.isArray(values) ? values : [];
  for (const value of list) {
    const text = trimText(value || "", maxLength);
    if (!text) {
      continue;
    }
    if (mode === "student_oral" && textLooksParentFacing(text)) {
      continue;
    }
    if (mode === "parent_group" && textLooksStudentFacing(text) && !/孩子/.test(text)) {
      continue;
    }
    return text;
  }
  return "";
}

function readFirstDraftRuntimeSnapshot(payload) {
  return payload?.expression_preferences?.contractRuntimeSnapshot
    || getRuntimeExecutionPlan(payload)?.contractRuntimeSnapshot
    || null;
}

function readFirstDraftSceneBundle(payload) {
  const snapshot = readFirstDraftRuntimeSnapshot(payload);
  return payload?.context_brief?.sceneBundle
    || snapshot?.sceneBundle
    || getRuntimeExecutionPlan(payload)?.sceneBundle
    || null;
}

function normalizeCompiledTaskActionPoint(item) {
  if (!item || typeof item !== "object") {
    return item;
  }
  const expression = trimText(item.expression || item.text || item.compressedText || "", 200);
  const canonicalExpression = trimText(item.canonicalExpression || item.canonicalText || "", 200);
  return compactObject({
    ...item,
    coreMeaning: trimText(item.coreMeaning || "", 200) || null,
    canonicalExpression: canonicalExpression || null,
    sceneRole: trimText(item.sceneRole || "", 80) || null,
    oralRenderingHint: trimText(item.oralRenderingHint || "", 160) || null,
    sceneFit: Array.isArray(item.sceneFit) ? item.sceneFit.slice(0, 6) : [],
    expression: expression || null,
    text: trimText(item.text || expression || "", 200) || null
  });
}

function normalizeCompiledGenerationTaskPlan(plan) {
  if (!plan || typeof plan !== "object") {
    return null;
  }

  return compactObject({
    ...plan,
    sceneActionFlow: plan.sceneActionFlow && typeof plan.sceneActionFlow === "object"
      ? compactObject({
          ...plan.sceneActionFlow,
          openingScene: trimText(plan.sceneActionFlow.openingScene || "", 80) || null,
          renderingRule: trimText(plan.sceneActionFlow.renderingRule || "", 120) || null,
          flowSteps: Array.isArray(plan.sceneActionFlow.flowSteps)
            ? plan.sceneActionFlow.flowSteps.map((item) => trimText(item, 80)).filter(Boolean).slice(0, 8)
            : []
        })
      : null,
    teacherSpeechMode: plan.teacherSpeechMode && typeof plan.teacherSpeechMode === "object"
      ? compactObject({
          ...plan.teacherSpeechMode,
          mode: trimText(plan.teacherSpeechMode.mode || "", 60) || null,
          mustFeelLike: Array.isArray(plan.teacherSpeechMode.mustFeelLike)
            ? plan.teacherSpeechMode.mustFeelLike.map((item) => trimText(item, 40)).filter(Boolean).slice(0, 6)
            : [],
          mustAvoid: Array.isArray(plan.teacherSpeechMode.mustAvoid)
            ? plan.teacherSpeechMode.mustAvoid.map((item) => trimText(item, 40)).filter(Boolean).slice(0, 6)
            : []
        })
      : null,
    speechSkeleton: plan.speechSkeleton && typeof plan.speechSkeleton === "object"
      ? compactObject({
          ...plan.speechSkeleton,
          schemaVersion: trimText(plan.speechSkeleton.schemaVersion || "", 80) || null,
          addressing: plan.speechSkeleton.addressing && typeof plan.speechSkeleton.addressing === "object"
            ? compactObject({
                ...plan.speechSkeleton.addressing,
                goal: trimText(plan.speechSkeleton.addressing.goal || "", 120) || null,
                allowedForms: Array.isArray(plan.speechSkeleton.addressing.allowedForms)
                  ? plan.speechSkeleton.addressing.allowedForms.map((item) => trimText(item, 40)).filter(Boolean).slice(0, 4)
                  : []
              })
            : null,
          opening: normalizeSpeechSkeletonSlot(plan.speechSkeleton.opening),
          riskLeadIn: normalizeSpeechSkeletonSlot(plan.speechSkeleton.riskLeadIn),
          actionDelivery: normalizeSpeechSkeletonSlot(plan.speechSkeleton.actionDelivery),
          closing: normalizeSpeechSkeletonSlot(plan.speechSkeleton.closing)
        })
      : null,
    selectedActionPoints: Array.isArray(plan.selectedActionPoints)
      ? plan.selectedActionPoints.map((item) => normalizeCompiledTaskActionPoint(item)).filter(Boolean)
      : [],
    weatherActionPoints: Array.isArray(plan.weatherActionPoints)
      ? plan.weatherActionPoints.map((item) => normalizeCompiledTaskActionPoint(item)).filter(Boolean)
      : [],
    localityActionPoints: Array.isArray(plan.localityActionPoints)
      ? plan.localityActionPoints.map((item) => normalizeCompiledTaskActionPoint(item)).filter(Boolean)
      : []
  });
}

function normalizeSpeechSkeletonSlot(slot) {
  if (!slot || typeof slot !== "object") {
    return null;
  }
  return compactObject({
    ...slot,
    goal: trimText(slot.goal || "", 140) || null,
    mustAvoid: Array.isArray(slot.mustAvoid)
      ? slot.mustAvoid.map((item) => trimText(item, 40)).filter(Boolean).slice(0, 6)
      : undefined
  });
}

function buildCompiledGenerationTaskExpressionBoundaries(plan) {
  if (!plan || typeof plan !== "object" || !plan.expressionMode) {
    return [];
  }
  const freedom = plan.expressionFreedom && typeof plan.expressionFreedom === "object"
    ? plan.expressionFreedom
    : {};
  const lines = [
    "必须保留 compiled_generation_task 中动作点的核心语义，但不要求逐字照抄 action point expression。",
    freedom.allowPolishing ? "可以在不突破 locked_contract 的前提下自然润色句式和连接方式。" : null,
    freedom.allowSceneBasedExpansion ? "可以做轻量场景化展开，但不得新增未编译事实、主题或动作点。" : null,
    freedom.allowReorderingForFluency ? "可以为表达顺畅调整动作点呈现顺序，但不得漏掉核心语义。" : null,
    freedom.avoidMechanicalChecklist ? "避免机械清单化，不要只把动作点压缩成规则短句。" : null,
    freedom.avoidRuleCompressionSentence ? "避免规则压缩句，写成当前受众真实会听到或看到的话。" : null
  ];

  return lines.filter(Boolean);
}

function buildCompiledGenerationTaskFusionBoundaries(plan) {
  const fusionPlan = plan?.actionPointFusionPlan;
  if (!fusionPlan || typeof fusionPlan !== "object") {
    return [];
  }
  const coverage = fusionPlan.coveragePolicy && typeof fusionPlan.coveragePolicy === "object"
    ? fusionPlan.coveragePolicy
    : {};
  return [
    "按 actionPointFusionPlan 先建立当前场景，再把动作点融合成自然话语。",
    "不要逐条搬运标准动作句，不要把动作点只用句号串起来。",
    coverage.mayMergeAdjacentPoints ? "可合并相邻动作点，但必须保留各自 coreMeaning。" : null,
    coverage.mayReorderForFluency ? "可为顺口调整动作点顺序，但不能丢核心语义。" : null,
    coverage.mustNotAddUnrelatedPoints ? "不得新增 unrelated action points 或未编译场景。" : null
  ].filter(Boolean);
}

function buildCompiledGenerationTaskSceneSpeechBoundaries(plan) {
  const sceneActionFlow = plan?.sceneActionFlow;
  const teacherSpeechMode = plan?.teacherSpeechMode;
  const flowSteps = Array.isArray(sceneActionFlow?.flowSteps) ? sceneActionFlow.flowSteps : [];
  const mustFeelLike = Array.isArray(teacherSpeechMode?.mustFeelLike) ? teacherSpeechMode.mustFeelLike : [];
  const mustAvoid = Array.isArray(teacherSpeechMode?.mustAvoid) ? teacherSpeechMode.mustAvoid : [];
  if (!sceneActionFlow && !teacherSpeechMode) {
    return [];
  }

  return [
    teacherSpeechMode?.mode ? "写成老师此刻正在开口提醒，不写成规则汇总。" : null,
    mustFeelLike.length > 0 ? `teacherSpeechMode：${mustFeelLike.join("；")}。` : null,
    flowSteps.length > 0 ? `按 sceneActionFlow 的动作顺序组织内容：${flowSteps.join("；")}。` : null,
    sceneActionFlow?.renderingRule === "speak_as_one_natural_reminder_not_as_point_list"
      ? "把动作流说成一段自然提醒，不要拆成逐条清单。"
      : null,
    mustAvoid.length > 0 ? `避免：${mustAvoid.join("、")}。` : null
  ].filter(Boolean);
}

function buildCompiledGenerationTaskSpeechSkeletonBoundaries(plan) {
  const skeleton = plan?.speechSkeleton;
  if (!skeleton || typeof skeleton !== "object") {
    return [];
  }
  const slotNames = ["addressing", "opening", "riskLeadIn", "actionDelivery", "closing"];
  const slotLines = slotNames.map((slotName) => {
    const slot = skeleton[slotName];
    if (!slot || typeof slot !== "object") {
      return null;
    }
    const goal = trimText(slot.goal || "", 120);
    return goal ? `${slotName}：${goal}` : null;
  }).filter(Boolean);
  return [
    "按 speechSkeleton 的表达槽位顺序写：先称谓，再进入眼前场景，再引出风险，再自然展开动作，最后温和收束。",
    "opening 不要先报主题口号，不要使用“把xx记牢”这类模板壳句。",
    "actionDelivery 只覆盖 coreMeaning，不照搬标准句，不写成填空题。",
    ...slotLines
  ];
}

function readCompiledGenerationTaskPlan(payload) {
  const snapshot = readFirstDraftRuntimeSnapshot(payload);
  return normalizeCompiledGenerationTaskPlan(
    payload?.context_brief?.compiledGenerationTaskPlan
    || snapshot?.compiledGenerationTaskPlan
    || getRuntimeExecutionPlan(payload)?.compiledGenerationTaskPlan
    || null
  );
}

function readFirstDraftGenerationPlan(payload) {
  return resolveGenerationPlanForPrompt(payload)
    || payload?.expression_preferences?.generationPlan
    || null;
}

function readFirstDraftPackExpressionContract(payload) {
  return payload?.expression_preferences?.packExpressionContract || null;
}

function firstFinitePositiveNumber(values) {
  for (const value of values) {
    const number = Number(value);
    if (Number.isFinite(number) && number > 0) {
      return number;
    }
  }
  return null;
}

function resolveFirstDraftWordTarget(payload) {
  const slots = readPackAuthoringSlots(payload);
  const generationPlan = readFirstDraftGenerationPlan(payload);
  const expressionPreferences = payload?.expression_preferences || {};
  const contextBrief = resolveContextBriefForPrompt(payload) || {};
  return firstFinitePositiveNumber([
    generationPlan?.effectiveContentLength,
    generationPlan?.requestedContentLength,
    generationPlan?.targetContentLength,
    expressionPreferences.targetWordLimit,
    expressionPreferences.wordLimit,
    contextBrief.voice?.targetWordLimit,
    slots.contentLength,
    slots.contentLenth
  ]);
}

function resolveFirstDraftAudience(payload) {
  const slots = readPackAuthoringSlots(payload);
  const contextBrief = resolveContextBriefForPrompt(payload) || {};
  const sceneBundle = readFirstDraftSceneBundle(payload) || {};
  const generationPlan = readFirstDraftGenerationPlan(payload) || {};
  const packExpressionContract = readFirstDraftPackExpressionContract(payload) || {};
  const structuredCandidates = [
    ["scene_bundle.audienceMode", sceneBundle.audienceMode],
    ["generation_plan.audienceMode", generationPlan.audienceMode],
    ["context_brief.audience.audienceMode", contextBrief.audience?.audienceMode],
    ["context_brief.voice.audienceMode", contextBrief.voice?.audienceMode],
    ["pack_expression_contract.audienceMode", packExpressionContract.audienceMode]
  ];
  const textualCandidates = [
    ["pack_expression_contract.targetAudience", packExpressionContract.targetAudience],
    ["context_brief.voice.audienceFacingLabel", contextBrief.voice?.audienceFacingLabel],
    ["context_brief.audience.audienceLabel", contextBrief.audience?.audienceLabel],
    ["slots.audienceLabel", slots.audienceLabel]
  ];
  let mode = null;
  let modeSource = null;

  for (const [source, value] of structuredCandidates) {
    const normalized = normalizeStructuredFirstDraftAudienceMode(value);
    if (normalized) {
      mode = normalized;
      modeSource = source;
      break;
    }
  }

  if (!mode) {
    for (const [source, value] of textualCandidates) {
      const normalized = normalizeFirstDraftAudienceMode(value);
      if (normalized) {
        mode = normalized;
        modeSource = source;
        break;
      }
    }
  }

  return compactObject({
    mode,
    modeSource,
    audienceModeMissing: !mode,
    audienceFallbackUsed: false,
    audienceMaterialDiagnostic: !mode ? "audience_material_mode_missing" : null,
    salutation: selectAudienceAlignedText(mode, [
      slots.appellation,
      slots.salutation,
      contextBrief.audience?.salutation
    ], 32),
    label: selectAudienceAlignedText(mode, [
      contextBrief.audience?.audienceLabel,
      sceneBundle.audienceLabel,
      generationPlan.audienceLabel,
      packExpressionContract.targetAudience,
      contextBrief.voice?.audienceFacingLabel,
      slots.audienceLabel
    ], 60),
    grade: trimText(slots.grade || slots.gradeLabel || contextBrief.audience?.gradeLabel || "", 40),
    gradeDetail: trimText(contextBrief.audience?.gradeDetail || "", 40),
    gradeCue: trimText(contextBrief.audience?.gradeWritingCue || sceneBundle.gradeWritingCue || generationPlan.gradeWritingCue || "", 90),
    gradeVisibility: contextBrief.audience?.gradeWritingCue
      ? `学段正文显化：${trimText(contextBrief.audience.gradeWritingCue, 90)}`
      : null,
    gradeStructureVisibility: contextBrief.audience?.gradeExpressionStructure
      ? (mode === "student_oral"
        ? `学段正文骨架：${trimText(contextBrief.audience.gradeExpressionStructure, 120)}；动作句数量：${trimText(contextBrief.audience.gradeActionSentenceCount || "未指定", 80)}；动作粒度：${trimText(contextBrief.audience.gradeActionGranularity || "未指定", 80)}；原因深度：${trimText(contextBrief.audience.gradeReasonDepth || "未指定", 80)}；自我约束：${trimText(contextBrief.audience.gradeSelfConstraintMode || "未指定", 80)}。`
        : `学段正文骨架：${trimText(contextBrief.audience.gradeExpressionStructure, 120)}；动作句数量：${trimText(contextBrief.audience.gradeActionSentenceCount || "未指定", 80)}；动作粒度：${trimText(contextBrief.audience.gradeActionGranularity || "未指定", 80)}；原因深度：${trimText(contextBrief.audience.gradeReasonDepth || "未指定", 80)}；协同承接：${trimText(contextBrief.audience.gradeParentCarryMode || "未指定", 80)}；自我约束：${trimText(contextBrief.audience.gradeSelfConstraintMode || "未指定", 80)}。`)
      : null,
    gradeGuidance: uniqueStrings([
      contextBrief.audience?.gradeExpressionStructure,
      contextBrief.audience?.gradeActionSentenceCount,
      contextBrief.audience?.gradeActionGranularity,
      contextBrief.audience?.gradeReasonDepth,
      contextBrief.audience?.gradeParentCarryMode,
      contextBrief.audience?.gradeSelfConstraintMode,
      contextBrief.audience?.gradeToneIntensity,
      contextBrief.audience?.gradeAudienceDepth
    ].map((item) => trimText(item || "", 120)).filter(Boolean)).slice(0, 7)
  });
}

function resolvePromptAudienceDiagnostics(payload) {
  const audience = resolveFirstDraftAudience(payload);
  return compactObject({
    audienceMode: audience.mode || null,
    audienceSource: audience.modeSource || null
  });
}

function collectRepairPromptDiagnostics(payload, promptPayload, userPrompt) {
  const repairInstruction = payload?.repair_instruction || {};
  const issues = readRepairInstructionIssues(repairInstruction);
  const preferredOperations = readRepairPreferredOperations(repairInstruction);
  const linkedPointIds = collectRepairLinkedPointIds(payload);
  const promptText = String(userPrompt || "");
  const filteredPromptLines = Array.isArray(promptPayload?.allowed_materials?.filteredTemplateSnapshot?.selectedTemplate?.promptLines)
    ? promptPayload.allowed_materials.filteredTemplateSnapshot.selectedTemplate.promptLines
    : [];
  const includesBusinessPromptBackbone = /业务原 Prompt 主干/.test(promptText)
    || filteredPromptLines.some((line) => /业务原 Prompt 主干/.test(String(line || "")));
  const audienceForbiddenPhrases = Array.isArray(repairInstruction.audienceBoundaryGuardrail?.forbiddenPhrases)
    ? repairInstruction.audienceBoundaryGuardrail.forbiddenPhrases.filter(Boolean).slice(0, 12)
    : [];

  return compactObject({
    promptContractVersion: promptPayload?.promptContractVersion || null,
    lockedContract: promptPayload?.locked_contract || null,
    allowedMaterialSources: Array.isArray(promptPayload?.allowed_materials?.sources)
      ? promptPayload.allowed_materials.sources
      : [],
    filteredTemplateSnapshotUsed: Boolean(promptPayload?.allowed_materials?.filteredTemplateSnapshot),
    referenceOnlyPresent: Boolean(promptPayload?.reference_only),
    audienceSwitchGuard: compactObject({
      enabled: audienceForbiddenPhrases.length > 0,
      triggered: false,
      reasonCode: null
    }),
    fullRuntimePayloadInjected: false,
    repairIssueCount: issues.length,
    repairLinkedPointCount: linkedPointIds.length,
    repairPreferredOperationCount: preferredOperations.length,
    repairSummaryLength: String(repairInstruction.summary || "").trim().length,
    repairInstructionHasLinkedPoints: linkedPointIds.length > 0,
    repairInstructionLikelyGeneric: issues.length > 1
      && linkedPointIds.length === 0
      && preferredOperations.length === 0,
    lockedPackKind: repairInstruction.lockedPackKind || null,
    lockedDeliveryMode: repairInstruction.lockedDeliveryMode || null,
    lockedAudienceMode: repairInstruction.lockedAudienceMode || null,
    lockedTheme: repairInstruction.lockedTheme || null,
    repairTargetIssues: issues.map((item) => item?.issueType || null).filter(Boolean).slice(0, 8),
    requiredPointsToRestore: Array.isArray(repairInstruction.requiredPointsToRestore)
      ? repairInstruction.requiredPointsToRestore.map((item) => item?.pointId || item?.pointKey || null).filter(Boolean).slice(0, 8)
      : [],
    requiredWeatherActions: Array.isArray(repairInstruction.requiredWeatherActions)
      ? repairInstruction.requiredWeatherActions.slice(0, 6)
      : [],
    requiredSceneBoundary: repairInstruction.requiredSceneBoundary || null,
    themeBoundaryGuardrails: Array.isArray(repairInstruction.themeBoundaryGuardrails)
      ? repairInstruction.themeBoundaryGuardrails.slice(0, 6)
      : [],
    audienceBoundaryMode: repairInstruction.audienceBoundaryGuardrail?.mode || null,
    audienceForbiddenPhrases,
    requiredPointRepairPolicy: repairInstruction.requiredPointRepairPolicy || null,
    repairPatchPolicy: repairInstruction.repairPatchPolicy || null,
    finisherPatchPolicy: repairInstruction.finisherPatchPolicy || null,
    repairExpressionPolicy: repairInstruction.repairExpressionPolicy || null,
    submittedParagraphCount: repairInstruction.submittedParagraphSnapshot?.paragraphCount || 0,
    forbiddenThemeSwitch: Boolean(repairInstruction.forbiddenThemeSwitch),
    forbiddenAudienceSwitch: Boolean(repairInstruction.forbiddenAudienceSwitch),
    businessPromptBackboneIncluded: includesBusinessPromptBackbone,
    parentToneGoalIncluded: /家长群口吻目标：/.test(promptText),
    parentToneGuardrailIncluded: /家长群口吻边界：/.test(promptText)
  });
}

function resolveFirstDraftTheme(payload) {
  const contextBrief = resolveContextBriefForPrompt(payload) || {};
  const sceneBundle = readFirstDraftSceneBundle(payload) || {};
  const generationPlan = readFirstDraftGenerationPlan(payload) || {};
  const primaryTheme = sceneBundle.runtimeThemeId
    || sceneBundle.themeId
    || generationPlan.primaryTheme
    || contextBrief.topic?.primaryTheme
    || null;
  const themeLabel = sceneBundle.guideThemeLabel
    || sceneBundle.themeLabel
    || generationPlan.primaryThemeLabel
    || contextBrief.topic?.primaryThemeLabel
    || primaryTheme;

  return compactObject({
    primaryTheme,
    themeLabel: trimText(themeLabel || "", 48),
    plannedThemeCount: Number(contextBrief.topic?.plannedThemeCount || generationPlan.requestedThemeCount || 0) || null,
    themeSummary: trimText(contextBrief.topic?.plannedThemeSummary || generationPlan.themeSummary || "", 140)
  });
}

function resolveFirstDraftScene(payload) {
  const slots = readPackAuthoringSlots(payload);
  const contextBrief = resolveContextBriefForPrompt(payload) || {};
  const sceneBundle = readFirstDraftSceneBundle(payload) || {};
  const generationPlan = readFirstDraftGenerationPlan(payload) || {};
  const riskFocus = Array.isArray(sceneBundle.sceneFocus?.coreRiskFocus)
    ? sceneBundle.sceneFocus.coreRiskFocus
    : (Array.isArray(sceneBundle.coreRiskFocus) ? sceneBundle.coreRiskFocus : []);

  return compactObject({
    mainScene: trimText(
      sceneBundle.primaryRiskScene
        || generationPlan.primaryRiskScene
        || contextBrief.topic?.primaryRiskScene
        || slots.scene
        || contextBrief.timeWindow?.timeWindowLabel
        || "",
      90
    ),
    sceneFocus: riskFocus.slice(0, 3).map((item) => trimText(item, 60)).filter(Boolean),
    timeWindow: trimText(contextBrief.timeWindow?.timeWindowLabel || slots.datetime || "", 80),
    weatherRole: trimText(contextBrief.dynamicFacts?.weatherRoleSummary || sceneBundle.weatherRoleSummary || "", 90),
    localityRole: trimText(contextBrief.region?.localityGuidanceSummary || sceneBundle.localityExpressionSummary || "", 120)
  });
}

function resolveFirstDraftActionPoints(payload) {
  const contextBrief = resolveContextBriefForPrompt(payload) || {};
  const sceneBundle = readFirstDraftSceneBundle(payload) || {};
  const generationPlan = readFirstDraftGenerationPlan(payload) || {};
  const requestedActionPointCount = firstFinitePositiveNumber([
    generationPlan.requestedActionPointCount,
    contextBrief.topic?.requestedActionPointCount,
    sceneBundle.requestedActionPointCount
  ]);
  const rawPoints = [
    ...(Array.isArray(sceneBundle.actionPoints) ? sceneBundle.actionPoints : []),
    ...(Array.isArray(sceneBundle.contentCandidates?.actionPoints) ? sceneBundle.contentCandidates.actionPoints : []),
    ...(Array.isArray(generationPlan.actionPoints) ? generationPlan.actionPoints : []),
    ...compactRequiredPointChecklist(payload).map((item) => item.compressedText)
  ];
  const actionPoints = uniqueStrings(rawPoints
    .map((item) => {
      if (typeof item === "string") {
        return trimText(item, 90);
      }
      if (item && typeof item === "object") {
        return trimText(item.text || item.content || item.summary || item.compressedText || item.pointText || "", 90);
      }
      return "";
    })
    .filter(Boolean))
    .slice(0, requestedActionPointCount || 5);

  return compactObject({
    requestedActionPointCount,
    instruction: requestedActionPointCount
      ? `最多写${requestedActionPointCount}个马上可执行的动作点。`
      : null,
    actionPoints
  });
}

function resolveFirstDraftStructure(payload, mode, stageId, draftScaffold) {
  const contextBrief = resolveContextBriefForPrompt(payload) || {};
  const generationPlan = readFirstDraftGenerationPlan(payload) || {};
  const packExpressionContract = readFirstDraftPackExpressionContract(payload) || {};
  const requestedThemeCount = firstFinitePositiveNumber([
    generationPlan.requestedThemeCount,
    contextBrief.topic?.requestedThemeCount
  ]);
  const requestedThemeModuleCount = firstFinitePositiveNumber([
    generationPlan.requestedThemeModuleCount,
    contextBrief.topic?.requestedThemeModuleCount
  ]);
  const structureModules = uniqueStrings([
    ...(Array.isArray(generationPlan.requiredStructureModules) ? generationPlan.requiredStructureModules : []),
    ...(Array.isArray(generationPlan.structureModules) ? generationPlan.structureModules : []),
    ...payloadSectionKinds(payload)
  ]).slice(0, 8);
  const stageGoal = isOutlineMode(mode)
    ? "先产出可审结构骨架；body 只写短引导，sections 写后续可扩写的段落职责。"
    : (isExpandMode(mode)
      ? "沿用 draft_scaffold 的结构，只补当前阶段所需正文，不推翻首阶段。"
      : (isMinimalDraftMode(mode)
        ? "快速产出非空可审首稿，完整度优先于复杂结构。"
      : "一次生成可审首稿。"));
  const bodySectionsBoundary = structureModules.length > 0 && (isOutlineMode(mode) || isExpandMode(mode))
    ? "body 只保留总引导或短串联；sections 承载分段正文，不要再重复整篇长文。"
    : null;

  return compactObject({
    stageId,
    mode,
    stageGoal,
    requestedThemeCount,
    requestedThemeModuleCount,
    contractStructure: Array.isArray(packExpressionContract.structure)
      ? packExpressionContract.structure.join(" -> ")
      : null,
    structureModules,
    bodySectionsBoundary,
    draftScaffold: compactDraftScaffold(draftScaffold, mode)
  });
}

function resolveFirstDraftForbiddenExpressions(payload) {
  const contextBrief = resolveContextBriefForPrompt(payload) || {};
  const sceneBundle = readFirstDraftSceneBundle(payload) || {};
  const generationPlan = readFirstDraftGenerationPlan(payload) || {};
  const packExpressionContract = readFirstDraftPackExpressionContract(payload) || {};
  return uniqueStrings([
    ...(Array.isArray(packExpressionContract.bannedPatterns) ? packExpressionContract.bannedPatterns : []),
    ...(Array.isArray(generationPlan.forbiddenExpressions) ? generationPlan.forbiddenExpressions : []),
    ...(Array.isArray(sceneBundle.forbiddenExpressions) ? sceneBundle.forbiddenExpressions : []),
    ...(Array.isArray(contextBrief.output?.forbiddenExpressions) ? contextBrief.output.forbiddenExpressions : [])
  ].map((item) => trimText(item, 60)).filter(Boolean)).slice(0, 6);
}

function resolveFirstDraftStyleReference(payload, audience) {
  const contextBrief = resolveContextBriefForPrompt(payload) || {};
  const sceneBundle = readFirstDraftSceneBundle(payload) || {};
  const generationPlan = readFirstDraftGenerationPlan(payload) || {};
  const packExpressionContract = readFirstDraftPackExpressionContract(payload) || {};
  return selectAudienceAlignedText(audience.mode, [
    packExpressionContract.voice?.styleGoal,
    generationPlan.styleReference,
    sceneBundle.styleReference,
    audience.mode === "parent_group" ? contextBrief.voice?.parentGroupToneGoal : null,
    contextBrief.voice?.audienceToneGoal,
    audience.gradeCue
  ], 90);
}

function resolveFirstDraftPackPromptEssentials(payload) {
  const packAuthoringPrompt = resolvePackAuthoringPromptForPrompt(payload) || {};
  const selectedTemplate = packAuthoringPrompt.selectedTemplate || {};
  const promptLines = selectPromptLinesForExecution(selectedTemplate.promptLines || [], 16);
  return compactObject({
    selectedTemplate: compactObject({
      templateId: selectedTemplate.templateId || null,
      promptLines
    }),
    outputFormatRules: compactObject({
      allowedFields: Array.isArray(packAuthoringPrompt.outputFormatRules?.allowedFields)
        ? packAuthoringPrompt.outputFormatRules.allowedFields
        : [],
      maxSections: packAuthoringPrompt.outputFormatRules?.maxSections ?? null,
      noExtraNotes: packAuthoringPrompt.outputFormatRules?.noExtraNotes ?? null,
      deliveryShape: packAuthoringPrompt.outputFormatRules?.deliveryShape || null,
      paragraphizationPolicy: packAuthoringPrompt.outputFormatRules?.paragraphizationPolicy || null,
      paragraphMergePolicy: packAuthoringPrompt.outputFormatRules?.paragraphMergePolicy || null
    }),
    resolvedContextSlots: compactObject({
      appellation: packAuthoringPrompt.resolvedContextSlots?.appellation || null,
      audienceLabel: packAuthoringPrompt.resolvedContextSlots?.audienceLabel || null,
      scene: packAuthoringPrompt.resolvedContextSlots?.scene || null,
      currentTimeTag: packAuthoringPrompt.resolvedContextSlots?.currentTimeTag || null
    })
  });
}

function resolveFirstDraftCompiledContextHints(payload, taskAudience = null) {
  const contextBrief = resolveContextBriefForPrompt(payload) || {};
  const hints = [];
  const voice = contextBrief.voice || {};
  const audience = contextBrief.audience || {};
  const region = contextBrief.region || {};
  const dynamicFacts = contextBrief.dynamicFacts || {};

  const includeParentFacingHints = taskAudience?.mode !== "student_oral";

  if (includeParentFacingHints && voice.parentGroupToneGoal) {
    hints.push(`家长群口吻目标：${voice.parentGroupToneGoal}。`);
  }
  if (includeParentFacingHints && voice.parentGroupToneGuardrail) {
    hints.push(`家长群口吻边界：${voice.parentGroupToneGuardrail}。`);
  }
  if (audience.gradeWritingCue) {
    hints.push(`学段正文显化：${audience.gradeWritingCue}；动作粒度：${audience.gradeActionGranularity || "未指定"}；语气强度：${audience.gradeToneIntensity || "未指定"}。`);
  }
  if (audience.gradeExpressionStructure) {
    const gradeStructureLine = taskAudience?.mode === "student_oral"
      ? `学段正文骨架：${audience.gradeExpressionStructure}；动作句数量：${audience.gradeActionSentenceCount || "未指定"}；原因深度：${audience.gradeReasonDepth || "未指定"}；自我约束：${audience.gradeSelfConstraintMode || "未指定"}。`
      : `学段正文骨架：${audience.gradeExpressionStructure}；动作句数量：${audience.gradeActionSentenceCount || "未指定"}；原因深度：${audience.gradeReasonDepth || "未指定"}；协同承接：${audience.gradeParentCarryMode || "未指定"}；自我约束：${audience.gradeSelfConstraintMode || "未指定"}。`;
    hints.push(gradeStructureLine);
  }
  if (audience.gradeDetail === "grade_2") {
    hints.push("低年级正文优先短句和直接动作，不要堆抽象原因或制度口吻。");
  }
  if (audience.gradeDetail === "grade_7") {
    hints.push("七年级正文可以多一层原因和自我约束，但仍要保持当前受众模式，不要修回低年级陪同式口吻。");
  }
  if (region.localityGuidanceSummary) {
    hints.push(`属地正文 guidance：${region.localityGuidanceSummary}。`);
  }
  if (region.localityGuidanceGuardrail) {
    hints.push(`属地 guidance 边界：${region.localityGuidanceGuardrail}。`);
  }
  if (dynamicFacts.weatherRoleSummary) {
    hints.push(`天气正文角色：${dynamicFacts.weatherRoleSummary}。`);
  }
  if (dynamicFacts.weatherRoleGuardrail) {
    hints.push(`天气正文边界：${dynamicFacts.weatherRoleGuardrail}。`);
  }
  if (voice.holidayLongFormGuardrail) {
    hints.push(`长提醒边界：${voice.holidayLongFormGuardrail}。`);
  }

  return uniqueStrings(hints.map((item) => trimText(item, 180)).filter(Boolean)).slice(0, 10);
}

function resolveFirstDraftContextVisibility(payload, theme, wordTarget, audience) {
  const contextBrief = resolveContextBriefForPrompt(payload) || {};
  const audienceLabel = trimText(contextBrief.audience?.audienceLabel || "", 80);
  const includeAudience = audienceLabel
    && !(audience?.mode === "student_oral" && textLooksParentFacing(audienceLabel));
  const includeParentFacingHints = audience?.mode !== "student_oral";
  const visibility = [
    theme.primaryTheme ? `主主题已由 context_brief 锁定为：${theme.primaryTheme}。` : null,
    wordTarget ? `长度预算优先服从 context_brief 的目标字数：${wordTarget}。` : null,
    contextBrief.timeWindow?.timeWindowLabel ? `context_brief.timeWindow：${contextBrief.timeWindow.timeWindowLabel}。` : null,
    includeAudience ? `context_brief.audience：${audienceLabel}。` : null
  ];

  if (includeParentFacingHints && contextBrief.voice?.parentGroupToneGoal) {
    visibility.push(`家长群口吻目标：${contextBrief.voice.parentGroupToneGoal}。`);
  }
  if (includeParentFacingHints && contextBrief.voice?.parentGroupToneGuardrail) {
    visibility.push(`家长群口吻边界：${contextBrief.voice.parentGroupToneGuardrail}。`);
  }
  if (contextBrief.audience?.gradeWritingCue) {
    visibility.push(`学段正文显化：${contextBrief.audience.gradeWritingCue}；动作粒度：${contextBrief.audience.gradeActionGranularity || "未指定"}；语气强度：${contextBrief.audience.gradeToneIntensity || "未指定"}。`);
  }
  if (contextBrief.audience?.gradeExpressionStructure) {
    const gradeStructureLine = audience?.mode === "student_oral"
      ? `学段正文骨架：${contextBrief.audience.gradeExpressionStructure}；动作句数量：${contextBrief.audience.gradeActionSentenceCount || "未指定"}；原因深度：${contextBrief.audience.gradeReasonDepth || "未指定"}；自我约束：${contextBrief.audience.gradeSelfConstraintMode || "未指定"}。`
      : `学段正文骨架：${contextBrief.audience.gradeExpressionStructure}；动作句数量：${contextBrief.audience.gradeActionSentenceCount || "未指定"}；原因深度：${contextBrief.audience.gradeReasonDepth || "未指定"}；协同承接：${contextBrief.audience.gradeParentCarryMode || "未指定"}；自我约束：${contextBrief.audience.gradeSelfConstraintMode || "未指定"}。`;
    visibility.push(gradeStructureLine);
  }
  if (contextBrief.audience?.gradeDetail === "grade_2") {
    visibility.push("低年级正文优先短句和直接动作，不要堆抽象原因或制度口吻。");
  }
  if (contextBrief.audience?.gradeDetail === "grade_7") {
    visibility.push("七年级正文可以多一层原因和自我约束，但仍要保持当前受众模式，不要修回低年级陪同式口吻。");
  }
  if (contextBrief.region?.localityGuidanceSummary) {
    visibility.push(`属地正文 guidance：${contextBrief.region.localityGuidanceSummary}。`);
  }
  if (contextBrief.region?.localityGuidanceGuardrail) {
    visibility.push(`属地 guidance 边界：${contextBrief.region.localityGuidanceGuardrail}。`);
  }

  return uniqueStrings(visibility.filter(Boolean));
}

function buildPromptLockedContract(payload, nodeId, options = {}) {
  const repairInstruction = payload?.repair_instruction || {};
  const contextBrief = resolveContextBriefForPrompt(payload) || {};
  const generationPlan = readFirstDraftGenerationPlan(payload) || {};
  const sceneBundle = readFirstDraftSceneBundle(payload) || {};
  const audience = options.audience || resolveFirstDraftAudience(payload);
  const theme = options.theme || resolveFirstDraftTheme(payload);
  const scene = options.scene || resolveFirstDraftScene(payload);
  const repairAudienceBoundary = repairInstruction.audienceBoundaryGuardrail || null;
  const packAudienceBoundary = resolvePackAudienceBoundaryGuardrail(
    payload,
    audience.mode,
    repairInstruction.lockedDeliveryMode
      || generationPlan.deliveryMode
      || sceneBundle.deliveryMode
      || contextBrief.output?.deliveryMode
      || null
  );
  const audienceBoundary = repairAudienceBoundary || packAudienceBoundary;

  return compactObject({
    deliveryMode: repairInstruction.lockedDeliveryMode
      || generationPlan.deliveryMode
      || sceneBundle.deliveryMode
      || contextBrief.output?.deliveryMode
      || null,
    audienceMode: normalizeStructuredFirstDraftAudienceMode(repairInstruction.lockedAudienceMode)
      || audience.mode
      || null,
    theme: repairInstruction.lockedTheme
      || theme.primaryTheme
      || sceneBundle.runtimeThemeId
      || sceneBundle.themeId
      || contextBrief.topic?.primaryTheme
      || null,
    packKind: repairInstruction.lockedPackKind || getPackKind(payload) || null,
    scene: repairInstruction.requiredSceneBoundary?.primaryScene
      || scene.primaryRiskScene
      || scene.scene
      || contextBrief.sceneBundle?.sceneFocus?.primaryRiskScene
      || null,
    audienceBoundary: audienceBoundary ? compactObject({
      mode: audienceBoundary.mode || repairInstruction.lockedAudienceMode || audience.mode || null,
      requiredTone: trimText(audienceBoundary.requiredTone || "", 90),
      forbiddenPhrases: Array.isArray(audienceBoundary.forbiddenPhrases)
        ? audienceBoundary.forbiddenPhrases.slice(0, 10).map((item) => trimText(item, 32)).filter(Boolean)
        : []
    }) : null,
    source: "compiled_runtime_contract"
  });
}

function resolvePackAudienceBoundaryGuardrail(payload, audienceMode, deliveryMode) {
  const strategies = payload?.pack_authoring_prompt?.repairStrategies || {};
  const guardrails = strategies.audienceModeGuardrails && typeof strategies.audienceModeGuardrails === "object"
    ? strategies.audienceModeGuardrails
    : {};
  const canonicalAudienceMode = normalizeStructuredFirstDraftAudienceMode(audienceMode);
  const candidateKeys = uniqueStrings([
    audienceMode,
    canonicalAudienceMode,
    deliveryMode
  ].filter(Boolean));

  for (const key of candidateKeys) {
    if (guardrails[key]) {
      return compactObject({
        mode: key,
        repairHint: guardrails[key].repairHint || null,
        requiredTone: guardrails[key].requiredTone || null,
        forbiddenPhrases: Array.isArray(guardrails[key].forbiddenPhrases)
          ? guardrails[key].forbiddenPhrases.filter(Boolean)
          : []
      });
    }
  }

  return null;
}

function buildFilteredTemplateSnapshot(payload, nodeId, mode) {
  const compiledGenerationTaskPlan = nodeId === "tr.first_draft"
    ? readCompiledGenerationTaskPlan(payload)
    : null;
  if (compiledGenerationTaskPlan) {
    return null;
  }

  const compactPrompt = compactPackAuthoringPromptForExecution(payload, nodeId, mode);
  if (!compactPrompt) {
    return null;
  }

  return compactObject({
    source: "pack_authoring_prompt.filtered_for_execution",
    packKind: compactPrompt.packKind || null,
    selectedTemplate: compactPrompt.selectedTemplate || null,
    resolvedContextSlots: compactPrompt.resolvedContextSlots || null,
    outputFormatRules: compactPrompt.outputFormatRules || null,
    repairStrategies: nodeId === "tr.repair" ? compactPrompt.repairStrategies : null
  });
}

function buildPromptAllowedMaterials(payload, nodeId, options = {}) {
  const mode = options.mode || (nodeId === "tr.repair" ? "repair_patch" : "short_direct");
  const audience = options.audience || resolveFirstDraftAudience(payload);
  const compiledGenerationTaskPlan = nodeId === "tr.first_draft"
    ? readCompiledGenerationTaskPlan(payload)
    : null;
  const filteredTemplateSnapshot = buildFilteredTemplateSnapshot(payload, nodeId, mode);
  const contextHints = nodeId === "tr.first_draft"
    ? resolveFirstDraftCompiledContextHints(payload, audience)
    : buildCompactRepairContextLines(payload);
  const styleReference = nodeId === "tr.first_draft"
    ? (compiledGenerationTaskPlan ? null : resolveFirstDraftStyleReference(payload, audience))
    : null;
  const repairInstruction = nodeId === "tr.repair" ? compactRepairInstruction(payload) : null;
  const audienceBoundaryGuardrail = nodeId === "tr.repair"
    ? repairInstruction?.audienceBoundaryGuardrail
    : resolvePackAudienceBoundaryGuardrail(payload, audience.mode, options.lockedContract?.deliveryMode || null);

  return compactObject({
    source: "pack_filtered_materials",
    sources: uniqueStrings([
      compiledGenerationTaskPlan ? "compiled_generation_task" : null,
      filteredTemplateSnapshot?.source || null,
      !compiledGenerationTaskPlan && contextHints.length > 0 ? "compiled_context_hints" : null,
      styleReference ? "audience_aligned_style_reference" : null,
      repairInstruction ? "repair_instruction" : null
    ].filter(Boolean)),
    filterEvidence: compactObject({
      audienceMode: audience.mode || null,
      deliveryMode: options.lockedContract?.deliveryMode || null,
      selectedBy: "deliveryMode/audienceMode",
      unfilteredTemplatePromptLinesAllowed: false
    }),
    filteredTemplateSnapshot,
    contextHints: compiledGenerationTaskPlan ? [] : contextHints,
    styleReference,
    audienceBoundaryGuardrail
  });
}

function sanitizePromptContractText(value, nodeId) {
  const text = String(value || "");
  if (!text || (nodeId !== "tr.first_draft" && nodeId !== "tr.repair")) {
    return text;
  }

  return text
    .replace(/context_brief 与 pack_authoring_prompt/g, "locked_contract 与 allowed_materials")
    .replace(/pack_authoring_prompt\.repairStrategies/g, "prompt_contract.repair_scope")
    .replace(/pack_authoring_prompt\.selectedTemplate\.promptLines/g, "allowed_materials.filteredTemplateSnapshot")
    .replace(/pack_authoring_prompt/g, "prompt_contract.allowed_materials");
}

function buildPromptTaskObjective(nodeId, options = {}) {
  if (nodeId === "tr.repair") {
    return compactObject({
      taskType: "repair",
      mode: options.mode || "repair_patch",
      stageId: options.stageId || null,
      objective: "只修补 repair_scope 点名的问题，保持 locked_contract 不变。",
      rewritePolicy: "local_patch_only"
    });
  }

  return compactObject({
    taskType: "first_draft",
    mode: options.mode || "short_direct",
    stageId: options.stageId || null,
    objective: options.compiledGenerationTaskPlan
      ? "按 speechSkeleton 的表达槽位渲染自然语言，不新增动作点，不改变受众、主题、位形和场景；写成老师此刻真的会开口说的话。"
      : "按 locked_contract 和 allowed_materials 生成唯一首稿。",
    rewritePolicy: "draft_once"
  });
}

function buildPromptRepairScope(payload) {
  const repairInstruction = compactRepairInstruction(payload);
  if (!repairInstruction) {
    return null;
  }

  return compactObject({
    repairTargetIssues: repairInstruction.issues || [],
    targetIssueTypes: repairInstruction.repairTargetIssues || [],
    requiredPointsToRestore: repairInstruction.requiredPointsToRestore || [],
    preferredOperations: repairInstruction.preferredOperations || [],
    requiredWeatherActions: repairInstruction.requiredWeatherActions || [],
    requiredSceneBoundary: repairInstruction.requiredSceneBoundary || null,
    themeBoundaryGuardrails: repairInstruction.themeBoundaryGuardrails || [],
    audienceBoundaryGuardrail: repairInstruction.audienceBoundaryGuardrail || null,
    requiredPointRepairPolicy: repairInstruction.requiredPointRepairPolicy || null,
    repairPatchPolicy: repairInstruction.repairPatchPolicy || null,
    finisherPatchPolicy: repairInstruction.finisherPatchPolicy || null,
    repairExpressionPolicy: repairInstruction.repairExpressionPolicy || null,
    submittedParagraphSnapshot: repairInstruction.submittedParagraphSnapshot || null,
    forbiddenThemeSwitch: repairInstruction.forbiddenThemeSwitch ?? null,
    forbiddenAudienceSwitch: repairInstruction.forbiddenAudienceSwitch ?? null,
    scopeRule: "只补 repairTargetIssues 和 requiredPointsToRestore，不重新套用未过滤模板。"
  });
}

function buildPromptOutputContract(payload, nodeId, options = {}) {
  const expressionPreferences = payload?.expression_preferences || {};
  const targetWordLimit = options.wordTarget
    || (nodeId === "tr.first_draft" ? resolveFirstDraftWordTarget(payload) : null)
    || expressionPreferences.targetWordLimit
    || expressionPreferences.wordLimit
    || null;
  const theme = options.theme || resolveFirstDraftTheme(payload);
  const themeLabel = theme.themeLabel || theme.primaryTheme || "主题";

  return compactObject({
    jsonOnly: nodeId !== "tr.first_draft" || !isMinimalDraftMode(options.mode),
    plainTextAllowed: nodeId === "tr.first_draft" && isMinimalDraftMode(options.mode),
    fields: ["title", "body", "sections", "metadata"].filter((item) => nodeId === "tr.first_draft" || item !== "metadata"),
    titleRule: `title 使用 {${themeLabel}} 这类主题标题；不要把标题重复写进 body。`,
    bodyRule: "body 只写正文，不重复标题，不输出两版备选稿。",
    sectionsRule: "sections 只在结构需要时使用；不要与 body 整段重复。",
    deliveryShape: payload?.pack_authoring_prompt?.outputFormatRules?.deliveryShape || null,
    paragraphizationPolicy: payload?.pack_authoring_prompt?.outputFormatRules?.paragraphizationPolicy || null,
    paragraphMergePolicy: payload?.pack_authoring_prompt?.outputFormatRules?.paragraphMergePolicy || null,
    targetWordLimit,
    executionTier: options.executionTier || getExecutionTier(payload, nodeId),
    stageId: options.stageId || null
  });
}

function buildPromptReferenceOnly(payload, nodeId, audience) {
  const packExpressionContract = readFirstDraftPackExpressionContract(payload) || {};
  const examples = Array.isArray(packExpressionContract.positiveExamples)
    ? packExpressionContract.positiveExamples
      .map((item) => selectAudienceAlignedText(audience?.mode || null, [item], 120))
      .filter(Boolean)
      .slice(0, nodeId === "tr.repair" ? 1 : 2)
    : [];

  return compactObject({
    boundary: "reference_only_never_override_locked_contract",
    positiveExampleAvailable: examples.length > 0,
    exampleSource: examples.length > 0 ? "pack_expression_contract.positiveExamples" : null,
    styleReference: nodeId === "tr.repair" ? null : resolveFirstDraftStyleReference(payload, audience),
    note: examples.length > 0
      ? "正例样本只登记为参考来源，不把完整样本注入模型；不得覆盖 locked_contract、repair_scope 或 output_contract。"
      : null
  });
}

function buildCompiledTaskContextBriefVisibility({ payload, audience, theme, scene, wordTarget }) {
  const contextBrief = resolveContextBriefForPrompt(payload) || {};
  const includeGradeWritingHints = audience?.mode === "parent_group";
  const visibility = [
    theme?.primaryTheme ? `主主题已由 context_brief 锁定为：${theme.primaryTheme}。` : null,
    Number.isFinite(Number(wordTarget)) ? `长度预算优先服从 context_brief 的目标字数：${wordTarget}。` : null,
    scene?.mainScene ? `context_brief.timeWindow：${scene.mainScene}。` : null,
    audience?.label ? `context_brief.audience：${audience.label}。` : null,
    includeGradeWritingHints && contextBrief.voice?.parentGroupToneGoal ? `家长群口吻目标：${contextBrief.voice.parentGroupToneGoal}。` : null,
    includeGradeWritingHints && contextBrief.voice?.parentGroupToneGuardrail ? `家长群口吻边界：${contextBrief.voice.parentGroupToneGuardrail}。` : null,
    includeGradeWritingHints && audience?.gradeVisibility ? audience.gradeVisibility : null,
    includeGradeWritingHints && audience?.gradeStructureVisibility ? audience.gradeStructureVisibility : null,
    includeGradeWritingHints && Array.isArray(audience?.gradeGuidance) && audience.gradeGuidance.length > 0
      ? `学段表达要点：${audience.gradeGuidance.join("；")}。`
      : null,
    includeGradeWritingHints && audience?.gradeDetail === "grade_2"
      ? "低年级正文优先短句和直接动作，不要堆抽象原因或制度口吻。"
      : null,
    includeGradeWritingHints && audience?.gradeDetail === "grade_7"
      ? "七年级正文可以多一层原因和自我约束，但仍要保持当前受众模式，不要修回低年级陪同式口吻。"
      : null,
    includeGradeWritingHints && contextBrief.region?.localityGuidanceSummary
      ? `属地正文 guidance：${contextBrief.region.localityGuidanceSummary}。`
      : null,
    includeGradeWritingHints && contextBrief.region?.localityGuidanceGuardrail
      ? `属地 guidance 边界：${contextBrief.region.localityGuidanceGuardrail}。`
      : null,
    includeGradeWritingHints && contextBrief.dynamicFacts?.weatherRoleSummary
      ? `天气正文角色：${contextBrief.dynamicFacts.weatherRoleSummary}。`
      : null,
    includeGradeWritingHints && contextBrief.dynamicFacts?.weatherRoleGuardrail
      ? `天气正文边界：${contextBrief.dynamicFacts.weatherRoleGuardrail}。`
      : null
  ];
  return uniqueStrings(visibility.filter(Boolean));
}

function buildFirstDraftTaskBrief(payload, options = {}) {
  const mode = options.mode || "short_direct";
  const stageId = options.stageId || null;
  const contextBrief = resolveContextBriefForPrompt(payload) || {};
  const generationPlan = readFirstDraftGenerationPlan(payload) || {};
  const rawCompiledGenerationTaskPlan = readCompiledGenerationTaskPlan(payload);
  const lightweightBusinessPromptCandidate = resolveLightweightBusinessPromptCandidate(rawCompiledGenerationTaskPlan);
  const lightweightBusinessPromptCandidateUsed = Boolean(
    lightweightBusinessPromptCandidate
    && isLightweightBusinessPromptCandidateEnabled(lightweightBusinessPromptCandidate)
  );
  const compiledGenerationTaskPlan = rawCompiledGenerationTaskPlan
    ? omitLightweightBusinessPromptCandidate(rawCompiledGenerationTaskPlan)
    : null;
  const useCompiledGenerationTaskPlan = Boolean(compiledGenerationTaskPlan);
  const audience = resolveFirstDraftAudience(payload);
  const theme = resolveFirstDraftTheme(payload);
  const actionPlan = resolveFirstDraftActionPoints(payload);
  const wordTarget = resolveFirstDraftWordTarget(payload);
  const themeLabel = theme.themeLabel || theme.primaryTheme || "主题";
  const packKindRules = useCompiledGenerationTaskPlan
    ? []
    : uniqueStrings([
      trimText(contextBrief.topic?.themeExecutionRule || "", 140),
      actionPlan.instruction || ""
    ].filter(Boolean));
  const scene = resolveFirstDraftScene(payload);
  const lockedContract = buildPromptLockedContract(payload, "tr.first_draft", { audience, theme, scene });
  const allowedMaterials = buildPromptAllowedMaterials(payload, "tr.first_draft", {
    mode,
    audience: useCompiledGenerationTaskPlan
      ? compactObject({
          mode: audience.mode || null,
          modeSource: audience.modeSource || null,
          audienceModeMissing: audience.audienceModeMissing || false,
          audienceFallbackUsed: audience.audienceFallbackUsed || false,
          grade: audience.grade || null
        })
      : audience,
    lockedContract
  });
  const outputContract = buildPromptOutputContract(payload, "tr.first_draft", {
    mode,
    stageId,
    executionTier: options.executionTier || null,
    theme,
    wordTarget
  });
  const referenceOnly = buildPromptReferenceOnly(payload, "tr.first_draft", audience);

  const compiledDraftingHints = useCompiledGenerationTaskPlan
    ? []
    : uniqueStrings([
      ...buildCompiledBusinessBoundaryHints(payload),
      ...compactDraftingChecklist(
        payload,
        payload?.expression_preferences || {},
        readFirstDraftPackExpressionContract(payload)
      )
    ]).slice(0, 10);

  return compactObject({
    schemaVersion: `${PROMPT_CONTRACT_VERSION}.first_draft`,
    promptContractVersion: PROMPT_CONTRACT_VERSION,
    node: "tr.first_draft",
    contractPriority: [
      "locked_contract",
      "task_objective",
      lightweightBusinessPromptCandidateUsed ? "lightweight_business_prompt_candidate" : null,
      useCompiledGenerationTaskPlan ? "compiled_generation_task" : null,
      "allowed_materials",
      "output_contract",
      "reference_only"
    ].filter(Boolean),
    locked_contract: lockedContract,
    task_objective: buildPromptTaskObjective("tr.first_draft", {
      mode,
      stageId,
      compiledGenerationTaskPlan
    }),
    compiled_generation_task: compiledGenerationTaskPlan || null,
    firstDraftPromptMode: lightweightBusinessPromptCandidateUsed
      ? "lightweight_business_prompt_candidate"
      : "speech_skeleton_mainline",
    lightweightBusinessPromptCandidate: lightweightBusinessPromptCandidateUsed
      ? lightweightBusinessPromptCandidate
      : null,
    lightweightBusinessPromptCandidateAvailable: Boolean(lightweightBusinessPromptCandidate),
    allowed_materials: allowedMaterials,
    output_contract: outputContract,
    reference_only: referenceOnly,
    promptMode: mode,
    source: "compiled_pack_runtime_artifacts",
    packKind: getPackKind(payload),
    deliveryMode: generationPlan.deliveryMode || contextBrief.output?.deliveryMode || null,
    contextBriefVisibility: useCompiledGenerationTaskPlan
      ? buildCompiledTaskContextBriefVisibility({ payload, audience, theme, scene, wordTarget })
      : resolveFirstDraftContextVisibility(payload, theme, wordTarget, audience),
    audience: useCompiledGenerationTaskPlan
      ? compactObject({
          mode: audience.mode || null,
          modeSource: audience.modeSource || null,
          audienceModeMissing: audience.audienceModeMissing || false,
          audienceFallbackUsed: audience.audienceFallbackUsed || false,
          label: audience.label || null,
          grade: audience.grade || null,
          gradeDetail: audience.gradeDetail || null
        })
      : audience,
    theme,
    scene,
    wordBudget: wordTarget
      ? {
          target: wordTarget,
          policy: "single_target_from_compiled_context"
        }
      : null,
    packKindRules,
    structure: resolveFirstDraftStructure(payload, mode, stageId, options.draftScaffold),
    requiredActionPlan: useCompiledGenerationTaskPlan ? null : actionPlan,
    packPromptEssentials: useCompiledGenerationTaskPlan ? null : allowedMaterials.filteredTemplateSnapshot,
    compiledContextHints: useCompiledGenerationTaskPlan ? null : resolveFirstDraftCompiledContextHints(payload, audience),
    compiledDraftingHints,
    forbiddenExpressions: resolveFirstDraftForbiddenExpressions(payload),
    styleReference: useCompiledGenerationTaskPlan ? null : resolveFirstDraftStyleReference(payload, audience),
    outputSchema: {
      type: "json_object",
      fields: ["title", "body", "sections", "metadata"],
      titleRule: `title 使用 {${themeLabel}} 这类主题标题；不要把标题重复写进 body。`,
      bodyRule: "body 只写正文，不重复标题，不输出两版备选稿。",
      sectionsRule: "sections 只在结构需要时使用；不要与 body 整段重复。"
    },
    generationBoundaries: [
      "只使用本任务书起草首稿。",
      "不得输出两版备选稿。",
      "不要解释生成过程。",
      "不要把审计、修补、证据、运行诊断字段写进正文。",
      useCompiledGenerationTaskPlan ? "不得新增 compiled_generation_task 之外的动作点。" : null,
      ...buildCompiledGenerationTaskExpressionBoundaries(compiledGenerationTaskPlan),
      ...buildCompiledGenerationTaskFusionBoundaries(compiledGenerationTaskPlan),
      ...buildCompiledGenerationTaskSceneSpeechBoundaries(compiledGenerationTaskPlan),
      ...buildCompiledGenerationTaskSpeechSkeletonBoundaries(compiledGenerationTaskPlan)
    ]
  });
}

function buildCompiledBusinessBoundaryHints(payload) {
  const hints = [];
  if (getPackKind(payload) === "dismissal_1m"
    && hasPoint(payload, "traffic_safety.road_crossing_boundary")
    && hasPoint(payload, "traffic_safety.pickup_route_order")) {
    hints.push("交通安全 1 分钟提醒必须先说路口或过街边界，再按 Pack 已编译动作点补齐通行或接送秩序，不要写成交警通知。");
  }
  return hints;
}

function buildMinimalDraftPromptPayload(payload) {
  const slots = readPackAuthoringSlots(payload);
  const contextBrief = resolveContextBriefForPrompt(payload) || {};
  const themes = getPlannedThemeScenarios(payload);
  const targetWordLimit = readMinimalDraftTargetWordLimit(payload);
  return compactObject({
    mode: "minimal_draft",
    packKind: getPackKind(payload),
    outputGoal: "先生成一版可审正文，内容完整度优先于复杂结构。",
    targetWordLimit,
    audience: compactObject({
      appellation: trimText(slots.appellation || slots.salutation || contextBrief.audience?.salutation || "", 32),
      audienceLabel: trimText(slots.audienceLabel || contextBrief.voice?.audienceFacingLabel || contextBrief.audience?.audienceLabel || "", 50),
      grade: trimText(slots.grade || slots.gradeLabel || contextBrief.audience?.gradeLabel || "", 40),
      gradeCue: trimText(contextBrief.audience?.gradeWritingCue || "", 80)
    }),
    scene: compactObject({
      datetime: trimText(slots.datetime || slots.currentDate || "", 60),
      scene: trimText(slots.scene || contextBrief.timeWindow?.timeWindowLabel || "", 90),
      timeWindow: trimText(contextBrief.timeWindow?.timeWindowLabel || "", 90)
    }),
    themes: compactObject({
      requestedCount: getPlannedThemeCount(payload) || null,
      primaryTheme: contextBrief.topic?.primaryTheme || null,
      themeSummary: trimText(contextBrief.topic?.plannedThemeSummary || "", 160),
      orderedThemes: themes.slice(0, 8)
    }),
    region: compactObject({
      prv: trimText(slots.prv || "", 32),
      city: trimText(slots.city || "", 32),
      regionLabel: trimText(slots.regionLabel || contextBrief.region?.localityGuidanceSummary || "", 120),
      guidance: trimText(contextBrief.region?.localityGuidanceSummary || "", 160),
      guardrail: trimText(contextBrief.region?.localityGuidanceGuardrail || "", 120)
    }),
    outputFormat: compactObject({
      plainTextAllowed: true,
      titleAllowed: true,
      sectionsOptional: true,
      noExplanation: true,
      singleDraftOnly: true
    })
  });
}

function buildFirstDraftTaskBriefUserPrompt(taskBrief, fragment = {}, { plainTextAllowed = false } = {}) {
  const compiledGenerationTaskPlanUsed = Boolean(taskBrief?.compiled_generation_task);
  const lines = [
    "node=tr.first_draft",
    "prompt_contract：按 locked_contract -> task_objective -> allowed_materials -> output_contract -> reference_only 的优先级执行。",
    "execution_plan：仅使用 Prompt Contract 中的 locked_contract、allowed_materials、output_contract 和兼容任务书字段。",
    "你是受统一路由治理的首稿生成节点。",
    compiledGenerationTaskPlanUsed
      ? "请按 compiled_generation_task.speechSkeleton 的槽位顺序渲染自然语言，不新增动作点，不改变受众、主题、位形和场景；写成老师当面提醒，不要写成规则清单。"
      : "请只使用下面的 Prompt Contract 起草，不要引用运行态、审计态、修补态或证据字段。",
    plainTextAllowed
      ? "可以用自然文本快速返回可审正文；若返回 JSON，只允许 title、body、sections、metadata。"
      : "只能返回一个 JSON 对象；字段只允许 title、body、sections、metadata。",
    "title 放 {主题} 形式的标题，body 不要重复标题。",
    "只输出一个成稿版本，不要给备选方案，不要解释你的思路。",
    fragment.packSubject ? `当前注入 Pack：${fragment.packSubject}` : null,
    fragment.goal ? `当前节点目标：${fragment.goal}` : null,
    "",
    "生成任务书：",
    JSON.stringify(taskBrief)
  ];

  return lines.filter(Boolean).join("\n");
}

function buildSharedBusinessContractLines(nodeId, payload) {
  const lines = [];
  const currentAudienceMode = nodeId === "tr.repair"
    ? (normalizeStructuredFirstDraftAudienceMode(payload?.repair_instruction?.lockedAudienceMode)
      || normalizeStructuredFirstDraftAudienceMode(payload?.repair_instruction?.audienceBoundaryGuardrail?.mode)
      || resolveFirstDraftAudience(payload).mode)
    : resolveFirstDraftAudience(payload).mode;
  const includeParentFacingHints = currentAudienceMode !== "student_oral";
  if (nodeId === "tr.repair"
    && getPackKind(payload) === "dismissal_1m"
    && hasPoint(payload, "anti_bullying.not_acceptable")
    && hasPoint(payload, "anti_bullying.seek_trusted_help")) {
    lines.push("防欺凌 1 分钟提醒必须包含短边界锚点：别围观、别起哄、别推搡；遇到情况先离开，立刻告诉老师或家长。不得只写“欺凌零容忍”和泛化求助。");
  }
  if (nodeId === "tr.repair"
    && getPackKind(payload) === "dismissal_1m"
    && hasPoint(payload, "traffic_safety.road_crossing_boundary")
    && hasPoint(payload, "traffic_safety.pickup_route_order")) {
    lines.push("交通安全 1 分钟提醒必须先说路口或过街边界，再按 Pack 已编译动作点补齐通行或接送秩序，不要写成交警通知。");
  }
  if (payload?.pack_authoring_prompt?.selectedTemplate?.promptLines?.length > 0) {
    lines.push("只能读取 Prompt Contract 中 allowed_materials.filteredTemplateSnapshot 的已过滤模板快照，不得回读原始 selectedTemplate.promptLines。");
  }
  if (payload?.pack_authoring_prompt?.outputFormatRules) {
    lines.push("字段、结构和禁区必须服从 Prompt Contract.output_contract，不能被样式自由覆盖。");
  }
  if (nodeId === "tr.repair" && payload?.pack_authoring_prompt?.repairStrategies) {
    lines.push("repair 必须优先遵循 Prompt Contract.repair_scope，模板参考只能来自已过滤快照。");
  }

  const packExpressionContract = payload?.expression_preferences?.packExpressionContract || null;
  if (packExpressionContract?.targetAudience) {
    if (packExpressionContract?.packKind !== "holiday_30m") {
      lines.push(`当前 1530 表达对象：${packExpressionContract.targetAudience}。`);
    }
  }
  if (packExpressionContract?.voice?.styleGoal) {
    lines.push(`整体语气必须保持：${packExpressionContract.voice.styleGoal}。`);
  }
  if (Array.isArray(packExpressionContract?.structure) && packExpressionContract.structure.length > 0) {
    if (packExpressionContract?.packKind === "holiday_30m") {
      lines.push("正文结构先成 5 段：政策或风险锚点 -> 主题讲解 -> 互动提问或案例 -> 家校协同 -> 留痕确认。");
    } else {
      lines.push(`正文结构优先贴合：${packExpressionContract.structure.join(" -> ")}。`);
    }
  }
  if (packExpressionContract?.packKind === "weekly_5m") {
    lines.push("周度内容不要显式写“本周复盘/下周前瞻/家校协同”等栏目名，请用自然语句承接三段功能。");
  }
  if (packExpressionContract?.packKind === "holiday_30m") {
    lines.push("holiday_30m 首稿先求非空、结构成立、主点齐，不要求一次写满全部讲解细节。");
    lines.push("优先先把 policy_anchor、topic_explanation、family_coordination、record_requirement 写成立；interaction_block 先给 1 句问答或案例提示即可。");
    lines.push("interaction_block 至少要落一条情景提问：例如“如果看到同伴靠近河塘/水坑，该怎么办？”。");
    lines.push("anti_drowning.seek_help_first 要直接写成“先呼救找大人/老师/家长，不盲目施救”这类完整动作句。");
    lines.push("若 sections 已按结构写出各段要点，body 只保留总引导或短串联，不要再重复整篇长文。");
    lines.push("holiday_30m 要按当前受众模式认真解释一次，不要写成制度通知、上级要求转发或落实方案。");
    if (payload?.context_brief?.topic?.primaryTheme === "extreme_weather_general_safety") {
      lines.push("当前 holiday_30m 主主题是天气安全，interaction_block 不要再写河塘、水坑、景区或走散；应改成天气突变、雷雨大风、积水和接送调整场景。");
    }
  }
  if (getPackKind(payload) === "holiday_30m"
    && hasPoint(payload, "extreme_weather_general_safety.check_weather_warning")
    && hasPoint(payload, "extreme_weather_general_safety.home_weather_safety")) {
    lines.push("天气安全 holiday_30m 必须围绕天气主线展开：先讲天气和预警，再讲减少危险户外活动、接送和路上调整、到家后的用电防雷或补水休息，不要写成防溺水/景区/走散拼盘。");
  }
  if (payload?.context_brief?.topic?.primaryTheme) {
    lines.push(`主主题已由 context_brief 锁定为：${payload.context_brief.topic.primaryTheme}。`);
  }
  if (payload?.context_brief?.decisionGuardrail?.multiThemePlanMustBeVisible && payload?.context_brief?.topic?.themeExecutionRule) {
    lines.push(`多主题执行规则：${payload.context_brief.topic.themeExecutionRule}。`);
  }
  if (payload?.context_brief?.topic?.secondaryWatchlist?.length > 0) {
    if (payload?.context_brief?.decisionGuardrail?.secondaryWatchlistOnly === false) {
      lines.push("secondaryWatchlist 当前属于多主题正文计划的一部分，必须按主题计划显式进入正文。");
    } else {
      lines.push("secondaryWatchlist 只可补充，不得抢主位或改写主主题。");
    }
  }
  if (payload?.context_brief?.topic) {
    lines.push("recommendationBoundaryAudit、公开求助电话、长政策依据、动态事实证据只允许停留在 metadata / context_brief / prompt slots / audit，不要直接写进正文。");
  }
  if (payload?.context_brief?.voice?.audienceFacingLabel) {
    lines.push(`当前写作对象：${payload.context_brief.voice.audienceFacingLabel}。`);
  }
  if (includeParentFacingHints && payload?.context_brief?.voice?.parentGroupToneGoal) {
    lines.push(`家长群口吻目标：${payload.context_brief.voice.parentGroupToneGoal}。`);
  }
  if (includeParentFacingHints && payload?.context_brief?.voice?.parentGroupToneGuardrail) {
    lines.push(`家长群口吻边界：${payload.context_brief.voice.parentGroupToneGuardrail}。`);
  }
  if (payload?.context_brief?.audience?.gradeWritingCue) {
    lines.push(`学段正文显化：${payload.context_brief.audience.gradeWritingCue}；动作粒度：${payload.context_brief.audience.gradeActionGranularity || "未指定"}；语气强度：${payload.context_brief.audience.gradeToneIntensity || "未指定"}。`);
  }
  if (payload?.context_brief?.audience?.gradeExpressionStructure) {
    lines.push(`学段正文骨架：${payload.context_brief.audience.gradeExpressionStructure}；动作句数量：${payload.context_brief.audience.gradeActionSentenceCount || "未指定"}；原因深度：${payload.context_brief.audience.gradeReasonDepth || "未指定"}；协同承接：${payload.context_brief.audience.gradeParentCarryMode || "未指定"}；自我约束：${payload.context_brief.audience.gradeSelfConstraintMode || "未指定"}。`);
  }
  if (payload?.context_brief?.audience?.gradeDetail === "grade_2") {
    lines.push("低年级正文优先短句和直接动作，不要堆抽象原因或制度口吻。");
  }
  if (payload?.context_brief?.audience?.gradeDetail === "grade_7") {
    lines.push("七年级正文可以多一层原因和自我约束，但仍要保持当前受众模式，不要修回低年级陪同式口吻。");
  }
  if (nodeId === "tr.repair" && payload?.context_brief?.audience?.gradeExpressionStructure) {
    lines.push("repair 不得抹平 grade_2 / grade_7 的正文差异；若首稿已形成动作句数量、解释深度和受众承接强弱，repair 只能补缺口，不能修回同质表达。");
  }
  if (payload?.context_brief?.region?.localityGuidanceSummary) {
    lines.push(`属地正文 guidance：${payload.context_brief.region.localityGuidanceSummary}。`);
  }
  if (payload?.context_brief?.region?.localityGuidanceGuardrail) {
    lines.push(`属地 guidance 边界：${payload.context_brief.region.localityGuidanceGuardrail}。`);
  }
  if (nodeId === "tr.repair" && payload?.context_brief?.region?.localityGuidanceSummary) {
    lines.push("repair 不得把已经形成的属地 guidance 抹成纯抽象句；只允许继续保留场景感，不允许编造具体地名。");
  }
  if (payload?.context_brief?.timeWindow?.timeWindowLabel) {
    lines.push(`当前时段/情境：${payload.context_brief.timeWindow.timeWindowLabel}。`);
  }
  if (payload?.context_brief?.dynamicFacts?.weatherRoleSummary) {
    lines.push(`天气正文角色：${payload.context_brief.dynamicFacts.weatherRoleSummary}。`);
  }
  if (payload?.context_brief?.dynamicFacts?.weatherRoleGuardrail) {
    lines.push(`天气正文边界：${payload.context_brief.dynamicFacts.weatherRoleGuardrail}。`);
  }
  if (payload?.context_brief?.voice?.targetWordLimit) {
    lines.push(`长度预算优先服从 context_brief 的目标字数：${payload.context_brief.voice.targetWordLimit}。`);
  }
  if (payload?.context_brief?.voice?.holidayLongFormGuardrail) {
    lines.push(`长提醒边界：${payload.context_brief.voice.holidayLongFormGuardrail}。`);
  }
  if (Array.isArray(packExpressionContract?.bannedPatterns) && packExpressionContract.bannedPatterns.length > 0) {
    lines.push(`不得出现“${packExpressionContract.bannedPatterns.slice(0, 2).join("”“")}”这类表达。`);
  }
  if (packExpressionContract?.packKind !== "holiday_30m"
    && Array.isArray(packExpressionContract?.positiveExamples)
    && packExpressionContract.positiveExamples[0]) {
    lines.push(`风格参考：${packExpressionContract.positiveExamples[0]}`);
  }

  if (lockedAudienceMode === "student_oral") {
    return lines.filter((line) => !textLooksParentFacing(line));
  }

  return lines;
}

function buildPromptPayload(nodeId, payload, options = {}) {
  if (nodeId !== "tr.first_draft" && nodeId !== "tr.repair") {
    return payload;
  }

  const mode = options.mode || (nodeId === "tr.repair" ? "repair_patch" : "short_direct");
  if (nodeId === "tr.first_draft") {
    return buildFirstDraftTaskBrief(payload, {
      mode,
      stageId: options.stageId || null,
      executionTier: options.executionTier || null,
      draftScaffold: options.draftScaffold || null
    });
  }

  const expressionPreferences = payload?.expression_preferences || {};
  const packExpressionContract = expressionPreferences.packExpressionContract || null;
  const targetWordLimit = expressionPreferences.targetWordLimit || expressionPreferences.wordLimit || null;
  const compactPackExpressionContract = compactPackExpressionContractForPrompt(payload, packExpressionContract);
  const executionTier = options.executionTier || getExecutionTier(payload, nodeId);
  const stageId = options.stageId || null;
  const draftScaffold = compactDraftScaffold(options.draftScaffold, mode);
  const focusedRepairPoints = compactRepairRequiredPointChecklist(payload);
  const includeDynamicFacts = !(isRetryCompactMode(mode) || isOutlineMode(mode) || mode === "long_expand");
  const includeDynamicFactsForFirstDraft = includeDynamicFacts && !isExpandMode(mode);

  if (nodeId === "tr.repair") {
    const repairAudience = resolveFirstDraftAudience(payload);
    const repairTheme = resolveFirstDraftTheme(payload);
    const repairScene = resolveFirstDraftScene(payload);
    const lockedContract = buildPromptLockedContract(payload, nodeId, {
      audience: repairAudience,
      theme: repairTheme,
      scene: repairScene
    });
    const repairScope = buildPromptRepairScope(payload);
    const allowedMaterials = buildPromptAllowedMaterials(payload, nodeId, {
      mode,
      audience: repairAudience,
      lockedContract
    });
    const outputContract = buildPromptOutputContract(payload, nodeId, {
      mode,
      stageId,
      executionTier,
      theme: repairTheme
    });

    return compactObject({
      schemaVersion: `${PROMPT_CONTRACT_VERSION}.repair`,
      promptContractVersion: PROMPT_CONTRACT_VERSION,
      node: "tr.repair",
      contractPriority: [
        "locked_contract",
        "task_objective",
        "allowed_materials",
        "repair_scope",
        "output_contract",
        "reference_only"
      ],
      locked_contract: lockedContract,
      task_objective: buildPromptTaskObjective(nodeId, { mode, stageId }),
      allowed_materials: allowedMaterials,
      repair_scope: repairScope,
      output_contract: outputContract,
      reference_only: buildPromptReferenceOnly(payload, nodeId, repairAudience),
      current_draft: compactRepairDraftForPrompt(payload, mode),
      request_meta: compactObject({
        requestId: payload?.request_meta?.requestId || null
      }),
      execution_plan: compactExecutionPlanForPrompt(payload),
      staged_execution: compactObject({
        executionTier,
        strategy: getNodeExecutionPlan(payload, nodeId)?.strategy || null,
        stageId
      }),
      repair_instruction: compactRepairInstruction(payload),
      locked_boundaries: compactObject({
        requiredPointChecklist: focusedRepairPoints,
        focusedRequiredPointChecklist: focusedRepairPoints,
        immutableSegments: compactImmutableSegments(payload),
        fixedFacts: compactFixedFacts(payload),
        sectionKinds: payloadSectionKinds(payload)
      }),
      render_plan: compactObject({
        sectionKinds: payloadSectionKinds(payload)
      }),
      dynamic_checked_facts: isRetryCompactMode(mode) ? null : compactDynamicCheckedFacts(payload?.dynamic_checked_facts)
    });
  }

  return compactObject({
    request_meta: compactObject({
      requestId: payload?.request_meta?.requestId || null,
      sessionId: payload?.request_meta?.sessionId || null,
      traceId: payload?.request_meta?.traceId || null,
      handoffId: payload?.request_meta?.handoffId || null,
      draftProducer: payload?.request_meta?.draftProducer || null
    }),
    output_contract: compactObject({
      jsonOnly: true,
      nonEmptyJsonRequired: true,
      noBodySectionFullDuplication: true,
      sectionDuplicationPolicy: "body_full_or_sections_full_not_both",
      targetWordLimit,
      lengthPolicy: expressionPreferences.lengthPolicy || packExpressionContract?.lengthPolicy || null,
      paragraphRequirement: expressionPreferences.paragraphRequirement || null,
      retryCompactMode: isRetryCompactMode(mode),
      executionTier,
      stageId
    }),
    execution_plan: compactExecutionPlanForPrompt(payload),
    staged_execution: compactObject({
      executionTier,
      strategy: getNodeExecutionPlan(payload, nodeId)?.strategy || null,
      stageId
    }),
    pack_authoring_prompt: compactPackAuthoringPromptForExecution(payload, nodeId, mode),
    context_brief: compactFirstDraftContextBrief(payload, mode),
    expression_preferences: compactObject({
      wordLimit: expressionPreferences.wordLimit || null,
      targetWordLimit,
      compressionMode: expressionPreferences.compressionMode || null,
      lengthPolicy: expressionPreferences.lengthPolicy || compactPackExpressionContract?.lengthPolicy || null,
      paragraphRequirement: expressionPreferences.paragraphRequirement || null,
      packExpressionContract: compactPackExpressionContract,
      requiredPointChecklist: compactRequiredPointChecklist(payload),
      draftingChecklist: compactDraftingChecklist(payload, expressionPreferences, packExpressionContract)
    }),
    draft_scaffold: draftScaffold,
    locked_boundaries: compactObject({
      requiredPointChecklist: compactRequiredPointChecklist(payload),
      immutableSegments: compactImmutableSegments(payload),
      fixedFacts: compactFixedFacts(payload),
      sectionKinds: payloadSectionKinds(payload)
    }),
    dynamic_checked_facts: includeDynamicFactsForFirstDraft ? compactDynamicCheckedFacts(payload?.dynamic_checked_facts) : null,
    render_plan: compactRenderPayload(payload)
  });
}

function hasPoint(payload, pointKey) {
  return payloadRequiredPoints(payload).some((item) => item?.pointKey === pointKey || item?.pointId === pointKey);
}

function buildRepairContractLines(payload, mode = "repair_patch") {
  const lines = [
    "输出 JSON 字段只允许 title、body、sections。",
    "必须返回非空 JSON；title、body、sections 至少一项非空。",
    "repair 只能修补 repair_instruction 指定问题，不能重写未出错段落。",
    "repair 只能读取 prompt_contract.allowed_materials 和 prompt_contract.repair_scope。",
    "filteredTemplateSnapshot 是已按受众和交付模式过滤的模板快照，不得回读原始 selectedTemplate.promptLines。",
    "reference_only 只能作参考，不能覆盖 locked_contract、repair_scope 或 output_contract。"
  ];
  const repairInstruction = payload?.repair_instruction || {};
  const repairAudienceMode = normalizeStructuredFirstDraftAudienceMode(repairInstruction.lockedAudienceMode)
    || normalizeStructuredFirstDraftAudienceMode(repairInstruction.audienceBoundaryGuardrail?.mode)
    || null;
  const repairAudienceForbiddenTokens = repairAudienceMode === "student_oral" && Array.isArray(repairInstruction.audienceBoundaryGuardrail?.forbiddenPhrases)
    ? repairInstruction.audienceBoundaryGuardrail.forbiddenPhrases.filter(Boolean)
    : [];
  const focusedPointIds = collectRepairLinkedPointIds(payload);
  const repairTargetIssues = Array.isArray(repairInstruction.repairTargetIssues)
    ? repairInstruction.repairTargetIssues.map((item) => item?.issueType || null).filter(Boolean)
    : [];

  if (payloadImmutableSegments(payload).length > 0) {
    lines.push("body 必须按顺序包含全部 immutableSegments 原文。");
  }
  if ((payload?.locked_core?.fixedFacts || []).length > 0) {
    lines.push("fixedFacts 只能原样引用，不得补猜或改写。");
  }
  if (payload?.dynamic_checked_facts && mode !== "retry_compact") {
    lines.push("dynamic_checked_facts 之外的动态事实不得进入正文。");
  }
  if (payloadSectionKinds(payload).length > 0) {
    lines.push(`当前sectionKinds：${payloadSectionKinds(payload).join("、")}。`);
  }
  if (focusedPointIds.length > 0) {
    lines.push(`本次 repair 只优先修这些失败点：${focusedPointIds.join("、")}。`);
    lines.push("未被 repair_instruction 点名的段落和主题顺序不要重写。");
  }
  if (repairInstruction.lockedPackKind) {
    lines.push(`当前锁定位形：${repairInstruction.lockedPackKind}。`);
  }
  if (repairInstruction.lockedDeliveryMode) {
    lines.push(`当前锁定 deliveryMode：${repairInstruction.lockedDeliveryMode}。`);
  }
  if (repairInstruction.lockedAudienceMode) {
    lines.push(`当前锁定 audienceMode：${repairInstruction.lockedAudienceMode}。`);
  }
  if (repairInstruction.lockedTheme) {
    lines.push(`当前锁定主主题：${repairInstruction.lockedTheme}；不得切换到其他主题。`);
  }
  if (Array.isArray(repairInstruction.themeBoundaryGuardrails) && repairInstruction.themeBoundaryGuardrails.length > 0) {
    lines.push(`主题边界：${repairInstruction.themeBoundaryGuardrails.join("；")}。`);
  }
  if (repairInstruction.forbiddenThemeSwitch && repairInstruction.lockedTheme) {
    lines.push("当前主题外内容禁止补入；若原稿已有主题外动作，只删除或压缩，不得扩写成新的安全主题。");
  }
  if (repairInstruction.forbiddenAudienceSwitch) {
    lines.push("不得把当前稿件改成别的受众模式或别的交付口吻。");
  }
  if (repairInstruction.audienceBoundaryGuardrail?.requiredTone) {
    lines.push(`受众语气边界：${repairInstruction.audienceBoundaryGuardrail.requiredTone}。`);
  }
  if (repairInstruction.audienceBoundaryGuardrail?.repairHint) {
    lines.push(`受众修补提示：${redactTextTokens(repairInstruction.audienceBoundaryGuardrail.repairHint, repairAudienceForbiddenTokens)}。`);
  }
  if (Array.isArray(repairInstruction.audienceBoundaryGuardrail?.forbiddenPhrases)
    && repairInstruction.audienceBoundaryGuardrail.forbiddenPhrases.length > 0) {
    lines.push(`受众禁语：当前 Pack 已提供 ${repairInstruction.audienceBoundaryGuardrail.forbiddenPhrases.length} 条禁语，模型不得切换 locked_contract.audienceMode。`);
  }
  if (repairTargetIssues.length > 0) {
    lines.push(`repairTargetIssues：${repairTargetIssues.join("、")}。`);
  }
  if (Array.isArray(repairInstruction.requiredPointsToRestore) && repairInstruction.requiredPointsToRestore.length > 0) {
    lines.push(`requiredPointsToRestore：${repairInstruction.requiredPointsToRestore
      .map((item) => {
        const pointId = item?.pointId || item?.pointKey || null;
        const summary = item?.summary || item?.compressedText || item?.canonicalText || null;
        return pointId && summary ? `${pointId}=${summary}` : (pointId || summary || null);
      })
      .filter(Boolean)
      .join("；")}。`);
  }
  if (repairInstruction.requiredPointRepairPolicy?.onlyRestoreListedPoints) {
    lines.push("必修点修补策略：只补 requiredPointsToRestore 点名的缺口，不重写未点名段落。");
  }
  if (repairInstruction.requiredPointRepairPolicy?.mustUsePointSummaries) {
    lines.push("必修点修补策略：补点时必须贴近 requiredPointsToRestore 的 summary，不只补抽象关键词。");
  }
  if (repairInstruction.repairPatchPolicy?.patchScope) {
    lines.push(`repairPatchPolicy.patchScope：${repairInstruction.repairPatchPolicy.patchScope}。`);
  }
  if (repairInstruction.repairPatchPolicy?.preserveUnflaggedParagraphs) {
    lines.push("repairPatchPolicy：未被点名的自然段默认冻结，优先保留原段落内容和顺序。");
  }
  if (repairInstruction.repairPatchPolicy?.lockedParagraphBoundaries) {
    lines.push("repairPatchPolicy：保留原段落边界和换行，不把多段稿揉成单一大段。");
  }
  if (repairInstruction.repairPatchPolicy?.allowFullRewrite === false) {
    lines.push("repairPatchPolicy：不得整篇重写，只能按问题点做局部 patch。");
  }
  if (Array.isArray(repairInstruction.repairPatchPolicy?.allowedRewriteTargets)
    && repairInstruction.repairPatchPolicy.allowedRewriteTargets.length > 0) {
    lines.push(`repairPatchPolicy.allowedRewriteTargets：${repairInstruction.repairPatchPolicy.allowedRewriteTargets.join("、")}。`);
  }
  if (repairInstruction.repairExpressionPolicy?.preserveNaturalExpression) {
    lines.push("repairExpressionPolicy：保留原稿已有自然表达，只补点名问题，不把正文改回机械清单。");
  }
  if (repairInstruction.repairExpressionPolicy?.avoidRuleCompressionSentence) {
    lines.push("repairExpressionPolicy：补点时避免规则压缩句，优先补成顺畅自然的一句话。");
  }
  if (repairInstruction.submittedParagraphSnapshot?.paragraphCount) {
    lines.push(`当前稿件已有 ${repairInstruction.submittedParagraphSnapshot.paragraphCount} 个自然段；未点名段落默认保留。`);
  }
  if (Array.isArray(repairInstruction.requiredWeatherActions) && repairInstruction.requiredWeatherActions.length > 0) {
    lines.push(`requiredWeatherActions：${repairInstruction.requiredWeatherActions.join("；")}。`);
  }
  if (repairInstruction.requiredSceneBoundary?.primaryScene) {
    lines.push(`requiredSceneBoundary.primaryScene：${repairInstruction.requiredSceneBoundary.primaryScene}。`);
  }
  if (Array.isArray(repairInstruction.requiredSceneBoundary?.boundaryHints)
    && repairInstruction.requiredSceneBoundary.boundaryHints.length > 0) {
    lines.push(`requiredSceneBoundary.boundaryHints：${repairInstruction.requiredSceneBoundary.boundaryHints.join("；")}。`);
  }
  lines.push(...buildCompiledBusinessBoundaryHints(payload));
  const plannedThemeCount = getPlannedThemeCount(payload);
  const plannedThemeScenarios = getPlannedThemeScenarios(payload);
  if (plannedThemeCount > 1) {
    const themeListText = plannedThemeScenarios.length > 0
      ? `主题顺序：${plannedThemeScenarios.slice(0, plannedThemeCount).join("、")}。`
      : "";
    lines.push(`repair 后仍需至少可见${plannedThemeCount}个主题，不得把多主题正文修回单一主主题。${themeListText}`);
  }
  if (getPackKind(payload) === "dismissal_1m" && plannedThemeCount > 1) {
    lines.push("1分钟 repair 只能保留一个成稿版本，不能把“版本一/版本二/方案二”串进同一个 body。");
  }
  if (payloadSectionKinds(payload).includes("weekly_recap") && payloadSectionKinds(payload).includes("next_window_preview")) {
    lines.push("不得把完整周稿同时写进 body 和 sections；若 body 已完整承载复盘与前瞻，sections 只保留空数组或极短索引。");
    lines.push("如果正文偏短，优先补一条更具体的周末/下周提醒句和一条符合当前受众模式的承接句，不要只写两句口号就收尾。");
  }
  const targetWordLimit = payload?.expression_preferences?.targetWordLimit || payload?.expression_preferences?.wordLimit || null;
  if (Number.isFinite(targetWordLimit)) {
    lines.push(`长度预算优先，正文尽量压到 ${targetWordLimit} 字附近。`);
  }
  if (payload?.context_brief?.audience?.gradeExpressionStructure) {
    lines.push("保留当前学段表达差异，不要把不同年级修成同一套说法。");
    lines.push("repair 不得抹平学段差异；只能补缺口，不能修回同质表达。");
  }
  if (payload?.context_brief?.region?.localityGuidanceSummary) {
    lines.push("repair 不得把已经形成的属地 guidance 抹成纯抽象句。");
  }

  return [
    ...lines,
    ...buildCompactRepairContextLines(payload)
  ];
}

function buildCompactRepairContextLines(payload) {
  const lines = [];
  const packExpressionContract = payload?.expression_preferences?.packExpressionContract || null;
  const contextBrief = payload?.context_brief || {};
  const packAuthoringPrompt = compactPackAuthoringPromptForExecution(payload, "tr.repair", "repair_patch") || {};
  const repairInstruction = payload?.repair_instruction || {};
  const lockedAudienceMode = normalizeStructuredFirstDraftAudienceMode(repairInstruction.lockedAudienceMode)
    || normalizeStructuredFirstDraftAudienceMode(repairInstruction.audienceBoundaryGuardrail?.mode)
    || resolveFirstDraftAudience(payload).mode;
  const includeParentFacingHints = lockedAudienceMode !== "student_oral";
  const slots = packAuthoringPrompt.resolvedContextSlots || {};
  const rawSlots = payload?.pack_authoring_prompt?.resolvedContextSlots || {};
  const slotAppellation = slots.appellation || slots.salutation || contextBrief.audience?.salutation || "";
  const slotAudienceLabel = slots.audienceLabel || contextBrief.audience?.audienceLabel || "";
  const slotScene = slots.scene || slots.timeWindowLabel || rawSlots.scene || rawSlots.timeWindowLabel || contextBrief.timeWindow?.timeWindowLabel || "";
  const slotDatetime = slots.datetime || slots.currentDate || rawSlots.datetime || rawSlots.currentDate || "";
  const slotRegionLabel = slots.regionLabel || rawSlots.regionLabel || "";
  const selectedPromptLines = Array.isArray(packAuthoringPrompt.selectedTemplate?.promptLines)
    ? packAuthoringPrompt.selectedTemplate.promptLines
    : [];

  if (slotAppellation && slotAudienceLabel) {
    lines.push(`称呼：${slotAppellation}；对象：${slotAudienceLabel}。`);
  } else if (slotAudienceLabel) {
    lines.push(`对象：${slotAudienceLabel}。`);
  }
  if (slots.contentBudgetSummary || packAuthoringPrompt.packKind) {
    lines.push(`长度预算：${slots.contentBudgetSummary || "按 Pack 编译预算执行"}；默认位形：${packAuthoringPrompt.packKind || getPackKind(payload) || "未指定"}。`);
  }
  for (const line of selectedPromptLines) {
    if (/^(输出格式：|结构：|必显信号：|禁区：|最多\d+个sections|当前sectionKinds：|默认位形：)/.test(line)) {
      lines.push(line);
    }
  }
  if (slotScene && (slotDatetime || slotRegionLabel)) {
    lines.push(`时间情境：${slotScene}；日期：${slotDatetime || "未指定"}；地区：${slotRegionLabel || "未指定"}。`);
  }
  if (repairInstruction.lockedTheme) {
    lines.push(`锁定主主题：${repairInstruction.lockedTheme}。`);
  }
  if (repairInstruction.lockedDeliveryMode) {
    lines.push(`锁定交付模式：${repairInstruction.lockedDeliveryMode}。`);
  }
  if (repairInstruction.lockedAudienceMode) {
    lines.push(`锁定受众模式：${repairInstruction.lockedAudienceMode}。`);
  }
  if (Array.isArray(packAuthoringPrompt.repairStrategies?.keepStable) && packAuthoringPrompt.repairStrategies.keepStable.length > 0) {
    lines.push(`keepStable：${packAuthoringPrompt.repairStrategies.keepStable.join("、")}。`);
  }
  if (packAuthoringPrompt.outputFormatRules?.deliveryShape) {
    lines.push(`交付形态：${packAuthoringPrompt.outputFormatRules.deliveryShape}。`);
  }
  if (packAuthoringPrompt.outputFormatRules?.paragraphizationPolicy?.preferNaturalParagraphs) {
    lines.push("正文要保留自然段落，用空行分段，不要写成硬编号提纲。");
  }
  if (packAuthoringPrompt.repairStrategies?.repairPatchPolicy?.preserveUnflaggedParagraphs) {
    lines.push("修补时保留未出错段落，不把整稿重新改写。");
  }
  if (Array.isArray(packAuthoringPrompt.repairStrategies?.fallbackInstructions)
    && packAuthoringPrompt.repairStrategies.fallbackInstructions.length > 0) {
    lines.push(`修补优先提示：${packAuthoringPrompt.repairStrategies.fallbackInstructions.slice(0, 2).join("；")}。`);
  }

  if (packExpressionContract?.packKind === "weekly_5m") {
    lines.push("周度内容不要显式写“本周复盘/下周前瞻/家校协同”等栏目名，请用自然语句承接三段功能。");
  }
  if (packExpressionContract?.packKind === "holiday_30m") {
    lines.push("holiday_30m 要按当前受众模式认真解释一次，不要写成制度通知、上级要求转发或落实方案。");
  }
  if (getPackKind(payload) === "holiday_30m"
    && hasPoint(payload, "extreme_weather_general_safety.check_weather_warning")
    && hasPoint(payload, "extreme_weather_general_safety.home_weather_safety")) {
    lines.push("天气安全 holiday_30m 必须围绕天气主线展开：先讲天气和预警，再讲减少危险户外活动、接送和路上调整、到家后的用电防雷或补水休息，不要写成防溺水/景区/走散拼盘。");
  }
  if (packExpressionContract?.voice?.styleGoal) {
    lines.push(`整体语气必须保持：${packExpressionContract.voice.styleGoal}。`);
  }
  if (Array.isArray(packExpressionContract?.structure) && packExpressionContract.structure.length > 0) {
    lines.push(`正文结构优先贴合：${packExpressionContract.structure.join(" -> ")}。`);
  }
  if (Array.isArray(packExpressionContract?.bannedPatterns) && packExpressionContract.bannedPatterns.length > 0) {
    lines.push(`不得出现“${packExpressionContract.bannedPatterns.slice(0, 2).join("”“")}”这类表达。`);
  }
  if (contextBrief.timeWindow?.timeWindowLabel) {
    lines.push(`当前时段/情境：${contextBrief.timeWindow.timeWindowLabel}。`);
  }
  if (contextBrief.voice?.targetWordLimit) {
    lines.push(`长度预算优先服从 context_brief 的目标字数：${contextBrief.voice.targetWordLimit}。`);
  }
  if (contextBrief.audience?.gradeWritingCue) {
    lines.push(`学段正文显化：${contextBrief.audience.gradeWritingCue}；动作粒度：${contextBrief.audience.gradeActionGranularity || "未指定"}；语气强度：${contextBrief.audience.gradeToneIntensity || "未指定"}。`);
  }
  if (contextBrief.audience?.gradeExpressionStructure) {
    const gradeStructureLine = lockedAudienceMode === "student_oral"
      ? `学段正文骨架：${contextBrief.audience.gradeExpressionStructure}；动作句数量：${contextBrief.audience.gradeActionSentenceCount || "未指定"}；原因深度：${contextBrief.audience.gradeReasonDepth || "未指定"}；自我约束：${contextBrief.audience.gradeSelfConstraintMode || "未指定"}。`
      : `学段正文骨架：${contextBrief.audience.gradeExpressionStructure}；动作句数量：${contextBrief.audience.gradeActionSentenceCount || "未指定"}；原因深度：${contextBrief.audience.gradeReasonDepth || "未指定"}；协同承接：${contextBrief.audience.gradeParentCarryMode || "未指定"}；自我约束：${contextBrief.audience.gradeSelfConstraintMode || "未指定"}。`;
    lines.push(gradeStructureLine);
    lines.push("repair 不得抹平 grade_2 / grade_7 的正文差异；只能补缺口，不能修回同质表达。");
  }
  if (includeParentFacingHints && contextBrief.voice?.parentGroupToneGoal) {
    lines.push(`家长群口吻目标：${contextBrief.voice.parentGroupToneGoal}。`);
  }
  if (includeParentFacingHints && contextBrief.audience?.gradeParentCarryMode) {
    lines.push(`协同承接：${contextBrief.audience.gradeParentCarryMode}。`);
  }
  if (contextBrief.audience?.gradeSelfConstraintMode) {
    lines.push(`自我约束：${contextBrief.audience.gradeSelfConstraintMode}。`);
  }
  if (contextBrief.audience?.gradeDetail === "grade_2") {
    lines.push("低年级正文优先短句和直接动作，不要堆抽象原因或制度口吻。");
  }
  if (contextBrief.audience?.gradeDetail === "grade_7") {
    lines.push("七年级正文可以多一层原因和自我约束，但仍要保持当前受众模式，不要修回低年级陪同式口吻。");
  }
  if (contextBrief.region?.localityGuidanceSummary) {
    lines.push(`属地正文 guidance：${contextBrief.region.localityGuidanceSummary}。`);
    lines.push("repair 不得把已经形成的属地 guidance 抹成纯抽象句；只允许继续保留场景感，不允许编造具体地名。");
  }
  if (contextBrief.region?.localityGuidanceGuardrail) {
    lines.push(`属地 guidance 边界：${contextBrief.region.localityGuidanceGuardrail}。`);
  }
  if (contextBrief.voice?.holidayLongFormGuardrail) {
    lines.push(`长提醒边界：${contextBrief.voice.holidayLongFormGuardrail}。`);
  }
  if (contextBrief.dynamicFacts?.weatherRoleSummary) {
    lines.push(`天气正文角色：${contextBrief.dynamicFacts.weatherRoleSummary}。`);
  }
  if (contextBrief.dynamicFacts?.weatherRoleGuardrail) {
    lines.push(`天气正文边界：${contextBrief.dynamicFacts.weatherRoleGuardrail}。`);
  }
  if (payload?.context_brief?.topic?.primaryTheme) {
    lines.push(`主主题已由 context_brief 锁定为：${payload.context_brief.topic.primaryTheme}。`);
  }

  if (lockedAudienceMode === "student_oral") {
    return lines.filter((line) => !textLooksParentFacing(line));
  }

  return lines;
}

function buildTrNodeContractLines(nodeId, payload, options = {}) {
  const mode = options.mode || (nodeId === "tr.repair" ? "repair_patch" : "short_direct");
  const stageId = options.stageId || null;
  if (nodeId === "tr.semantic_assist") {
    return [
      "只能评估 point_requests 中列出的 requiredPointId，不得新增其他点。",
      "只能返回结构化语义候选，不能输出最终 pass/fail，也不能改写草稿。",
      "semanticDecision 只允许 match、uncertain、no_match。",
      "confidence 必须是 0 到 1 的数值。",
      "matchedAtoms 只能从对应 point 的 semanticAtoms 中选择。",
      "若存在主题冲突、禁区风险、事实冲突或安全动作冲突，riskFlags 必须显式写出 *_conflict 或 unsafe_action。"
    ];
  }

  if (nodeId !== "tr.first_draft" && nodeId !== "tr.repair") {
    return [];
  }

  if (nodeId === "tr.repair") {
    return buildRepairContractLines(payload, mode);
  }

  const lines = [
    "首稿只能读取生成任务书，不直接读取完整运行态 payload。",
    "输出 JSON 字段只允许 title、body、sections、metadata。",
    "必须返回非空 JSON；title、body、sections 至少一项非空。",
    "title 承载 {主题} 标题，body 不重复标题。",
    "不得输出两版备选稿，不得解释生成过程。",
    "必须按 Prompt Contract 六层优先级执行，locked_contract 永远高于模板、样例和风格参考。",
    "allowed_materials.filteredTemplateSnapshot 是唯一可用模板快照，不得回读原始 Pack 模板。"
  ];

  if (isOutlineMode(mode)) {
    lines.push("当前是首稿第一阶段，只先搭结构和段落骨架，不要求一次写满全部细节。");
    lines.push("当前阶段仍只读取生成任务书，不灌入审计或修补上下文。");
  }

  if (isExpandMode(mode)) {
    lines.push("当前是首稿第二阶段，必须沿用 draft_scaffold 的结构、主题顺序和段落职责补正文。");
    lines.push("当前阶段只沿用任务书中的 draft_scaffold，不推翻首阶段结构。");
    lines.push("首稿先求非空、结构成立、主点齐，不要求一次写满全部讲解细节。");
  }

  if (stageId) {
    lines.push(`当前执行阶段：${stageId}。`);
  }

  if (payloadSectionKinds(payload).includes("weekly_recap") && payloadSectionKinds(payload).includes("next_window_preview")) {
    lines.push("不得把完整周稿同时写进 body 和 sections；若 body 已完整承载复盘与前瞻，sections 只保留空数组或极短索引。");
    lines.push("如果正文偏短，优先补一条更具体的周末/下周提醒句和一条符合当前受众模式的承接句。");
  }
  if (payloadSectionKinds(payload).includes("interaction_block")) {
    lines.push("interaction_block 至少要落一条情景提问。");
  }

  return lines;
}

function serializePromptPayload(promptPayload) {
  return JSON.stringify(promptPayload);
}

function buildNodeMessages({ nodeId, payload, promptFragment, mode, stageId = null, executionTier = null, draftScaffold = null }) {
  const fragment = promptFragment || {};
  const rules = Array.isArray(fragment.rules)
    ? fragment.rules.map((item) => sanitizePromptContractText(item, nodeId)).filter(Boolean)
    : [];
  const sanitizedFragment = {
    ...fragment,
    packSubject: sanitizePromptContractText(fragment.packSubject || "", nodeId),
    goal: sanitizePromptContractText(fragment.goal || "", nodeId),
    rules
  };
  const contractLines = buildTrNodeContractLines(nodeId, payload, { mode, stageId });
  const promptPayload = buildPromptPayload(nodeId, payload, {
    mode,
    stageId,
    executionTier,
    draftScaffold
  });
  const modelPromptPayload = buildModelPromptPayload(promptPayload);
  const lightweightBusinessPromptCandidate = nodeId === "tr.first_draft"
    ? modelPromptPayload?.lightweightBusinessPromptCandidate
    : null;
  const lightweightBusinessPromptCandidateUsed = Boolean(lightweightBusinessPromptCandidate?.prompt);
  const serializedPromptPayload = serializePromptPayload(modelPromptPayload);
  const plainTextFastPath = nodeId === "tr.first_draft" && isMinimalDraftMode(mode);
  const lightweightFirstDraftTaskBrief = nodeId === "tr.first_draft";
  const taskBriefLength = lightweightFirstDraftTaskBrief ? safeJsonLength(promptPayload) : 0;
  const promptAudience = lightweightFirstDraftTaskBrief
    ? compactObject({
        audienceMode: promptPayload?.audience?.mode || null,
        audienceSource: promptPayload?.audience?.modeSource || null
      })
    : resolvePromptAudienceDiagnostics(payload);
  const taskBriefAudienceMode = promptAudience.audienceMode || null;
  const taskBriefAudienceSource = promptAudience.audienceSource || null;
  const taskBriefWordTarget = lightweightFirstDraftTaskBrief
    ? (promptPayload?.wordBudget?.target || null)
    : resolveFirstDraftWordTarget(payload);
  const compiledTaskSelectedActionPoints = Array.isArray(promptPayload?.compiled_generation_task?.selectedActionPoints)
    ? promptPayload.compiled_generation_task.selectedActionPoints
    : [];
  const compiledTaskWeatherActionPoints = Array.isArray(promptPayload?.compiled_generation_task?.weatherActionPoints)
    ? promptPayload.compiled_generation_task.weatherActionPoints
    : [];
  const compiledTaskLocalityActionPoints = Array.isArray(promptPayload?.compiled_generation_task?.localityActionPoints)
    ? promptPayload.compiled_generation_task.localityActionPoints
    : [];
  const actionPointExpressionMissingCount = [
    ...compiledTaskSelectedActionPoints,
    ...compiledTaskWeatherActionPoints,
    ...compiledTaskLocalityActionPoints
  ].filter((item) => !trimText(item?.expression || "", 200)).length;
  const firstDraftTaskBriefActionPointCount = compiledTaskSelectedActionPoints.length
    + compiledTaskWeatherActionPoints.length
    + compiledTaskLocalityActionPoints.length;
  const firstDraftTaskBriefParagraphPlanPresent = Boolean(promptPayload?.compiled_generation_task?.naturalParagraphPlan);
  const compiledGenerationTaskStats = compactObject({
    compiledGenerationTaskPlanUsed: Boolean(promptPayload?.compiled_generation_task),
    firstDraftPromptMode: promptPayload?.firstDraftPromptMode || null,
    lightweightBusinessPromptCandidateAvailable: Boolean(promptPayload?.lightweightBusinessPromptCandidateAvailable),
    lightweightBusinessPromptCandidateUsed,
    packGeneratedPromptLength: lightweightBusinessPromptCandidate?.promptLength || null,
    lightweightBusinessPromptSource: lightweightBusinessPromptCandidate?.source || null,
    lightweightCandidateEnabledBy: lightweightBusinessPromptCandidateUsed
      ? (lightweightBusinessPromptCandidate?.runtimeEnableEnv || "enabledByDefault")
      : null,
    compiledGenerationTaskPlanBridgeSource: promptPayload?.compiled_generation_task?.bridgeSource
      || promptPayload?.compiled_generation_task?.taskPlanSource
      || null,
    guardrailedCreativeExpressionUsed: promptPayload?.compiled_generation_task?.expressionMode === "guardrailed_creative_oral",
    expressionMode: promptPayload?.compiled_generation_task?.expressionMode || null,
    actionPointFusionPlanUsed: Boolean(promptPayload?.compiled_generation_task?.actionPointFusionPlan),
    sceneActionFlowUsed: Boolean(promptPayload?.compiled_generation_task?.sceneActionFlow),
    teacherSpeechModeUsed: Boolean(promptPayload?.compiled_generation_task?.teacherSpeechMode),
    speechSkeletonUsed: Boolean(promptPayload?.compiled_generation_task?.speechSkeleton),
    firstDraftTaskBriefActionPointCount,
    firstDraftTaskBriefParagraphPlanPresent,
    selectedActionPointCount: compiledTaskSelectedActionPoints.length,
    weatherActionPointCount: compiledTaskWeatherActionPoints.length,
    localityActionPointCount: compiledTaskLocalityActionPoints.length,
    selectedActionPointsEnteredTaskBrief: compiledTaskSelectedActionPoints.length > 0,
    weatherActionPointsEnteredTaskBrief: compiledTaskWeatherActionPoints.length > 0,
    localityActionPointsEnteredTaskBrief: compiledTaskLocalityActionPoints.length > 0,
    actionPointExpressionMissingCount,
    naturalParagraphPlanUsed: firstDraftTaskBriefParagraphPlanPresent,
    actionPointSource: Array.isArray(promptPayload?.compiled_generation_task?.actionPointSource)
      ? promptPayload.compiled_generation_task.actionPointSource
      : []
  });
  const promptContractStats = compactObject({
    promptContractVersion: promptPayload?.promptContractVersion || null,
    lockedContract: promptPayload?.locked_contract || null,
    allowedMaterialSources: Array.isArray(promptPayload?.allowed_materials?.sources)
      ? promptPayload.allowed_materials.sources
      : [],
    filteredTemplateSnapshotUsed: Boolean(promptPayload?.allowed_materials?.filteredTemplateSnapshot),
    referenceOnlyPresent: Boolean(promptPayload?.reference_only),
    audienceSwitchGuard: compactObject({
      enabled: collectPromptContractForbiddenPhrases(promptPayload).length > 0,
      triggered: false,
      reasonCode: null
    })
  });

  if (plainTextFastPath) {
    const userPrompt = buildFirstDraftTaskBriefUserPrompt(modelPromptPayload, sanitizedFragment, {
      plainTextAllowed: true
    });
    const messages = [
      {
        role: "system",
        content: "你是一个受控成稿节点，优先快速返回非空可审正文。"
      },
      {
        role: "user",
        content: userPrompt
      }
    ];
    const promptAudit = buildAudiencePromptAudit(nodeId, promptPayload, userPrompt);

    return {
      promptPayload,
      messages,
      promptStats: {
        mode,
        stageId,
        executionTier,
        promptPayloadLength: safeJsonLength(promptPayload),
        promptPayloadSizeLevel: sizeLevel(safeJsonLength(promptPayload)),
        userPromptLength: userPrompt.length,
        userPromptSizeLevel: sizeLevel(userPrompt.length),
        messageContentLength: messages.reduce((sum, item) => sum + String(item?.content || "").length, 0),
        contractLineCount: 0,
        requiredPointCount: payloadRequiredPoints(payload).length,
        immutableSegmentCount: payloadImmutableSegments(payload).length,
        lightweightFirstDraftTaskBrief,
        taskBriefLength,
        taskBriefSchemaVersion: promptPayload?.schemaVersion || null,
        audienceMode: taskBriefAudienceMode,
        audienceSource: taskBriefAudienceSource,
        wordTarget: taskBriefWordTarget,
        fullRuntimePayloadInjected: false,
        ...compiledGenerationTaskStats,
        ...promptContractStats,
        ...promptAudit
      }
    };
  }

  if (lightweightBusinessPromptCandidateUsed) {
    const userPrompt = buildLightweightBusinessPromptCandidateUserPrompt(
      lightweightBusinessPromptCandidate,
      sanitizedFragment
    );
    const messages = [
      {
        role: "system",
        content: "你是受控首稿节点。只按 Pack 生成的轻量业务提示词执行，可以返回两行自然文本或 JSON。"
      },
      {
        role: "user",
        content: userPrompt
      }
    ];
    const promptAudit = buildAudiencePromptAudit(nodeId, promptPayload, userPrompt);

    return {
      promptPayload,
      messages,
      promptStats: {
        mode,
        stageId,
        executionTier,
        promptPayloadLength: safeJsonLength(promptPayload),
        promptPayloadSizeLevel: sizeLevel(safeJsonLength(promptPayload)),
        userPromptLength: userPrompt.length,
        userPromptSizeLevel: sizeLevel(userPrompt.length),
        messageContentLength: messages.reduce((sum, item) => sum + String(item?.content || "").length, 0),
        contractLineCount: 0,
        requiredPointCount: payloadRequiredPoints(payload).length,
        immutableSegmentCount: payloadImmutableSegments(payload).length,
        lightweightFirstDraftTaskBrief,
        taskBriefLength,
        taskBriefSchemaVersion: promptPayload?.schemaVersion || null,
        audienceMode: taskBriefAudienceMode,
        audienceSource: taskBriefAudienceSource,
        wordTarget: taskBriefWordTarget,
        fullRuntimePayloadInjected: false,
        ...compiledGenerationTaskStats,
        ...promptContractStats,
        ...promptAudit
      }
    };
  }

  const userPrompt = lightweightFirstDraftTaskBrief
    ? [
        ...contractLines,
        ...rules,
        buildFirstDraftTaskBriefUserPrompt(modelPromptPayload, sanitizedFragment, {
          plainTextAllowed: false
        })
      ].filter(Boolean).join("\n")
    : [
        "你是受统一路由治理的 LLM 节点。",
        "只能返回一个 JSON 对象，不要输出解释。",
        sanitizedFragment.packSubject ? `当前注入 Pack：${sanitizedFragment.packSubject}` : null,
        sanitizedFragment.goal ? `当前节点目标：${sanitizedFragment.goal}` : null,
        ...rules,
        ...contractLines,
        "",
        `node=${nodeId}`,
        serializedPromptPayload
      ].filter(Boolean).join("\n");

  const messages = [
    {
      role: "system",
      content: lightweightFirstDraftTaskBrief
        ? "你是一个只输出 JSON 的受控首稿节点，只按生成任务书执行。"
        : "你是一个只输出 JSON 的受控节点。"
    },
    {
      role: "user",
      content: userPrompt
    }
  ];
  const repairPromptDiagnostics = nodeId === "tr.repair"
    ? collectRepairPromptDiagnostics(payload, promptPayload, userPrompt)
    : {};
  const promptAudit = buildAudiencePromptAudit(nodeId, promptPayload, userPrompt);

  return {
    promptPayload,
    messages,
    promptStats: {
      mode,
      stageId,
      executionTier,
      promptPayloadLength: safeJsonLength(promptPayload),
      promptPayloadSizeLevel: sizeLevel(safeJsonLength(promptPayload)),
      userPromptLength: userPrompt.length,
      userPromptSizeLevel: sizeLevel(userPrompt.length),
      messageContentLength: messages.reduce((sum, item) => sum + String(item?.content || "").length, 0),
      contractLineCount: contractLines.length,
      requiredPointCount: payloadRequiredPoints(payload).length,
      immutableSegmentCount: payloadImmutableSegments(payload).length,
      lightweightFirstDraftTaskBrief,
      taskBriefLength,
      taskBriefSchemaVersion: promptPayload?.schemaVersion || null,
      audienceMode: taskBriefAudienceMode,
      audienceSource: taskBriefAudienceSource,
      wordTarget: taskBriefWordTarget,
      fullRuntimePayloadInjected: false,
      ...compiledGenerationTaskStats,
      ...promptContractStats,
      ...repairPromptDiagnostics,
      ...promptAudit
    }
  };
}

class LlmNodeRouter {
  constructor({ packBundle, transportClient, globalDefault = {}, experimentOverrides = {} }) {
    this.packBundle = packBundle;
    this.transportClient = transportClient || new AssistantLlmClient();
    this.globalDefault = globalDefault;
    this.experimentOverrides = experimentOverrides;
  }

  getRoutingProfile() {
    return this.packBundle?.llmRoutingProfile || {};
  }

  resolveSkillBindings(nodeId) {
    return this.packBundle?.skillRuntime?.getHookBindings(nodeId) || [];
  }

  resolveNodeConfig(nodeId, options = {}) {
    const routingProfile = this.getRoutingProfile();
    const nodeProfile = routingProfile.nodes?.[nodeId] || {};
    const experimentOverride = options.experimentOverride
      || options.experimentOverrides?.[nodeId]
      || this.experimentOverrides?.[nodeId]
      || {};

    const resolved = deepMerge(
      deepMerge(
        deepMerge(
          deepMerge(routingProfile.globalDefault || {}, this.globalDefault),
          nodeProfile.default || {}
        ),
        nodeProfile.packOverride || {}
      ),
      experimentOverride
    );

    return this.applyNodeRuntimeModelOverride(nodeId, resolved);
  }

  applyNodeRuntimeModelOverride(nodeId, nodeConfig = {}) {
    const resolved = { ...nodeConfig };
    const envPrefix = nodeId === "tr.first_draft"
      ? "TR_FIRST_DRAFT"
      : (nodeId === "tr.repair" ? "TR_REPAIR" : null);

    if (!envPrefix) {
      return resolved;
    }

    const provider = process.env[`${envPrefix}_MODEL_PROVIDER`];
    const apiUrl = process.env[`${envPrefix}_MODEL_API_URL`];
    const model = process.env[`${envPrefix}_MODEL_NAME`];
    const apiKey = process.env[`${envPrefix}_MODEL_API_KEY`];
    const authMode = process.env[`${envPrefix}_MODEL_AUTH_MODE`];
    const hasExplicitOverride = Boolean(provider || apiUrl || model || apiKey || authMode);
    const shouldPreferNodeModelConfig = nodeId === "tr.first_draft" || hasExplicitOverride;
    const defaultModelRoutingRole = nodeId === "tr.first_draft"
      ? "tr_realtime_model"
      : "tr_repair_model";

    return compactObject({
      ...resolved,
      ...(provider ? { provider } : {}),
      ...(apiUrl ? { apiUrl } : {}),
      ...(model ? { model } : {}),
      ...(apiKey ? { apiKey } : {}),
      ...(authMode ? { authMode } : {}),
      ...(shouldPreferNodeModelConfig ? { preferNodeModelConfig: true } : {}),
      modelRoutingRole: resolved.modelRoutingRole || defaultModelRoutingRole
    });
  }

  resolvePromptFragment(nodeId, nodeConfig) {
    const ref = nodeConfig?.promptFragmentRef || null;
    if (!ref) {
      return null;
    }
    return this.getRoutingProfile().promptFragments?.[ref] || null;
  }

  shouldRetryWithCompactPrompt(nodeId, routeMeta) {
    if (nodeId !== "tr.first_draft" && nodeId !== "tr.repair") {
      return false;
    }
    if (routeMeta?.failureClass !== "timeout") {
      return false;
    }
    if (nodeId === "tr.repair" && routeMeta?.payloadHasUsableFallbackDraft) {
      return false;
    }
    return true;
  }

  buildRetryNodeConfig(nodeId, nodeConfig = {}) {
    const timeoutMs = Number(nodeConfig.timeoutMs || 0);
    const maxTokens = Number(nodeConfig.maxTokens || 0);
    const executionTier = String(nodeConfig.executionTier || "").trim().toLowerCase();
    const packKind = String(nodeConfig.packKind || "").trim().toLowerCase();
    let retryTimeoutMs = timeoutMs > 0 ? Math.min(Math.max(Math.floor(timeoutMs * 0.75), 3500), 9000) : 4500;

    if (nodeId === "tr.first_draft") {
      if (executionTier === "short" || packKind === "dismissal_1m") {
        retryTimeoutMs = timeoutMs > 0 ? Math.min(Math.max(Math.floor(timeoutMs * 0.76), 7000), 8200) : 7600;
      } else if (executionTier === "medium" || packKind === "weekly_5m") {
        retryTimeoutMs = timeoutMs > 0 ? Math.min(Math.max(Math.floor(timeoutMs * 0.84), 7200), 8600) : 7800;
      } else if (executionTier === "long" || packKind === "holiday_30m") {
        retryTimeoutMs = timeoutMs > 0 ? Math.min(Math.max(Math.floor(timeoutMs * 0.82), 7800), 9000) : 8400;
      }
    } else if (nodeId === "tr.repair" && (executionTier === "long" || packKind === "holiday_30m")) {
      retryTimeoutMs = timeoutMs > 0 ? Math.min(Math.max(Math.floor(timeoutMs * 0.9), 7800), 10000) : 8400;
    }

    return {
      ...nodeConfig,
      timeoutMs: retryTimeoutMs,
      maxTokens: nodeId === "tr.repair"
        ? ((executionTier === "long" || packKind === "holiday_30m")
          ? Math.max(620, Math.min(Math.floor((maxTokens || 900) * 0.92), 760))
          : Math.max(360, Math.min(Math.floor((maxTokens || 800) * 0.8), 520)))
        : Math.max(420, Math.min(Math.floor((maxTokens || 1000) * 0.82), 680))
    };
  }

  resolveFirstDraftFastPathMode(nodeId, nodeConfig = {}) {
    if (nodeId !== "tr.first_draft") {
      return "disabled";
    }

    const rawValue = String(
      nodeConfig?.firstDraftFastPath
      || nodeConfig?.trFirstDraftFastPath
      || process.env.TR_FIRST_DRAFT_FAST_PATH
      || ""
    ).trim().toLowerCase();

    if (!rawValue || ["off", "disabled", "false", "0"].includes(rawValue)) {
      return "disabled";
    }
    if (["plain_text_after_timeout", "after_timeout", "timeout_fallback"].includes(rawValue)) {
      return "after_timeout";
    }
    if (["plain_text", "plain-text", "minimal_draft", "text"].includes(rawValue)) {
      return "primary";
    }
    return "disabled";
  }

  buildFastPathNodeConfig(nodeConfig = {}, payload = {}) {
    const timeoutMs = Number(nodeConfig.timeoutMs || 0);
    const maxTokens = Number(nodeConfig.maxTokens || 0);
    const targetWordLimit = Number(readMinimalDraftTargetWordLimit(payload) || 0);

    return {
      ...nodeConfig,
      timeoutMs: timeoutMs > 0 ? Math.min(Math.max(Math.floor(timeoutMs * 0.72), 3200), 6500) : 4800,
      maxTokens: Math.max(220, Math.min(targetWordLimit || maxTokens || 520, 700)),
      responseFormat: "text"
    };
  }

  decorateRouteMeta(routeMeta, promptStats, nodeConfig, extras = {}) {
    const mergedRequestConfigSummary = deepMerge(
      compactObject({
        provider: nodeConfig?.provider || null,
        apiUrlSummary: summarizeApiUrl(nodeConfig?.apiUrl),
        model: nodeConfig?.model || null,
        modelName: nodeConfig?.model || null,
        timeoutMs: nodeConfig?.timeoutMs || null,
        maxTokens: nodeConfig?.maxTokens || null,
        responseFormat: nodeConfig?.responseFormat || null,
        modelRoutingRole: nodeConfig?.modelRoutingRole || null
      }),
      routeMeta?.requestConfigSummary || {}
    );

    return {
      ...(routeMeta || {}),
      promptStats: compactObject({
        mode: promptStats?.mode || null,
        stageId: promptStats?.stageId || null,
        executionTier: promptStats?.executionTier || null,
        promptPayloadLength: promptStats?.promptPayloadLength || 0,
        promptPayloadSizeLevel: promptStats?.promptPayloadSizeLevel || null,
        userPromptLength: promptStats?.userPromptLength || 0,
        userPromptSizeLevel: promptStats?.userPromptSizeLevel || null,
        messageContentLength: promptStats?.messageContentLength || 0,
        contractLineCount: promptStats?.contractLineCount || 0,
        requiredPointCount: promptStats?.requiredPointCount || 0,
        immutableSegmentCount: promptStats?.immutableSegmentCount || 0,
        lightweightFirstDraftTaskBrief: Boolean(promptStats?.lightweightFirstDraftTaskBrief),
        taskBriefLength: promptStats?.taskBriefLength || 0,
        taskBriefSchemaVersion: promptStats?.taskBriefSchemaVersion || null,
        promptContractVersion: promptStats?.promptContractVersion || null,
        lockedContract: promptStats?.lockedContract || null,
        allowedMaterialSources: Array.isArray(promptStats?.allowedMaterialSources) ? promptStats.allowedMaterialSources : [],
        filteredTemplateSnapshotUsed: Boolean(promptStats?.filteredTemplateSnapshotUsed),
        referenceOnlyPresent: Boolean(promptStats?.referenceOnlyPresent),
        audienceSwitchGuard: promptStats?.audienceSwitchGuard || null,
        audienceMode: promptStats?.audienceMode || null,
        audienceSource: promptStats?.audienceSource || null,
        audienceModeMissing: Boolean(promptStats?.audienceModeMissing),
        audienceFallbackUsed: Boolean(promptStats?.audienceFallbackUsed),
        audienceMaterialDiagnostic: promptStats?.audienceMaterialDiagnostic || null,
        parentFacingTokenHitsInFirstDraftPrompt: Array.isArray(promptStats?.parentFacingTokenHitsInFirstDraftPrompt)
          ? promptStats.parentFacingTokenHitsInFirstDraftPrompt
          : [],
        parentFacingTokenHitsInRepairPrompt: Array.isArray(promptStats?.parentFacingTokenHitsInRepairPrompt)
          ? promptStats.parentFacingTokenHitsInRepairPrompt
          : [],
        parentFacingTokenHitPaths: Array.isArray(promptStats?.parentFacingTokenHitPaths)
          ? promptStats.parentFacingTokenHitPaths
          : [],
        wordTarget: promptStats?.wordTarget || null,
        promptMode: promptStats?.firstDraftPromptMode || promptStats?.mode || null,
        firstDraftPromptMode: promptStats?.firstDraftPromptMode || null,
        lightweightBusinessPromptCandidateAvailable: Boolean(promptStats?.lightweightBusinessPromptCandidateAvailable),
        lightweightBusinessPromptCandidateUsed: Boolean(promptStats?.lightweightBusinessPromptCandidateUsed),
        packGeneratedPromptLength: promptStats?.packGeneratedPromptLength || null,
        lightweightBusinessPromptSource: promptStats?.lightweightBusinessPromptSource || null,
        lightweightCandidateEnabledBy: promptStats?.lightweightCandidateEnabledBy || null,
        fullRuntimePayloadInjected: Boolean(promptStats?.fullRuntimePayloadInjected),
        repairIssueCount: promptStats?.repairIssueCount || 0,
        repairLinkedPointCount: promptStats?.repairLinkedPointCount || 0,
        repairPreferredOperationCount: promptStats?.repairPreferredOperationCount || 0,
        repairSummaryLength: promptStats?.repairSummaryLength || 0,
        repairInstructionHasLinkedPoints: Boolean(promptStats?.repairInstructionHasLinkedPoints),
        repairInstructionLikelyGeneric: Boolean(promptStats?.repairInstructionLikelyGeneric),
        lockedPackKind: promptStats?.lockedPackKind || null,
        lockedDeliveryMode: promptStats?.lockedDeliveryMode || null,
        lockedAudienceMode: promptStats?.lockedAudienceMode || null,
        lockedTheme: promptStats?.lockedTheme || null,
        repairTargetIssues: Array.isArray(promptStats?.repairTargetIssues) ? promptStats.repairTargetIssues : [],
        requiredPointsToRestore: Array.isArray(promptStats?.requiredPointsToRestore) ? promptStats.requiredPointsToRestore : [],
        requiredWeatherActions: Array.isArray(promptStats?.requiredWeatherActions) ? promptStats.requiredWeatherActions : [],
        requiredSceneBoundary: promptStats?.requiredSceneBoundary || null,
        themeBoundaryGuardrails: Array.isArray(promptStats?.themeBoundaryGuardrails) ? promptStats.themeBoundaryGuardrails : [],
        audienceBoundaryMode: promptStats?.audienceBoundaryMode || null,
        audienceForbiddenPhrases: Array.isArray(promptStats?.audienceForbiddenPhrases) ? promptStats.audienceForbiddenPhrases : [],
        requiredPointRepairPolicy: promptStats?.requiredPointRepairPolicy || null,
        repairPatchPolicy: promptStats?.repairPatchPolicy || null,
        finisherPatchPolicy: promptStats?.finisherPatchPolicy || null,
        repairExpressionPolicy: promptStats?.repairExpressionPolicy || null,
        submittedParagraphCount: promptStats?.submittedParagraphCount || 0,
        forbiddenThemeSwitch: Boolean(promptStats?.forbiddenThemeSwitch),
        forbiddenAudienceSwitch: Boolean(promptStats?.forbiddenAudienceSwitch),
        businessPromptBackboneIncluded: Boolean(promptStats?.businessPromptBackboneIncluded),
        parentToneGoalIncluded: Boolean(promptStats?.parentToneGoalIncluded),
        parentToneGuardrailIncluded: Boolean(promptStats?.parentToneGuardrailIncluded),
        compiledGenerationTaskPlanUsed: Boolean(promptStats?.compiledGenerationTaskPlanUsed),
        compiledGenerationTaskPlanBridgeSource: promptStats?.compiledGenerationTaskPlanBridgeSource || null,
        guardrailedCreativeExpressionUsed: Boolean(promptStats?.guardrailedCreativeExpressionUsed),
        expressionMode: promptStats?.expressionMode || null,
        actionPointFusionPlanUsed: Boolean(promptStats?.actionPointFusionPlanUsed),
        sceneActionFlowUsed: Boolean(promptStats?.sceneActionFlowUsed),
        teacherSpeechModeUsed: Boolean(promptStats?.teacherSpeechModeUsed),
        speechSkeletonUsed: Boolean(promptStats?.speechSkeletonUsed),
        firstDraftTaskBriefActionPointCount: promptStats?.firstDraftTaskBriefActionPointCount || 0,
        firstDraftTaskBriefParagraphPlanPresent: Boolean(promptStats?.firstDraftTaskBriefParagraphPlanPresent),
        selectedActionPointCount: promptStats?.selectedActionPointCount || 0,
        weatherActionPointCount: promptStats?.weatherActionPointCount || 0,
        localityActionPointCount: promptStats?.localityActionPointCount || 0,
        selectedActionPointsEnteredTaskBrief: Boolean(promptStats?.selectedActionPointsEnteredTaskBrief),
        weatherActionPointsEnteredTaskBrief: Boolean(promptStats?.weatherActionPointsEnteredTaskBrief),
        localityActionPointsEnteredTaskBrief: Boolean(promptStats?.localityActionPointsEnteredTaskBrief),
        actionPointExpressionMissingCount: promptStats?.actionPointExpressionMissingCount || 0,
        naturalParagraphPlanUsed: Boolean(promptStats?.naturalParagraphPlanUsed),
        actionPointSource: Array.isArray(promptStats?.actionPointSource) ? promptStats.actionPointSource : []
      }),
      requestConfigSummary: mergedRequestConfigSummary,
      ...extras
    };
  }

  buildStageSummaryFromAttempt(nodeId, stagePlan, stageAttempt, stageNodeConfig) {
    return {
      stageId: stagePlan?.stageId || null,
      mode: stagePlan?.mode || null,
      ok: Boolean(stageAttempt?.modelOutput),
      failureClass: stageAttempt?.routeMeta?.failureClass || null,
      mappedFailureClass: stageAttempt?.routeMeta?.mappedFailureClass || stageAttempt?.routeMeta?.failureClass || null,
      rawFailureClass: stageAttempt?.routeMeta?.rawFailureClass || stageAttempt?.routeMeta?.failureClass || null,
      providerInvoked: stageAttempt?.routeMeta?.providerInvoked ?? null,
      transportInvoked: stageAttempt?.routeMeta?.transportInvoked ?? null,
      httpStatus: stageAttempt?.routeMeta?.httpStatus ?? null,
      elapsedMs: stageAttempt?.routeMeta?.elapsedMs ?? null,
      timeoutMs: stageNodeConfig?.timeoutMs || null,
      maxTokens: stageNodeConfig?.maxTokens || null,
      promptPayloadSizeLevel: stageAttempt?.attemptSummary?.promptPayloadSizeLevel || null,
      lightweightFirstDraftTaskBrief: Boolean(stageAttempt?.attemptSummary?.lightweightFirstDraftTaskBrief),
      taskBriefLength: stageAttempt?.attemptSummary?.taskBriefLength || 0,
      promptContractVersion: stageAttempt?.attemptSummary?.promptContractVersion || null,
      lockedContract: stageAttempt?.attemptSummary?.lockedContract || null,
      allowedMaterialSources: Array.isArray(stageAttempt?.attemptSummary?.allowedMaterialSources)
        ? stageAttempt.attemptSummary.allowedMaterialSources
        : [],
      filteredTemplateSnapshotUsed: Boolean(stageAttempt?.attemptSummary?.filteredTemplateSnapshotUsed),
      referenceOnlyPresent: Boolean(stageAttempt?.attemptSummary?.referenceOnlyPresent),
      audienceSwitchGuard: stageAttempt?.attemptSummary?.audienceSwitchGuard || null,
      audienceMode: stageAttempt?.attemptSummary?.audienceMode || null,
      audienceSource: stageAttempt?.attemptSummary?.audienceSource || null,
      audienceModeMissing: Boolean(stageAttempt?.attemptSummary?.audienceModeMissing),
      audienceFallbackUsed: Boolean(stageAttempt?.attemptSummary?.audienceFallbackUsed),
      audienceMaterialDiagnostic: stageAttempt?.attemptSummary?.audienceMaterialDiagnostic || null,
      parentFacingTokenHitsInFirstDraftPrompt: Array.isArray(stageAttempt?.attemptSummary?.parentFacingTokenHitsInFirstDraftPrompt)
        ? stageAttempt.attemptSummary.parentFacingTokenHitsInFirstDraftPrompt
        : [],
      parentFacingTokenHitsInRepairPrompt: Array.isArray(stageAttempt?.attemptSummary?.parentFacingTokenHitsInRepairPrompt)
        ? stageAttempt.attemptSummary.parentFacingTokenHitsInRepairPrompt
        : [],
      parentFacingTokenHitPaths: Array.isArray(stageAttempt?.attemptSummary?.parentFacingTokenHitPaths)
        ? stageAttempt.attemptSummary.parentFacingTokenHitPaths
        : [],
      wordTarget: stageAttempt?.attemptSummary?.wordTarget || null,
      repairIssueCount: stageAttempt?.attemptSummary?.repairIssueCount || 0,
      repairLinkedPointCount: stageAttempt?.attemptSummary?.repairLinkedPointCount || 0,
      repairPreferredOperationCount: stageAttempt?.attemptSummary?.repairPreferredOperationCount || 0,
      lockedPackKind: stageAttempt?.attemptSummary?.lockedPackKind || null,
      lockedDeliveryMode: stageAttempt?.attemptSummary?.lockedDeliveryMode || null,
      lockedAudienceMode: stageAttempt?.attemptSummary?.lockedAudienceMode || null,
      lockedTheme: stageAttempt?.attemptSummary?.lockedTheme || null,
      repairTargetIssues: Array.isArray(stageAttempt?.attemptSummary?.repairTargetIssues)
        ? stageAttempt.attemptSummary.repairTargetIssues
        : [],
      requiredPointsToRestore: Array.isArray(stageAttempt?.attemptSummary?.requiredPointsToRestore)
        ? stageAttempt.attemptSummary.requiredPointsToRestore
        : [],
      themeBoundaryGuardrails: Array.isArray(stageAttempt?.attemptSummary?.themeBoundaryGuardrails)
        ? stageAttempt.attemptSummary.themeBoundaryGuardrails
        : [],
      audienceBoundaryMode: stageAttempt?.attemptSummary?.audienceBoundaryMode || null,
      audienceForbiddenPhrases: Array.isArray(stageAttempt?.attemptSummary?.audienceForbiddenPhrases)
        ? stageAttempt.attemptSummary.audienceForbiddenPhrases
        : [],
      requiredPointRepairPolicy: stageAttempt?.attemptSummary?.requiredPointRepairPolicy || null,
      forbiddenThemeSwitch: Boolean(stageAttempt?.attemptSummary?.forbiddenThemeSwitch),
      forbiddenAudienceSwitch: Boolean(stageAttempt?.attemptSummary?.forbiddenAudienceSwitch),
      promptMode: stageAttempt?.attemptSummary?.mode || null,
      contentLength: stageAttempt?.routeMeta?.contentLength ?? 0,
      responseStructureSummary: stageAttempt?.routeMeta?.responseStructureSummary || null,
      rawProviderStatus: stageAttempt?.routeMeta?.rawProviderStatus ?? null,
      rawProviderMsg: stageAttempt?.routeMeta?.rawProviderMsg ?? null,
      providerErrorCode: stageAttempt?.routeMeta?.providerErrorCode ?? null,
      providerErrorCategory: stageAttempt?.routeMeta?.providerErrorCategory ?? null,
      provider: stageAttempt?.attemptSummary?.provider || null,
      apiUrlSummary: stageAttempt?.attemptSummary?.apiUrlSummary || null,
      modelName: stageAttempt?.attemptSummary?.modelName || null,
      modelRoutingRole: stageAttempt?.attemptSummary?.modelRoutingRole || null,
      degradedToScaffold: false,
      finalDeliveryLevel: resolveStageDeliveryLevel(nodeId, stagePlan?.stageId || null, stageAttempt?.modelOutput)
    };
  }

  buildStageNodeConfig(nodeId, nodeConfig = {}, stagePlan = null) {
    if (!stagePlan || typeof stagePlan !== "object") {
      return nodeConfig;
    }
    return compactObject({
      ...nodeConfig,
      timeoutMs: Number(stagePlan.timeoutMs || 0) || nodeConfig.timeoutMs || null,
      maxTokens: Number(stagePlan.maxTokens || 0) || nodeConfig.maxTokens || null
    });
  }

  async invokeNodeAttempt({ nodeId, payload, promptFragment, profile, nodeConfig, mode, stageId = null, executionTier = null, draftScaffold = null }) {
    const built = buildNodeMessages({
      nodeId,
      payload,
      promptFragment,
      profile,
      mode,
      stageId,
      executionTier,
      draftScaffold
    });
    const messages = built.messages;
    const promptStats = built.promptStats;

    const requestNodeConfig = {
      ...nodeConfig,
      ...(isMinimalDraftMode(mode) ? { responseFormat: "text" } : {}),
      ...(promptStats?.lightweightBusinessPromptCandidateUsed ? { responseFormat: "text" } : {}),
      nodeId,
      packKind: getPackKind(payload),
      executionTier,
      stageId,
      promptMode: mode,
      singleParagraphFallback: getPackKind(payload) === "dismissal_1m",
      preferNodeModelConfig: Boolean(nodeConfig?.preferNodeModelConfig)
    };

    if ((nodeId === "tr.first_draft" || nodeId === "tr.repair") && promptStats?.audienceModeMissing) {
      const blockedRouteMeta = this.decorateRouteMeta({
        ok: false,
        httpStatus: null,
        elapsedMs: 0,
        contentLength: 0,
        nonEmptyContent: false,
        providerInvoked: false,
        transportInvoked: false,
        isConfigured: null,
        skipReason: "audience_material_mode_missing",
        rawFailureClass: "audience_material_mode_missing",
        failureClass: "audience_material_mode_missing",
        mappedFailureClass: "audience_material_mode_missing"
      }, promptStats, requestNodeConfig, {
        nodeId,
        plainTextFastPathUsed: isMinimalDraftMode(mode),
        minimalDraftMode: isMinimalDraftMode(mode)
      });

      return {
        modelOutput: null,
        routeMeta: blockedRouteMeta,
        attemptSummary: {
          mode,
          stageId,
          executionTier,
          timeoutMs: requestNodeConfig?.timeoutMs || null,
          maxTokens: requestNodeConfig?.maxTokens || null,
          promptPayloadLength: promptStats.promptPayloadLength,
          promptPayloadSizeLevel: promptStats.promptPayloadSizeLevel,
          userPromptLength: promptStats.userPromptLength,
          userPromptSizeLevel: promptStats.userPromptSizeLevel,
          lightweightFirstDraftTaskBrief: Boolean(promptStats.lightweightFirstDraftTaskBrief),
          taskBriefLength: promptStats.taskBriefLength || 0,
          promptContractVersion: promptStats.promptContractVersion || null,
          lockedContract: promptStats.lockedContract || null,
          allowedMaterialSources: Array.isArray(promptStats.allowedMaterialSources) ? promptStats.allowedMaterialSources : [],
          filteredTemplateSnapshotUsed: Boolean(promptStats.filteredTemplateSnapshotUsed),
          referenceOnlyPresent: Boolean(promptStats.referenceOnlyPresent),
          audienceSwitchGuard: promptStats.audienceSwitchGuard || null,
          audienceMode: null,
          audienceSource: promptStats.audienceSource || null,
          audienceModeMissing: true,
          audienceFallbackUsed: Boolean(promptStats.audienceFallbackUsed),
          audienceMaterialDiagnostic: promptStats.audienceMaterialDiagnostic || "audience_material_mode_missing",
          parentFacingTokenHitsInFirstDraftPrompt: Array.isArray(promptStats.parentFacingTokenHitsInFirstDraftPrompt)
            ? promptStats.parentFacingTokenHitsInFirstDraftPrompt
            : [],
          parentFacingTokenHitsInRepairPrompt: Array.isArray(promptStats.parentFacingTokenHitsInRepairPrompt)
            ? promptStats.parentFacingTokenHitsInRepairPrompt
            : [],
          parentFacingTokenHitPaths: Array.isArray(promptStats.parentFacingTokenHitPaths) ? promptStats.parentFacingTokenHitPaths : [],
          wordTarget: promptStats.wordTarget || null,
          failureClass: "audience_material_mode_missing",
          mappedFailureClass: "audience_material_mode_missing",
          rawFailureClass: "audience_material_mode_missing",
          providerInvoked: false,
          transportInvoked: false,
          httpStatus: null,
          elapsedMs: 0,
          contentLength: 0,
          nonEmptyOutput: false,
          plainTextFastPathUsed: isMinimalDraftMode(mode),
          responseFormat: requestNodeConfig?.responseFormat || null,
          provider: requestNodeConfig?.provider || null,
          apiUrlSummary: summarizeApiUrl(requestNodeConfig?.apiUrl),
          modelName: requestNodeConfig?.model || null,
          modelRoutingRole: requestNodeConfig?.modelRoutingRole || null
        }
      };
    }

    const result = typeof this.transportClient.invokeJsonDetailed === "function"
      ? await this.transportClient.invokeJsonDetailed({
          messages,
          config: requestNodeConfig
        })
      : {
          modelOutput: await this.transportClient.invokeJson({
            messages,
            config: {
              ...requestNodeConfig,
              nodeId
            }
          }),
          routeMeta: null
        };

    const resolvedRouteMeta = result?.routeMeta || buildFallbackRouteMeta(result?.modelOutput);
    const audienceSwitchGuard = buildAudienceSwitchGuard(result?.modelOutput, built.promptPayload);
    const shouldRejectForAudienceSwitch = nodeId === "tr.repair" && audienceSwitchGuard.triggered;
    const guardedModelOutput = shouldRejectForAudienceSwitch ? null : result?.modelOutput;
    const guardedRouteMeta = shouldRejectForAudienceSwitch
      ? {
          ...resolvedRouteMeta,
          ok: false,
          contentLength: 0,
          nonEmptyContent: false,
          rawFailureClass: resolvedRouteMeta?.rawFailureClass || resolvedRouteMeta?.failureClass || "audience_switch_after_repair",
          failureClass: "audience_switch_after_repair",
          mappedFailureClass: "audience_switch_after_repair",
          audienceSwitchGuard
        }
      : {
          ...resolvedRouteMeta,
          audienceSwitchGuard
        };
    const attemptPromptStats = {
      ...promptStats,
      audienceSwitchGuard
    };

    return {
      ...result,
      modelOutput: guardedModelOutput,
      routeMeta: this.decorateRouteMeta(guardedRouteMeta, attemptPromptStats, requestNodeConfig, {
        nodeId,
        plainTextFastPathUsed: isMinimalDraftMode(mode),
        minimalDraftMode: isMinimalDraftMode(mode)
      }),
      attemptSummary: {
        mode,
        stageId,
        executionTier,
        timeoutMs: requestNodeConfig?.timeoutMs || null,
        maxTokens: requestNodeConfig?.maxTokens || null,
        promptPayloadLength: attemptPromptStats.promptPayloadLength,
        promptPayloadSizeLevel: attemptPromptStats.promptPayloadSizeLevel,
        userPromptLength: attemptPromptStats.userPromptLength,
        userPromptSizeLevel: attemptPromptStats.userPromptSizeLevel,
        lightweightFirstDraftTaskBrief: Boolean(attemptPromptStats.lightweightFirstDraftTaskBrief),
        taskBriefLength: attemptPromptStats.taskBriefLength || 0,
        promptContractVersion: attemptPromptStats.promptContractVersion || null,
        lockedContract: attemptPromptStats.lockedContract || null,
        allowedMaterialSources: Array.isArray(attemptPromptStats.allowedMaterialSources) ? attemptPromptStats.allowedMaterialSources : [],
        filteredTemplateSnapshotUsed: Boolean(attemptPromptStats.filteredTemplateSnapshotUsed),
        referenceOnlyPresent: Boolean(attemptPromptStats.referenceOnlyPresent),
        audienceSwitchGuard,
        audienceMode: attemptPromptStats.audienceMode || null,
        audienceSource: attemptPromptStats.audienceSource || null,
        audienceModeMissing: Boolean(attemptPromptStats.audienceModeMissing),
        audienceFallbackUsed: Boolean(attemptPromptStats.audienceFallbackUsed),
        audienceMaterialDiagnostic: attemptPromptStats.audienceMaterialDiagnostic || null,
        parentFacingTokenHitsInFirstDraftPrompt: Array.isArray(attemptPromptStats.parentFacingTokenHitsInFirstDraftPrompt)
          ? attemptPromptStats.parentFacingTokenHitsInFirstDraftPrompt
          : [],
        parentFacingTokenHitsInRepairPrompt: Array.isArray(attemptPromptStats.parentFacingTokenHitsInRepairPrompt)
          ? attemptPromptStats.parentFacingTokenHitsInRepairPrompt
          : [],
        parentFacingTokenHitPaths: Array.isArray(attemptPromptStats.parentFacingTokenHitPaths)
          ? attemptPromptStats.parentFacingTokenHitPaths
          : [],
        wordTarget: attemptPromptStats.wordTarget || null,
        repairIssueCount: attemptPromptStats.repairIssueCount || 0,
        repairLinkedPointCount: attemptPromptStats.repairLinkedPointCount || 0,
        repairPreferredOperationCount: attemptPromptStats.repairPreferredOperationCount || 0,
        lockedPackKind: attemptPromptStats.lockedPackKind || null,
        lockedDeliveryMode: attemptPromptStats.lockedDeliveryMode || null,
        lockedAudienceMode: attemptPromptStats.lockedAudienceMode || null,
        lockedTheme: attemptPromptStats.lockedTheme || null,
        repairTargetIssues: Array.isArray(attemptPromptStats.repairTargetIssues) ? attemptPromptStats.repairTargetIssues : [],
        requiredPointsToRestore: Array.isArray(attemptPromptStats.requiredPointsToRestore) ? attemptPromptStats.requiredPointsToRestore : [],
        themeBoundaryGuardrails: Array.isArray(attemptPromptStats.themeBoundaryGuardrails) ? attemptPromptStats.themeBoundaryGuardrails : [],
        audienceBoundaryMode: attemptPromptStats.audienceBoundaryMode || null,
        audienceForbiddenPhrases: Array.isArray(attemptPromptStats.audienceForbiddenPhrases) ? attemptPromptStats.audienceForbiddenPhrases : [],
        requiredPointRepairPolicy: attemptPromptStats.requiredPointRepairPolicy || null,
        repairExpressionPolicy: attemptPromptStats.repairExpressionPolicy || null,
        forbiddenThemeSwitch: Boolean(attemptPromptStats.forbiddenThemeSwitch),
        forbiddenAudienceSwitch: Boolean(attemptPromptStats.forbiddenAudienceSwitch),
        failureClass: guardedRouteMeta?.failureClass ?? null,
        mappedFailureClass: guardedRouteMeta?.mappedFailureClass ?? guardedRouteMeta?.failureClass ?? null,
        rawFailureClass: guardedRouteMeta?.rawFailureClass ?? guardedRouteMeta?.failureClass ?? null,
        providerInvoked: guardedRouteMeta?.providerInvoked ?? null,
        transportInvoked: guardedRouteMeta?.transportInvoked ?? null,
        httpStatus: guardedRouteMeta?.httpStatus ?? null,
        elapsedMs: guardedRouteMeta?.elapsedMs ?? null,
        contentLength: guardedRouteMeta?.contentLength ?? 0,
        nonEmptyOutput: Boolean(guardedModelOutput),
        rawProviderStatus: guardedRouteMeta?.rawProviderStatus ?? null,
        rawProviderMsg: guardedRouteMeta?.rawProviderMsg ?? null,
        providerErrorCode: guardedRouteMeta?.providerErrorCode ?? null,
        providerErrorCategory: guardedRouteMeta?.providerErrorCategory ?? null,
        plainTextFastPathUsed: isMinimalDraftMode(mode),
        responseFormat: requestNodeConfig?.responseFormat || null,
        provider: guardedRouteMeta?.requestConfigSummary?.provider || requestNodeConfig?.provider || null,
        apiUrlSummary: guardedRouteMeta?.requestConfigSummary?.apiUrlSummary || summarizeApiUrl(requestNodeConfig?.apiUrl),
        modelName: guardedRouteMeta?.requestConfigSummary?.modelName || guardedRouteMeta?.requestConfigSummary?.model || requestNodeConfig?.model || null,
        modelRoutingRole: requestNodeConfig?.modelRoutingRole || null
      }
    };
  }

  async runNodeDetailed({ nodeId, payload, profile, experimentOverride } = {}) {
    const frontendStartedAt = Date.now();
    const nodeConfig = this.resolveNodeConfig(nodeId, { experimentOverride });
    const promptFragment = this.resolvePromptFragment(nodeId, nodeConfig);
    const executionPlan = getNodeExecutionPlan(payload, nodeId);
    const executionTier = getExecutionTier(payload, nodeId);
    const firstDraftFastPathMode = this.resolveFirstDraftFastPathMode(nodeId, nodeConfig);
    const stagePlans = Array.isArray(executionPlan?.stages) && executionPlan.stages.length > 0
      ? executionPlan.stages
      : [{
          stageId: "single_pass",
          mode: nodeId === "tr.repair" ? "repair_patch" : "short_direct"
        }];
    const attempts = [];
    const stageSummaries = [];
    let draftScaffold = null;
    let firstAttempt = null;
    let lastAttempt = null;
    let lastSuccessfulAttempt = null;
    let fastPathAttempted = false;

    if (firstDraftFastPathMode === "primary") {
      fastPathAttempted = true;
      const fastStagePlan = {
        stageId: "plain_text_fast_path",
        mode: "minimal_draft"
      };
      const fastNodeConfig = this.buildFastPathNodeConfig(nodeConfig, payload);
      const fastAttempt = await this.invokeNodeAttempt({
        nodeId,
        payload,
        promptFragment,
        profile,
        nodeConfig: fastNodeConfig,
        mode: fastStagePlan.mode,
        stageId: fastStagePlan.stageId,
        executionTier
      });

      firstAttempt = fastAttempt;
      lastAttempt = fastAttempt;
      if (hasDraftLikeContent(fastAttempt?.modelOutput)) {
        lastSuccessfulAttempt = fastAttempt;
      }
      attempts.push(fastAttempt.attemptSummary);
      stageSummaries.push(this.buildStageSummaryFromAttempt(nodeId, fastStagePlan, fastAttempt, fastNodeConfig));

      if (fastAttempt?.modelOutput) {
        const finalDeliveryLevel = buildFinalDeliveryLevel({
          nodeId,
          selectedAttempt: fastAttempt,
          payload
        });
        return {
          modelOutput: fastAttempt.modelOutput,
          routeMeta: this.decorateRouteMeta(fastAttempt?.routeMeta || null, fastAttempt?.routeMeta?.promptStats || null, fastNodeConfig, {
            retryUsed: false,
            attemptCount: attempts.length,
            attempts,
            executionTier,
            stagedExecutionUsed: false,
            stageCount: stageSummaries.length,
            stageSummaries,
            frontendTotalElapsedMs: Date.now() - frontendStartedAt,
            totalElapsedMs: Date.now() - frontendStartedAt,
            providerElapsedMs: attempts.reduce((sum, item) => sum + Number(item.elapsedMs || 0), 0),
            degradedToScaffold: false,
            finalDeliveryLevel,
            plainTextFastPathUsed: true
          })
        };
      }
    }

    for (let index = 0; index < stagePlans.length; index += 1) {
      const stagePlan = stagePlans[index];
      const stageNodeConfig = this.buildStageNodeConfig(nodeId, nodeConfig, stagePlan);
      const stageAttempt = await this.invokeNodeAttempt({
        nodeId,
        payload,
        promptFragment,
        profile,
        nodeConfig: stageNodeConfig,
        mode: stagePlan.mode,
        stageId: stagePlan.stageId,
        executionTier,
        draftScaffold
      });

      if (!firstAttempt) {
        firstAttempt = stageAttempt;
      }
      lastAttempt = stageAttempt;
      if (hasDraftLikeContent(stageAttempt?.modelOutput)) {
        lastSuccessfulAttempt = stageAttempt;
      }
      attempts.push(stageAttempt.attemptSummary);
      stageSummaries.push(this.buildStageSummaryFromAttempt(nodeId, stagePlan, stageAttempt, stageNodeConfig));

      if (!stageAttempt?.modelOutput) {
        break;
      }

      if (index < stagePlans.length - 1) {
        draftScaffold = stageAttempt.modelOutput;
      }
    }

    const retryBaseAttempt = lastAttempt || firstAttempt;
    if (retryBaseAttempt?.routeMeta) {
      retryBaseAttempt.routeMeta.payloadHasUsableFallbackDraft = hasUsableRepairFallback(payload);
    }

    const shouldTryFastPathFallback = nodeId === "tr.first_draft"
      && !fastPathAttempted
      && firstDraftFastPathMode === "after_timeout"
      && retryBaseAttempt?.routeMeta?.failureClass === "timeout";

    if (shouldTryFastPathFallback) {
      fastPathAttempted = true;
      const fastStagePlan = {
        stageId: "plain_text_fast_path",
        mode: "minimal_draft"
      };
      const fastNodeConfig = this.buildFastPathNodeConfig(nodeConfig, payload);
      const fastAttempt = await this.invokeNodeAttempt({
        nodeId,
        payload,
        promptFragment,
        profile,
        nodeConfig: fastNodeConfig,
        mode: fastStagePlan.mode,
        stageId: fastStagePlan.stageId,
        executionTier,
        draftScaffold
      });

      attempts.push(fastAttempt.attemptSummary);
      stageSummaries.push(this.buildStageSummaryFromAttempt(nodeId, fastStagePlan, fastAttempt, fastNodeConfig));

      if (hasDraftLikeContent(fastAttempt?.modelOutput)) {
        const finalDeliveryLevel = buildFinalDeliveryLevel({
          nodeId,
          selectedAttempt: fastAttempt,
          payload
        });
        return {
          modelOutput: fastAttempt.modelOutput,
          routeMeta: this.decorateRouteMeta(fastAttempt?.routeMeta || null, fastAttempt?.routeMeta?.promptStats || null, fastNodeConfig, {
            retryUsed: false,
            retryReason: "timeout_to_plain_text_fast_path",
            attemptCount: attempts.length,
            attempts,
            executionTier,
            stagedExecutionUsed: stagePlans.length > 1,
            stageCount: stageSummaries.length,
            stageSummaries,
            frontendTotalElapsedMs: Date.now() - frontendStartedAt,
            totalElapsedMs: Date.now() - frontendStartedAt,
            providerElapsedMs: attempts.reduce((sum, item) => sum + Number(item.elapsedMs || 0), 0),
            degradedToScaffold: false,
            finalDeliveryLevel,
            plainTextFastPathUsed: true
          })
        };
      }
    }

    const canRetry = this.shouldRetryWithCompactPrompt(nodeId, retryBaseAttempt?.routeMeta);
    const retryMode = executionPlan?.fallbackMode || "retry_compact";

    if (canRetry) {
      const retryBaseNodeConfig = lastAttempt?.attemptSummary?.stageId
        ? this.buildStageNodeConfig(nodeId, nodeConfig, stagePlans[stagePlans.length - 1])
        : nodeConfig;
      const retryNodeConfig = this.buildRetryNodeConfig(nodeId, {
        ...retryBaseNodeConfig,
        executionTier,
        packKind: getPackKind(payload)
      });
      const retryAttempt = await this.invokeNodeAttempt({
        nodeId,
        payload,
        promptFragment,
        profile,
        nodeConfig: retryNodeConfig,
        mode: retryMode,
        stageId: "timeout_retry",
        executionTier,
        draftScaffold
      });
      attempts.push(retryAttempt.attemptSummary);
      stageSummaries.push(this.buildStageSummaryFromAttempt(nodeId, {
        stageId: "timeout_retry",
        mode: retryMode
      }, retryAttempt, retryNodeConfig));

      const fallbackAttempt = retryAttempt?.modelOutput
        ? retryAttempt
        : ((nodeId === "tr.first_draft" && lastSuccessfulAttempt) ? lastSuccessfulAttempt : retryBaseAttempt);
      const fallbackConfig = retryAttempt?.modelOutput ? retryNodeConfig : nodeConfig;
      const degradedToScaffold = Boolean(!retryAttempt?.modelOutput
        && nodeId === "tr.first_draft"
        && lastSuccessfulAttempt
        && resolveStageDeliveryLevel(nodeId, lastSuccessfulAttempt?.attemptSummary?.stageId || null, lastSuccessfulAttempt?.modelOutput) === "scaffold_draft");
      const finalDeliveryLevel = buildFinalDeliveryLevel({
        nodeId,
        selectedAttempt: fallbackAttempt,
        payload
      });

      return {
        modelOutput: fallbackAttempt?.modelOutput || null,
        routeMeta: this.decorateRouteMeta(fallbackAttempt?.routeMeta || null, fallbackAttempt?.routeMeta?.promptStats || null, fallbackConfig, {
          retryUsed: true,
          retryReason: "timeout",
          attemptCount: attempts.length,
          attempts,
          executionTier,
          stagedExecutionUsed: stagePlans.length > 1,
          stageCount: stageSummaries.length,
          stageSummaries,
          frontendTotalElapsedMs: Date.now() - frontendStartedAt,
          totalElapsedMs: Date.now() - frontendStartedAt,
          providerElapsedMs: attempts.reduce((sum, item) => sum + Number(item.elapsedMs || 0), 0),
          initialAttemptFailureClass: firstAttempt?.routeMeta?.failureClass || null,
          recoveredByRetry: Boolean(retryAttempt?.modelOutput),
          degradedToScaffold,
          finalDeliveryLevel
        })
      };
    }

    const finalAttempt = hasDraftLikeContent(lastAttempt?.modelOutput)
      ? lastAttempt
      : (lastSuccessfulAttempt || lastAttempt || firstAttempt);
    const finalDeliveryLevel = buildFinalDeliveryLevel({
      nodeId,
      selectedAttempt: finalAttempt,
      payload
    });
    const degradedToScaffold = Boolean(nodeId === "tr.first_draft"
      && finalDeliveryLevel === "scaffold_draft"
      && finalAttempt
      && finalAttempt !== lastAttempt);
    return {
      modelOutput: finalAttempt?.modelOutput || null,
      routeMeta: this.decorateRouteMeta(finalAttempt?.routeMeta || null, finalAttempt?.routeMeta?.promptStats || null, nodeConfig, {
        retryUsed: false,
        attemptCount: attempts.length,
        attempts,
        executionTier,
        stagedExecutionUsed: stagePlans.length > 1,
        stageCount: stageSummaries.length,
        stageSummaries,
        frontendTotalElapsedMs: Date.now() - frontendStartedAt,
        totalElapsedMs: Date.now() - frontendStartedAt,
        providerElapsedMs: attempts.reduce((sum, item) => sum + Number(item.elapsedMs || 0), 0),
        degradedToScaffold,
        finalDeliveryLevel
      })
    };
  }

  async runNode({ nodeId, payload, profile, experimentOverride } = {}) {
    const detailed = await this.runNodeDetailed({ nodeId, payload, profile, experimentOverride });
    return detailed?.modelOutput || null;
  }
}

function createCompatibilityNodeRouter(assistantLlmClient) {
  return {
    resolveNodeConfig(nodeId) {
      return {
        nodeId,
        fallback: "compatibility_wrapper"
      };
    },
    async runNodeDetailed({ nodeId, payload, profile }) {
      if (typeof assistantLlmClient.runNode === "function") {
        return {
          modelOutput: await assistantLlmClient.runNode({
            node: shortNodeName(nodeId),
            payload,
            profile
          }),
          routeMeta: null
        };
      }

      if (typeof assistantLlmClient.invokeJson === "function") {
        if (typeof assistantLlmClient.invokeJsonDetailed === "function") {
          return assistantLlmClient.invokeJsonDetailed({
            messages: buildNodeMessages({
              nodeId,
              payload,
              promptFragment: {
                packSubject: profile?.packId || null
              }
            }),
            config: {
              nodeId
            }
          });
        }

        return {
          modelOutput: await assistantLlmClient.invokeJson({
            messages: buildNodeMessages({
              nodeId,
              payload,
              promptFragment: {
                packSubject: profile?.packId || null
              }
            }),
            config: {
              nodeId
            }
          }),
          routeMeta: null
        };
      }

      return {
        modelOutput: null,
        routeMeta: null
      };
    },
    async runNode({ nodeId, payload, profile }) {
      const detailed = await this.runNodeDetailed({ nodeId, payload, profile });
      return detailed?.modelOutput || null;
    }
  };
}

function createLlmNodeRouter({ packBundle, transportClient, experimentOverrides, globalDefault } = {}) {
  return new LlmNodeRouter({
    packBundle,
    transportClient,
    experimentOverrides,
    globalDefault
  });
}

function resolveLlmNodeRouter(options = {}) {
  if (options.llmNodeRouter) {
    return options.llmNodeRouter;
  }

  if (options.assistantLlmClient) {
    return createCompatibilityNodeRouter(options.assistantLlmClient);
  }

  return createLlmNodeRouter({
    packBundle: options.packBundle,
    transportClient: options.assistantLlmTransportClient,
    experimentOverrides: options.experimentNodeOverrides,
    globalDefault: options.llmGlobalDefault
  });
}

module.exports = {
  LlmNodeRouter,
  createLlmNodeRouter,
  resolveLlmNodeRouter
};
