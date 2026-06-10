"use strict";

const schoolSafety1530CoreRulePackV2 = require("../manual-rules/school-safety-1530-core-rule-pack.v2.json");
const schoolSafety1530PackKindPolicyV1 = require("../manual-rules/1530-packkind-policy.v1.json");

const CORE_RULE_PACK_REF = "packs/school-safety-v2/manual-rules/school-safety-1530-core-rule-pack.v2.json";
const PACKKIND_POLICY_REF = "packs/school-safety-v2/manual-rules/1530-packkind-policy.v1.json";
const SOURCE_AUTHORITY_CONTRACT_REF = "packs/school-safety-v2/manual-rules/school-safety-1530-source-authority-contract.v1.json";

const CORE_PACKKIND_MAP = schoolSafety1530CoreRulePackV2?.packKinds || {};
const PACKKIND_POLICY_MAP = schoolSafety1530PackKindPolicyV1?.packKindPolicies || {};
const GENERATION_PLAN_PROJECTION =
  schoolSafety1530CoreRulePackV2?.derivedRuntimePolicyProjections?.generationPlanPolicy || {};
const SUPPORTED_PACKKINDS = Object.freeze(Object.keys(CORE_PACKKIND_MAP));

function clone(value) {
  return JSON.parse(JSON.stringify(value || {}));
}

function pickArray(value) {
  if (Array.isArray(value)) {
    return value;
  }
  return [];
}

function pickNumber(...candidates) {
  for (const candidate of candidates) {
    if (Number.isFinite(candidate)) {
      return candidate;
    }
  }
  return null;
}

function pickString(...candidates) {
  for (const candidate of candidates) {
    const normalized = String(candidate || "").trim();
    if (normalized) {
      return normalized;
    }
  }
  return null;
}

function readRequiredPackKindConfig(map, packKind, sourceLabel) {
  const value = map?.[packKind];
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`school_packkind_shared_config_missing:${sourceLabel}:${packKind}`);
  }
  return value;
}

function readProjectionValue(bucketKey, packKind) {
  const bucket = GENERATION_PLAN_PROJECTION?.[bucketKey];
  if (!bucket || typeof bucket !== "object" || Array.isArray(bucket)) {
    return null;
  }
  return bucket[packKind] == null ? null : clone(bucket[packKind]);
}

function buildPackKindSharedConfig(packKind) {
  const coreConfig = readRequiredPackKindConfig(CORE_PACKKIND_MAP, packKind, "core_rule_pack");
  const policyConfig = readRequiredPackKindConfig(PACKKIND_POLICY_MAP, packKind, "packkind_policy");
  const coreStructureContract = coreConfig?.structureContract || {};
  const authoritativeBudget = coreConfig?.lengthBudget?.authoritativeBudget || {};
  const durationTier = coreConfig?.durationTier || {};

  return {
    packKind,
    authorityMode: "core_rule_pack_with_packkind_policy_companion",
    coreRulePackRef: CORE_RULE_PACK_REF,
    packKindPolicyRef: PACKKIND_POLICY_REF,
    sourceAuthorityContractRef: SOURCE_AUTHORITY_CONTRACT_REF,
    durationMinutes: pickNumber(durationTier?.minutes),
    executionWindow: pickString(durationTier?.executionWindow),
    currentTimeTag: pickString(durationTier?.currentTimeTag),
    lengthPreference: pickString(durationTier?.lengthPreference),
    maxCoreActionPoints: pickNumber(
      coreConfig?.tagCountSemantics?.coreActionPointHardMax,
      coreConfig?.tagCountSemantics?.authoritativeActionPointRange?.[1],
      policyConfig?.maxCoreActionPoints
    ),
    defaultThemeCount: pickNumber(
      readProjectionValue("defaultThemeCountByPackKind", packKind)
    ),
    multiThemeEntryPolicy: readProjectionValue("multiThemeEntryPolicyByPackKind", packKind),
    defaultContentLength: pickNumber(readProjectionValue("defaultContentLengthByPackKind", packKind)),
    displayMode: pickString(readProjectionValue("displayModeByPackKind", packKind)),
    perThemeSentenceRange: readProjectionValue("perThemeSentenceRangeByPackKind", packKind),
    endingSummarySentenceCount: pickNumber(readProjectionValue("endingSummarySentenceCountByPackKind", packKind)),
    targetWordCount: pickNumber(authoritativeBudget?.targetWordCount, policyConfig?.targetWordCount),
    maxWordCount: pickNumber(authoritativeBudget?.hardCeiling, policyConfig?.maxWordCount),
    wordCountTolerancePercent: pickNumber(
      authoritativeBudget?.tolerancePercent,
      policyConfig?.wordCountTolerancePercent
    ),
    themeCount: clone(policyConfig?.themeCount || {}),
    requiredModules: clone(pickArray(coreStructureContract?.requiredModules)),
    optionalModules: clone(pickArray(coreStructureContract?.optionalModules)),
    structureContract: clone(pickArray(policyConfig?.structureContract)),
    structureContractDetails: clone(coreStructureContract),
    sourceSnapshots: {
      coreRulePack: clone(coreConfig),
      packKindPolicy: clone(policyConfig)
    }
  };
}

const SCHOOL_PACKKIND_SHARED_CONFIG = Object.freeze(
  SUPPORTED_PACKKINDS.reduce((result, packKind) => {
    result[packKind] = buildPackKindSharedConfig(packKind);
    return result;
  }, {})
);

function getSchoolPackKindSharedConfig(packKind) {
  const config = SCHOOL_PACKKIND_SHARED_CONFIG?.[packKind];
  return config ? clone(config) : null;
}

function getSchoolPackKindSharedConfigMap() {
  return clone(SCHOOL_PACKKIND_SHARED_CONFIG);
}

module.exports = {
  CORE_RULE_PACK_REF,
  PACKKIND_POLICY_REF,
  SOURCE_AUTHORITY_CONTRACT_REF,
  SUPPORTED_PACKKINDS,
  getSchoolPackKindSharedConfig,
  getSchoolPackKindSharedConfigMap
};
