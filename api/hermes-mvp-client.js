"use strict";

const http = require("node:http");
const https = require("node:https");
const fs = require("node:fs");
const path = require("node:path");

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function toPositiveInteger(value, fallback) {
  const parsed = Number.parseInt(String(value || ""), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function readSimpleEnvFile(filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    return {};
  }

  const source = fs.readFileSync(filePath, "utf8");
  const result = {};

  for (const rawLine of source.split(/\r?\n/u)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }
    const separatorIndex = line.indexOf("=");
    if (separatorIndex <= 0) {
      continue;
    }
    const key = line.slice(0, separatorIndex).trim();
    const value = line.slice(separatorIndex + 1).trim();
    result[key] = value;
  }

  return result;
}

function resolveBaseUrl({
  projectRoot,
  env = process.env,
  baseUrl = null
} = {}) {
  if (normalizeText(baseUrl)) {
    return normalizeText(baseUrl);
  }

  const envFile = projectRoot ? path.resolve(projectRoot, ".env.hermes-mvp") : null;
  const fileEnv = readSimpleEnvFile(envFile);
  const merged = {
    ...fileEnv,
    ...env
  };
  const host = normalizeText(merged.TAD_OS_HERMES_HOST) || "127.0.0.1";
  const port = normalizeText(merged.TAD_OS_HERMES_PORT) || "8787";
  return `http://${host}:${port}`;
}

function resolveTimeoutMs({
  projectRoot,
  env = process.env,
  timeoutMs = null
} = {}) {
  if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
    return timeoutMs;
  }

  const envFile = projectRoot ? path.resolve(projectRoot, ".env.hermes-mvp") : null;
  const fileEnv = readSimpleEnvFile(envFile);
  const merged = {
    ...fileEnv,
    ...env
  };
  return toPositiveInteger(
    merged.TAD_OS_HERMES_CLIENT_TIMEOUT_MS || merged.HERMES_MVP_CLIENT_TIMEOUT_MS,
    120000
  );
}

function requestJson({
  method,
  baseUrl,
  pathname,
  payload = null,
  timeoutMs = 120000
}) {
  return new Promise((resolve, reject) => {
    const targetUrl = new URL(pathname, baseUrl);
    const transport = targetUrl.protocol === "https:" ? https : http;
    const requestBody = payload === null ? null : JSON.stringify(payload);

    const request = transport.request({
      protocol: targetUrl.protocol,
      hostname: targetUrl.hostname,
      port: targetUrl.port,
      path: `${targetUrl.pathname}${targetUrl.search}`,
      method,
      headers: requestBody
        ? {
            "content-type": "application/json",
            "content-length": Buffer.byteLength(requestBody)
          }
        : undefined,
      timeout: timeoutMs
    }, (response) => {
      const chunks = [];
      response.on("data", (chunk) => chunks.push(chunk));
      response.on("end", () => {
        const text = Buffer.concat(chunks).toString("utf8");
        let body = null;
        try {
          body = text ? JSON.parse(text) : null;
        } catch (error) {
          reject(new Error(`hermes_mvp_invalid_json_response:${error.message}`));
          return;
        }

        if (response.statusCode >= 200 && response.statusCode < 300) {
          resolve(body);
          return;
        }

        const errorMessage = Array.isArray(body?.details)
          ? body.details.join("；")
          : normalizeText(body?.error) || `hermes_mvp_http_${response.statusCode}`;
        const requestError = new Error(errorMessage);
        requestError.statusCode = response.statusCode;
        requestError.responseBody = body;
        reject(requestError);
      });
    });

    request.on("timeout", () => {
      request.destroy(new Error("hermes_mvp_request_timeout"));
    });
    request.on("error", reject);

    if (requestBody) {
      request.write(requestBody);
    }
    request.end();
  });
}

function createHermesMvpClient(options = {}) {
  const resolvedBaseUrl = resolveBaseUrl(options);
  const timeoutMs = resolveTimeoutMs(options);

  return {
    getConfig() {
      return {
        baseUrl: resolvedBaseUrl,
        timeoutMs
      };
    },
    async getHealth() {
      return requestJson({
        method: "GET",
        baseUrl: resolvedBaseUrl,
        pathname: "/health",
        timeoutMs
      });
    },
    async getProfiles() {
      return requestJson({
        method: "GET",
        baseUrl: resolvedBaseUrl,
        pathname: "/profiles",
        timeoutMs
      });
    },
    async run(payload, requestOptions = {}) {
      const requestTimeoutMs = toPositiveInteger(requestOptions.timeoutMs, null)
        || toPositiveInteger(payload?.request_timeout_ms || payload?.timeout_ms, null)
        || timeoutMs;
      return requestJson({
        method: "POST",
        baseUrl: resolvedBaseUrl,
        pathname: "/run",
        payload,
        timeoutMs: requestTimeoutMs
      });
    }
  };
}

module.exports = {
  createHermesMvpClient,
  resolveTimeoutMs
};
