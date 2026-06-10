"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  createMemoryWorkerRegistryBackend,
  createFileWorkerRegistryBackend,
  createRedisWorkerRegistryBackend,
  createWorkerRegistry
} = require("../modules/runtime-v2");

function createFakeRedisCommandExecutor() {
  const strings = new Map();
  const sets = new Map();

  function readSet(key) {
    if (!sets.has(key)) {
      sets.set(key, new Set());
    }
    return sets.get(key);
  }

  return {
    async exec(command, ...args) {
      switch (String(command).toUpperCase()) {
        case "SET":
          strings.set(args[0], args[1]);
          return "OK";
        case "GET":
          return strings.get(args[0]) || null;
        case "DEL":
          strings.delete(args[0]);
          return 1;
        case "SADD":
          readSet(args[0]).add(args[1]);
          return 1;
        case "SREM":
          readSet(args[0]).delete(args[1]);
          return 1;
        case "SMEMBERS":
          return Array.from(readSet(args[0]));
        case "MGET":
          return args.map((key) => strings.get(key) || null);
        default:
          throw new Error(`unsupported_fake_redis_command:${command}`);
      }
    }
  };
}

test("runtime-v2 worker registry 会记录 heartbeat 并区分 active 与 stale", async () => {
  let currentTime = 1_000;
  const registry = createWorkerRegistry({
    backend: createMemoryWorkerRegistryBackend(),
    now: () => currentTime,
    heartbeatTtlMs: 100
  });

  const active = await registry.upsertHeartbeat({
    workerId: "worker-a",
    status: "busy",
    jobId: "job-1",
    metadata: { entry: "test" }
  });
  assert.equal(active.liveness, "active");
  assert.equal(active.jobId, "job-1");

  currentTime = 1_050;
  const sameWorker = await registry.getWorker("worker-a");
  assert.equal(sameWorker.stale, false);

  currentTime = 1_120;
  const staleWorker = await registry.getWorker("worker-a");
  assert.equal(staleWorker.stale, true);
  assert.equal(staleWorker.liveness, "stale");
});

test("runtime-v2 worker registry stats 会按 busy idle stale 统计", async () => {
  let currentTime = 2_000;
  const registry = createWorkerRegistry({
    backend: createMemoryWorkerRegistryBackend(),
    now: () => currentTime,
    heartbeatTtlMs: 100
  });

  await registry.upsertHeartbeat({ workerId: "worker-busy", status: "busy", jobId: "job-2" });
  await registry.upsertHeartbeat({ workerId: "worker-idle", status: "idle" });
  currentTime = 2_150;
  await registry.upsertHeartbeat({ workerId: "worker-new", status: "idle" });

  const stats = await registry.getStats();
  assert.equal(stats.totalCount, 3);
  assert.equal(stats.activeCount, 1);
  assert.equal(stats.idleCount, 1);
  assert.equal(stats.busyCount, 0);
  assert.equal(stats.staleCount, 2);
});

test("runtime-v2 file worker registry 支持跨实例可见", async () => {
  const dirPath = fs.mkdtempSync(path.join(os.tmpdir(), "runtime-v2-worker-registry-"));
  const backend = createFileWorkerRegistryBackend({ dirPath });
  const registryA = createWorkerRegistry({
    backend,
    now: () => 3_000,
    heartbeatTtlMs: 100
  });
  const registryB = createWorkerRegistry({
    backend: createFileWorkerRegistryBackend({ dirPath }),
    now: () => 3_050,
    heartbeatTtlMs: 100
  });

  await registryA.upsertHeartbeat({
    workerId: "worker-file",
    status: "idle"
  });

  const worker = await registryB.getWorker("worker-file");
  assert.equal(worker.workerId, "worker-file");
  assert.equal(worker.stale, false);
});

test("runtime-v2 redis worker registry 支持共享后端", async () => {
  let currentTime = 4_000;
  const backend = createRedisWorkerRegistryBackend({
    namespace: "runtime_v2_worker_registry_test",
    commandExecutor: createFakeRedisCommandExecutor()
  });
  const registryA = createWorkerRegistry({
    backend,
    now: () => currentTime,
    heartbeatTtlMs: 100
  });
  const registryB = createWorkerRegistry({
    backend,
    now: () => currentTime,
    heartbeatTtlMs: 100
  });

  await registryA.upsertHeartbeat({
    workerId: "worker-redis",
    status: "busy",
    jobId: "job-redis"
  });

  currentTime = 4_050;
  const worker = await registryB.getWorker("worker-redis");
  assert.equal(worker.workerId, "worker-redis");
  assert.equal(worker.status, "busy");
  assert.equal(worker.jobId, "job-redis");
});
