"use strict";

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function hasKeys(value) {
  return isPlainObject(value) && Object.keys(value).length > 0;
}

function cloneJson(value) {
  if (value === null || value === undefined) {
    return value;
  }
  return JSON.parse(JSON.stringify(value));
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

function normalizeSourceSetId(obligations = null) {
  if (!hasKeys(obligations?.source)) {
    return null;
  }

  const sourceSetId = obligations.source.sourceSetId;
  return typeof sourceSetId === "string" && sourceSetId.trim().length > 0
    ? sourceSetId.trim()
    : null;
}

function isReadyActiveContextV2(activeContextV2 = null) {
  return isPlainObject(activeContextV2)
    && activeContextV2.schemaVersion === "tad_os_active_context_v2"
    && activeContextV2.formalInputPresent === true
    && activeContextV2.formalInputStatus === "ready"
    && typeof activeContextV2.contextId === "string"
    && activeContextV2.contextId.trim().length > 0
    && isPlainObject(activeContextV2.runtimePlan);
}

function readRuntimePlan(activeContextV2 = null) {
  return isPlainObject(activeContextV2?.runtimePlan)
    ? activeContextV2.runtimePlan
    : null;
}

function readCardContextRef(activeContextV2 = null) {
  return typeof activeContextV2?.contextId === "string" && activeContextV2.contextId.trim().length > 0
    ? activeContextV2.contextId.trim()
    : null;
}

function readOptionalObject(value = null) {
  return hasKeys(value) ? value : null;
}

function hasReadySourceSet(value = null) {
  return hasNonEmptySourceSetId(normalizeSourceSetId(value));
}

function hasPackPolicySource(value = null) {
  return hasPackPolicyIdentity(value);
}

function hasNonEmptyString(value = null) {
  return typeof value === "string" && value.trim().length > 0;
}

function hasPositiveNumber(value = null) {
  return Number.isFinite(Number(value)) && Number(value) > 0;
}

function hasPackPolicyBaseIdentity(value = null) {
  return hasKeys(value)
    && value.source === "pack_policy"
    && hasNonEmptyString(value.schemaVersion)
    && hasNonEmptyString(value.sourceSetId);
}

const FORMAL_OBLIGATION_SECTION_KEYS = new Set([
  "generation_obligations",
  "validation_obligations",
  "formal_obligations",
  "obligation_contract",
  "generation_obligation_contract",
  "validation_obligation_contract"
]);

function hasPackPolicyIdentity(value = null) {
  return hasPackPolicyBaseIdentity(value)
    && hasNonEmptyString(value.policyId);
}

function hasPackContractIdentity(value = null) {
  return hasPackPolicyBaseIdentity(value)
    && hasNonEmptyString(value.contractId);
}

function hasPackDecisionIdentity(value = null) {
  return hasPackPolicyBaseIdentity(value)
    && hasNonEmptyString(value.decisionId);
}

function listMissingIdentityFields(value = null, label, identityField) {
  const missing = [];
  if (!hasKeys(value)) {
    missing.push(label);
    return missing;
  }
  if (value.source !== "pack_policy") {
    missing.push(`${label}.source`);
  }
  for (const fieldName of ["schemaVersion", "sourceSetId", identityField]) {
    if (!hasNonEmptyString(value[fieldName])) {
      missing.push(`${label}.${fieldName}`);
    }
  }
  if (missing.length > 0 && !missing.includes(label)) {
    missing.unshift(label);
  }
  return missing;
}

function isFormalObligationSectionKey(value = null) {
  return hasNonEmptyString(value)
    && FORMAL_OBLIGATION_SECTION_KEYS.has(value.trim());
}

function hasFormalSectionOrder(contract = null) {
  return Array.isArray(contract?.sectionOrder)
    && contract.sectionOrder.some(isFormalObligationSectionKey);
}

function hasFormalModelFacingSection(contract = null) {
  return hasKeys(contract?.modelFacingSections)
    && Object.keys(contract.modelFacingSections).some(isFormalObligationSectionKey);
}

function normalizeFormalSectionKeys(value = null) {
  if (!Array.isArray(value)) {
    return [];
  }

  return Array.from(new Set(value.filter(isFormalObligationSectionKey).map((item) => item.trim())));
}

function readDeclaredFormalSectionKeys(contract = null) {
  const sectionKeys = [
    ...normalizeFormalSectionKeys(contract?.formalObligationConsumption?.sectionKeys),
    ...normalizeFormalSectionKeys(contract?.formalObligationConsumption?.sections),
    ...normalizeFormalSectionKeys(contract?.formalObligationSectionKeys),
    ...normalizeFormalSectionKeys(contract?.sectionOrder),
    ...(hasKeys(contract?.modelFacingSections)
      ? Object.keys(contract.modelFacingSections).filter(isFormalObligationSectionKey)
      : [])
  ];

  return Array.from(new Set(sectionKeys));
}

function contentCarriesFormalObligationSection(content = "") {
  if (!hasNonEmptyString(content)) {
    return false;
  }

  return Array.from(FORMAL_OBLIGATION_SECTION_KEYS).some((sectionKey) => (
    new RegExp(`(^|\\n)\\s*${sectionKey}\\s*=`).test(content)
  ));
}

function contentCarriesDeclaredFormalSection(content = "", sectionKeys = []) {
  if (!hasNonEmptyString(content) || sectionKeys.length === 0) {
    return false;
  }

  return sectionKeys.some((sectionKey) => (
    new RegExp(`(^|\\n)\\s*${sectionKey}\\s*=`).test(content)
  ));
}

function hasFormalObligationConsumptionPath(contract = null) {
  const declaredSectionKeys = readDeclaredFormalSectionKeys(contract);

  if (declaredSectionKeys.length === 0) {
    return false;
  }

  return hasFormalSectionOrder(contract)
    || hasFormalModelFacingSection(contract)
    || (Array.isArray(contract?.messages)
      && contract.messages.some((message) => contentCarriesDeclaredFormalSection(message?.content, declaredSectionKeys)))
    || contentCarriesDeclaredFormalSection(contract?.userMessage, declaredSectionKeys);
}

function hasNodeMessageContract(value = null) {
  const contract = value?.modelMessageContract
    || value;
  if (!hasPackContractIdentity(contract)) {
    return false;
  }

  if (!hasFormalObligationConsumptionPath(contract)) {
    return false;
  }

  const messagesReady = Array.isArray(contract.messages)
    && contract.messages.some((message) => (
      typeof message?.role === "string"
      && typeof message?.content === "string"
      && message.content.trim().length > 0
    ));
  const templateReady = typeof contract.systemMessage === "string"
    && contract.systemMessage.trim().length > 0
    && Array.isArray(contract.sectionOrder)
    && contract.sectionOrder.length > 0
    && hasFormalSectionOrder(contract);

  return messagesReady || templateReady;
}

function readFirstDraftMessageContract(value = null) {
  return value?.modelMessageContract || null;
}

function hasRendererSectionContract(section = null) {
  if (!hasKeys(section) || !hasNonEmptyString(section.sectionId) || !hasNonEmptyString(section.title)) {
    return false;
  }
  if (hasNonEmptyString(section.itemPath) && typeof section.itemPrefix !== "string") {
    return false;
  }

  return [
    section.path,
    section.itemPath,
    section.text
  ].some(hasNonEmptyString)
    || (Array.isArray(section.fields) && section.fields.some((field) => hasNonEmptyString(field?.path)));
}

function listMissingFirstDraftRendererContracts(promptMaterialPlan = null) {
  const contract = readFirstDraftMessageContract(promptMaterialPlan);
  const policy = contract?.rendererPolicy || null;
  const missingContracts = [];

  if (!hasNodeMessageContract(contract)) {
    missingContracts.push("firstDraftMessageContract");
  }
  missingContracts.push(...listMissingIdentityFields(
    contract,
    "firstDraftModelMessageContract",
    "contractId"
  ));
  if (!hasKeys(policy)) {
    missingContracts.push("firstDraftModelFacingRendererPolicy");
    return missingContracts;
  }
  missingContracts.push(...listMissingIdentityFields(
    policy,
    "firstDraftModelFacingRendererPolicy",
    "policyId"
  ));
  if (!hasNonEmptyString(policy.rendererMode)) {
    missingContracts.push("firstDraftModelFacingRendererPolicy.rendererMode");
  }
  if (!hasNonEmptyString(policy.sectionTitleStyle)) {
    missingContracts.push("firstDraftModelFacingRendererPolicy.sectionTitleStyle");
  }
  if (typeof policy.sectionSeparator !== "string") {
    missingContracts.push("firstDraftModelFacingRendererPolicy.sectionSeparator");
  }
  if (typeof policy.arraySeparator !== "string") {
    missingContracts.push("firstDraftModelFacingRendererPolicy.arraySeparator");
  }
  const sections = Array.isArray(policy.sectionRenderers)
    ? policy.sectionRenderers
    : [];
  if (sections.length === 0) {
    missingContracts.push("firstDraftModelFacingRendererPolicy.sectionRenderers");
  }
  if (!Array.isArray(policy.requiredSections) || policy.requiredSections.length === 0) {
    missingContracts.push("firstDraftModelFacingRendererPolicy.requiredSections");
  }
  if (sections.some((section) => !hasRendererSectionContract(section))) {
    missingContracts.push("firstDraftModelFacingRendererPolicy.sectionContract");
  }

  return Array.from(new Set(missingContracts));
}

function hasFirstDraftRendererContract(promptMaterialPlan = null) {
  return listMissingFirstDraftRendererContracts(promptMaterialPlan).length === 0;
}

function readNodeModelFacingContract(policy = null) {
  if (!hasKeys(policy)) {
    return null;
  }

  return hasKeys(policy.modelMessageContract) ? policy.modelMessageContract : null;
}

function listMissingNodeRendererContracts(policy = null, label = null) {
  const missingContracts = [];
  const contract = readNodeModelFacingContract(policy);
  const policyLabel = hasNonEmptyString(label) ? label : "node";

  missingContracts.push(...listMissingIdentityFields(
    contract,
    `${policyLabel}MessageContract`,
    "contractId"
  ));
  if (!hasKeys(contract?.rendererPolicy)) {
    missingContracts.push(`${policyLabel}ModelFacingRendererPolicy`);
    return Array.from(new Set(missingContracts));
  }
  missingContracts.push(...listMissingIdentityFields(
    contract.rendererPolicy,
    `${policyLabel}ModelFacingRendererPolicy`,
    "policyId"
  ));
  if (!hasNonEmptyString(contract.rendererPolicy.rendererMode)) {
    missingContracts.push(`${policyLabel}ModelFacingRendererPolicy.rendererMode`);
  }
  if (!hasNonEmptyString(contract.rendererPolicy.sectionTitleStyle)) {
    missingContracts.push(`${policyLabel}ModelFacingRendererPolicy.sectionTitleStyle`);
  }
  if (typeof contract.rendererPolicy.sectionSeparator !== "string") {
    missingContracts.push(`${policyLabel}ModelFacingRendererPolicy.sectionSeparator`);
  }
  if (typeof contract.rendererPolicy.arraySeparator !== "string") {
    missingContracts.push(`${policyLabel}ModelFacingRendererPolicy.arraySeparator`);
  }
  const sections = Array.isArray(contract.rendererPolicy.sectionRenderers)
    ? contract.rendererPolicy.sectionRenderers
    : [];
  if (sections.length === 0) {
    missingContracts.push(`${policyLabel}ModelFacingRendererPolicy.sectionRenderers`);
  }
  if (!Array.isArray(contract.rendererPolicy.requiredSections) || contract.rendererPolicy.requiredSections.length === 0) {
    missingContracts.push(`${policyLabel}ModelFacingRendererPolicy.requiredSections`);
  }
  if (sections.some((section) => !hasRendererSectionContract(section))) {
    missingContracts.push(`${policyLabel}ModelFacingRendererPolicy.sectionContract`);
  }

  return Array.from(new Set(missingContracts));
}

function hasNodeRendererContract(policy = null, label = null) {
  return listMissingNodeRendererContracts(policy, label).length === 0;
}

function firstPlainObject(candidates = []) {
  for (const candidate of candidates) {
    if (hasKeys(candidate)) {
      return candidate;
    }
  }
  return null;
}

function readStrategyPack(runtimeStrategyPack = null) {
  return hasKeys(runtimeStrategyPack) ? runtimeStrategyPack : null;
}

function readFinisherStrategy(runtimeStrategyPack = null) {
  const strategyPack = readStrategyPack(runtimeStrategyPack);
  return hasKeys(strategyPack?.nodeStrategies?.finisher)
    ? strategyPack.nodeStrategies.finisher
    : null;
}

function readDeliveryPolicy(runtimeStrategyPack = null) {
  const strategyPack = readStrategyPack(runtimeStrategyPack);
  return hasKeys(strategyPack?.delivery) ? strategyPack.delivery : null;
}

function readGuardrailPolicy(runtimeStrategyPack = null) {
  const strategyPack = readStrategyPack(runtimeStrategyPack);
  return hasKeys(strategyPack?.guardrail) ? strategyPack.guardrail : null;
}

function readFinisherMode(runtimePlan = null) {
  const finisherStrategy = readFinisherStrategy(runtimePlan?.runtimeStrategyPack);
  const mode = finisherStrategy?.mode || finisherStrategy?.executionMode;
  return hasNonEmptyString(mode) ? mode.trim() : null;
}

function hasDeterministicFinisherMode(runtimePlan = null) {
  const mode = readFinisherMode(runtimePlan);
  return mode === "deterministic" || mode === "deterministic_finalize";
}

function readRuntimeStrategyNode(runtimePlan = null, nodeName = null) {
  const strategy = runtimePlan?.runtimeStrategyPack?.nodeStrategies?.[nodeName] || null;
  return hasKeys(strategy) ? strategy : null;
}

function readStructuredOutputFromStrategy(strategyConfig = null) {
  const structuredOutput = strategyConfig?.structuredOutput || null;
  return hasKeys(structuredOutput) ? structuredOutput : null;
}

function mergeNodeRuntimeConfig(runtimePlan = null, nodeName = null) {
  const strategyConfig = readRuntimeStrategyNode(runtimePlan, nodeName);
  if (!hasKeys(strategyConfig)) {
    return null;
  }

  const merged = cloneJson(strategyConfig);
  if (hasKeys(readStructuredOutputFromStrategy(strategyConfig))) {
    merged.structuredOutput = cloneJson(readStructuredOutputFromStrategy(strategyConfig));
  }
  if (!merged.thinkingType && hasNonEmptyString(strategyConfig?.reasoningMode)) {
    merged.thinkingType = strategyConfig.reasoningMode;
  }
  if (!merged.mode && hasNonEmptyString(strategyConfig?.executionMode)) {
    merged.mode = strategyConfig.executionMode;
  }
  merged.source = "runtime_strategy_pack";
  merged.runtimeStrategySource = "pack_policy";

  return compactObject(merged);
}

function hasNodeRuntimeConfig(runtimePlan = null, nodeName = null) {
  const strategyConfig = readRuntimeStrategyNode(runtimePlan, nodeName);
  if (!hasKeys(strategyConfig)) {
    return false;
  }

  const config = mergeNodeRuntimeConfig(runtimePlan, nodeName);
  return hasNonEmptyString(config.provider)
    && hasNonEmptyString(config.modelName)
    && hasPositiveNumber(config.timeoutMs)
    && hasPositiveNumber(config.maxTokens);
}

function hasNodeStructuredOutputContract(runtimePlan = null, nodeName = null) {
  const config = mergeNodeRuntimeConfig(runtimePlan, nodeName);
  const structuredOutput = config?.structuredOutput || null;
  if (!hasPackPolicyIdentity(structuredOutput)) {
    return false;
  }

  if (nodeName === "firstDraft"
    && structuredOutput.outputMode === "plain_text"
    && structuredOutput.responseFormat === "text") {
    return true;
  }

  const schemaRequired = Array.isArray(structuredOutput.responseSchema?.required)
    ? structuredOutput.responseSchema.required
    : [];
  const statusValues = Array.isArray(structuredOutput.responseSchema?.properties?.status?.enum)
    ? structuredOutput.responseSchema.properties.status.enum
    : [];
  const baseReady = hasNonEmptyString(structuredOutput.schemaVersion)
    && hasNonEmptyString(structuredOutput.policyId)
    && hasNonEmptyString(structuredOutput.sourceSetId)
    && hasNonEmptyString(structuredOutput.outputMode)
    && hasNonEmptyString(structuredOutput.responseFormat)
    && hasKeys(structuredOutput.responseSchema);

  if (!baseReady) {
    return false;
  }

  if (nodeName === "draftCheck") {
    return structuredOutput.outputMode === "structured_json"
      && structuredOutput.responseFormat === "json_schema"
      && schemaRequired.includes("status")
      && schemaRequired.includes("issues")
      && statusValues.includes("pass")
      && statusValues.includes("fail");
  }

  return true;
}

function hasNodeRuntimeContract(runtimePlan = null, nodeName = null) {
  return hasNodeRuntimeConfig(runtimePlan, nodeName)
    && hasNodeStructuredOutputContract(runtimePlan, nodeName);
}

function hasDeterministicFinisherRuntimeContract(runtimePlan = null) {
  const config = mergeNodeRuntimeConfig(runtimePlan, "finisher");
  return hasKeys(config) && hasNodeStructuredOutputContract(runtimePlan, "finisher");
}

function listMissingNodeRuntimeContracts(runtimePlan = null, nodeName = null) {
  const missingContracts = [];
  const strategyPath = `runtimeStrategyPack.nodeStrategies.${nodeName}`;
  const strategyConfig = readRuntimeStrategyNode(runtimePlan, nodeName);
  if (!hasKeys(strategyConfig)) {
    missingContracts.push(strategyPath);
    return Array.from(new Set(missingContracts));
  }
  const config = mergeNodeRuntimeConfig(runtimePlan, nodeName);

  if (!hasKeys(config)) {
    missingContracts.push(strategyPath);
    return Array.from(new Set(missingContracts));
  }
  if (!hasNonEmptyString(config.provider)) {
    missingContracts.push(`${strategyPath}.provider`);
  }
  if (!hasNonEmptyString(config.modelName)) {
    missingContracts.push(`${strategyPath}.modelName`);
  }
  if (!hasPositiveNumber(config.timeoutMs)) {
    missingContracts.push(`${strategyPath}.timeoutMs`);
  }
  if (!hasPositiveNumber(config.maxTokens)) {
    missingContracts.push(`${strategyPath}.maxTokens`);
  }
  const structuredOutput = config.structuredOutput || null;
  missingContracts.push(...listMissingIdentityFields(
    structuredOutput,
    `${strategyPath}.structuredOutput`,
    "policyId"
  ));
  if (!hasNonEmptyString(structuredOutput?.outputMode)) {
    missingContracts.push(`${strategyPath}.structuredOutput.outputMode`);
  }
  if (!hasNonEmptyString(structuredOutput?.responseFormat)) {
    missingContracts.push(`${strategyPath}.structuredOutput.responseFormat`);
  }
  if (nodeName === "firstDraft"
    && structuredOutput?.outputMode === "plain_text"
    && structuredOutput?.responseFormat === "text") {
    return Array.from(new Set(missingContracts));
  }
  if (!hasKeys(structuredOutput?.responseSchema)) {
    missingContracts.push(`${strategyPath}.structuredOutput.responseSchema`);
  }
  if (nodeName === "draftCheck") {
    const schemaRequired = Array.isArray(structuredOutput?.responseSchema?.required)
      ? structuredOutput.responseSchema.required
      : [];
    const statusValues = Array.isArray(structuredOutput?.responseSchema?.properties?.status?.enum)
      ? structuredOutput.responseSchema.properties.status.enum
      : [];
    if (structuredOutput?.outputMode !== "structured_json") {
      missingContracts.push(`${strategyPath}.structuredOutput.outputMode.structured_json`);
    }
    if (structuredOutput?.responseFormat !== "json_schema") {
      missingContracts.push(`${strategyPath}.structuredOutput.responseFormat.json_schema`);
    }
    if (!schemaRequired.includes("status")) {
      missingContracts.push(`${strategyPath}.structuredOutput.responseSchema.required.status`);
    }
    if (!schemaRequired.includes("issues")) {
      missingContracts.push(`${strategyPath}.structuredOutput.responseSchema.required.issues`);
    }
    if (!statusValues.includes("pass") || !statusValues.includes("fail")) {
      missingContracts.push(`${strategyPath}.structuredOutput.responseSchema.status.enum`);
    }
  }

  return Array.from(new Set(missingContracts));
}

function listMissingDeterministicFinisherRuntimeContracts(runtimePlan = null) {
  const missingContracts = [];
  const strategyPath = "runtimeStrategyPack.nodeStrategies.finisher";
  const strategyConfig = readRuntimeStrategyNode(runtimePlan, "finisher");
  if (!hasKeys(strategyConfig)) {
    missingContracts.push(strategyPath);
    return Array.from(new Set(missingContracts));
  }
  const config = mergeNodeRuntimeConfig(runtimePlan, "finisher");
  if (!hasKeys(config)) {
    missingContracts.push(strategyPath);
    return Array.from(new Set(missingContracts));
  }

  const structuredOutput = config.structuredOutput || null;
  missingContracts.push(...listMissingIdentityFields(
    structuredOutput,
    `${strategyPath}.structuredOutput`,
    "policyId"
  ));
  if (!hasNonEmptyString(structuredOutput?.outputMode)) {
    missingContracts.push(`${strategyPath}.structuredOutput.outputMode`);
  }
  if (!hasNonEmptyString(structuredOutput?.responseFormat)) {
    missingContracts.push(`${strategyPath}.structuredOutput.responseFormat`);
  }
  if (!hasKeys(structuredOutput?.responseSchema)) {
    missingContracts.push(`${strategyPath}.structuredOutput.responseSchema`);
  }

  return Array.from(new Set(missingContracts));
}

function hasNonEmptySourceSetId(value = null) {
  return hasNonEmptyString(value);
}

function hasAlignedObligationSources(runtimePlan = null) {
  const generationSourceSetId = normalizeSourceSetId(runtimePlan?.generationObligations);
  const validationSourceSetId = normalizeSourceSetId(runtimePlan?.validationObligations);

  return hasNonEmptySourceSetId(generationSourceSetId)
    && hasNonEmptySourceSetId(validationSourceSetId)
    && generationSourceSetId === validationSourceSetId;
}

function hasFirstDraftContract(runtimePlan = null) {
  return hasReadySourceSet(runtimePlan?.generationObligations)
    && hasPackPolicySource(runtimePlan?.promptMaterialPlan)
    && hasNodeMessageContract(runtimePlan?.promptMaterialPlan)
    && hasFirstDraftRendererContract(runtimePlan?.promptMaterialPlan)
    && hasNodeRuntimeContract(runtimePlan, "firstDraft");
}

function hasDraftCheckContract(runtimePlan = null) {
  return hasReadySourceSet(runtimePlan?.generationObligations)
    && hasReadySourceSet(runtimePlan?.validationObligations)
    && hasPackPolicySource(runtimePlan?.validationPolicy)
    && hasNodeMessageContract(runtimePlan?.validationPolicy)
    && hasNodeRendererContract(runtimePlan?.validationPolicy, "draftCheck")
    && hasAlignedObligationSources(runtimePlan)
    && hasNodeRuntimeContract(runtimePlan, "draftCheck");
}

function hasRepairContract(runtimePlan = null) {
  return hasReadySourceSet(runtimePlan?.generationObligations)
    && hasReadySourceSet(runtimePlan?.validationObligations)
    && hasAlignedObligationSources(runtimePlan)
    && hasPackPolicySource(runtimePlan?.repairPolicy)
    && hasNodeRendererContract(runtimePlan?.repairPolicy, "repair")
    && hasPackPolicySource(runtimePlan?.failurePolicy)
    && hasNodeRuntimeContract(runtimePlan, "repair");
}

function hasFinisherContract(runtimePlan = null) {
  const deterministicFinisher = hasDeterministicFinisherMode(runtimePlan);
  return hasReadySourceSet(runtimePlan?.generationObligations)
    && hasReadySourceSet(runtimePlan?.validationObligations)
    && hasAlignedObligationSources(runtimePlan)
    && hasPackDecisionIdentity(runtimePlan?.deliveryDecision)
    && (deterministicFinisher || hasNodeRendererContract(runtimePlan?.deliveryDecision, "finisher"))
    && hasPackPolicySource(runtimePlan?.failurePolicy)
    && (deterministicFinisher
      ? hasDeterministicFinisherRuntimeContract(runtimePlan)
      : hasNodeRuntimeContract(runtimePlan, "finisher"));
}

function buildFirstDraftCardV2({ activeContextV2 = null } = {}) {
  const runtimePlan = readRuntimePlan(activeContextV2);
  if (!isReadyActiveContextV2(activeContextV2) || !hasFirstDraftContract(runtimePlan)) {
    return null;
  }

  const generationObligations = cloneJson(runtimePlan.generationObligations);
  const factRequirements = cloneJson(readOptionalObject(runtimePlan.factRequirements));

  return compactObject({
    schemaVersion: "tad_os_first_draft_card_v2",
    nodeId: "tr-v2.first_draft",
    packSelectionRef: readCardContextRef(activeContextV2),
    requestAdaptationRef: readCardContextRef(activeContextV2),
    generationObligations,
    promptMaterialPlan: cloneJson(runtimePlan.promptMaterialPlan),
    nodeRuntimeConfig: cloneJson(mergeNodeRuntimeConfig(runtimePlan, "firstDraft")),
    structuredOutputContract: cloneJson(mergeNodeRuntimeConfig(runtimePlan, "firstDraft")?.structuredOutput),
    runtimeStrategyPack: cloneJson(runtimePlan.runtimeStrategyPack),
    factRequirements,
    admittedFacts: cloneJson(readOptionalObject(runtimePlan.admittedFacts)),
    outputContract: cloneJson(generationObligations.outputContract),
    promptContractSummary: compactObject({
      contractMode: "structured_runtime_contract",
      obligationSource: cloneJson(generationObligations.source || null),
      promptMaterialSource: runtimePlan.promptMaterialPlan.source,
      factRequirementSource: factRequirements
        ? (factRequirements.source || null)
        : null
    }),
    diagnostics: {
      source: "rnc-v2",
      contractReady: true
    }
  });
}

function buildDraftCheckCardV2({ activeContextV2 = null } = {}) {
  const runtimePlan = readRuntimePlan(activeContextV2);
  if (!isReadyActiveContextV2(activeContextV2) || !hasDraftCheckContract(runtimePlan)) {
    return null;
  }

  const generationObligations = cloneJson(runtimePlan.generationObligations);
  const validationObligations = cloneJson(runtimePlan.validationObligations);
  const generationSourceSetId = normalizeSourceSetId(generationObligations);
  const validationSourceSetId = normalizeSourceSetId(validationObligations);
  const aligned = generationSourceSetId && validationSourceSetId
    ? generationSourceSetId === validationSourceSetId
    : null;

  return compactObject({
    schemaVersion: "tad_os_draft_check_card_v2",
    nodeId: "tr-v2.draft_check",
    packSelectionRef: readCardContextRef(activeContextV2),
    generationObligations,
    validationObligations,
    validationPolicy: cloneJson(runtimePlan.validationPolicy),
    nodeRuntimeConfig: cloneJson(mergeNodeRuntimeConfig(runtimePlan, "draftCheck")),
    structuredOutputContract: cloneJson(mergeNodeRuntimeConfig(runtimePlan, "draftCheck")?.structuredOutput),
    runtimeStrategyPack: cloneJson(runtimePlan.runtimeStrategyPack),
    modelMessageContract: cloneJson(
      runtimePlan.validationPolicy?.modelMessageContract || null
    ),
    diagnostics: compactObject({
      source: "rnc-v2",
      generationValidationSourceAligned: aligned,
      detectorSource: runtimePlan.validationPolicy?.source || null
    })
  });
}

function buildRepairCardV2({ activeContextV2 = null } = {}) {
  const runtimePlan = readRuntimePlan(activeContextV2);
  if (!isReadyActiveContextV2(activeContextV2) || !hasRepairContract(runtimePlan)) {
    return null;
  }

  return compactObject({
    schemaVersion: "tad_os_repair_card_v2",
    nodeId: "tr-v2.repair",
    packSelectionRef: readCardContextRef(activeContextV2),
    generationObligations: cloneJson(runtimePlan.generationObligations),
    validationObligations: cloneJson(runtimePlan.validationObligations),
    repairPolicy: cloneJson(runtimePlan.repairPolicy),
    nodeRuntimeConfig: cloneJson(mergeNodeRuntimeConfig(runtimePlan, "repair")),
    structuredOutputContract: cloneJson(mergeNodeRuntimeConfig(runtimePlan, "repair")?.structuredOutput),
    runtimeStrategyPack: cloneJson(runtimePlan.runtimeStrategyPack),
    repairContract: cloneJson(
      runtimePlan.repairPolicy?.modelMessageContract || null
    ),
    failurePolicy: cloneJson(runtimePlan.failurePolicy),
    diagnostics: compactObject({
      source: "rnc-v2",
      repairPolicySource: runtimePlan.repairPolicy?.source || null,
      failurePolicySource: runtimePlan.failurePolicy?.source || null,
      runtimeStrategyPackSource: runtimePlan.runtimeStrategyPack?.source || null
    })
  });
}

function buildFinisherCardV2({ activeContextV2 = null } = {}) {
  const runtimePlan = readRuntimePlan(activeContextV2);
  if (!isReadyActiveContextV2(activeContextV2) || !hasFinisherContract(runtimePlan)) {
    return null;
  }

  const deliveryDecision = cloneJson(runtimePlan.deliveryDecision);
  const finisherStrategy = readFinisherStrategy(runtimePlan.runtimeStrategyPack);
  const deliveryPolicy = readDeliveryPolicy(runtimePlan.runtimeStrategyPack);
  const guardrailPolicy = readGuardrailPolicy(runtimePlan.runtimeStrategyPack);

  return compactObject({
    schemaVersion: "tad_os_finisher_card_v2",
    nodeId: "tr-v2.finisher",
    packSelectionRef: readCardContextRef(activeContextV2),
    generationObligations: cloneJson(runtimePlan.generationObligations),
    validationObligations: cloneJson(runtimePlan.validationObligations),
    deliveryDecision,
    runtimeStrategyPack: cloneJson(runtimePlan.runtimeStrategyPack),
    nodeRuntimeConfig: cloneJson(mergeNodeRuntimeConfig(runtimePlan, "finisher")),
    structuredOutputContract: cloneJson(mergeNodeRuntimeConfig(runtimePlan, "finisher")?.structuredOutput),
    finisherPolicy: cloneJson(runtimePlan.deliveryDecision?.finisherPolicy || null),
    modelMessageContract: cloneJson(
      runtimePlan.deliveryDecision?.modelMessageContract || null
    ),
    failurePolicy: cloneJson(runtimePlan.failurePolicy),
    diagnostics: compactObject({
      source: "rnc-v2",
      deliveryDecisionSource: runtimePlan.deliveryDecision?.source || null,
      failurePolicySource: runtimePlan.failurePolicy?.source || null,
      finisherMode: finisherStrategy?.mode || null,
      deliveryPolicyMode: deliveryPolicy?.mode || null,
      guardrailPolicyMode: guardrailPolicy?.mode
        || guardrailPolicy?.postFinisherCheckMode
        || null
    })
  });
}

function buildRuntimeExecutionBundleV2({ activeContextV2 = null } = {}) {
  const runtimePlan = readRuntimePlan(activeContextV2);
  const firstDraftCard = buildFirstDraftCardV2({ activeContextV2 });
  const draftCheckCard = buildDraftCheckCardV2({ activeContextV2 });
  const repairCard = buildRepairCardV2({ activeContextV2 });
  const finisherCard = buildFinisherCardV2({ activeContextV2 });
  const projectedCards = compactObject({
    firstDraftCard,
    draftCheckCard,
    repairCard,
    finisherCard
  });
  const cardNames = Object.keys(projectedCards);
  const missingCardNames = [
    "firstDraftCard",
    "draftCheckCard",
    "repairCard",
    "finisherCard"
  ].filter((cardName) => !cardNames.includes(cardName));
  const missingContracts = [];
  if (!isReadyActiveContextV2(activeContextV2)) {
    missingContracts.push("activeContextV2");
  }
  if (!firstDraftCard) {
    missingContracts.push(
      "generationObligations",
      "promptMaterialPlan",
      ...listMissingIdentityFields(runtimePlan?.promptMaterialPlan, "promptMaterialPlan", "policyId"),
      ...(hasNodeMessageContract(runtimePlan?.promptMaterialPlan) ? [] : ["firstDraftMessageContract"]),
      ...listMissingFirstDraftRendererContracts(runtimePlan?.promptMaterialPlan),
      ...listMissingNodeRuntimeContracts(runtimePlan, "firstDraft")
    );
  }
  if (!draftCheckCard) {
    missingContracts.push(
      "validationObligations",
      "validationPolicy",
      ...listMissingIdentityFields(runtimePlan?.validationPolicy, "validationPolicy", "policyId"),
      "draftCheckModelMessageContract",
      ...listMissingNodeRendererContracts(runtimePlan?.validationPolicy, "draftCheck"),
      "alignedObligationSources",
      ...listMissingNodeRuntimeContracts(runtimePlan, "draftCheck")
    );
  }
  if (!repairCard) {
    missingContracts.push(
      "repairPolicy",
      ...listMissingIdentityFields(runtimePlan?.repairPolicy, "repairPolicy", "policyId"),
      ...listMissingNodeRendererContracts(runtimePlan?.repairPolicy, "repair"),
      "failurePolicy",
      ...listMissingIdentityFields(runtimePlan?.failurePolicy, "failurePolicy", "policyId"),
      ...listMissingNodeRuntimeContracts(runtimePlan, "repair"),
      "alignedObligationSources"
    );
  }
  if (!finisherCard) {
    const deterministicFinisher = hasDeterministicFinisherMode(runtimePlan);
    missingContracts.push(
      "deliveryDecision",
      ...listMissingIdentityFields(runtimePlan?.deliveryDecision, "deliveryDecision", "decisionId"),
      "failurePolicy",
      ...listMissingIdentityFields(runtimePlan?.failurePolicy, "failurePolicy", "policyId"),
      "alignedObligationSources",
      ...(deterministicFinisher
        ? []
        : listMissingNodeRendererContracts(runtimePlan?.deliveryDecision, "finisher")),
      ...(deterministicFinisher
        ? listMissingDeterministicFinisherRuntimeContracts(runtimePlan)
        : listMissingNodeRuntimeContracts(runtimePlan, "finisher"))
    );
  }
  const activeContextRef = readCardContextRef(activeContextV2);
  const bundle = compactObject({
    schemaVersion: "tad_os_runtime_execution_bundle_v2",
    activeContextRef,
    ...projectedCards,
    sourceRefs: activeContextV2 ? ["activeContextV2"] : []
  });

  return {
    ...bundle,
    bundleSummary: {
      bundlePresent: isReadyActiveContextV2(activeContextV2) && missingCardNames.length === 0,
      activeContextPresent: isPlainObject(activeContextV2),
      activeContextReady: isReadyActiveContextV2(activeContextV2),
      activeContextRef,
      formalInputStatus: activeContextV2?.formalInputStatus || "missing_active_context_v2",
      cardCount: cardNames.length,
      cardNames,
      missingCardNames,
      missingContracts: Array.from(new Set(missingContracts)),
      profileMode: "runtime_execution_bundle_v2_strict",
      serializedSize: JSON.stringify(bundle).length,
      source: "rnc-v2.build-runtime-execution-bundle-v2"
    }
  };
}

module.exports = {
  buildFirstDraftCardV2,
  buildDraftCheckCardV2,
  buildRepairCardV2,
  buildFinisherCardV2,
  buildRuntimeExecutionBundleV2
};
