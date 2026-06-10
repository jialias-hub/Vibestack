"use strict";

function isPlainObject(value) {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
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

function normalizeString(value) {
  if (value === null || value === undefined) {
    return null;
  }

  const normalized = String(value).trim();
  return normalized.length > 0 ? normalized : null;
}

function cloneArray(value) {
  return Array.isArray(value) ? value.slice() : [];
}

function normalizeStringArray(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return Array.from(new Set(value.map((item) => normalizeString(item)).filter(Boolean)));
}

function hasKeys(value) {
  return isPlainObject(value) && Object.keys(value).length > 0;
}

module.exports = {
  isPlainObject,
  compactObject,
  normalizeString,
  cloneArray,
  normalizeStringArray,
  hasKeys
};
