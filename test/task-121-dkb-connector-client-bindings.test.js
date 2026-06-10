"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  resolveDatabaseRecordBatchBinding,
  resolveFeishuConnectorBinding,
  resolveDingTalkConnectorBinding,
  createDkbConnectorClients,
  createKeplerDkbAgent
} = require("../modules/dkb");

function createJsonFetchStub(routeMap = {}) {
  const calls = [];
  const fetchStub = async (url, options = {}) => {
    calls.push({
      url: String(url),
      options: {
        ...options,
        body: options.body || ""
      }
    });
    const handler = routeMap[String(url)];
    if (!handler) {
      return {
        ok: false,
        status: 404,
        async text() {
          return JSON.stringify({ error: "not_found" });
        }
      };
    }
    const payload = typeof options.body === "string" && options.body
      ? JSON.parse(options.body)
      : null;
    const body = await handler(payload, options);
    return {
      ok: true,
      status: 200,
      async text() {
        return JSON.stringify(body);
      }
    };
  };
  fetchStub.calls = calls;
  return fetchStub;
}

test("task121 connector client binding 应支持从 env 解析 database Feishu DingTalk 配置", () => {
  const env = {
    TAD_OS_DKB_DATABASE_CONNECTOR_BASE_URL: "https://db-bridge.example.com/",
    TAD_OS_DKB_DATABASE_CONNECTOR_API_KEY: "db-key",
    TAD_OS_DKB_DATABASE_CONNECTOR_TIMEOUT_MS: "23000",
    TAD_OS_DKB_FEISHU_CONNECTOR_BASE_URL: "https://feishu-bridge.example.com",
    TAD_OS_DKB_FEISHU_APP_ID: "cli_app_id",
    TAD_OS_DKB_FEISHU_APP_SECRET: "cli_app_secret",
    TAD_OS_DKB_DINGTALK_CONNECTOR_BASE_URL: "https://ding-bridge.example.com",
    TAD_OS_DKB_DINGTALK_APP_KEY: "ding_app_key",
    TAD_OS_DKB_DINGTALK_APP_SECRET: "ding_app_secret"
  };

  const databaseBinding = resolveDatabaseRecordBatchBinding({}, env);
  const feishuBinding = resolveFeishuConnectorBinding({}, env);
  const dingtalkBinding = resolveDingTalkConnectorBinding({}, env);

  assert.equal(databaseBinding.baseUrl, "https://db-bridge.example.com");
  assert.equal(databaseBinding.apiKey, "db-key");
  assert.equal(databaseBinding.timeoutMs, 23000);
  assert.equal(feishuBinding.appId, "cli_app_id");
  assert.equal(feishuBinding.appSecret, "cli_app_secret");
  assert.equal(dingtalkBinding.appKey, "ding_app_key");
  assert.equal(dingtalkBinding.appSecret, "ding_app_secret");
});

test("task121 createDkbConnectorClients 应构造带认证头与 providerBinding 的 HTTP client", async () => {
  const fetchStub = createJsonFetchStub({
    "https://bridge.example.com/api/v1/feishu/doc-link/load": async (payload) => ({
      document: {
        itemId: "doc_001",
        title: payload.providerBinding.appId,
        markdownBody: "# 文档\n\n正文\n"
      }
    }),
    "https://bridge.example.com/api/v1/database-record-batch/fetch": async (payload) => ({
      records: [
        {
          recordId: "row_001",
          title: payload.providerBinding.databaseType || "row"
        }
      ]
    })
  });

  const clients = createDkbConnectorClients({
    bindings: {
      databaseRecordBatch: {
        baseUrl: "https://bridge.example.com",
        apiKey: "bridge-key",
        databaseType: "postgresql"
      },
      feishu: {
        baseUrl: "https://bridge.example.com",
        appId: "feishu-app-id",
        appSecret: "feishu-app-secret"
      }
    },
    fetchFn: fetchStub
  });

  const databaseResult = await clients.databaseRecordBatch.fetchBatch({
    sourceIntakeItem: { sourceIntakeId: "src_1" },
    structuredPayload: { datasetId: "customer_master" }
  });
  const feishuResult = await clients.feishu.loadDocLink({
    sourceIntakeItem: { sourceIntakeId: "src_2" },
    structuredPayload: { docId: "doc_001" }
  });

  assert.equal(databaseResult.records[0].title, "postgresql");
  assert.equal(feishuResult.document.title, "feishu-app-id");
  assert.equal(fetchStub.calls[0].options.headers.Authorization, "Bearer bridge-key");
  assert.equal(JSON.parse(fetchStub.calls[0].options.body).providerBinding.databaseType, "postgresql");
  assert.equal(JSON.parse(fetchStub.calls[1].options.body).providerBinding.appId, "feishu-app-id");
});

test("task121 Kepler 应能直接用 connectorClientBindings 自动创建 database client", async () => {
  const fetchStub = createJsonFetchStub({
    "https://db-bridge.example.com/api/v1/database-record-batch/fetch": async () => ({
      records: [
        {
          recordId: "cust_001",
          title: "客户资料",
          markdownBody: "# 客户资料\n\n所有资料必须保留来源。\n"
        }
      ]
    })
  });

  const agent = createKeplerDkbAgent({
    connectorClientBindings: {
      databaseRecordBatch: {
        baseUrl: "https://db-bridge.example.com"
      }
    },
    fetchFn: fetchStub
  });

  const result = await agent.runBuildTimeKnowledgeChain({
    sourceRoot: "customer_master",
    connector: {
      connectorType: "database_record_batch",
      structuredPayload: {
        datasetId: "customer_master"
      }
    }
  });

  assert.equal(result.connectorOutput.connectorType, "database_record_batch");
  assert.equal(result.documents.length, 1);
  assert.equal(result.documents[0].metadata.datasetId, "customer_master");
});
