"use strict";

function clone(value) {
  return JSON.parse(JSON.stringify(value || {}));
}

function getSchoolPrepareAdmissionPolicy(packProfile = {}) {
  return clone(packProfile?.requestCompilationPolicy?.structuredFrontendPrepareAdmission || {});
}

module.exports = {
  getSchoolPrepareAdmissionPolicy
};
