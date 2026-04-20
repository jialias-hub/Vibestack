"use strict";

const receptionLayerPolicy = require("../manual-rules/school-rule-pack-reception-layer.v1.json");
const runtimeThemeMapPolicy = require("../manual-rules/school-runtime-theme-map.v1.json");

function clone(value) {
  return JSON.parse(JSON.stringify(value || {}));
}

function getSchoolRulePackReceptionLayerPolicy() {
  return clone(receptionLayerPolicy);
}

function getSchoolRuntimeThemeNormalizationPolicy() {
  return clone(runtimeThemeMapPolicy);
}

function getSchoolReceptionLayerSummary() {
  return {
    trustedForRuntime: false,
    referenceOnlyFields: Array.isArray(receptionLayerPolicy.referenceOnlyFields)
      ? receptionLayerPolicy.referenceOnlyFields.slice()
      : [],
    pendingThemeCodes: Array.isArray(runtimeThemeMapPolicy.summary?.pendingThemeCodes)
      ? runtimeThemeMapPolicy.summary.pendingThemeCodes.slice()
      : [],
    conflictThemeCodes: Array.isArray(runtimeThemeMapPolicy.summary?.conflictThemeCodes)
      ? runtimeThemeMapPolicy.summary.conflictThemeCodes.slice()
      : []
  };
}

module.exports = {
  getSchoolRulePackReceptionLayerPolicy,
  getSchoolRuntimeThemeNormalizationPolicy,
  getSchoolReceptionLayerSummary
};
