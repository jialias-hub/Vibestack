"use strict";

const { canAdaptSchoolFrontendInput } = require("../../packs/school-safety/request-adapter");

const RECOMMENDATION_INPUT_SCHEMA_VERSION = "school_safety_recommendation_input_v0";
const RECOMMENDATION_RESULT_SCHEMA_VERSION = "school_safety_recommendation_result_v0";
const MANAGED_REQUEST_CANDIDATE_SCHEMA_VERSION = "school_safety_managed_request_candidate_v0";

function validateRecommendationInput(request) {
  const errors = [];

  if (!request || typeof request !== "object" || Array.isArray(request)) {
    return ["请求体必须是 JSON 对象。"];
  }

  if (request.schemaVersion !== RECOMMENDATION_INPUT_SCHEMA_VERSION) {
    errors.push(`schemaVersion 必须为 ${RECOMMENDATION_INPUT_SCHEMA_VERSION}。`);
  }

  if (!request.requestId || typeof request.requestId !== "string") {
    errors.push("requestId 必须是非空字符串。");
  }

  const hasStructuredFrontendFields = canAdaptSchoolFrontendInput(request);

  if (!request.naturalRequest && !hasStructuredFrontendFields) {
    errors.push("naturalRequest 必须是非空字符串，或提供结构化前端字段。");
  }

  if (hasStructuredFrontendFields) {
    if (request.mode != null && typeof request.mode !== "string") {
      errors.push("mode 如提供，必须是字符串。");
    }
    if (request.intent != null && typeof request.intent !== "string") {
      errors.push("intent 如提供，必须是字符串。");
    }
  }

  if (request.verifiedDynamicFactDigest && !Array.isArray(request.verifiedDynamicFactDigest)) {
    errors.push("verifiedDynamicFactDigest 必须是数组。");
  }

  return errors;
}

module.exports = {
  RECOMMENDATION_INPUT_SCHEMA_VERSION,
  RECOMMENDATION_RESULT_SCHEMA_VERSION,
  MANAGED_REQUEST_CANDIDATE_SCHEMA_VERSION,
  validateRecommendationInput
};
