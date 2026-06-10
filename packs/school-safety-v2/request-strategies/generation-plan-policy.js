"use strict";

const schoolSafety1530CoreRulePackV2 = require("../manual-rules/school-safety-1530-core-rule-pack.v2.json");
const {
  CORE_RULE_PACK_REF,
  SUPPORTED_PACKKINDS,
  getSchoolPackKindSharedConfigMap
} = require("./packkind-shared-config");

const SOURCE_AUTHORITY_CONTRACT_REF = "packs/school-safety-v2/manual-rules/school-safety-1530-source-authority-contract.v1.json";
const GENERATION_PLAN_PROJECTION = schoolSafety1530CoreRulePackV2?.derivedRuntimePolicyProjections?.generationPlanPolicy || {};
const PACKKIND_SHARED_CONFIG_MAP = getSchoolPackKindSharedConfigMap();

function readProjectionNumber(key) {
  const value = GENERATION_PLAN_PROJECTION?.[key];
  if (!Number.isFinite(value)) {
    throw new Error(`school_generation_plan_projection_missing:${key}`);
  }
  return value;
}

function buildPackKindValueMap(selector, { omitEmptyObjects = false, required = true } = {}) {
  return SUPPORTED_PACKKINDS.reduce((result, packKind) => {
    const value = selector(PACKKIND_SHARED_CONFIG_MAP[packKind], packKind);
    const isEmptyObject = value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length === 0;

    if (value == null) {
      if (required) {
        throw new Error(`school_generation_plan_shared_value_missing:${packKind}`);
      }
      return result;
    }

    if (omitEmptyObjects && isEmptyObject) {
      return result;
    }

    result[packKind] = value;
    return result;
  }, {});
}

const SMART_REMINDER_BASELINE = Object.freeze({
  authorityMode: GENERATION_PLAN_PROJECTION.authorityMode || "derived_runtime_projection",
  coreRulePackRef: CORE_RULE_PACK_REF,
  sourceAuthorityContractRef: SOURCE_AUTHORITY_CONTRACT_REF,
  projectionSource: GENERATION_PLAN_PROJECTION.projectionSource || "packKinds.*.runtimeGenerationProjection",
  defaultThemeCountByPackKind: buildPackKindValueMap((config) => config?.defaultThemeCount),
  multiThemeEntryPolicyByPackKind: buildPackKindValueMap(
    (config) => config?.multiThemeEntryPolicy,
    { omitEmptyObjects: true, required: false }
  ),
  defaultContentLengthByPackKind: buildPackKindValueMap((config) => config?.defaultContentLength),
  contentLengthStepPerExtraTheme: readProjectionNumber("contentLengthStepPerExtraTheme"),
  projectionNotes: Array.isArray(GENERATION_PLAN_PROJECTION.projectionNotes)
    ? GENERATION_PLAN_PROJECTION.projectionNotes
    : []
});

const DEFAULT_GENERATION_PLAN_POLICY = {
  ...SMART_REMINDER_BASELINE,
  displayModeByPackKind: buildPackKindValueMap((config) => config?.displayMode),
  perThemeSentenceRangeByPackKind: buildPackKindValueMap((config) => config?.perThemeSentenceRange),
  endingSummarySentenceCountByPackKind: buildPackKindValueMap((config) => config?.endingSummarySentenceCount)
};

function clone(value) {
  return JSON.parse(JSON.stringify(value || {}));
}

function getSchoolGenerationPlanPolicy() {
  return clone(DEFAULT_GENERATION_PLAN_POLICY);
}

module.exports = {
  CORE_RULE_PACK_REF,
  SOURCE_AUTHORITY_CONTRACT_REF,
  SMART_REMINDER_BASELINE,
  getSchoolGenerationPlanPolicy
};
