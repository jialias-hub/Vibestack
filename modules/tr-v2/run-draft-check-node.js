"use strict";

const { validateStructuredOutputContract } = require("./structured-output-contract-validator");

function compactObject(value) {
  return Object.fromEntries(
    Object.entries(value || {}).filter(([, item]) => {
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
    })
  );
}

function isPromiseLike(value) {
  return Boolean(value) && typeof value.then === "function";
}

function cloneJson(value) {
  if (value === null || value === undefined) {
    return value;
  }
  return JSON.parse(JSON.stringify(value));
}

function hasPresentValue(target, key) {
  return Object.prototype.hasOwnProperty.call(target || {}, key)
    && target[key] !== null
    && target[key] !== undefined;
}

function normalizeIssue(item = {}) {
  if (!isPlainObject(item)) {
    return {};
  }

  const normalized = cloneJson(item);
  if (!normalized.linkedPointId && normalized.pointId) {
    normalized.linkedPointId = normalized.pointId;
  }
  if (typeof normalized.severity === "string") {
    normalized.severity = normalized.severity.trim();
  }
  if (typeof normalized.blocksDirectPass !== "boolean") {
    normalized.blocksDirectPass = normalized.severity === "blocking";
  }

  return normalized;
}

function normalizeRepairPlanAction(item = {}) {
  if (!isPlainObject(item)) {
    return {};
  }

  const normalized = cloneJson(item);
  if (!normalized.linkedPointId && normalized.pointId) {
    normalized.linkedPointId = normalized.pointId;
  }

  return compactObject({
    issueType: hasNonEmptyString(normalized.issueType) ? normalized.issueType.trim() : null,
    targetPath: hasNonEmptyString(normalized.targetPath) ? normalized.targetPath.trim() : null,
    actionType: hasNonEmptyString(normalized.actionType) ? normalized.actionType.trim() : null,
    linkedPointId: hasNonEmptyString(normalized.linkedPointId) ? normalized.linkedPointId.trim() : null,
    instruction: hasNonEmptyString(normalized.instruction) ? normalized.instruction.trim() : null,
    constraints: Array.isArray(normalized.constraints)
      ? normalized.constraints.filter(hasNonEmptyString).map((item) => item.trim())
      : []
  });
}

function normalizeRepairPlan(value = null) {
  if (!isPlainObject(value)) {
    return null;
  }

  const actions = Array.isArray(value.actions)
    ? value.actions.map((item) => normalizeRepairPlanAction(item)).filter((item) => Object.keys(item).length > 0)
    : [];

  const normalized = compactObject({
    ...cloneJson(value),
    mode: hasNonEmptyString(value.mode) ? value.mode.trim() : null,
    preserveUntouchedContent: value.preserveUntouchedContent === true,
    actions
  });

  return hasNonEmptyString(normalized.mode) && actions.length > 0
    ? normalized
    : null;
}

function buildCheckResultFromIssues(issues = [], repairPlan = null) {
  const normalizedIssues = Array.isArray(issues)
    ? issues.map((item) => normalizeIssue(item)).filter((item) => Object.keys(item).length > 0)
    : [];
  const repairInstruction = normalizedIssues.length > 0
    ? normalizedIssues
      .map((item, index) => `${index + 1}. ${item?.repairHint || item?.issueType || "请修正阻断点"}`)
      .join("\n")
    : "";

  const checkResult = {
    status: normalizedIssues.length > 0 ? "fail" : "pass",
    issues: normalizedIssues,
    repairInstruction,
    repairInstructionPresent: normalizedIssues.length > 0
  };

  if (isPlainObject(repairPlan)) {
    checkResult.repairPlan = repairPlan;
  }

  return normalizeCheckResult(checkResult);
}

function buildRepairPlanFromPolicy(checkResult = null, validationPolicy = null) {
  if (!isPlainObject(checkResult) || checkResult.status !== "fail") {
    return null;
  }

  const repairPlanPolicy = isPlainObject(validationPolicy?.issuePolicy?.repairPlanPolicy)
    ? validationPolicy.issuePolicy.repairPlanPolicy
    : null;
  const templates = Array.isArray(repairPlanPolicy?.templates)
    ? repairPlanPolicy.templates
    : [];
  const issues = Array.isArray(checkResult.issues) ? checkResult.issues : [];

  if (templates.length === 0 || issues.length === 0) {
    return null;
  }

  const actions = issues.map((issue) => {
    const issueType = hasNonEmptyString(issue?.issueType) ? issue.issueType.trim() : null;
    if (!issueType) {
      return null;
    }

    const template = templates.find((item) => hasNonEmptyString(item?.issueType) && item.issueType.trim() === issueType);
    if (!template || !hasNonEmptyString(template.instruction) || !hasNonEmptyString(template.targetPath)) {
      return null;
    }

    return normalizeRepairPlanAction({
      issueType,
      targetPath: template.targetPath,
      actionType: template.actionType || null,
      linkedPointId: issue?.linkedPointId || issue?.pointId || null,
      instruction: template.instruction,
      constraints: Array.isArray(template.constraints) ? template.constraints : []
    });
  }).filter((item) => item && Object.keys(item).length > 0);

  if (actions.length === 0) {
    return null;
  }
  if (!hasNonEmptyString(repairPlanPolicy.defaultMode)) {
    return null;
  }

  return normalizeRepairPlan({
    mode: repairPlanPolicy.defaultMode.trim(),
    preserveUntouchedContent: repairPlanPolicy.preserveUntouchedContent === true,
    actions
  });
}

function normalizeCheckResult(value, validationPolicy = null) {
  if (!isPlainObject(value)) {
    return null;
  }

  const issues = Array.isArray(value.issues)
    ? value.issues.map((item) => normalizeIssue(item)).filter((item) => Object.keys(item).length > 0)
    : [];

  const normalized = cloneJson(value);
  normalized.status = typeof value.status === "string" ? value.status : null;
  normalized.issueCount = issues.length;
  normalized.blockingIssueCount = issues.filter((item) => item?.blocksDirectPass === true).length;
  normalized.repairInstruction = hasPresentValue(value, "repairInstruction")
    ? cloneJson(value.repairInstruction)
    : "";
  normalized.repairInstructionPresent = value.repairInstructionPresent === true
    || hasPresentValue(value, "repairInstruction");
  normalized.diagnosticsPresent = Boolean(value.validationPolicyDiagnostics || value.obligationResolutionDiagnostics);
  normalized.issues = issues;
  const repairPlan = normalized.status === "fail"
    ? (
      normalizeRepairPlan(value.repairPlan)
      || buildRepairPlanFromPolicy({
        ...normalized,
        issues
      }, validationPolicy)
    )
    : null;
  if (repairPlan) {
    normalized.repairPlan = repairPlan;
  } else {
    delete normalized.repairPlan;
  }

  return normalized;
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function hasNonEmptyString(value = null) {
  return typeof value === "string" && value.trim().length > 0;
}

function normalizeComparableText(value = "") {
  return typeof value === "string"
    ? value.replace(/\s+/g, " ").trim()
    : value;
}

function normalizeComparableValue(value) {
  if (typeof value === "string") {
    return normalizeComparableText(value);
  }

  if (Array.isArray(value)) {
    return value.map((item) => normalizeComparableValue(item));
  }

  if (!isPlainObject(value)) {
    return value;
  }

  return Object.keys(value)
    .sort()
    .reduce((result, key) => {
      result[key] = normalizeComparableValue(value[key]);
      return result;
    }, {});
}

function areComparableValuesEqual(left = null, right = null) {
  return JSON.stringify(normalizeComparableValue(left))
    === JSON.stringify(normalizeComparableValue(right));
}

function readStructuredOutputContractArtifacts(card = null) {
  const topLevelContract = isPlainObject(card?.structuredOutputContract)
    ? cloneJson(card.structuredOutputContract)
    : null;
  const projectedContract = isPlainObject(card?.nodeRuntimeConfig?.structuredOutput)
    ? cloneJson(card.nodeRuntimeConfig.structuredOutput)
    : null;
  const conflict = Boolean(topLevelContract)
    && Boolean(projectedContract)
    && !areComparableValuesEqual(topLevelContract, projectedContract);

  return {
    structuredOutputContract: topLevelContract || projectedContract || null,
    structuredOutputContractConflict: conflict
  };
}

function readSourceSetId(contract = null) {
  return hasNonEmptyString(contract?.source?.sourceSetId)
    ? contract.source.sourceSetId
    : null;
}

function readAcceptedStatusValues(structuredOutputContract = null) {
  const statusSchema = structuredOutputContract?.responseSchema?.properties?.status || null;
  return Array.isArray(statusSchema?.enum)
    ? statusSchema.enum.filter(hasNonEmptyString)
    : [];
}

function readSchemaRequiredFields(structuredOutputContract = null) {
  return Array.isArray(structuredOutputContract?.responseSchema?.required)
    ? structuredOutputContract.responseSchema.required.filter(hasNonEmptyString)
    : [];
}

function hasReadyCheckOutputContract(structuredOutputContract = null) {
  const requiredFields = readSchemaRequiredFields(structuredOutputContract);
  const acceptedStatusValues = readAcceptedStatusValues(structuredOutputContract);

  return isPlainObject(structuredOutputContract)
    && structuredOutputContract.source === "pack_policy"
    && hasNonEmptyString(structuredOutputContract.schemaVersion)
    && hasNonEmptyString(structuredOutputContract.policyId)
    && hasNonEmptyString(structuredOutputContract.sourceSetId)
    && structuredOutputContract.outputMode === "structured_json"
    && structuredOutputContract.responseFormat === "json_schema"
    && isPlainObject(structuredOutputContract.responseSchema)
    && requiredFields.includes("status")
    && requiredFields.includes("issues")
    && acceptedStatusValues.includes("pass")
    && acceptedStatusValues.includes("fail");
}

function hasUsableCheckResult(checkResult = null, structuredOutputContract = null) {
  if (!checkResult || typeof checkResult.status !== "string" || checkResult.status.length === 0) {
    return false;
  }

  const acceptedStatusValues = readAcceptedStatusValues(structuredOutputContract);
  return acceptedStatusValues.length === 0 || acceptedStatusValues.includes(checkResult.status);
}

function validateCheckResultAgainstResponseSchema(checkResult = null, structuredOutputContract = null) {
  return validateStructuredOutputContract({
    value: checkResult,
    structuredOutputContract
  });
}

function summarizeCheckerRequest(checkerRequest = null, validationContract = null, checkContract = null) {
  const source = checkerRequest && typeof checkerRequest === "object" ? checkerRequest : {};
  return compactObject({
    source: checkerRequest ? "invoker" : "tr_v2_validation_contract",
    validationSourceRef: validationContract?.source?.sourceRef || null,
    sourceSetId: validationContract?.source?.sourceSetId || null,
    issueRoutingConfigured: Array.isArray(checkContract?.issueRoutingHints)
      ? checkContract.issueRoutingHints.length > 0
      : false,
    checkerName: source.checkerName || source.engine || null,
    checkMode: source.checkMode || source.mode || null,
    provider: source.provider || null,
    modelName: source.modelName || null
  });
}

function summarizeCheckerResponse(checkerResponse = null, routeMeta = null, checkResult = null) {
  const source = checkerResponse && typeof checkerResponse === "object" ? checkerResponse : {};
  return compactObject({
    ok: routeMeta?.ok,
    elapsedMs: routeMeta?.elapsedMs ?? source.elapsedMs ?? null,
    httpStatus: routeMeta?.httpStatus ?? source.httpStatus ?? null,
    issueCount: checkResult?.issueCount ?? source.issueCount ?? null,
    blockingIssueCount: checkResult?.blockingIssueCount ?? source.blockingIssueCount ?? null,
    semanticAssistUsed: source.semanticAssistUsed === true,
    semanticResolution: source.semanticResolution || null,
    segmentCount: source.segmentCount ?? null,
    failureClass: routeMeta?.mappedFailureClass || routeMeta?.failureClass || routeMeta?.rawFailureClass || null,
    rawFailureClass: routeMeta?.rawFailureClass || null
  });
}

function buildMissingRuntimeExecutionBundleResult() {
  return {
    schemaVersion: "tad_os_tr_v2_draft_check_execution_result_v1",
    nodeId: "tr-v2.draft_check",
    status: "missing_runtime_execution_bundle_v2",
    cardPresent: false,
    obligationContractPresent: false,
    issueRouteMatrixPresent: false,
    validationContractSource: null,
    validationContract: null,
    checkContract: null,
    inputSourceTrace: null,
    checkerRequest: null,
    checkerResponse: null,
    checkResult: null,
    decisionPath: {
      contractSource: null,
      detectorSource: null,
      sameObligationSource: false
    },
    failureClass: "missing_runtime_execution_bundle_v2",
    failureReason: "missing_runtime_execution_bundle_v2",
    source: "tr-v2.run-draft-check-node"
  };
}

function buildMissingCardResult() {
  return {
    ...buildMissingRuntimeExecutionBundleResult(),
    status: "missing_card",
    failureClass: "missing_card",
    failureReason: "missing_draft_check_card"
  };
}

function buildBaseExecutionResult({ bundle, card }) {
  const generationObligations = card?.generationObligations || null;
  const validationObligations = card?.validationObligations || null;
  const validationContract = validationObligations || null;
  const structuredOutputArtifacts = readStructuredOutputContractArtifacts(card);
  const checkContract = compactObject({
    obligationContract: card?.obligationContract || null,
    validationPolicy: card?.validationPolicy || null,
    modelMessageContract: card?.modelMessageContract || null,
    structuredOutputContract: structuredOutputArtifacts.structuredOutputContract,
    issueRoutingHints: Array.isArray(card?.issueRoutingHints) ? card.issueRoutingHints : [],
    diagnostics: card?.diagnostics || null
  });
  const generationSourceSetId = readSourceSetId(generationObligations);
  const validationSourceSetId = readSourceSetId(validationObligations);
  const decisionPath = {
    contractSource: validationObligations?.source?.sourceRef || null,
    detectorSource: card?.diagnostics?.detectorSource || "pack_policy",
    sameObligationSource: Boolean(generationSourceSetId)
      && Boolean(validationSourceSetId)
      && generationSourceSetId === validationSourceSetId
  };
  const inputSourceTrace = compactObject({
    generationContractSource: generationObligations?.source || null,
    validationContractSource: validationObligations?.source || null,
    obligationContractSource: card?.obligationContract?.source || null,
    validationPolicySource: card?.validationPolicy?.source || null,
    detectorSource: decisionPath.detectorSource,
    sameObligationSource: decisionPath.sameObligationSource
  });

  return {
    schemaVersion: "tad_os_tr_v2_draft_check_execution_result_v1",
    nodeId: "tr-v2.draft_check",
    status: "execution_not_configured",
    cardPresent: true,
    obligationContractPresent: Boolean(card?.validationObligations || card?.obligationContract),
    issueRouteMatrixPresent: (Array.isArray(card?.issueRoutingHints) && card.issueRoutingHints.length > 0)
      || Boolean(card?.validationPolicy),
    validationContractSource: validationObligations?.source || null,
    validationContract,
    checkContract,
    structuredOutputContract: checkContract.structuredOutputContract || null,
    structuredOutputContractConflict: structuredOutputArtifacts.structuredOutputContractConflict,
    inputSourceTrace,
    checkerRequest: null,
    checkerResponse: null,
    checkResult: null,
    decisionPath,
    failureClass: "execution_not_configured",
    failureReason: "missing_checker_invoker",
    source: "tr-v2.run-draft-check-node"
  };
}

function buildAdmissionFailureResult(baseResult, failureClass, failureReason, extra = {}) {
  return {
    ...baseResult,
    status: "failed",
    checkerRequest: summarizeCheckerRequest(null, baseResult.validationContract, baseResult.checkContract),
    checkerResponse: null,
    checkResult: null,
    failureClass,
    failureReason,
    ...extra
  };
}

function readDraftCheckAdmissionFailure({ bundle, card, baseResult }) {
  const draftCheckGeneration = card?.generationObligations || null;
  const draftCheckValidation = card?.validationObligations || null;
  const firstDraftGeneration = bundle?.firstDraftCard?.generationObligations || null;
  const draftCheckGenerationSourceSetId = readSourceSetId(draftCheckGeneration);
  const draftCheckValidationSourceSetId = readSourceSetId(draftCheckValidation);

  if (!draftCheckGeneration) {
    return buildAdmissionFailureResult(
      baseResult,
      "missing_generation_obligations",
      "missing_draft_check_generation_obligations"
    );
  }

  if (!draftCheckValidation) {
    return buildAdmissionFailureResult(
      baseResult,
      "missing_validation_obligations",
      "missing_draft_check_validation_obligations"
    );
  }

  if (!draftCheckGenerationSourceSetId || !draftCheckValidationSourceSetId) {
    return buildAdmissionFailureResult(
      baseResult,
      "missing_obligation_source",
      "missing_draft_check_obligation_source"
    );
  }

  if (draftCheckGenerationSourceSetId !== draftCheckValidationSourceSetId) {
    return buildAdmissionFailureResult(
      baseResult,
      "obligation_source_mismatch",
      "draft_check_obligation_source_mismatch"
    );
  }

  if (firstDraftGeneration && !areComparableValuesEqual(firstDraftGeneration, draftCheckGeneration)) {
    return buildAdmissionFailureResult(
      baseResult,
      "generation_obligation_conflict",
      "draft_check_generation_obligations_conflict"
    );
  }

  return null;
}

function buildCheckerInvokerInput({
  bundle,
  generationContract,
  validationContract,
  checkContract,
  inputSourceTrace,
  currentDraft,
  firstDraftExecutionResult
}) {
  return {
    nodeId: "tr-v2.draft_check",
    nodeRuntimeConfig: bundle?.draftCheckCard?.nodeRuntimeConfig || null,
    generationContract,
    validationContract,
    checkContract,
    inputSourceTrace,
    currentDraft,
    firstDraftExecutionResult,
    source: "tr-v2.run-draft-check-node"
  };
}

function finalizeExecutionResult({ baseResult, invokerOutput }) {
  const routeMeta = invokerOutput?.routeMeta || null;
  const rawCheckResult = invokerOutput?.checkResult || null;
  const checkResult = normalizeCheckResult(
    rawCheckResult,
    baseResult.checkContract?.validationPolicy || null
  );
  const schemaValidation = validateCheckResultAgainstResponseSchema(
    checkResult,
    baseResult.structuredOutputContract
  );
  const checkerRequest = summarizeCheckerRequest(
    invokerOutput?.checkerRequest || null,
    baseResult.validationContract,
    baseResult.checkContract
  );
  const checkerResponse = summarizeCheckerResponse(
    invokerOutput?.checkerResponse || null,
    routeMeta,
    checkResult
  );

  if (routeMeta?.ok === false) {
    return {
      ...baseResult,
      status: "failed",
      checkerRequest,
      checkerResponse,
      checkResult,
      failureClass: routeMeta?.mappedFailureClass || routeMeta?.failureClass || routeMeta?.rawFailureClass || "checker_request_failed",
      failureReason: invokerOutput?.failureReason
        || routeMeta?.errorMessage
        || routeMeta?.providerErrorCode
        || routeMeta?.rawFailureClass
        || "checker_request_failed"
    };
  }

  if (!checkResult) {
    return {
      ...baseResult,
      status: "failed",
      checkerRequest,
      checkerResponse,
      checkResult: null,
      failureClass: "missing_check_result",
      failureReason: "missing_check_result"
    };
  }

  if (!hasUsableCheckResult(checkResult, baseResult.structuredOutputContract)) {
    return {
      ...baseResult,
      status: "failed",
      checkerRequest,
      checkerResponse,
      checkResult,
      failureClass: "invalid_check_result",
      failureReason: "invalid_check_result_status_missing"
    };
  }

  if (!hasNonEmptyString(rawCheckResult.status)) {
    return {
      ...baseResult,
      status: "failed",
      checkerRequest,
      checkerResponse,
      checkResult,
      failureClass: "invalid_check_result",
      failureReason: "invalid_check_result_status_missing"
    };
  }

  if (!schemaValidation.valid) {
    return {
      ...baseResult,
      status: "failed",
      checkerRequest,
      checkerResponse,
      checkResult,
      failureClass: "invalid_check_result",
      failureReason: "invalid_check_result_schema",
      missingContracts: schemaValidation.missingContracts
    };
  }

  return {
    ...baseResult,
    status: "executed",
    checkerRequest,
    checkerResponse,
    checkResult,
    failureClass: null,
    failureReason: null
  };
}

function buildInvokerFailureResult(baseResult, error) {
  return {
    ...baseResult,
    status: "failed",
    checkerRequest: summarizeCheckerRequest(null, baseResult.validationContract, baseResult.checkContract),
    checkerResponse: null,
    checkResult: null,
    failureClass: "checker_invocation_error",
    failureReason: error instanceof Error ? error.message : String(error || "checker_invocation_error")
  };
}

function buildSyntheticDraftCheckExecutionResult({
  runtimeExecutionBundleV2 = null,
  issues = [],
  repairPlan = null,
  checkerRequest = null,
  checkerResponse = null,
  source = "tr-v2.synthetic-draft-check"
} = {}) {
  const bundle = runtimeExecutionBundleV2 || null;
  if (!bundle) {
    return buildMissingRuntimeExecutionBundleResult();
  }

  const card = bundle?.draftCheckCard || null;
  if (!card) {
    return buildMissingCardResult();
  }

  const baseResult = buildBaseExecutionResult({
    bundle,
    card
  });
  const admissionFailure = readDraftCheckAdmissionFailure({
    bundle,
    card,
    baseResult
  });

  if (admissionFailure) {
    return admissionFailure;
  }

  if (baseResult.structuredOutputContractConflict) {
    return {
      ...baseResult,
      status: "failed",
      checkerRequest: summarizeCheckerRequest(null, baseResult.validationContract, baseResult.checkContract),
      checkerResponse: null,
      checkResult: null,
      failureClass: "structured_output_contract_conflict",
      failureReason: "structured_output_contract_conflict"
    };
  }

  if (!hasReadyCheckOutputContract(baseResult.structuredOutputContract)) {
    return {
      ...baseResult,
      status: "failed",
      checkerRequest: summarizeCheckerRequest(null, baseResult.validationContract, baseResult.checkContract),
      checkerResponse: null,
      checkResult: null,
      failureClass: "missing_check_output_contract",
      failureReason: "missing_check_output_contract"
    };
  }

  const checkResult = buildCheckResultFromIssues(issues, repairPlan);
  const normalizedCheckerRequest = summarizeCheckerRequest(
    checkerRequest || {
      checkerName: "tr-v2.synthetic-draft-check",
      checkMode: "synthetic_recovery",
      provider: "deterministic",
      modelName: null
    },
    baseResult.validationContract,
    baseResult.checkContract
  );
  const normalizedCheckerResponse = summarizeCheckerResponse(
    {
      elapsedMs: 0,
      httpStatus: null,
      semanticAssistUsed: true,
      semanticResolution: "synthetic_recovery",
      ...(isPlainObject(checkerResponse) ? checkerResponse : {})
    },
    {
      ok: true,
      elapsedMs: 0,
      httpStatus: null
    },
    checkResult
  );

  return {
    ...baseResult,
    status: "executed",
    checkerRequest: normalizedCheckerRequest,
    checkerResponse: normalizedCheckerResponse,
    checkResult,
    failureClass: null,
    failureReason: null,
    source
  };
}

function runDraftCheckNode({
  runtimeExecutionBundleV2 = null,
  checkerInvoker = null,
  currentDraft = null,
  firstDraftExecutionResult = null
} = {}) {
  const bundle = runtimeExecutionBundleV2 || null;
  if (!bundle) {
    return buildMissingRuntimeExecutionBundleResult();
  }

  const card = bundle?.draftCheckCard || null;
  if (!card) {
    return buildMissingCardResult();
  }

  const baseResult = buildBaseExecutionResult({
    bundle,
    card
  });
  const admissionFailure = readDraftCheckAdmissionFailure({
    bundle,
    card,
    baseResult
  });

  if (admissionFailure) {
    return admissionFailure;
  }

  if (baseResult.structuredOutputContractConflict) {
    return {
      ...baseResult,
      status: "failed",
      checkerRequest: summarizeCheckerRequest(null, baseResult.validationContract, baseResult.checkContract),
      checkerResponse: null,
      checkResult: null,
      failureClass: "structured_output_contract_conflict",
      failureReason: "structured_output_contract_conflict"
    };
  }

  if (!hasReadyCheckOutputContract(baseResult.structuredOutputContract)) {
    return {
      ...baseResult,
      status: "failed",
      checkerRequest: summarizeCheckerRequest(null, baseResult.validationContract, baseResult.checkContract),
      checkerResponse: null,
      checkResult: null,
      failureClass: "missing_check_output_contract",
      failureReason: "missing_check_output_contract"
    };
  }

  const invoker = typeof checkerInvoker === "function" ? checkerInvoker : null;

  if (!invoker) {
    return baseResult;
  }

  const invokerInput = buildCheckerInvokerInput({
    bundle,
    generationContract: card?.generationObligations || null,
    validationContract: baseResult.validationContract,
    checkContract: baseResult.checkContract,
    inputSourceTrace: baseResult.inputSourceTrace,
    currentDraft,
    firstDraftExecutionResult
  });

  try {
    const invokerOutput = invoker(invokerInput);
    if (isPromiseLike(invokerOutput)) {
      return invokerOutput
        .then((output) => finalizeExecutionResult({
          baseResult,
          invokerOutput: output
        }))
        .catch((error) => buildInvokerFailureResult(baseResult, error));
    }

    return finalizeExecutionResult({
      baseResult,
      invokerOutput
    });
  } catch (error) {
    return buildInvokerFailureResult(baseResult, error);
  }
}

module.exports = {
  runDraftCheckNode,
  buildSyntheticDraftCheckExecutionResult
};
