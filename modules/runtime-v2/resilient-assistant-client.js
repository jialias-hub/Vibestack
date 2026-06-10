"use strict";

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function readBoolean(value) {
  if (typeof value === "boolean") {
    return value;
  }
  const text = normalizeText(value).toLowerCase();
  return ["1", "true", "yes", "on", "enabled"].includes(text);
}

function readPositiveInteger(value, defaultValue) {
  const numeric = Number(value);
  return Number.isInteger(numeric) && numeric > 0 ? numeric : defaultValue;
}

function readNonNegativeInteger(value, defaultValue) {
  const numeric = Number(value);
  return Number.isInteger(numeric) && numeric >= 0 ? numeric : defaultValue;
}

function sleep(ms) {
  const delayMs = Number(ms);
  if (!Number.isFinite(delayMs) || delayMs <= 0) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    setTimeout(resolve, delayMs);
  });
}

function createFailureResult({
  startedAt,
  failureClass,
  providerInvoked,
  requestConfigSummary = null,
  retryCount = 0,
  queueWaitMs = 0,
  queueDepthAtEntry = 0,
  circuitState = "closed",
  circuitRetryAfterMs = null,
  httpStatus = null,
  providerErrorCode = null,
  rawFailureClass = null,
  contentLength = 0
} = {}) {
  return {
    modelOutput: null,
    routeMeta: {
      ok: false,
      providerInvoked: providerInvoked === true,
      failureClass,
      httpStatus,
      providerErrorCode,
      rawFailureClass,
      elapsedMs: Date.now() - startedAt,
      contentLength,
      requestConfigSummary,
      retryCount,
      queueWaitMs,
      queueDepthAtEntry,
      circuitState,
      circuitRetryAfterMs
    }
  };
}

function normalizeRetryableHttpStatusSet(statuses = [429, 500, 502, 503, 504]) {
  return new Set(
    Array.isArray(statuses)
      ? statuses.map((item) => Number(item)).filter((item) => Number.isInteger(item) && item > 0)
      : [429, 500, 502, 503, 504]
  );
}

function shouldRetryRouteMeta(routeMeta = {}, retryableHttpStatuses = new Set()) {
  if (!routeMeta || routeMeta.ok === true) {
    return false;
  }

  const failureClass = normalizeText(routeMeta.failureClass);
  const httpStatus = Number(routeMeta.httpStatus);

  if (failureClass === "timeout" || failureClass === "provider_request_failed") {
    return true;
  }

  if (failureClass === "provider_http_error" && retryableHttpStatuses.has(httpStatus)) {
    return true;
  }

  return false;
}

function readResilienceOptions(options = {}) {
  const env = options.env || process.env;
  const enabled = options.enabled ?? readBoolean(env.TAD_OS_ASSISTANT_RESILIENCE_ENABLED);

  return {
    enabled: enabled === true,
    maxConcurrentRequests: readPositiveInteger(
      options.maxConcurrentRequests ?? env.TAD_OS_ASSISTANT_MAX_CONCURRENT_REQUESTS,
      4
    ),
    maxQueueSize: readNonNegativeInteger(
      options.maxQueueSize ?? env.TAD_OS_ASSISTANT_MAX_QUEUE_SIZE,
      64
    ),
    maxRetries: readNonNegativeInteger(
      options.maxRetries ?? env.TAD_OS_ASSISTANT_MAX_RETRIES,
      2
    ),
    retryBaseDelayMs: readNonNegativeInteger(
      options.retryBaseDelayMs ?? env.TAD_OS_ASSISTANT_RETRY_BASE_DELAY_MS,
      120
    ),
    retryMaxDelayMs: readNonNegativeInteger(
      options.retryMaxDelayMs ?? env.TAD_OS_ASSISTANT_RETRY_MAX_DELAY_MS,
      1200
    ),
    circuitFailureThreshold: readPositiveInteger(
      options.circuitFailureThreshold ?? env.TAD_OS_ASSISTANT_CIRCUIT_FAILURE_THRESHOLD,
      6
    ),
    circuitCooldownMs: readPositiveInteger(
      options.circuitCooldownMs ?? env.TAD_OS_ASSISTANT_CIRCUIT_COOLDOWN_MS,
      15_000
    ),
    retryableHttpStatuses: normalizeRetryableHttpStatusSet(
      options.retryableHttpStatuses || [429, 500, 502, 503, 504]
    )
  };
}

function computeBackoffDelayMs(baseDelayMs, retryIndex, maxDelayMs) {
  const delay = Math.min(maxDelayMs, baseDelayMs * (2 ** Math.max(0, retryIndex - 1)));
  return Number.isFinite(delay) && delay > 0 ? delay : 0;
}

function createResilientAssistantLlmClient(baseClient, options = {}) {
  if (!baseClient || typeof baseClient.invokeJsonDetailed !== "function") {
    return baseClient || null;
  }

  const policy = readResilienceOptions(options);
  if (!policy.enabled) {
    return baseClient;
  }

  let inFlightCount = 0;
  const waitQueue = [];
  let failureStreak = 0;
  let circuitOpenUntilMs = 0;

  function getCircuitState(nowMs = Date.now()) {
    if (circuitOpenUntilMs > nowMs) {
      return {
        state: "open",
        retryAfterMs: circuitOpenUntilMs - nowMs
      };
    }
    return {
      state: "closed",
      retryAfterMs: null
    };
  }

  function releaseNextWaiter() {
    const next = waitQueue.shift();
    if (next) {
      next();
    }
  }

  function releaseSlot() {
    inFlightCount = Math.max(0, inFlightCount - 1);
    releaseNextWaiter();
  }

  async function acquireSlot() {
    if (inFlightCount < policy.maxConcurrentRequests) {
      inFlightCount += 1;
      return {
        accepted: true,
        queueWaitMs: 0,
        queueDepthAtEntry: waitQueue.length
      };
    }

    if (waitQueue.length >= policy.maxQueueSize) {
      return {
        accepted: false,
        queueWaitMs: 0,
        queueDepthAtEntry: waitQueue.length
      };
    }

    const queuedAt = Date.now();
    let resolveWaiter;
    const waiter = new Promise((resolve) => {
      resolveWaiter = resolve;
    });
    waitQueue.push(resolveWaiter);
    await waiter;
    inFlightCount += 1;
    return {
      accepted: true,
      queueWaitMs: Date.now() - queuedAt,
      queueDepthAtEntry: waitQueue.length
    };
  }

  function markSuccess() {
    failureStreak = 0;
    circuitOpenUntilMs = 0;
  }

  function markFailure() {
    failureStreak += 1;
    if (failureStreak >= policy.circuitFailureThreshold) {
      circuitOpenUntilMs = Date.now() + policy.circuitCooldownMs;
    }
  }

  async function invokeJsonDetailed(args = {}) {
    const startedAt = Date.now();
    const circuitStateBeforeAcquire = getCircuitState(startedAt);
    const requestConfigSummary = args?.config?.requestConfigSummary || null;

    if (circuitStateBeforeAcquire.state === "open") {
      return createFailureResult({
        startedAt,
        failureClass: "llm_circuit_open",
        providerInvoked: false,
        requestConfigSummary,
        circuitState: circuitStateBeforeAcquire.state,
        circuitRetryAfterMs: circuitStateBeforeAcquire.retryAfterMs
      });
    }

    const slot = await acquireSlot();
    if (!slot.accepted) {
      return createFailureResult({
        startedAt,
        failureClass: "llm_queue_overflow",
        providerInvoked: false,
        requestConfigSummary,
        queueDepthAtEntry: slot.queueDepthAtEntry
      });
    }

    let retryCount = 0;
    let lastResult = null;

    try {
      while (retryCount <= policy.maxRetries) {
        const circuitStateInside = getCircuitState();
        if (circuitStateInside.state === "open") {
          return createFailureResult({
            startedAt,
            failureClass: "llm_circuit_open",
            providerInvoked: false,
            requestConfigSummary,
            retryCount,
            queueWaitMs: slot.queueWaitMs,
            queueDepthAtEntry: slot.queueDepthAtEntry,
            circuitState: circuitStateInside.state,
            circuitRetryAfterMs: circuitStateInside.retryAfterMs
          });
        }

        lastResult = await baseClient.invokeJsonDetailed(args);
        if (lastResult?.routeMeta?.ok === true) {
          markSuccess();
          return {
            ...lastResult,
            routeMeta: {
              ...lastResult.routeMeta,
              retryCount,
              queueWaitMs: slot.queueWaitMs,
              queueDepthAtEntry: slot.queueDepthAtEntry,
              circuitState: "closed",
              circuitRetryAfterMs: null
            }
          };
        }

        const routeMeta = lastResult?.routeMeta || {};
        if (retryCount >= policy.maxRetries || !shouldRetryRouteMeta(routeMeta, policy.retryableHttpStatuses)) {
          markFailure();
          return {
            ...lastResult,
            routeMeta: {
              ...routeMeta,
              retryCount,
              queueWaitMs: slot.queueWaitMs,
              queueDepthAtEntry: slot.queueDepthAtEntry,
              circuitState: getCircuitState().state,
              circuitRetryAfterMs: getCircuitState().retryAfterMs
            }
          };
        }

        retryCount += 1;
        await sleep(computeBackoffDelayMs(policy.retryBaseDelayMs, retryCount, policy.retryMaxDelayMs));
      }

      markFailure();
      return {
        ...lastResult,
        routeMeta: {
          ...(lastResult?.routeMeta || {}),
          retryCount,
          queueWaitMs: slot.queueWaitMs,
          queueDepthAtEntry: slot.queueDepthAtEntry,
          circuitState: getCircuitState().state,
          circuitRetryAfterMs: getCircuitState().retryAfterMs
        }
      };
    } finally {
      releaseSlot();
    }
  }

  async function invokeJson(args = {}) {
    const detailed = await invokeJsonDetailed(args);
    return detailed?.modelOutput;
  }

  return {
    ...baseClient,
    invokeJsonDetailed,
    invokeJson
  };
}

module.exports = {
  createResilientAssistantLlmClient,
  readResilienceOptions,
  shouldRetryRouteMeta
};
