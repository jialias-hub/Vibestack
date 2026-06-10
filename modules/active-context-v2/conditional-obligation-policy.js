"use strict";

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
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
    if (item === null || item === undefined) {
      return result;
    }
    if (Array.isArray(item) && item.length === 0) {
      return result;
    }
    if (isPlainObject(item) && Object.keys(item).length === 0) {
      return result;
    }
    result[key] = item;
    return result;
  }, {});
}

function normalizeString(value) {
  if (value === null || value === undefined) {
    return null;
  }
  const text = String(value).trim();
  return text.length > 0 ? text : null;
}

function normalizeStringArray(value) {
  return Array.isArray(value)
    ? Array.from(new Set(value.map(normalizeString).filter(Boolean)))
    : [];
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

const ALLOWED_MISSING_FACT_FAILURE_MODES = new Set([
  "block_prepare",
  "ignore_missing_fact"
]);

const ALLOWED_OPERATORS = new Set([
  "exists",
  "equals",
  "in",
  "contains",
  "intersects"
]);

const READY_ADMISSION_STATES = new Set([
  "ready",
  "admitted",
  "accepted",
  "approved"
]);

function readPath(source, path) {
  const parts = normalizeString(path)?.split(".").filter(Boolean) || [];
  if (parts.length === 0) {
    return {
      exists: false,
      value: undefined
    };
  }

  let cursor = source;
  for (const part of parts) {
    if (!isPlainObject(cursor) && !Array.isArray(cursor)) {
      return {
        exists: false,
        value: undefined
      };
    }
    if (!Object.prototype.hasOwnProperty.call(cursor, part)) {
      return {
        exists: false,
        value: undefined
      };
    }
    cursor = cursor[part];
  }

  return {
    exists: true,
    value: cursor
  };
}

function factCanEnterGeneration(fact = null) {
  const admissionState = normalizeString(fact?.admissionState || fact?.factAdmissionEnvelope?.admissionState);
  const generationAllowed = fact?.generationAllowed === true
    || fact?.canEnterGeneration === true
    || fact?.factAdmissionEnvelope?.canEnterGeneration === true;
  return READY_ADMISSION_STATES.has(admissionState) && generationAllowed;
}

function normalizeFacts(admittedFactSnapshot = null) {
  return asArray(admittedFactSnapshot?.admittedFacts)
    .filter(isPlainObject)
    .filter(factCanEnterGeneration);
}

function valuesEqual(left, right) {
  if (left === right) {
    return true;
  }
  return String(left) === String(right);
}

function listIncludes(list, expected) {
  return asArray(list).some((item) => valuesEqual(item, expected));
}

function valueMatches({ actual, operator, expected, expectedValues }) {
  if (operator === "exists") {
    return actual !== undefined && actual !== null;
  }
  if (operator === "equals") {
    return valuesEqual(actual, expected);
  }
  if (operator === "in") {
    return listIncludes(expectedValues, actual);
  }
  if (operator === "contains") {
    if (Array.isArray(actual)) {
      return expectedValues.length > 0
        ? expectedValues.every((item) => listIncludes(actual, item))
        : listIncludes(actual, expected);
    }
    return expected !== null && String(actual || "").includes(String(expected));
  }
  if (operator === "intersects") {
    const actualValues = Array.isArray(actual) ? actual : [actual];
    return actualValues.some((item) => listIncludes(expectedValues, item));
  }
  return false;
}

function factMatchesIdentity(fact, condition) {
  const factIds = normalizeStringArray(condition.factIds);
  const factTypes = normalizeStringArray(condition.factTypes);
  const factId = normalizeString(condition.factId);
  const factType = normalizeString(condition.factType);

  if (factId && fact.factId !== factId) {
    return false;
  }
  if (factType && fact.factType !== factType) {
    return false;
  }
  if (factIds.length > 0 && !factIds.includes(fact.factId)) {
    return false;
  }
  if (factTypes.length > 0 && !factTypes.includes(fact.factType)) {
    return false;
  }
  return true;
}

function evaluateCondition(condition = {}, facts = []) {
  if (!isPlainObject(condition)) {
    return {
      matched: false,
      reasonCode: "condition_invalid"
    };
  }

  const candidates = facts.filter((fact) => factMatchesIdentity(fact, condition));
  if (candidates.length === 0) {
    return {
      matched: false,
      reasonCode: "condition_fact_not_admitted",
      missingFactBinding: compactObject({
        factId: normalizeString(condition.factId) || null,
        factType: normalizeString(condition.factType) || null,
        factIds: normalizeStringArray(condition.factIds),
        factTypes: normalizeStringArray(condition.factTypes)
      })
    };
  }

  const path = normalizeString(condition.path || condition.fieldPath);
  const operator = normalizeString(condition.operator);
  const expected = Object.prototype.hasOwnProperty.call(condition, "value")
    ? condition.value
    : null;
  const expectedValues = Object.prototype.hasOwnProperty.call(condition, "values")
    ? asArray(condition.values)
    : (expected === null ? [] : [expected]);

  const matched = candidates.some((fact) => {
    if (!path) {
      return operator === "exists";
    }
    const read = readPath(fact, path);
    return read.exists && valueMatches({
      actual: read.value,
      operator,
      expected,
      expectedValues
    });
  });

  return {
    matched,
    reasonCode: matched ? "condition_matched" : "condition_value_not_matched"
  };
}

function normalizeRuleConditions(rule = {}) {
  const rawWhen = isPlainObject(rule.when) ? rule.when : {};
  if (Array.isArray(rawWhen.all)) {
    return {
      mode: "all",
      conditions: rawWhen.all
    };
  }
  if (Array.isArray(rawWhen.any)) {
    return {
      mode: "any",
      conditions: rawWhen.any
    };
  }
  if (Array.isArray(rule.conditions)) {
    return {
      mode: normalizeString(rule.conditionMode) === "any" ? "any" : "all",
      conditions: rule.conditions
    };
  }
  if (isPlainObject(rule.condition)) {
    return {
      mode: "all",
      conditions: [rule.condition]
    };
  }
  if (Object.keys(rawWhen).length > 0) {
    return {
      mode: "all",
      conditions: [rawWhen]
    };
  }
  return {
    mode: "all",
    conditions: []
  };
}

function hasConditionIdentity(condition = null) {
  if (!isPlainObject(condition)) {
    return false;
  }
  return Boolean(
    normalizeString(condition.factId)
    || normalizeString(condition.factType)
    || normalizeStringArray(condition.factIds).length > 0
    || normalizeStringArray(condition.factTypes).length > 0
  );
}

function hasRuleConditionDeclaration(rule = null) {
  if (!isPlainObject(rule)) {
    return false;
  }
  const when = isPlainObject(rule.when) ? rule.when : {};
  return Array.isArray(when.all)
    || Array.isArray(when.any)
    || Array.isArray(rule.conditions)
    || isPlainObject(rule.condition);
}

function validateRequiredCorePoint(point = null, ruleIndex = 0, pointIndex = 0) {
  const prefix = `conditionalObligationPolicy.rules.${ruleIndex}.appendGenerationObligations.requiredCorePoints.${pointIndex}`;
  const missingContracts = [];
  if (!isPlainObject(point)) {
    return [`${prefix}`];
  }
  if (!normalizeString(point.pointId)) {
    missingContracts.push(`${prefix}.pointId`);
  }
  if (!normalizeString(point.coreMeaning) && !normalizeString(point.semanticLabel)) {
    missingContracts.push(`${prefix}.coreMeaning_or_semanticLabel`);
  }
  if (!Array.isArray(point.requiredEvidenceSlots) || point.requiredEvidenceSlots.map(normalizeString).filter(Boolean).length === 0) {
    missingContracts.push(`${prefix}.requiredEvidenceSlots`);
  }
  if (point.presentationPriority !== undefined && point.presentationPriority !== null && !Number.isFinite(Number(point.presentationPriority))) {
    missingContracts.push(`${prefix}.presentationPriority`);
  }
  return missingContracts;
}

function validateRule(rule = null, ruleIndex = 0) {
  const prefix = `conditionalObligationPolicy.rules.${ruleIndex}`;
  const missingContracts = [];
  if (!isPlainObject(rule)) {
    return [`${prefix}`];
  }
  if (!normalizeString(rule.ruleId)) {
    missingContracts.push(`${prefix}.ruleId`);
  }
  if (!hasRuleConditionDeclaration(rule)) {
    missingContracts.push(`${prefix}.condition`);
  }

  const normalized = normalizeRuleConditions(rule);
  if (normalized.conditions.length === 0) {
    missingContracts.push(`${prefix}.conditions`);
  }
  normalized.conditions.forEach((condition, conditionIndex) => {
    const conditionPrefix = `${prefix}.conditions.${conditionIndex}`;
    if (!isPlainObject(condition)) {
      missingContracts.push(conditionPrefix);
      return;
    }
    if (!hasConditionIdentity(condition)) {
      missingContracts.push(`${conditionPrefix}.fact_identity`);
    }
    const operator = normalizeString(condition.operator);
    if (!operator || !ALLOWED_OPERATORS.has(operator)) {
      missingContracts.push(`${conditionPrefix}.operator`);
    }
  });

  const requiredCorePoints = asArray(rule.appendGenerationObligations?.requiredCorePoints || rule.generationPatch?.requiredCorePoints);
  requiredCorePoints.forEach((point, pointIndex) => {
    missingContracts.push(...validateRequiredCorePoint(point, ruleIndex, pointIndex));
  });

  return missingContracts;
}

function evaluateRule(rule = {}, facts = []) {
  const ruleId = normalizeString(rule.ruleId);
  const normalized = normalizeRuleConditions(rule);
  const conditionResults = normalized.conditions.map((condition) => evaluateCondition(condition, facts));
  const matched = normalized.conditions.length > 0
    && (normalized.mode === "any"
      ? conditionResults.some((result) => result.matched === true)
      : conditionResults.every((result) => result.matched === true));

  return {
    ruleId,
    matched,
    conditionMode: normalized.mode,
    conditionCount: normalized.conditions.length,
    conditionResults,
    missingFactBindings: conditionResults
      .map((result) => result.missingFactBinding || null)
      .filter(Boolean)
  };
}

function hasCertifiedPolicy(policy = null) {
  return isPlainObject(policy)
    && policy.source === "pack_policy"
    && policy.schemaVersion === "tad_os_conditional_obligation_policy_v1"
    && normalizeString(policy.policyId)
    && normalizeString(policy.sourceSetId)
    && ALLOWED_MISSING_FACT_FAILURE_MODES.has(normalizeString(policy.missingFactFailureMode))
    && Array.isArray(policy.rules)
    && policy.rules.length > 0;
}

function normalizePoint(point = null, ruleId = null) {
  if (!isPlainObject(point) || !normalizeString(point.pointId)) {
    return null;
  }
  return compactObject({
    ...cloneJson(point),
    conditionalRuleId: point.conditionalRuleId || ruleId,
    presentationPriority: Number.isFinite(Number(point.presentationPriority))
      ? Number(point.presentationPriority)
      : null
  });
}

function readRuleGenerationPatch(rule = {}) {
  const patch = rule.appendGenerationObligations || rule.generationPatch || {};
  return {
    requiredCorePoints: asArray(patch.requiredCorePoints).map((point) => normalizePoint(point, normalizeString(rule.ruleId))).filter(Boolean),
    candidateCorePoints: asArray(patch.candidateCorePoints).map((point) => normalizePoint(point, normalizeString(rule.ruleId))).filter(Boolean),
    optionalSupportPoints: asArray(patch.optionalSupportPoints).map((point) => normalizePoint(point, normalizeString(rule.ruleId))).filter(Boolean)
  };
}

function readRuleValidationPatch(rule = {}, generationPatch = {}) {
  const patch = rule.appendValidationObligations || rule.validationPatch || {};
  const derivedRequiredPoints = rule.validationRequired === true
    ? generationPatch.requiredCorePoints
      .filter((point) => point?.blockingEligible !== false)
      .map((point) => compactObject({
        pointId: normalizeString(point?.pointId),
        coreMeaning: normalizeString(point?.coreMeaning),
        expressionHint: normalizeString(point?.expressionHint) || normalizeString(point?.coreMeaning),
        requiredEvidenceSlots: normalizeStringArray(point?.requiredEvidenceSlots)
      }))
      .filter((point) => point.pointId && point.coreMeaning)
    : [];
  const derivedRequiredIds = derivedRequiredPoints.map((point) => point.pointId);

  return {
    requiredPointIds: [
      ...normalizeStringArray(patch.requiredPointIds),
      ...derivedRequiredIds
    ],
    requiredPoints: mergePoints(patch.requiredPoints, derivedRequiredPoints),
    optionalPointIds: normalizeStringArray(patch.optionalPointIds),
    blockingIssueTypes: normalizeStringArray(patch.blockingIssueTypes)
  };
}

function buildAppliedPatches(matchedRules = []) {
  const generation = {
    requiredCorePoints: [],
    candidateCorePoints: [],
    optionalSupportPoints: []
  };
  const validation = {
    requiredPointIds: [],
    requiredPoints: [],
    optionalPointIds: [],
    blockingIssueTypes: []
  };

  for (const rule of matchedRules) {
    const generationPatch = readRuleGenerationPatch(rule);
    const validationPatch = readRuleValidationPatch(rule, generationPatch);
    generation.requiredCorePoints.push(...generationPatch.requiredCorePoints);
    generation.candidateCorePoints.push(...generationPatch.candidateCorePoints);
    generation.optionalSupportPoints.push(...generationPatch.optionalSupportPoints);
    validation.requiredPointIds.push(...validationPatch.requiredPointIds);
    validation.requiredPoints.push(...asArray(validationPatch.requiredPoints));
    validation.optionalPointIds.push(...validationPatch.optionalPointIds);
    validation.blockingIssueTypes.push(...validationPatch.blockingIssueTypes);
  }

  return {
    generation,
    validation: {
      requiredPointIds: Array.from(new Set(validation.requiredPointIds)),
      requiredPoints: mergePoints(validation.requiredPoints),
      optionalPointIds: Array.from(new Set(validation.optionalPointIds)),
      blockingIssueTypes: Array.from(new Set(validation.blockingIssueTypes))
    }
  };
}

function sortPointsByPresentationPriority(points = []) {
  return asArray(points)
    .filter(isPlainObject)
    .map((point, index) => ({ point, index }))
    .sort((left, right) => {
      const leftPriority = Number.isFinite(Number(left.point.presentationPriority))
        ? Number(left.point.presentationPriority)
        : 0;
      const rightPriority = Number.isFinite(Number(right.point.presentationPriority))
        ? Number(right.point.presentationPriority)
        : 0;
      if (leftPriority !== rightPriority) {
        return rightPriority - leftPriority;
      }
      return left.index - right.index;
    })
    .map((item) => item.point);
}

function evaluateConditionalObligationPolicy({
  policy = null,
  admittedFactSnapshot = null,
  requireDeclaredPolicy = false,
  duplicateInputPresent = false
} = {}) {
  if (duplicateInputPresent) {
    return {
      present: true,
      ready: false,
      status: "invalid_policy",
      missingContracts: ["conditionalObligationPolicy.duplicate_top_level_input"]
    };
  }
  if (!isPlainObject(policy)) {
    return {
      present: requireDeclaredPolicy === true,
      ready: requireDeclaredPolicy !== true,
      status: requireDeclaredPolicy === true ? "missing_policy_contract" : "not_declared",
      missingContracts: requireDeclaredPolicy === true
        ? ["packRuntimePolicy.conditionalObligationPolicy"]
        : []
    };
  }
  const missingContracts = [
    policy.source === "pack_policy" ? null : "conditionalObligationPolicy.source",
    policy.schemaVersion === "tad_os_conditional_obligation_policy_v1" ? null : "conditionalObligationPolicy.schemaVersion",
    normalizeString(policy.policyId) ? null : "conditionalObligationPolicy.policyId",
    normalizeString(policy.sourceSetId) ? null : "conditionalObligationPolicy.sourceSetId",
    ALLOWED_MISSING_FACT_FAILURE_MODES.has(normalizeString(policy.missingFactFailureMode))
      ? null
      : "conditionalObligationPolicy.missingFactFailureMode",
    Array.isArray(policy.rules) && policy.rules.length > 0 ? null : "conditionalObligationPolicy.rules",
    ...asArray(policy.rules).flatMap((rule, index) => validateRule(rule, index))
  ].filter(Boolean);

  if (!hasCertifiedPolicy(policy) || missingContracts.length > 0) {
    return {
      present: true,
      ready: false,
      status: "invalid_policy",
      missingContracts: Array.from(new Set(missingContracts))
    };
  }

  const facts = normalizeFacts(admittedFactSnapshot);
  const ruleResults = policy.rules.map((rule) => evaluateRule(rule, facts));
  const matchedRuleIds = ruleResults.filter((result) => result.matched).map((result) => result.ruleId).filter(Boolean);
  const missingFactBindings = ruleResults.flatMap((result) => result.missingFactBindings || []);
  const missingFactFailureMode = normalizeString(policy.missingFactFailureMode);
  const ready = !(missingFactBindings.length > 0 && missingFactFailureMode === "block_prepare");
  const matchedRules = policy.rules.filter((rule) => matchedRuleIds.includes(normalizeString(rule.ruleId || rule.conditionId)));
  const patches = buildAppliedPatches(matchedRules);

  return {
    schemaVersion: "tad_os_conditional_obligation_evaluation_v1",
    present: true,
    ready,
    status: ready ? "evaluated" : "blocked_missing_fact",
    source: "active-context-v2.conditional-obligation-policy",
    policySource: policy.source,
    policyId: policy.policyId,
    sourceSetId: policy.sourceSetId,
    matchedRuleIds,
    unmatchedRuleIds: ruleResults.filter((result) => !result.matched).map((result) => result.ruleId).filter(Boolean),
    ruleResults,
    missingFactBindings,
    appliedGenerationPatch: patches.generation,
    appliedValidationPatch: patches.validation,
    missingContracts: []
  };
}

function mergePoints(base = [], additions = []) {
  const seen = new Set();
  return [...asArray(base), ...asArray(additions)]
    .filter(isPlainObject)
    .filter((point) => {
      const pointId = normalizeString(point.pointId);
      if (!pointId) {
        return false;
      }
      if (seen.has(pointId)) {
        return false;
      }
      seen.add(pointId);
      return true;
    });
}

function mergeStringArrays(base = [], additions = []) {
  return Array.from(new Set([
    ...normalizeStringArray(base),
    ...normalizeStringArray(additions)
  ]));
}

function applyConditionalObligationEvaluation({
  generationObligations = null,
  validationObligations = null,
  evaluation = null
} = {}) {
  if (!evaluation?.ready || evaluation.status !== "evaluated") {
    return {
      generationObligations,
      validationObligations
    };
  }

  const generationPatch = evaluation.appliedGenerationPatch || {};
  const validationPatch = evaluation.appliedValidationPatch || {};
  const conditionalTrace = compactObject({
    policyId: evaluation.policyId || null,
    sourceSetId: evaluation.sourceSetId || null,
    matchedRuleIds: asArray(evaluation.matchedRuleIds),
    source: evaluation.source || null
  });
  const mergedRequiredCorePoints = sortPointsByPresentationPriority(
    mergePoints(generationObligations?.requiredCorePoints, generationPatch.requiredCorePoints)
  );
  const mergedCandidateCorePoints = sortPointsByPresentationPriority(
    mergePoints(generationObligations?.candidateCorePoints, generationPatch.candidateCorePoints)
  );
  const mergedOptionalSupportPoints = sortPointsByPresentationPriority(
    mergePoints(generationObligations?.optionalSupportPoints, generationPatch.optionalSupportPoints)
  );

  return {
    generationObligations: compactObject({
      ...cloneJson(generationObligations),
      requiredCorePoints: mergedRequiredCorePoints,
      candidateCorePoints: mergedCandidateCorePoints,
      optionalSupportPoints: mergedOptionalSupportPoints,
      openingPriorityRequired: mergedRequiredCorePoints.filter((point) => (
        Number.isFinite(Number(point?.presentationPriority))
        && Number(point.presentationPriority) > 0
      )),
      conditionalObligationTrace: conditionalTrace
    }),
    validationObligations: compactObject({
      ...cloneJson(validationObligations),
      requiredPointIds: mergeStringArrays(validationObligations?.requiredPointIds, validationPatch.requiredPointIds),
      requiredPoints: mergePoints(validationObligations?.requiredPoints, validationPatch.requiredPoints),
      optionalPointIds: mergeStringArrays(validationObligations?.optionalPointIds, validationPatch.optionalPointIds),
      blockingIssueTypes: mergeStringArrays(validationObligations?.blockingIssueTypes, [
        ...(validationPatch.blockingIssueTypes || []),
        asArray(validationPatch.requiredPointIds).length > 0 ? "missing_required_point" : null
      ].filter(Boolean)),
      conditionalObligationTrace: conditionalTrace
    })
  };
}

module.exports = {
  evaluateConditionalObligationPolicy,
  applyConditionalObligationEvaluation
};
