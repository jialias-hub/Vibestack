"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");

const { createKeplerDkbAgent } = require("../modules/dkb");
const { createApp } = require("../api/server");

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
      resolve({
        statusCode: response.statusCode,
        body: text ? JSON.parse(text) : null
      });
    };

    const handler = server.listeners("request")[0];
    Promise.resolve(handler(request, response)).catch(reject);
    process.nextTick(() => request.end(body));
  });
}

test("task120 database_record_batch connector 应支持分页并进入 DKB 全链路", async () => {
  const agent = createKeplerDkbAgent({
    connectorClients: {
      databaseRecordBatch: {
        async fetchBatch({ pageToken }) {
          if (!pageToken) {
            return {
              records: [
                {
                  recordId: "c_001",
                  title: "客户一",
                  summary: "重点客户",
                  fields: {
                    industry: "manufacturing",
                    level: "A"
                  },
                  updatedAt: "2026-06-02T09:00:00.000Z"
                },
                {
                  recordId: "c_002",
                  title: "客户二",
                  summary: "渠道客户",
                  fields: {
                    industry: "distribution",
                    level: "B"
                  },
                  updatedAt: "2026-06-02T09:10:00.000Z"
                }
              ],
              nextPageToken: "page_2",
              syncCursor: {
                cursorField: "updated_at",
                lastValue: "2026-06-02T09:10:00.000Z"
              }
            };
          }

          return {
            records: [
              {
                recordId: "c_003",
                title: "客户三",
                summary: "新增客户",
                fields: {
                  industry: "education",
                  level: "C"
                },
                updatedAt: "2026-06-02T09:20:00.000Z"
              }
            ],
            syncCursor: {
              cursorField: "updated_at",
              lastValue: "2026-06-02T09:20:00.000Z"
            }
          };
        }
      }
    }
  });

  const result = await agent.runBuildTimeKnowledgeChain({
    sourceRoot: "customer_master",
    connector: {
      connectorId: "database_record_batch_v1",
      connectorType: "database_record_batch",
      structuredPayload: {
        datasetId: "customer_master",
        table: "customers"
      }
    }
  });

  assert.equal(result.sourceIntake.connectorType, "database_record_batch");
  assert.equal(result.connectorOutput.connectorType, "database_record_batch");
  assert.equal(result.connectorOutput.output.importedRecordCount, 3);
  assert.equal(result.connectorOutput.output.pageCount, 2);
  assert.equal(result.documents.length, 3);
  assert.deepEqual(result.documents.map((item) => item.sourceType).sort(), [
    "database_record",
    "database_record",
    "database_record"
  ]);
  assert.equal(result.documents[0].metadata.datasetId, "customer_master");
});

test("task120 import-external API 应接受 database connector 的远程 sourceRoot", async (t) => {
  const server = createApp({
    dkbAgent: createKeplerDkbAgent({
      connectorClients: {
        databaseRecordBatch: {
          async fetchBatch() {
            return {
              records: [
                {
                  recordId: "r_001",
                  title: "数据库样本",
                  fields: {
                    status: "active"
                  }
                }
              ]
            };
          }
        }
      }
    }),
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invokeJson(server, "POST", "/api/v0/dkb/import-external", {
    sourceRoot: "customer_master",
    connector: {
      connectorId: "database_record_batch_v1",
      connectorType: "database_record_batch",
      structuredPayload: {
        datasetId: "customer_master"
      }
    }
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.connectorOutput.connectorType, "database_record_batch");
  assert.equal(response.body.documentCount, 1);
});

test("task120 Feishu doc link connector 应进入 DKB 全链路", async () => {
  const agent = createKeplerDkbAgent({
    connectorClients: {
      feishu: {
        async loadDocLink() {
          return {
            document: {
              itemId: "doc_001",
              title: "飞书业务手册",
              markdownBody: "# 飞书业务手册\n\n## 目标\n\n统一资料进入 DKB。\n",
              url: "https://feishu.example/docx/doc_001",
              updatedAt: "2026-06-02T08:00:00.000Z"
            }
          };
        }
      }
    }
  });

  const result = await agent.runBuildTimeKnowledgeChain({
    sourceRoot: "feishu_doc_manual",
    connector: {
      connectorId: "feishu_doc_link_v1",
      connectorType: "feishu_doc_link",
      structuredPayload: {
        docId: "doc_001",
        url: "https://feishu.example/docx/doc_001"
      }
    }
  });

  assert.equal(result.sourceIntake.connectorType, "feishu_doc_link");
  assert.equal(result.connectorOutput.connectorType, "feishu_doc_link");
  assert.equal(result.documents.length, 1);
  assert.equal(result.documents[0].metadata.vendor, "feishu");
  assert.equal(result.documents[0].metadata.docId, "doc_001");
  assert.equal(result.documents[0].metadata.sourceUrl, "https://feishu.example/docx/doc_001");
});

test("task120 DingTalk sheet record connector 应支持分页并进入 DKB 全链路", async () => {
  const agent = createKeplerDkbAgent({
    connectorClients: {
      dingtalk: {
        async fetchSheetRecordBatch({ pageToken }) {
          if (!pageToken) {
            return {
              items: [
                {
                  itemId: "row_001",
                  title: "钉钉记录一",
                  fields: {
                    policy: "strict",
                    owner: "ops"
                  }
                }
              ],
              nextPageToken: "next_1",
              syncCursor: {
                version: 2
              }
            };
          }

          return {
            items: [
              {
                itemId: "row_002",
                title: "钉钉记录二",
                fields: {
                  policy: "standard",
                  owner: "sales"
                }
              }
            ],
            syncCursor: {
              version: 3
            }
          };
        }
      }
    }
  });

  const result = await agent.runBuildTimeKnowledgeChain({
    sourceRoot: "dingtalk_sheet_records",
    connector: {
      connectorId: "dingtalk_sheet_record_v1",
      connectorType: "dingtalk_sheet_record",
      structuredPayload: {
        sheetId: "sheet_001",
        tableId: "table_001"
      }
    }
  });

  assert.equal(result.sourceIntake.connectorType, "dingtalk_sheet_record");
  assert.equal(result.connectorOutput.connectorType, "dingtalk_sheet_record");
  assert.equal(result.connectorOutput.output.pageCount, 2);
  assert.equal(result.documents.length, 2);
  assert.equal(result.documents[0].metadata.vendor, "dingtalk");
  assert.equal(result.documents[0].metadata.tableId, "table_001");
});
