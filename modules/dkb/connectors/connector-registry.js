"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const { importDocxIntoVaultMarkdown } = require("./docx-connector");
const { importPdfIntoVaultMarkdown } = require("./pdf-connector");
const {
  inspectDocumentDirectory,
  importDocumentDirectoryIntoVaultMarkdown
} = require("./document-directory-connector");
const { importWebpagesIntoVaultMarkdown } = require("./webpage-connector");
const { importDatabaseRecordBatchIntoVaultMarkdown } = require("./database-record-batch-connector");
const { importFeishuSourceIntoVaultMarkdown } = require("./feishu-source-connectors");
const { importDingTalkSourceIntoVaultMarkdown } = require("./dingtalk-source-connectors");
const {
  isHttpUrl,
  normalizeSourceIntakeItem
} = require("./source-intake-contract");

function resolveSourceIntakeSpec({
  sourceRoot,
  connector = null,
  outputDir = null,
  sourceOptions = {},
  now = () => new Date()
}) {
  const explicit = connector && typeof connector === "object" ? { ...connector } : null;
  const sourcePath = Array.isArray(sourceRoot)
    ? sourceRoot.map((item) => String(item || "").trim()).filter(Boolean)
    : typeof sourceRoot === "string" ? sourceRoot.trim() : "";
  const outputRoot = outputDir
    ? path.resolve(outputDir)
    : fs.mkdtempSync(path.join(os.tmpdir(), "tad-os-dkb-connector-"));
  const sourceIntakeItem = normalizeSourceIntakeItem({
    sourceRoot,
    connector,
    outputDir: outputRoot,
    sourceOptions,
    now
  });
  const explicitInputPath = explicit?.inputPath || explicit?.options?.inputPath || null;
  const explicitUrls = explicit?.urls || explicit?.options?.urls || null;
  const spec = {
    sourceIntakeItem,
    connectorId: explicit?.connectorId || explicit?.connectorType || sourceIntakeItem.connectorInstanceId,
    connectorType: sourceIntakeItem.connectorType,
    inputPath: explicitInputPath || explicitUrls || sourcePath,
    outputRoot,
    options: explicit?.options || {},
    implementationKind: "unsupported"
  };

  if (sourceIntakeItem.connectorType === "docx" || sourceIntakeItem.connectorType === "pdf") {
    spec.implementationKind = "active_connector";
    return spec;
  }

  if (sourceIntakeItem.connectorType === "webpage") {
    spec.implementationKind = "active_connector";
    return spec;
  }

  if (
    sourceIntakeItem.connectorType === "database_record_batch"
    || sourceIntakeItem.connectorType.startsWith("feishu_")
    || sourceIntakeItem.connectorType.startsWith("dingtalk_")
  ) {
    spec.implementationKind = "active_connector";
    return spec;
  }

  if (
    typeof sourcePath === "string"
    && sourceIntakeItem.connectorType === "obsidian_markdown_directory"
    && fs.existsSync(sourcePath)
    && fs.statSync(sourcePath).isDirectory()
  ) {
    const inspection = inspectDocumentDirectory(sourcePath);
    if (inspection.hasAutoImportableDocuments) {
      spec.connectorId = explicit?.connectorId || "document_directory_v1";
      spec.connectorType = "document_directory";
      spec.sourceIntakeItem = {
        ...sourceIntakeItem,
        connectorType: "document_directory",
        connectorInstanceId: explicit?.connectorId || "document_directory_v1",
        sourceType: "document_directory",
        supportStatus: "active"
      };
      spec.implementationKind = "active_connector";
      return spec;
    }

    spec.connectorId = explicit?.connectorId || "obsidian_markdown_directory_v1";
    spec.inputPath = sourcePath;
    spec.implementationKind = "native_passthrough";
    return spec;
  }

  if (sourceIntakeItem.supportStatus === "planned") {
    spec.implementationKind = "planned_connector";
    return spec;
  }

  if ((Array.isArray(sourcePath) && sourcePath.length > 0 && sourcePath.every(isHttpUrl)) || isHttpUrl(sourcePath)) {
    spec.connectorId = explicit?.connectorId || "webpage_v1";
    spec.connectorType = "webpage";
    spec.implementationKind = "active_connector";
    return spec;
  }

  return null;
}

function normalizeConnectorSpec({
  sourceRoot,
  connector = null,
  outputDir = null,
  sourceOptions = {},
  now = () => new Date()
}) {
  const resolvedSpec = resolveSourceIntakeSpec({
    sourceRoot,
    connector,
    outputDir,
    sourceOptions,
    now
  });
  if (!resolvedSpec || resolvedSpec.implementationKind === "native_passthrough") {
    return null;
  }
  return {
    connectorId: resolvedSpec.connectorId,
    connectorType: resolvedSpec.connectorType,
    inputPath: resolvedSpec.inputPath,
    outputRoot: resolvedSpec.outputRoot,
    options: resolvedSpec.options
  };
}

function resolveConnectorIngestionPlan({
  sourceRoot,
  connectorOutput,
  sourceIntakeItem = null
}) {
  const ingestionRoots = [];

  function pushRoot(candidateRoot) {
    if (typeof candidateRoot !== "string" || !candidateRoot.trim()) {
      return;
    }
    const resolvedRoot = path.resolve(candidateRoot);
    if (!ingestionRoots.includes(resolvedRoot)) {
      ingestionRoots.push(resolvedRoot);
    }
  }

  pushRoot(connectorOutput?.output?.vaultRoot);

  if (
    connectorOutput?.connectorType === "document_directory"
    && typeof sourceRoot === "string"
    && fs.existsSync(sourceRoot)
    && fs.statSync(sourceRoot).isDirectory()
  ) {
    const inspection = inspectDocumentDirectory(sourceRoot);
    if (inspection.markdownFiles.length > 0) {
      pushRoot(sourceRoot);
    }
  }

  if (
    !connectorOutput
    && sourceIntakeItem?.connectorType === "obsidian_markdown_directory"
    && typeof sourceRoot === "string"
  ) {
    pushRoot(sourceRoot);
  }

  if (ingestionRoots.length === 0) {
    pushRoot(sourceRoot);
  }

  return {
    schemaVersion: "tad_os_dkb_connector_ingestion_plan_v1",
    connectorType: sourceIntakeItem?.connectorType || connectorOutput?.connectorType || null,
    sourceIntakeId: sourceIntakeItem?.sourceIntakeId || null,
    ingestionRoots
  };
}

function resolveConnectorIngestionRoots({
  sourceRoot,
  connectorOutput,
  sourceIntakeItem = null
}) {
  return resolveConnectorIngestionPlan({
    sourceRoot,
    connectorOutput,
    sourceIntakeItem
  }).ingestionRoots;
}

async function runSourceConnector({
  sourceRoot,
  connector = null,
  outputDir = null,
  fetchFn = globalThis.fetch,
  sourceOptions = {},
  now = () => new Date(),
  connectorClients = {}
}) {
  const normalized = resolveSourceIntakeSpec({
    sourceRoot,
    connector,
    outputDir,
    sourceOptions,
    now
  });

  if (!normalized) {
    return null;
  }

  if (normalized.implementationKind === "native_passthrough") {
    return {
      sourceIntakeItem: normalized.sourceIntakeItem,
      connectorOutput: null
    };
  }

  if (normalized.implementationKind === "planned_connector") {
    throw new Error(`connectorType=${normalized.connectorType} 已进入统一资料接入合同，但当前还未实现具体连接器。`);
  }

  if (normalized.connectorType === "docx") {
    return {
      sourceIntakeItem: normalized.sourceIntakeItem,
      connectorOutput: importDocxIntoVaultMarkdown({
        inputPath: normalized.inputPath,
        outputRoot: normalized.outputRoot,
        connectorId: normalized.connectorId,
        options: normalized.options
      })
    };
  }

  if (normalized.connectorType === "pdf") {
    return {
      sourceIntakeItem: normalized.sourceIntakeItem,
      connectorOutput: await importPdfIntoVaultMarkdown({
        inputPath: normalized.inputPath,
        outputRoot: normalized.outputRoot,
        connectorId: normalized.connectorId,
        options: normalized.options
      })
    };
  }

  if (normalized.connectorType === "document_directory") {
    return {
      sourceIntakeItem: normalized.sourceIntakeItem,
      connectorOutput: await importDocumentDirectoryIntoVaultMarkdown({
        inputPath: normalized.inputPath,
        outputRoot: normalized.outputRoot,
        connectorId: normalized.connectorId,
        options: normalized.options
      })
    };
  }

  if (normalized.connectorType === "webpage") {
    return {
      sourceIntakeItem: normalized.sourceIntakeItem,
      connectorOutput: await importWebpagesIntoVaultMarkdown({
        inputPath: normalized.inputPath,
        outputRoot: normalized.outputRoot,
        connectorId: normalized.connectorId,
        options: normalized.options,
        fetchFn
      })
    };
  }

  if (normalized.connectorType === "database_record_batch") {
    return {
      sourceIntakeItem: normalized.sourceIntakeItem,
      connectorOutput: await importDatabaseRecordBatchIntoVaultMarkdown({
        sourceIntakeItem: normalized.sourceIntakeItem,
        connectorId: normalized.connectorId,
        outputRoot: normalized.outputRoot,
        options: normalized.options,
        client: connectorClients.databaseRecordBatch || null
      })
    };
  }

  if (normalized.connectorType.startsWith("feishu_")) {
    return {
      sourceIntakeItem: normalized.sourceIntakeItem,
      connectorOutput: await importFeishuSourceIntoVaultMarkdown({
        sourceIntakeItem: normalized.sourceIntakeItem,
        connectorType: normalized.connectorType,
        connectorId: normalized.connectorId,
        outputRoot: normalized.outputRoot,
        options: normalized.options,
        client: connectorClients.feishu || null
      })
    };
  }

  if (normalized.connectorType.startsWith("dingtalk_")) {
    return {
      sourceIntakeItem: normalized.sourceIntakeItem,
      connectorOutput: await importDingTalkSourceIntoVaultMarkdown({
        sourceIntakeItem: normalized.sourceIntakeItem,
        connectorType: normalized.connectorType,
        connectorId: normalized.connectorId,
        outputRoot: normalized.outputRoot,
        options: normalized.options,
        client: connectorClients.dingtalk || null
      })
    };
  }

  throw new Error(`暂不支持 connectorType=${normalized.connectorType}。`);
}

async function runExternalConnector({
  sourceRoot,
  connector = null,
  outputDir = null,
  fetchFn = globalThis.fetch,
  sourceOptions = {},
  now = () => new Date(),
  connectorClients = {}
}) {
  const execution = await runSourceConnector({
    sourceRoot,
    connector,
    outputDir,
    fetchFn,
    sourceOptions,
    now,
    connectorClients
  });
  return execution?.connectorOutput || null;
}

module.exports = {
  isHttpUrl,
  normalizeConnectorSpec,
  resolveSourceIntakeSpec,
  resolveConnectorIngestionRoots,
  resolveConnectorIngestionPlan,
  runExternalConnector,
  runSourceConnector
};
