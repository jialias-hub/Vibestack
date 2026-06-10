"use strict";

const FORMAL_TOKEN_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

function normalizeFormalToken(value) {
  if (value === null || value === undefined) {
    return null;
  }

  const normalized = String(value).trim();
  return normalized || null;
}

function readFormalToken(container = {}, fieldName) {
  const normalized = normalizeFormalToken(container[fieldName]);

  if (!normalized) {
    return {
      fieldName,
      value: null,
      state: "missing"
    };
  }

  if (!FORMAL_TOKEN_PATTERN.test(normalized)) {
    return {
      fieldName,
      value: null,
      rawValue: normalized,
      state: "invalid"
    };
  }

  return {
    fieldName,
    value: normalized,
    state: "ready"
  };
}

function summarizeReadyTokens(fieldNames = [], tokenMap = {}) {
  return fieldNames.reduce((result, fieldName) => {
    if (tokenMap[fieldName]?.state === "ready") {
      result[fieldName] = tokenMap[fieldName].value;
    }
    return result;
  }, {});
}

module.exports = {
  FORMAL_TOKEN_PATTERN,
  normalizeFormalToken,
  readFormalToken,
  summarizeReadyTokens
};
