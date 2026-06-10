"use strict";

const { getSchoolAudienceRequestPolicy } = require("./audience-policy");
const { getSchoolTimeRequestPolicy } = require("./time-policy");
const { getSchoolBusinessPromptBackbonePolicy } = require("./business-prompt-backbone-policy");
const { getSchoolPrepareAdmissionPolicy } = require("./prepare-admission-policy");
const { getSchoolThemeRecommendationPolicy } = require("./theme-recommendation-policy");
const { getSchoolGenerationPlanPolicy } = require("./generation-plan-policy");
const { getSchoolProductionFinisherPolicy } = require("./production-finisher-policy");
const {
  getSchoolPackKindSharedConfig,
  getSchoolPackKindSharedConfigMap
} = require("./packkind-shared-config");
const { getSchoolSceneBundlePolicy } = require("./scene-bundle-policy");
const { getSchoolSceneBundleAssetPolicy } = require("./scene-bundle-asset-policy");
const { selectSceneBundleCandidate } = require("./scene-bundle-candidate-selector");
const {
  getSchoolPackKindRuntimeProfile,
  getSchoolPackKindOpeningPolicy
} = require("./packkind-runtime-profile");
const {
  buildSchoolLightweightFirstDraftPromptCandidate,
  getSchoolLightweightFirstDraftPromptPolicy
} = require("./lightweight-first-draft-prompt-policy");
const {
  getDismissalSchemaInstance,
  getDismissalDeliveryContract,
  getDismissalValidationContract,
  getDismissalRepairContract,
  getDismissalAudienceProfile,
  getDismissalAudienceExecutionProfile,
  getDismissalObligation,
  resolveDismissalContentUnitLabel,
  listDismissalForbiddenSceneWords,
  summarizeDismissalValidationModes
} = require("./dismissal-1m-schema-policy");
const {
  getSchoolRulePackReceptionLayerPolicy,
  getSchoolRuntimeThemeNormalizationPolicy,
  getSchoolReceptionLayerSummary
} = require("./reception-layer-policy");
const {
  readSchoolRuntimeExpressionPolicy,
  readSchoolPackKindThemeStylePolicy,
  getSchoolDefaultOpeningSignals,
  getSchoolDefaultDirectAddressSignals,
  containsSchoolForbiddenSceneSignal,
  filterSchoolForbiddenSceneSignals,
  buildSchoolOpeningPriorityLeadExample
} = require("./lightweight-structure-policy");
const {
  formatQuotedList: formatSchoolOpeningPolicyQuotedList,
  listOpeningPolicyDisallowedPhrases,
  listOpeningPolicyPromptExamples,
  buildOpeningPolicyLeadInstruction,
  buildOpeningPolicyAcceptanceNote
} = require("./opening-policy-utils");

function loadSchoolRequestStrategySources(options = {}) {
  const packProfile = options.packProfile || {};

  return {
    audience: getSchoolAudienceRequestPolicy(packProfile),
    time: getSchoolTimeRequestPolicy(packProfile),
    businessPromptBackbone: getSchoolBusinessPromptBackbonePolicy(packProfile),
    prepareAdmission: getSchoolPrepareAdmissionPolicy(packProfile),
    themeRecommendation: getSchoolThemeRecommendationPolicy(packProfile),
    generationPlan: getSchoolGenerationPlanPolicy(packProfile),
    packKindSharedConfig: getSchoolPackKindSharedConfigMap(packProfile),
    packKindRuntimeProfile: {
      dismissal_1m: getSchoolPackKindRuntimeProfile("dismissal_1m"),
      weekly_5m: getSchoolPackKindRuntimeProfile("weekly_5m"),
      holiday_30m: getSchoolPackKindRuntimeProfile("holiday_30m")
    },
    packKindOpeningPolicy: {
      dismissal_1m: getSchoolPackKindOpeningPolicy("dismissal_1m"),
      weekly_5m: getSchoolPackKindOpeningPolicy("weekly_5m"),
      holiday_30m: getSchoolPackKindOpeningPolicy("holiday_30m")
    },
    productionFinisher: getSchoolProductionFinisherPolicy(packProfile),
    sceneBundle: getSchoolSceneBundlePolicy(packProfile),
    sceneBundleAssets: getSchoolSceneBundleAssetPolicy(packProfile),
    lightweightFirstDraftPrompt: getSchoolLightweightFirstDraftPromptPolicy(packProfile),
    receptionLayer: getSchoolRulePackReceptionLayerPolicy(packProfile),
    runtimeThemeNormalization: getSchoolRuntimeThemeNormalizationPolicy(packProfile),
    receptionLayerSummary: getSchoolReceptionLayerSummary(packProfile),
    lightweightStructure: {
      readRuntimeExpressionPolicy: readSchoolRuntimeExpressionPolicy,
      readPackKindThemeStylePolicy: readSchoolPackKindThemeStylePolicy,
      getDefaultOpeningSignals: getSchoolDefaultOpeningSignals,
      getDefaultDirectAddressSignals: getSchoolDefaultDirectAddressSignals,
      containsForbiddenSceneSignal: containsSchoolForbiddenSceneSignal,
      filterForbiddenSceneSignals: filterSchoolForbiddenSceneSignals,
      buildOpeningPriorityLeadExample: buildSchoolOpeningPriorityLeadExample
    },
    openingPolicyUtils: {
      formatQuotedList: formatSchoolOpeningPolicyQuotedList,
      listDisallowedPhrases: listOpeningPolicyDisallowedPhrases,
      listPromptExamples: listOpeningPolicyPromptExamples,
      buildLeadInstruction: buildOpeningPolicyLeadInstruction,
      buildAcceptanceNote: buildOpeningPolicyAcceptanceNote
    }
  };
}

module.exports = {
  loadSchoolRequestStrategySources,
  getSchoolAudienceRequestPolicy,
  getSchoolTimeRequestPolicy,
  getSchoolBusinessPromptBackbonePolicy,
  getSchoolPrepareAdmissionPolicy,
  getSchoolThemeRecommendationPolicy,
  getSchoolGenerationPlanPolicy,
  getSchoolPackKindSharedConfig,
  getSchoolPackKindSharedConfigMap,
  getSchoolPackKindRuntimeProfile,
  getSchoolPackKindOpeningPolicy,
  getSchoolProductionFinisherPolicy,
  getSchoolSceneBundlePolicy,
  getSchoolSceneBundleAssetPolicy,
  selectSceneBundleCandidate,
  buildSchoolLightweightFirstDraftPromptCandidate,
  getSchoolLightweightFirstDraftPromptPolicy,
  getSchoolRulePackReceptionLayerPolicy,
  getSchoolRuntimeThemeNormalizationPolicy,
  getSchoolReceptionLayerSummary,
  readSchoolRuntimeExpressionPolicy,
  readSchoolPackKindThemeStylePolicy,
  getSchoolDefaultOpeningSignals,
  getSchoolDefaultDirectAddressSignals,
  containsSchoolForbiddenSceneSignal,
  filterSchoolForbiddenSceneSignals,
  buildSchoolOpeningPriorityLeadExample,
  formatSchoolOpeningPolicyQuotedList,
  listOpeningPolicyDisallowedPhrases,
  listOpeningPolicyPromptExamples,
  buildOpeningPolicyLeadInstruction,
  buildOpeningPolicyAcceptanceNote,
  getDismissalSchemaInstance,
  getDismissalDeliveryContract,
  getDismissalValidationContract,
  getDismissalRepairContract,
  getDismissalAudienceProfile,
  getDismissalAudienceExecutionProfile,
  getDismissalObligation,
  resolveDismissalContentUnitLabel,
  listDismissalForbiddenSceneWords,
  summarizeDismissalValidationModes
};
