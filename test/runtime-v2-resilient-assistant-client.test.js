"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  createResilientAssistantLlmClient
} = require("../modules/runtime-v2/resilient-assistant-client");

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function tick() {
  return new Promise((resolve) => setImmediate(resolve));
}

test("resilient assistant client 会在可恢复失败后重试并返回成功结果", async () => {
  let calls = 0;
  const baseClient = {
    async invokeJsonDetailed() {
      calls += 1;
      if (calls === 1) {
        return {
          modelOutput: null,
          routeMeta: {
            ok: false,
            providerInvoked: true,
            failureClass: "timeout",
            elapsedMs: 15
          }
        };
      }

      return {
        modelOutput: { answer: "ok" },
        routeMeta: {
          ok: true,
          providerInvoked: true,
          elapsedMs: 8
        }
      };
    }
  };

  const client = createResilientAssistantLlmClient(baseClient, {
    enabled: true,
    maxRetries: 2,
    retryBaseDelayMs: 0,
    retryMaxDelayMs: 0,
    maxConcurrentRequests: 2,
    maxQueueSize: 4,
    circuitFailureThreshold: 10,
    circuitCooldownMs: 1_000
  });

  const result = await client.invokeJsonDetailed({
    config: {
      requestConfigSummary: { nodeId: "tr-v2.first_draft" }
    }
  });

  assert.equal(calls, 2);
  assert.equal(result.routeMeta.ok, true);
  assert.equal(result.routeMeta.retryCount, 1);
  assert.equal(result.routeMeta.circuitState, "closed");
  assert.deepEqual(result.modelOutput, { answer: "ok" });
});

test("resilient assistant client 会在并发上限下排队执行", async () => {
  const firstGate = deferred();
  const secondGate = deferred();
  const entered = [];

  const baseClient = {
    async invokeJsonDetailed() {
      entered.push(Date.now());
      if (entered.length === 1) {
        await firstGate.promise;
      } else {
        await secondGate.promise;
      }
      return {
        modelOutput: { done: entered.length },
        routeMeta: {
          ok: true,
          providerInvoked: true,
          elapsedMs: 5
        }
      };
    }
  };

  const client = createResilientAssistantLlmClient(baseClient, {
    enabled: true,
    maxConcurrentRequests: 1,
    maxQueueSize: 4,
    maxRetries: 0,
    retryBaseDelayMs: 0,
    retryMaxDelayMs: 0,
    circuitFailureThreshold: 10,
    circuitCooldownMs: 1_000
  });

  const firstPromise = client.invokeJsonDetailed();
  await tick();

  const secondPromise = client.invokeJsonDetailed();
  await tick();

  assert.equal(entered.length, 1);

  firstGate.resolve();
  await tick();
  assert.equal(entered.length, 2);

  secondGate.resolve();
  const [firstResult, secondResult] = await Promise.all([firstPromise, secondPromise]);

  assert.equal(firstResult.routeMeta.ok, true);
  assert.equal(secondResult.routeMeta.ok, true);
  assert.equal(secondResult.routeMeta.queueWaitMs >= 0, true);
});

test("resilient assistant client 会在连续失败后打开熔断", async () => {
  let calls = 0;
  const baseClient = {
    async invokeJsonDetailed() {
      calls += 1;
      return {
        modelOutput: null,
        routeMeta: {
          ok: false,
          providerInvoked: true,
          failureClass: "provider_http_error",
          httpStatus: 503,
          elapsedMs: 11
        }
      };
    }
  };

  const client = createResilientAssistantLlmClient(baseClient, {
    enabled: true,
    maxRetries: 0,
    retryBaseDelayMs: 0,
    retryMaxDelayMs: 0,
    maxConcurrentRequests: 1,
    maxQueueSize: 4,
    circuitFailureThreshold: 2,
    circuitCooldownMs: 1_000
  });

  const first = await client.invokeJsonDetailed();
  const second = await client.invokeJsonDetailed();
  const third = await client.invokeJsonDetailed();

  assert.equal(calls, 2);
  assert.equal(first.routeMeta.ok, false);
  assert.equal(second.routeMeta.ok, false);
  assert.equal(third.routeMeta.failureClass, "llm_circuit_open");
  assert.equal(third.routeMeta.providerInvoked, false);
  assert.equal(third.routeMeta.circuitState, "open");
});
