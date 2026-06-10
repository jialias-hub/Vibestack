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
    throw new Error("runtime-v2 worker-registry requires explicit dirPath");
  }
  fs.mkdirSync(dirPath, { recursive: true });
  return dirPath;
}

function safeFileName(workerId) {
  return `${encodeURIComponent(String(workerId || ""))}.json`;
}

function writeJsonFileAtomic(filePath, payload) {
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tempPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  fs.renameSync(tempPath, filePath);
}

function buildWorkerRecord({
  workerId,
  status,
  jobId,
  metadata,
  nowMs,
  heartbeatTtlMs
} = {}) {
  return {
    schemaVersion: "runtime_v2_worker_state_v1",
    workerId,
    status,
    jobId: jobId || null,
    metadata: cloneJson(metadata) ?? null,
    lastHeartbeatAt: new Date(nowMs).toISOString(),
    lastHeartbeatAtMs: nowMs,
    expiresAt: new Date(nowMs + heartbeatTtlMs).toISOString(),
    expiresAtMs: nowMs + heartbeatTtlMs
  };
}

function materializeWorkerRecord(record, nowMs) {
  const safeRecord = cloneJson(record) || null;
  if (!safeRecord) {
    return null;
  }
  const stale = Number(safeRecord.expiresAtMs) <= nowMs;
  return {
    ...safeRecord,
    stale,
    liveness: stale ? "stale" : "active"
  };
}

function buildWorkerStats(items = [], nowMs = Date.now()) {
  const stats = {
    schemaVersion: "runtime_v2_worker_registry_stats_v1",
    now: new Date(nowMs).toISOString(),
    nowMs,
    totalCount: 0,
    activeCount: 0,
    staleCount: 0,
    busyCount: 0,
    idleCount: 0
  };

  for (const item of Array.isArray(items) ? items : []) {
    if (!item || typeof item !== "object") {
      continue;
    }
    stats.totalCount += 1;
    if (item.stale) {
      stats.staleCount += 1;
      continue;
    }
    stats.activeCount += 1;
    if (item.status === "busy") {
      stats.busyCount += 1;
      continue;
    }
    stats.idleCount += 1;
  }

  return stats;
}

function createMemoryWorkerRegistryBackend() {
  const records = new Map();

  return {
    kind: "memory",
    save(record) {
      records.set(record.workerId, cloneJson(record));
      return record;
    },
    get(workerId) {
      const record = records.get(workerId);
      return record ? cloneJson(record) : null;
    },
    remove(workerId) {
      records.delete(workerId);
    },
    list() {
      return Array.from(records.values()).map((record) => cloneJson(record));
    }
  };
}

function createFileWorkerRegistryBackend({ dirPath } = {}) {
  const storeDir = ensureDir(dirPath);

  return {
    kind: "file",
    save(record) {
      const filePath = path.join(storeDir, safeFileName(record.workerId));
      writeJsonFileAtomic(filePath, record);
      return record;
    },
    get(workerId) {
      const filePath = path.join(storeDir, safeFileName(workerId));
      if (!fs.existsSync(filePath)) {
        return null;
      }
      return JSON.parse(fs.readFileSync(filePath, "utf8"));
    },
    remove(workerId) {
      const filePath = path.join(storeDir, safeFileName(workerId));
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
  return text || "runtime_v2_worker_registry";
}

function buildRedisKey(namespace, suffix) {
  return `${namespace}:${suffix}`;
}

function createRedisWorkerRegistryBackend(options = {}) {
  const namespace = normalizeRedisNamespace(options.namespace || options.keyPrefix);
  const commandExecutor = options.commandExecutor || createRedisCommandClient(options);

  async function exec(command, ...args) {
    return commandExecutor.exec(command, ...args);
  }

  return {
    kind: "redis",
    async save(record) {
      const workerKey = buildRedisKey(namespace, `worker:${record.workerId}`);
      const allKey = buildRedisKey(namespace, "all");
      await exec("SET", workerKey, JSON.stringify(record));
      await exec("SADD", allKey, record.workerId);
      return record;
    },
    async get(workerId) {
      const payload = await exec("GET", buildRedisKey(namespace, `worker:${workerId}`));
      return typeof payload === "string" && payload.length > 0 ? JSON.parse(payload) : null;
    },
    async remove(workerId) {
      await exec("DEL", buildRedisKey(namespace, `worker:${workerId}`));
      await exec("SREM", buildRedisKey(namespace, "all"), workerId);
    },
    async list() {
      const workerIds = await exec("SMEMBERS", buildRedisKey(namespace, "all"));
      if (!Array.isArray(workerIds) || workerIds.length === 0) {
        return [];
      }
      const payloads = await exec("MGET", ...workerIds.map((workerId) => buildRedisKey(namespace, `worker:${workerId}`)));
      return (Array.isArray(payloads) ? payloads : [])
        .filter((item) => typeof item === "string" && item.length > 0)
        .map((item) => JSON.parse(item));
    },
    async close() {
      if (commandExecutor && typeof commandExecutor.close === "function") {
        await commandExecutor.close();
      }
    }
  };
}

function createWorkerRegistry(options = {}) {
  const backend = options.backend || createMemoryWorkerRegistryBackend();
  const now = typeof options.now === "function" ? options.now : () => Date.now();
  const heartbeatTtlMs = Number.isInteger(Number(options.heartbeatTtlMs)) && Number(options.heartbeatTtlMs) > 0
    ? Number(options.heartbeatTtlMs)
    : 30_000;

  async function upsertHeartbeat({
    workerId,
    status = "idle",
    jobId = null,
    metadata = null
  } = {}) {
    const normalizedWorkerId = normalizeText(workerId);
    if (!normalizedWorkerId) {
      throw new Error("runtime-v2 worker-registry requires explicit workerId");
    }
    const normalizedStatus = normalizeText(status) || "idle";
    const nowMs = now();
    const record = buildWorkerRecord({
      workerId: normalizedWorkerId,
      status: normalizedStatus,
      jobId: normalizeText(jobId) || null,
      metadata,
      nowMs,
      heartbeatTtlMs
    });
    await backend.save(record);
    return materializeWorkerRecord(record, nowMs);
  }

  async function getWorker(workerId) {
    const record = await backend.get(normalizeText(workerId));
    return record ? materializeWorkerRecord(record, now()) : null;
  }

  async function listWorkers() {
    const nowMs = now();
    return (await backend.list())
      .map((item) => materializeWorkerRecord(item, nowMs))
      .filter(Boolean)
      .sort((left, right) => {
        const leftTime = Number(left?.lastHeartbeatAtMs) || 0;
        const rightTime = Number(right?.lastHeartbeatAtMs) || 0;
        if (leftTime !== rightTime) {
          return rightTime - leftTime;
        }
        return normalizeText(left?.workerId).localeCompare(normalizeText(right?.workerId));
      });
  }

  async function removeWorker(workerId) {
    const normalizedWorkerId = normalizeText(workerId);
    if (!normalizedWorkerId) {
      return;
    }
    await backend.remove(normalizedWorkerId);
  }

  async function getStats() {
    const nowMs = now();
    return buildWorkerStats(await listWorkers(), nowMs);
  }

  function getConfig() {
    return {
      backendKind: typeof backend.kind === "string" && backend.kind.trim().length > 0
        ? backend.kind.trim()
        : "custom",
      heartbeatTtlMs
    };
  }

  return {
    upsertHeartbeat,
    getWorker,
    listWorkers,
    removeWorker,
    getStats,
    getConfig
  };
}

module.exports = {
  createMemoryWorkerRegistryBackend,
  createFileWorkerRegistryBackend,
  createRedisWorkerRegistryBackend,
  createWorkerRegistry
};
