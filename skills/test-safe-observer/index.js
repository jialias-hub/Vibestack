"use strict";

function createSkill() {
  return {
    runHook({ hookId, payload }) {
      return {
        writes: {
          advisory_notes: [`safe_observer:${hookId}`]
        },
        meta: {
          observedHook: hookId,
          observedRequestId: payload?.request_meta?.requestId || null,
          requestedReadContexts: ["llm_node_payload"]
        }
      };
    }
  };
}

module.exports = {
  createSkill
};
