"use strict";

const path = require("node:path");
const { spawnSync } = require("node:child_process");

function createSkill({ manifest }) {
  const adapterPath = path.join(__dirname, "adapter.js");
  const lifecycle = {
    loadCount: 0,
    enableCount: 0,
    disableCount: 0
  };

  return {
    lifecycle,
    load() {
      lifecycle.loadCount += 1;
    },
    enable() {
      lifecycle.enableCount += 1;
    },
    disable() {
      lifecycle.disableCount += 1;
    },
    runHook({ hookId, payload }) {
      const behavior = payload?.externalSkillMode || "normal";
      const result = spawnSync(process.execPath, [adapterPath], {
        input: JSON.stringify({
          hookId,
          behavior,
          payload
        }),
        encoding: "utf8",
        timeout: manifest.failurePolicy.timeoutMs
      });

      if (result.error && result.error.code === "ETIMEDOUT") {
        return {
          writes: {},
          meta: {
            transport: "subprocess_stdio",
            adapterBehavior: behavior,
            simulatedDurationMs: manifest.failurePolicy.timeoutMs + 1,
            timeoutMs: manifest.failurePolicy.timeoutMs
          }
        };
      }

      if (result.error) {
        throw result.error;
      }

      if (result.status !== 0) {
        throw new Error(result.stderr?.trim() || `adapter_exit_${result.status}`);
      }

      const parsed = JSON.parse(result.stdout || "{}");
      return {
        writes: parsed.writes || {},
        meta: {
          transport: "subprocess_stdio",
          adapterBehavior: behavior,
          ...(parsed.meta || {})
        }
      };
    }
  };
}

module.exports = {
  createSkill
};
