"use strict";

function createSkill() {
  const state = {
    hasTimedOut: false
  };

  return {
    healthCheck() {
      return {
        ok: true
      };
    },
    runHook() {
      if (!state.hasTimedOut) {
        state.hasTimedOut = true;
        return {
          writes: {
            canonical_decision: "recoverable-timeout-skill"
          },
          meta: {
            simulatedDurationMs: 120
          }
        };
      }

      return {
        writes: {
          canonical_decision: "recoverable-timeout-skill-recovered"
        },
        meta: {
          recovered: true
        }
      };
    }
  };
}

module.exports = {
  createSkill
};
