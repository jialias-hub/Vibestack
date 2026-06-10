"use strict";

const { buildRequestInputAssessment } = require("./request-input-contract");

function buildBaseFormalInputAssessment({
  requestInputContract = null,
  inputSlots = null,
  inputRefs = null
} = {}) {
  return buildRequestInputAssessment({
    requestInputContract,
    inputSlots,
    inputRefs
  });
}

function buildRouteAssessment(executionRoute = {}) {
  const routeStatus = executionRoute?.routeStatus || "route_not_attempted";
  const diagnostics = executionRoute?.routeDiagnostics || {};

  return {
    routeStatus,
    missingRouteInputs: Array.isArray(diagnostics.missingFields)
      ? diagnostics.missingFields.slice()
      : [],
    invalidRouteInputs: Array.isArray(diagnostics.invalidFields)
      ? diagnostics.invalidFields.slice()
      : []
  };
}

function mergeFormalStatuses({
  baseFormalInputStatus = "missing_formal_input",
  routeStatus = "route_not_attempted"
} = {}) {
  if (baseFormalInputStatus !== "ready") {
    return baseFormalInputStatus;
  }

  if (routeStatus === "resolved" || routeStatus === "route_not_attempted" || routeStatus == null) {
    return "ready";
  }

  return routeStatus;
}

module.exports = {
  buildBaseFormalInputAssessment,
  buildRouteAssessment,
  mergeFormalStatuses
};
