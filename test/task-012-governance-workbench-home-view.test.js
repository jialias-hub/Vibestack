"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");

const { createApp } = require("../api/server");

function invoke(server, method, targetPath, payload = null) {
  return new Promise((resolve, reject) => {
    const body = payload ? JSON.stringify(payload) : "";
    const request = new PassThrough();
    request.method = method;
    request.url = targetPath;
    request.headers = {
      "content-type": "application/json",
      "content-length": Buffer.byteLength(body),
      "host": "127.0.0.1"
    };

    const response = new EventEmitter();
    response.writeHead = (statusCode, headers) => {
      response.statusCode = statusCode;
      response.headers = headers;
    };
    response.end = (chunk) => {
      resolve({
        statusCode: response.statusCode,
        headers: response.headers,
        text: chunk ? chunk.toString("utf8") : ""
      });
    };

    const handler = server.listeners("request")[0];
    Promise.resolve(handler(request, response)).catch(reject);
    process.nextTick(() => request.end(body));
  });
}

test("task012 GET /governance-workbench 应返回 view model 驱动的新版首页", async (t) => {
  const server = createApp({
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invoke(server, "GET", "/governance-workbench");

  assert.equal(response.statusCode, 200);
  assert.match(response.text, /TAD OS 治理审查工作台/u);
  assert.match(response.text, /\/api\/v0\/dkb\/governance-workbench-view-model/u);
  assert.match(response.text, /当前可进入人工复核|需要先处理风险|存在不可用输出/u);
  assert.match(response.text, /可复核/u);
  assert.match(response.text, /补证据/u);
  assert.match(response.text, /澄清边界/u);
  assert.match(response.text, /退回修正/u);
  assert.match(response.text, /风险焦点/u);
  assert.match(response.text, /证据健康摘要/u);
  assert.match(response.text, /技术诊断/u);
  assert.match(response.text, /给开发者查看原始检查项、快照版本和来源路径。/u);
});

test("task012 首页源码不应把内部审查对象作为主展示数据源", async (t) => {
  const server = createApp({
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invoke(server, "GET", "/governance-workbench");

  assert.equal(response.statusCode, 200);
  assert.doesNotMatch(response.text, /actionQueues/u);
  assert.doesNotMatch(response.text, /rowActionDecisions/u);
  assert.doesNotMatch(response.text, /detailedAudits/u);
  assert.doesNotMatch(response.text, /aggregateDecision/u);
  assert.doesNotMatch(response.text, /checkId/u);
  assert.doesNotMatch(response.text, /decisionGate/u);
  assert.doesNotMatch(response.text, /knowledgeTier/u);
  assert.doesNotMatch(response.text, /fetch\(.*governance-live-review-workbench/u);
});

test("task012 首页应保留实时信号或轮询兜底，并不指向 PMA/TR 页面逻辑", async (t) => {
  const server = createApp({
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invoke(server, "GET", "/governance-workbench");

  assert.equal(response.statusCode, 200);
  assert.match(response.text, /EventSource/u);
  assert.match(response.text, /governance-live-review-workbench\/events/u);
  assert.match(response.text, /setInterval\(loadViewModel, 5000\)/u);
  assert.doesNotMatch(response.text, /modules\/pma/u);
  assert.doesNotMatch(response.text, /modules\/tr/u);
});
