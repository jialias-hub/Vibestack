"use strict";

const {
  evaluateConditionalObligationPolicy,
  applyConditionalObligationEvaluation
} = require("./conditional-obligation-policy");

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function hasKeys(value) {
  return isPlainObject(value) && Object.keys(value).length > 0;
}

function compactObject(value = {}) {
  if (!isPlainObject(value)) {
    return {};
  }

  return Object.entries(value).reduce((result, [key, item]) => {
    if (item !== null && item !== undefined) {
      result[key] = item;
    }
    return result;
  }, {});
}

function cloneArray(value) {
  return Array.isArray(value) ? value.slice() : [];
}

function cloneJson(value) {
  if (value === null || value === undefined) {
    return value;
  }
  return JSON.parse(JSON.stringify(value));
}

function cloneStringArray(value) {
  return cloneArray(value)
    .map((item) => (item === null || item === undefined ? null : String(item).trim()))
    .filter(Boolean);
}

function toPositiveNumber(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
}

function isReadySummary(summary = null) {
  return isPlainObject(summary)
    && summary.formalInputPresent === true
    && summary.formalInputStatus === "ready";
}

function readReadyFormalObject(value = null, summary = null) {
  if (!isReadySummary(summary) || !hasKeys(value)) {
    return null;
  }
  return value;
}

function readOptionalFormalObject(value = null) {
  return hasKeys(value) ? value : null;
}

function projectPackPolicyObject(value = null) {
  if (!hasKeys(value) || value.source !== "pack_policy") {
    return null;
  }
  return { ...value };
}

function hasPackPolicySource(value = null) {
  return isPlainObject(value) && normalizeNonEmptyString(value.source) === "pack_policy";
}

function normalizeNonEmptyString(value) {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function hasCertifiedFactBindingIdentity(binding = null, requiredSourceSetId = null) {
  if (!isPlainObject(binding)) {
    return false;
  }

  const bindingSourceSetId = normalizeNonEmptyString(binding.sourceSetId);
  if (requiredSourceSetId && bindingSourceSetId && bindingSourceSetId !== requiredSourceSetId) {
    return false;
  }

  return normalizeNonEmptyString(binding.factId) !== null
    || normalizeNonEmptyString(binding.factType) !== null;
}

function hasCertifiedFactDemand(factRequirements = null) {
  if (!isPlainObject(factRequirements)) {
    return false;
  }

  const requiredSourceSetId = normalizeNonEmptyString(factRequirements.sourceSetId);
  const hasExplicitFactRefs = cloneStringArray(factRequirements.requiredFactIds).length > 0
    || cloneStringArray(factRequirements.requiredFactTypes).length > 0;
  const hasFormalBindings = cloneArray(factRequirements.factBindings).some((binding) => {
    return hasCertifiedFactBindingIdentity(binding, requiredSourceSetId);
  });

  return hasExplicitFactRefs || hasFormalBindings;
}

function readCertifiedFactRequirements({
  factRequirements = null,
  generationObligationSummary = null,
  validationObligationSummary = null
} = {}) {
  if (!hasKeys(factRequirements)) {
    return {
      factRequirements: null,
      required: false,
      ready: true
    };
  }

  const hasFormalSummaryBasis = isReadySummary(generationObligationSummary)
    && isReadySummary(validationObligationSummary);
  const hasContractIdentity = normalizeNonEmptyString(factRequirements.source) === "pack_policy"
    && normalizeNonEmptyString(factRequirements.schemaVersion) === "tad_os_fact_requirements_v1"
    && normalizeNonEmptyString(factRequirements.policyId) !== null
    && normalizeNonEmptyString(factRequirements.sourceSetId) !== null;
  const certifiedFactRequirements = hasFormalSummaryBasis && hasContractIdentity && hasCertifiedFactDemand(factRequirements)
    ? factRequirements
    : null;

  return {
    factRequirements: certifiedFactRequirements,
    required: true,
    ready: Boolean(certifiedFactRequirements)
  };
}

function buildPolicySourceSummary(packRuntimePolicy = null) {
  if (!hasKeys(packRuntimePolicy)) {
    return null;
  }

  const summary = compactObject({
    runtimeStrategyPack: packRuntimePolicy.runtimeStrategyPack?.source === "pack_policy" ? "pack_policy" : null
  });

  return hasKeys(summary) ? summary : null;
}

function projectPromptMaterialPlan(packRuntimePolicy = null) {
  const promptAssemblyPolicy = packRuntimePolicy?.promptAssemblyPolicy;
  if (!isPlainObject(promptAssemblyPolicy) || promptAssemblyPolicy.source !== "pack_policy") {
    return null;
  }

  const visibilityPolicy = isPlainObject(promptAssemblyPolicy.visibilityPolicy)
    ? promptAssemblyPolicy.visibilityPolicy
    : promptAssemblyPolicy;
  const contextStrategy = isPlainObject(promptAssemblyPolicy.contextStrategy)
    ? promptAssemblyPolicy.contextStrategy
    : null;
  const repairPromptPolicy = isPlainObject(promptAssemblyPolicy.repairPromptPolicy)
    ? promptAssemblyPolicy.repairPromptPolicy
    : null;
  const compressionPolicy = isPlainObject(promptAssemblyPolicy.compressionPolicy)
    ? promptAssemblyPolicy.compressionPolicy
    : null;

  return {
    schemaVersion: "tad_os_prompt_material_plan_v2",
    source: promptAssemblyPolicy.source,
    policyId: normalizeNonEmptyString(promptAssemblyPolicy.policyId),
    sourceSetId: normalizeNonEmptyString(promptAssemblyPolicy.sourceSetId),
    version: promptAssemblyPolicy.version || null,
    mode: promptAssemblyPolicy.mode || null,
    promptSourceMode: promptAssemblyPolicy.promptSourceMode || null,
    promptShape: promptAssemblyPolicy.promptShape || null,
    modelMessageContract: isPlainObject(promptAssemblyPolicy.modelMessageContract)
      ? promptAssemblyPolicy.modelMessageContract
      : null,
    payloadPolicy: isPlainObject(promptAssemblyPolicy.payloadPolicy)
      ? promptAssemblyPolicy.payloadPolicy
      : null,
    promptPayloadPolicy: isPlainObject(promptAssemblyPolicy.promptPayloadPolicy)
      ? promptAssemblyPolicy.promptPayloadPolicy
      : null,
    allowedSections: cloneStringArray(
      visibilityPolicy.allowedCardSections || visibilityPolicy.allowedSections
    ),
    forbiddenSections: cloneStringArray(
      visibilityPolicy.forbiddenCardSections || visibilityPolicy.forbiddenSections
    ),
    redactedDiagnosticFields: cloneStringArray(visibilityPolicy.redactedDiagnosticFields),
    contextInclusions: contextStrategy
      ? compactObject({
        includePackContract: contextStrategy.includePackContract === true,
        includeThemeContract: contextStrategy.includeThemeContract === true,
        includeAudienceContract: contextStrategy.includeAudienceContract === true,
        includeValidationPolicy: contextStrategy.includeValidationPolicy === true,
        includeRepairPolicy: contextStrategy.includeRepairPolicy === true,
        includeFailurePolicy: contextStrategy.includeFailurePolicy === true,
        includeContextBundle: contextStrategy.includeContextBundle === true
      })
      : null,
    repairPromptInclusions: repairPromptPolicy
      ? compactObject({
        includeRepairScope: repairPromptPolicy.includeRepairScope === true,
        includeOriginalDraft: repairPromptPolicy.includeOriginalDraft === true,
        includeDetectedIssues: repairPromptPolicy.includeDetectedIssues === true,
        includeAllowedPatchOperations: repairPromptPolicy.includeAllowedPatchOperations === true,
        includeForbiddenPatchOperations: repairPromptPolicy.includeForbiddenPatchOperations === true,
        includeValidationBlockingIssues: repairPromptPolicy.includeValidationBlockingIssues === true
      })
      : null,
    compressionPolicy: compressionPolicy
      ? compactObject({
        enabled: compressionPolicy.enabled === true,
        strategy: compressionPolicy.strategy || null,
        maxPromptPayloadLength: toPositiveNumber(compressionPolicy.maxPromptPayloadLength)
      })
      : null
  };
}

function summarizeFact(fact = null) {
  if (!isPlainObject(fact)) {
    return null;
  }

  return compactObject({
    factId: fact.factId || null,
    factType: fact.factType || null,
    admissionState: fact.admissionState || fact.factAdmissionEnvelope?.admissionState || null,
    generationAllowed: fact.generationAllowed === true
      || fact.canEnterGeneration === true
      || fact.factAdmissionEnvelope?.canEnterGeneration === true,
    sourceType: fact.sourceType || fact.source || null,
    modelFacingSummary: fact.modelFacingSummary || fact.summary || fact.valueLabel || null
  });
}

function projectAdmittedFacts(admittedFactSnapshot = null, factAvailabilitySummary = null) {
  if (!isReadySummary(factAvailabilitySummary) || !hasKeys(admittedFactSnapshot)) {
    return null;
  }

  return {
    schemaVersion: "tad_os_admitted_facts_v2",
    source: factAvailabilitySummary.sourceRef || null,
    admittedFacts: cloneArray(admittedFactSnapshot.admittedFacts).map((fact) => summarizeFact(fact)).filter(Boolean),
    blockedFactCount: Array.isArray(admittedFactSnapshot.blockedFacts)
      ? admittedFactSnapshot.blockedFacts.length
      : 0,
    factSourceCount: Array.isArray(admittedFactSnapshot.factSources)
      ? admittedFactSnapshot.factSources.length
      : 0,
    decisionSource: admittedFactSnapshot.decisionSource || null
  };
}

function projectDeliveryDecision(packRuntimePolicy = null) {
  const deliveryDecision = packRuntimePolicy?.deliveryDecision;
  if (!isPlainObject(deliveryDecision) || deliveryDecision.source !== "pack_policy") {
    return null;
  }

  return compactObject({
    schemaVersion: "tad_os_delivery_decision_v2",
    ...deliveryDecision,
    source: deliveryDecision.source
  });
}

function projectRuntimeStrategyNode(nodeStrategy = null) {
  if (!isPlainObject(nodeStrategy)) {
    return null;
  }

  return compactObject({
    ...cloneJson(nodeStrategy),
    mode: normalizeNonEmptyString(nodeStrategy.mode || nodeStrategy.executionMode),
    provider: normalizeNonEmptyString(nodeStrategy.provider),
    modelName: normalizeNonEmptyString(nodeStrategy.modelName),
    timeoutMs: toPositiveNumber(nodeStrategy.timeoutMs),
    maxTokens: toPositiveNumber(nodeStrategy.maxTokens),
    thinkingType: normalizeNonEmptyString(nodeStrategy.thinkingType || nodeStrategy.reasoningMode),
    outputMode: normalizeNonEmptyString(
      nodeStrategy.outputMode || nodeStrategy.structuredOutputMode || nodeStrategy.responseFormat
    ),
    structuredOutput: isPlainObject(nodeStrategy.structuredOutput)
      ? cloneJson(nodeStrategy.structuredOutput)
      : null
  });
}

function projectRuntimeStrategyPack(packRuntimePolicy = null) {
  const runtimeStrategyPack = packRuntimePolicy?.runtimeStrategyPack;
  if (!isPlainObject(runtimeStrategyPack) || runtimeStrategyPack.source !== "pack_policy") {
    return null;
  }

  const nodeStrategies = compactObject({
    firstDraft: projectRuntimeStrategyNode(runtimeStrategyPack.nodeStrategies?.firstDraft),
    draftCheck: projectRuntimeStrategyNode(runtimeStrategyPack.nodeStrategies?.draftCheck),
    repair: projectRuntimeStrategyNode(runtimeStrategyPack.nodeStrategies?.repair),
    finisher: projectRuntimeStrategyNode(runtimeStrategyPack.nodeStrategies?.finisher)
  });
  return compactObject({
    schemaVersion: normalizeNonEmptyString(runtimeStrategyPack.schemaVersion),
    source: runtimeStrategyPack.source,
    policyId: normalizeNonEmptyString(runtimeStrategyPack.policyId),
    sourceSetId: normalizeNonEmptyString(runtimeStrategyPack.sourceSetId),
    version: normalizeNonEmptyString(runtimeStrategyPack.version),
    nodeStrategies: hasKeys(nodeStrategies) ? nodeStrategies : null,
    guardrail: isPlainObject(runtimeStrategyPack.guardrail) ? cloneJson(runtimeStrategyPack.guardrail) : null,
    delivery: isPlainObject(runtimeStrategyPack.delivery) ? cloneJson(runtimeStrategyPack.delivery) : null,
    latency: isPlainObject(runtimeStrategyPack.latency) ? cloneJson(runtimeStrategyPack.latency) : null,
    outputContract: isPlainObject(runtimeStrategyPack.outputContract)
      ? cloneJson(runtimeStrategyPack.outputContract)
      : null,
    recovery: isPlainObject(runtimeStrategyPack.recovery) ? cloneJson(runtimeStrategyPack.recovery) : null,
    diagnostics: {
      preferredPolicyForm: "runtime_strategy_pack"
    }
  });
}

function buildRuntimeStrategyReadiness(packRuntimePolicy = null) {
  const runtimeStrategyPackPresent = isPlainObject(packRuntimePolicy?.runtimeStrategyPack);
  const projectedRuntimeStrategyPack = projectRuntimeStrategyPack(packRuntimePolicy);
  if (!projectedRuntimeStrategyPack) {
    return {
      preferredPolicyForm: "runtime_strategy_pack",
      strategyPackPresent: runtimeStrategyPackPresent,
      groups: {
        runtimeStrategyPack: false
      }
    };
  }

  return {
    preferredPolicyForm: "runtime_strategy_pack",
    strategyPackPresent: true,
    groups: {
      runtimeStrategyPack: true,
      "runtimeStrategyPack.nodeStrategies": hasKeys(projectedRuntimeStrategyPack?.nodeStrategies),
      "runtimeStrategyPack.guardrail": hasPackPolicySource(packRuntimePolicy.runtimeStrategyPack)
        && isPlainObject(packRuntimePolicy.runtimeStrategyPack.guardrail),
      "runtimeStrategyPack.delivery": hasPackPolicySource(packRuntimePolicy.runtimeStrategyPack)
        && isPlainObject(packRuntimePolicy.runtimeStrategyPack.delivery),
      "runtimeStrategyPack.latency": hasPackPolicySource(packRuntimePolicy.runtimeStrategyPack)
        && isPlainObject(packRuntimePolicy.runtimeStrategyPack.latency),
      "runtimeStrategyPack.outputContract": hasPackPolicySource(packRuntimePolicy.runtimeStrategyPack)
        && isPlainObject(packRuntimePolicy.runtimeStrategyPack.outputContract),
      "runtimeStrategyPack.recovery": hasPackPolicySource(packRuntimePolicy.runtimeStrategyPack)
        && isPlainObject(packRuntimePolicy.runtimeStrategyPack.recovery),
    }
  };
}

function buildRuntimePolicyReadiness(packRuntimePolicy = null) {
  return buildRuntimeStrategyReadiness(packRuntimePolicy);
}

function buildActiveContextPrimarySourceTrace({
  generationObligationSummary = null,
  validationObligationSummary = null,
  runtimePolicySummary = null,
  factAvailabilitySummary = null,
  factRequirementsState = null,
  conditionalObligationEvaluation = null,
  generationObligations = null,
  validationObligations = null,
  packRuntimePolicy = null,
  admittedFactSnapshot = null
} = {}) {
  const requiresFactAdmission = factRequirementsState?.factRequirements
    ? hasCertifiedFactDemand(factRequirementsState.factRequirements)
    : false;
  const readiness = {
    generationObligations: isReadySummary(generationObligationSummary) && hasKeys(generationObligations),
    validationObligations: isReadySummary(validationObligationSummary) && hasKeys(validationObligations),
    runtimePolicy: isReadySummary(runtimePolicySummary) && hasKeys(packRuntimePolicy),
    factRequirements: factRequirementsState?.required === true
      ? factRequirementsState.ready === true
      : true,
    factAdmission: requiresFactAdmission
      ? isReadySummary(factAvailabilitySummary) && hasKeys(admittedFactSnapshot)
      : true,
    conditionalObligationPolicy: conditionalObligationEvaluation?.present === true
      ? conditionalObligationEvaluation.ready === true
      : true
  };
  const policyReadiness = hasKeys(packRuntimePolicy)
    ? buildRuntimePolicyReadiness(packRuntimePolicy)
    : null;

  const missingFormalInputs = Object.entries(readiness)
    .filter(([, ready]) => ready !== true)
    .map(([name]) => name);
  const missingRuntimePolicies = Object.entries(policyReadiness?.groups || {})
    .filter(([, ready]) => ready !== true)
    .map(([name]) => name);

  const sourceRefs = [
    readiness.generationObligations ? "preparedRequestV2.requestContext.generationObligations" : null,
    readiness.validationObligations ? "preparedRequestV2.requestContext.validationObligations" : null,
    readiness.runtimePolicy ? "preparedRequestV2.requestContext.packRuntimePolicy" : null,
    readiness.factRequirements && factRequirementsState?.factRequirements && factRequirementsState.ready === true
      ? "preparedRequestV2.requestContext.factRequirements"
      : null,
    requiresFactAdmission && readiness.factAdmission
      ? "preparedRequestV2.requestContext.admittedFactSnapshot"
      : null,
    conditionalObligationEvaluation?.present === true && readiness.conditionalObligationPolicy
      ? "preparedRequestV2.requestContext.packRuntimePolicy.conditionalObligationPolicy"
      : null
  ].filter(Boolean);

  return compactObject({
    generationObligationsPrimarySource:
      readiness.generationObligations
        ? (generationObligationSummary.primaryGenerationObligationSummarySource || null)
        : null,
    validationObligationsPrimarySource:
      readiness.validationObligations
        ? (validationObligationSummary.primaryValidationObligationSummarySource || null)
        : null,
    runtimePolicyPrimarySource:
      readiness.runtimePolicy
        ? (runtimePolicySummary.primaryRuntimePolicySummarySource || null)
        : null,
    factRequirementsPrimarySource:
      readiness.factRequirements && factRequirementsState?.factRequirements && factRequirementsState.ready === true
        ? "preparedRequestV2.requestContext.factRequirements"
        : null,
    factAdmissionPrimarySource:
      requiresFactAdmission && readiness.factAdmission
        ? (factAvailabilitySummary.primaryFactAvailabilitySummarySource || null)
        : null,
    conditionalObligationPolicyPrimarySource:
      conditionalObligationEvaluation?.present === true && readiness.conditionalObligationPolicy
        ? "preparedRequestV2.requestContext.packRuntimePolicy.conditionalObligationPolicy"
        : null,
    sourceRefs,
    runtimePolicyReadiness: isPlainObject(policyReadiness)
      ? compactObject({
        preferredPolicyForm: policyReadiness.preferredPolicyForm,
        strategyPackPresent: policyReadiness.strategyPackPresent === true,
        groups: hasKeys(policyReadiness.groups) ? policyReadiness.groups : null
      })
      : null,
    formalInputsReady: missingFormalInputs.length === 0 && missingRuntimePolicies.length === 0,
    missingFormalInputs: [
      ...missingFormalInputs,
      ...missingRuntimePolicies.map((name) => `packRuntimePolicy.${name}`)
    ]
  });
}

function summarizeActiveContextV2(activeContextV2 = null) {
  if (!isPlainObject(activeContextV2)) {
    return null;
  }

  return compactObject({
    schemaVersion: activeContextV2.schemaVersion || null,
    contextId: activeContextV2.contextId || null,
    requestId: activeContextV2.requestId || null,
    formalInputStatus: activeContextV2.formalInputStatus || null,
    missingFormalInputCount: Array.isArray(activeContextV2.missingFormalInputs)
      ? activeContextV2.missingFormalInputs.length
      : 0,
    generationObligationSourceSetId: activeContextV2.runtimePlan?.generationObligations?.source?.sourceSetId || null,
    validationObligationSourceSetId: activeContextV2.runtimePlan?.validationObligations?.source?.sourceSetId || null,
    admittedFactCount: Array.isArray(activeContextV2.runtimePlan?.admittedFacts?.admittedFacts)
      ? activeContextV2.runtimePlan.admittedFacts.admittedFacts.length
      : 0,
    generationObligationsPrimarySource: activeContextV2.primarySourceTrace?.generationObligationsPrimarySource || null,
    validationObligationsPrimarySource: activeContextV2.primarySourceTrace?.validationObligationsPrimarySource || null,
    runtimePolicyPrimarySource: activeContextV2.primarySourceTrace?.runtimePolicyPrimarySource || null,
    factRequirementsPrimarySource: activeContextV2.primarySourceTrace?.factRequirementsPrimarySource || null,
    factAdmissionPrimarySource: activeContextV2.primarySourceTrace?.factAdmissionPrimarySource || null,
    formalInputsReady: activeContextV2.primarySourceTrace?.formalInputsReady === true
  });
}

function buildMainChainPackRuntimePolicy({ preparedRequestV2 = null } = {}) {
  const requestContext = isPlainObject(preparedRequestV2?.requestContext)
    ? preparedRequestV2.requestContext
    : {};
  const runtimePolicySummary = requestContext.runtimePolicySummary || null;
  return readReadyFormalObject(requestContext.packRuntimePolicy || null, runtimePolicySummary);
}

function buildMainChainActiveContextInputs({ preparedRequestV2 = null } = {}) {
  const requestContext = isPlainObject(preparedRequestV2?.requestContext)
    ? preparedRequestV2.requestContext
    : {};

  return {
    generationObligations: readReadyFormalObject(
      requestContext.generationObligations || null,
      requestContext.generationObligationSummary || null
    ),
    validationObligations: readReadyFormalObject(
      requestContext.validationObligations || null,
      requestContext.validationObligationSummary || null
    ),
    factRequirements: readCertifiedFactRequirements({
      factRequirements: requestContext.factRequirements || null,
      generationObligationSummary: requestContext.generationObligationSummary || null,
      validationObligationSummary: requestContext.validationObligationSummary || null
    }).factRequirements,
    packRuntimePolicy: buildMainChainPackRuntimePolicy({ preparedRequestV2 })
  };
}

function buildActiveContextV2({
  preparedRequestV2 = null,
  normalizedInput = null,
  executionRoute = null,
  inputProjection = null,
  source = "active-context-v2.build-active-context-v2"
} = {}) {
  const requestContext = isPlainObject(preparedRequestV2?.requestContext)
    ? preparedRequestV2.requestContext
    : {};
  const generationObligationSummary = requestContext.generationObligationSummary || null;
  const validationObligationSummary = requestContext.validationObligationSummary || null;
  const runtimePolicySummary = requestContext.runtimePolicySummary || null;
  const factAvailabilitySummary = requestContext.factAvailabilitySummary || null;

  const generationObligations = readReadyFormalObject(
    requestContext.generationObligations || null,
    generationObligationSummary
  );
  const validationObligations = readReadyFormalObject(
    requestContext.validationObligations || null,
    validationObligationSummary
  );
  const rawPackRuntimePolicy = readOptionalFormalObject(
    requestContext.packRuntimePolicy || null
  );
  const packRuntimePolicy = readReadyFormalObject(
    requestContext.packRuntimePolicy || null,
    runtimePolicySummary
  );
  const admittedFactSnapshot = readReadyFormalObject(
    requestContext.admittedFactSnapshot || null,
    factAvailabilitySummary
  );
  const factRequirementsState = readCertifiedFactRequirements({
    factRequirements: requestContext.factRequirements || null,
    generationObligationSummary,
    validationObligationSummary
  });
  const factRequirements = factRequirementsState.factRequirements;
  const conditionalObligationPolicy = packRuntimePolicy?.conditionalObligationPolicy || null;
  const conditionalObligationEvaluation = evaluateConditionalObligationPolicy({
    policy: conditionalObligationPolicy,
    admittedFactSnapshot,
    requireDeclaredPolicy: false,
    duplicateInputPresent: isPlainObject(requestContext.conditionalObligationPolicy)
  });
  const conditionalInputs = applyConditionalObligationEvaluation({
    generationObligations,
    validationObligations,
    evaluation: conditionalObligationEvaluation
  });
  const runtimeGenerationObligations = conditionalInputs.generationObligations;
  const runtimeValidationObligations = conditionalInputs.validationObligations;
  const primarySourceTrace = buildActiveContextPrimarySourceTrace({
    generationObligationSummary,
    validationObligationSummary,
    runtimePolicySummary,
    factAvailabilitySummary,
    factRequirementsState,
    conditionalObligationEvaluation,
    generationObligations: runtimeGenerationObligations,
    validationObligations: runtimeValidationObligations,
    packRuntimePolicy: rawPackRuntimePolicy,
    admittedFactSnapshot
  });
  const requestId = preparedRequestV2?.requestId
    || normalizedInput?.requestId
    || null;
  const formalInputStatus = primarySourceTrace.formalInputsReady === true
    ? "ready"
    : "missing_formal_input";
  const runtimePlan = primarySourceTrace.formalInputsReady === true
    ? compactObject({
      generationObligations: runtimeGenerationObligations,
      validationObligations: runtimeValidationObligations,
      runtimeStrategyPack: projectRuntimeStrategyPack(packRuntimePolicy),
      validationPolicy: projectPackPolicyObject(packRuntimePolicy?.validationPolicy || null),
      repairPolicy: projectPackPolicyObject(packRuntimePolicy?.repairPolicy || null),
      failurePolicy: projectPackPolicyObject(packRuntimePolicy?.failurePolicy || null),
      promptMaterialPlan: projectPromptMaterialPlan(packRuntimePolicy),
      factRequirements,
      admittedFacts: projectAdmittedFacts(admittedFactSnapshot, factAvailabilitySummary),
      conditionalObligationPolicy: projectPackPolicyObject(conditionalObligationPolicy),
      conditionalObligationEvaluation: conditionalObligationEvaluation?.present === true
        ? conditionalObligationEvaluation
        : null,
      deliveryDecision: projectDeliveryDecision(packRuntimePolicy),
      primarySourceTrace
    })
    : null;

  return compactObject({
    schemaVersion: "tad_os_active_context_v2",
    contextId: `active_context_v2:${requestId || "unknown_request"}`,
    requestId,
    formalInputPresent: primarySourceTrace.formalInputsReady === true,
    formalInputStatus,
    missingFormalInputs: primarySourceTrace.missingFormalInputs || [],
    executionRoute: preparedRequestV2?.executionRoute || requestContext.executionRoute || executionRoute || null,
    inputProjection: preparedRequestV2?.inputProjection || requestContext.inputProjection || inputProjection || null,
    runtimePlan: hasKeys(runtimePlan) ? runtimePlan : null,
    primarySourceTrace,
    diagnostics: {
      schemaVersion: "tad_os_runtime_diagnostics_contract_v2",
      source,
      sourceRefs: cloneArray(primarySourceTrace.sourceRefs),
      policySourceSummary: buildPolicySourceSummary(rawPackRuntimePolicy),
      formalInputsReady: primarySourceTrace.formalInputsReady === true,
      missingFormalInputs: cloneArray(primarySourceTrace.missingFormalInputs)
    }
  });
}

module.exports = {
  buildMainChainActiveContextInputs,
  buildMainChainPackRuntimePolicy,
  buildActiveContextV2,
  summarizeActiveContextV2
};
