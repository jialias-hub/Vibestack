"use strict";

function getWordCount(text) {
  return String(text || "").replace(/\s+/g, "").length;
}

function normalizeDraftSectionText(section) {
  if (typeof section === "string") {
    return section;
  }

  if (section && typeof section === "object") {
    return typeof section.content === "string" ? section.content : "";
  }

  return "";
}

function normalizeDraftText(draft) {
  return [
    draft?.title || "",
    draft?.body || "",
    ...(draft?.sections || []).map((section) => normalizeDraftSectionText(section))
  ].join("\n");
}

function getPackKind(handoff) {
  return handoff?.locked_core?.renderFrame?.ruleRuntimeMeta?.packRuntime?.packKind || null;
}

function getLengthStatus(lengthPolicy, totalCount) {
  const targetRange = Array.isArray(lengthPolicy?.targetRange) ? lengthPolicy.targetRange : [];
  const softCeiling = Number.isFinite(lengthPolicy?.softCeiling) ? lengthPolicy.softCeiling : null;
  const hardCeiling = Number.isFinite(lengthPolicy?.hardCeiling) ? lengthPolicy.hardCeiling : null;

  if (targetRange.length === 2 && totalCount < targetRange[0]) {
    return "below_target_range";
  }
  if (hardCeiling !== null && totalCount > hardCeiling) {
    return "hard_blocked";
  }
  if (softCeiling !== null && totalCount > softCeiling) {
    return "soft_overlimit";
  }
  if (targetRange.length === 2) {
    return "in_target_range";
  }
  return "unknown";
}

function buildDeliveryCandidateCheck({
  handoff,
  firstDraftExecution,
  firstDraft,
  firstDraftCheck,
  repairExecution,
  repairedDraft,
  repairDraftCheck,
  finalGuardrailDecision
}) {
  const routeMeta = firstDraftExecution?.routeMeta || null;
  const packKind = getPackKind(handoff);
  const quotaBlocked = routeMeta?.failureClass === "provider_quota_blocked";
  const finalDraft = repairDraftCheck ? repairedDraft : firstDraft;
  const finalCheck = repairDraftCheck || firstDraftCheck;
  const finalIssues = finalCheck?.issues || [];
  const issueTypes = new Set(finalIssues.map((item) => item.issueType));
  const structureBlockingIssueTypes = new Set([
    "pack_structure_missing",
    "packkind_scene_mismatch",
    "dismissal_topic_overexpanded",
    "action_point_limit_exceeded",
    "weekly_recap_missing",
    "home_school_reminder_missing",
    "holiday_required_module_missing",
    "weather_role_mismatch",
    "locality_expression_overclaim",
    "audience_mode_mismatch",
    "tone_fit_missing"
  ]);
  const finalText = normalizeDraftText(finalDraft);
  const totalCount = getWordCount(finalText);
  const lengthPolicy = handoff?.expression_preferences?.lengthPolicy || null;
  const productionReadinessPolicy = handoff?.expression_preferences?.contractRuntimeSnapshot?.productionReadinessPolicy
    || handoff?.expression_preferences?.productionReadinessPolicy
    || null;
  const lengthStatus = getLengthStatus(lengthPolicy, totalCount);

  if (quotaBlocked) {
    return {
      candidateStatus: "external_dependency_blocked",
      blockerClass: "provider_quota",
      firstDraftNonEmpty: false,
      structureEstablished: null,
      requiredPointsHit: null,
      teacherGroupStyle: null,
      lengthStatus: "unevaluable",
      totalCount: 0,
      watchItems: [
        "provider_quota_blocked"
      ]
    };
  }

  const styleIssueTypes = ["official_tone_detected", "template_label_tone_detected"];
  const teacherGroupStyle = !styleIssueTypes.some((type) => issueTypes.has(type));
  const structureEstablished = !Array.from(structureBlockingIssueTypes).some((type) => issueTypes.has(type));
  const requiredPointsHit = !issueTypes.has("missing_required_point");
  const firstDraftNonEmpty = getWordCount(normalizeDraftText(firstDraft)) > 0;
  const watchItems = [];
  const productionReadyBlockingIssueTypes = new Set(
    Array.isArray(productionReadinessPolicy?.blockingIssueTypes)
      ? productionReadinessPolicy.blockingIssueTypes
      : [
          "missing_required_point",
          "traffic_action_missing",
          "dismissal_title_format_missing",
          "title_format_invalid",
          "opening_missing",
          "scenario_background_missing",
          "action_points_underdeveloped",
          "safety_closure_missing",
          "dismissal_content_too_thin",
          "dismissal_forbidden_pattern_detected",
          "dismissal_topic_overexpanded",
          "action_point_limit_exceeded",
          "audience_mode_mismatch",
          "tone_fit_missing",
          "grade_expression_weak",
          "parent_group_tone_weak",
          "official_tone_detected",
          "template_label_tone_detected",
          "channel_soft_overlimit",
          "channel_overlimit",
          "prohibited_claim",
          "immutable_segment_changed",
          "dismissal_strict_immutable_changed"
        ]
  );

  if (lengthStatus === "below_target_range") {
    watchItems.push("length_below_target_range");
  }
  if (issueTypes.has("channel_soft_overlimit")) {
    watchItems.push("channel_soft_overlimit");
  }

  const pureLengthWarning = Boolean(finalGuardrailDecision?.allowed)
    && watchItems.length === 1
    && watchItems[0] === "length_below_target_range"
    && firstDraftNonEmpty
    && structureEstablished
    && requiredPointsHit
    && teacherGroupStyle;
  const productionReady = Boolean(finalGuardrailDecision?.allowed)
    && packKind === "dismissal_1m"
    && lengthStatus === "in_target_range"
    && !Array.from(productionReadyBlockingIssueTypes).some((type) => issueTypes.has(type))
    && structureEstablished
    && requiredPointsHit
    && teacherGroupStyle;
  const deliveryBucket = !finalGuardrailDecision?.allowed
    ? "暂不可交付"
    : "受控交付";
  const deliveryBucketCode = !finalGuardrailDecision?.allowed
    ? "not_ready"
    : "controlled_delivery";
  const deliveryTier = !finalGuardrailDecision?.allowed
    ? "not_ready"
    : (productionReady ? "production_ready" : "controlled_delivery");

  return {
    candidateStatus: !finalGuardrailDecision?.allowed
      ? "content_blocked"
      : (pureLengthWarning ? "allowed_with_length_warning" : "delivery_test_candidate"),
    blockerClass: finalGuardrailDecision?.allowed ? null : "content_gate",
    deliveryReadiness: !finalGuardrailDecision?.allowed
      ? "content_blocked"
      : (pureLengthWarning ? "allowed_with_length_warning" : "delivery_test_candidate"),
    firstDraftNonEmpty,
    structureEstablished,
    requiredPointsHit,
    teacherGroupStyle,
    lengthStatus,
    totalCount,
    watchItems,
    deliveryBucket,
    deliveryBucketCode,
    deliveryTier,
    productionReady,
    deliveryTierExplanation: !finalGuardrailDecision?.allowed
      ? "当前内容仍未通过基础合同，暂不进入生产级分层。"
      : (productionReady
        ? "当前内容已达到 dismissal_1m 的生产级直接发布条件。"
        : "当前内容可作为受控交付候选，但表达密度或发布结构仍未达到生产级。"),
    deliveryBucketExplanation: !finalGuardrailDecision?.allowed
      ? "内容门或外部依赖未通过，当前仍属于暂不可交付。"
      : (pureLengthWarning
        ? "内容完整，仅长度低于目标区间，按受控交付处理。"
        : "内容与结构已满足当前交付检查面，按受控交付处理。")
  };
}

module.exports = {
  buildDeliveryCandidateCheck
};
