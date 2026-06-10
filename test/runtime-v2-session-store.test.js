"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  createSessionStore,
  createFileSessionStoreBackend
} = require("../modules/runtime-v2");
const {
  createRuntimeV2Dependencies
} = require("../api/runtime-v2-routes");

function createTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test("file session-store backend 可在不同 store 实例之间共享 responseContext", () => {
  const dirPath = createTempDir("tad-os-session-store-");
  const backend = createFileSessionStoreBackend({ dirPath });
  const firstStore = createSessionStore({
    responseContextTtlMs: 60_000,
    backend
  });

  firstStore.saveResponseContext({
    responseContextId: "response_context_shared_file_store",
    sessionId: "session_1",
    requestId: "request_1",
    traceId: "trace_1",
    prepareContext: {
      runtimeV2FormalPrepare: {
        formalStatus: "prepared"
      }
    }
  });

  const secondStore = createSessionStore({
    responseContextTtlMs: 60_000,
    backend: createFileSessionStoreBackend({ dirPath })
  });
  const stored = secondStore.getResponseContext("response_context_shared_file_store");

  assert.ok(stored);
  assert.equal(stored.sessionId, "session_1");
  assert.equal(stored.prepareContext.runtimeV2FormalPrepare.formalStatus, "prepared");
  assert.equal(secondStore.getConfig().backendKind, "file");
});

test("createRuntimeV2Dependencies 支持显式使用文件型 responseContext 存储目录", () => {
  const dirPath = createTempDir("tad-os-runtime-deps-store-");
  const firstDependencies = createRuntimeV2Dependencies({
    responseContextTtlMs: 60_000,
    responseContextStoreDir: dirPath,
    assistantLlmClient: {
      async invokeJsonDetailed() {
        return {
          modelOutput: { ok: true },
          routeMeta: { ok: true }
        };
      }
    }
  });

  firstDependencies.sessionStore.saveResponseContext({
    responseContextId: "response_context_runtime_dependencies_file_store",
    sessionId: "session_2",
    requestId: "request_2",
    traceId: "trace_2",
    prepareContext: {
      runtimeV2FormalPrepare: {
        formalStatus: "prepared"
      }
    }
  });

  const secondDependencies = createRuntimeV2Dependencies({
    responseContextTtlMs: 60_000,
    responseContextStoreDir: dirPath,
    assistantLlmClient: {
      async invokeJsonDetailed() {
        return {
          modelOutput: { ok: true },
          routeMeta: { ok: true }
        };
      }
    }
  });

  const stored = secondDependencies.sessionStore.getResponseContext(
    "response_context_runtime_dependencies_file_store"
  );

  assert.ok(stored);
  assert.equal(stored.traceId, "trace_2");
  assert.equal(secondDependencies.sessionStore.getConfig().backendKind, "file");
});
