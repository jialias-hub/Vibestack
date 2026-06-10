"use strict";

const { compactObject } = require("./local-utils");

function countArray(value) {
  return Array.isArray(value) ? value.length : 0;
}

function normalizeSelection({ firstDraftCard = null } = {}) {
  const contextRef = firstDraftCard?.packSelectionRef
    || firstDraftCard?.requestAdaptationRef
    || null;

  return compactObject({
    contextRef,
    packSelectionRef: firstDraftCard?.packSelectionRef || contextRef,
    requestAdaptationRef: firstDraftCard?.requestAdaptationRef || contextRef
  });
}

function buildInputSourceTrace({
  selection = null
} = {}) {
  return {
    firstDraftInputPrimarySource: "tr_v2_prompt_contract_primary",
    promptContractSource: "tr-v2.build-first-draft-prompt-contract",
    usesNeutralSelectionRefs: Boolean(
      selection?.contextRef
      || selection?.packSelectionRef
      || selection?.requestAdaptationRef
    ),
    upstreamDependencyPaths: []
  };
}

function buildValidationBoundarySummary(validationObligations = null) {
  return compactObject({
    source: validationObligations?.source || null,
    requiredPointCount: countArray(validationObligations?.requiredPointIds),
    optionalPointCount: countArray(validationObligations?.optionalPointIds),
    formatRequirementCount: validationObligations?.formatRequirementCount || 0,
    forbiddenRuleCount: validationObligations?.forbiddenRuleCount || 0,
    blockingIssueTypes: Array.isArray(validationObligations?.blockingIssueTypes)
      ? validationObligations.blockingIssueTypes.slice()
      : []
  });
}

function buildFactMaterialPlan({
  factRequirements = null,
  admittedFacts = null
} = {}) {
  return compactObject({
    source: factRequirements?.source || admittedFacts?.source || null,
    requiredFactIds: Array.isArray(factRequirements?.requiredFactIds)
      ? factRequirements.requiredFactIds.slice()
      : [],
    requiredFactTypes: Array.isArray(factRequirements?.requiredFactTypes)
      ? factRequirements.requiredFactTypes.slice()
      : [],
    requiredFactCount: countArray(factRequirements?.requiredFactIds),
    admittedFactCount: countArray(admittedFacts?.admittedFacts),
    admittedFactsVisible: countArray(admittedFacts?.admittedFacts) > 0,
    admittedFacts: Array.isArray(admittedFacts?.admittedFacts)
      ? admittedFacts.admittedFacts.map((fact) => compactObject({
        factId: fact.factId || null,
        factType: fact.factType || null,
        admissionState: fact.admissionState || null,
        generationAllowed: fact.generationAllowed === true,
        sourceType: fact.sourceType || null,
        modelFacingSummary: fact.modelFacingSummary || fact.summary || fact.valueLabel || null
      }))
      : []
  });
}

function buildOutputConstraints({ outputContract = null, deliveryDecision = null } = {}) {
  return compactObject({
    outputContract: outputContract || null,
    deliveryDecision: deliveryDecision || null
  });
}

function buildFirstDraftPromptContract({
  firstDraftCard = null,
  draftCheckCard = null,
  finisherCard = null
} = {}) {
  const generationObligations = firstDraftCard?.generationObligations || null;
  const validationObligations = draftCheckCard?.validationObligations || null;
  const promptMaterialPlan = firstDraftCard?.promptMaterialPlan || null;
  const modelMessageContract = promptMaterialPlan?.modelMessageContract || null;
  const factRequirements = firstDraftCard?.factRequirements || null;
  const admittedFacts = firstDraftCard?.admittedFacts || null;
  const outputContract = firstDraftCard?.outputContract
    || generationObligations?.outputContract
    || null;
  const deliveryDecision = finisherCard?.deliveryDecision || null;
  const sameObligationSource = generationObligations?.source?.sourceSetId === validationObligations?.source?.sourceSetId;
  const generationRequiredCorePointCount = countArray(generationObligations?.requiredCorePoints);
  const generationCandidateCorePointCount = countArray(generationObligations?.candidateCorePoints);
  const generationOptionalSupportPointCount = countArray(generationObligations?.optionalSupportPoints);
  const generationObligationCount = generationRequiredCorePointCount
    + generationCandidateCorePointCount
    + generationOptionalSupportPointCount;
  const admittedFactCount = countArray(admittedFacts?.admittedFacts);
  const promptMaterialSource = firstDraftCard?.promptMaterialPlan
    ? "firstDraftCard.promptMaterialPlan"
    : null;
  const selection = normalizeSelection({ firstDraftCard });
  const inputSourceTrace = buildInputSourceTrace({
    selection
  });

  return {
    schemaVersion: "tad_os_tr_v2_first_draft_prompt_contract_v1",
    nodeId: "tr-v2.first_draft",
    contractMode: "structured_v2_prompt_contract",
    primaryInputSource: "tr_v2_prompt_contract_primary",
    selection,
    requestAdaptation: compactObject({
      contextRef: selection?.requestAdaptationRef || selection?.contextRef || null
    }),
    generationObligations: generationObligations || null,
    validationBoundarySummary: buildValidationBoundarySummary(validationObligations),
    promptMaterialPlan: promptMaterialPlan || null,
    modelMessageContract,
    factMaterialPlan: buildFactMaterialPlan({
      factRequirements,
      admittedFacts
    }),
    outputConstraints: buildOutputConstraints({
      outputContract,
      deliveryDecision
    }),
    obligationTrace: compactObject({
      obligationSource: generationObligations?.source || null,
      sourceSetId: generationObligations?.source?.sourceSetId || null,
      sameObligationSource,
      generationObligationCount,
      generationRequiredCorePointCount,
      generationCandidateCorePointCount,
      generationOptionalSupportPointCount,
      admittedFactCount,
      promptMaterialSource
    }),
    inputSourceTrace,
    source: "tr-v2.build-first-draft-prompt-contract"
  };
}

module.exports = {
  buildFirstDraftPromptContract
};
