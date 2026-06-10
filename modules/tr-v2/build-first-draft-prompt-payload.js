"use strict";

const { compactObject } = require("./local-utils");

function countArray(value) {
  return Array.isArray(value) ? value.length : 0;
}

function safeJsonLength(value) {
  return JSON.stringify(value || null).length;
}

function ratio(numerator, denominator) {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return null;
  }
  return Number((numerator / denominator).toFixed(4));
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

function readPromptPayloadPolicy(promptContract = null) {
  const promptMaterialPlan = isPlainObject(promptContract?.promptMaterialPlan)
    ? promptContract.promptMaterialPlan
    : null;
  const modelMessageContract = isPlainObject(promptContract?.modelMessageContract)
    ? promptContract.modelMessageContract
    : null;
  const promptPlanMessageContract = isPlainObject(promptMaterialPlan?.modelMessageContract)
    ? promptMaterialPlan.modelMessageContract
    : null;
  const candidates = [
    promptMaterialPlan?.promptPayloadPolicy,
    promptMaterialPlan?.payloadPolicy,
    promptMaterialPlan?.promptMaterialBudget,
    promptMaterialPlan?.materialBudget,
    promptMaterialPlan?.payloadBudget,
    promptPlanMessageContract?.promptPayloadPolicy,
    promptPlanMessageContract?.payloadPolicy,
    promptPlanMessageContract?.promptMaterialBudget,
    promptPlanMessageContract?.materialBudget,
    promptPlanMessageContract?.payloadBudget,
    modelMessageContract?.promptPayloadPolicy,
    modelMessageContract?.payloadPolicy,
    modelMessageContract?.promptMaterialBudget,
    modelMessageContract?.materialBudget,
    modelMessageContract?.payloadBudget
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

function pickWordBudget(promptContract = null) {
  const range = Array.isArray(promptContract?.outputConstraints?.outputContract?.targetLengthRange)
    ? promptContract.outputConstraints.outputContract.targetLengthRange
    : [];
  return compactObject({
    min: Number.isFinite(Number(range[0])) ? Number(range[0]) : null,
    max: Number.isFinite(Number(range[1])) ? Number(range[1]) : null
  });
}

function buildMinimalLockedContract(promptContract = null) {
  const selection = promptContract?.selection || {};
  return compactObject({
    packVariantRef: selection.packVariantRef || null,
    intentTargetRef: selection.intentTargetRef || null,
    audienceTargetRef: selection.audienceTargetRef || null,
    channelMode: selection.channelMode || null
  });
}

function buildMinimalTaskObjective(promptContract = null) {
  const selection = promptContract?.selection || {};
  const audienceExecutionContract = promptContract?.generationObligations?.audienceExecutionContract || {};
  return compactObject({
    generationMode: "first_draft",
    intentTargetRef: selection.intentTargetRef || null,
    audienceTargetRef: selection.audienceTargetRef || null,
    targetAudience: audienceExecutionContract?.targetAudience || null,
    wordBudget: pickWordBudget(promptContract)
  });
}

function buildMinimalAudienceExecutionContract(promptContract = null, payloadPolicy = null) {
  const audienceExecutionContract = promptContract?.generationObligations?.audienceExecutionContract || {};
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

function buildMinimalRequiredEvidenceSlots(point = {}) {
  if (Array.isArray(point?.requiredEvidenceSlots) && point.requiredEvidenceSlots.length > 0) {
    return point.requiredEvidenceSlots.slice();
  }
  return [];
}

function buildMinimalOpeningLeadExample(point = {}) {
  const explicitOpeningLeadExample = typeof point?.openingLeadExample === "string" && point.openingLeadExample.trim()
    ? point.openingLeadExample.trim()
    : null;
  return explicitOpeningLeadExample;
}

function buildMinimalObligationId(point = {}, level = "required_core") {
  const explicitObligationId = typeof point?.obligationId === "string" && point.obligationId.trim()
    ? point.obligationId
    : null;
  if (explicitObligationId) {
    return explicitObligationId;
  }

  const pointId = typeof point?.pointId === "string" && point.pointId.trim()
    ? point.pointId
    : null;
  return pointId ? `${level}:${pointId}` : null;
}

function buildMinimalCoreMeaning(point = {}) {
  const explicitCoreMeaning = typeof point?.coreMeaning === "string" && point.coreMeaning.trim()
    ? point.coreMeaning
    : null;
  if (explicitCoreMeaning) {
    return explicitCoreMeaning;
  }

  const semanticLabel = typeof point?.semanticLabel === "string" && point.semanticLabel.trim()
    ? point.semanticLabel
    : null;
  if (semanticLabel) {
    return semanticLabel;
  }
  return null;
}

function buildMinimalObligationEntry(point = {}, level = "required_core", mergeHintsByPointId = new Map(), payloadPolicy = null) {
  const pointId = typeof point?.pointId === "string" && point.pointId.trim()
    ? point.pointId
    : null;
  return compactObject({
    obligationId: buildMinimalObligationId(point, level),
    pointId,
    coreMeaning: buildMinimalCoreMeaning(point),
    openingLeadExample: buildMinimalOpeningLeadExample(point),
    obligationLevel: level,
    presentationPriority: Number.isFinite(Number(point?.presentationPriority))
      ? Number(point.presentationPriority)
      : null,
    requiredEvidenceSlots: buildMinimalRequiredEvidenceSlots(point),
    forbiddenSubstitutions: Array.isArray(point?.forbiddenSubstitutions)
      ? applyArrayBudget(point.forbiddenSubstitutions, payloadPolicy, [
        "generation_obligations.forbiddenSubstitutions",
        "forbiddenSubstitutions"
      ])
      : [],
    optionalMergeHints: pointId && mergeHintsByPointId.has(pointId)
      ? mergeHintsByPointId.get(pointId).map((item) => compactObject({
        groupId: item.groupId || null,
        clusterBudget: item.clusterBudget || null
      }))
      : []
  });
}

function buildMergeHintsMap(generationObligations = null) {
  const map = new Map();
  const groups = Array.isArray(generationObligations?.mergeablePointGroups)
    ? generationObligations.mergeablePointGroups
    : [];
  for (const group of groups) {
    const pointIds = Array.isArray(group?.pointIds) ? group.pointIds : [];
    for (const pointId of pointIds) {
      if (!pointId) {
        continue;
      }
      const existing = map.get(pointId) || [];
      existing.push({
        groupId: group.groupId || null,
        clusterBudget: group.clusterBudget || null
      });
      map.set(pointId, existing);
    }
  }
  return map;
}

function buildMinimalGenerationObligations(promptContract = null, payloadPolicy = null) {
  const generationObligations = promptContract?.generationObligations || null;
  const mergeHintsByPointId = buildMergeHintsMap(generationObligations);
  const required = Array.isArray(generationObligations?.requiredCorePoints)
    ? generationObligations.requiredCorePoints
      .map((point) => buildMinimalObligationEntry(point, "required_core", mergeHintsByPointId, payloadPolicy))
      .filter(Boolean)
    : [];
  const candidate = Array.isArray(generationObligations?.candidateCorePoints)
    ? generationObligations.candidateCorePoints
      .map((point) => buildMinimalObligationEntry(point, "candidate_guidance", mergeHintsByPointId, payloadPolicy))
      .filter(Boolean)
    : [];
  const optional = Array.isArray(generationObligations?.optionalSupportPoints)
    ? generationObligations.optionalSupportPoints
      .map((point) => buildMinimalObligationEntry(point, "optional_support", mergeHintsByPointId, payloadPolicy))
      .filter(Boolean)
    : [];
  const openingPriorityRequired = required.filter((point) => Number.isFinite(Number(point?.presentationPriority)) && Number(point.presentationPriority) > 0);
  const openingPriorityPointIds = new Set(
    openingPriorityRequired
      .map((point) => (typeof point?.pointId === "string" && point.pointId.trim() ? point.pointId.trim() : null))
      .filter(Boolean)
  );
  const requiredWithoutOpeningPriority = required.filter((point) => {
    const pointId = typeof point?.pointId === "string" && point.pointId.trim()
      ? point.pointId.trim()
      : null;
    return !pointId || !openingPriorityPointIds.has(pointId);
  });

  return compactObject({
    schemaVersion: "tad_os_tr_v2_minimal_generation_obligations_v1",
    required,
    requiredWithoutOpeningPriority,
    candidate,
    optional,
    openingPriorityRequired,
    maxActionClusters: generationObligations?.maxActionClusters || null,
    mergeHints: Array.isArray(generationObligations?.mergeablePointGroups)
      ? generationObligations.mergeablePointGroups.map((group) => compactObject({
        groupId: group.groupId || null,
        pointIds: Array.isArray(group.pointIds) ? group.pointIds.slice() : [],
        clusterBudget: group.clusterBudget || null
      }))
      : []
  });
}

function buildMinimalAdmittedFactMaterials(promptContract = null) {
  const factMaterialPlan = promptContract?.factMaterialPlan || null;
  const admittedFacts = Array.isArray(factMaterialPlan?.admittedFacts)
    ? factMaterialPlan.admittedFacts
      .filter((fact) => fact?.generationAllowed === true)
      .map((fact) => compactObject({
        factId: fact.factId || null,
        factType: fact.factType || null,
        modelFacingSummary: fact.modelFacingSummary || fact.summary || fact.valueLabel || null
      }))
      .filter((fact) => Object.keys(fact).length > 0)
    : [];
  return compactObject({
    schemaVersion: "tad_os_tr_v2_admitted_fact_materials_v1",
    materials: admittedFacts
  });
}

function buildMinimalOutputContract(promptContract = null) {
  const outputContract = promptContract?.outputConstraints?.outputContract || null;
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
    maxActionPointCount: outputContract?.maxActionPointCount || null
  });
}

function buildMinimalGenerationBoundaries(promptContract = null, payloadPolicy = null) {
  const generationObligations = promptContract?.generationObligations || null;
  return compactObject({
    openingRequired: generationObligations?.openingRequirement?.required === true,
    closureRequired: generationObligations?.closureRequirement?.required === true,
    closureExecutionContract: compactObject({
      required: generationObligations?.closureRequirement?.required === true,
      acceptedSignals: Array.isArray(generationObligations?.closureRequirement?.acceptedSignals)
        ? applyArrayBudget(generationObligations.closureRequirement.acceptedSignals, payloadPolicy, [
          "generation_boundaries.closureExecutionContract.acceptedSignals",
          "closureExecutionContract.acceptedSignals",
          "closureAcceptedSignals",
          "acceptedSignals"
        ])
        : [],
      forbiddenClosureDrift: []
    }),
    targetLengthRange: Array.isArray(generationObligations?.targetLengthRange)
      ? generationObligations.targetLengthRange.slice()
      : [],
    maxActionClusters: generationObligations?.maxActionClusters || null
  });
}

function countTraceSeparatedFields(promptContract = null) {
  let count = 0;
  if (promptContract?.obligationTrace?.obligationSource) {
    count += 1;
  }
  if (promptContract?.obligationTrace?.sourceSetId) {
    count += 1;
  }
  if (promptContract?.obligationTrace?.sameObligationSource !== undefined) {
    count += 1;
  }
  if (promptContract?.obligationTrace?.promptMaterialSource) {
    count += 1;
  }
  if (promptContract?.validationBoundarySummary) {
    count += 1;
  }
  if (promptContract?.promptMaterialPlan) {
    count += 1;
  }
  return count;
}

function countDuplicateConstraints(promptContract = null) {
  let count = 0;
  if (promptContract?.generationObligations?.targetLengthRange && promptContract?.outputConstraints?.outputContract?.targetLengthRange) {
    count += 1;
  }
  if (promptContract?.generationObligations?.maxActionClusters && promptContract?.outputConstraints?.outputContract?.maxActionPointCount) {
    count += 1;
  }
  return count;
}

function buildDiagnosticsPayload({ promptContract = null, executablePromptPayload = null } = {}) {
  const originalObligationLength = safeJsonLength(promptContract?.generationObligations || null);
  const minimalObligationLength = safeJsonLength(executablePromptPayload?.generation_obligations || null);
  const diagnosticsPayload = compactObject({
    schemaVersion: "tad_os_tr_v2_first_draft_diagnostics_payload_v1",
    node: "tr-v2.first_draft",
    promptContractMeta: compactObject({
      contractMode: promptContract?.contractMode || null,
      promptMaterialSource: promptContract?.obligationTrace?.promptMaterialSource || null
    }),
    obligationProvenance: compactObject({
      obligationSource: promptContract?.obligationTrace?.obligationSource || null,
      sourceSetId: promptContract?.obligationTrace?.sourceSetId || null,
      sameObligationSource: promptContract?.obligationTrace?.sameObligationSource === true
    }),
    validationBoundarySummary: promptContract?.validationBoundarySummary || null,
    promptMaterialPlan: promptContract?.promptMaterialPlan || null,
    executionTrace: compactObject({
      traceSeparatedCount: countTraceSeparatedFields(promptContract),
      duplicateConstraintCount: countDuplicateConstraints(promptContract),
      obligationCompressionRatio: ratio(minimalObligationLength, originalObligationLength)
    })
  });
  return diagnosticsPayload;
}

function buildExecutableFirstDraftPromptPayload({ promptContract = null } = {}) {
  const selection = promptContract?.selection || {};
  const payloadPolicy = readPromptPayloadPolicy(promptContract);
  return compactObject({
    schemaVersion: "tad_os_tr_v2_first_draft_executable_payload_v1",
    node: "tr-v2.first_draft",
    payloadMode: "generation_obligations_primary",
    payloadPrimarySource: promptContract?.inputSourceTrace?.firstDraftInputPrimarySource || "tr_v2_prompt_contract_primary",
    promptContractSource: promptContract?.inputSourceTrace?.promptContractSource || promptContract?.source || null,
    inputSourceTrace: promptContract?.inputSourceTrace || null,
    neutralSelectionRefs: compactObject({
      packVariantRef: selection.packVariantRef || null,
      intentTargetRef: selection.intentTargetRef || null,
      audienceTargetRef: selection.audienceTargetRef || null
    }),
    locked_contract: buildMinimalLockedContract(promptContract),
    task_objective: buildMinimalTaskObjective(promptContract),
    audience_execution_contract: buildMinimalAudienceExecutionContract(promptContract, payloadPolicy),
    generation_obligations: buildMinimalGenerationObligations(promptContract, payloadPolicy),
    admitted_fact_materials: buildMinimalAdmittedFactMaterials(promptContract),
    output_contract: buildMinimalOutputContract(promptContract),
    generation_boundaries: buildMinimalGenerationBoundaries(promptContract, payloadPolicy),
    model_message_contract: promptContract?.modelMessageContract || null
  });
}

function summarizeExecutablePromptPayload(executablePromptPayload = null) {
  const lockedContract = executablePromptPayload?.locked_contract || {};
  const taskObjective = executablePromptPayload?.task_objective || {};
  const outputContract = executablePromptPayload?.output_contract || {};
  const generationBoundaries = executablePromptPayload?.generation_boundaries || {};
  let duplicateConstraintCount = 0;
  if (
    Number.isFinite(Number(taskObjective?.wordBudget?.min))
    && Number.isFinite(Number(taskObjective?.wordBudget?.max))
    && Array.isArray(outputContract?.targetLengthRange)
    && outputContract.targetLengthRange[0] === Number(taskObjective.wordBudget.min)
    && outputContract.targetLengthRange[1] === Number(taskObjective.wordBudget.max)
  ) {
    duplicateConstraintCount += 1;
  }
  if (
    Array.isArray(generationBoundaries?.targetLengthRange)
    && Array.isArray(outputContract?.targetLengthRange)
    && generationBoundaries.targetLengthRange.length === outputContract.targetLengthRange.length
    && generationBoundaries.targetLengthRange.every((item, index) => item === outputContract.targetLengthRange[index])
  ) {
    duplicateConstraintCount += 1;
  }
  return compactObject({
    payloadSchemaVersion: executablePromptPayload?.schemaVersion || null,
    payloadSource: "tr-v2.executablePromptPayload",
    payloadPrimarySource: executablePromptPayload?.payloadPrimarySource || null,
    firstDraftInputPrimarySource: executablePromptPayload?.inputSourceTrace?.firstDraftInputPrimarySource || null,
    promptContractSource: executablePromptPayload?.promptContractSource || null,
    inputUsesNeutralSelectionRefs: Boolean(
      executablePromptPayload?.neutralSelectionRefs?.packVariantRef
      || executablePromptPayload?.neutralSelectionRefs?.intentTargetRef
      || executablePromptPayload?.neutralSelectionRefs?.audienceTargetRef
    ),
    generationObligationCount: countArray(executablePromptPayload?.generation_obligations?.required)
      + countArray(executablePromptPayload?.generation_obligations?.candidate)
      + countArray(executablePromptPayload?.generation_obligations?.optional),
    openingPriorityRequiredCount: countArray(executablePromptPayload?.generation_obligations?.openingPriorityRequired),
    obligationSource: "generation_obligations_primary",
    sourceSetId: null,
    sameObligationSource: null,
    factMaterialCount: countArray(executablePromptPayload?.admitted_fact_materials?.materials),
    admittedFactCount: countArray(executablePromptPayload?.admitted_fact_materials?.materials),
    promptPayloadLength: safeJsonLength(executablePromptPayload),
    promptPayloadSections: Object.keys(executablePromptPayload || {}),
    duplicateConstraintCount,
    messageAudienceProjectionSummary: compactObject({
      speakerRolePresent: Boolean(executablePromptPayload?.audience_execution_contract?.speakerRole),
      targetAudiencePresent: Boolean(executablePromptPayload?.audience_execution_contract?.targetAudience),
      toneRequirementPresent: Boolean(executablePromptPayload?.audience_execution_contract?.toneRequirement),
      forbiddenAudienceDriftCount: countArray(executablePromptPayload?.audience_execution_contract?.forbiddenAudienceDrift),
      directAddressSignalCount: countArray(executablePromptPayload?.audience_execution_contract?.directAddressSignals)
    }),
    messageClosureProjectionSummary: compactObject({
      closureRequired: executablePromptPayload?.generation_boundaries?.closureExecutionContract?.required === true,
      closureSignalCount: countArray(executablePromptPayload?.generation_boundaries?.closureExecutionContract?.acceptedSignals),
      forbiddenClosureDriftCount: countArray(executablePromptPayload?.generation_boundaries?.closureExecutionContract?.forbiddenClosureDrift)
    }),
    messageRequiredObligationStrengthSummary: compactObject({
      requiredCount: countArray(executablePromptPayload?.generation_obligations?.required),
      candidateCount: countArray(executablePromptPayload?.generation_obligations?.candidate),
      optionalCount: countArray(executablePromptPayload?.generation_obligations?.optional),
      requiredEvidenceSlotCount: (Array.isArray(executablePromptPayload?.generation_obligations?.required)
        ? executablePromptPayload.generation_obligations.required
        : []).reduce((sum, item) => sum + countArray(item?.requiredEvidenceSlots), 0),
      forbiddenSubstitutionCount: (Array.isArray(executablePromptPayload?.generation_obligations?.required)
        ? executablePromptPayload.generation_obligations.required
        : []).reduce((sum, item) => sum + countArray(item?.forbiddenSubstitutions), 0),
      mergeHintCount: (Array.isArray(executablePromptPayload?.generation_obligations?.required)
        ? executablePromptPayload.generation_obligations.required
        : []).reduce((sum, item) => sum + countArray(item?.optionalMergeHints), 0)
    }),
    promptPayloadUsesGenerationObligationsAsPrimary: true
  });
}

function summarizeDiagnosticsPayload(diagnosticsPayload = null) {
  return compactObject({
    payloadSchemaVersion: diagnosticsPayload?.schemaVersion || null,
    payloadSource: "tr-v2.diagnosticsPayload",
    promptPayloadLength: safeJsonLength(diagnosticsPayload),
    promptPayloadSections: Object.keys(diagnosticsPayload || {}),
    traceSeparatedCount: diagnosticsPayload?.executionTrace?.traceSeparatedCount || 0,
    duplicateConstraintCount: diagnosticsPayload?.executionTrace?.duplicateConstraintCount || 0,
    obligationCompressionRatio: diagnosticsPayload?.executionTrace?.obligationCompressionRatio ?? null
  });
}

module.exports = {
  buildExecutableFirstDraftPromptPayload,
  buildDiagnosticsPayload,
  summarizeExecutablePromptPayload,
  summarizeDiagnosticsPayload
};
