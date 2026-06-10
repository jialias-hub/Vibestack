"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  createJobQueue,
  createMemoryJobQueueBackend,
  createWorkbenchJobWorker
} = require("../modules/runtime-v2");

test("workbench job worker 没有任务时返回 idle", async () => {
  const jobQueue = createJobQueue({
    backend: createMemoryJobQueueBackend()
  });

  const worker = createWorkbenchJobWorker({
    jobQueue,
    workerId: "worker-a",
    runWorkbench: async () => {
      throw new Error("should not run");
    }
  });

  const result = await worker.runNextJob();
  assert.equal(result.status, "idle");
  assert.equal(result.job, null);
});

test("workbench job worker 可把 queued job 执行成 completed", async () => {
  const jobQueue = createJobQueue({
    backend: createMemoryJobQueueBackend()
  });
  const queuedJob = await jobQueue.enqueueJob({
    jobType: "workbench_run",
    payload: { requestId: "job-1" }
  });

  const worker = createWorkbenchJobWorker({
    jobQueue,
    workerId: "worker-b",
    runWorkbench: async (payload) => ({
      ok: true,
      requestId: payload.requestId
    })
  });

  const result = await worker.runNextJob();
  assert.equal(result.status, "completed");
  assert.equal(result.job.jobId, queuedJob.jobId);
  assert.equal(result.job.status, "completed");
  assert.deepEqual(result.job.result, {
    ok: true,
    requestId: "job-1"
  });
});

test("workbench job worker 会把执行失败写回 failed", async () => {
  const jobQueue = createJobQueue({
    backend: createMemoryJobQueueBackend()
  });
  await jobQueue.enqueueJob({
    jobType: "workbench_run",
    payload: { requestId: "job-2" }
  });

  const worker = createWorkbenchJobWorker({
    jobQueue,
    workerId: "worker-c",
    runWorkbench: async () => {
      throw new Error("boom");
    }
  });

  const result = await worker.runNextJob();
  assert.equal(result.status, "failed");
  assert.equal(result.job.status, "failed");
  assert.equal(result.job.error.message, "boom");
});

test("workbench job worker 会在长任务执行期间续租 job", async () => {
  const jobQueue = createJobQueue({
    backend: createMemoryJobQueueBackend(),
    leaseTimeoutMs: 60
  });
  const queuedJob = await jobQueue.enqueueJob({
    jobType: "workbench_run",
    payload: { requestId: "job-heartbeat" }
  });

  const worker = createWorkbenchJobWorker({
    jobQueue,
    workerId: "worker-heartbeat",
    heartbeatIntervalMs: 20,
    runWorkbench: async () => {
      await new Promise((resolve) => setTimeout(resolve, 90));
      return { ok: true };
    }
  });

  const result = await worker.runNextJob();
  const completed = await jobQueue.getJob(queuedJob.jobId);

  assert.equal(result.status, "completed");
  assert.equal(completed.status, "completed");
  assert.equal(completed.attemptCount, 1);
  assert.ok(Number(completed.lastHeartbeatAtMs) >= Number(completed.claimedAtMs));
});
