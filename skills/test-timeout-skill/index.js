"use strict";

function createSkill() {
  return {
    runHook() {
      return {
        writes: {
          canonical_decision: "timeout-skill"
        },
        meta: {
          simulatedDurationMs: 120
        }
      };
    }
  };
}

module.exports = {
  createSkill
};
