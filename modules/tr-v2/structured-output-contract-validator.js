"use strict";

const { isDeepStrictEqual } = require("node:util");

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function hasNonEmptyString(value = null) {
  return typeof value === "string" && value.trim().length > 0;
}

function hasMeaningfulResponseSchema(responseSchema = null) {
  return isPlainObject(responseSchema)
    && Object.keys(responseSchema).length > 0;
}

function normalizeTypeList(typeValue = null) {
  if (Array.isArray(typeValue)) {
    return typeValue.filter(hasNonEmptyString);
  }
  return hasNonEmptyString(typeValue) ? [typeValue] : [];
}

function matchesJsonType(value, typeName) {
  if (typeName === "object") {
    return isPlainObject(value);
  }
  if (typeName === "array") {
    return Array.isArray(value);
  }
  if (typeName === "string") {
    return typeof value === "string";
  }
  if (typeName === "number") {
    return typeof value === "number" && Number.isFinite(value);
  }
  if (typeName === "integer") {
    return Number.isInteger(value);
  }
  if (typeName === "boolean") {
    return typeof value === "boolean";
  }
  if (typeName === "null") {
    return value === null;
  }
  return false;
}

function hasFiniteNumber(value = null) {
  return Number.isFinite(Number(value));
}

function schemaListContains(list = [], value = null) {
  return Array.isArray(list)
    && list.some((item) => isDeepStrictEqual(item, value));
}

function validateUniqueArrayItems(value, path = "responseSchema") {
  if (!Array.isArray(value)) {
    return [];
  }

  for (let leftIndex = 0; leftIndex < value.length; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < value.length; rightIndex += 1) {
      if (isDeepStrictEqual(value[leftIndex], value[rightIndex])) {
        return [`${path}.uniqueItems`];
      }
    }
  }

  return [];
}

function validateArrayContainsConstraints(value, schema = null, path = "responseSchema") {
  const violations = [];
  if (!Array.isArray(value) || !isPlainObject(schema) || !isPlainObject(schema.contains)) {
    return violations;
  }

  const minContains = hasFiniteNumber(schema.minContains) ? Number(schema.minContains) : 1;
  const maxContains = hasFiniteNumber(schema.maxContains) ? Number(schema.maxContains) : Infinity;

  let matchCount = 0;
  value.forEach((item, index) => {
    if (validateValueAgainstSchema(item, schema.contains, `${path}.contains.${index}`).length === 0) {
      matchCount += 1;
    }
  });

  if (matchCount === 0 && minContains > 0) {
    violations.push(`${path}.contains`);
  }
  if (matchCount < minContains) {
    violations.push(`${path}.minContains`);
  }
  if (matchCount > maxContains) {
    violations.push(`${path}.maxContains`);
  }

  return violations;
}

function validateStringConstraints(value, schema = null, path = "responseSchema") {
  const violations = [];
  if (typeof value !== "string" || !isPlainObject(schema)) {
    return violations;
  }

  if (hasFiniteNumber(schema.minLength) && value.length < Number(schema.minLength)) {
    violations.push(`${path}.minLength`);
  }
  if (hasFiniteNumber(schema.maxLength) && value.length > Number(schema.maxLength)) {
    violations.push(`${path}.maxLength`);
  }
  if (hasNonEmptyString(schema.pattern)) {
    try {
      const pattern = new RegExp(schema.pattern);
      if (!pattern.test(value)) {
        violations.push(`${path}.pattern`);
      }
    } catch {
      violations.push(`${path}.pattern`);
    }
  }

  return violations;
}

function validateNumberConstraints(value, schema = null, path = "responseSchema") {
  const violations = [];
  if (typeof value !== "number" || !Number.isFinite(value) || !isPlainObject(schema)) {
    return violations;
  }

  if (hasFiniteNumber(schema.minimum) && value < Number(schema.minimum)) {
    violations.push(`${path}.minimum`);
  }
  if (hasFiniteNumber(schema.maximum) && value > Number(schema.maximum)) {
    violations.push(`${path}.maximum`);
  }
  if (hasFiniteNumber(schema.exclusiveMinimum) && value <= Number(schema.exclusiveMinimum)) {
    violations.push(`${path}.exclusiveMinimum`);
  }
  if (hasFiniteNumber(schema.exclusiveMaximum) && value >= Number(schema.exclusiveMaximum)) {
    violations.push(`${path}.exclusiveMaximum`);
  }
  if (hasFiniteNumber(schema.multipleOf) && Number(schema.multipleOf) !== 0) {
    const divisor = Number(schema.multipleOf);
    const quotient = value / divisor;
    if (Math.abs(quotient - Math.round(quotient)) > Number.EPSILON * 10) {
      violations.push(`${path}.multipleOf`);
    }
  }

  return violations;
}

function validateArrayConstraints(value, schema = null, path = "responseSchema") {
  const violations = [];
  if (!Array.isArray(value) || !isPlainObject(schema)) {
    return violations;
  }

  if (hasFiniteNumber(schema.minItems) && value.length < Number(schema.minItems)) {
    violations.push(`${path}.minItems`);
  }
  if (hasFiniteNumber(schema.maxItems) && value.length > Number(schema.maxItems)) {
    violations.push(`${path}.maxItems`);
  }

  if (schema.uniqueItems === true) {
    violations.push(...validateUniqueArrayItems(value, path));
  }

  if (isPlainObject(schema.contains)) {
    violations.push(...validateArrayContainsConstraints(value, schema, path));
  }

  if (Array.isArray(schema.items)) {
    schema.items.forEach((itemSchema, index) => {
      if (!isPlainObject(itemSchema) || index >= value.length) {
        return;
      }
      violations.push(
        ...validateValueAgainstSchema(value[index], itemSchema, `${path}.items.${index}`)
      );
    });

    if (value.length > schema.items.length) {
      const additionalItems = schema.additionalItems;
      const extraItems = value.slice(schema.items.length);
      if (additionalItems === false) {
        violations.push(`${path}.additionalItems`);
      } else if (isPlainObject(additionalItems)) {
        extraItems.forEach((item, index) => {
          violations.push(
            ...validateValueAgainstSchema(item, additionalItems, `${path}.additionalItems.${schema.items.length + index}`)
          );
        });
      }
    }
  } else if (isPlainObject(schema.items)) {
    value.forEach((item, index) => {
      violations.push(
        ...validateValueAgainstSchema(item, schema.items, `${path}.items.${index}`)
      );
    });
  }

  return violations;
}

function validateObjectConstraints(value, schema = null, path = "responseSchema") {
  const violations = [];
  if (!isPlainObject(value) || !isPlainObject(schema)) {
    return violations;
  }

  if (hasFiniteNumber(schema.minProperties) && Object.keys(value).length < Number(schema.minProperties)) {
    violations.push(`${path}.minProperties`);
  }
  if (hasFiniteNumber(schema.maxProperties) && Object.keys(value).length > Number(schema.maxProperties)) {
    violations.push(`${path}.maxProperties`);
  }

  return violations;
}

function validateCombinators(value, schema = null, path = "responseSchema") {
  const violations = [];
  if (!isPlainObject(schema)) {
    return violations;
  }

  if (Object.prototype.hasOwnProperty.call(schema, "const") && !isDeepStrictEqual(value, schema.const)) {
    violations.push(`${path}.const`);
  }

  if (Array.isArray(schema.oneOf) && schema.oneOf.length > 0) {
    const passCount = schema.oneOf.reduce((count, candidateSchema) => {
      return count + (validateValueAgainstSchema(value, candidateSchema, path).length === 0 ? 1 : 0);
    }, 0);
    if (passCount !== 1) {
      violations.push(`${path}.oneOf`);
    }
  }

  if (Array.isArray(schema.anyOf) && schema.anyOf.length > 0) {
    const passCount = schema.anyOf.reduce((count, candidateSchema) => {
      return count + (validateValueAgainstSchema(value, candidateSchema, path).length === 0 ? 1 : 0);
    }, 0);
    if (passCount < 1) {
      violations.push(`${path}.anyOf`);
    }
  }

  if (Array.isArray(schema.allOf) && schema.allOf.length > 0) {
    const allOfViolations = [];
    for (const candidateSchema of schema.allOf) {
      allOfViolations.push(
        ...validateValueAgainstSchema(value, candidateSchema, path)
      );
    }
    if (allOfViolations.length > 0) {
      violations.push(`${path}.allOf`);
      violations.push(...allOfViolations);
    }
  }

  return violations;
}

function validateValueAgainstSchema(value, schema = null, path = "responseSchema") {
  const violations = [];
  if (!isPlainObject(schema)) {
    return [`${path}`];
  }

  const typeList = normalizeTypeList(schema.type);
  if (typeList.length > 0 && !typeList.some((typeName) => matchesJsonType(value, typeName))) {
    violations.push(`${path}.type`);
    return violations;
  }

  if (Array.isArray(schema.enum) && !schemaListContains(schema.enum, value)) {
    violations.push(`${path}.enum`);
  }

  violations.push(...validateCombinators(value, schema, path));

  violations.push(...validateStringConstraints(value, schema, path));
  violations.push(...validateNumberConstraints(value, schema, path));

  if (schema.type === "object" || isPlainObject(value)) {
    if (!isPlainObject(value)) {
      violations.push(`${path}.object`);
      return violations;
    }

    const requiredFields = Array.isArray(schema.required)
      ? schema.required.filter(hasNonEmptyString)
      : [];
    for (const fieldName of requiredFields) {
      if (!Object.prototype.hasOwnProperty.call(value, fieldName)) {
        violations.push(`${path}.required.${fieldName}`);
      }
    }

    const properties = isPlainObject(schema.properties) ? schema.properties : {};
    for (const [fieldName, fieldSchema] of Object.entries(properties)) {
      if (!Object.prototype.hasOwnProperty.call(value, fieldName)) {
        continue;
      }
      violations.push(
        ...validateValueAgainstSchema(value[fieldName], fieldSchema, `${path}.properties.${fieldName}`)
      );
    }

    if (schema.additionalProperties === false) {
      for (const fieldName of Object.keys(value)) {
        if (!Object.prototype.hasOwnProperty.call(properties, fieldName)) {
          violations.push(`${path}.additionalProperties.${fieldName}`);
        }
      }
    } else if (isPlainObject(schema.additionalProperties)) {
      for (const fieldName of Object.keys(value)) {
        if (Object.prototype.hasOwnProperty.call(properties, fieldName)) {
          continue;
        }
        violations.push(
          ...validateValueAgainstSchema(value[fieldName], schema.additionalProperties, `${path}.additionalProperties.${fieldName}`)
        );
      }
    }
  }

  if (Array.isArray(value)) {
    violations.push(...validateArrayConstraints(value, schema, path));
  }

  if ((schema.type === "array" || Array.isArray(value)) && isPlainObject(schema.items)) {
    if (!Array.isArray(value)) {
      violations.push(`${path}.array`);
      return violations;
    }
    value.forEach((item, index) => {
      violations.push(
        ...validateValueAgainstSchema(item, schema.items, `${path}.items.${index}`)
      );
    });
  }

  return violations;
}

function hasReadyStructuredOutputContract(structuredOutputContract = null) {
  return isPlainObject(structuredOutputContract)
    && structuredOutputContract.source === "pack_policy"
    && hasNonEmptyString(structuredOutputContract.schemaVersion)
    && hasNonEmptyString(structuredOutputContract.policyId)
    && hasNonEmptyString(structuredOutputContract.sourceSetId)
    && structuredOutputContract.outputMode === "structured_json"
    && structuredOutputContract.responseFormat === "json_schema"
    && hasMeaningfulResponseSchema(structuredOutputContract.responseSchema);
}

function hasReadyTextOutputContract(structuredOutputContract = null) {
  return isPlainObject(structuredOutputContract)
    && structuredOutputContract.source === "pack_policy"
    && hasNonEmptyString(structuredOutputContract.schemaVersion)
    && hasNonEmptyString(structuredOutputContract.policyId)
    && hasNonEmptyString(structuredOutputContract.sourceSetId)
    && structuredOutputContract.outputMode === "plain_text"
    && structuredOutputContract.responseFormat === "text";
}

function validateStructuredOutputContract({
  value = null,
  structuredOutputContract = null
} = {}) {
  if (!hasReadyStructuredOutputContract(structuredOutputContract)) {
    return {
      valid: false,
      missingContracts: ["structuredOutputContract"]
    };
  }

  if (!isPlainObject(value)) {
    return {
      valid: false,
      missingContracts: ["modelOutput.object"]
    };
  }

  const missingContracts = validateValueAgainstSchema(
    value,
    structuredOutputContract.responseSchema,
    "responseSchema"
  );

  return {
    valid: missingContracts.length === 0,
    missingContracts: Array.from(new Set(missingContracts))
  };
}

module.exports = {
  hasReadyStructuredOutputContract,
  hasReadyTextOutputContract,
  validateStructuredOutputContract
};
