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
      const text = chunk ? chunk.toString("utf8") : "";
      const contentType = response.headers?.["Content-Type"] || response.headers?.["content-type"] || "";
      resolve({
        statusCode: response.statusCode,
        headers: response.headers,
        text,
        body: text && contentType.includes("json") ? JSON.parse(text) : null
      });
    };

    const handler = server.listeners("request")[0];
    Promise.resolve(handler(request, response)).catch(reject);
    process.nextTick(() => request.end(body));
  });
}

function createFakeHermesClient(overrides = {}) {
  let lastRunPayload = null;

  return {
    getConfig() {
      return {
        baseUrl: "http://127.0.0.1:8787",
        timeoutMs: 4000
      };
    },
    async getHealth() {
      if (typeof overrides.getHealth === "function") {
        return overrides.getHealth();
      }
      return {
        ok: true,
        service: "tad_os_hermes_mvp",
        hermesImportReady: true,
        modelConfigured: true,
        defaultModel: "openai/gpt-4.1-mini",
        modelKeyConfigured: true,
        profiles: [
          { profile_id: "pack_bootstrap", label: "Pack 初版建立" },
          { profile_id: "pack_review", label: "Pack 评审" },
          { profile_id: "pack_optimize", label: "Pack 优化" }
        ]
      };
    },
    async run(payload) {
      lastRunPayload = payload;
      if (typeof overrides.run === "function") {
        return overrides.run(payload);
      }
      return {
        ok: true,
        model: "openai/gpt-4.1-mini",
        finalResponse: JSON.stringify({
          business_summary: "已生成",
          pack_scope: ["scope_a"],
          candidate_entities: ["entity_a"],
          candidate_tools: ["tool_a"],
          workflow_outline: ["step_a"],
          approval_gates: ["gate_a"],
          major_risks: ["risk_a"],
          next_actions: ["action_a"]
        }),
        rawResult: {
          final_response: "ok"
        }
      };
    },
    getLastRunPayload() {
      return lastRunPayload;
    }
  };
}

function createFakeTadNativeClient(overrides = {}) {
  let lastRunTaskRequest = null;

  return {
    getConfig() {
      if (typeof overrides.getConfig === "function") {
        return overrides.getConfig();
      }
      return {
        timeoutMs: 7000
      };
    },
    async getHealth() {
      if (typeof overrides.getHealth === "function") {
        return overrides.getHealth();
      }
      return {
        ok: true,
        service: "tad_os_native_executor",
        defaultModelConfigured: true,
        apiKeyConfigured: true,
        providerReady: true
      };
    },
    async runTask(request) {
      lastRunTaskRequest = request;
      if (typeof overrides.runTask === "function") {
        return overrides.runTask(request);
      }
      return {
        finalResponse: JSON.stringify({
          business_summary: "已通过 tad_native 生成",
          pack_scope: ["scope_a"],
          candidate_entities: ["entity_a"],
          candidate_tools: ["tool_a"],
          workflow_outline: ["step_a"],
          approval_gates: ["gate_a"],
          major_risks: ["risk_a"],
          next_actions: ["action_a"]
        }),
        finalResponseJson: {
          business_summary: "已通过 tad_native 生成",
          pack_scope: ["scope_a"],
          candidate_entities: ["entity_a"],
          candidate_tools: ["tool_a"],
          workflow_outline: ["step_a"],
          approval_gates: ["gate_a"],
          major_risks: ["risk_a"],
          next_actions: ["action_a"]
        }
      };
    },
    getLastRunTaskRequest() {
      return lastRunTaskRequest;
    }
  };
}

test("Hermes 状态接口会透出 sidecar 健康信息", async (t) => {
  const hermesClient = createFakeHermesClient();
  const server = createApp({
    hermesClient
  });
  t.after(() => server.close());

  const response = await invoke(server, "GET", "/api/v0/agent-harness/hermes/state");

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.schemaVersion, "tad_os_workbench_hermes_state_v1");
  assert.equal(response.body.health.service, "tad_os_hermes_mvp");
  assert.equal(response.body.health.modelKeyConfigured, true);
  assert.ok(Array.isArray(response.body.health.profiles));
  assert.equal(response.body.client.baseUrl, "http://127.0.0.1:8787");
});

test("tad_native 状态接口会透出原生执行内核健康信息", async (t) => {
  const server = createApp({
    tadNativeClient: createFakeTadNativeClient({
      async runTask() {
        return {
          finalResponse: "{}",
          finalResponseJson: {}
        };
      },
      async getHealth() {
        return {
          ok: true,
          service: "tad_os_native_executor",
          defaultModelConfigured: true,
          apiKeyConfigured: true,
          providerReady: true
        };
      }
    })
  });
  t.after(() => server.close());

  const response = await invoke(server, "GET", "/api/v0/agent-harness/tad-native/state");

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.schemaVersion, "tad_os_workbench_tad_native_state_v1");
  assert.equal(response.body.health.service, "tad_os_native_executor");
  assert.equal(response.body.health.apiKeyConfigured, true);
});

test("企业工作台可通过服务端桥接发起 Hermes pack_bootstrap 任务", async (t) => {
  const hermesClient = createFakeHermesClient();
  const server = createApp({
    hermesClient
  });
  t.after(() => server.close());

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-workbench-task", {
    taskType: "pack_bootstrap",
    businessGoal: "建立一个面向企业培训运营的可信内容 pack",
    businessConstraints: "不能改主链，正式发布前必须人工审批",
    llmBinding: {
      providerKind: "openai-compatible",
      providerBaseUrl: "https://ark.cn-beijing.volces.com/api/coding/v3/chat/completions",
      providerApiKeyEnvName: "ARK_API_KEY",
      model: "doubao-seed-2.0-pro",
      thinkingType: "enabled"
    },
    sourceMode: "local_directory",
    sourceRoot: "docs/business-knowledge",
    pdeInputContract: {
      schemaVersion: "tad_os_pde_input_contract_v1",
      packCandidate: {
        packId: "enterprise_training_pack",
        packName: "Enterprise Training Pack",
        domain: "generic",
        sourceQuery: "企业培训运营"
      },
      retrievalResult: {
        query: "企业培训运营",
        sourceCount: 2,
        chunkCount: 5,
        resultCount: 4,
        authorityLevelDistribution: { A: 3, B: 1 }
      },
      sourceDocuments: [
        { sourceId: "src_a", sourceType: "markdown", authorityLevel: "A" }
      ],
      knowledgeChunks: [
        { chunkId: "chk_a" }
      ],
      workbenchViews: {
        theme_view: [{ themeId: "theme_a" }],
        rule_candidate_view: [{ candidateRuleId: "rule_a" }],
        failure_case_view: [],
        evidence_trace_view: [{ traceId: "trace_a" }]
      },
      pdeTasks: {
        themeStrategyInput: [{ themeId: "theme_a" }],
        ruleStrategyInput: [{ candidateRuleId: "rule_a" }],
        riskAndFailureInput: [],
        policyContextInput: [
          {
            contextId: "ctx_a",
            categoryId: "delivery_boundary",
            label: "展示层不得替代决策层",
            knowledgeTier: "tier_1_foundation",
            usageDirective: "用于 task_dispatch",
            intendedOutputs: ["task_dispatch"],
            evidenceRefs: [{ chunkId: "chk_a", sourceId: "src_a" }]
          }
        ]
      }
    },
    sourceCandidatePool: {
      reviewRequiredCount: 1,
      candidateSummary: {
        headline: "已找到 6 个候选源"
      },
      candidatePool: [
        { sourceId: "source_a", title: "业务知识手册" }
      ]
    }
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.schemaVersion, "tad_os_workbench_agent_task_result_v1");
  assert.equal(response.body.requestSummary.taskType, "pack_bootstrap");
  assert.equal(response.body.requestSummary.profile, "pack_bootstrap");
  assert.equal(response.body.trustControlContract.schemaVersion, "tad_os_agent_trust_control_contract_v1");
  assert.equal(response.body.trustControlContract.outputControl.validationGate, "reject_on_output_contract_violation");
  assert.deepEqual(response.body.finalResponseJson.business_summary, "已生成");
  assert.equal(response.body.executionResult.schemaVersion, "tad_os_agent_task_execution_result_v1");
  assert.equal(response.body.executionResult.adapterKind, "hermes");
  assert.equal(response.body.executionResult.roleProfile, "pack_bootstrap");
  assert.equal(response.body.executionResult.governance.outputValidation.accepted, true);

  const runPayload = hermesClient.getLastRunPayload();
  assert.equal(runPayload.profile, "pack_bootstrap");
  assert.match(runPayload.message, /企业培训运营/u);
  assert.match(runPayload.message, /docs\/business-knowledge/u);
  assert.match(runPayload.message, /不能改主链/u);
  assert.match(runPayload.message, /pdeInputContract/u);
  assert.match(runPayload.message, /policyContext/u);
  assert.match(runPayload.message, /task_dispatch/u);
  assert.deepEqual(runPayload.model_config, {
    provider_kind: "openai-compatible",
    provider_base_url: "https://ark.cn-beijing.volces.com/api/coding/v3/chat/completions",
    provider_api_key_env_name: "ARK_API_KEY",
    model: "doubao-seed-2.0-pro",
    thinking_type: "enabled"
  });
});

test("企业工作台可显式选择 tad_native 执行 harness 发起 pack_bootstrap 任务", async (t) => {
  const tadNativeClient = createFakeTadNativeClient();
  const server = createApp({
    tadNativeClient
  });
  t.after(() => server.close());

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-workbench-task", {
    taskType: "pack_bootstrap",
    executionHarnessKind: "tad_native",
    businessGoal: "建立一个面向企业培训运营的可信内容 pack",
    businessConstraints: "不能改主链，正式发布前必须人工审批",
    sourceMode: "local_directory",
    sourceRoot: "docs/business-knowledge",
    pdeInputContract: {
      schemaVersion: "tad_os_pde_input_contract_v1",
      packCandidate: {
        packId: "enterprise_training_pack",
        packName: "Enterprise Training Pack",
        domain: "generic",
        sourceQuery: "企业培训运营"
      }
    },
    sourceCandidatePool: {
      reviewRequiredCount: 1,
      candidateSummary: {
        headline: "已找到 6 个候选源"
      },
      candidatePool: [
        { sourceId: "source_a", title: "业务知识手册" }
      ]
    }
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.executionResult.adapterKind, "tad_native");
  assert.equal(response.body.executionResult.executionHarness.harnessKind, "tad_native");
  assert.equal(response.body.executionResult.executionHarness.executionOwner, "tad_native_executor");
  assert.equal(response.body.finalResponseJson.business_summary, "已通过 tad_native 生成");

  const runTaskRequest = tadNativeClient.getLastRunTaskRequest();
  assert.equal(runTaskRequest.schemaVersion, "tad_os_native_agent_execution_request_v1");
  assert.equal(runTaskRequest.taskType, "pack_bootstrap");
  assert.equal(runTaskRequest.roleProfile, "pack_bootstrap");
  assert.equal(runTaskRequest.executionRequest.roleProfile, "pack_bootstrap");
  assert.match(runTaskRequest.executionRequest.prompt.message, /企业培训运营/u);
});

test("显式选择 tad_native 但客户端不合格时会明确报错，不会回退到 Hermes", async (t) => {
  const hermesClient = createFakeHermesClient();
  const server = createApp({
    hermesClient,
    tadNativeClient: {}
  });
  t.after(() => server.close());

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-workbench-task", {
    taskType: "pack_bootstrap",
    executionHarnessKind: "tad_native",
    businessGoal: "建立可信 pack 初版"
  });

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.error, "workbench_hermes_task_failed");
  assert.match(response.body.details.join("\n"), /missing_tad_native_client/u);
  assert.equal(hermesClient.getLastRunPayload(), null);
});

test("缺少评审上下文时 Hermes pack_review 任务会被明确拒绝", async (t) => {
  const hermesClient = createFakeHermesClient();
  const server = createApp({
    hermesClient
  });
  t.after(() => server.close());

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-workbench-task", {
    taskType: "pack_review",
    businessGoal: "评审当前 pack"
  });

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.error, "workbench_hermes_task_failed");
  assert.match(response.body.details.join("\n"), /missing_pack_review_context/u);
});

test("Hermes sidecar 返回缺少模型密钥时工作台接口保持明确错误", async (t) => {
  const hermesClient = createFakeHermesClient({
    run() {
      const error = new Error("missing_model_api_key");
      error.statusCode = 503;
      throw error;
    }
  });
  const server = createApp({
    hermesClient
  });
  t.after(() => server.close());

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-workbench-task", {
    taskType: "pack_bootstrap",
    businessGoal: "建立可信 pack 初版"
  });

  assert.equal(response.statusCode, 503);
  assert.equal(response.body.error, "workbench_hermes_task_failed");
  assert.match(response.body.details.join("\n"), /missing_model_api_key/u);
});

test("模型输出越过合同字段时工作台接口会直接拒绝", async (t) => {
  const hermesClient = createFakeHermesClient({
    run() {
      return {
        ok: true,
        model: "openai/gpt-4.1-mini",
        finalResponse: JSON.stringify({
          business_summary: "已生成",
          extra_field: "不应该存在"
        })
      };
    }
  });
  const server = createApp({
    hermesClient
  });
  t.after(() => server.close());

  const response = await invoke(server, "POST", "/api/v0/agent-harness/hermes/run-workbench-task", {
    taskType: "pack_bootstrap",
    businessGoal: "建立可信 pack 初版"
  });

  assert.equal(response.statusCode, 502);
  assert.equal(response.body.error, "workbench_hermes_task_failed");
  assert.match(response.body.details.join("\n"), /agent_output_rejected:output_contract_violation/u);
  assert.match(response.body.details.join("\n"), /extra=extra_field/u);
});
