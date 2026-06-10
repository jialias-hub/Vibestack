"use strict";

const REQUIRED_ROUTE_FIELDS = [
  "packId",
  "scenarioRef",
  "recipientProfileRef",
  "transportProfileRef",
  "deliveryProfileRef"
];

const ROUTE_INPUT_TOKEN_FIELDS = {
  packId: "packId",
  scenarioRef: "scenarioRef",
  recipientProfileRef: "recipientProfileRef",
  transportProfileRef: "transportProfileRef",
  deliveryProfileRef: "deliveryProfileRef"
};

const OPTIONAL_ROUTE_REF_FIELDS = [
  "packVariantRef",
  "intentTargetRef"
];

const OWNED_SUMMARY_FIELD_NAMES = [
  "generationObligationSummary",
  "validationObligationSummary",
  "runtimePolicySummary",
  "factAdmissionSourceSummary",
  "factAvailabilitySummary",
  "expressionBoundarySummary",
  "revisionConstraintSummary",
  "executionBudgetSummary",
  "generationPlanSkeleton"
];

const STRUCTURED_INPUT_SOURCES = {
  generationObligations: {
    slotName: "generationObligations",
    semanticKey: "generation_obligations"
  },
  validationObligations: {
    slotName: "validationObligations",
    semanticKey: "validation_obligations"
  },
  factRequirements: {
    slotName: "factRequirements",
    semanticKey: "fact_requirements"
  },
  packRuntimePolicy: {
    slotName: "packRuntimePolicy",
    semanticKey: "pack_runtime_policy"
  },
  packRuntimePolicyDiagnostics: {
    slotName: "packRuntimePolicyDiagnostics",
    semanticKey: "pack_runtime_policy_diagnostics"
  },
  factAdmissionSnapshot: {
    slotName: "factAdmissionSnapshot",
    semanticKey: "fact_admission_snapshot"
  },
  expressionBoundaryContract: {
    slotName: "expressionBoundaryContract",
    semanticKey: "expression_boundary_contract"
  },
  repairRestrictionContract: {
    slotName: "repairRestrictionContract",
    semanticKey: "repair_restriction_contract"
  },
  executionProfile: {
    slotName: "executionProfile",
    semanticKey: "execution_profile"
  }
};

module.exports = {
  REQUIRED_ROUTE_FIELDS,
  ROUTE_INPUT_TOKEN_FIELDS,
  OPTIONAL_ROUTE_REF_FIELDS,
  OWNED_SUMMARY_FIELD_NAMES,
  STRUCTURED_INPUT_SOURCES
};
