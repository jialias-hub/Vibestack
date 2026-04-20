"use strict";

function createSkill() {
  return {
    runHook({ hookId }) {
      return {
        writes: {
          canonical_decision: `pack-expression:${hookId}`,
          advisory_notes: ["pack_expression_applied"]
        },
        meta: {
          reason: "pack_expression"
        }
      };
    }
  };
}

module.exports = {
  createSkill
};
