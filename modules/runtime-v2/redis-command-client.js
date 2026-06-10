"use strict";

const net = require("node:net");
const tls = require("node:tls");

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function readPositiveInteger(value, defaultValue) {
  const numeric = Number(value);
  return Number.isInteger(numeric) && numeric > 0 ? numeric : defaultValue;
}

function parseRedisConnectionOptions(options = {}) {
  if (typeof options.url === "string" && options.url.trim().length > 0) {
    const url = new URL(options.url);
    const isTls = url.protocol === "rediss:";
    return {
      host: normalizeText(url.hostname) || "127.0.0.1",
      port: readPositiveInteger(url.port, isTls ? 6380 : 6379),
      password: normalizeText(decodeURIComponent(url.password || "")) || null,
      db: normalizeText(url.pathname.replace(/^\//u, "")) || "0",
      tls: isTls
    };
  }

  return {
    host: normalizeText(options.host) || "127.0.0.1",
    port: readPositiveInteger(options.port, options.tls ? 6380 : 6379),
    password: normalizeText(options.password) || null,
    db: String(options.db ?? "0"),
    tls: options.tls === true
  };
}

function serializeRedisCommand(parts = []) {
  const normalized = parts.map((part) => {
    if (part === null || part === undefined) {
      return "";
    }
    return typeof part === "string" ? part : String(part);
  });

  const header = `*${normalized.length}\r\n`;
  const body = normalized.map((part) => `$${Buffer.byteLength(part, "utf8")}\r\n${part}\r\n`).join("");
  return `${header}${body}`;
}

function parseIntegerToken(buffer, startIndex) {
  const endIndex = buffer.indexOf("\r\n", startIndex);
  if (endIndex < 0) {
    return null;
  }
  const token = buffer.slice(startIndex, endIndex).toString("utf8");
  return {
    value: Number(token),
    nextIndex: endIndex + 2
  };
}

function parseRedisReply(buffer, startIndex = 0) {
  if (buffer.length <= startIndex) {
    return null;
  }

  const prefix = String.fromCharCode(buffer[startIndex]);
  if (prefix === "+" || prefix === "-" || prefix === ":") {
    const endIndex = buffer.indexOf("\r\n", startIndex);
    if (endIndex < 0) {
      return null;
    }
    const token = buffer.slice(startIndex + 1, endIndex).toString("utf8");
    if (prefix === "+") {
      return {
        value: token,
        bytesUsed: endIndex + 2 - startIndex
      };
    }
    if (prefix === "-") {
      return {
        error: new Error(token),
        bytesUsed: endIndex + 2 - startIndex
      };
    }
    return {
      value: Number(token),
      bytesUsed: endIndex + 2 - startIndex
    };
  }

  if (prefix === "$") {
    const lengthInfo = parseIntegerToken(buffer, startIndex + 1);
    if (!lengthInfo) {
      return null;
    }
    if (lengthInfo.value === -1) {
      return {
        value: null,
        bytesUsed: lengthInfo.nextIndex - startIndex
      };
    }
    const bodyStart = lengthInfo.nextIndex;
    const bodyEnd = bodyStart + lengthInfo.value;
    if (buffer.length < bodyEnd + 2) {
      return null;
    }
    return {
      value: buffer.slice(bodyStart, bodyEnd).toString("utf8"),
      bytesUsed: bodyEnd + 2 - startIndex
    };
  }

  if (prefix === "*") {
    const lengthInfo = parseIntegerToken(buffer, startIndex + 1);
    if (!lengthInfo) {
      return null;
    }
    if (lengthInfo.value === -1) {
      return {
        value: null,
        bytesUsed: lengthInfo.nextIndex - startIndex
      };
    }

    let offset = lengthInfo.nextIndex;
    const items = [];
    for (let index = 0; index < lengthInfo.value; index += 1) {
      const parsed = parseRedisReply(buffer, offset);
      if (!parsed) {
        return null;
      }
      if (parsed.error) {
        return {
          error: parsed.error,
          bytesUsed: offset + parsed.bytesUsed - startIndex
        };
      }
      items.push(parsed.value);
      offset += parsed.bytesUsed;
    }

    return {
      value: items,
      bytesUsed: offset - startIndex
    };
  }

  throw new Error(`unsupported_redis_reply_prefix:${prefix}`);
}

function createRedisCommandClient(options = {}) {
  const connection = parseRedisConnectionOptions(options);
  const connectTimeoutMs = readPositiveInteger(options.connectTimeoutMs, 5000);
  const socketFactory = typeof options.socketFactory === "function"
    ? options.socketFactory
    : () => (connection.tls
      ? tls.connect({ host: connection.host, port: connection.port })
      : net.createConnection({ host: connection.host, port: connection.port }));

  let socket = null;
  let connectPromise = null;
  let buffer = Buffer.alloc(0);
  const pending = [];
  let closed = false;

  function rejectPending(error) {
    while (pending.length > 0) {
      const current = pending.shift();
      current.reject(error);
    }
  }

  function handleData(chunk) {
    buffer = Buffer.concat([buffer, chunk]);

    while (pending.length > 0) {
      const parsed = parseRedisReply(buffer);
      if (!parsed) {
        break;
      }

      buffer = buffer.slice(parsed.bytesUsed);
      const current = pending.shift();
      if (parsed.error) {
        current.reject(parsed.error);
      } else {
        current.resolve(parsed.value);
      }
    }
  }

  async function initializeConnection() {
    if (closed) {
      throw new Error("redis_command_client_closed");
    }

    if (socket) {
      return socket;
    }

    if (!connectPromise) {
      connectPromise = new Promise((resolve, reject) => {
        const createdSocket = socketFactory();
        socket = createdSocket;
        let connected = false;

        const timer = setTimeout(() => {
          createdSocket.destroy(new Error("redis_connect_timeout"));
        }, connectTimeoutMs);

        function finishWithError(error) {
          clearTimeout(timer);
          if (socket === createdSocket) {
            socket = null;
          }
          if (!connected) {
            reject(error);
          }
          rejectPending(error);
        }

        createdSocket.on("error", finishWithError);
        createdSocket.once("close", () => {
          if (socket === createdSocket) {
            socket = null;
          }
          finishWithError(new Error("redis_connection_closed"));
        });

        createdSocket.on("data", handleData);

        const readyEvent = connection.tls ? "secureConnect" : "connect";
        createdSocket.once(readyEvent, async () => {
          try {
            clearTimeout(timer);
            if (connection.password) {
              await execInternal(["AUTH", connection.password]);
            }
            if (normalizeText(connection.db) && normalizeText(connection.db) !== "0") {
              await execInternal(["SELECT", connection.db]);
            }
            connected = true;
            resolve(createdSocket);
          } catch (error) {
            createdSocket.destroy(error);
            finishWithError(error);
          }
        });
      }).finally(() => {
        connectPromise = null;
      });
    }

    return connectPromise;
  }

  async function execInternal(parts = []) {
    await initializeConnection();

    return new Promise((resolve, reject) => {
      pending.push({ resolve, reject });
      socket.write(serializeRedisCommand(parts), "utf8");
    });
  }

  return {
    async exec(command, ...args) {
      const normalizedCommand = normalizeText(command).toUpperCase();
      if (!normalizedCommand) {
        throw new Error("redis_command_required");
      }
      return execInternal([normalizedCommand, ...args]);
    },
    async close() {
      closed = true;
      if (socket) {
        socket.end();
        socket.destroy();
        socket = null;
      }
      rejectPending(new Error("redis_command_client_closed"));
    }
  };
}

module.exports = {
  createRedisCommandClient
};
