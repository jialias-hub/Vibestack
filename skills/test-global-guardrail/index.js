"use strict";

function createSkill() {
  return {
    runHook({ hookId }) {
      return {
        writes: {
          canonical_decision: `global-guardrail:${hookId}`,
          advisory_notes: ["global_guardrail_applied"]
        },
        meta: {
          reason: "global_guardrail"
        }
      };
    }
  };
}

module.exports = {
  createSkill
};
