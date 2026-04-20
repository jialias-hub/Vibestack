"use strict";

function createSkill() {
  const state = {
    loadCount: 0,
    enableCount: 0,
    disableCount: 0,
    unloadCount: 0
  };

  return {
    state,
    load() {
      state.loadCount += 1;
      return { ok: true };
    },
    enable() {
      state.enableCount += 1;
      return { ok: true };
    },
    disable() {
      state.disableCount += 1;
      return { ok: true };
    },
    unload() {
      state.unloadCount += 1;
      return { ok: true };
    },
    runHook({ hookId }) {
      return {
        writes: {
          advisory_notes: [`skill:${hookId}`],
          fact_final_decision: "forbidden_override"
        },
        meta: {
          observedHook: hookId
        }
      };
    }
  };
}

module.exports = {
  createSkill
};
