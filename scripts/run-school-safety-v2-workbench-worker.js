"use strict";

const {
  createSchoolSafetyRuntimeWorkbenchDependencies,
  runSchoolSafetyV2Workbench
} = require("../api/school-safety-runtime-workbench-routes");
const {
  createJobQueue,
  createFileJobQueueBackend,
  createRedisJobQueueBackend,
  createWorkbenchJobWorker
} = require("../modules/runtime-v2");

const SCHOOL_SAFETY_WORKBENCH_JOB_TYPE = "school_safety_v2_workbench_run";

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function readPositiveInteger(value, fallback) {
  const numeric = Number(value);
  return Number.isInteger(numeric) && numeric > 0 ? numeric : fallback;
}

function readBoolean(value) {
  if (typeof value === "boolean") {
    return value;
  }
  const text = normalizeText(value).toLowerCase();
  return ["1", "true", "yes", "on"].includes(text);
}

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function registerShutdownCleanup(workerRegistry, workerId) {
  if (!workerRegistry || typeof workerRegistry.removeWorker !== "function" || !workerId) {
    return;
  }

  const remove = async () => {
    try {
      await workerRegistry.removeWorker(workerId);
    } catch (error) {
      process.stderr.write(`${error.stack || error.message}\n`);
    }
  };

  process.once("SIGINT", () => {
    remove().finally(() => process.exit(130));
  });
  process.once("SIGTERM", () => {
    remove().finally(() => process.exit(143));
  });
  process.once("beforeExit", () => {
    void remove();
  });
}

async function main() {
  const backendKind = normalizeText(process.env.TAD_OS_WORKBENCH_JOB_QUEUE_BACKEND || "file");
  const queueDir = normalizeText(process.env.TAD_OS_WORKBENCH_JOB_QUEUE_DIR);
  const redisUrl = normalizeText(process.env.TAD_OS_WORKBENCH_JOB_QUEUE_REDIS_URL);
  const redisHost = normalizeText(process.env.TAD_OS_WORKBENCH_JOB_QUEUE_REDIS_HOST);
  const redisPort = normalizeText(process.env.TAD_OS_WORKBENCH_JOB_QUEUE_REDIS_PORT);

  const pollIntervalMs = readPositiveInteger(process.env.TAD_OS_WORKBENCH_JOB_POLL_INTERVAL_MS, 1000);
  const runOnce = readBoolean(process.env.TAD_OS_WORKBENCH_JOB_RUN_ONCE);
  const workerId = normalizeText(process.env.TAD_OS_WORKBENCH_JOB_WORKER_ID) || `school_workbench_worker_${process.pid}`;
  const leaseTimeoutMs = readPositiveInteger(process.env.TAD_OS_WORKBENCH_JOB_LEASE_TIMEOUT_MS, 60_000);

  if (backendKind !== "redis" && !queueDir) {
    throw new Error("文件队列模式下，TAD_OS_WORKBENCH_JOB_QUEUE_DIR 必须显式配置。");
  }

  if (backendKind === "redis" && !redisUrl && (!redisHost || !redisPort)) {
    throw new Error("Redis 队列模式下必须显式配置连接串或主机端口。");
  }

  const jobQueue = createJobQueue({
    backend: backendKind === "redis"
      ? createRedisJobQueueBackend({
          url: redisUrl || null,
          host: redisHost || null,
          port: redisPort || null,
          password: normalizeText(process.env.TAD_OS_WORKBENCH_JOB_QUEUE_REDIS_PASSWORD) || null,
          db: normalizeText(process.env.TAD_OS_WORKBENCH_JOB_QUEUE_REDIS_DB) || null,
          namespace: normalizeText(process.env.TAD_OS_WORKBENCH_JOB_QUEUE_REDIS_NAMESPACE) || null
        })
      : createFileJobQueueBackend({
          dirPath: queueDir
        }),
    leaseTimeoutMs
  });

  const dependencies = createSchoolSafetyRuntimeWorkbenchDependencies({
    responseContextTtlMs: readPositiveInteger(process.env.TAD_OS_RESPONSE_CONTEXT_TTL_MS, 60_000),
    responseContextStoreDir: normalizeText(process.env.TAD_OS_RESPONSE_CONTEXT_STORE_DIR) || null,
    providerBindingFilePath: normalizeText(process.env.TAD_OS_PROVIDER_BINDING_FILE) || null,
    assistantLlmResilienceOptions: {
      enabled: readBoolean(process.env.TAD_OS_ASSISTANT_RESILIENCE_ENABLED)
    },
    workbenchJobQueue: jobQueue,
    sessionId: workerId
  });

  const worker = createWorkbenchJobWorker({
    jobQueue,
    acceptedJobTypes: [SCHOOL_SAFETY_WORKBENCH_JOB_TYPE],
    resultSchemaVersion: "tad_os_school_safety_runtime_workbench_job_worker_v1",
    workerId,
    workerRegistry: dependencies.workerRegistry || null,
    workerMetadata: {
      entry: "scripts/run-school-safety-v2-workbench-worker.js",
      backendKind
    },
    runWorkbench: async (payload = {}) => runSchoolSafetyV2Workbench(payload, dependencies)
  });
  registerShutdownCleanup(dependencies.workerRegistry || null, workerId);

  process.stdout.write(`[school-workbench-worker] started workerId=${workerId} backend=${backendKind} queueDir=${queueDir || "-"}\n`);

  do {
    const result = await worker.runNextJob();
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);

    if (runOnce) {
      return;
    }

    if (result.status === "idle") {
      await sleep(pollIntervalMs);
    }
  } while (true);
}

main().catch((error) => {
  process.stderr.write(`${error.stack || error.message}\n`);
  process.exitCode = 1;
});
