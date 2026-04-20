"use strict";

const {
  adaptSchoolFrontendInput,
  buildSchoolPackInputEnvelope,
  canAdaptSchoolFrontendInput,
  inferStructuredPackKind,
  normalizeFrontendContentLength,
  normalizeSchoolRecommendationInput
} = require("../../packs/school-safety/request-adapter");

function adaptFrontendPromptInput(input) {
  return adaptSchoolFrontendInput(input);
}

module.exports = {
  adaptFrontendPromptInput,
  buildPackInputEnvelope: buildSchoolPackInputEnvelope,
  canAdaptFrontendPromptInput: canAdaptSchoolFrontendInput,
  inferStructuredPackKind,
  normalizeFrontendContentLength,
  normalizeStructuredFrontendInput: normalizeSchoolRecommendationInput
};
