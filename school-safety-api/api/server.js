const http = require("node:http");
const path = require("node:path");
const {
  loadRuleLibrary,
  loadFactSource,
  loadTimeFactSource,
  loadDynamicFactPack,
  loadDistrictDelta,
  loadDistrictFactBundle,
  loadCityPackAssets,
  loadDistrictPackAssets
} = require("../modules/tr/loaders");
const { getPackRegistry } = require("../modules/tr/pack-registry");
const { createLlmNodeRouter } = require("../modules/tr/llm-node-router");
const { validatePrepareRequest, validateDraftCheckRequest } = require("../modules/tr/contracts");
const { prepareSession, runTrustedRuntimeMainChain } = require("../modules/tr/orchestrator");
const { runDraftCheck } = require("../modules/tr/draft-checker");
const { prefetchSemanticAssistRuntime } = require("../modules/tr/draft-check-semantic-assist-runtime");
const { createSessionStore } = require("../modules/tr/session-store");
const { createTimeFactNetworkVerifier } = require("../modules/tr/time-fact-network-verifier");
const { createSchoolWeatherFactProvider } = require("../packs/school-safety/providers/school-weather-fact-provider");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");
const { createRecommendationAdapter } = require("../modules/pma/recommendation-adapter");
const { getDashboardData, getDocumentPreview } = require("../modules/tr/dashboard-data");
const { renderDashboardShell, renderDocumentPage } = require("./dashboard-view");
const { renderPlaygroundShell } = require("./playground-view");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const PORT = Number(process.env.SCHOOL_SAFETY_API_PORT || process.env.PORT || 4310);
const HOST = process.env.SCHOOL_SAFETY_API_HOST || "127.0.0.1";

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8"
  });
  response.end(JSON.stringify(payload, null, 2));
}

function sendHtml(response, statusCode, html) {
  response.writeHead(statusCode, {
    "Content-Type": "text/html; charset=utf-8"
  });
  response.end(html);
}

function collectRequestBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];

    request.on("data", (chunk) => {
      chunks.push(chunk);
    });

    request.on("end", () => {
      const body = Buffer.concat(chunks).toString("utf8");
      resolve(body ? JSON.parse(body) : {});
    });

    request.on("error", reject);
  });
}

function createApp(overrides = {}) {
  const packRegistry = getPackRegistry(PROJECT_ROOT);
  const packBundle = packRegistry.getActivePack();
  const dependencies = {
    packRegistry,
    packBundle,
    llmNodeRouter: createLlmNodeRouter({ packBundle }),
    capabilityRegistry: packBundle.capabilityRegistry,
    ruleLibrary: loadRuleLibrary(PROJECT_ROOT, {
      extraFileNames: ["school-safety-1530-pack-rules-v1-sample.json"]
    }),
    factSource: loadFactSource(PROJECT_ROOT),
    timeFactSource: loadTimeFactSource(PROJECT_ROOT),
    dynamicFactPack: loadDynamicFactPack(PROJECT_ROOT),
    cityPackAssets: loadCityPackAssets(PROJECT_ROOT),
    districtPackAssets: loadDistrictPackAssets(PROJECT_ROOT),
    districtDelta: loadDistrictDelta(PROJECT_ROOT),
    districtFactBundle: loadDistrictFactBundle(PROJECT_ROOT),
    sessionStore: createSessionStore(),
    dynamicFactDetector: createDynamicFactDetector(),
    recommendationAdapter: createRecommendationAdapter({
      packBundle
    })
  };

  dependencies.weatherFactProvider = packBundle.packProfile?.weatherFactProvider
    ? createSchoolWeatherFactProvider(packBundle.packProfile.weatherFactProvider)
    : null;
  dependencies.timeFactNetworkVerifier = createTimeFactNetworkVerifier({
    weatherFactProvider: dependencies.weatherFactProvider
  });

  for (const [key, value] of Object.entries(overrides)) {
    dependencies[key] = value;
  }

  if (!Object.prototype.hasOwnProperty.call(overrides, "timeFactNetworkVerifier")) {
    dependencies.timeFactNetworkVerifier = createTimeFactNetworkVerifier({
      weatherFactProvider: dependencies.weatherFactProvider
    });
  }

  return http.createServer(async (request, response) => {
    const requestUrl = new URL(request.url, `http://${request.headers.host || `${HOST}:${PORT}`}`);
    const pathname = requestUrl.pathname;

    if (request.method === "GET" && pathname === "/health") {
      sendJson(response, 200, {
        status: "ok",
        service: "school-safety-api",
        host: HOST,
        port: PORT,
        timestamp: new Date().toISOString()
      });
      return;
    }

    if (request.method === "GET" && pathname === "/dashboard") {
      sendHtml(response, 200, renderDashboardShell());
      return;
    }

    if (request.method === "GET" && pathname === "/playground") {
      sendHtml(response, 200, renderPlaygroundShell());
      return;
    }

    if (request.method === "GET" && pathname === "/dashboard/document") {
      try {
        const relativePath = requestUrl.searchParams.get("path");

        if (!relativePath) {
          sendJson(response, 400, {
            error: "missing_document_path"
          });
          return;
        }

        const documentPayload = getDocumentPreview(PROJECT_ROOT, relativePath);
        sendHtml(response, 200, renderDocumentPage(documentPayload));
      } catch (error) {
        sendJson(response, 404, {
          error: error.message
        });
      }
      return;
    }

    if (request.method === "GET" && pathname === "/api/v0/dashboard") {
      sendJson(response, 200, getDashboardData(PROJECT_ROOT));
      return;
    }

    if (request.method === "GET" && pathname === "/api/v0/dashboard/document") {
      try {
        const relativePath = requestUrl.searchParams.get("path");

        if (!relativePath) {
          sendJson(response, 400, {
            error: "missing_document_path"
          });
          return;
        }

        sendJson(response, 200, getDocumentPreview(PROJECT_ROOT, relativePath));
      } catch (error) {
        sendJson(response, 404, {
          error: error.message
        });
      }
      return;
    }

    if (request.method === "POST" && pathname === "/api/v0/prepare") {
      try {
        const payload = await collectRequestBody(request);
        const errors = validatePrepareRequest(payload);

        if (errors.length > 0) {
          sendJson(response, 400, {
            error: "invalid_request_contract",
            details: errors
          });
          return;
        }

        const result = await prepareSession(payload, dependencies);
        sendJson(response, 200, result.response);
      } catch (error) {
        sendJson(response, 400, {
          error: "bad_request",
          details: [error.message]
        });
      }
      return;
    }

    if (request.method === "POST" && pathname === "/api/v0/recommend-and-prepare") {
      try {
        const payload = await collectRequestBody(request);
        const errors = dependencies.recommendationAdapter.validateInput(payload);

        if (errors.length > 0) {
          sendJson(response, 400, {
            error: "invalid_recommendation_input_contract",
            details: errors
          });
          return;
        }

        const result = await dependencies.recommendationAdapter.recommendAndPrepare(payload, dependencies);
        sendJson(response, 200, result);
      } catch (error) {
        sendJson(response, 400, {
          error: "bad_request",
          details: [error.message]
        });
      }
      return;
    }

    if (request.method === "POST" && pathname === "/api/v0/draft-check") {
      try {
        const payload = await collectRequestBody(request);
        const errors = validateDraftCheckRequest(payload);

        if (errors.length > 0) {
          sendJson(response, 400, {
            error: "invalid_draft_check_contract",
            details: errors
          });
          return;
        }

        const handoffLookup = dependencies.sessionStore.getHandoffForDraftCheck(payload.request_meta);
        if (!handoffLookup.ok) {
          sendJson(response, handoffLookup.code === "handoff_context_mismatch" ? 409 : 404, {
            error: handoffLookup.code,
            details: handoffLookup.details
          });
          return;
        }

        const semanticAssistProfile = dependencies.semanticAssistProfile
          || dependencies.packBundle?.packProfile?.draftCheckSemanticAssist
          || null;
        const semanticAssistRuntime = await prefetchSemanticAssistRuntime({
          request: payload,
          handoffRecord: handoffLookup.record,
          llmNodeRouter: dependencies.llmNodeRouter || null,
          semanticAssistProfile
        });
        const result = runDraftCheck({
          request: payload,
          handoffRecord: handoffLookup.record,
          semanticAssistRunner: dependencies.semanticAssistRunner || semanticAssistRuntime.runner || null,
          semanticAssistProfile
        });
        sendJson(response, 200, result);
      } catch (error) {
        sendJson(response, 400, {
          error: "bad_request",
          details: [error.message]
        });
      }
      return;
    }

    if (request.method === "POST" && pathname === "/api/v0/run-main-chain") {
      try {
        const payload = await collectRequestBody(request);
        const handoffId = typeof payload?.handoffId === "string" ? payload.handoffId.trim() : "";

        if (!handoffId) {
          sendJson(response, 400, {
            error: "missing_handoff_id",
            details: ["handoffId 必须是非空字符串。"]
          });
          return;
        }

        const handoffRecord = dependencies.sessionStore.getHandoff(handoffId);
        if (!handoffRecord) {
          sendJson(response, 404, {
            error: "handoff_not_found",
            details: [`未找到 handoffId=${handoffId} 对应的 prepare 上下文，可能已过 TTL 或从未写入。`]
          });
          return;
        }

        const result = await runTrustedRuntimeMainChain({
          handoffRecord,
          dependencies,
          requestMeta: payload?.requestMeta && typeof payload.requestMeta === "object"
            ? payload.requestMeta
            : {},
          enableRepair: payload?.enableRepair !== false
        });
        sendJson(response, 200, result);
      } catch (error) {
        sendJson(response, 400, {
          error: "bad_request",
          details: [error.message]
        });
      }
      return;
    }

    sendJson(response, 404, {
      error: "not_found"
    });
  });
}

function startServer() {
  const server = createApp();
  server.listen(PORT, HOST, () => {
    process.stdout.write(`School Safety API listening on http://${HOST}:${PORT}\n`);
  });
  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = {
  createApp,
  startServer
};
