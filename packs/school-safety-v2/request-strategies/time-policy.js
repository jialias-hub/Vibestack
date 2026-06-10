"use strict";

const schoolSafety1530CoreRulePackV2 = require("../manual-rules/school-safety-1530-core-rule-pack.v2.json");

const CORE_RULE_PACK_REF = "packs/school-safety-v2/manual-rules/school-safety-1530-core-rule-pack.v2.json";
const SOURCE_AUTHORITY_CONTRACT_REF = "packs/school-safety-v2/manual-rules/school-safety-1530-source-authority-contract.v1.json";
const TIME_POLICY_PROJECTION = schoolSafety1530CoreRulePackV2?.derivedRuntimePolicyProjections?.timePolicy || {};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function readRequiredProjectionMap(key) {
  const value = TIME_POLICY_PROJECTION?.[key];
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`school_safety_time_policy_projection_missing:${key}`);
  }
  return clone(value);
}

const DEFAULT_TIME_REQUEST_POLICY = Object.freeze({
  authorityMode: "derived_projection_only",
  coreRulePackRef: CORE_RULE_PACK_REF,
  sourceAuthorityContractRef: SOURCE_AUTHORITY_CONTRACT_REF,
  projectionSource: String(TIME_POLICY_PROJECTION.projectionSource || "").trim(),
  modeDurationMap: readRequiredProjectionMap("modeDurationMap"),
  modeCurrentTimeTagMap: readRequiredProjectionMap("modeCurrentTimeTagMap"),
  modeLengthPreferenceMap: readRequiredProjectionMap("modeLengthPreferenceMap")
});

function getSchoolTimeRequestPolicy() {
  return clone(DEFAULT_TIME_REQUEST_POLICY);
}

module.exports = {
  CORE_RULE_PACK_REF,
  SOURCE_AUTHORITY_CONTRACT_REF,
  getSchoolTimeRequestPolicy
};
