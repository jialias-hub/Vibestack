"use strict";

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function readPositiveInteger(value, defaultValue) {
  const numeric = Number(value);
  return Number.isInteger(numeric) && numeric > 0 ? numeric : defaultValue;
}

const DEFAULT_WORKBENCH_JOB_TYPE = "workbench_run";
const DEFAULT_WORKER_RESULT_SCHEMA_VERSION = "tad_os_runtime_workbench_job_worker_v1";

function assertJobQueue(jobQueue) {
  if (!jobQueue || typeof jobQueue.claimNextJob !== "function" || typeof jobQueue.completeJob !== "function" || typeof jobQueue.failJob !== "function") {
    throw new Error("runtime_v2_workbench_job_worker_requires_job_queue");
  }
}

function normalizeAllowedJobTypes(value = null) {
  const items = Array.isArray(value)
    ? value
    : [value || DEFAULT_WORKBENCH_JOB_TYPE];
  return Array.from(new Set(items.map(normalizeText).filter(Boolean)));
}

function createWorkbenchJobWorker({
  jobQueue,
  runWorkbench,
  acceptedJobTypes = null,
  resultSchemaVersion = DEFAULT_WORKER_RESULT_SCHEMA_VERSION,
  workerId = null,
  heartbeatIntervalMs = null,
  workerRegistry = null,
  workerMetadata = null
} = {}) {
  assertJobQueue(jobQueue);
  if (typeof runWorkbench !== "function") {
    throw new Error("runtime_v2_workbench_job_worker_requires_run_workbench");
  }

  const normalizedWorkerId = normalizeText(workerId) || null;
  const allowedJobTypes = normalizeAllowedJobTypes(acceptedJobTypes);
  const normalizedResultSchemaVersion = normalizeText(resultSchemaVersion) || DEFAULT_WORKER_RESULT_SCHEMA_VERSION;
  const resolvedHeartbeatIntervalMs = readPositiveInteger(
    heartbeatIntervalMs,
    Math.max(1_000, Math.floor((Number(jobQueue?.getConfig?.().leaseTimeoutMs) || 60_000) / 3))
  );

  async function updateWorkerRegistry(status, job = null) {
    if (!workerRegistry || typeof workerRegistry.upsertHeartbeat !== "function" || !normalizedWorkerId) {
      return null;
    }
    return workerRegistry.upsertHeartbeat({
      workerId: normalizedWorkerId,
      status,
      jobId: job?.jobId || null,
      metadata: workerMetadata || null
    });
  }

  async function runClaimedJob(claimedJob) {
    let heartbeatTimer = null;
    let stopped = false;

    async function heartbeat() {
      if (stopped) {
        return null;
      }
      const refreshedJob = typeof jobQueue.heartbeatJob === "function"
        ? await jobQueue.heartbeatJob({
            jobId: claimedJob.jobId,
            claimId: claimedJob.claimId,
            workerId: normalizedWorkerId
          })
        : null;
      await updateWorkerRegistry("busy", refreshedJob || claimedJob);
      return refreshedJob;
    }

    async function stopHeartbeat() {
      stopped = true;
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
    }

    if (typeof jobQueue.heartbeatJob === "function") {
      heartbeatTimer = setInterval(() => {
        Promise.resolve(heartbeat()).catch(() => {});
      }, resolvedHeartbeatIntervalMs);
      heartbeatTimer.unref?.();
    }

    await updateWorkerRegistry("busy", claimedJob);

    try {
      const result = await runWorkbench(claimedJob.payload || {});
      await stopHeartbeat();
      const completedJob = await jobQueue.completeJob({
        jobId: claimedJob.jobId,
        claimId: claimedJob.claimId,
        result
      });
      await updateWorkerRegistry("idle", null);
      return {
        schemaVersion: normalizedResultSchemaVersion,
        status: "completed",
        job: completedJob
      };
    } catch (error) {
      await stopHeartbeat();
      const failedJob = await jobQueue.failJob({
        jobId: claimedJob.jobId,
        claimId: claimedJob.claimId,
        error
      });
      await updateWorkerRegistry("idle", null);
      return {
        schemaVersion: normalizedResultSchemaVersion,
        status: "failed",
        job: failedJob
      };
    }
  }

  async function runNextJob() {
    const claimedJob = await jobQueue.claimNextJob({
      workerId: normalizedWorkerId
    });

    if (!claimedJob) {
      await updateWorkerRegistry("idle", null);
      return {
        schemaVersion: normalizedResultSchemaVersion,
        status: "idle",
        job: null
      };
    }

    if (!allowedJobTypes.includes(normalizeText(claimedJob.jobType))) {
      const failedJob = await jobQueue.failJob({
        jobId: claimedJob.jobId,
        claimId: claimedJob.claimId,
        error: new Error(`unsupported_workbench_job_type:${claimedJob.jobType}`)
      });
      await updateWorkerRegistry("idle", null);
      return {
        schemaVersion: normalizedResultSchemaVersion,
        status: "failed",
        job: failedJob
      };
    }

    return runClaimedJob(claimedJob);
  }

  return {
    runNextJob
  };
}

async function runWorkbenchJobOnce(options = {}) {
  const worker = createWorkbenchJobWorker(options);
  return worker.runNextJob();
}

module.exports = {
  DEFAULT_WORKBENCH_JOB_TYPE,
  DEFAULT_WORKER_RESULT_SCHEMA_VERSION,
  createWorkbenchJobWorker,
  runWorkbenchJobOnce
};
