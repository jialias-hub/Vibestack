"use strict";

const fs = require("node:fs");
const path = require("node:path");

function buildContextKey({ sessionId, requestId, traceId }) {
  return [sessionId, requestId, traceId].join("::");
}

function resolveResponseContextId(record = {}) {
  return record.responseContextId || null;
}

function normalizeTtlMs(value) {
  const ttlMs = Number(value);
  if (!Number.isFinite(ttlMs) || ttlMs <= 0) {
    throw new Error("runtime-v2 session-store requires explicit positive responseContextTtlMs");
  }
  return ttlMs;
}

function safeFileName(responseContextId) {
  return `${encodeURIComponent(String(responseContextId || ""))}.json`;
}

function ensureDir(dirPath) {
  if (!dirPath) {
    throw new Error("runtime-v2 file session-store requires explicit dirPath");
  }
  fs.mkdirSync(dirPath, { recursive: true });
  return dirPath;
}

function writeJsonFileAtomic(filePath, payload) {
  const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tempPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  fs.renameSync(tempPath, filePath);
}

function createMemorySessionStoreBackend() {
  const records = new Map();

  return {
    kind: "memory",
    save(record) {
      records.set(record.responseContextId, record);
      return record;
    },
    get(responseContextId) {
      return records.get(responseContextId) || null;
    },
    remove(responseContextId) {
      records.delete(responseContextId);
    },
    list() {
      return Array.from(records.values());
    }
  };
}

function createFileSessionStoreBackend({ dirPath } = {}) {
  const storeDir = ensureDir(dirPath);

  return {
    kind: "file",
    save(record) {
      const filePath = path.join(storeDir, safeFileName(record.responseContextId));
      writeJsonFileAtomic(filePath, record);
      return record;
    },
    get(responseContextId) {
      const filePath = path.join(storeDir, safeFileName(responseContextId));
      if (!fs.existsSync(filePath)) {
        return null;
      }
      return JSON.parse(fs.readFileSync(filePath, "utf8"));
    },
    remove(responseContextId) {
      const filePath = path.join(storeDir, safeFileName(responseContextId));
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

function createSessionStore(options = {}) {
  const backend = options.backend || createMemorySessionStoreBackend();
  const now = typeof options.now === "function" ? options.now : () => Date.now();
  const responseContextTtlMs = normalizeTtlMs(options.responseContextTtlMs);

  function pruneExpired() {
    const currentTime = now();
    for (const record of backend.list()) {
      if (record?.expiresAtMs <= currentTime) {
        backend.remove(record.responseContextId);
      }
    }
  }

  function getLiveRecord(responseContextId) {
    pruneExpired();
    const record = backend.get(responseContextId);
    if (!record) {
      return null;
    }
    if (record.expiresAtMs <= now()) {
      backend.remove(record.responseContextId);
      return null;
    }
    return record;
  }

  return {
    saveResponseContext(record) {
      pruneExpired();

      const createdAtMs = now();
      const responseContextId = resolveResponseContextId(record);
      const normalizedRecord = {
        ...record,
        responseContextId,
        contextKey: buildContextKey(record),
        createdAt: new Date(createdAtMs).toISOString(),
        createdAtMs,
        expiresAt: new Date(createdAtMs + responseContextTtlMs).toISOString(),
        expiresAtMs: createdAtMs + responseContextTtlMs
      };

      if (!responseContextId) {
        throw new Error("runtime-v2 session-store requires explicit responseContextId");
      }

      backend.remove(responseContextId);
      return backend.save(normalizedRecord);
    },
    getResponseContext(responseContextId) {
      return getLiveRecord(responseContextId);
    },
    getConfig() {
      return {
        responseContextTtlMs,
        backendKind: typeof backend.kind === "string" && backend.kind.trim().length > 0
          ? backend.kind.trim()
          : "custom"
      };
    }
  };
}

module.exports = {
  buildContextKey,
  resolveResponseContextId,
  createMemorySessionStoreBackend,
  createFileSessionStoreBackend,
  createSessionStore
};
