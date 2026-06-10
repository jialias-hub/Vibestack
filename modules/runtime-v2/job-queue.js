"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { createRedisCommandClient } = require("./redis-command-client");

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function cloneJson(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function ensureDir(dirPath) {
  if (!dirPath) {
    throw new Error("runtime-v2 job-queue requires explicit dirPath");
  }
  fs.mkdirSync(dirPath, { recursive: true });
  return dirPath;
}

function safeFileName(jobId) {
  return `${encodeURIComponent(String(jobId || ""))}.json`;
}

function writeJsonFileAtomic(filePath, payload) {
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tempPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  fs.renameSync(tempPath, filePath);
}

function createJobIdFactory() {
  if (typeof crypto?.randomUUID === "function") {
    return () => crypto.randomUUID();
  }
  return () => `job_${Date.now()}_${process.pid}_${Math.random().toString(16).slice(2)}`;
}

const crypto = require("node:crypto");
const makeJobId = createJobIdFactory();

function normalizeJobError(error) {
  if (!error) {
    return null;
  }

  if (error instanceof Error) {
    return {
      name: error.name || "Error",
      message: error.message || "job_failed",
      stack: normalizeText(error.stack) || null
    };
  }

  if (typeof error === "string") {
    return {
      name: "Error",
      message: error,
      stack: null
    };
  }

  if (typeof error === "object") {
    const message = normalizeText(error.message) || normalizeText(error.error) || "job_failed";
    return {
      name: normalizeText(error.name) || "Error",
      message,
      stack: normalizeText(error.stack) || null,
      code: normalizeText(error.code) || null
    };
  }

  return {
    name: "Error",
    message: String(error),
    stack: null
  };
}

function buildJobRecord({
  jobId,
  jobType,
  payload,
  metadata,
  createdAtMs
} = {}) {
  const nowIso = new Date(createdAtMs).toISOString();

  return {
    schemaVersion: "runtime_v2_job_v1",
    jobId,
    jobType,
    payload: cloneJson(payload) ?? null,
    metadata: cloneJson(metadata) ?? null,
    status: "queued",
    attemptCount: 0,
    workerId: null,
    claimId: null,
    result: null,
    error: null,
    createdAt: nowIso,
    createdAtMs,
    updatedAt: nowIso,
    updatedAtMs: createdAtMs,
    claimedAt: null,
    claimedAtMs: null,
    leaseExpiresAt: null,
    leaseExpiresAtMs: null,
    lastHeartbeatAt: null,
    lastHeartbeatAtMs: null,
    completedAt: null,
    completedAtMs: null,
    failedAt: null,
    failedAtMs: null,
    requeuedAt: null,
    requeuedAtMs: null
  };
}

function buildLeaseState(nowMs, leaseTimeoutMs) {
  const lastHeartbeatAtMs = nowMs;
  const leaseExpiresAtMs = nowMs + leaseTimeoutMs;
  return {
    lastHeartbeatAt: new Date(lastHeartbeatAtMs).toISOString(),
    lastHeartbeatAtMs,
    leaseExpiresAt: new Date(leaseExpiresAtMs).toISOString(),
    leaseExpiresAtMs
  };
}

function isRunningJobLeaseExpired(job, nowMs) {
  if (!job || job.status !== "running") {
    return false;
  }
  const leaseExpiresAtMs = Number(job.leaseExpiresAtMs);
  return Number.isFinite(leaseExpiresAtMs) && leaseExpiresAtMs <= nowMs;
}

function requeueExpiredJob(job, nowMs) {
  return {
    ...job,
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
  };
}

function buildJobQueueStats(items = [], nowMs = Date.now()) {
  const stats = {
    schemaVersion: "runtime_v2_job_queue_stats_v1",
    now: new Date(nowMs).toISOString(),
    nowMs,
    totalCount: 0,
    queuedCount: 0,
    runningCount: 0,
    completedCount: 0,
    failedCount: 0,
    staleRunningCount: 0,
    oldestQueuedJob: null,
    oldestRunningJob: null
  };

  for (const job of Array.isArray(items) ? items : []) {
    if (!job || typeof job !== "object") {
      continue;
    }

    stats.totalCount += 1;

    if (job.status === "queued") {
      stats.queuedCount += 1;
      const waitingMs = Math.max(0, nowMs - (Number(job.createdAtMs) || nowMs));
      if (!stats.oldestQueuedJob || waitingMs > stats.oldestQueuedJob.waitingMs) {
        stats.oldestQueuedJob = {
          jobId: job.jobId || null,
          jobType: job.jobType || null,
          waitingMs,
          createdAt: job.createdAt || null,
          createdAtMs: Number(job.createdAtMs) || null
        };
      }
      continue;
    }

    if (job.status === "running") {
      stats.runningCount += 1;
      const runningMs = Math.max(0, nowMs - (Number(job.claimedAtMs) || nowMs));
      const stale = isRunningJobLeaseExpired(job, nowMs);
      if (stale) {
        stats.staleRunningCount += 1;
      }
      if (!stats.oldestRunningJob || runningMs > stats.oldestRunningJob.runningMs) {
        stats.oldestRunningJob = {
          jobId: job.jobId || null,
          jobType: job.jobType || null,
          workerId: job.workerId || null,
          runningMs,
          claimedAt: job.claimedAt || null,
          claimedAtMs: Number(job.claimedAtMs) || null,
          leaseExpiresAt: job.leaseExpiresAt || null,
          leaseExpiresAtMs: Number(job.leaseExpiresAtMs) || null,
          stale
        };
      }
      continue;
    }

    if (job.status === "completed") {
      stats.completedCount += 1;
      continue;
    }

    if (job.status === "failed") {
      stats.failedCount += 1;
    }
  }

  return stats;
}

function createMemoryJobQueueBackend() {
  const records = new Map();

  return {
    kind: "memory",
    save(job) {
      records.set(job.jobId, cloneJson(job));
      return job;
    },
    get(jobId) {
      const record = records.get(jobId);
      return record ? cloneJson(record) : null;
    },
    remove(jobId) {
      records.delete(jobId);
    },
    list() {
      return Array.from(records.values()).map((record) => cloneJson(record));
    }
  };
}

function createFileJobQueueBackend({ dirPath } = {}) {
  const storeDir = ensureDir(dirPath);

  return {
    kind: "file",
    save(job) {
      const filePath = path.join(storeDir, safeFileName(job.jobId));
      writeJsonFileAtomic(filePath, job);
      return job;
    },
    get(jobId) {
      const filePath = path.join(storeDir, safeFileName(jobId));
      if (!fs.existsSync(filePath)) {
        return null;
      }
      return JSON.parse(fs.readFileSync(filePath, "utf8"));
    },
    remove(jobId) {
      const filePath = path.join(storeDir, safeFileName(jobId));
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    },
    list() {
      return fs.readdirSync(storeDir)
        .filter((fileName) => fileName.endsWith(".json"))
        .map((fileName) => JSON.parse(fs.readFileSync(path.join(storeDir, fileName), "utf8")));
    }
  };
}

function normalizeRedisNamespace(value) {
  const text = normalizeText(value);
  return text || "runtime_v2_job_queue";
}

function buildRedisKey(namespace, suffix) {
  return `${namespace}:${suffix}`;
}

function createRedisJobQueueBackend(options = {}) {
  const namespace = normalizeRedisNamespace(options.namespace || options.keyPrefix);
  const commandExecutor = options.commandExecutor || createRedisCommandClient(options);

  async function exec(command, ...args) {
    return commandExecutor.exec(command, ...args);
  }

  async function save(job) {
    const jobKey = buildRedisKey(namespace, `job:${job.jobId}`);
    const allKey = buildRedisKey(namespace, "all");
    const queueKey = buildRedisKey(namespace, "queued");
    const runningKey = buildRedisKey(namespace, "running");

    await exec("SET", jobKey, JSON.stringify(job));
    await exec("SADD", allKey, job.jobId);
    if (job.status === "queued") {
      await exec("ZADD", queueKey, String(job.createdAtMs || Date.now()), job.jobId);
      await exec("ZREM", runningKey, job.jobId);
    } else if (job.status === "running") {
      await exec("ZREM", queueKey, job.jobId);
      await exec("ZADD", runningKey, String(job.leaseExpiresAtMs || Date.now()), job.jobId);
    } else {
      await exec("ZREM", queueKey, job.jobId);
      await exec("ZREM", runningKey, job.jobId);
    }
    return job;
  }

  async function get(jobId) {
    const payload = await exec("GET", buildRedisKey(namespace, `job:${jobId}`));
    return typeof payload === "string" && payload.length > 0 ? JSON.parse(payload) : null;
  }

  async function remove(jobId) {
    await exec("DEL", buildRedisKey(namespace, `job:${jobId}`));
    await exec("ZREM", buildRedisKey(namespace, "queued"), jobId);
    await exec("ZREM", buildRedisKey(namespace, "running"), jobId);
    await exec("SREM", buildRedisKey(namespace, "all"), jobId);
  }

  async function list() {
    const jobIds = await exec("SMEMBERS", buildRedisKey(namespace, "all"));
    if (!Array.isArray(jobIds) || jobIds.length === 0) {
      return [];
    }
    const payloads = await exec("MGET", ...jobIds.map((jobId) => buildRedisKey(namespace, `job:${jobId}`)));
    return (Array.isArray(payloads) ? payloads : []).filter((item) => typeof item === "string" && item.length > 0).map((item) => JSON.parse(item));
  }

  async function claimNextJob({ workerId = null, claimId = null, nowMs = Date.now(), leaseTimeoutMs = 60_000 } = {}) {
    if (typeof commandExecutor.claimNextJob === "function") {
      const result = await commandExecutor.claimNextJob({
        namespace,
        workerId: normalizeText(workerId) || null,
        claimId: normalizeText(claimId) || null,
        nowMs,
        leaseTimeoutMs
      });
      return result || null;
    }

    const queueKey = buildRedisKey(namespace, "queued");
    const allKey = buildRedisKey(namespace, "all");
    const runningKey = buildRedisKey(namespace, "running");
    const claimed = await exec(
      "EVAL",
      [
        "local queueKey = KEYS[1]",
        "local runningKey = KEYS[2]",
        "local allKey = KEYS[3]",
        "local namespace = ARGV[1]",
        "local workerId = ARGV[2]",
        "local claimId = ARGV[3]",
        "local nowMs = tonumber(ARGV[4])",
        "local nowIso = ARGV[5]",
        "local leaseTimeoutMs = tonumber(ARGV[6])",
        "local leaseExpiresAtMs = nowMs + leaseTimeoutMs",
        "local leaseExpiresAtIso = ARGV[7]",
        "local expired = redis.call('ZRANGEBYSCORE', runningKey, '-inf', nowMs, 'LIMIT', 0, 1)",
        "if #expired > 0 then",
        "  local expiredJobId = expired[1]",
        "  local expiredJobKey = namespace .. ':job:' .. expiredJobId",
        "  local expiredPayload = redis.call('GET', expiredJobKey)",
        "  if expiredPayload then",
        "    local expiredJob = cjson.decode(expiredPayload)",
        "    if expiredJob['status'] == 'running' and tonumber(expiredJob['leaseExpiresAtMs']) <= nowMs then",
        "      expiredJob['status'] = 'queued'",
        "      expiredJob['workerId'] = cjson.null",
        "      expiredJob['claimId'] = cjson.null",
        "      expiredJob['claimedAt'] = cjson.null",
        "      expiredJob['claimedAtMs'] = cjson.null",
        "      expiredJob['leaseExpiresAt'] = cjson.null",
        "      expiredJob['leaseExpiresAtMs'] = cjson.null",
        "      expiredJob['requeuedAt'] = nowIso",
        "      expiredJob['requeuedAtMs'] = nowMs",
        "      expiredJob['updatedAt'] = nowIso",
        "      expiredJob['updatedAtMs'] = nowMs",
        "      redis.call('SET', expiredJobKey, cjson.encode(expiredJob))",
        "      redis.call('ZADD', queueKey, tonumber(expiredJob['createdAtMs']) or nowMs, expiredJobId)",
        "    end",
        "  end",
        "  redis.call('ZREM', runningKey, expiredJobId)",
        "end",
        "local popped = redis.call('ZRANGE', queueKey, 0, 0)",
        "if #popped == 0 then return false end",
        "local jobId = popped[1]",
        "local jobKey = namespace .. ':job:' .. jobId",
        "local payload = redis.call('GET', jobKey)",
        "if not payload then",
        "  redis.call('ZREM', queueKey, jobId)",
        "  redis.call('SREM', allKey, jobId)",
          "  return false",
        "end",
        "local job = cjson.decode(payload)",
        "if job['status'] ~= 'queued' then",
        "  redis.call('ZREM', queueKey, jobId)",
        "  return false",
        "end",
        "job['status'] = 'running'",
        "job['workerId'] = workerId ~= '' and workerId or cjson.null",
        "job['claimId'] = claimId",
        "job['attemptCount'] = (tonumber(job['attemptCount']) or 0) + 1",
        "job['claimedAt'] = nowIso",
        "job['claimedAtMs'] = nowMs",
        "job['lastHeartbeatAt'] = nowIso",
        "job['lastHeartbeatAtMs'] = nowMs",
        "job['leaseExpiresAt'] = leaseExpiresAtIso",
        "job['leaseExpiresAtMs'] = leaseExpiresAtMs",
        "job['updatedAt'] = nowIso",
        "job['updatedAtMs'] = nowMs",
        "redis.call('SET', jobKey, cjson.encode(job))",
        "redis.call('ZREM', queueKey, jobId)",
        "redis.call('ZADD', runningKey, leaseExpiresAtMs, jobId)",
        "return cjson.encode(job)"
      ].join("\n"),
      3,
      queueKey,
      runningKey,
      allKey,
      namespace,
      normalizeText(workerId) || "",
      normalizeText(claimId) || "",
      String(nowMs),
      new Date(nowMs).toISOString(),
      String(leaseTimeoutMs),
      new Date(nowMs + leaseTimeoutMs).toISOString()
    );

    return typeof claimed === "string" && claimed.length > 0 ? JSON.parse(claimed) : null;
  }

  async function completeJob({ jobId, claimId, result = null, nowMs = Date.now() } = {}) {
    if (typeof commandExecutor.completeJob === "function") {
      const resultJob = await commandExecutor.completeJob({
        namespace,
        jobId,
        claimId: normalizeText(claimId) || null,
        result,
        nowMs
      });
      return resultJob || null;
    }

    const jobKey = buildRedisKey(namespace, `job:${jobId}`);
    const runningKey = buildRedisKey(namespace, "running");
    const completed = await exec(
      "EVAL",
      [
        "local jobKey = KEYS[1]",
        "local runningKey = KEYS[2]",
        "local claimId = ARGV[1]",
        "local nowMs = tonumber(ARGV[2])",
        "local nowIso = ARGV[3]",
        "local resultJson = ARGV[4]",
        "local payload = redis.call('GET', jobKey)",
        "if not payload then return redis.error_reply('runtime_v2_job_not_found') end",
        "local job = cjson.decode(payload)",
        "if job['status'] ~= 'running' then return redis.error_reply('runtime_v2_job_not_running') end",
        "if (job['claimId'] or '') ~= claimId then return redis.error_reply('runtime_v2_job_claim_mismatch') end",
        "job['status'] = 'completed'",
        "job['result'] = cjson.decode(resultJson)",
        "job['error'] = cjson.null",
        "job['leaseExpiresAt'] = cjson.null",
        "job['leaseExpiresAtMs'] = cjson.null",
        "job['completedAt'] = nowIso",
        "job['completedAtMs'] = nowMs",
        "job['updatedAt'] = nowIso",
        "job['updatedAtMs'] = nowMs",
        "redis.call('SET', jobKey, cjson.encode(job))",
        "redis.call('ZREM', runningKey, job['jobId'])",
        "return cjson.encode(job)"
      ].join("\n"),
      2,
      jobKey,
      runningKey,
      normalizeText(claimId) || "",
      String(nowMs),
      new Date(nowMs).toISOString(),
      JSON.stringify(result ?? null)
    );

    return typeof completed === "string" && completed.length > 0 ? JSON.parse(completed) : null;
  }

  async function failJob({ jobId, claimId, error, nowMs = Date.now() } = {}) {
    if (typeof commandExecutor.failJob === "function") {
      const failed = await commandExecutor.failJob({
        namespace,
        jobId,
        claimId: normalizeText(claimId) || null,
        error,
        nowMs
      });
      return failed || null;
    }

    const jobKey = buildRedisKey(namespace, `job:${jobId}`);
    const runningKey = buildRedisKey(namespace, "running");
    const failed = await exec(
      "EVAL",
      [
        "local jobKey = KEYS[1]",
        "local runningKey = KEYS[2]",
        "local claimId = ARGV[1]",
        "local nowMs = tonumber(ARGV[2])",
        "local nowIso = ARGV[3]",
        "local errorJson = ARGV[4]",
        "local payload = redis.call('GET', jobKey)",
        "if not payload then return redis.error_reply('runtime_v2_job_not_found') end",
        "local job = cjson.decode(payload)",
        "if job['status'] ~= 'running' then return redis.error_reply('runtime_v2_job_not_running') end",
        "if (job['claimId'] or '') ~= claimId then return redis.error_reply('runtime_v2_job_claim_mismatch') end",
        "job['status'] = 'failed'",
        "job['result'] = cjson.null",
        "job['error'] = cjson.decode(errorJson)",
        "job['leaseExpiresAt'] = cjson.null",
        "job['leaseExpiresAtMs'] = cjson.null",
        "job['failedAt'] = nowIso",
        "job['failedAtMs'] = nowMs",
        "job['updatedAt'] = nowIso",
        "job['updatedAtMs'] = nowMs",
        "redis.call('SET', jobKey, cjson.encode(job))",
        "redis.call('ZREM', runningKey, job['jobId'])",
        "return cjson.encode(job)"
      ].join("\n"),
      2,
      jobKey,
      runningKey,
      normalizeText(claimId) || "",
      String(nowMs),
      new Date(nowMs).toISOString(),
      JSON.stringify(normalizeJobError(error) ?? null)
    );

    return typeof failed === "string" && failed.length > 0 ? JSON.parse(failed) : null;
  }

  async function heartbeatJob({
    jobId,
    claimId,
    workerId = null,
    nowMs = Date.now(),
    leaseTimeoutMs = 60_000
  } = {}) {
    if (typeof commandExecutor.heartbeatJob === "function") {
      const refreshed = await commandExecutor.heartbeatJob({
        namespace,
        jobId,
        claimId: normalizeText(claimId) || null,
        workerId: normalizeText(workerId) || null,
        nowMs,
        leaseTimeoutMs
      });
      return refreshed || null;
    }

    const jobKey = buildRedisKey(namespace, `job:${jobId}`);
    const runningKey = buildRedisKey(namespace, "running");
    const refreshed = await exec(
      "EVAL",
      [
        "local jobKey = KEYS[1]",
        "local runningKey = KEYS[2]",
        "local claimId = ARGV[1]",
        "local workerId = ARGV[2]",
        "local nowMs = tonumber(ARGV[3])",
        "local nowIso = ARGV[4]",
        "local leaseTimeoutMs = tonumber(ARGV[5])",
        "local leaseExpiresAtMs = nowMs + leaseTimeoutMs",
        "local leaseExpiresAtIso = ARGV[6]",
        "local payload = redis.call('GET', jobKey)",
        "if not payload then return redis.error_reply('runtime_v2_job_not_found') end",
        "local job = cjson.decode(payload)",
        "if job['status'] ~= 'running' then return redis.error_reply('runtime_v2_job_not_running') end",
        "if (job['claimId'] or '') ~= claimId then return redis.error_reply('runtime_v2_job_claim_mismatch') end",
        "if workerId ~= '' then job['workerId'] = workerId end",
        "job['lastHeartbeatAt'] = nowIso",
        "job['lastHeartbeatAtMs'] = nowMs",
        "job['leaseExpiresAt'] = leaseExpiresAtIso",
        "job['leaseExpiresAtMs'] = leaseExpiresAtMs",
        "job['updatedAt'] = nowIso",
        "job['updatedAtMs'] = nowMs",
        "redis.call('SET', jobKey, cjson.encode(job))",
        "redis.call('ZADD', runningKey, leaseExpiresAtMs, job['jobId'])",
        "return cjson.encode(job)"
      ].join("\n"),
      2,
      jobKey,
      runningKey,
      normalizeText(claimId) || "",
      normalizeText(workerId) || "",
      String(nowMs),
      new Date(nowMs).toISOString(),
      String(leaseTimeoutMs),
      new Date(nowMs + leaseTimeoutMs).toISOString()
    );

    return typeof refreshed === "string" && refreshed.length > 0 ? JSON.parse(refreshed) : null;
  }

  return {
    kind: "redis",
    save,
    get,
    remove,
    list,
    claimNextJob,
    completeJob,
    failJob,
    heartbeatJob,
    async close() {
      if (commandExecutor && typeof commandExecutor.close === "function") {
        await commandExecutor.close();
      }
    }
  };
}

function createJobQueue(options = {}) {
  const backend = options.backend || createMemoryJobQueueBackend();
  const now = typeof options.now === "function" ? options.now : () => Date.now();
  const leaseTimeoutMs = Number.isInteger(Number(options.leaseTimeoutMs)) && Number(options.leaseTimeoutMs) > 0
    ? Number(options.leaseTimeoutMs)
    : 60_000;
  const hasBackendClaimNextJob = typeof backend.claimNextJob === "function";
  const hasBackendCompleteJob = typeof backend.completeJob === "function";
  const hasBackendFailJob = typeof backend.failJob === "function";
  const hasBackendHeartbeatJob = typeof backend.heartbeatJob === "function";

  async function listSortedJobs() {
    const items = await backend.list();
    return (Array.isArray(items) ? items : []).slice().sort((left, right) => {
      const leftTime = Number(left?.createdAtMs) || 0;
      const rightTime = Number(right?.createdAtMs) || 0;
      if (leftTime !== rightTime) {
        return leftTime - rightTime;
      }
      return normalizeText(left?.jobId).localeCompare(normalizeText(right?.jobId));
    });
  }

  async function getJob(jobId) {
    const record = await backend.get(jobId);
    return record ? cloneJson(record) : null;
  }

  async function saveUpdatedJob(job) {
    await backend.save(job);
    return cloneJson(job);
  }

  async function enqueueJob({ jobType, payload = null, metadata = null, jobId = null } = {}) {
    const normalizedJobType = normalizeText(jobType);
    if (!normalizedJobType) {
      throw new Error("runtime-v2 job-queue requires explicit jobType");
    }

    const normalizedJobId = normalizeText(jobId) || makeJobId();
    const createdAtMs = now();
    const record = buildJobRecord({
      jobId: normalizedJobId,
      jobType: normalizedJobType,
      payload,
      metadata,
      createdAtMs
    });

    await backend.remove(normalizedJobId);
    return saveUpdatedJob(record);
  }

  async function requeueExpiredRunningJobs(nowMs = now()) {
    const jobs = await listSortedJobs();
    for (const job of jobs) {
      if (!isRunningJobLeaseExpired(job, nowMs)) {
        continue;
      }
      await saveUpdatedJob(requeueExpiredJob(job, nowMs));
    }
  }

  async function claimNextJob({ workerId = null } = {}) {
    if (hasBackendClaimNextJob) {
      const claimed = await backend.claimNextJob({
        workerId: normalizeText(workerId) || null,
        nowMs: now(),
        claimId: makeJobId(),
        leaseTimeoutMs
      });
      return claimed ? cloneJson(claimed) : null;
    }

    const startedAtMs = now();
    await requeueExpiredRunningJobs(startedAtMs);
    const nextJob = (await listSortedJobs()).find((job) => job?.status === "queued") || null;
    if (!nextJob) {
      return null;
    }

    const claimId = makeJobId();
    const leaseState = buildLeaseState(startedAtMs, leaseTimeoutMs);
    const claimedJob = {
      ...nextJob,
      status: "running",
      workerId: normalizeText(workerId) || null,
      claimId,
      attemptCount: (Number(nextJob.attemptCount) || 0) + 1,
      claimedAt: new Date(startedAtMs).toISOString(),
      claimedAtMs: startedAtMs,
      ...leaseState,
      updatedAt: new Date(startedAtMs).toISOString(),
      updatedAtMs: startedAtMs
    };

    return saveUpdatedJob(claimedJob);
  }

  function ensureClaimMatch(job, claimId) {
    if (!job) {
      throw new Error("runtime_v2_job_not_found");
    }
    if (job.status !== "running") {
      throw new Error("runtime_v2_job_not_running");
    }
    if (normalizeText(job.claimId) !== normalizeText(claimId)) {
      throw new Error("runtime_v2_job_claim_mismatch");
    }
  }

  async function completeJob({ jobId, claimId, result = null } = {}) {
    if (hasBackendCompleteJob) {
      const completed = await backend.completeJob({
        jobId,
        claimId,
        result,
        nowMs: now()
      });
      return completed ? cloneJson(completed) : null;
    }

    const job = await getJob(jobId);
    ensureClaimMatch(job, claimId);

    const finishedAtMs = now();
    return saveUpdatedJob({
      ...job,
      status: "completed",
      result: cloneJson(result) ?? null,
      error: null,
      leaseExpiresAt: null,
      leaseExpiresAtMs: null,
      completedAt: new Date(finishedAtMs).toISOString(),
      completedAtMs: finishedAtMs,
      updatedAt: new Date(finishedAtMs).toISOString(),
      updatedAtMs: finishedAtMs
    });
  }

  async function failJob({ jobId, claimId, error } = {}) {
    if (hasBackendFailJob) {
      const failed = await backend.failJob({
        jobId,
        claimId,
        error,
        nowMs: now()
      });
      return failed ? cloneJson(failed) : null;
    }

    const job = await getJob(jobId);
    ensureClaimMatch(job, claimId);

    const finishedAtMs = now();
    return saveUpdatedJob({
      ...job,
      status: "failed",
      result: null,
      error: normalizeJobError(error),
      leaseExpiresAt: null,
      leaseExpiresAtMs: null,
      failedAt: new Date(finishedAtMs).toISOString(),
      failedAtMs: finishedAtMs,
      updatedAt: new Date(finishedAtMs).toISOString(),
      updatedAtMs: finishedAtMs
    });
  }

  async function heartbeatJob({ jobId, claimId, workerId = null } = {}) {
    if (hasBackendHeartbeatJob) {
      const refreshed = await backend.heartbeatJob({
        jobId,
        claimId,
        workerId: normalizeText(workerId) || null,
        nowMs: now(),
        leaseTimeoutMs
      });
      return refreshed ? cloneJson(refreshed) : null;
    }

    const job = await getJob(jobId);
    ensureClaimMatch(job, claimId);

    const heartbeatAtMs = now();
    return saveUpdatedJob({
      ...job,
      workerId: normalizeText(workerId) || job.workerId || null,
      ...buildLeaseState(heartbeatAtMs, leaseTimeoutMs),
      updatedAt: new Date(heartbeatAtMs).toISOString(),
      updatedAtMs: heartbeatAtMs
    });
  }

  async function listJobs() {
    return (await listSortedJobs()).map((job) => cloneJson(job));
  }

  async function getStats() {
    return buildJobQueueStats(await listSortedJobs(), now());
  }

  function getConfig() {
    return {
      backendKind: typeof backend.kind === "string" && backend.kind.trim().length > 0
        ? backend.kind.trim()
        : "custom",
      leaseTimeoutMs
    };
  }

  return {
    enqueueJob,
    getJob,
    claimNextJob,
    completeJob,
    failJob,
    heartbeatJob,
    listJobs,
    getStats,
    getConfig
  };
}

module.exports = {
  createMemoryJobQueueBackend,
  createFileJobQueueBackend,
  createRedisJobQueueBackend,
  createJobQueue
};
