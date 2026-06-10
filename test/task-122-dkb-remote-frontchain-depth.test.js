"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { createKeplerDkbAgent } = require("../modules/dkb");

test("task122 database 远程来源应可进入 source-candidate-pool", async () => {
  const agent = createKeplerDkbAgent({
    connectorClients: {
      databaseRecordBatch: {
        async fetchBatch() {
          return {
            records: [
              {
                recordId: "rule_001",
                title: "客户治理规则",
                markdownBody: [
                  "# 客户治理规则",
                  "",
                  "所有客户资料必须保留来源与证据摘要。",
                  "不得把候选内容直接写入正式 Pack。",
                  "需要人工复核。"
                ].join("\n")
              }
            ]
          };
        }
      }
    }
  });

  const result = await agent.buildDkbSourceCandidatePool({
    sourceRoot: "customer_master",
    connector: {
      connectorType: "database_record_batch",
      structuredPayload: {
        datasetId: "customer_master"
      }
    },
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "channel_growth",
      domainId: "industrial_distribution"
    }
  });

  assert.equal(result.candidatePool.sourceDocuments.length, 1);
  assert.equal(result.candidatePool.sourceDocuments[0].metadata.datasetId, "customer_master");
  assert.equal(result.candidatePool.sourceDocuments[0].metadata.tenantId, "zhuoyi");
  assert.ok(result.candidatePool.chunks.length > 0);
  const totalCandidates = [
    ...(result.candidatePool.candidateFacts || []),
    ...(result.candidatePool.candidateRules || []),
    ...(result.candidatePool.candidateActionPoints || []),
    ...(result.candidatePool.candidateConstraints || [])
  ];
  assert.ok(totalCandidates.length > 0);
});

test("task122 Feishu 远程来源应可直接进入 business-knowledge-base", async () => {
  const agent = createKeplerDkbAgent({
    connectorClients: {
      feishu: {
        async loadDocLink() {
          return {
            document: {
              itemId: "doc_guide_001",
              title: "飞书治理说明",
              markdownBody: [
                "# 飞书治理说明",
                "",
                "所有飞书资料必须保留来源。",
                "候选规则不能直接进入正式 Pack。",
                "需要人工复核并保留边界说明。"
              ].join("\n"),
              url: "https://feishu.example/docx/doc_guide_001"
            }
          };
        }
      }
    }
  });

  const result = await agent.buildDkbBusinessKnowledgeBase({
    sourceRoot: "feishu_policy_docs",
    connector: {
      connectorType: "feishu_doc_link",
      structuredPayload: {
        docId: "doc_guide_001",
        url: "https://feishu.example/docx/doc_guide_001"
      }
    },
    sourceOptions: {
      tenantId: "zhuoyi",
      projectId: "channel_growth",
      domainId: "industrial_distribution",
      collectionId: "feishu_docs"
    }
  });

  assert.equal(result.isolationBoundary.isolated, true);
  assert.equal(result.knowledgeBase.sourceCatalog.sourceDocuments[0].sourceType, "feishu_doc_link");
  assert.equal(result.knowledgeBase.sourceCatalog.sourceDocuments[0].declaredTenantId, "zhuoyi");
  assert.equal(
    result.knowledgeBase.sourceCatalog.sourceDocuments[0].originPath,
    "https://feishu.example/docx/doc_guide_001"
  );
  assert.ok(result.knowledgeBase.knowledgeObjectSummary.totalObjects > 0);
  assert.ok(result.knowledgeBase.reviewSelectionSummary.selectedCandidateCount > 0);
  assert.equal(typeof result.knowledgeBase.trustSnapshot.proceedCondition, "string");
});
