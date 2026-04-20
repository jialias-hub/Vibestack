"use strict";

const { getSchoolAudienceRequestPolicy } = require("./audience-policy");
const { getSchoolTimeRequestPolicy } = require("./time-policy");
const { getSchoolBusinessPromptBackbonePolicy } = require("./business-prompt-backbone-policy");
const { getSchoolPrepareAdmissionPolicy } = require("./prepare-admission-policy");
const { getSchoolThemeRecommendationPolicy } = require("./theme-recommendation-policy");
const { getSchoolGenerationPlanPolicy } = require("./generation-plan-policy");
const { getSchoolProductionFinisherPolicy } = require("./production-finisher-policy");
const { getSchoolSceneBundlePolicy } = require("./scene-bundle-policy");
const { getSchoolSceneBundleAssetPolicy } = require("./scene-bundle-asset-policy");
const { selectSceneBundleCandidate } = require("./scene-bundle-candidate-selector");
const { getSchoolRetiredLocalityPackPolicy } = require("./retired-locality-pack-policy");
const {
  buildSchoolLightweightFirstDraftPromptCandidate,
  getSchoolLightweightFirstDraftPromptPolicy
} = require("./lightweight-first-draft-prompt-policy");
const {
  getSchoolRulePackReceptionLayerPolicy,
  getSchoolRuntimeThemeNormalizationPolicy,
  getSchoolReceptionLayerSummary
} = require("./reception-layer-policy");

function loadSchoolRequestStrategySources(options = {}) {
  const packProfile = options.packProfile || {};

  return {
    audience: getSchoolAudienceRequestPolicy(packProfile),
    time: getSchoolTimeRequestPolicy(packProfile),
    businessPromptBackbone: getSchoolBusinessPromptBackbonePolicy(packProfile),
    prepareAdmission: getSchoolPrepareAdmissionPolicy(packProfile),
    themeRecommendation: getSchoolThemeRecommendationPolicy(packProfile),
    generationPlan: getSchoolGenerationPlanPolicy(packProfile),
    productionFinisher: getSchoolProductionFinisherPolicy(packProfile),
    sceneBundle: getSchoolSceneBundlePolicy(packProfile),
    sceneBundleAssets: getSchoolSceneBundleAssetPolicy(packProfile),
    retiredLocalityPack: getSchoolRetiredLocalityPackPolicy(packProfile),
    lightweightFirstDraftPrompt: getSchoolLightweightFirstDraftPromptPolicy(packProfile),
    receptionLayer: getSchoolRulePackReceptionLayerPolicy(packProfile),
    runtimeThemeNormalization: getSchoolRuntimeThemeNormalizationPolicy(packProfile),
    receptionLayerSummary: getSchoolReceptionLayerSummary(packProfile)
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
  getSchoolProductionFinisherPolicy,
  getSchoolSceneBundlePolicy,
  getSchoolSceneBundleAssetPolicy,
  selectSceneBundleCandidate,
  getSchoolRetiredLocalityPackPolicy,
  buildSchoolLightweightFirstDraftPromptCandidate,
  getSchoolLightweightFirstDraftPromptPolicy,
  getSchoolRulePackReceptionLayerPolicy,
  getSchoolRuntimeThemeNormalizationPolicy,
  getSchoolReceptionLayerSummary
};
