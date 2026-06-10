"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { buildEntryMaturityPolicy } = require("../modules/dkb/product/entry-maturity-policy");

test("task123 高权威清晰事实可直接判成 compiled_ready", () => {
  const policy = buildEntryMaturityPolicy({
    candidateType: "fact",
    authorityLevel: "A",
    reviewLane: "ready_for_pde_review",
    evidenceStatus: "sufficient_for_review",
    scopeStatus: "scope_clear",
    conflictStatus: "none",
    candidateStructure: {
      hasExplicitScope: true,
      hasStructuredBoundary: true
    }
  });

  assert.equal(policy.dpfEligibility, "eligible_after_pde_review");
  assert.equal(policy.lifecycleState, "compiled_candidate");
  assert.equal(policy.promotionClass, "compiled_ready");
  assert.equal(policy.eligibleForDpf, true);
  assert.equal(policy.nextStageHint, "dpf_candidate_compilation");
  assert.equal(policy.autonomousSuitability, "autonomous_ready");
  assert.ok(policy.explanationCodes.includes("high_authority_fact_ready"));
  assert.ok(["high", "medium"].includes(policy.maturityBand));
});

test("task123 低权威规则即便完成补证也只能先到 verified_ready", () => {
  const policy = buildEntryMaturityPolicy({
    candidateType: "rule",
    authorityLevel: "C",
    ruleStrength: "conditional_rule_candidate",
    reviewLane: "ready_for_pde_review",
    evidenceStatus: "sufficient_for_review",
    scopeStatus: "scope_clear",
    conflictStatus: "none",
    candidateStructure: {
      hasExplicitScope: true,
      hasStructuredBoundary: true
    },
    governanceResolution: {
      evidenceResolution: "verified_with_public_evidence",
      conflictResolution: "false_conflict",
      requiresHumanDecision: false
    }
  });

  assert.equal(policy.dpfEligibility, "eligible_after_human_approval");
  assert.equal(policy.lifecycleState, "verified_candidate");
  assert.equal(policy.promotionClass, "verified_ready");
  assert.equal(policy.eligibleForPde, true);
  assert.equal(policy.eligibleForDpf, false);
  assert.equal(policy.nextStageHint, "pde_review");
  assert.ok(policy.explanationCodes.includes("governance_verified_evidence"));
});

test("task123 已满足 PDE 审查条件但尚未升级 verified_candidate 的条目，也应明确进入 pde_review", () => {
  const policy = buildEntryMaturityPolicy({
    candidateType: "rule",
    authorityLevel: "A",
    ruleStrength: "strong_rule_candidate",
    reviewLane: "ready_for_pde_review",
    evidenceStatus: "sufficient_for_review",
    scopeStatus: "scope_clear",
    conflictStatus: "none",
    candidateStructure: {
      hasExplicitScope: true,
      hasStructuredBoundary: true
    }
  });

  assert.equal(policy.lifecycleState, "candidate");
  assert.equal(policy.promotionClass, "candidate_only");
  assert.equal(policy.eligibleForPde, true);
  assert.equal(policy.eligibleForDpf, false);
  assert.equal(policy.nextStageHint, "pde_review");
  assert.equal(policy.autonomousSuitability, "autonomous_ready");
  assert.ok(policy.explanationCodes.includes("pde_review_ready"));
});

test("task123 冲突和人工裁决会把条目压回 blocked", () => {
  const policy = buildEntryMaturityPolicy({
    candidateType: "rule",
    authorityLevel: "A",
    ruleStrength: "strong_rule_candidate",
    reviewLane: "conflict_review",
    evidenceStatus: "sufficient_for_review",
    scopeStatus: "scope_clear",
    conflictStatus: "contradiction_candidate",
    candidateStructure: {
      hasExplicitScope: true,
      hasStructuredBoundary: true
    },
    governanceResolution: {
      evidenceResolution: "verified",
      conflictResolution: "confirmed_conflict",
      requiresHumanDecision: true
    }
  });

  assert.equal(policy.lifecycleState, "review_required");
  assert.equal(policy.promotionClass, "blocked");
  assert.equal(policy.eligibleForPde, false);
  assert.equal(policy.eligibleForDpf, false);
  assert.equal(policy.reviewModeHint, "human_only");
  assert.equal(policy.nextStageHint, "human_decision");
  assert.equal(policy.autonomousSuitability, "human_only");
  assert.ok(policy.blockedBy.includes("conflict_review"));
  assert.ok(policy.blockedBy.includes("human_decision"));
});
