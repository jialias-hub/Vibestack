"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  normalizeSourceIntakeItem,
  resolveSourceIntakeSpec,
  resolveConnectorIngestionPlan,
  runSourceConnector
} = require("../modules/dkb");

test("task119 source intake contract 应归一化本地文件与范围字段", () => {
  const filePath = path.join(os.tmpdir(), "sample-source-intake.docx");
  const result = normalizeSourceIntakeItem({
    sourceRoot: filePath,
    sourceOptions: {
      tenantId: "tenant_demo",
      projectId: "project_demo",
      domainId: "domain_demo",
      collectionId: "collection_demo",
      sourceSetId: "source_set_demo"
    },
    now: () => new Date("2026-06-02T10:00:00.000Z")
  });

  assert.equal(result.schemaVersion, "tad_os_dkb_source_intake_item_v1");
  assert.equal(result.connectorType, "docx");
  assert.equal(result.sourceType, "local_document");
  assert.equal(result.payloadShape, "single_local_file");
  assert.equal(result.tenantId, "tenant_demo");
  assert.equal(result.projectId, "project_demo");
  assert.equal(result.domainId, "domain_demo");
  assert.equal(result.collectionId, "collection_demo");
  assert.equal(result.sourceSetId, "source_set_demo");
  assert.equal(result.contentLocator.path, path.resolve(filePath));
});

test("task119 原生 markdown 目录应通过 intake 合同进入 native passthrough", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dkb-native-markdown-"));
  fs.writeFileSync(path.join(root, "note.md"), "# 原生资料\n\n只需要原样进入 DKB。\n", "utf8");

  const spec = resolveSourceIntakeSpec({
    sourceRoot: root,
    now: () => new Date("2026-06-02T10:00:00.000Z")
  });
  const execution = await runSourceConnector({
    sourceRoot: root,
    now: () => new Date("2026-06-02T10:00:00.000Z")
  });
  const ingestionPlan = resolveConnectorIngestionPlan({
    sourceRoot: root,
    connectorOutput: execution.connectorOutput,
    sourceIntakeItem: execution.sourceIntakeItem
  });

  assert.equal(spec.implementationKind, "native_passthrough");
  assert.equal(execution.sourceIntakeItem.connectorType, "obsidian_markdown_directory");
  assert.equal(execution.connectorOutput, null);
  assert.deepEqual(ingestionPlan.ingestionRoots, [path.resolve(root)]);
});

test("task119 database connector 应进入统一合同并支持执行框架", async () => {
  const spec = resolveSourceIntakeSpec({
    sourceRoot: "customers",
    connector: {
      connectorType: "database_record_batch",
      connectorId: "database_record_batch_v1",
      structuredPayload: {
        table: "customers"
      },
      syncCursor: {
        cursorField: "updated_at",
        lastValue: "2026-06-01T00:00:00.000Z"
      }
    },
    now: () => new Date("2026-06-02T10:00:00.000Z")
  });

  assert.equal(spec.sourceIntakeItem.connectorType, "database_record_batch");
  assert.equal(spec.sourceIntakeItem.supportStatus, "active");
  assert.equal(spec.implementationKind, "active_connector");

  const execution = await runSourceConnector({
    sourceRoot: "customers",
    connector: {
      connectorType: "database_record_batch",
      connectorId: "database_record_batch_v1",
      structuredPayload: {
        datasetId: "customers"
      }
    },
    connectorClients: {
      databaseRecordBatch: {
        async fetchBatch() {
          return {
            records: [
              {
                recordId: "customer_001",
                title: "客户样本"
              }
            ]
          };
        }
      }
    },
    now: () => new Date("2026-06-02T10:00:00.000Z")
  });

  assert.equal(execution.connectorOutput.connectorType, "database_record_batch");
  assert.equal(execution.connectorOutput.output.importedRecordCount, 1);
});
