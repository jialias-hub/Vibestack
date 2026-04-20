const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");
const { createApp } = require("../api/server");
const { buildDynamicFactRefs, collectDynamicFactTexts } = require("../modules/tr/dynamic-checked-facts");

const projectRoot = path.resolve(__dirname, "..");

function readExample(name) {
  return JSON.parse(fs.readFileSync(path.join(projectRoot, "api", "examples", name), "utf8"));
}

function buildPassingDraft(prepareResponse) {
  const handoff = prepareResponse.llmHandoff;
  const immutableText = handoff.locked_core.immutableSegments.map((item) => item.content).join("\n");
  const requiredText = handoff.locked_core.requiredPoints.map((item) => item.instruction).join("\n");
  const factText = handoff.locked_core.fixedFacts.map((item) => item.canonicalText).filter(Boolean).join("\n");
  const dynamicText = collectDynamicFactTexts(handoff.dynamic_checked_facts).join("\n");

  return {
    title: handoff.locked_core.immutableSegments[0]?.content || "学校安全提醒",
    body: [immutableText, dynamicText, requiredText, factText].filter(Boolean).join("\n"),
    sections: []
  };
}

function buildDraftCheckPayload(prepareResponse, submittedDraft) {
  const handoff = prepareResponse.llmHandoff;
  return {
    schemaVersion: "school_safety_draft_check_contract_v0",
    request_meta: {
      requestId: handoff.request_meta.requestId,
      sessionId: handoff.request_meta.sessionId,
      traceId: handoff.request_meta.traceId,
      draftId: "draft_api_test_001",
      handoffId: prepareResponse.llmHandoffId,
      draftProducer: "business_llm"
    },
    locked_core_snapshot: {
      requiredPointIds: handoff.locked_core.requiredPoints.map((item) => item.pointId),
      fixedFactIds: handoff.locked_core.fixedFacts.map((item) => item.factId),
      prohibitedClaimIds: handoff.locked_core.prohibitedClaims.map((item) => item.claimId),
      immutableSegmentIds: handoff.locked_core.immutableSegments.map((item) => item.segmentId),
      renderFrameId: handoff.locked_core.renderFrame.frameId
    },
    dynamic_fact_refs: buildDynamicFactRefs(handoff.dynamic_checked_facts),
    submitted_draft: submittedDraft,
    check_options: {
      checkRequiredPoints: true,
      checkFixedFacts: true,
      checkProhibitedClaims: true,
      checkImmutableSegments: true,
      checkDynamicFacts: true,
      checkWordLimit: true
    }
  };
}

function invokeJson(server, method, targetPath, payload) {
  return new Promise((resolve, reject) => {
    const body = payload ? JSON.stringify(payload) : "";
    const request = new PassThrough();
    request.method = method;
    request.url = targetPath;
    request.headers = {
      "content-type": "application/json",
      "content-length": Buffer.byteLength(body)
    };

    const response = new EventEmitter();
    response.writeHead = (statusCode, headers) => {
      response.statusCode = statusCode;
      response.headers = headers;
    };
    response.end = (chunk) => {
      const text = chunk ? chunk.toString("utf8") : "";
      try {
        resolve({
          statusCode: response.statusCode,
          body: text ? JSON.parse(text) : null
        });
      } catch (error) {
        reject(error);
      }
    };

    const handler = server.listeners("request")[0];
    Promise.resolve(handler(request, response)).catch(reject);
    process.nextTick(() => {
      request.end(body);
    });
  });
}

test("POST /api/v0/draft-check 应拒绝跨请求串单并保留旧 handoff 可回检", async (t) => {
  const server = createApp({
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const firstPrepare = await invokeJson(server, "POST", "/api/v0/prepare", readExample("prepare-v1-ready.json"));
  const secondPrepare = await invokeJson(server, "POST", "/api/v0/prepare", readExample("prepare-v1-warning-status.json"));

  assert.equal(firstPrepare.statusCode, 200);
  assert.equal(secondPrepare.statusCode, 200);
  assert.notEqual(firstPrepare.body.llmHandoffId, secondPrepare.body.llmHandoffId);

  const passDraftRequest = buildDraftCheckPayload(firstPrepare.body, buildPassingDraft(firstPrepare.body));
  const passDraftResponse = await invokeJson(server, "POST", "/api/v0/draft-check", passDraftRequest);

  assert.equal(passDraftResponse.statusCode, 200);
  assert.equal(passDraftResponse.body.status, "pass");

  const mismatchedDraftRequest = buildDraftCheckPayload(firstPrepare.body, buildPassingDraft(firstPrepare.body));
  mismatchedDraftRequest.request_meta.sessionId = secondPrepare.body.llmHandoff.request_meta.sessionId;
  mismatchedDraftRequest.request_meta.requestId = secondPrepare.body.llmHandoff.request_meta.requestId;
  mismatchedDraftRequest.request_meta.traceId = "trace_cross_request_mismatch";

  const mismatchedDraftResponse = await invokeJson(server, "POST", "/api/v0/draft-check", mismatchedDraftRequest);

  assert.equal(mismatchedDraftResponse.statusCode, 409);
  assert.equal(mismatchedDraftResponse.body.error, "handoff_context_mismatch");
});

test("POST /api/v0/recommend-and-prepare 应返回推荐结果、托管请求候选并串到 prepare", async (t) => {
  const server = createApp({
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invokeJson(
    server,
    "POST",
    "/api/v0/recommend-and-prepare",
    readExample("recommend-and-prepare-drowning.json")
  );

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.recommendation_result.decisionStatus, "recommended");
  assert.equal(response.body.recommendation_result.recommendedTheme.scenario, "anti_drowning");
  assert.equal(response.body.managed_request_candidate.candidateStatus, "ready_candidate");
  assert.equal(response.body.managed_request_candidate.managedRequest.intent.scenario, "anti_drowning");
  assert.equal(response.body.prepare_response.status, "ready");
});

test("POST /api/v0/recommend-and-prepare 默认应通过 recommendation adapter 走 pack 驱动主链", async (t) => {
  let adapterCalled = false;
  const server = createApp({
    recommendationAdapter: {
      validateInput() {
        return [];
      },
      async recommendAndPrepare(payload) {
        adapterCalled = true;
        return {
          recommendation_result: {
            decisionStatus: "needs_clarification",
            recommendedTheme: {
              scenario: null
            }
          },
          managed_request_candidate: {
            candidateStatus: "needs_clarification",
            managedRequest: null,
            requestId: payload.requestId
          },
          prepare_response: null
        };
      }
    }
  });
  t.after(() => server.close());

  const response = await invokeJson(
    server,
    "POST",
    "/api/v0/recommend-and-prepare",
    readExample("recommend-and-prepare-ambiguous.json")
  );

  assert.equal(response.statusCode, 200);
  assert.equal(adapterCalled, true);
  assert.equal(response.body.managed_request_candidate.candidateStatus, "needs_clarification");
});

test("GET /api/v0/dashboard 应返回进度看板数据", async (t) => {
  const server = createApp({
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invokeJson(server, "GET", "/api/v0/dashboard");

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.project.name, "School Safety / TAD OS Progress Board");
  assert.ok(response.body.project.lastTaskNumber >= 66);
  assert.ok(Array.isArray(response.body.strategicTracks));
  assert.ok(response.body.strategicTracks.some((item) => item.id === "tr_engineering"));
  assert.ok(response.body.strategicTracks.some((item) => item.id === "pde_engineering"));
  assert.ok(Array.isArray(response.body.moduleCards));
  assert.ok(Array.isArray(response.body.regionCards));
  assert.ok(Array.isArray(response.body.recentTasks));
  assert.ok(Array.isArray(response.body.quickLinks));
});

test("GET /dashboard 应返回 HTML 看板页面", async (t) => {
  const server = createApp({
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const request = new PassThrough();
  request.method = "GET";
  request.url = "/dashboard";
  request.headers = {};

  const response = new EventEmitter();
  response.writeHead = (statusCode, headers) => {
    response.statusCode = statusCode;
    response.headers = headers;
  };

  const html = await new Promise((resolve, reject) => {
    response.end = (chunk) => {
      resolve(chunk ? chunk.toString("utf8") : "");
    };

    const handler = server.listeners("request")[0];
    Promise.resolve(handler(request, response)).catch(reject);
    process.nextTick(() => request.end());
  });

  assert.equal(response.statusCode, 200);
  assert.match(response.headers["Content-Type"] || response.headers["content-type"], /text\/html/);
  assert.match(html, /School Safety \/ TAD OS 进度看板/);
  assert.match(html, /当前焦点/);
  assert.match(html, /战略进度/);
});
