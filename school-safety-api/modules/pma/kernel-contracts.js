"use strict";

const PDE_RECOMMENDATION_KERNEL_INPUT_SCHEMA_VERSION = "pde_recommendation_kernel_input_v1";
const PDE_RECOMMENDATION_KERNEL_OUTPUT_SCHEMA_VERSION = "pde_recommendation_kernel_output_v1";

function validateKernelInput(input) {
  const errors = [];

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return ["请求体必须是 JSON 对象。"];
  }

  if (input.schemaVersion !== PDE_RECOMMENDATION_KERNEL_INPUT_SCHEMA_VERSION) {
    errors.push(`schemaVersion 必须为 ${PDE_RECOMMENDATION_KERNEL_INPUT_SCHEMA_VERSION}。`);
  }

  if (!input.requestId || typeof input.requestId !== "string") {
    errors.push("requestId 必须是非空字符串。");
  }

  if (!input.rawRequest || typeof input.rawRequest !== "string") {
    errors.push("rawRequest 必须是非空字符串。");
  }

  if (!input.regionContext || typeof input.regionContext !== "object") {
    errors.push("regionContext 为必填对象。");
  }

  if (!input.audienceContext || typeof input.audienceContext !== "object") {
    errors.push("audienceContext 为必填对象。");
  }

  if (!input.timeContext || typeof input.timeContext !== "object") {
    errors.push("timeContext 为必填对象。");
  }

  return errors;
}

module.exports = {
  PDE_RECOMMENDATION_KERNEL_INPUT_SCHEMA_VERSION,
  PDE_RECOMMENDATION_KERNEL_OUTPUT_SCHEMA_VERSION,
  validateKernelInput
};
