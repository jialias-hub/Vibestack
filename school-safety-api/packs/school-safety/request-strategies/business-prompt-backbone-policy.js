"use strict";

function clone(value) {
  return JSON.parse(JSON.stringify(value || {}));
}

function getSchoolBusinessPromptBackbonePolicy(packProfile = {}) {
  return clone(packProfile?.requestCompilationPolicy?.businessPromptTemplateSelection || {});
}

module.exports = {
  getSchoolBusinessPromptBackbonePolicy
};
