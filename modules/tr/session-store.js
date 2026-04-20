const DEFAULT_HANDOFF_TTL_MS = 30 * 60 * 1000;

function buildContextKey({ sessionId, requestId, traceId }) {
  return [sessionId, requestId, traceId].join("::");
}

function createSessionStore(options = {}) {
  const handoffs = new Map();
  const contextIndex = new Map();
  const now = typeof options.now === "function" ? options.now : () => Date.now();
  const handoffTtlMs = Number.isFinite(options.handoffTtlMs) && options.handoffTtlMs > 0
    ? options.handoffTtlMs
    : DEFAULT_HANDOFF_TTL_MS;

  function removeRecord(record) {
    if (!record) {
      return;
    }

    handoffs.delete(record.handoffId);
    if (record.contextKey && contextIndex.get(record.contextKey) === record.handoffId) {
      contextIndex.delete(record.contextKey);
    }
  }

  function pruneExpired() {
    const currentTime = now();
    for (const record of handoffs.values()) {
      if (record.expiresAtMs <= currentTime) {
        removeRecord(record);
      }
    }
  }

  function getLiveRecord(handoffId) {
    pruneExpired();
    const record = handoffs.get(handoffId) || null;

    if (!record) {
      return null;
    }

    if (record.expiresAtMs <= now()) {
      removeRecord(record);
      return null;
    }

    return record;
  }

  return {
    saveHandoff(record) {
      pruneExpired();

      const createdAtMs = now();
      const normalizedRecord = {
        ...record,
        contextKey: buildContextKey(record),
        createdAt: new Date(createdAtMs).toISOString(),
        createdAtMs,
        expiresAt: new Date(createdAtMs + handoffTtlMs).toISOString(),
        expiresAtMs: createdAtMs + handoffTtlMs
      };

      removeRecord(handoffs.get(normalizedRecord.handoffId));
      handoffs.set(normalizedRecord.handoffId, normalizedRecord);
      contextIndex.set(normalizedRecord.contextKey, normalizedRecord.handoffId);

      return normalizedRecord;
    },
    getHandoff(handoffId) {
      return getLiveRecord(handoffId);
    },
    getHandoffForDraftCheck(meta) {
      const record = getLiveRecord(meta.handoffId);

      if (!record) {
        return {
          ok: false,
          code: "handoff_not_found",
          details: [`未找到 handoffId=${meta.handoffId} 对应的 prepare 上下文，可能已过 TTL 或从未写入。`]
        };
      }

      const mismatchFields = [];
      for (const field of ["sessionId", "requestId", "traceId"]) {
        if (meta[field] !== record[field]) {
          mismatchFields.push(field);
        }
      }

      const expectedContextKey = buildContextKey(meta);
      if (mismatchFields.length > 0 || contextIndex.get(expectedContextKey) !== meta.handoffId) {
        return {
          ok: false,
          code: "handoff_context_mismatch",
          details: mismatchFields.length > 0
            ? mismatchFields.map((field) => `request_meta.${field} 与 handoff 归档记录不一致。`)
            : ["handoff 元数据索引校验失败，疑似跨请求串单。"]
        };
      }

      return {
        ok: true,
        record
      };
    },
    getConfig() {
      return {
        handoffTtlMs
      };
    }
  };
}

module.exports = {
  createSessionStore,
  DEFAULT_HANDOFF_TTL_MS
};
