const {
  RESPONSE_SCHEMA_VERSION,
  CLARIFICATION_SCHEMA_VERSION,
  getSupportedScenarios
} = require("./contracts");
const { buildId, createIdFactory } = require("./ids");
const { buildSession } = require("./session-builder");
const { resolveRules, applyFactBoundOverlays } = require("./rule-resolver");
const { resolveFacts } = require("./fact-resolver");
const { resolveTemplate } = require("./template-resolver");
const { buildLlmHandoff } = require("./llm-handoff-builder");
const { convergePackRuntimeRequiredPoints, mergePackRuntimeStates } = require("./pack-execution-extensions");
const { resolveLlmNodeRouter } = require("./llm-node-router");
const { runDraftCheck } = require("./draft-checker");
const { buildDeliveryCandidateCheck } = require("./delivery-candidate-checker");
const { prefetchSemanticAssistRuntime } = require("./draft-check-semantic-assist-runtime");
const { shouldApplyProductionFinisher, tryApplyProductionFinisher } = require("./production-finisher");

const TR_SKILL_OBSERVABLE_SCOPES = {
  "tr.first_draft": [
    "request_meta",
    "locked_core",
    "dynamic_checked_facts",
    "expression_preferences",
    "llm_node_payload"
  ],
  "tr.repair": [
    "request_meta",
    "repair_instruction",
    "submitted_draft",
    "locked_core",
    "llm_node_payload"
  ]
};

const TR_PROTECTED_WRITE_SLOTS = [
  "fact_final_decision",
  "rule_hit_conclusion",
  "verified_release_conclusion",
  "guardrail_final_decision",
  "trusted_guardrail_final_decision"
];

const TR_MODEL_PROTECTED_FIELDS = new Set([
  "facts",
  "rules",
  "verified",
  "verifiedReleaseConclusion",
  "factDecision",
  "ruleDecision",
  "guardrailDecision",
  "guardrailFinalDecision",
  "trustedGuardrailDecision",
  "trusted_guardrail_final_decision"
]);

function buildRetiredLocalityRuntimeStatus() {
  return {
    schemaVersion: "tr_legacy_locality_runtime_status_v1",
    status: "retired_from_generation_chain",
    trustedForRuntime: false,
    participatesInGeneration: false,
    authoritySource: "compiled_scene_bundle_policy",
    supersededBy: "scene-bundle-locality-overlay.v1.json",
    reason: "old_locality_pack_retired_by_task_310"
  };
}

function createEvent(nextId, sessionId, actor, eventType, targetLayer, targetPath, action, summary, traceRefs) {
  return {
    schemaVersion: "school_safety_event_protocol_v0",
    eventId: nextId("evt"),
    sessionId,
    actor,
    eventType,
    targetLayer,
    targetPath,
    action,
    summary,
    traceRefs,
    timestamp: new Date().toISOString()
  };
}

function createClarification(sessionId, items) {
  if (!items.length) {
    return null;
  }

  return {
    schemaVersion: CLARIFICATION_SCHEMA_VERSION,
    sessionId,
    status: "open",
    items
  };
}

function mapBlockingErrors(ruleOutput, factOutput) {
  const errors = [];

  if (ruleOutput.summary.overallState === "blocked") {
    errors.push({
      code: "rule_blocked",
      source: "rule_resolver",
      message: "规则链路进入阻断状态。"
    });
  }

  if (factOutput.summary.overallState === "blocked") {
    errors.push({
      code: "fact_blocked",
      source: "fact_resolver",
      message: "事实链路进入阻断状态。"
    });
  }

  return errors;
}

function collectTraceRefs(ruleOutput, factOutput, renderOutput, events) {
  const refs = [];

  for (const hit of ruleOutput.ruleHits) {
    refs.push(hit.traceRef);
  }

  for (const binding of factOutput.factBindings) {
    refs.push(binding.traceRef);
  }

  for (const timeFact of factOutput.timeFacts || []) {
    refs.push(timeFact.traceRef);
  }

  for (const cityRef of factOutput.cityFactContext?.traceRefs || []) {
    refs.push(cityRef);
  }

  for (const districtRef of factOutput.districtFactContext?.traceRefs || []) {
    refs.push(districtRef);
  }

  for (const section of renderOutput.sections) {
    refs.push(...section.traceRefs);
  }

  for (const event of events) {
    refs.push(
      ...event.traceRefs.map((traceRef) => ({
        ...traceRef,
        traceType: "event"
      }))
    );
  }

  const deduped = new Map();
  for (const ref of refs) {
    if (ref && !deduped.has(ref.traceId)) {
      deduped.set(ref.traceId, ref);
    }
  }

  return Array.from(deduped.values());
}

function dedupeByKey(items, key) {
  const unique = new Map();

  for (const item of items || []) {
    if (!unique.has(item[key])) {
      unique.set(item[key], item);
    }
  }

  return Array.from(unique.values());
}

function mergeRuleOutputs(preFactOutput, postFactOutput) {
  const mergedRuleHits = [...(preFactOutput.ruleHits || []), ...(postFactOutput.ruleHits || [])];
  const mergedRequiredPoints = dedupeByKey(
    [...(preFactOutput.requiredPoints || []), ...(postFactOutput.requiredPoints || [])],
    "pointKey"
  );
  const mergedProhibitedClaims = dedupeByKey(
    [...(preFactOutput.prohibitedClaims || []), ...(postFactOutput.prohibitedClaims || [])],
    "claimKey"
  );
  const mergedClarificationNeeds = dedupeByKey(
    [...(preFactOutput.clarificationNeeds || []), ...(postFactOutput.clarificationNeeds || [])],
    "fieldKey"
  );

  return {
    ...preFactOutput,
    summary: {
      overallState: postFactOutput.summary?.overallState || preFactOutput.summary?.overallState || "resolved",
      hitCount: mergedRuleHits.filter((item) => ["hit", "blocked", "triggered", "overlay_activated"].includes(item.state)).length,
      conflictCount: 0,
      needsClarification: mergedClarificationNeeds.length > 0,
      runtimeMeta: {
        ...(preFactOutput.summary?.runtimeMeta || {}),
        packRuntime: mergePackRuntimeStates(
          preFactOutput.summary?.runtimeMeta?.packRuntime,
          postFactOutput.summary?.runtimeMeta?.packRuntime
        )
      }
    },
    ruleHits: mergedRuleHits,
    requiredPoints: mergedRequiredPoints,
    prohibitedClaims: mergedProhibitedClaims,
    clarificationNeeds: mergedClarificationNeeds,
    activatedFactBoundOverlays: postFactOutput.activatedFactBoundOverlays || [],
    factQueryPlan: preFactOutput.factQueryPlan,
    pendingFactBoundOverlays: preFactOutput.pendingFactBoundOverlays,
    packRuntime: mergePackRuntimeStates(preFactOutput.packRuntime, postFactOutput.packRuntime)
  };
}

function createTrAuditEvent(nextId, sessionId, actor, stage, action, status, summary, extras = {}) {
  return {
    schemaVersion: "school_safety_event_protocol_v0",
    eventId: nextId("evt"),
    sessionId,
    actor,
    eventType: stage,
    targetLayer: "trusted_runtime",
    targetPath: stage,
    action,
    status,
    summary,
    traceRefs: [],
    timestamp: new Date().toISOString(),
    ...extras
  };
}

function createTrAuditTrace(nextId, sessionId, stage, actor, summary, extras = {}) {
  return {
    traceId: nextId("trace"),
    sessionId,
    traceType: "trusted_runtime_audit",
    stage,
    actor,
    summary,
    timestamp: new Date().toISOString(),
    ...extras
  };
}

function createTrMainChainPlan() {
  return [
    { stepId: "runtime_session_initialized", status: "pending" },
    { stepId: "pack_capability_skill_loaded", status: "pending" },
    { stepId: "tr.first_draft.trusted_guardrail_before_all_skills", status: "pending" },
    { stepId: "tr.first_draft.hook_executed", status: "pending" },
    { stepId: "tr.first_draft.llm_routed", status: "pending" },
    { stepId: "tr.first_draft.trusted_guardrail_after_model", status: "pending" },
    { stepId: "draft_check_completed", status: "pending" },
    { stepId: "tr.repair.trusted_guardrail_before_all_skills", status: "pending" },
    { stepId: "tr.repair.hook_executed", status: "pending" },
    { stepId: "tr.repair.llm_routed", status: "pending" },
    { stepId: "tr.repair.trusted_guardrail_after_model", status: "pending" },
    { stepId: "trusted_guardrail_final_release", status: "pending" }
  ];
}

function getDeliveryMode(requestMeta = {}, dependencies = {}) {
  return requestMeta.deliveryMode
    || dependencies.deliveryMode
    || process.env.TR_DELIVERY_MODE
    || "fast_candidate";
}

function getEnvNumber(name, fallback) {
  const raw = process.env[name];
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

function includesAny(text, keywords) {
  const source = String(text || "");
  return (keywords || []).some((keyword) => keyword && source.includes(keyword));
}

function hasAllKeywordGroups(text, keywordGroups) {
  return (keywordGroups || []).every((group) => includesAny(text, group || []));
}

function normalizeIssueTypes(checkResult) {
  return Array.from(new Set((checkResult?.issues || []).map((item) => item.issueType))).sort();
}

function normalizeDraftTextForLoop(draft) {
  return normalizeGeneratedDraft(draft || {});
}

function buildDraftSignature(draft) {
  const normalized = normalizeDraftTextForLoop(draft);
  return JSON.stringify(normalized);
}

function measureDraftDelta(previousDraft, nextDraft) {
  const previousSignature = buildDraftSignature(previousDraft);
  const nextSignature = buildDraftSignature(nextDraft);
  const sameSignature = previousSignature === nextSignature;
  const deltaLength = Math.abs(nextSignature.length - previousSignature.length);
  return {
    sameSignature,
    deltaLength,
    previousSignatureLength: previousSignature.length,
    nextSignatureLength: nextSignature.length
  };
}

function isProviderFailureExecution(execution) {
  const failureClass = execution?.routeMeta?.mappedFailureClass || execution?.routeMeta?.failureClass || null;
  return new Set([
    "timeout",
    "provider_not_invoked",
    "provider_failure",
    "provider_business_error",
    "provider_protocol_error",
    "provider_quota_blocked",
    "execution_skipped",
    "llm_not_invoked",
    "external_dependency_failed"
  ]).has(failureClass);
}

function isUnrepairablePolicyViolation(checkResult) {
  const issueTypes = new Set((checkResult?.issues || []).map((item) => item.issueType));
  return issueTypes.has("prohibited_claim")
    || issueTypes.has("time_fact_overreach")
    || issueTypes.has("dismissal_forbidden_pattern_detected");
}

function buildRepairSkipDiagnostic({ checkResult, enableRepair, repairRoundCount = 0, repairStopReason = null } = {}) {
  const issueTypes = normalizeIssueTypes(checkResult);
  const unrepairableIssueTypes = issueTypes.filter((issueType) => [
    "prohibited_claim",
    "time_fact_overreach",
    "dismissal_forbidden_pattern_detected"
  ].includes(issueType));
  const repairInstructionPresent = Boolean(checkResult?.repairInstruction);
  let skipReason = null;

  if (repairRoundCount > 0) {
    skipReason = null;
  } else if (!enableRepair) {
    skipReason = "repair_disabled";
  } else if (unrepairableIssueTypes.length > 0) {
    skipReason = "unrepairable_policy_violation";
  } else if (!repairInstructionPresent && checkResult?.status !== "pass") {
    skipReason = "missing_repair_instruction";
  } else if (checkResult?.status === "pass") {
    skipReason = "draft_check_passed";
  } else {
    skipReason = repairStopReason || "not_started";
  }

  return {
    repairAttempted: repairRoundCount > 0,
    repairInstructionPresent,
    skipReason,
    blockingIssueTypes: unrepairableIssueTypes,
    firstDraftIssueTypes: issueTypes,
    diagnosticSource: "tr.repair_gate"
  };
}

function shouldTreatAsRepairLoop(previousRound, currentRound) {
  if (!previousRound || !currentRound) {
    return false;
  }
  const sameIssueTypes = JSON.stringify(previousRound.issueTypes || []) === JSON.stringify(currentRound.issueTypes || []);
  const delta = currentRound.draftDelta || { sameSignature: false, deltaLength: Number.POSITIVE_INFINITY };
  return sameIssueTypes && (delta.sameSignature || delta.deltaLength <= 4);
}

function buildRepairCheckSummary(round) {
  return {
    round: round.round,
    status: round.checkResult?.status || "fail",
    source: round.source || "repair",
    issueTypes: round.issueTypes || [],
    issueCount: round.checkResult?.issueCount || 0,
    repairTriggered: Boolean(round.execution),
    providerFailure: Boolean(round.providerFailure),
    mappedFailureClass: round.execution?.routeMeta?.mappedFailureClass || null,
    httpStatus: round.execution?.routeMeta?.httpStatus ?? null,
    contentLength: round.execution?.routeMeta?.contentLength ?? null,
    localPatchApplied: Boolean(round.execution?.routeMeta?.localPatchApplied),
    draftDelta: round.draftDelta || null
  };
}

function normalizeSentence(text) {
  const clean = String(text || "").trim().replace(/^[：:\-—\s]+/, "");
  if (!clean) {
    return "";
  }

  return /[。！？!?]$/.test(clean)
    ? clean
    : `${clean}。`;
}

function normalizeForDedupe(text) {
  return String(text || "").replace(/\s+/g, "").replace(/[，。！？!?；;：:]/g, "");
}

function getRenderSectionContent(renderPayload, kind) {
  const section = (renderPayload?.sections || []).find((item) => item?.kind === kind);
  if (!section) {
    return "";
  }

  if (typeof section === "string") {
    return section.trim();
  }

  return typeof section.content === "string"
    ? section.content.trim()
    : "";
}

function getChecklistPointText(handoff, pointId) {
  const checklistItem = (handoff?.expression_preferences?.requiredPointChecklist || []).find(
    (item) => item?.pointId === pointId
  );
  if (typeof checklistItem?.compressedText === "string" && checklistItem.compressedText.trim()) {
    return checklistItem.compressedText.trim();
  }

  const requiredPoint = (handoff?.locked_core?.requiredPoints || []).find((item) => item?.pointId === pointId);
  if (typeof requiredPoint?.compressedText === "string" && requiredPoint.compressedText.trim()) {
    return requiredPoint.compressedText.trim();
  }
  if (typeof requiredPoint?.instruction === "string" && requiredPoint.instruction.trim()) {
    return requiredPoint.instruction.trim();
  }

  return "";
}

function buildWeeklyRecapSentence(handoffRecord) {
  const renderRecap = getRenderSectionContent(handoffRecord?.prepareContext?.renderPayload, "weekly_recap");
  if (renderRecap) {
    return normalizeSentence(renderRecap);
  }

  const recapChecklist = getChecklistPointText(handoffRecord?.handoff, "pack.1530.5m.weekly_recap");
  if (recapChecklist) {
    return normalizeSentence(`${recapChecklist}，把这周反复提醒的安全动作继续守住`);
  }

  return "这周我们重点提醒孩子把老师反复讲过的安全动作继续做好。";
}

function buildWeeklyPreviewSentence(handoffRecord) {
  const renderPreview = getRenderSectionContent(handoffRecord?.prepareContext?.renderPayload, "next_window_preview");
  if (renderPreview) {
    return normalizeSentence(renderPreview);
  }

  const previewChecklist = getChecklistPointText(handoffRecord?.handoff, "pack.1530.5m.next_window_preview");
  if (previewChecklist) {
    return normalizeSentence(`${previewChecklist}，把这些边界继续提醒到周末`);
  }

  return "接下来几天和周末，请继续提醒孩子把这些安全动作坚持好。";
}

function buildWeeklyStudentLeadSentence(handoffRecord, currentDraft) {
  const actionText = getRenderSectionContent(handoffRecord?.prepareContext?.renderPayload, "action_list")
    || currentDraft?.body
    || "";
  const cleanActionText = String(actionText || "").trim();
  if (cleanActionText) {
    return normalizeSentence(`也请孩子们记住：${cleanActionText}`);
  }

  return "也请孩子们记住：先把老师提醒过的安全边界继续守住，不抢、不冒险，遇到不确定情况先找大人。";
}

function buildWeeklyHomeSchoolReminderSentence(handoffRecord, issueTypes) {
  const scenario = handoffRecord?.handoff?.request_meta?.scenario || null;
  const coordinationText = getChecklistPointText(handoffRecord?.handoff, "shared.school_family_coordination");

  if (issueTypes.has("home_followup_missing") && scenario === "home_safety") {
    return "回家后也请家长再提醒一次，和孩子一起看看阳台窗边、危险物品、陌生人敲门和电器使用这些边界。";
  }

  if (issueTypes.has("fire_followup_missing") && scenario === "fire_emergency_safety") {
    return "回家后也请家长再提醒一次，和孩子一起看看插座、电器和火源边界。";
  }

  if (issueTypes.has("food_followup_missing") && scenario === "food_safety") {
    return "回家后也请家长再提醒一次，和孩子一起看看食物来源、保质期和餐前洗手这些细节。";
  }

  if (coordinationText) {
    return normalizeSentence(`请家长周末多看护、多提醒，${coordinationText}`);
  }

  return "请家长周末多看护、多提醒，和老师一起帮孩子把这些安全动作坚持好。";
}

function buildSyntheticExecution(nodeId, draft, extras = {}) {
  const contentLength = JSON.stringify(normalizeGeneratedDraft(draft || {})).length;
  return {
    nodeId,
    routeMeta: {
      ok: true,
      providerInvoked: false,
      transportInvoked: false,
      httpStatus: null,
      contentLength,
      nonEmptyContent: Boolean(draft?.title || draft?.body || (draft?.sections || []).length > 0),
      failureClass: null,
      mappedFailureClass: null,
      rawFailureClass: null,
      ...extras
    },
    modelOutput: draft
  };
}

function buildLocalPatchExecution(draft, appliedIssueTypes) {
  return buildSyntheticExecution("tr.repair.local_patch", draft, {
    localPatchApplied: true,
    localPatchIssueTypes: appliedIssueTypes
  });
}

function tryApplyWeeklyStructuredLocalPatch({ handoffRecord, currentDraft, currentCheck }) {
  const packKind = handoffRecord?.handoff?.locked_core?.renderFrame?.ruleRuntimeMeta?.packRuntime?.packKind || null;
  if (packKind !== "weekly_5m") {
    return null;
  }

  const issueTypes = new Set((currentCheck?.issues || []).map((item) => item.issueType));
  const linkedPointIds = new Set(
    (currentCheck?.issues || [])
      .filter((item) => item.issueType === "missing_required_point" && item.linkedPointId)
      .map((item) => item.linkedPointId)
  );

  const shouldPatchRecap = issueTypes.has("weekly_recap_missing")
    || issueTypes.has("pack_structure_missing")
    || linkedPointIds.has("pack.1530.5m.weekly_recap");
  const shouldPatchPreview = issueTypes.has("pack_structure_missing")
    || linkedPointIds.has("pack.1530.5m.next_window_preview");
  const shouldPatchHomeSchool = issueTypes.has("home_school_reminder_missing")
    || issueTypes.has("home_followup_missing")
    || linkedPointIds.has("shared.school_family_coordination");
  const shouldPatchAudience = issueTypes.has("audience_mode_mismatch");

  if (!shouldPatchRecap && !shouldPatchPreview && !shouldPatchHomeSchool && !shouldPatchAudience) {
    return null;
  }

  const draftCheckContract = handoffRecord?.handoff?.expression_preferences?.draftCheckContract || null;
  const currentBody = String(currentDraft?.body || "").trim();
  const bodyText = [
    currentBody,
    ...((currentDraft?.sections || []).map((section) => {
      if (typeof section === "string") {
        return section;
      }
      return typeof section?.content === "string" ? section.content : "";
    }))
  ].join("\n");
  const recapSignalPresent = includesAny(bodyText, draftCheckContract?.validationMatrix?.weeklyRecap?.keywordsAny || []);
  const previewSignalPresent = includesAny(bodyText, ["接下来", "周末", "这几天", "下周"]);
  const studentSignalPresent = hasAllKeywordGroups(bodyText, draftCheckContract?.validationMatrix?.audienceMode?.studentFirstKeywordGroups || []);
  const parentSignalPresent = hasAllKeywordGroups(bodyText, draftCheckContract?.validationMatrix?.audienceMode?.parentFollowupKeywordGroups || []);
  const homeSchoolSignalPresent = hasAllKeywordGroups(bodyText, draftCheckContract?.validationMatrix?.homeSchoolReminder?.keywordGroups || []);

  const parts = [];
  const existingKeys = new Set();
  const pushPart = (text) => {
    const sentence = normalizeSentence(text);
    if (!sentence) {
      return;
    }
    const normalized = normalizeForDedupe(sentence);
    if (!normalized || existingKeys.has(normalized)) {
      return;
    }
    existingKeys.add(normalized);
    parts.push(sentence);
  };

  if (shouldPatchRecap && !recapSignalPresent) {
    pushPart(buildWeeklyRecapSentence(handoffRecord));
  }

  if (shouldPatchAudience && !studentSignalPresent) {
    pushPart(buildWeeklyStudentLeadSentence(handoffRecord, currentDraft));
  }

  if (currentBody) {
    pushPart(currentBody);
  }

  if (shouldPatchPreview && !previewSignalPresent) {
    pushPart(buildWeeklyPreviewSentence(handoffRecord));
  }

  if ((shouldPatchHomeSchool && !homeSchoolSignalPresent) || (shouldPatchAudience && !parentSignalPresent)) {
    pushPart(buildWeeklyHomeSchoolReminderSentence(handoffRecord, issueTypes));
  }

  const nextBody = parts.join("\n");
  if (!nextBody || normalizeForDedupe(nextBody) === normalizeForDedupe(currentBody)) {
    return null;
  }

  const appliedIssueTypes = Array.from(issueTypes).filter((issueType) => (
    issueType === "weekly_recap_missing"
    || issueType === "pack_structure_missing"
    || issueType === "home_school_reminder_missing"
    || issueType === "audience_mode_mismatch"
    || issueType === "home_followup_missing"
    || issueType === "fire_followup_missing"
    || issueType === "food_followup_missing"
    || (issueType === "missing_required_point" && (
      linkedPointIds.has("pack.1530.5m.weekly_recap")
      || linkedPointIds.has("pack.1530.5m.next_window_preview")
      || linkedPointIds.has("shared.school_family_coordination")
    ))
  ));

  return {
    draft: {
      ...currentDraft,
      body: nextBody
    },
    appliedIssueTypes
  };
}

function buildRuntimeContractSnapshot(handoff) {
  const draftCheckContract = handoff?.expression_preferences?.draftCheckContract || null;
  const expressionSnapshot = handoff?.expression_preferences?.contractRuntimeSnapshot || null;

  return {
    draftCheckContract,
    strictImmutableKinds: draftCheckContract?.strictImmutableKinds || [],
    immutableSegments: expressionSnapshot?.immutableSegments || handoff?.locked_core?.immutableSegments || [],
    titlePolicy: draftCheckContract?.titlePolicy || expressionSnapshot?.titlePolicy || null,
    dynamicTitleSpec: draftCheckContract?.dynamicTitleSpec || expressionSnapshot?.dynamicTitleSpec || null,
    productionFinisherPolicy: expressionSnapshot?.productionFinisherPolicy
      || handoff?.expression_preferences?.productionFinisherPolicy
      || null,
    productionReadinessPolicy: expressionSnapshot?.productionReadinessPolicy
      || handoff?.expression_preferences?.productionReadinessPolicy
      || null
  };
}

function markPlanStep(plan, stepId, status, meta = {}) {
  const step = plan.find((item) => item.stepId === stepId);
  if (step) {
    step.status = status;
    Object.assign(step, meta);
  }
}

function cloneArray(value) {
  return Array.isArray(value) ? value.slice() : [];
}

function buildLockedCoreSnapshot(handoff) {
  return {
    requiredPointIds: handoff.locked_core.requiredPoints.map((item) => item.pointId),
    fixedFactIds: handoff.locked_core.fixedFacts.map((item) => item.factId),
    prohibitedClaimIds: handoff.locked_core.prohibitedClaims.map((item) => item.claimId),
    immutableSegmentIds: handoff.locked_core.immutableSegments.map((item) => item.segmentId),
    renderFrameId: handoff.locked_core.renderFrame.frameId
  };
}

function buildDynamicFactRefs(dynamicCheckedFacts = {}) {
  return [
    ...(dynamicCheckedFacts.timeFacts || []),
    ...(dynamicCheckedFacts.localRiskAlerts || [])
  ].map((item) => ({
    factId: item.timeFactId || item.factId,
    factType: item.factType,
    freshnessStatus: item.freshnessStatus
  }));
}

function normalizeGeneratedDraftSection(item) {
  if (typeof item === "string") {
    return item;
  }

  if (item && typeof item === "object") {
    const content = typeof item.content === "string" ? item.content : "";
    const kind = typeof item.kind === "string" ? item.kind : null;
    if (!content) {
      return "";
    }
    return kind
      ? { kind, content }
      : content;
  }

  return String(item || "");
}

function normalizeGeneratedDraft(modelOutput = {}) {
  const safeModelOutput = modelOutput && typeof modelOutput === "object" ? modelOutput : {};
  return {
    title: typeof safeModelOutput.title === "string" ? safeModelOutput.title : "",
    body: typeof safeModelOutput.body === "string" ? safeModelOutput.body : "",
    sections: Array.isArray(safeModelOutput.sections)
      ? safeModelOutput.sections
        .map((item) => normalizeGeneratedDraftSection(item))
        .filter((item) => {
          if (typeof item === "string") {
            return Boolean(item);
          }
          return Boolean(item?.content);
        })
      : []
  };
}

function collectSkillAdvisoryNotes(skillResults) {
  return (skillResults || [])
    .flatMap((item) => cloneArray(item?.canonicalWrites?.advisory_notes || item?.writes?.advisory_notes))
    .filter(Boolean);
}

function collectForbiddenModelFields(modelOutput) {
  return Object.keys(modelOutput || {}).filter((key) => TR_MODEL_PROTECTED_FIELDS.has(key));
}

function buildDraftCheckRequestFromHandoff({ handoffRecord, submittedDraft, draftId, draftProducer }) {
  return {
    schemaVersion: "school_safety_draft_check_contract_v0",
    request_meta: {
      requestId: handoffRecord.requestId || handoffRecord.handoff.request_meta.requestId,
      sessionId: handoffRecord.sessionId || handoffRecord.handoff.request_meta.sessionId,
      traceId: handoffRecord.traceId || handoffRecord.handoff.request_meta.traceId,
      draftId: draftId || "draft_runtime_001",
      handoffId: handoffRecord.handoffId,
      draftProducer: draftProducer || "internal_llm"
    },
    locked_core_snapshot: buildLockedCoreSnapshot(handoffRecord.handoff),
    dynamic_fact_refs: buildDynamicFactRefs(handoffRecord.handoff.dynamic_checked_facts),
    submitted_draft: submittedDraft,
    check_options: {
      checkRequiredPoints: true,
      checkFixedFacts: true,
      checkProhibitedClaims: true,
      checkImmutableSegments: true,
      checkDynamicFacts: true,
      checkWordLimit: true
    }
  };
}

function resolveTrRuntimeDependencies(dependencies = {}) {
  const packBundle = dependencies.packBundle
    || dependencies.packRegistry?.getActivePack?.()
    || null;

  return {
    packBundle,
    capabilityRegistry: dependencies.capabilityRegistry || packBundle?.capabilityRegistry || null,
    skillRuntime: dependencies.skillRuntime || packBundle?.skillRuntime || null,
    llmNodeRouter: resolveLlmNodeRouter({
      ...dependencies,
      packBundle
    })
  };
}

function buildTrustedGuardrailDecision({ phase, nodeId, routeConfig, handoffRecord, modelOutput, draftCheckResult }) {
  const observableScopes = cloneArray(TR_SKILL_OBSERVABLE_SCOPES[nodeId] || []);
  const protectedWriteSlots = cloneArray(TR_PROTECTED_WRITE_SLOTS);

  if (phase === "before_all_skills") {
    if (!handoffRecord?.handoff) {
      return {
        owner: "trusted_guardrail",
        phase,
        nodeId,
        allowed: false,
        decisionCode: "missing_handoff",
        summary: "缺少 handoff，禁止进入模型与 skill 主链。",
        observableScopes,
        protectedWriteSlots
      };
    }

    if (!routeConfig || Object.keys(routeConfig).length === 0) {
      return {
        owner: "trusted_guardrail",
        phase,
        nodeId,
        allowed: false,
        decisionCode: "missing_route_config",
        summary: "未找到统一路由配置，禁止进入模型调用。",
        observableScopes,
        protectedWriteSlots
      };
    }

    return {
      owner: "trusted_guardrail",
      phase,
      nodeId,
      allowed: true,
      decisionCode: "allowed",
      summary: "guardrail 允许进入已注册 hook 与统一路由。",
      observableScopes,
      protectedWriteSlots
    };
  }

  if (phase === "after_model") {
    const forbiddenFields = collectForbiddenModelFields(modelOutput);
    if (forbiddenFields.length > 0) {
      return {
        owner: "trusted_guardrail",
        phase,
        nodeId,
        allowed: false,
        decisionCode: "protected_field_violation",
        summary: `模型输出含受保护字段：${forbiddenFields.join("、")}。`,
        observableScopes,
        protectedWriteSlots,
        forbiddenFields
      };
    }

    const draft = normalizeGeneratedDraft(modelOutput);
    const hasRenderableText = Boolean(draft.title || draft.body || draft.sections.length > 0);
    if (!hasRenderableText) {
      return {
        owner: "trusted_guardrail",
        phase,
        nodeId,
        allowed: false,
        decisionCode: "empty_model_output",
        summary: "模型未返回可审计草稿，禁止放行。",
        observableScopes,
        protectedWriteSlots
      };
    }

    return {
      owner: "trusted_guardrail",
      phase,
      nodeId,
      allowed: true,
      decisionCode: "allowed",
      summary: "模型输出未越权，可进入 draft-check。",
      observableScopes,
      protectedWriteSlots
    };
  }

  const finalStatus = draftCheckResult?.status || "fail";
  return {
    owner: "trusted_guardrail",
    phase,
    nodeId: "trusted_guardrail_final_release",
    allowed: finalStatus === "pass",
    decisionCode: finalStatus === "pass" ? "release_allowed" : "release_blocked",
    summary: finalStatus === "pass"
      ? "最终 guardrail 允许放行。"
      : "最终 guardrail 拒绝放行，必须继续修补或人工处理。",
    protectedWriteSlots
  };
}

async function executeTrustedRuntimeNode({
  nodeId,
  payload,
  handoffRecord,
  requestMeta,
  dependencies,
  nextId,
  audit,
  plan
}) {
  const { packBundle, skillRuntime, llmNodeRouter } = resolveTrRuntimeDependencies(dependencies);
  const sessionId = requestMeta.sessionId || handoffRecord?.sessionId || handoffRecord?.handoff?.request_meta?.sessionId;
  const routeConfig = llmNodeRouter.resolveNodeConfig(nodeId);
  const beforeStepId = `${nodeId}.trusted_guardrail_before_all_skills`;
  const hookStepId = `${nodeId}.hook_executed`;
  const routeStepId = `${nodeId}.llm_routed`;
  const afterStepId = `${nodeId}.trusted_guardrail_after_model`;
  const eventLogStart = skillRuntime?.getEventLog?.().length || 0;
  const traceLogStart = skillRuntime?.getTraceLog?.().length || 0;

  const beforeDecision = buildTrustedGuardrailDecision({
    phase: "before_all_skills",
    nodeId,
    routeConfig,
    handoffRecord
  });
  markPlanStep(plan, beforeStepId, beforeDecision.allowed ? "completed" : "blocked", {
    decisionCode: beforeDecision.decisionCode
  });
  audit.events.push(
    createTrAuditEvent(
      nextId,
      sessionId,
      "trusted_guardrail",
      beforeStepId,
      "check",
      beforeDecision.allowed ? "allowed" : "blocked",
      beforeDecision.summary,
      { guardrail: beforeDecision }
    )
  );
  audit.trace.push(
    createTrAuditTrace(nextId, sessionId, beforeStepId, "trusted_guardrail", beforeDecision.summary, {
      decisionCode: beforeDecision.decisionCode
    })
  );

  if (!beforeDecision.allowed) {
    markPlanStep(plan, hookStepId, "skipped");
    markPlanStep(plan, routeStepId, "skipped");
    markPlanStep(plan, afterStepId, "skipped");
    return {
      nodeId,
      routeConfig,
      skillResults: [],
      modelOutput: null,
      guardrail: {
        before: beforeDecision,
        after: null
      }
    };
  }

  const recoveryPreparation = skillRuntime
    ? skillRuntime.prepareHookExecution(nodeId, {
        requestMeta,
        observableScopes: TR_SKILL_OBSERVABLE_SCOPES[nodeId] || [],
        protectedWriteSlots: TR_PROTECTED_WRITE_SLOTS
      })
    : { hookId: nodeId, actions: [] };

  const skillResults = skillRuntime
    ? skillRuntime.invokeHook(nodeId, payload, {
        requestMeta,
        observableScopes: TR_SKILL_OBSERVABLE_SCOPES[nodeId] || [],
        protectedWriteSlots: TR_PROTECTED_WRITE_SLOTS
      })
    : [];
  markPlanStep(plan, hookStepId, "completed", {
    activeBindings: (skillResults || []).length
  });
  audit.events.push(
    createTrAuditEvent(
      nextId,
      sessionId,
      "skill_runtime",
      hookStepId,
      "invoke",
      "completed",
      `已执行 ${nodeId} 的已注册 hook。`,
      {
        hookId: nodeId,
        recoveryPreparation,
        skillBindings: (skillResults || []).map((item) => ({
          skillCapabilityRef: item.skillCapabilityRef,
          bindingState: item.bindingState
        })),
        trustedGuardrail: skillResults?.summary?.trustedGuardrail || null,
        skillRuntimeEvents: skillRuntime?.getEventLogSince?.(eventLogStart) || [],
        skillRuntimeTrace: skillRuntime?.getTraceLogSince?.(traceLogStart) || []
      }
    )
  );
  audit.trace.push(
    createTrAuditTrace(nextId, sessionId, hookStepId, "skill_runtime", `已执行 ${nodeId} hook。`, {
      advisoryNotes: collectSkillAdvisoryNotes(skillResults),
      recoveryPreparation
    })
  );

  const nodePayload = {
    ...payload,
    advisory_notes_from_skills: collectSkillAdvisoryNotes(skillResults)
  };
  const routeResult = typeof llmNodeRouter.runNodeDetailed === "function"
    ? await llmNodeRouter.runNodeDetailed({
      nodeId,
      payload: nodePayload,
      profile: packBundle?.packProfile || packBundle?.packPolicyProfile || null
    })
    : {
      modelOutput: await llmNodeRouter.runNode({
        nodeId,
        payload: nodePayload,
        profile: packBundle?.packProfile || packBundle?.packPolicyProfile || null
      }),
      routeMeta: null
    };
  const modelOutput = routeResult?.modelOutput || null;
  const routeMeta = routeResult?.routeMeta || null;

  markPlanStep(plan, routeStepId, modelOutput ? "completed" : "blocked", {
    model: routeConfig.model || null,
    provider: routeConfig.provider || null,
    failureClass: routeMeta?.failureClass || null
  });
  audit.events.push(
    createTrAuditEvent(
      nextId,
      sessionId,
      "llm_node_router",
      routeStepId,
      "route",
      modelOutput ? "completed" : "blocked",
      modelOutput ? `${nodeId} 已经通过统一路由执行。` : `${nodeId} 统一路由未返回结果。`,
      {
        nodeId,
        routeConfig,
        routeMeta
      }
    )
  );
  audit.trace.push(
    createTrAuditTrace(nextId, sessionId, routeStepId, "llm_node_router", `${nodeId} 统一路由执行完成。`, {
      nodeId,
      model: routeConfig.model || null,
      failureClass: routeMeta?.failureClass || null
    })
  );

  const afterDecision = buildTrustedGuardrailDecision({
    phase: "after_model",
    nodeId,
    routeConfig,
    handoffRecord,
    modelOutput
  });
  markPlanStep(plan, afterStepId, afterDecision.allowed ? "completed" : "blocked", {
    decisionCode: afterDecision.decisionCode
  });
  audit.events.push(
    createTrAuditEvent(
      nextId,
      sessionId,
      "trusted_guardrail",
      afterStepId,
      "check",
      afterDecision.allowed ? "allowed" : "blocked",
      afterDecision.summary,
      { guardrail: afterDecision }
    )
  );
  audit.trace.push(
    createTrAuditTrace(nextId, sessionId, afterStepId, "trusted_guardrail", afterDecision.summary, {
      decisionCode: afterDecision.decisionCode
    })
  );

  return {
    nodeId,
    routeConfig,
    routeMeta,
    skillResults,
    modelOutput,
    guardrail: {
      before: beforeDecision,
      after: afterDecision
    }
  };
}

async function runTrustedRuntimeMainChain({
  handoffRecord,
  dependencies,
  requestMeta = {},
  draftProducer = "internal_llm",
  enableRepair = true
}) {
  const nextId = createIdFactory();
  const requestId = requestMeta.requestId || handoffRecord?.requestId || handoffRecord?.handoff?.request_meta?.requestId;
  const sessionId = requestMeta.sessionId || handoffRecord?.sessionId || handoffRecord?.handoff?.request_meta?.sessionId;
  const traceId = requestMeta.traceId || handoffRecord?.traceId || handoffRecord?.handoff?.request_meta?.traceId;
  const audit = {
    events: [],
    trace: []
  };
  const plan = createTrMainChainPlan();
  const resolved = resolveTrRuntimeDependencies(dependencies);
  const deliveryMode = getDeliveryMode(requestMeta, dependencies);
  const fullValidationMode = deliveryMode === "full_validation";
  const maxRepairRounds = fullValidationMode
    ? getEnvNumber("TR_MAX_REPAIR_ROUNDS", 3)
    : 1;
  const providerFailureLimit = fullValidationMode
    ? getEnvNumber("TR_PROVIDER_FAILURE_LIMIT", 2)
    : 1;

  markPlanStep(plan, "runtime_session_initialized", "completed", {
    sessionId,
    requestId
  });
  audit.events.push(
    createTrAuditEvent(
      nextId,
      sessionId,
      "runtime_orchestrator",
      "runtime_session_initialized",
      "set",
      "completed",
      "TR 主执行链会话已初始化。"
    )
  );
  audit.trace.push(
    createTrAuditTrace(nextId, sessionId, "runtime_session_initialized", "runtime_orchestrator", "TR 主执行链会话已初始化。", {
      requestId,
      traceId
    })
  );

  markPlanStep(plan, "pack_capability_skill_loaded", "completed", {
    packId: resolved.packBundle?.packId || null,
    skillCount: resolved.skillRuntime?.getStateSnapshot?.().length || 0
  });
  audit.events.push(
    createTrAuditEvent(
      nextId,
      sessionId,
      "runtime_orchestrator",
      "pack_capability_skill_loaded",
      "attach",
      "completed",
      "Pack、capability、skill runtime 已装载到 TR 主链。",
      {
        packId: resolved.packBundle?.packId || null,
        skillStateSnapshot: resolved.skillRuntime?.getStateSnapshot?.() || []
      }
    )
  );
  audit.trace.push(
    createTrAuditTrace(nextId, sessionId, "pack_capability_skill_loaded", "runtime_orchestrator", "Pack 与 capability 装载完成。", {
      packId: resolved.packBundle?.packId || null
    })
  );

  const firstDraftPayload = {
    request_meta: {
      requestId,
      sessionId,
      traceId,
      handoffId: handoffRecord.handoffId,
      draftProducer
    },
    locked_core: handoffRecord.handoff.locked_core,
    context_brief: handoffRecord.handoff.context_brief,
    pack_authoring_prompt: handoffRecord.handoff.pack_authoring_prompt,
    dynamic_checked_facts: handoffRecord.handoff.dynamic_checked_facts,
    expression_preferences: handoffRecord.handoff.expression_preferences,
    render_payload: handoffRecord.prepareContext?.renderPayload || null
  };

  const firstDraftExecution = await executeTrustedRuntimeNode({
    nodeId: "tr.first_draft",
    payload: firstDraftPayload,
    handoffRecord,
    requestMeta: {
      requestId,
      sessionId,
      traceId,
      draftProducer
    },
    dependencies: {
      ...dependencies,
      ...resolved
    },
    nextId,
    audit,
    plan
  });

  const firstDraft = normalizeGeneratedDraft(firstDraftExecution.modelOutput);
  if (firstDraftExecution.routeMeta?.failureClass === "provider_quota_blocked") {
    markPlanStep(plan, "draft_check_completed", "skipped", {
      reason: "external_provider_quota_blocked"
    });
    markPlanStep(plan, "tr.repair.trusted_guardrail_before_all_skills", "skipped");
    markPlanStep(plan, "tr.repair.hook_executed", "skipped");
    markPlanStep(plan, "tr.repair.llm_routed", "skipped");
    markPlanStep(plan, "tr.repair.trusted_guardrail_after_model", "skipped");

    const finalGuardrailDecision = {
      allowed: false,
      decisionCode: "external_provider_quota_blocked",
      summary: "首稿节点被外部 provider 配额阻断，当前不做内容失败判定。"
    };

    return {
      request_meta: {
        requestId,
        sessionId,
        traceId,
        handoffId: handoffRecord.handoffId
      },
      deliveryMode,
      chainPlan: plan,
      firstDraft: {
        execution: firstDraftExecution,
        draft: firstDraft,
        draftCheck: null
      },
      repair: {
        execution: null,
        draft: null,
        draftCheck: null
      },
      finalGuardrailDecision,
      deliveryCandidate: buildDeliveryCandidateCheck({
        handoff: handoffRecord.handoff,
        firstDraftExecution,
        firstDraft,
        firstDraftCheck: null,
        repairExecution: null,
        repairedDraft: null,
        repairDraftCheck: null,
        finalGuardrailDecision
      }),
      deliveryDiagnostics: {
        deliveryMode,
        finalSource: "first_draft",
        finalStatus: "provider_quota_blocked",
        pipelineComplete: false,
        repairRoundCount: 0,
        maxRepairRounds,
        repairStopReason: "provider_failure_limit_reached",
        firstDraftCheckStatus: "skipped",
        repairChecks: [],
        issueEvolution: [],
        finalIssueTypes: [],
        finalDeliveryBucket: "暂不可交付",
        deliveryDecisionSource: "provider_quota_guardrail"
      },
      audit
    };
  }
  const firstDraftCheckRequest = buildDraftCheckRequestFromHandoff({
    handoffRecord,
    submittedDraft: firstDraft,
    draftId: requestMeta.draftId || "draft_runtime_first_001",
    draftProducer
  });
  const semanticAssistProfile = dependencies.semanticAssistProfile
    || resolved.packBundle?.packProfile?.draftCheckSemanticAssist
    || null;
  const firstDraftSemanticAssistRuntime = await prefetchSemanticAssistRuntime({
    request: firstDraftCheckRequest,
    handoffRecord,
    llmNodeRouter: resolved.llmNodeRouter || null,
    semanticAssistProfile
  });
  const firstDraftCheck = runDraftCheck({
    request: firstDraftCheckRequest,
    handoffRecord,
    semanticAssistRunner: dependencies.semanticAssistRunner || firstDraftSemanticAssistRuntime.runner || null,
    semanticAssistProfile
  });

  markPlanStep(plan, "draft_check_completed", "completed", {
    status: firstDraftCheck.status,
    issueCount: firstDraftCheck.issueCount
  });
  audit.events.push(
    createTrAuditEvent(
      nextId,
      sessionId,
      "draft_checker",
      "draft_check_completed",
      "check",
      firstDraftCheck.status,
      `draft-check 已完成，结果为 ${firstDraftCheck.status}。`,
      {
        issueCount: firstDraftCheck.issueCount
      }
    )
  );
  audit.trace.push(
    createTrAuditTrace(nextId, sessionId, "draft_check_completed", "draft_checker", `draft-check 结果：${firstDraftCheck.status}。`, {
      issueCount: firstDraftCheck.issueCount
    })
  );

  let repairExecution = null;
  let repairedDraft = null;
  let repairDraftCheck = null;
  const repairRounds = [];
  let productionFinisherSummary = null;
  let localPatchSummary = null;
  let repairStopReason = firstDraftCheck.status === "pass"
    ? "passed"
    : (enableRepair ? "not_started" : "repair_disabled");
  let providerFailureCount = isProviderFailureExecution(firstDraftExecution) ? 1 : 0;
  let currentDraft = firstDraft;
  let currentCheck = firstDraftCheck;

  if (shouldApplyProductionFinisher({
    handoffRecord,
    currentDraft,
    currentCheck
  })) {
    const productionFinisherResult = tryApplyProductionFinisher({
      handoffRecord,
      currentDraft,
      currentCheck
    });

    if (productionFinisherResult) {
      const finisherDraftCheckRequest = buildDraftCheckRequestFromHandoff({
        handoffRecord,
        submittedDraft: productionFinisherResult.draft,
        draftId: "draft_runtime_production_finisher_001",
        draftProducer: "internal_production_finisher"
      });
      const finisherDraftCheck = runDraftCheck({
        request: finisherDraftCheckRequest,
        handoffRecord,
        semanticAssistRunner: dependencies.semanticAssistRunner || firstDraftSemanticAssistRuntime.runner || null,
        semanticAssistProfile
      });

      productionFinisherSummary = {
        applied: true,
        appliedIssueTypes: productionFinisherResult.appliedIssueTypes,
        status: finisherDraftCheck.status,
        packKind: productionFinisherResult.packKind,
        scenario: productionFinisherResult.scenario,
        diagnostics: productionFinisherResult.diagnostics || null
      };

      currentDraft = productionFinisherResult.draft;
      currentCheck = finisherDraftCheck;
      repairStopReason = currentCheck.status === "pass"
        ? "passed"
        : repairStopReason;

      if (finisherDraftCheck.status === "pass") {
        repairExecution = buildSyntheticExecution("tr.production_finisher", productionFinisherResult.draft, {
          productionFinisherApplied: true,
          productionFinisherIssueTypes: productionFinisherResult.appliedIssueTypes,
          ...(productionFinisherResult.diagnostics || {})
        });
        repairedDraft = productionFinisherResult.draft;
        repairDraftCheck = finisherDraftCheck;
      }
    }
  }

  if (currentCheck.status !== "pass" && enableRepair) {
    const localPatchResult = tryApplyWeeklyStructuredLocalPatch({
      handoffRecord,
      currentDraft,
      currentCheck
    });

    if (localPatchResult) {
      const localPatchDraftCheckRequest = buildDraftCheckRequestFromHandoff({
        handoffRecord,
        submittedDraft: localPatchResult.draft,
        draftId: "draft_runtime_local_patch_001",
        draftProducer: "internal_local_patch"
      });
      const localPatchDraftCheck = runDraftCheck({
        request: localPatchDraftCheckRequest,
        handoffRecord,
        semanticAssistRunner: dependencies.semanticAssistRunner || firstDraftSemanticAssistRuntime.runner || null,
        semanticAssistProfile
      });

      localPatchSummary = {
        applied: true,
        appliedIssueTypes: localPatchResult.appliedIssueTypes,
        status: localPatchDraftCheck.status
      };

      currentDraft = localPatchResult.draft;
      currentCheck = localPatchDraftCheck;

      if (localPatchDraftCheck.status === "pass") {
        repairExecution = buildLocalPatchExecution(localPatchResult.draft, localPatchResult.appliedIssueTypes);
        repairedDraft = localPatchResult.draft;
        repairDraftCheck = localPatchDraftCheck;
        repairRounds.push({
          round: 1,
          source: "local_patch",
          execution: repairExecution,
          repairedDraft,
          checkResult: repairDraftCheck,
          issueTypes: normalizeIssueTypes(repairDraftCheck),
          providerFailure: false,
          draftDelta: measureDraftDelta(firstDraft, repairedDraft)
        });
        repairStopReason = "passed";
        markPlanStep(plan, "tr.repair.trusted_guardrail_before_all_skills", "skipped", {
          reason: "local_patch_satisfied"
        });
        markPlanStep(plan, "tr.repair.hook_executed", "skipped", {
          reason: "local_patch_satisfied"
        });
        markPlanStep(plan, "tr.repair.llm_routed", "skipped", {
          reason: "local_patch_satisfied"
        });
        markPlanStep(plan, "tr.repair.trusted_guardrail_after_model", "skipped", {
          reason: "local_patch_satisfied"
        });
      }
    }
  }

  if (currentCheck.status !== "pass" && enableRepair && currentCheck.repairInstruction) {
    for (let round = 1; round <= maxRepairRounds; round += 1) {
      if (isUnrepairablePolicyViolation(currentCheck)) {
        repairStopReason = "unrepairable_policy_violation";
        break;
      }

      const repairPayload = {
        request_meta: {
          requestId,
          sessionId,
          traceId,
          handoffId: handoffRecord.handoffId,
          draftProducer: "internal_llm_repair",
          deliveryMode,
          repairRound: round
        },
        submitted_draft: currentDraft,
        repair_instruction: currentCheck.repairInstruction,
        locked_core: handoffRecord.handoff.locked_core,
        context_brief: handoffRecord.handoff.context_brief,
        pack_authoring_prompt: handoffRecord.handoff.pack_authoring_prompt,
        dynamic_checked_facts: handoffRecord.handoff.dynamic_checked_facts,
        expression_preferences: handoffRecord.handoff.expression_preferences,
        render_payload: handoffRecord.prepareContext?.renderPayload || null
      };

      const currentRepairExecution = await executeTrustedRuntimeNode({
        nodeId: "tr.repair",
        payload: repairPayload,
        handoffRecord,
        requestMeta: {
          requestId,
          sessionId,
          traceId,
          draftProducer: "internal_llm_repair",
          deliveryMode,
          repairRound: round
        },
        dependencies: {
          ...dependencies,
          ...resolved
        },
        nextId,
        audit,
        plan
      });

      const currentRepairedDraft = normalizeGeneratedDraft(currentRepairExecution.modelOutput);
      const repairDraftCheckRequest = buildDraftCheckRequestFromHandoff({
        handoffRecord,
        submittedDraft: currentRepairedDraft,
        draftId: `draft_runtime_repair_${String(round).padStart(3, "0")}`,
        draftProducer: "internal_llm_repair"
      });
      const repairSemanticAssistRuntime = await prefetchSemanticAssistRuntime({
        request: repairDraftCheckRequest,
        handoffRecord,
        llmNodeRouter: resolved.llmNodeRouter || null,
        semanticAssistProfile
      });
      const currentRepairDraftCheck = runDraftCheck({
        request: repairDraftCheckRequest,
        handoffRecord,
        semanticAssistRunner: dependencies.semanticAssistRunner || repairSemanticAssistRuntime.runner || null,
        semanticAssistProfile
      });

      const roundRecord = {
        round,
        source: "repair",
        execution: currentRepairExecution,
        repairedDraft: currentRepairedDraft,
        checkResult: currentRepairDraftCheck,
        issueTypes: normalizeIssueTypes(currentRepairDraftCheck),
        providerFailure: isProviderFailureExecution(currentRepairExecution),
        draftDelta: measureDraftDelta(currentDraft, currentRepairedDraft)
      };
      repairRounds.push(roundRecord);

      repairExecution = currentRepairExecution;
      repairedDraft = currentRepairedDraft;
      repairDraftCheck = currentRepairDraftCheck;

      if (roundRecord.providerFailure) {
        providerFailureCount += 1;
      }

      if (currentRepairDraftCheck.status === "pass") {
        repairStopReason = "passed";
        currentCheck = currentRepairDraftCheck;
        currentDraft = currentRepairedDraft;
        break;
      }

      if (providerFailureCount >= providerFailureLimit) {
        repairStopReason = "provider_failure_limit_reached";
        currentCheck = currentRepairDraftCheck;
        currentDraft = currentRepairedDraft;
        break;
      }

      const previousRound = repairRounds.length >= 2 ? repairRounds[repairRounds.length - 2] : null;
      if (shouldTreatAsRepairLoop(previousRound, roundRecord)) {
        repairStopReason = "repair_loop_detected";
        currentCheck = currentRepairDraftCheck;
        currentDraft = currentRepairedDraft;
        break;
      }

      if (round >= maxRepairRounds) {
        repairStopReason = "max_repair_rounds_reached";
        currentCheck = currentRepairDraftCheck;
        currentDraft = currentRepairedDraft;
        break;
      }

      currentCheck = currentRepairDraftCheck;
      currentDraft = currentRepairedDraft;
      if (!currentCheck.repairInstruction) {
        repairStopReason = "max_repair_rounds_reached";
        break;
      }
    }
  } else {
    markPlanStep(plan, "tr.repair.trusted_guardrail_before_all_skills", "skipped");
    markPlanStep(plan, "tr.repair.hook_executed", "skipped");
    markPlanStep(plan, "tr.repair.llm_routed", "skipped");
    markPlanStep(plan, "tr.repair.trusted_guardrail_after_model", "skipped");
    if (currentCheck.status !== "pass") {
      repairStopReason = enableRepair && !currentCheck.repairInstruction
        ? "unrepairable_policy_violation"
        : "repair_disabled";
    }
  }

  const finalDraftCheck = repairDraftCheck || firstDraftCheck;
  const finalGuardrailDecision = buildTrustedGuardrailDecision({
    phase: "final_release",
    draftCheckResult: finalDraftCheck
  });

  markPlanStep(plan, "trusted_guardrail_final_release", finalGuardrailDecision.allowed ? "completed" : "blocked", {
    decisionCode: finalGuardrailDecision.decisionCode
  });
  audit.events.push(
    createTrAuditEvent(
      nextId,
      sessionId,
      "trusted_guardrail",
      "trusted_guardrail_final_release",
      "decide",
      finalGuardrailDecision.allowed ? "allowed" : "blocked",
      finalGuardrailDecision.summary,
      { guardrail: finalGuardrailDecision }
    )
  );
  audit.trace.push(
    createTrAuditTrace(nextId, sessionId, "trusted_guardrail_final_release", "trusted_guardrail", finalGuardrailDecision.summary, {
      decisionCode: finalGuardrailDecision.decisionCode
    })
  );

  const finalDeliveryCandidate = buildDeliveryCandidateCheck({
    handoff: handoffRecord.handoff,
    firstDraftExecution,
    firstDraft,
    firstDraftCheck,
    repairExecution,
    repairedDraft,
    repairDraftCheck,
    finalGuardrailDecision
  });
  const deliveryDiagnostics = {
    deliveryMode,
    finalSource: repairDraftCheck
      ? (repairExecution?.routeMeta?.productionFinisherApplied
        ? "production_finisher"
        : (repairExecution?.routeMeta?.localPatchApplied ? "local_patch" : "repair"))
      : "first_draft",
    finalStatus: finalGuardrailDecision.allowed ? "passed" : repairStopReason,
    pipelineComplete: finalGuardrailDecision.allowed || fullValidationMode,
    repairRoundCount: repairRounds.length,
    maxRepairRounds,
    repairStopReason,
    repairSkipDiagnostic: buildRepairSkipDiagnostic({
      checkResult: firstDraftCheck,
      enableRepair,
      repairRoundCount: repairRounds.length,
      repairStopReason
    }),
    firstDraftCheckStatus: firstDraftCheck.status,
    productionFinisherApplied: Boolean(productionFinisherSummary?.applied),
    productionFinisherTypes: productionFinisherSummary?.appliedIssueTypes || [],
    postFinisherDraftCheckStatus: productionFinisherSummary?.status || null,
    productionFinisherAudienceDriftDetected: Boolean(productionFinisherSummary?.diagnostics?.productionFinisherAudienceDriftDetected),
    productionFinisherInputAudienceMode: productionFinisherSummary?.diagnostics?.productionFinisherInputAudienceMode || null,
    productionFinisherOutputAudienceMode: productionFinisherSummary?.diagnostics?.productionFinisherOutputAudienceMode || null,
    finisherOverNormalizedDetected: Boolean(productionFinisherSummary?.diagnostics?.finisherOverNormalizedDetected),
    productionReadinessIssues: (repairDraftCheck || currentCheck || firstDraftCheck)?.issues
      ?.filter((item) => [
        "title_format_invalid",
        "dismissal_content_too_thin",
        "opening_missing",
        "scenario_background_missing",
        "action_points_underdeveloped",
        "safety_closure_missing",
        "grade_expression_weak",
        "parent_group_tone_weak",
        "action_point_limit_exceeded"
      ].includes(item.issueType))
      .map((item) => item.issueType) || [],
    productionReadyAfterFinisher: Boolean(repairDraftCheck?.status === "pass"
      && repairExecution?.routeMeta?.productionFinisherApplied
      && finalDeliveryCandidate?.productionReady),
    localPatchSummary,
    repairChecks: repairRounds.map((round) => buildRepairCheckSummary(round)),
    issueEvolution: [
      {
        round: 0,
        source: "first_draft",
        status: firstDraftCheck.status,
        issueTypes: normalizeIssueTypes(firstDraftCheck),
        issueCount: firstDraftCheck.issueCount || 0
      },
      ...repairRounds.map((round) => ({
        round: round.round,
        source: round.source || "repair",
        status: round.checkResult.status,
        issueTypes: round.issueTypes,
        issueCount: round.checkResult.issueCount || 0,
        draftDelta: round.draftDelta
      }))
    ],
    finalIssueTypes: normalizeIssueTypes(finalDraftCheck),
    finalDeliveryBucket: finalDeliveryCandidate.deliveryBucket || "暂不可交付",
    runtimeContractSnapshot: buildRuntimeContractSnapshot(handoffRecord.handoff),
    deliveryDecisionSource: finalGuardrailDecision.allowed
      ? "final_draft_check_passed"
      : repairStopReason
  };

  return {
    request_meta: {
      requestId,
      sessionId,
      traceId,
      handoffId: handoffRecord.handoffId
    },
    deliveryMode,
    chainPlan: plan,
    firstDraft: {
      execution: firstDraftExecution,
      draft: firstDraft,
      draftCheck: firstDraftCheck
    },
    repair: {
      execution: repairExecution,
      draft: repairedDraft,
      draftCheck: repairDraftCheck
    },
    finalGuardrailDecision,
    deliveryCandidate: finalDeliveryCandidate,
    deliveryDiagnostics,
    audit
  };
}

async function prepareSession(request, dependencies) {
  const nextId = createIdFactory();
  const session = buildSession(request, nextId);
  const events = [];

  const initializedEvent = createEvent(
    nextId,
    session.sessionId,
    "session_builder",
    "session_initialized",
    "kernel",
    "kernel",
    "set",
    "会话初始化完成。",
    []
  );
  session.kernel.trace.lastEventId = initializedEvent.eventId;
  events.push(initializedEvent);

  const supportedScenarios = getSupportedScenarios();
  if (supportedScenarios.size > 0 && !supportedScenarios.has(session.extension.scenario.primary)) {
    session.kernel.processingStage = "blocked";
    session.kernel.status = "blocked";
    session.kernel.outputReadiness.blockingReasonCodes.push("unsupported_scenario");
    session.kernel.ownership.lastMutatedBy = "runtime_orchestrator";

    const blockedEvent = createEvent(
      nextId,
      session.sessionId,
      "runtime_orchestrator",
      "status_changed",
      "kernel",
      "kernel.status",
      "mark_blocked",
      "当前场景未进入 v0 最小支持范围。",
      []
    );
    session.kernel.trace.lastEventId = blockedEvent.eventId;
    events.push(blockedEvent);

    return {
      response: {
        schemaVersion: RESPONSE_SCHEMA_VERSION,
        requestId: request.requestId,
        sessionId: session.sessionId,
        status: "blocked",
        kernelSummary: {
          processingStage: session.kernel.processingStage,
          ruleDecision: session.kernel.ruleDecisionSummary.overallState,
          factDecision: session.kernel.factDecisionSummary.overallState
        },
        clarification: session.clarification,
        renderPayload: null,
        timeFacts: [],
        llmHandoff: null,
        llmHandoffId: null,
        traceSummary: {
          lastEventId: blockedEvent.eventId,
          sourceTraceRefs: []
        },
        errors: [
          {
            code: "unsupported_scenario",
            source: "runtime_orchestrator",
            message: `当前激活 Pack 不支持场景 ${session.extension.scenario.primary}。`
          }
        ]
      },
      debug: {
        kernel: session.kernel,
        extension: session.extension,
        deltaLog: {
          schemaVersion: "session_delta_log_v0",
          sessionId: session.sessionId,
          events
        }
      }
    };
  }

  session.kernel.processingStage = "rule_resolving";
  session.kernel.ownership.lastMutatedBy = "runtime_orchestrator";
  session.extension.policyContext.legacyLocalityRuntimeStatus = buildRetiredLocalityRuntimeStatus();
  session.extension.policyContext.cityContext = null;
  session.extension.policyContext.districtContext = null;

  const ruleResolution = resolveRules({
    sessionId: session.sessionId,
    extension: session.extension,
    ruleLibrary: dependencies.ruleLibrary,
    nextId
  });

  session.extension.policyContext.applicableRuleSetIds = ruleResolution.ruleSetId ? [ruleResolution.ruleSetId] : [];
  session.extension.policyContext.factQueryPlan = ruleResolution.output.factQueryPlan;
  session.extension.policyContext.pendingFactBoundOverlays = ruleResolution.output.pendingFactBoundOverlays;
  session.kernel.ruleDecisionSummary = ruleResolution.output.summary;
  session.kernel.ownership.lastMutatedBy = "rule_resolver";

  const ruleEvent = createEvent(
    nextId,
    session.sessionId,
    "rule_resolver",
    "rule_resolved",
    "extension",
    "extension.policyContext",
    "replace",
    "静态规则与动态 trigger 结果已写入 policyContext。",
    ruleResolution.output.ruleHits.map((item) => item.traceRef)
  );
  session.kernel.trace.lastEventId = ruleEvent.eventId;
  events.push(ruleEvent);

  session.kernel.processingStage = "fact_resolving";
  session.kernel.ownership.lastMutatedBy = "runtime_orchestrator";

  const factResolution = await resolveFacts({
    sessionId: session.sessionId,
    extension: session.extension,
    factSource: dependencies.factSource,
    timeFactSource: dependencies.timeFactSource,
    dynamicFactPack: dependencies.dynamicFactPack,
    dynamicFactDetector: dependencies.dynamicFactDetector,
    timeFactNetworkVerifier: dependencies.timeFactNetworkVerifier,
    factQueryPlan: ruleResolution.output.factQueryPlan,
    nextId
  });

  session.extension.factContext.factBindings = factResolution.output.factBindings;
  session.extension.factContext.missingFacts = factResolution.output.missingFacts;
  session.extension.factContext.sourceRefs = factResolution.output.factBindings.map((item) => item.sourceRef);
  session.extension.factContext.timeFacts = factResolution.output.timeFacts;
  session.extension.factContext.cityFactContext = factResolution.output.cityFactContext || null;
  session.extension.factContext.districtFactContext = factResolution.output.districtFactContext || null;
  session.kernel.factDecisionSummary = factResolution.output.summary;
  session.kernel.ownership.lastMutatedBy = "fact_resolver";

  const factEvent = createEvent(
    nextId,
    session.sessionId,
    "fact_resolver",
    "fact_bound",
    "extension",
    "extension.factContext",
    "replace",
    "事实绑定结果已写入 factContext。",
    [
      ...factResolution.output.factBindings.map((item) => item.traceRef),
      ...(factResolution.output.timeFacts || []).map((item) => item.traceRef)
    ]
  );
  session.kernel.trace.lastEventId = factEvent.eventId;
  events.push(factEvent);

  const factBoundOverlayResolution = applyFactBoundOverlays({
    sessionId: session.sessionId,
    extension: session.extension,
    pendingFactBoundOverlays: ruleResolution.output.pendingFactBoundOverlays,
    factOutput: factResolution.output,
    nextId,
    priorOverallState: ruleResolution.output.summary.overallState
  });
  const mergedRuleOutput = mergeRuleOutputs(ruleResolution.output, factBoundOverlayResolution.output);
  const effectiveRuleOutput = {
    ...mergedRuleOutput,
    requiredPoints: convergePackRuntimeRequiredPoints(
      mergedRuleOutput.requiredPoints,
      mergedRuleOutput.packRuntime,
      session.extension.scenario.primary
    )
  };

  session.extension.policyContext.requiredPoints = effectiveRuleOutput.requiredPoints;
  session.extension.policyContext.prohibitedClaims = effectiveRuleOutput.prohibitedClaims;
  session.extension.policyContext.clarificationNeeds = effectiveRuleOutput.clarificationNeeds;
  session.extension.policyContext.activatedFactBoundOverlays = effectiveRuleOutput.activatedFactBoundOverlays;
  session.extension.policyContext.packRuntime = effectiveRuleOutput.packRuntime;
  session.kernel.ruleDecisionSummary = effectiveRuleOutput.summary;

  const overlayEvent = createEvent(
    nextId,
    session.sessionId,
    "rule_resolver",
    "fact_bound_overlays_evaluated",
    "extension",
    "extension.policyContext",
    "merge",
    "fact-bound overlays 已在事实绑定后完成判定。",
    factBoundOverlayResolution.output.ruleHits.map((item) => item.traceRef)
  );
  session.kernel.trace.lastEventId = overlayEvent.eventId;
  events.push(overlayEvent);

  const combinedClarificationItems = [
    ...(session.clarification?.items || []),
    ...effectiveRuleOutput.clarificationNeeds,
    ...factResolution.output.clarificationNeeds
  ];
  const uniqueClarifications = Array.from(new Map(combinedClarificationItems.map((item) => [item.fieldKey, item])).values());
  const hasBlockingClarification = uniqueClarifications.some((item) => item.blocking);
  const clarification = createClarification(session.sessionId, uniqueClarifications);

  const renderResolution = resolveTemplate({
    sessionId: session.sessionId,
    extension: session.extension,
    ruleOutput: effectiveRuleOutput,
    factOutput: factResolution.output,
    nextId,
    clarificationOpen: hasBlockingClarification
  });

  let status = "ready";
  let processingStage = "render_ready";
  let renderPayload = renderResolution.output.renderable ? renderResolution.output : null;
  let errors = mapBlockingErrors(effectiveRuleOutput, factResolution.output);

  if (hasBlockingClarification) {
    status = "needs_clarification";
    processingStage = "clarifying";
    renderPayload = null;
    errors = [];
  } else if (errors.length > 0) {
    status = "blocked";
    processingStage = "blocked";
    renderPayload = null;
  } else if (!renderResolution.output.renderable) {
    status = "blocked";
    processingStage = "blocked";
    renderPayload = null;
    errors.push({
      code: "render_not_ready",
      source: "template_resolver",
      message: "渲染载荷未达到可输出状态。"
    });
  }

  session.kernel.processingStage = processingStage;
  session.kernel.status = status === "ready" ? "ready" : status;
  session.kernel.outputReadiness.canRender = Boolean(renderPayload);
  session.kernel.outputReadiness.blockingReasonCodes = [
    ...new Set([
      ...session.extension.factContext.missingFacts.filter((item) => item.blocking).map((item) => item.reasonCode),
      ...errors.map((item) => item.code),
      ...uniqueClarifications.filter((item) => item.blocking).map((item) => item.reasonCode)
    ])
  ];
  session.kernel.ownership.lastMutatedBy = "runtime_orchestrator";
  session.kernel.trace.updatedAt = new Date().toISOString();

  const renderEvent = createEvent(
    nextId,
    session.sessionId,
    "template_resolver",
    "render_prepared",
    "renderPayload",
    "renderPayload",
    renderPayload ? "mark_ready" : "mark_blocked",
    renderPayload ? "最小渲染载荷已装配。" : "渲染载荷未输出。",
    renderResolution.output.sections.flatMap((item) => item.traceRefs)
  );
  session.kernel.trace.lastEventId = renderEvent.eventId;
  events.push(renderEvent);

  const traceRefs = collectTraceRefs(effectiveRuleOutput, factResolution.output, renderResolution.output, events);
  let llmHandoff = null;
  let llmHandoffId = null;

  if (status === "ready" && renderPayload) {
    llmHandoffId = buildId("handoff");
    llmHandoff = buildLlmHandoff({
      request: session.normalizedRequest,
      kernel: session.kernel,
      extension: session.extension,
      renderPayload,
      traceRefs,
      timeFacts: factResolution.output.timeFacts,
      factBindings: factResolution.output.factBindings,
      timeFactSource: dependencies.timeFactSource,
      dynamicFactPack: dependencies.dynamicFactPack
    });

    dependencies.sessionStore.saveHandoff({
      handoffId: llmHandoffId,
      sessionId: session.sessionId,
      requestId: request.requestId,
      traceId: llmHandoff.request_meta.traceId,
      handoff: llmHandoff,
      prepareContext: {
        timeFacts: factResolution.output.timeFacts,
        renderPayload
      }
    });
  }

  return {
    response: {
      schemaVersion: RESPONSE_SCHEMA_VERSION,
      requestId: request.requestId,
      sessionId: session.sessionId,
      status,
      kernelSummary: {
        processingStage: session.kernel.processingStage,
        ruleDecision: session.kernel.ruleDecisionSummary.overallState,
        factDecision: session.kernel.factDecisionSummary.overallState
      },
      clarification: status === "needs_clarification" ? clarification : null,
      renderPayload,
      timeFacts: factResolution.output.timeFacts,
      llmHandoff,
      llmHandoffId,
      traceSummary: {
        lastEventId: session.kernel.trace.lastEventId,
        sourceTraceRefs: traceRefs
      },
      errors
    },
    debug: {
      kernel: session.kernel,
      extension: session.extension,
      deltaLog: {
        schemaVersion: "session_delta_log_v0",
        sessionId: session.sessionId,
        events
      },
      contracts: {
        ruleExecutionInput: ruleResolution.input,
        ruleExecutionOutput: effectiveRuleOutput,
        factBindingInput: factResolution.input,
        factBindingOutput: factResolution.output,
        renderPayloadInput: renderResolution.input,
        renderPayloadOutput: renderResolution.output,
        llmHandoff
      },
      llmHandoff
    }
  };
}

module.exports = {
  prepareSession,
  TR_SKILL_OBSERVABLE_SCOPES,
  TR_PROTECTED_WRITE_SLOTS,
  buildRetiredLocalityRuntimeStatus,
  buildRepairSkipDiagnostic,
  buildDraftCheckRequestFromHandoff,
  runTrustedRuntimeMainChain
};
