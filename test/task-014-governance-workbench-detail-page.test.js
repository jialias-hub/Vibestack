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

test("task014 GET /governance-workbench 应返回包含详情页容器的新版工作台", async (t) => {
  const server = createApp({
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invoke(server, "GET", "/governance-workbench");

  assert.equal(response.statusCode, 200);
  assert.match(response.text, /id="detailView"/u);
  assert.match(response.text, /data-sample-id/u);
  assert.match(response.text, /\/api\/v0\/dkb\/governance-workbench-detail-view-model/u);
  assert.match(response.text, /#\/outputs\//u);
  assert.match(response.text, /为什么这样判断/u);
  assert.match(response.text, /证据追溯/u);
  assert.match(response.text, /待处理清单/u);
  assert.match(response.text, /技术诊断/u);
});

test("task014 详情页技术诊断应默认折叠，并保留返回首页能力", async (t) => {
  const server = createApp({
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invoke(server, "GET", "/governance-workbench");

  assert.equal(response.statusCode, 200);
  assert.match(response.text, /<details class="tech" id="detailTechnicalDetails">/u);
  assert.doesNotMatch(response.text, /<details class="tech" id="detailTechnicalDetails" open/u);
  assert.match(response.text, /返回工作台/u);
  assert.match(response.text, /返回输出列表/u);
  assert.match(response.text, /没有找到这条治理输出，请返回列表重新选择。/u);
});

test("task014 详情页源码不应把内部审查对象作为详情数据源", async (t) => {
  const server = createApp({
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invoke(server, "GET", "/governance-workbench");

  assert.equal(response.statusCode, 200);
  assert.doesNotMatch(response.text, /detailedAudits/u);
  assert.doesNotMatch(response.text, /rowActionDecisions/u);
  assert.doesNotMatch(response.text, /actionQueues/u);
  assert.doesNotMatch(response.text, /failedChecks/u);
  assert.doesNotMatch(response.text, /warnedChecks/u);
  assert.doesNotMatch(response.text, /evidenceRefs/u);
  assert.doesNotMatch(response.text, /checkId/u);
  assert.doesNotMatch(response.text, /decisionGate/u);
  assert.doesNotMatch(response.text, /knowledgeTier/u);
  assert.doesNotMatch(response.text, /modules\/pma/u);
  assert.doesNotMatch(response.text, /modules\/tr/u);
});
