"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  createMemoryJobQueueBackend,
  createFileJobQueueBackend,
  createRedisJobQueueBackend,
  createJobQueue
} = require("../modules/runtime-v2/job-queue");

function createFakeRedisCommandExecutor() {
  const strings = new Map();
  const sets = new Map();
  const sortedSets = new Map();

  function readSet(key) {
    if (!sets.has(key)) {
      sets.set(key, new Set());
    }
    return sets.get(key);
  }

  function readSortedSet(key) {
    if (!sortedSets.has(key)) {
      sortedSets.set(key, new Map());
    }
    return sortedSets.get(key);
  }

  function pickQueuedJobId(queueKey) {
    const queue = readSortedSet(queueKey);
    return Array.from(queue.entries()).sort((left, right) => {
      if (left[1] !== right[1]) {
        return left[1] - right[1];
      }
      return String(left[0]).localeCompare(String(right[0]));
    })[0]?.[0] || null;
  }

  function decodeJob(namespace, jobId) {
    const payload = strings.get(`${namespace}:job:${jobId}`) || null;
    return payload ? JSON.parse(payload) : null;
  }

  function encodeJob(namespace, job) {
    strings.set(`${namespace}:job:${job.jobId}`, JSON.stringify(job));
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
        case "ZADD":
          readSortedSet(args[0]).set(args[2], Number(args[1]));
          return 1;
        case "ZREM":
          readSortedSet(args[0]).delete(args[1]);
          return 1;
        default:
          throw new Error(`unsupported_fake_redis_command:${command}`);
      }
    },
    async claimNextJob({ namespace, workerId, claimId, nowMs, leaseTimeoutMs }) {
      const queueKey = `${namespace}:queued`;
      const runningKey = `${namespace}:running`;
      const running = readSortedSet(runningKey);
      for (const [runningJobId, leaseExpiresAtMs] of Array.from(running.entries()).sort((left, right) => left[1] - right[1])) {
        if (leaseExpiresAtMs > nowMs) {
          break;
        }
        const expiredJob = decodeJob(namespace, runningJobId);
        running.delete(runningJobId);
        if (!expiredJob || expiredJob.status !== "running") {
          continue;
        }
        encodeJob(namespace, {
          ...expiredJob,
          status: "queued",
          workerId: null,
          claimId: null,
          claimedAt: null,
          claimedAtMs: null,
          leaseExpiresAt: null,
          leaseExpiresAtMs: null,
          requeuedAt: new Date(nowMs).toISOString(),
          requeuedAtMs: nowMs,
          updatedAt: new Date(nowMs).toISOString(),
          updatedAtMs: nowMs
        });
        readSortedSet(queueKey).set(runningJobId, Number(expiredJob.createdAtMs) || nowMs);
        break;
      }

      const jobId = pickQueuedJobId(queueKey);
      if (!jobId) {
        return null;
      }
      const job = decodeJob(namespace, jobId);
      if (!job || job.status !== "queued") {
        readSortedSet(queueKey).delete(jobId);
        return null;
      }
      const next = {
        ...job,
        status: "running",
        workerId,
        claimId,
        attemptCount: (Number(job.attemptCount) || 0) + 1,
        claimedAt: new Date(nowMs).toISOString(),
        claimedAtMs: nowMs,
        lastHeartbeatAt: new Date(nowMs).toISOString(),
        lastHeartbeatAtMs: nowMs,
        leaseExpiresAt: new Date(nowMs + leaseTimeoutMs).toISOString(),
        leaseExpiresAtMs: nowMs + leaseTimeoutMs,
        updatedAt: new Date(nowMs).toISOString(),
        updatedAtMs: nowMs
      };
      encodeJob(namespace, next);
      readSortedSet(queueKey).delete(jobId);
      readSortedSet(runningKey).set(jobId, nowMs + leaseTimeoutMs);
      return next;
    },
    async completeJob({ namespace, jobId, claimId, result, nowMs }) {
      const job = decodeJob(namespace, jobId);
      if (!job) {
        throw new Error("runtime_v2_job_not_found");
      }
      if (job.status !== "running") {
        throw new Error("runtime_v2_job_not_running");
      }
      if (job.claimId !== claimId) {
        throw new Error("runtime_v2_job_claim_mismatch");
      }
      const next = {
        ...job,
        status: "completed",
        result,
        error: null,
        leaseExpiresAt: null,
        leaseExpiresAtMs: null,
        completedAt: new Date(nowMs).toISOString(),
        completedAtMs: nowMs,
        updatedAt: new Date(nowMs).toISOString(),
        updatedAtMs: nowMs
      };
      encodeJob(namespace, next);
      readSortedSet(`${namespace}:running`).delete(jobId);
      return next;
    },
    async failJob({ namespace, jobId, claimId, error, nowMs }) {
      const job = decodeJob(namespace, jobId);
      if (!job) {
        throw new Error("runtime_v2_job_not_found");
      }
      if (job.status !== "running") {
        throw new Error("runtime_v2_job_not_running");
      }
      if (job.claimId !== claimId) {
        throw new Error("runtime_v2_job_claim_mismatch");
      }
      const next = {
        ...job,
        status: "failed",
        result: null,
        error: {
          name: error.name || "Error",
          message: error.message || "job_failed",
          stack: null
        },
        leaseExpiresAt: null,
        leaseExpiresAtMs: null,
        failedAt: new Date(nowMs).toISOString(),
        failedAtMs: nowMs,
        updatedAt: new Date(nowMs).toISOString(),
        updatedAtMs: nowMs
      };
      encodeJob(namespace, next);
      readSortedSet(`${namespace}:running`).delete(jobId);
      return next;
    },
    async heartbeatJob({ namespace, jobId, claimId, workerId, nowMs, leaseTimeoutMs }) {
      const job = decodeJob(namespace, jobId);
      if (!job) {
        throw new Error("runtime_v2_job_not_found");
      }
      if (job.status !== "running") {
        throw new Error("runtime_v2_job_not_running");
      }
      if (job.claimId !== claimId) {
        throw new Error("runtime_v2_job_claim_mismatch");
      }
      const next = {
        ...job,
        workerId: workerId || job.workerId || null,
        lastHeartbeatAt: new Date(nowMs).toISOString(),
        lastHeartbeatAtMs: nowMs,
        leaseExpiresAt: new Date(nowMs + leaseTimeoutMs).toISOString(),
        leaseExpiresAtMs: nowMs + leaseTimeoutMs,
        updatedAt: new Date(nowMs).toISOString(),
        updatedAtMs: nowMs
      };
      encodeJob(namespace, next);
      readSortedSet(`${namespace}:running`).set(jobId, nowMs + leaseTimeoutMs);
      return next;
    }
  };
}

test("runtime-v2 job queue 入队后可读取并保留基础合同", async () => {
  const queue = createJobQueue({
    backend: createMemoryJobQueueBackend(),
    now: () => 1000
  });

  const job = await queue.enqueueJob({
    jobType: "school_safety_v2_workbench_run",
    payload: { requestId: "r-1" },
    metadata: { packKind: "dismissal_1m" }
  });

  assert.equal(job.status, "queued");
  assert.equal(job.jobType, "school_safety_v2_workbench_run");
  assert.deepEqual(job.payload, { requestId: "r-1" });
  assert.deepEqual(job.metadata, { packKind: "dismissal_1m" });
  assert.equal((await queue.getJob(job.jobId)).status, "queued");
  assert.equal((await queue.listJobs()).length, 1);
});

test("runtime-v2 job queue 支持 queued -> running -> completed / failed", async () => {
  let currentTime = 10_000;
  const queue = createJobQueue({
    backend: createMemoryJobQueueBackend(),
    now: () => currentTime
  });

  const queuedJob = await queue.enqueueJob({
    jobType: "school_safety_v2_workbench_run",
    payload: { requestId: "r-2" }
  });

  currentTime += 25;
  const runningJob = await queue.claimNextJob({ workerId: "worker-a" });
  assert.equal(runningJob.jobId, queuedJob.jobId);
  assert.equal(runningJob.status, "running");
  assert.equal(runningJob.workerId, "worker-a");
  assert.equal(runningJob.attemptCount, 1);
  assert.ok(runningJob.claimId);

  const completedJob = await queue.completeJob({
    jobId: runningJob.jobId,
    claimId: runningJob.claimId,
    result: { ok: true }
  });
  assert.equal(completedJob.status, "completed");
  assert.deepEqual(completedJob.result, { ok: true });
  assert.equal(completedJob.error, null);

  const failedQueue = createJobQueue({
    backend: createMemoryJobQueueBackend(),
    now: () => currentTime
  });
  const failedJob = await failedQueue.enqueueJob({
    jobType: "school_safety_v2_workbench_run",
    payload: { requestId: "r-3" }
  });
  const claimedFailedJob = await failedQueue.claimNextJob({ workerId: "worker-b" });
  const finishedFailedJob = await failedQueue.failJob({
    jobId: failedJob.jobId,
    claimId: claimedFailedJob.claimId,
    error: new Error("boom")
  });
  assert.equal(finishedFailedJob.status, "failed");
  assert.equal(finishedFailedJob.error.message, "boom");
});

test("runtime-v2 job queue 会校验 claimId，避免错误完成别人的任务", async () => {
  const queue = createJobQueue({
    backend: createMemoryJobQueueBackend(),
    now: () => 50_000
  });

  const job = await queue.enqueueJob({
    jobType: "school_safety_v2_workbench_run"
  });
  await queue.claimNextJob({ workerId: "worker-c" });

  await assert.rejects(async () => {
    await queue.completeJob({
      jobId: job.jobId,
      claimId: "wrong-claim-id",
      result: {}
    });
  }, /runtime_v2_job_claim_mismatch/);
});

test("runtime-v2 job queue 会把过期 running 任务重新放回 queued 再被下一位 worker 领取", async () => {
  let currentTime = 10_000;
  const queue = createJobQueue({
    backend: createMemoryJobQueueBackend(),
    now: () => currentTime,
    leaseTimeoutMs: 100
  });

  const queued = await queue.enqueueJob({
    jobType: "school_safety_v2_workbench_run",
    payload: { requestId: "lease-expire-1" }
  });

  const firstClaim = await queue.claimNextJob({ workerId: "worker-a" });
  assert.equal(firstClaim.status, "running");
  assert.equal(firstClaim.leaseExpiresAtMs, 10_100);

  currentTime = 10_150;
  const secondClaim = await queue.claimNextJob({ workerId: "worker-b" });

  assert.equal(secondClaim.jobId, queued.jobId);
  assert.equal(secondClaim.workerId, "worker-b");
  assert.equal(secondClaim.attemptCount, 2);
  assert.equal(secondClaim.status, "running");
});

test("runtime-v2 job queue heartbeat 会续租 running 任务", async () => {
  let currentTime = 20_000;
  const queue = createJobQueue({
    backend: createMemoryJobQueueBackend(),
    now: () => currentTime,
    leaseTimeoutMs: 100
  });

  await queue.enqueueJob({
    jobType: "school_safety_v2_workbench_run",
    payload: { requestId: "heartbeat-1" }
  });

  const claimed = await queue.claimNextJob({ workerId: "worker-heartbeat" });
  assert.equal(claimed.leaseExpiresAtMs, 20_100);

  currentTime = 20_050;
  const refreshed = await queue.heartbeatJob({
    jobId: claimed.jobId,
    claimId: claimed.claimId,
    workerId: "worker-heartbeat"
  });
  assert.equal(refreshed.lastHeartbeatAtMs, 20_050);
  assert.equal(refreshed.leaseExpiresAtMs, 20_150);

  currentTime = 20_120;
  const noClaim = await queue.claimNextJob({ workerId: "worker-next" });
  assert.equal(noClaim, null);
});

test("runtime-v2 job queue stats 会返回积压和最老任务信息", async () => {
  let currentTime = 30_000;
  const queue = createJobQueue({
    backend: createMemoryJobQueueBackend(),
    now: () => currentTime,
    leaseTimeoutMs: 500
  });

  await queue.enqueueJob({ jobType: "running-old" });
  const running = await queue.claimNextJob({ workerId: "worker-stats" });
  currentTime = 30_020;
  await queue.enqueueJob({ jobType: "queued-old" });
  currentTime = 30_030;
  await queue.enqueueJob({ jobType: "queued-new" });
  currentTime = 30_040;
  await queue.enqueueJob({ jobType: "failed-job" });
  const failedClaim = await queue.claimNextJob({ workerId: "worker-fail" });
  await queue.failJob({
    jobId: failedClaim.jobId,
    claimId: failedClaim.claimId,
    error: new Error("boom")
  });

  currentTime = 30_100;
  const stats = await queue.getStats();
  assert.equal(stats.queuedCount, 2);
  assert.equal(stats.runningCount, 1);
  assert.equal(stats.failedCount, 1);
  assert.equal(stats.oldestQueuedJob.jobType, "queued-new");
  assert.equal(stats.oldestRunningJob.jobId, running.jobId);
});

test("runtime-v2 file job queue 支持跨实例可见与最早入队优先领取", async () => {
  const dirPath = fs.mkdtempSync(path.join(os.tmpdir(), "runtime-v2-job-queue-"));
  const backend = createFileJobQueueBackend({ dirPath });
  const queueA = createJobQueue({
    backend,
    now: (() => {
      let time = 1_000;
      return () => time++;
    })()
  });

  const first = await queueA.enqueueJob({ jobType: "job_a" });
  const second = await queueA.enqueueJob({ jobType: "job_b" });

  const queueB = createJobQueue({
    backend: createFileJobQueueBackend({ dirPath }),
    now: () => 9_999
  });

  assert.equal((await queueB.getJob(first.jobId)).status, "queued");
  assert.equal((await queueB.listJobs()).length, 2);

  const claimed = await queueB.claimNextJob({ workerId: "worker-d" });
  assert.equal(claimed.jobId, first.jobId);
  assert.equal(claimed.status, "running");
  assert.equal((await queueB.getJob(second.jobId)).status, "queued");
});

test("runtime-v2 redis job queue 支持共享后端的基础生命周期", async () => {
  const backend = createRedisJobQueueBackend({
    namespace: "runtime_v2_test",
    commandExecutor: createFakeRedisCommandExecutor()
  });
  const queueA = createJobQueue({
    backend,
    now: () => 1_000
  });
  const queueB = createJobQueue({
    backend,
    now: () => 2_000
  });

  const job = await queueA.enqueueJob({
    jobType: "school_safety_v2_workbench_run",
    payload: { requestId: "redis-1" }
  });

  assert.equal((await queueB.getJob(job.jobId)).status, "queued");

  const claimed = await queueB.claimNextJob({ workerId: "worker-redis" });
  assert.equal(claimed.status, "running");
  assert.equal(claimed.workerId, "worker-redis");

  const completed = await queueA.completeJob({
    jobId: claimed.jobId,
    claimId: claimed.claimId,
    result: { ok: true }
  });

  assert.equal(completed.status, "completed");
  assert.deepEqual((await queueB.getJob(job.jobId)).result, { ok: true });
});

test("runtime-v2 redis job queue 会在 claim 前回收过期租约任务", async () => {
  let currentTime = 1_000;
  const backend = createRedisJobQueueBackend({
    namespace: "runtime_v2_test_lease",
    commandExecutor: createFakeRedisCommandExecutor()
  });
  const queue = createJobQueue({
    backend,
    now: () => currentTime,
    leaseTimeoutMs: 100
  });

  await queue.enqueueJob({
    jobType: "school_safety_v2_workbench_run",
    payload: { requestId: "redis-lease-1" }
  });

  const firstClaim = await queue.claimNextJob({ workerId: "worker-a" });
  assert.equal(firstClaim.status, "running");

  currentTime = 1_150;
  const secondClaim = await queue.claimNextJob({ workerId: "worker-b" });
  assert.equal(secondClaim.jobId, firstClaim.jobId);
  assert.equal(secondClaim.workerId, "worker-b");
  assert.equal(secondClaim.attemptCount, 2);
});

test("runtime-v2 redis job queue 的 claim 脚本会显式使用两个 key", async () => {
  const calls = [];
  const backend = createRedisJobQueueBackend({
    namespace: "runtime_v2_test_keys",
    commandExecutor: {
      async exec(command, ...args) {
        calls.push([command, ...args]);
        if (String(command).toUpperCase() === "EVAL") {
          return null;
        }
        if (String(command).toUpperCase() === "GET") {
          return JSON.stringify({
            schemaVersion: "runtime_v2_job_v1",
            jobId: "job-claim-keys",
            jobType: "school_safety_v2_workbench_run",
            status: "queued",
            attemptCount: 0,
            createdAtMs: 1000,
            updatedAtMs: 1000
          });
        }
        return null;
      }
    }
  });
  const queue = createJobQueue({
    backend,
    now: () => 1_000
  });

  await queue.enqueueJob({
    jobType: "school_safety_v2_workbench_run",
    jobId: "job-claim-keys"
  });
  await queue.claimNextJob({ workerId: "worker-keys" });

  const evalCall = calls.find((item) => item[0] === "EVAL");
  assert.ok(evalCall);
  assert.equal(evalCall[2], 3);
});
