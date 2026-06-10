"use strict";

const {
  sanitizeFormalRuntimeResponse,
  prepareRuntimeV2Session,
  createSessionStore,
  createFileSessionStoreBackend,
  createResilientAssistantLlmClient
} = require("../modules/runtime-v2");
const {
  createDeploymentBoundAssistantLlmClient
} = require("../modules/runtime-v2/deployment-assistant-client");
const { runRuntimeV2FormalMainChain } = require("../modules/tr-v2/orchestrator");
const { renderPlaygroundShell } = require("./playground-view");
const {
  sendJson,
  sendHtml,
  collectRequestBody
} = require("./http-utils");

function sendRuntimeJson(response, statusCode, payload) {
  sendJson(response, statusCode, sanitizeFormalRuntimeResponse(payload));
}

function buildSessionStore(options = {}) {
  if (options.sessionStore) {
    return options.sessionStore;
  }

  if (typeof options.responseContextStoreDir === "string" && options.responseContextStoreDir.trim().length > 0) {
    return createSessionStore({
      responseContextTtlMs: options.responseContextTtlMs,
      backend: createFileSessionStoreBackend({
        dirPath: options.responseContextStoreDir
      })
    });
  }

  return createSessionStore({
    responseContextTtlMs: options.responseContextTtlMs
  });
}

function buildAssistantClient(options = {}) {
  const baseClient = options.assistantLlmClient || createDeploymentBoundAssistantLlmClient({
    env: options.env || process.env,
    bindingFilePath: options.providerBindingFilePath || process.env.TAD_OS_PROVIDER_BINDING_FILE
  });

  return createResilientAssistantLlmClient(baseClient, {
    env: options.env || process.env,
    ...(options.assistantLlmResilienceOptions && typeof options.assistantLlmResilienceOptions === "object"
      ? options.assistantLlmResilienceOptions
      : {})
  });
}

function createRuntimeV2Dependencies(options = {}) {
  if (!options.sessionStore && (!Number.isFinite(options.responseContextTtlMs) || options.responseContextTtlMs <= 0)) {
    throw new Error("createApp requires explicit positive responseContextTtlMs or sessionStore");
  }

  const sessionStore = buildSessionStore(options);

  return {
    sessionStore,
    assistantLlmClient: buildAssistantClient(options),
    env: options.env || process.env,
    packResolver: options.packResolver || options.formalPackResolver || null,
    formalPackResolver: options.formalPackResolver || options.packResolver || null,
    packCompiler: options.packCompiler || options.formalRuntimeInputCompiler || null,
    formalRuntimeInputCompiler: options.formalRuntimeInputCompiler || options.packCompiler || null,
    selectionIndex: options.selectionIndex || options.routeSelectionIndex || options.packSelectionIndex || null,
    routeSelectionIndex: options.routeSelectionIndex || options.selectionIndex || null,
    packSelectionIndex: options.packSelectionIndex || options.selectionIndex || null,
    sessionId: options.sessionId || null,
    traceId: options.traceId || null
  };
}

async function handleRuntimeV2Route({
  request,
  response,
  requestUrl,
  dependencies,
  host,
  port
}) {
  const pathname = requestUrl.pathname;

  if (request.method === "GET" && pathname === "/health") {
    sendJson(response, 200, {
      status: "ok",
      service: "tad-os-runtime",
      host,
      port,
      timestamp: new Date().toISOString()
    });
    return true;
  }

  if (request.method === "GET" && pathname === "/playground") {
    sendHtml(response, 200, renderPlaygroundShell());
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/prepare") {
    try {
      const payload = await collectRequestBody(request);
      const result = await prepareRuntimeV2Session(payload, dependencies);
      sendRuntimeJson(response, 200, result.response);
    } catch (error) {
      sendJson(response, 400, {
        error: "bad_request",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/run-main-chain") {
    try {
      const payload = await collectRequestBody(request);
      const responseContextId = typeof payload?.responseContextId === "string" ? payload.responseContextId.trim() : "";

      if (!responseContextId) {
        sendJson(response, 400, {
          error: "missing_response_context_id",
          details: ["responseContextId 必须是非空字符串。"]
        });
        return true;
      }

      const sessionRecord = dependencies.sessionStore.getResponseContext(responseContextId);
      if (!sessionRecord) {
        sendJson(response, 404, {
          error: "response_context_not_found",
          details: [`未找到 responseContextId=${responseContextId} 对应的 prepare 上下文，可能已过期或从未写入。`]
        });
        return true;
      }

      if (!sessionRecord?.prepareContext?.runtimeV2FormalPrepare) {
        sendJson(response, 409, {
          error: "formal_prepare_context_missing",
          details: ["当前 responseContext 记录不包含 V2 正式 prepare 上下文，不能启动正式 main-chain。"]
        });
        return true;
      }

      const result = await runRuntimeV2FormalMainChain({
        sessionRecord,
        dependencies
      });
      sendRuntimeJson(response, 200, result);
    } catch (error) {
      sendJson(response, 400, {
        error: "bad_request",
        details: [error.message]
      });
    }
    return true;
  }

  return false;
}

module.exports = {
  createRuntimeV2Dependencies,
  handleRuntimeV2Route
};
