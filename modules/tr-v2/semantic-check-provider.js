"use strict";

const path = require("node:path");
const { spawn } = require("node:child_process");
const { readDraft } = require("./lightweight-runtime-strategy");

const PROJECT_ROOT = path.resolve(__dirname, "..", "..");
const WORKER_SCRIPT_PATH = path.join(__dirname, "semantic-check-worker.py");

const DEFAULT_SEMANTIC_CHECK_CONFIG = Object.freeze({
  provider: "local_sentence_transformer",
  modelName: "bge-small-zh-v1.5",
  executionMode: "required_point_semantic_assist",
  coveredThreshold: 0.79,
  uncertainThreshold: 0.69,
  strictCoveredThreshold: 0.82,
  strictUncertainThreshold: 0.72,
  flexibleCoveredThreshold: 0.76,
  flexibleUncertainThreshold: 0.66,
  requestTimeoutMs: 10000,
  supportedIssueTypes: ["missing_required_point"]
});

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function compactObject(value = {}) {
  return Object.fromEntries(
    Object.entries(value || {}).filter(([, item]) => {
      if (item === null || item === undefined) {
        return false;
      }
      if (Array.isArray(item)) {
        return item.length > 0;
      }
      if (typeof item === "string") {
        return item.trim().length > 0;
      }
      if (typeof item === "object") {
        return Object.keys(item).length > 0;
      }
      return true;
    })
  );
}

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function toFiniteNumber(value, defaultValue) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : defaultValue;
}

function cloneJson(value) {
  if (value === null || value === undefined) {
    return value;
  }
  return JSON.parse(JSON.stringify(value));
}

function resolveSemanticModelDir(config = {}) {
  if (normalizeText(config.modelDir)) {
    return normalizeText(config.modelDir);
  }
  if (normalizeText(process.env.TR_SEMANTIC_CHECK_MODEL_DIR)) {
    return normalizeText(process.env.TR_SEMANTIC_CHECK_MODEL_DIR);
  }
  const modelName = normalizeText(config.modelName) || DEFAULT_SEMANTIC_CHECK_CONFIG.modelName;
  return path.join(PROJECT_ROOT, ".cache", "models", modelName);
}

function normalizeSemanticCheckConfig(config = null) {
  const source = isPlainObject(config) ? config : {};
  const merged = {
    ...DEFAULT_SEMANTIC_CHECK_CONFIG,
    ...cloneJson(source)
  };
  merged.provider = normalizeText(merged.provider) || DEFAULT_SEMANTIC_CHECK_CONFIG.provider;
  merged.modelName = normalizeText(merged.modelName) || DEFAULT_SEMANTIC_CHECK_CONFIG.modelName;
  merged.executionMode = normalizeText(merged.executionMode) || DEFAULT_SEMANTIC_CHECK_CONFIG.executionMode;
  merged.modelDir = resolveSemanticModelDir(merged);
  merged.coveredThreshold = toFiniteNumber(merged.coveredThreshold, DEFAULT_SEMANTIC_CHECK_CONFIG.coveredThreshold);
  merged.uncertainThreshold = toFiniteNumber(merged.uncertainThreshold, DEFAULT_SEMANTIC_CHECK_CONFIG.uncertainThreshold);
  merged.strictCoveredThreshold = toFiniteNumber(
    merged.strictCoveredThreshold,
    DEFAULT_SEMANTIC_CHECK_CONFIG.strictCoveredThreshold
  );
  merged.strictUncertainThreshold = toFiniteNumber(
    merged.strictUncertainThreshold,
    DEFAULT_SEMANTIC_CHECK_CONFIG.strictUncertainThreshold
  );
  merged.flexibleCoveredThreshold = toFiniteNumber(
    merged.flexibleCoveredThreshold,
    DEFAULT_SEMANTIC_CHECK_CONFIG.flexibleCoveredThreshold
  );
  merged.flexibleUncertainThreshold = toFiniteNumber(
    merged.flexibleUncertainThreshold,
    DEFAULT_SEMANTIC_CHECK_CONFIG.flexibleUncertainThreshold
  );
  merged.requestTimeoutMs = toFiniteNumber(
    merged.requestTimeoutMs,
    DEFAULT_SEMANTIC_CHECK_CONFIG.requestTimeoutMs
  );
  merged.supportedIssueTypes = Array.isArray(merged.supportedIssueTypes)
    ? merged.supportedIssueTypes.map(normalizeText).filter(Boolean)
    : cloneJson(DEFAULT_SEMANTIC_CHECK_CONFIG.supportedIssueTypes);

  return compactObject(merged);
}

function listSemanticPoints(validationContract = null, pointIds = []) {
  const pointIdSet = new Set((Array.isArray(pointIds) ? pointIds : []).map((item) => normalizeText(item)).filter(Boolean));
  const requiredPoints = Array.isArray(validationContract?.requiredPoints)
    ? validationContract.requiredPoints
    : [];

  return requiredPoints
    .filter((point) => pointIdSet.has(normalizeText(point?.pointId)))
    .map((point) => compactObject({
      pointId: normalizeText(point?.pointId),
      coreMeaning: normalizeText(point?.coreMeaning),
      expressionHint: normalizeText(point?.expressionHint),
      requiredEvidenceSlots: Array.isArray(point?.requiredEvidenceSlots)
        ? point.requiredEvidenceSlots.map(normalizeText).filter(Boolean)
        : [],
      validationMode: normalizeText(point?.validationMode)
    }))
    .filter((point) => point.pointId && (point.coreMeaning || point.expressionHint || point.requiredEvidenceSlots?.length > 0));
}

class SemanticCheckWorkerClient {
  constructor(config = {}) {
    this.config = config;
    this.buffer = "";
    this.requestCounter = 0;
    this.pending = new Map();
    this.stderrBuffer = "";
    this.closed = false;
    this.process = spawn(
      normalizeText(process.env.TR_SEMANTIC_CHECK_PYTHON_BIN) || "python3",
      ["-u", WORKER_SCRIPT_PATH, config.modelDir],
      {
        cwd: PROJECT_ROOT,
        env: {
          ...process.env,
          PYTHONUNBUFFERED: "1"
        },
        stdio: ["pipe", "pipe", "pipe"]
      }
    );

    this.process.stdout.setEncoding("utf8");
    this.process.stderr.setEncoding("utf8");
    this.process.stdout.on("data", (chunk) => this.handleStdout(chunk));
    this.process.stderr.on("data", (chunk) => {
      this.stderrBuffer = `${this.stderrBuffer}${chunk}`.slice(-4000);
    });
    this.process.on("exit", (code, signal) => {
      this.closed = true;
      const error = new Error(`semantic_worker_exited code=${code} signal=${signal}`);
      for (const pending of this.pending.values()) {
        clearTimeout(pending.timeoutHandle);
        pending.reject(error);
      }
      this.pending.clear();
    });
    this.process.on("error", (error) => {
      this.closed = true;
      for (const pending of this.pending.values()) {
        clearTimeout(pending.timeoutHandle);
        pending.reject(error);
      }
      this.pending.clear();
    });
  }

  handleStdout(chunk) {
    this.buffer += chunk;
    while (this.buffer.includes("\n")) {
      const newlineIndex = this.buffer.indexOf("\n");
      const line = this.buffer.slice(0, newlineIndex).trim();
      this.buffer = this.buffer.slice(newlineIndex + 1);
      if (!line) {
        continue;
      }
      let parsed = null;
      try {
        parsed = JSON.parse(line);
      } catch (error) {
        continue;
      }
      const requestId = normalizeText(parsed?.requestId);
      if (!requestId || !this.pending.has(requestId)) {
        continue;
      }
      const pending = this.pending.get(requestId);
      this.pending.delete(requestId);
      clearTimeout(pending.timeoutHandle);
      pending.resolve(parsed);
    }
  }

  invoke(payload = {}, timeoutMs = 4000) {
    if (this.closed || !this.process || this.process.killed) {
      return Promise.reject(new Error("semantic_worker_unavailable"));
    }

    const requestId = `semantic-${Date.now()}-${this.requestCounter += 1}`;
    const requestPayload = {
      ...payload,
      requestId
    };

    return new Promise((resolve, reject) => {
      const timeoutHandle = setTimeout(() => {
        this.pending.delete(requestId);
        reject(new Error("semantic_worker_timeout"));
      }, timeoutMs);

      this.pending.set(requestId, {
        resolve,
        reject,
        timeoutHandle
      });

      try {
        this.process.stdin.write(`${JSON.stringify(requestPayload)}\n`);
      } catch (error) {
        clearTimeout(timeoutHandle);
        this.pending.delete(requestId);
        reject(error);
      }
    });
  }
}

const workerClients = new Map();

function readWorkerClient(config = {}) {
  const key = `${config.modelDir}::${config.provider}`;
  if (!workerClients.has(key)) {
    workerClients.set(key, new SemanticCheckWorkerClient(config));
  }
  return workerClients.get(key);
}

function primeSemanticCheckWorker(semanticCheckConfig = null) {
  const config = normalizeSemanticCheckConfig(semanticCheckConfig);
  return readWorkerClient(config);
}

async function runSemanticPointCheck({
  currentDraft = null,
  validationContract = null,
  pointIds = [],
  semanticCheckConfig = null
} = {}) {
  const config = normalizeSemanticCheckConfig(semanticCheckConfig);
  const draft = readDraft(currentDraft);
  const bodyText = normalizeText(draft?.body);
  const requiredPoints = listSemanticPoints(validationContract, pointIds);

  if (!bodyText) {
    return {
      ok: false,
      failureClass: "semantic_check_missing_draft_body",
      errorMessage: "semantic_check_missing_draft_body"
    };
  }
  if (requiredPoints.length === 0) {
    return {
      ok: false,
      failureClass: "semantic_check_missing_required_points",
      errorMessage: "semantic_check_missing_required_points"
    };
  }

  const worker = readWorkerClient(config);
  const result = await worker.invoke({
    bodyText,
    requiredPoints,
    thresholds: compactObject({
      coveredThreshold: config.coveredThreshold,
      uncertainThreshold: config.uncertainThreshold,
      strictCoveredThreshold: config.strictCoveredThreshold,
      strictUncertainThreshold: config.strictUncertainThreshold,
      flexibleCoveredThreshold: config.flexibleCoveredThreshold,
      flexibleUncertainThreshold: config.flexibleUncertainThreshold
    })
  }, config.requestTimeoutMs);

  if (!result?.ok) {
    return {
      ok: false,
      failureClass: normalizeText(result?.failureClass) || "semantic_check_provider_failed",
      errorMessage: normalizeText(result?.errorMessage) || "semantic_check_provider_failed",
      traceback: normalizeText(result?.traceback) || worker.stderrBuffer || null
    };
  }

  return {
    ok: true,
    provider: config.provider,
    modelName: config.modelName,
    executionMode: config.executionMode,
    elapsedMs: toFiniteNumber(result?.elapsedMs, 0),
    pointChecks: Array.isArray(result?.pointChecks) ? result.pointChecks.map((item) => cloneJson(item)) : [],
    segmentCount: toFiniteNumber(result?.segmentCount, 0)
  };
}

module.exports = {
  DEFAULT_SEMANTIC_CHECK_CONFIG,
  normalizeSemanticCheckConfig,
  primeSemanticCheckWorker,
  runSemanticPointCheck
};
