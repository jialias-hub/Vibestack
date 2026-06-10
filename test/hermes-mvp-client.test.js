"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");

const { createHermesMvpClient, resolveTimeoutMs } = require("../api/hermes-mvp-client");

test("Hermes MVP 客户端默认使用适合 thinking 模型的长超时", () => {
  assert.equal(resolveTimeoutMs({ env: {} }), 120000);

  const client = createHermesMvpClient({
    baseUrl: "http://127.0.0.1:8787",
    env: {}
  });
  assert.equal(client.getConfig().timeoutMs, 120000);
});

test("Hermes MVP 客户端支持通过环境变量覆盖超时", () => {
  assert.equal(resolveTimeoutMs({
    env: {
      TAD_OS_HERMES_CLIENT_TIMEOUT_MS: "45000"
    }
  }), 45000);

  const client = createHermesMvpClient({
    baseUrl: "http://127.0.0.1:8787",
    env: {
      TAD_OS_HERMES_CLIENT_TIMEOUT_MS: "45000"
    }
  });
  assert.equal(client.getConfig().timeoutMs, 45000);
});

test("Hermes MVP 客户端支持单次 run 覆盖默认超时", async () => {
  const server = http.createServer((request, response) => {
    setTimeout(() => {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ ok: true }));
    }, 30);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const client = createHermesMvpClient({
    baseUrl: `http://127.0.0.1:${address.port}`,
    env: {
      TAD_OS_HERMES_CLIENT_TIMEOUT_MS: "10"
    }
  });

  await assert.rejects(
    client.run({ profile: "pack_review", message: "hello" }),
    /hermes_mvp_request_timeout/u
  );

  const result = await client.run(
    { profile: "pack_review", message: "hello" },
    { timeoutMs: 200 }
  );
  assert.equal(result.ok, true);

  await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
});
