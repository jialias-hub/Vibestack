"use strict";

const http = require("node:http");
const path = require("node:path");
const { sendJson } = require("./http-utils");
const {
  createRuntimeV2Dependencies,
  handleRuntimeV2Route
} = require("./runtime-v2-routes");
const {
  createSchoolSafetyRuntimeWorkbenchDependencies,
  handleSchoolSafetyRuntimeWorkbenchRoute
} = require("./school-safety-runtime-workbench-routes");
const {
  createBuildtimeDependencies,
  handleBuildtimeRoute
} = require("./buildtime-routes");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const PORT = Number(process.env.TAD_OS_RUNTIME_API_PORT || process.env.PORT || 4310);
const HOST = process.env.TAD_OS_RUNTIME_API_HOST || "127.0.0.1";

function routeRequiresRuntimeDependencies(requestUrl, method) {
  return method === "POST" && [
    "/api/v0/prepare",
    "/api/v0/run-main-chain"
  ].includes(requestUrl.pathname);
}

function routeRequiresSchoolWorkbenchDependencies(requestUrl, method) {
  if (method === "POST" && [
    "/api/v0/school-safety-v2/workbench/run",
    "/api/v0/school-safety-v2/workbench/run-async",
    "/api/v0/school-safety-v2/workbench/jobs/run-next",
    "/api/v0/pack-rules/workbench/run-preview",
    "/api/v0/school-safety-v2/workbench/save-result"
  ].includes(requestUrl.pathname)) {
    return true;
  }

  return method === "GET" && [
    "/api/v0/school-safety-v2/workbench/jobs",
    "/api/v0/school-safety-v2/workbench/runtime-state"
  ].includes(requestUrl.pathname);
}

function isSchoolWorkbenchRoute(requestUrl) {
  return [
    "/school-safety-v2-workbench",
    "/api/v0/school-safety-v2/workbench/run",
    "/api/v0/school-safety-v2/workbench/run-async",
    "/api/v0/school-safety-v2/workbench/jobs",
    "/api/v0/school-safety-v2/workbench/runtime-state",
    "/api/v0/school-safety-v2/workbench/jobs/run-next",
    "/api/v0/pack-rules/workbench/run-preview",
    "/api/v0/school-safety-v2/workbench/save-result"
  ].includes(requestUrl.pathname);
}

function createApp(overrides = {}) {
  let runtimeDependencies = null;
  let schoolWorkbenchDependencies = null;
  const buildtimeDependencies = createBuildtimeDependencies({
    projectRoot: PROJECT_ROOT,
    dkbAgent: overrides.dkbAgent || null,
    frontchainAgent: overrides.frontchainAgent || null,
    tadNativeClient: overrides.tadNativeClient || null,
    hermesClient: overrides.hermesClient || null,
    connectorClients: overrides.connectorClients || null,
    connectorClientBindings: overrides.connectorClientBindings || null,
    env: overrides.env || process.env,
    fetchFn: overrides.fetchFn || globalThis.fetch
  });

  return http.createServer(async (request, response) => {
    const requestUrl = new URL(request.url, `http://${request.headers.host || `${HOST}:${PORT}`}`);
    const needsRuntimeDependencies = routeRequiresRuntimeDependencies(requestUrl, request.method);
    const needsSchoolWorkbenchDependencies = routeRequiresSchoolWorkbenchDependencies(requestUrl, request.method);

    if (needsRuntimeDependencies && !runtimeDependencies) {
      try {
        runtimeDependencies = createRuntimeV2Dependencies(overrides);
      } catch (error) {
        sendJson(response, 500, {
          error: "runtime_v2_dependencies_not_configured",
          details: [error.message]
        });
        return;
      }
    }

    if (needsSchoolWorkbenchDependencies && !schoolWorkbenchDependencies) {
      try {
        schoolWorkbenchDependencies = createSchoolSafetyRuntimeWorkbenchDependencies(overrides);
      } catch (error) {
        sendJson(response, 500, {
          error: "school_workbench_dependencies_not_configured",
          details: [error.message]
        });
        return;
      }
    }

    if (isSchoolWorkbenchRoute(requestUrl) && await handleSchoolSafetyRuntimeWorkbenchRoute({
      request,
      response,
      requestUrl,
      dependencies: schoolWorkbenchDependencies || {},
      host: HOST,
      port: PORT
    })) {
      return;
    }

    if (await handleRuntimeV2Route({
      request,
      response,
      requestUrl,
      dependencies: runtimeDependencies || {},
      host: HOST,
      port: PORT
    })) {
      return;
    }

    if (await handleBuildtimeRoute({
      request,
      response,
      requestUrl,
      projectRoot: PROJECT_ROOT,
      dependencies: buildtimeDependencies
    })) {
      return;
    }

    sendJson(response, 404, {
      error: "not_found"
    });
  });
}

function startServer() {
  const server = createApp({
    responseContextTtlMs: Number(process.env.TAD_OS_RESPONSE_CONTEXT_TTL_MS)
  });
  server.listen(PORT, HOST, () => {
    process.stdout.write(`TAD OS Runtime API listening on http://${HOST}:${PORT}\n`);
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
