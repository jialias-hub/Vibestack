"use strict";

const { compactObject } = require("./local-utils");
const { renderModelFacingPrompt } = require("./model-facing-prompt-renderer");

function safeJsonLength(value) {
  return JSON.stringify(value || null).length;
}

function ratio(numerator, denominator) {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return null;
  }
  return Number((numerator / denominator).toFixed(4));
}

function sameArray(left, right) {
  if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) {
    return false;
  }
  return left.every((item, index) => item === right[index]);
}

function shallowClone(value) {
  if (Array.isArray(value)) {
    return value.map((item) => shallowClone(item));
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, shallowClone(item)]));
  }
  return value;
}

function isPlainObject(value = null) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function toPositiveInteger(value = null) {
  const numeric = Number(value);
  return Number.isInteger(numeric) && numeric > 0 ? numeric : null;
}

function readLimitValue(value = null) {
  const direct = toPositiveInteger(value);
  if (direct !== null) {
    return direct;
  }
  if (!isPlainObject(value)) {
    return null;
  }
  return toPositiveInteger(value.maxItems)
    || toPositiveInteger(value.limit)
    || toPositiveInteger(value.maxCount)
    || toPositiveInteger(value.count);
}

function readModelMessagePayloadPolicy(executablePromptPayload = null) {
  const policy = executablePromptPayload?.model_message_contract;
  if (!isPlainObject(policy)) {
    return null;
  }

  const candidates = [
    policy.promptPayloadPolicy,
    policy.payloadPolicy,
    policy.nodeMessagePolicy,
    policy.messagePayloadPolicy,
    policy.promptMaterialBudget,
    policy.materialBudget,
    policy.payloadBudget
  ];

  return candidates.find(isPlainObject) || null;
}

function readArrayBudget(payloadPolicy = null, fieldKeys = []) {
  if (!isPlainObject(payloadPolicy)) {
    return null;
  }

  const containers = [
    payloadPolicy.arrayLimits,
    payloadPolicy.fieldLimits,
    payloadPolicy.sectionLimits,
    payloadPolicy.materialLimits,
    payloadPolicy.arrayBudgets,
    payloadPolicy.fieldBudgets,
    payloadPolicy.sectionBudgets,
    payloadPolicy.materialBudgets,
    payloadPolicy
  ].filter(isPlainObject);

  for (const container of containers) {
    for (const fieldKey of fieldKeys) {
      const limit = readLimitValue(container[fieldKey]);
      if (limit !== null) {
        return limit;
      }
    }
  }

  return null;
}

function applyArrayBudget(value = [], payloadPolicy = null, fieldKeys = []) {
  const items = Array.isArray(value) ? value : [];
  const budget = readArrayBudget(payloadPolicy, fieldKeys);
  return budget === null ? items.slice() : items.slice(0, budget);
}

function countMessageDuplicateConstraints({ lockedContract, taskObjective, outputContract, generationBoundaries }) {
  let count = 0;

  if (sameArray(taskObjective?.wordBudgetRange, outputContract?.targetLengthRange)) {
    count += 1;
  }
  if (sameArray(generationBoundaries?.targetLengthRange, outputContract?.targetLengthRange)) {
    count += 1;
  }

  return count;
}

function normalizeTaskObjective(taskObjective = {}, lockedContract = {}, outputContract = {}) {
  const wordBudget = taskObjective?.wordBudget && typeof taskObjective.wordBudget === "object"
    ? taskObjective.wordBudget
    : {};
  const wordBudgetRange = [
    Number.isFinite(Number(wordBudget.min)) ? Number(wordBudget.min) : null,
    Number.isFinite(Number(wordBudget.max)) ? Number(wordBudget.max) : null
  ].filter((item) => item !== null);

  return compactObject({
    generationMode: taskObjective?.generationMode || null,
    targetAudience: taskObjective?.targetAudience || null,
    intentTargetRef: taskObjective?.intentTargetRef && taskObjective.intentTargetRef !== lockedContract?.intentTargetRef
      ? taskObjective.intentTargetRef
      : null,
    audienceTargetRef: taskObjective?.audienceTargetRef && taskObjective.audienceTargetRef !== lockedContract?.audienceTargetRef
      ? taskObjective.audienceTargetRef
      : null,
    wordBudgetRange: sameArray(wordBudgetRange, outputContract?.targetLengthRange) ? [] : wordBudgetRange
  });
}

function normalizeOutputContract(outputContract = {}) {
  return compactObject({
    titleWrapperPolicy: outputContract?.titleWrapperPolicy || null,
    titleExample: outputContract?.titleExample || null,
    titleInstruction: outputContract?.titleInstruction || null,
    paragraphPolicy: outputContract?.paragraphPolicy || null,
    sectionLabelPolicy: outputContract?.sectionLabelPolicy || null,
    languagePolicy: outputContract?.languagePolicy || null,
    targetLengthRange: Array.isArray(outputContract?.targetLengthRange)
      ? outputContract.targetLengthRange.slice()
      : [],
    maxActionPointCount: Number.isFinite(Number(outputContract?.maxActionPointCount))
      ? Number(outputContract.maxActionPointCount)
      : null
  });
}

function normalizeGenerationBoundaries(generationBoundaries = {}, outputContract = {}, payloadPolicy = null) {
  return compactObject({
    openingRequired: generationBoundaries?.openingRequired === true,
    closureRequired: generationBoundaries?.closureRequired === true,
    closureExecutionContract: compactObject({
      required: generationBoundaries?.closureExecutionContract?.required === true,
      acceptedSignals: Array.isArray(generationBoundaries?.closureExecutionContract?.acceptedSignals)
        ? applyArrayBudget(generationBoundaries.closureExecutionContract.acceptedSignals, payloadPolicy, [
          "generation_boundaries.closureExecutionContract.acceptedSignals",
          "closureExecutionContract.acceptedSignals",
          "closureAcceptedSignals",
          "acceptedSignals"
        ])
        : [],
      forbiddenClosureDrift: Array.isArray(generationBoundaries?.closureExecutionContract?.forbiddenClosureDrift)
        ? applyArrayBudget(generationBoundaries.closureExecutionContract.forbiddenClosureDrift, payloadPolicy, [
          "generation_boundaries.closureExecutionContract.forbiddenClosureDrift",
          "closureExecutionContract.forbiddenClosureDrift",
          "forbiddenClosureDrift"
        ])
        : []
    }),
    targetLengthRange: sameArray(generationBoundaries?.targetLengthRange, outputContract?.targetLengthRange)
      ? []
      : (Array.isArray(generationBoundaries?.targetLengthRange) ? generationBoundaries.targetLengthRange.slice() : []),
    maxActionClusters: Number.isFinite(Number(generationBoundaries?.maxActionClusters))
      ? Number(generationBoundaries.maxActionClusters)
      : null
  });
}

function normalizeGenerationObligations(generationObligations = {}, payloadPolicy = null) {
  const normalizeObligationItems = (items = []) => Array.isArray(items)
    ? items.map((item) => compactObject({
      obligationId: item?.obligationId || null,
      pointId: item?.pointId || null,
      coreMeaning: item?.coreMeaning || null,
      obligationLevel: item?.obligationLevel || null,
      requiredEvidenceSlots: Array.isArray(item?.requiredEvidenceSlots) ? item.requiredEvidenceSlots.slice() : [],
      forbiddenSubstitutions: Array.isArray(item?.forbiddenSubstitutions)
        ? applyArrayBudget(item.forbiddenSubstitutions, payloadPolicy, [
          "generation_obligations.forbiddenSubstitutions",
          "forbiddenSubstitutions"
        ])
        : [],
      optionalMergeHints: Array.isArray(item?.optionalMergeHints) ? item.optionalMergeHints.slice() : []
    }))
    : [];

  return compactObject({
    schemaVersion: generationObligations?.schemaVersion || null,
    required: normalizeObligationItems(generationObligations?.required),
    requiredWithoutOpeningPriority: normalizeObligationItems(
      generationObligations?.requiredWithoutOpeningPriority
    ),
    candidate: normalizeObligationItems(generationObligations?.candidate),
    optional: normalizeObligationItems(generationObligations?.optional),
    openingPriorityRequired: Array.isArray(generationObligations?.openingPriorityRequired)
      ? generationObligations.openingPriorityRequired.map((item) => compactObject({
        obligationId: item?.obligationId || null,
        pointId: item?.pointId || null,
        coreMeaning: item?.coreMeaning || null,
        openingLeadExample: item?.openingLeadExample || null,
        obligationLevel: item?.obligationLevel || null,
        requiredEvidenceSlots: Array.isArray(item?.requiredEvidenceSlots) ? item.requiredEvidenceSlots.slice() : [],
        presentationPriority: Number.isFinite(Number(item?.presentationPriority))
          ? Number(item.presentationPriority)
          : null
      }))
      : [],
    maxActionClusters: Number.isFinite(Number(generationObligations?.maxActionClusters))
      ? Number(generationObligations.maxActionClusters)
      : null,
    mergeHints: Array.isArray(generationObligations?.mergeHints)
      ? generationObligations.mergeHints.map((item) => compactObject({
        groupId: item?.groupId || null,
        pointIds: Array.isArray(item?.pointIds) ? item.pointIds.slice() : [],
        clusterBudget: Number.isFinite(Number(item?.clusterBudget)) ? Number(item.clusterBudget) : null
      }))
      : []
  });
}

function normalizeAdmittedFactMaterials(admittedFactMaterials = {}) {
  return compactObject({
    schemaVersion: admittedFactMaterials?.schemaVersion || null,
    materials: Array.isArray(admittedFactMaterials?.materials)
      ? admittedFactMaterials.materials.map((item) => compactObject({
        factId: item?.factId || null,
        factType: item?.factType || null,
        modelFacingSummary: item?.modelFacingSummary || item?.summary || item?.valueLabel || null
      }))
      : []
  });
}

function normalizeAudienceExecutionContract(audienceExecutionContract = {}, payloadPolicy = null) {
  const summarizeForbiddenAudienceDrift = (item = {}) => compactObject({
    transferType: item?.transferType || null,
    summary: item?.summary || null,
    repairHint: item?.repairHint || null,
    matchers: Array.isArray(item?.matchers) ? item.matchers.slice() : [],
    normalizationRules: Array.isArray(item?.normalizationRules) ? item.normalizationRules.slice() : []
  });
  return compactObject({
    speakerRole: audienceExecutionContract?.speakerRole || null,
    targetAudience: audienceExecutionContract?.targetAudience || null,
    toneRequirement: audienceExecutionContract?.toneRequirement || null,
    directAddressSignals: Array.isArray(audienceExecutionContract?.directAddressSignals)
      ? applyArrayBudget(audienceExecutionContract.directAddressSignals, payloadPolicy, [
        "audience_execution_contract.directAddressSignals",
        "directAddressSignals"
      ])
      : [],
    allowedHelpTargets: Array.isArray(audienceExecutionContract?.allowedHelpTargets)
      ? applyArrayBudget(audienceExecutionContract.allowedHelpTargets, payloadPolicy, [
        "audience_execution_contract.allowedHelpTargets",
        "allowedHelpTargets"
      ])
      : [],
    forbiddenAudienceDrift: Array.isArray(audienceExecutionContract?.forbiddenAudienceDrift)
      ? applyArrayBudget(audienceExecutionContract.forbiddenAudienceDrift, payloadPolicy, [
        "audience_execution_contract.forbiddenAudienceDrift",
        "forbiddenAudienceDrift"
      ]).map(summarizeForbiddenAudienceDrift)
      : []
  });
}

function normalizeModelFacingSections(executablePromptPayload = null) {
  const payloadPolicy = readModelMessagePayloadPolicy(executablePromptPayload);
  const lockedContract = shallowClone(executablePromptPayload?.locked_contract || {});
  const outputContract = normalizeOutputContract(executablePromptPayload?.output_contract || {});
  const taskObjective = normalizeTaskObjective(
    executablePromptPayload?.task_objective || {},
    lockedContract,
    outputContract
  );
  const generationBoundaries = normalizeGenerationBoundaries(
    executablePromptPayload?.generation_boundaries || {},
    outputContract,
    payloadPolicy
  );

  return compactObject({
    locked_contract: compactObject(lockedContract),
    task_objective: taskObjective,
    audience_execution_contract: normalizeAudienceExecutionContract(executablePromptPayload?.audience_execution_contract || {}, payloadPolicy),
    generation_obligations: normalizeGenerationObligations(executablePromptPayload?.generation_obligations || {}, payloadPolicy),
    admitted_fact_materials: normalizeAdmittedFactMaterials(executablePromptPayload?.admitted_fact_materials || {}),
    output_contract: outputContract,
    generation_boundaries: generationBoundaries
  });
}

function readModelMessagePolicy(executablePromptPayload = null) {
  const policy = executablePromptPayload?.model_message_contract;
  return policy && typeof policy === "object" ? policy : null;
}

function buildFirstDraftModelMessageContract({ executablePromptPayload = null } = {}) {
  const modelFacingSections = normalizeModelFacingSections(executablePromptPayload);
  const modelMessagePolicy = readModelMessagePolicy(executablePromptPayload);
  const renderedPrompt = renderModelFacingPrompt({
    modelMessagePolicy,
    modelFacingSections
  });
  const messages = renderedPrompt.messages;
  const systemMessage = messages.find((item) => item.role === "system")?.content || "";
  const userMessage = messages.find((item) => item.role === "user")?.content || "";
  const inputSourceTrace = shallowClone(executablePromptPayload?.inputSourceTrace || null);
  const duplicateConstraintCount = countMessageDuplicateConstraints({
    lockedContract: modelFacingSections.locked_contract,
    taskObjective: modelFacingSections.task_objective,
    outputContract: modelFacingSections.output_contract,
    generationBoundaries: modelFacingSections.generation_boundaries
  });

  return {
    schemaVersion: "tad_os_tr_v2_first_draft_model_message_contract_v1",
    nodeId: "tr-v2.first_draft",
    source: "tr-v2.build-first-draft-model-message-contract",
    messageContractStatus: renderedPrompt.status,
    messageMode: "policy_rendered_task_brief",
    firstDraftInputPrimarySource: inputSourceTrace?.firstDraftInputPrimarySource || executablePromptPayload?.payloadPrimarySource || null,
    promptContractSource: executablePromptPayload?.promptContractSource || null,
    inputSourceTrace,
    sectionOrder: renderedPrompt.sectionOrder,
    modelFacingSections,
    systemMessage,
    userMessage,
    messages,
    renderedModelFacingSections: renderedPrompt.renderedSections,
    messageLayerDiagnostics: {
      inputSource: "executablePromptPayload",
      messageUsesGenerationObligationsAsPrimary: true,
      messageUsesWeakBriefAsPrimary: false,
      messageUsesDiagnosticsAsPrimary: false,
      diagnosticsLeakedToModelFacing: false,
      duplicateConstraintCount,
      modelMessagePolicySource: modelMessagePolicy?.source || null,
      rendererPolicySource: renderedPrompt.diagnostics.rendererPolicySource || null,
      rendererMode: renderedPrompt.diagnostics.rendererMode || null,
      sectionTitleStyle: renderedPrompt.diagnostics.sectionTitleStyle || null,
      renderedSectionCount: renderedPrompt.diagnostics.renderedSectionCount || 0,
      missingModelFacingPathCount: renderedPrompt.diagnostics.missingModelFacingPathCount || 0,
      missingModelFacingPaths: renderedPrompt.diagnostics.missingModelFacingPaths || [],
      forbiddenFieldLeakCount: renderedPrompt.diagnostics.forbiddenFieldLeakCount || 0,
      forbiddenFieldLeaks: renderedPrompt.diagnostics.forbiddenFieldLeaks || [],
      traceFieldsSeparated: renderedPrompt.diagnostics.traceFieldsSeparated === true,
      traceFieldPolicy: renderedPrompt.diagnostics.traceFieldPolicy || null,
      missingContracts: renderedPrompt.diagnostics.missingContracts || []
    }
  };
}

function summarizeModelMessageContract(modelMessageContract = null) {
  const messages = Array.isArray(modelMessageContract?.messages) ? modelMessageContract.messages : [];
  const systemMessage = messages.find((item) => item?.role === "system")?.content || modelMessageContract?.systemMessage || "";
  const userMessage = messages.find((item) => item?.role === "user")?.content || modelMessageContract?.userMessage || "";
  const totalLength = systemMessage.length + userMessage.length;
  const generationObligations = modelMessageContract?.modelFacingSections?.generation_obligations || {};
  const admittedFacts = modelMessageContract?.modelFacingSections?.admitted_fact_materials || {};
  const audienceExecutionContract = modelMessageContract?.modelFacingSections?.audience_execution_contract || {};
  const generationBoundaries = modelMessageContract?.modelFacingSections?.generation_boundaries || {};
  const requiredItems = Array.isArray(generationObligations.required) ? generationObligations.required : [];
  const candidateItems = Array.isArray(generationObligations.candidate) ? generationObligations.candidate : [];
  const optionalItems = Array.isArray(generationObligations.optional) ? generationObligations.optional : [];
  const messageAudienceProjectionSummary = compactObject({
    speakerRolePresent: Boolean(audienceExecutionContract?.speakerRole),
    targetAudiencePresent: Boolean(audienceExecutionContract?.targetAudience),
    toneRequirementPresent: Boolean(audienceExecutionContract?.toneRequirement),
    directAddressSignalCount: Array.isArray(audienceExecutionContract?.directAddressSignals)
      ? audienceExecutionContract.directAddressSignals.length
      : 0,
    allowedHelpTargetCount: Array.isArray(audienceExecutionContract?.allowedHelpTargets)
      ? audienceExecutionContract.allowedHelpTargets.length
      : 0,
    forbiddenAudienceDriftCount: Array.isArray(audienceExecutionContract?.forbiddenAudienceDrift)
      ? audienceExecutionContract.forbiddenAudienceDrift.length
      : 0
  });
  const messageClosureProjectionSummary = compactObject({
    closureRequired: generationBoundaries?.closureExecutionContract?.required === true,
    acceptedSignalCount: Array.isArray(generationBoundaries?.closureExecutionContract?.acceptedSignals)
      ? generationBoundaries.closureExecutionContract.acceptedSignals.length
      : 0,
    forbiddenClosureDriftCount: Array.isArray(generationBoundaries?.closureExecutionContract?.forbiddenClosureDrift)
      ? generationBoundaries.closureExecutionContract.forbiddenClosureDrift.length
      : 0
  });
  const messageRequiredObligationStrengthSummary = compactObject({
    requiredCount: requiredItems.length,
    candidateCount: candidateItems.length,
    optionalCount: optionalItems.length,
    requiredEvidenceSlotCount: requiredItems.reduce((sum, item) => sum + (Array.isArray(item?.requiredEvidenceSlots) ? item.requiredEvidenceSlots.length : 0), 0),
    forbiddenSubstitutionCount: requiredItems.reduce((sum, item) => sum + (Array.isArray(item?.forbiddenSubstitutions) ? item.forbiddenSubstitutions.length : 0), 0),
    mergeHintCount: requiredItems.reduce((sum, item) => sum + (Array.isArray(item?.optionalMergeHints) ? item.optionalMergeHints.length : 0), 0)
  });

  return compactObject({
    messageSchemaVersion: modelMessageContract?.schemaVersion || null,
    messageSource: "tr-v2.modelMessageContract",
    firstDraftInputPrimarySource: modelMessageContract?.firstDraftInputPrimarySource || null,
    promptContractSource: modelMessageContract?.promptContractSource || null,
    inputUsesNeutralSelectionRefs: Boolean(
      modelMessageContract?.inputSourceTrace?.usesNeutralSelectionRefs === true
    ),
    roleCount: messages.length,
    sectionCount: Array.isArray(modelMessageContract?.sectionOrder) ? modelMessageContract.sectionOrder.length : 0,
    systemMessageLength: systemMessage.length,
    userMessageLength: userMessage.length,
    messageLength: totalLength,
    messageSections: Object.keys(modelMessageContract?.modelFacingSections || {}),
    generationObligationCount: (Array.isArray(generationObligations.required) ? generationObligations.required.length : 0)
      + (Array.isArray(generationObligations.candidate) ? generationObligations.candidate.length : 0)
      + (Array.isArray(generationObligations.optional) ? generationObligations.optional.length : 0),
    factMaterialCount: Array.isArray(admittedFacts.materials) ? admittedFacts.materials.length : 0,
    admittedFactCount: Array.isArray(admittedFacts.materials) ? admittedFacts.materials.length : 0,
    duplicateConstraintCount: modelMessageContract?.messageLayerDiagnostics?.duplicateConstraintCount || 0,
    diagnosticsLeakedToModelFacing: modelMessageContract?.messageLayerDiagnostics?.diagnosticsLeakedToModelFacing === true,
    messageUsesGenerationObligationsAsPrimary: modelMessageContract?.messageLayerDiagnostics?.messageUsesGenerationObligationsAsPrimary === true,
    messageUsesWeakBriefAsPrimary: modelMessageContract?.messageLayerDiagnostics?.messageUsesWeakBriefAsPrimary === true,
    messageUsesDiagnosticsAsPrimary: modelMessageContract?.messageLayerDiagnostics?.messageUsesDiagnosticsAsPrimary === true,
    messageAudienceProjectionSummary,
    messageClosureProjectionSummary,
    messageRequiredObligationStrengthSummary,
    messageConstraintStrengthDelta: {
      audienceProjectionStrengthened: messageAudienceProjectionSummary.speakerRolePresent === true
        && messageAudienceProjectionSummary.targetAudiencePresent === true
        && messageAudienceProjectionSummary.toneRequirementPresent === true,
      closureProjectionStrengthened: messageClosureProjectionSummary.closureRequired === true
        && messageClosureProjectionSummary.acceptedSignalCount > 0,
      obligationProjectionStrengthened: messageRequiredObligationStrengthSummary.requiredEvidenceSlotCount > 0
    },
    rawMessageLength: safeJsonLength(modelMessageContract?.messages || []),
    payloadToMessageCompressionRatio: ratio(totalLength, safeJsonLength(modelMessageContract?.modelFacingSections || {}))
  });
}

module.exports = {
  buildFirstDraftModelMessageContract,
  summarizeModelMessageContract
};
