"use strict";

const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const { createKeplerDkbAgent } = require("../modules/dkb");
const { importDocxIntoVaultMarkdown } = require("../modules/dkb/connectors/docx-connector");
const { importPdfIntoVaultMarkdown } = require("../modules/dkb/connectors/pdf-connector");
const { buildLooseFrontmatter } = require("../modules/dkb/connectors/external-markdown-utils");
const { renderGovernanceReviewWorkbenchShell } = require("./governance-review-workbench-view");
const { renderPackRuleWorkbenchShell } = require("./pack-rule-workbench-view");
const { renderWorkbenchAgentTraceShell } = require("./workbench-agent-trace-view");
const { renderWorkbenchHomeShell } = require("./workbench-home-view");
const { buildWorkbenchOverview } = require("./workbench-overview");
const { createHermesMvpClient } = require("./hermes-mvp-client");
const { createTadNativeClient } = require("../modules/agent-harness/tad-native-client");
const {
  assertTrustedModelOutput,
  buildAgentTaskExecutionResult,
  buildWorkbenchAgentTaskResult,
  buildWorkbenchTaskExecution
} = require("../modules/agent-harness/core-kernel");
const {
  createAgentHarnessAdapter,
  resolveAgentHarnessKind
} = require("../modules/agent-harness/adapter-registry");
const {
  loadWorkbenchHermesOrchestrationTrace,
  resumeWorkbenchHermesPackOrchestration,
  runWorkbenchHermesPackOrchestration
} = require("./workbench-hermes-orchestration");
const {
  runWorkbenchPackBootstrapPipeline
} = require("./workbench-pack-bootstrap-pipeline");
const {
  createFrontchainBuildtimeAgent
} = require("./frontchain-buildtime-agent");
const {
  buildPackRuleWorkbenchViewModel
} = require("../modules/dkb/product/pack-rule-workbench-view-model");
const {
  sendJson,
  sendHtml,
  sendSseEvent,
  collectRequestBody
} = require("./http-utils");

function isHttpUrl(value) {
  return /^https?:\/\//iu.test(String(value || "").trim());
}

const WORKBENCH_UPLOAD_TEXT_EXTENSIONS = new Set([
  ".md",
  ".markdown",
  ".txt",
  ".json",
  ".csv",
  ".html",
  ".htm",
  ".xml",
  ".yaml",
  ".yml"
]);

const WORKBENCH_UPLOAD_TEXT_MIME_TYPES = new Set([
  "application/json",
  "application/xml",
  "application/yaml",
  "application/x-yaml"
]);
const WORKBENCH_SCOPE_MANIFEST_FILE_NAME = "tad.source-scope.json";
const REMOTE_SOURCE_CONNECTOR_TYPES = new Set([
  "database_record_batch",
  "feishu_message_attachment",
  "feishu_doc_link",
  "feishu_sheet_record",
  "dingtalk_message_attachment",
  "dingtalk_doc_link",
  "dingtalk_sheet_record"
]);

function normalizeSourceRootValue(sourceRoot) {
  if (Array.isArray(sourceRoot)) {
    return sourceRoot
      .map((item) => String(item || "").trim())
      .filter(Boolean);
  }
  return typeof sourceRoot === "string" ? sourceRoot.trim() : "";
}

function hasSourceRootValue(sourceRoot) {
  const normalized = normalizeSourceRootValue(sourceRoot);
  return Array.isArray(normalized) ? normalized.length > 0 : Boolean(normalized);
}

function normalizeWorkbenchAttachedDocuments(value) {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item) => (
    item
    && typeof item.name === "string"
    && item.name.trim()
    && typeof item.contentBase64 === "string"
    && item.contentBase64.trim()
  )).map((item) => ({
    name: item.name.trim(),
    type: typeof item.type === "string" ? item.type.trim() : "",
    contentBase64: item.contentBase64.trim()
  }));
}

function sanitizeUploadStem(value) {
  return String(value || "document")
    .replace(/[^\p{L}\p{N}_-]+/gu, "_")
    .replace(/^_+|_+$/gu, "") || "document";
}

function allocateMarkdownFileName(fileName, usedNames = new Set()) {
  const extension = path.extname(fileName || "");
  const stem = extension ? fileName.slice(0, -extension.length) : fileName;
  const safeStem = sanitizeUploadStem(stem);
  let candidate = `${safeStem}.md`;
  let counter = 2;
  while (usedNames.has(candidate)) {
    candidate = `${safeStem}_${counter}.md`;
    counter += 1;
  }
  usedNames.add(candidate);
  return candidate;
}

function allocateRawFileName(fileName, usedNames = new Set()) {
  const extension = path.extname(fileName || "");
  const stem = extension ? fileName.slice(0, -extension.length) : fileName;
  const safeStem = sanitizeUploadStem(stem);
  const safeExtension = extension ? extension.toLowerCase() : "";
  let candidate = `${safeStem}${safeExtension}`;
  let counter = 2;
  while (usedNames.has(candidate)) {
    candidate = `${safeStem}_${counter}${safeExtension}`;
    counter += 1;
  }
  usedNames.add(candidate);
  return candidate;
}

function isTextLikeWorkbenchUpload(document) {
  const extension = path.extname(document.name).toLowerCase();
  return WORKBENCH_UPLOAD_TEXT_EXTENSIONS.has(extension)
    || document.type.startsWith("text/")
    || WORKBENCH_UPLOAD_TEXT_MIME_TYPES.has(document.type);
}

function inferCodeFenceLanguage(fileName) {
  const extension = path.extname(fileName || "").toLowerCase();
  if (extension === ".json") {
    return "json";
  }
  if (extension === ".csv") {
    return "csv";
  }
  if (extension === ".html" || extension === ".htm") {
    return "html";
  }
  if (extension === ".xml") {
    return "xml";
  }
  if (extension === ".yaml" || extension === ".yml") {
    return "yaml";
  }
  if (extension === ".txt") {
    return "text";
  }
  return "";
}

function wrapTextUploadAsMarkdown(fileName, textContent, frontmatter = {}) {
  const extension = path.extname(fileName || "").toLowerCase();
  const frontmatterBlock = Object.keys(frontmatter || {}).length > 0
    ? `${buildLooseFrontmatter(frontmatter)}\n`
    : "";
  if (extension === ".md" || extension === ".markdown") {
    return `${frontmatterBlock}${textContent}`;
  }
  const title = path.basename(fileName || "uploaded_document", extension) || "uploaded_document";
  const language = inferCodeFenceLanguage(fileName);
  const fence = language ? `\`\`\`${language}` : "```";
  return [
    frontmatterBlock.trimEnd(),
    frontmatterBlock ? "" : null,
    `# ${title}`,
    "",
    `原始文件：${fileName}`,
    "",
    fence,
    textContent,
    "```",
    ""
  ].filter((item) => item !== null).join("\n");
}

function normalizeScopeManifestDocumentMap(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  const result = {};
  for (const [key, item] of Object.entries(value)) {
    if (!key || !item || typeof item !== "object" || Array.isArray(item)) {
      continue;
    }
    result[key] = { ...item };
  }
  return result;
}

function parseWorkbenchScopeManifest(documents = []) {
  const manifestDocument = documents.find((item) => item.name === WORKBENCH_SCOPE_MANIFEST_FILE_NAME);
  if (!manifestDocument) {
    return null;
  }

  const text = Buffer.from(manifestDocument.contentBase64, "base64").toString("utf8");
  const payload = JSON.parse(text);
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error("上传的 tad.source-scope.json 必须是对象。");
  }

  return {
    defaults: payload.defaults && typeof payload.defaults === "object" && !Array.isArray(payload.defaults)
      ? { ...payload.defaults }
      : {},
    documents: normalizeScopeManifestDocumentMap(payload.documents)
  };
}

function resolveWorkbenchDocumentFrontmatter(documentName, scopeManifest = null) {
  return {
    ...(scopeManifest?.defaults || {}),
    ...((scopeManifest?.documents || {})[documentName] || {})
  };
}

async function materializeWorkbenchAttachedDocuments(attachedDocuments) {
  const normalizedDocuments = normalizeWorkbenchAttachedDocuments(attachedDocuments);
  if (normalizedDocuments.length === 0) {
    return null;
  }

  const scopeManifest = parseWorkbenchScopeManifest(normalizedDocuments);
  const usableDocuments = normalizedDocuments.filter((item) => item.name !== WORKBENCH_SCOPE_MANIFEST_FILE_NAME);
  if (usableDocuments.length === 0) {
    throw new Error("上传资料中只有元数据，没有实际业务材料。");
  }

  const workspaceRoot = fs.mkdtempSync(path.join(os.tmpdir(), "tad-os-workbench-upload-"));
  const vaultRoot = path.join(workspaceRoot, "imported-vault");
  const notesRoot = path.join(vaultRoot, "notes");
  const rawRoot = path.join(workspaceRoot, "raw");
  fs.mkdirSync(notesRoot, { recursive: true });
  fs.mkdirSync(rawRoot, { recursive: true });

  const usedMarkdownNames = new Set();
  const usedRawNames = new Set();
  const unsupportedFiles = [];

  for (const document of usableDocuments) {
    const extension = path.extname(document.name).toLowerCase();
    const buffer = Buffer.from(document.contentBase64, "base64");
    const frontmatter = resolveWorkbenchDocumentFrontmatter(document.name, scopeManifest);
    if (extension === ".docx") {
      const rawFileName = allocateRawFileName(document.name, usedRawNames);
      const rawPath = path.join(rawRoot, rawFileName);
      fs.writeFileSync(rawPath, buffer);
      importDocxIntoVaultMarkdown({
        inputPath: rawPath,
        outputRoot: workspaceRoot,
        options: {
          title: path.basename(document.name, extension),
          markdownFileName: allocateMarkdownFileName(document.name, usedMarkdownNames),
          frontmatter
        }
      });
      continue;
    }

    if (extension === ".pdf") {
      const rawFileName = allocateRawFileName(document.name, usedRawNames);
      const rawPath = path.join(rawRoot, rawFileName);
      fs.writeFileSync(rawPath, buffer);
      await importPdfIntoVaultMarkdown({
        inputPath: rawPath,
        outputRoot: workspaceRoot,
        options: {
          title: path.basename(document.name, extension),
          markdownFileName: allocateMarkdownFileName(document.name, usedMarkdownNames),
          frontmatter
        }
      });
      continue;
    }

    if (!isTextLikeWorkbenchUpload(document)) {
      unsupportedFiles.push(document.name);
      continue;
    }

    const markdownPath = path.join(notesRoot, allocateMarkdownFileName(document.name, usedMarkdownNames));
    const textContent = buffer.toString("utf8");
    fs.writeFileSync(markdownPath, wrapTextUploadAsMarkdown(document.name, textContent, frontmatter), "utf8");
  }

  if (unsupportedFiles.length > 0) {
    throw new Error(`当前工作台上传暂只支持 md、txt、json、csv、html、xml、yml、yaml、docx、pdf 以及 tad.source-scope.json，暂不支持：${unsupportedFiles.join("、")}`);
  }

  return vaultRoot;
}

function resolveDkbSourceRoot(projectRoot, sourceRoot, connector = null) {
  const explicitConnectorType = connector?.connectorType || connector?.type || null;
  const raw = normalizeSourceRootValue(sourceRoot);
  if ((Array.isArray(raw) && raw.length === 0) || (!Array.isArray(raw) && !raw)) {
    throw new Error("sourceRoot 必须是非空字符串。");
  }
  if (explicitConnectorType && REMOTE_SOURCE_CONNECTOR_TYPES.has(explicitConnectorType)) {
    return raw;
  }
  const isWebpageConnector = explicitConnectorType === "webpage"
    || (Array.isArray(raw) ? raw.every(isHttpUrl) : isHttpUrl(raw));
  if (isWebpageConnector) {
    return raw;
  }

  const resolved = path.isAbsolute(raw)
    ? path.resolve(raw)
    : path.resolve(projectRoot, raw);
  const allowExternal = process.env.DKB_ALLOW_EXTERNAL_SOURCE_ROOTS === "1";
  const relativeToProject = path.relative(projectRoot, resolved);
  const insideProject = relativeToProject === "" || (!relativeToProject.startsWith("..") && !path.isAbsolute(relativeToProject));

  if (!allowExternal && !insideProject) {
    throw new Error("当前 DKB API 只允许读取项目目录内资料；如需读取外部 Obsidian 目录，请设置 DKB_ALLOW_EXTERNAL_SOURCE_ROOTS=1。");
  }
  if (!fs.existsSync(resolved)) {
    throw new Error(`sourceRoot 不存在：${resolved}`);
  }

  return resolved;
}

async function resolveWorkbenchSourceInput(projectRoot, payload = {}, options = {}) {
  if (hasSourceRootValue(payload.sourceRoot)) {
    return {
      sourceRoot: resolveDkbSourceRoot(projectRoot, payload.sourceRoot, payload.connector || null),
      connector: payload.connector || null
    };
  }

  const uploadedSourceRoot = await materializeWorkbenchAttachedDocuments(payload.attachedDocuments);
  if (uploadedSourceRoot) {
    return {
      sourceRoot: uploadedSourceRoot,
      connector: null
    };
  }

  if (options.required === false) {
    return {
      sourceRoot: null,
      connector: payload.connector || null
    };
  }

  throw new Error("请先提供本地资料，或填写资料目录 / 网页 URL。");
}

function createBuildtimeDependencies({
  projectRoot,
  dkbAgent = null,
  frontchainAgent = null,
  packRuleWorkbenchAdapters = null,
  tadNativeClient = null,
  hermesClient = null,
  connectorClients = null,
  connectorClientBindings = null,
  env = process.env,
  fetchFn = globalThis.fetch
} = {}) {
  if (!projectRoot) {
    throw new Error("createBuildtimeDependencies requires projectRoot");
  }

  const resolvedDkbAgent = dkbAgent || createKeplerDkbAgent({
    projectRoot,
    connectorClients: connectorClients || null,
    connectorClientBindings: connectorClientBindings || {},
    env,
    fetchFn
  });
  return {
    dkbAgent: resolvedDkbAgent,
    frontchainAgent: frontchainAgent || createFrontchainBuildtimeAgent({
      dkbAgent: resolvedDkbAgent
    }),
    packRuleWorkbenchAdapters: packRuleWorkbenchAdapters || null,
    tadNativeClient: tadNativeClient || createTadNativeClient({ projectRoot }),
    hermesClient: hermesClient || createHermesMvpClient({ projectRoot })
  };
}

function resolvePackRuleWorkbenchAdapters(dependencies) {
  if (dependencies.packRuleWorkbenchAdapters) {
    return dependencies.packRuleWorkbenchAdapters;
  }
  const {
    createSchoolSafetyV2PackRuleWorkbenchAdapters
  } = require("../packs/school-safety-v2/pack-rule-workbench-adapter");
  return createSchoolSafetyV2PackRuleWorkbenchAdapters();
}

function resolveOutputDir(projectRoot, outputDir) {
  return outputDir ? path.resolve(projectRoot, outputDir) : null;
}

function readHermesOrchestrationProgress(projectRoot, outputDir) {
  const resolvedOutputDir = resolveOutputDir(projectRoot, outputDir);
  if (!resolvedOutputDir) {
    throw new Error("missing_output_dir");
  }
  const progressArtifactPath = path.join(resolvedOutputDir, "hermes-orchestration-progress.json");
  if (!fs.existsSync(progressArtifactPath)) {
    const error = new Error("orchestration_progress_not_found");
    error.statusCode = 404;
    throw error;
  }
  return {
    progressArtifactPath,
    progress: JSON.parse(fs.readFileSync(progressArtifactPath, "utf8"))
  };
}

async function buildKnowledgeChainInput(projectRoot, payload = {}) {
  const sourceInput = await resolveWorkbenchSourceInput(projectRoot, payload);
  return {
    sourceRoot: sourceInput.sourceRoot,
    connector: sourceInput.connector,
    registryRoot: payload.registryRoot ? path.resolve(projectRoot, payload.registryRoot) : null,
    sourceOptions: payload.sourceOptions || {},
    chunkStrategy: payload.chunkStrategy || {},
    outputDir: resolveOutputDir(projectRoot, payload.outputDir)
  };
}

function buildEmbeddingInput(payload = {}, enabledWhenMissing) {
  const embedding = payload.embedding && typeof payload.embedding === "object" && !Array.isArray(payload.embedding)
    ? payload.embedding
    : {};
  const batchSize = Number(embedding.batchSize);
  return {
    enabled: embedding.enabled ?? enabledWhenMissing,
    batchSize: Number.isFinite(batchSize) && batchSize > 0 ? batchSize : null,
    config: embedding.config && typeof embedding.config === "object" && !Array.isArray(embedding.config)
      ? embedding.config
      : {}
  };
}

function isAsyncOrchestrationRequest(payload = {}) {
  return payload.async === true || payload.detached === true || payload.background === true;
}

function buildOrchestrationAsyncStartResponse(outputDir) {
  const normalizedOutputDir = String(outputDir || "");
  const encodedOutputDir = encodeURIComponent(normalizedOutputDir);
  return {
    schemaVersion: "tad_os_workbench_hermes_orchestration_async_start_v1",
    ok: true,
    accepted: true,
    outputDir: normalizedOutputDir,
    progressArtifactPath: normalizedOutputDir ? path.join(normalizedOutputDir, "hermes-orchestration-progress.json") : "",
    progressEndpoint: `/api/v0/agent-harness/hermes/orchestration-progress?outputDir=${encodedOutputDir}`,
    traceEndpoint: `/api/v0/agent-harness/hermes/orchestration-trace?outputDir=${encodedOutputDir}`,
    resumeEndpoint: "/api/v0/agent-harness/hermes/resume-pack-orchestration"
  };
}

async function handleBuildtimeRoute({
  request,
  response,
  requestUrl,
  projectRoot,
  dependencies
}) {
  const pathname = requestUrl.pathname;

  if (request.method === "GET" && pathname === "/workbench") {
    sendHtml(response, 200, renderWorkbenchHomeShell({
      initialOverview: buildWorkbenchOverview({
        projectRoot
      })
    }));
    return true;
  }

  if (request.method === "GET" && pathname === "/api/v0/workbench/overview") {
    sendJson(response, 200, buildWorkbenchOverview({
      projectRoot
    }));
    return true;
  }

  if (request.method === "GET" && pathname === "/api/v0/agent-harness/hermes/state") {
    try {
      const health = await dependencies.hermesClient.getHealth();
      sendJson(response, 200, {
        schemaVersion: "tad_os_workbench_hermes_state_v1",
        ok: true,
        health,
        client: typeof dependencies.hermesClient.getConfig === "function"
          ? dependencies.hermesClient.getConfig()
          : null
      });
    } catch (error) {
      sendJson(response, error.statusCode || 502, {
        error: "hermes_state_unavailable",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "GET" && pathname === "/api/v0/agent-harness/tad-native/state") {
    try {
      const health = await dependencies.tadNativeClient.getHealth();
      sendJson(response, 200, {
        schemaVersion: "tad_os_workbench_tad_native_state_v1",
        ok: true,
        health,
        client: typeof dependencies.tadNativeClient.getConfig === "function"
          ? dependencies.tadNativeClient.getConfig()
          : null
      });
    } catch (error) {
      sendJson(response, error.statusCode || 502, {
        error: "tad_native_state_unavailable",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "GET" && pathname === "/api/v0/agent-harness/hermes/orchestration-progress") {
    try {
      const result = readHermesOrchestrationProgress(
        projectRoot,
        requestUrl.searchParams.get("outputDir")
      );
      sendJson(response, 200, {
        schemaVersion: "tad_os_workbench_hermes_orchestration_progress_read_v1",
        ok: true,
        progressArtifactPath: result.progressArtifactPath,
        progress: result.progress
      });
    } catch (error) {
      sendJson(response, error.statusCode || 400, {
        error: "workbench_hermes_orchestration_progress_unavailable",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/agent-harness/hermes/run-workbench-task") {
    try {
      const payload = await collectRequestBody(request);
      const taskExecution = buildWorkbenchTaskExecution(payload);
      const agentHarnessAdapter = createAgentHarnessAdapter({
        harnessKind: resolveAgentHarnessKind(payload.executionHarnessKind || payload.agentHarness?.kind),
        tadNativeClient: dependencies.tadNativeClient,
        hermesClient: dependencies.hermesClient
      });
      const adapterRunResult = await agentHarnessAdapter.runTask(taskExecution);
      const executionResult = buildAgentTaskExecutionResult({
        taskExecution,
        adapterRunResult
      });
      assertTrustedModelOutput(executionResult);
      sendJson(response, 200, buildWorkbenchAgentTaskResult(executionResult));
    } catch (error) {
      const statusCode = error.statusCode || (
        error.message === "missing_model_api_key" ? 503 : 400
      );
      sendJson(response, statusCode, {
        error: "workbench_hermes_task_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/agent-harness/hermes/run-pack-orchestration") {
    try {
      const rawPayload = await collectRequestBody(request);
      const payload = {
        ...rawPayload,
        embedding: buildEmbeddingInput(rawPayload, false)
      };
      const sourceInput = await resolveWorkbenchSourceInput(projectRoot, payload);
      const orchestrationInput = {
        dkbAgent: dependencies.dkbAgent,
        frontchainAgent: dependencies.frontchainAgent,
        tadNativeClient: dependencies.tadNativeClient,
        hermesClient: dependencies.hermesClient,
        payload: {
          ...payload,
          sourceRoot: sourceInput.sourceRoot,
          connector: sourceInput.connector
        }
      };
      if (isAsyncOrchestrationRequest(rawPayload)) {
        if (!orchestrationInput.payload.outputDir) {
          throw new Error("missing_output_dir_for_async_orchestration");
        }
        void runWorkbenchHermesPackOrchestration(orchestrationInput).catch(() => {});
        sendJson(response, 202, buildOrchestrationAsyncStartResponse(orchestrationInput.payload.outputDir));
        return true;
      }
      const result = await runWorkbenchHermesPackOrchestration(orchestrationInput);
      sendJson(response, 200, result);
    } catch (error) {
      const statusCode = error.statusCode || (
        error.message === "missing_model_api_key" ? 503 : 400
      );
      sendJson(response, statusCode, {
        error: "workbench_hermes_pack_orchestration_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/agent-harness/hermes/resume-pack-orchestration") {
    try {
      const payload = await collectRequestBody(request);
      const resumeInput = {
        dkbAgent: dependencies.dkbAgent,
        frontchainAgent: dependencies.frontchainAgent,
        tadNativeClient: dependencies.tadNativeClient,
        hermesClient: dependencies.hermesClient,
        payload: {
          ...payload,
          outputDir: resolveOutputDir(projectRoot, payload.outputDir)
        }
      };
      if (isAsyncOrchestrationRequest(payload)) {
        if (!resumeInput.payload.outputDir) {
          throw new Error("missing_output_dir_for_async_orchestration");
        }
        void resumeWorkbenchHermesPackOrchestration(resumeInput).catch(() => {});
        sendJson(response, 202, buildOrchestrationAsyncStartResponse(resumeInput.payload.outputDir));
        return true;
      }
      const result = await resumeWorkbenchHermesPackOrchestration(resumeInput);
      sendJson(response, 200, result);
    } catch (error) {
      const statusCode = error.statusCode || (
        error.message === "missing_model_api_key" ? 503 : 400
      );
      sendJson(response, statusCode, {
        error: "workbench_hermes_pack_orchestration_resume_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/workbench/pack-bootstrap-pipeline") {
    try {
      const payload = await collectRequestBody(request);
      const knowledgeChainInput = await buildKnowledgeChainInput(projectRoot, payload);
      const result = await runWorkbenchPackBootstrapPipeline({
        dkbAgent: dependencies.dkbAgent,
        frontchainAgent: dependencies.frontchainAgent,
        tadNativeClient: dependencies.tadNativeClient,
        hermesClient: dependencies.hermesClient,
        payload: {
          ...knowledgeChainInput,
          executionHarnessKind: payload.executionHarnessKind || null,
          agentHarness: payload.agentHarness || null,
          businessGoal: payload.businessGoal || "",
          businessConstraints: payload.businessConstraints || "",
          extraInstructions: payload.extraInstructions || "",
          llmBinding: payload.llmBinding || null,
          llmStrategy: payload.llmStrategy || null,
          sourceMode: payload.sourceMode || null,
          blueprintDirectives: payload.blueprintDirectives || {},
          runHermes: payload.runHermes !== false,
          batchId: payload.batchId || null,
          topK: payload.topK || null
        }
      });

      sendJson(response, 200, {
        ...result,
        candidatePool: result.stageResults.candidate,
        businessKnowledgeBase: result.stageResults.knowledgeBase,
        semanticGrading: result.stageResults.semantic,
        packPatch: result.stageResults.patch,
        blueprintCandidate: result.stageResults.blueprint?.blueprintCandidate || null,
        assetGraphCandidate: result.stageResults.assetGraph?.assetGraphCandidate || null,
        assetBundleCandidate: result.stageResults.assetBundle?.assetBundleCandidate || null,
        agentTaskResult: result.stageResults.agentHarness || null,
        finalResponseJson: result.stageResults.agentHarness?.finalResponseJson || null
      });
    } catch (error) {
      const statusCode = error.statusCode || (
        error.message === "missing_model_api_key" ? 503 : 400
      );
      sendJson(response, statusCode, {
        error: "workbench_pack_bootstrap_pipeline_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "GET" && pathname === "/governance-workbench") {
    sendHtml(response, 200, renderGovernanceReviewWorkbenchShell());
    return true;
  }

  if (request.method === "GET" && pathname === "/pack-rule-workbench") {
    sendHtml(response, 200, renderPackRuleWorkbenchShell({
      initialViewModel: buildPackRuleWorkbenchViewModel({
        adapters: resolvePackRuleWorkbenchAdapters(dependencies)
      })
    }));
    return true;
  }

  if (request.method === "GET" && pathname === "/agent-trace") {
    sendHtml(response, 200, renderWorkbenchAgentTraceShell({
      initialOutputDir: requestUrl.searchParams.get("outputDir") || ""
    }));
    return true;
  }

  if (request.method === "GET" && pathname === "/api/v0/pack-rules/workbench/boot.js") {
    const bootPayload = buildPackRuleWorkbenchViewModel({
      adapters: resolvePackRuleWorkbenchAdapters(dependencies)
    });
    const script = `window.__PACK_RULE_WORKBENCH_BOOT__ = ${JSON.stringify(bootPayload)
      .replace(/</g, "\\u003c")
      .replace(/>/g, "\\u003e")
      .replace(/&/g, "\\u0026")
      .replace(/\u2028/g, "\\u2028")
      .replace(/\u2029/g, "\\u2029")};`;
    response.writeHead(200, {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-store"
    });
    response.end(script);
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/pack-rules/workbench/view-model") {
    try {
      const payload = await collectRequestBody(request);
      sendJson(response, 200, buildPackRuleWorkbenchViewModel({
        targetPackRef: payload.targetPackRef || null,
        selection: payload.selection || {},
        adapters: resolvePackRuleWorkbenchAdapters(dependencies)
      }));
    } catch (error) {
      sendJson(response, 400, {
        error: "pack_rule_workbench_view_model_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/pack-rules/workbench/preview") {
    try {
      const payload = await collectRequestBody(request);
      sendJson(response, 200, buildPackRuleWorkbenchViewModel({
        targetPackRef: payload.targetPackRef || null,
        selection: payload.selection || {},
        ruleDraft: payload.ruleDraft || {},
        adapters: resolvePackRuleWorkbenchAdapters(dependencies)
      }));
    } catch (error) {
      sendJson(response, 400, {
        error: "pack_rule_workbench_preview_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "GET" && pathname === "/api/v0/agent-harness/hermes/orchestration-trace") {
    try {
      const outputDir = requestUrl.searchParams.get("outputDir") || "";
      sendJson(response, 200, await loadWorkbenchHermesOrchestrationTrace(outputDir));
    } catch (error) {
      const statusCode = String(error.message || "").startsWith("missing_") ? 404 : 400;
      sendJson(response, statusCode, {
        error: "workbench_hermes_orchestration_trace_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "GET" && pathname === "/api/v0/agent-harness/hermes/orchestration-trace/events") {
    response.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive"
    });

    const outputDir = requestUrl.searchParams.get("outputDir") || "";
    const intervalMs = Math.max(
      800,
      Number(requestUrl.searchParams.get("intervalMs") || 1200)
    );
    let closed = false;
    let lastSignature = null;

    async function emitTraceSnapshot() {
      if (closed) {
        return;
      }
      try {
        const trace = await loadWorkbenchHermesOrchestrationTrace(outputDir);
        const signature = JSON.stringify({
          status: trace.traceSummary?.status || null,
          currentStageId: trace.traceSummary?.currentStageId || null,
          failedStageId: trace.traceSummary?.failedStageId || null,
          completedStageCount: trace.traceSummary?.completedStageCount || 0,
          eventCount: trace.traceSummary?.eventCount || 0,
          totalDurationMs: trace.traceSummary?.totalDurationMs || 0
        });
        if (signature !== lastSignature) {
          lastSignature = signature;
          sendSseEvent(response, "trace", trace);
        } else {
          sendSseEvent(response, "heartbeat", {
            generatedAt: new Date().toISOString(),
            signature: lastSignature
          });
        }
      } catch (error) {
        sendSseEvent(response, "error", {
          error: "workbench_hermes_orchestration_trace_stream_failed",
          message: error.message
        });
      }
    }

    await emitTraceSnapshot();
    const timer = setInterval(emitTraceSnapshot, intervalMs);
    request.on("close", () => {
      closed = true;
      clearInterval(timer);
    });
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dkb/ingest") {
    try {
      const payload = await collectRequestBody(request);
      const knowledgeChainInput = await buildKnowledgeChainInput(projectRoot, payload);
      const result = await dependencies.dkbAgent.runBuildTimeKnowledgeChain({
        ...knowledgeChainInput,
        embedding: buildEmbeddingInput(payload, false)
      });

      sendJson(response, 200, {
        agent: result.agent,
        boundaryAnswers: result.boundaryAnswers,
        dataFlow: result.dataFlow,
        connectorOutput: result.connectorOutput || null,
        batchId: result.batchId,
        registryRoot: result.registryRoot,
        sourceRegistry: {
          schemaVersion: result.sourceRegistry?.schemaVersion || null,
          entryCount: result.sourceRegistry?.entryCount || 0
        },
        documentCount: result.documents.length,
        chunkCount: result.chunks.length,
        indexModes: result.index.modes,
        embedding: result.index.embedding
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "dkb_ingest_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dkb/import-external") {
    try {
      const payload = await collectRequestBody(request);
      const knowledgeChainInput = await buildKnowledgeChainInput(projectRoot, payload);
      const result = await dependencies.dkbAgent.runBuildTimeKnowledgeChain(
        knowledgeChainInput
      );

      sendJson(response, 200, {
        agent: result.agent,
        boundaryAnswers: result.boundaryAnswers,
        connectorOutput: result.connectorOutput || null,
        batchId: result.batchId,
        registryRoot: result.registryRoot,
        sourceRegistry: {
          schemaVersion: result.sourceRegistry?.schemaVersion || null,
          entryCount: result.sourceRegistry?.entryCount || 0
        },
        documentCount: result.documents.length,
        chunkCount: result.chunks.length
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "dkb_import_external_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dkb/source-candidate-pool") {
    try {
      const payload = await collectRequestBody(request);
      const knowledgeChainInput = await buildKnowledgeChainInput(projectRoot, payload);
      const result = await dependencies.dkbAgent.buildDkbSourceCandidatePool(
        knowledgeChainInput
      );

      sendJson(response, 200, {
        candidatePool: result.candidatePool,
        sourceSummary: result.sourceSummary,
        candidateSummary: result.candidateSummary,
        reviewRequiredCount: result.reviewRequiredCount,
        pdeInputPreview: result.pdeInputPreview,
        diagnostics: result.diagnostics
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "dkb_source_candidate_pool_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dkb/source-scope-suggestion") {
    try {
      const payload = await collectRequestBody(request);
      const sourceInput = await resolveWorkbenchSourceInput(projectRoot, payload);
      const result = await dependencies.dkbAgent.buildDkbSourceScopeSuggestion({
        sourceRoot: sourceInput.sourceRoot,
        connector: sourceInput.connector,
        registryRoot: payload.registryRoot ? path.resolve(projectRoot, payload.registryRoot) : null,
        sourceOptions: payload.sourceOptions || {},
        chunkStrategy: payload.chunkStrategy || {},
        outputDir: resolveOutputDir(projectRoot, payload.outputDir),
        batchId: payload.batchId || null,
        attachedDocuments: normalizeWorkbenchAttachedDocuments(payload.attachedDocuments)
      });

      sendJson(response, 200, result);
    } catch (error) {
      sendJson(response, 400, {
        error: "dkb_source_scope_suggestion_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dkb/business-knowledge-base") {
    try {
      const payload = await collectRequestBody(request);
      const sourceInput = payload.candidatePool
        ? { sourceRoot: null, connector: payload.connector || null }
        : await resolveWorkbenchSourceInput(projectRoot, payload);
      const result = await dependencies.dkbAgent.buildDkbBusinessKnowledgeBase({
        candidatePool: payload.candidatePool || null,
        semanticGrading: payload.semanticGrading || null,
        sourceRoot: sourceInput.sourceRoot,
        connector: sourceInput.connector,
        registryRoot: payload.registryRoot ? path.resolve(projectRoot, payload.registryRoot) : null,
        sourceOptions: payload.sourceOptions || {},
        chunkStrategy: payload.chunkStrategy || {},
        outputDir: resolveOutputDir(projectRoot, payload.outputDir)
      });

      sendJson(response, 200, {
        knowledgeBase: result.knowledgeBase,
        knowledgeScope: result.knowledgeScope,
        sourceCatalog: result.sourceCatalog,
        knowledgeCollectionsSummary: result.knowledgeCollectionsSummary,
        governanceQueue: result.governanceQueue,
        isolationBoundary: result.isolationBoundary,
        nextActions: result.nextActions,
        diagnostics: result.diagnostics
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "dkb_business_knowledge_base_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dkb/maturity-baseline") {
    try {
      const payload = await collectRequestBody(request);
      const sourceInput = await resolveWorkbenchSourceInput(projectRoot, payload);
      const result = await dependencies.dkbAgent.buildDkbMaturityBaseline({
        sourceRoot: sourceInput.sourceRoot,
        connector: sourceInput.connector,
        registryRoot: payload.registryRoot ? path.resolve(projectRoot, payload.registryRoot) : null,
        sourceOptions: payload.sourceOptions || {},
        chunkStrategy: payload.chunkStrategy || {},
        outputDir: resolveOutputDir(projectRoot, payload.outputDir),
        batchId: payload.batchId || null,
        query: payload.query || null,
        filters: payload.filters || {},
        topK: payload.topK || 5,
        embedding: payload.embedding || {},
        packCandidate: payload.packCandidate || null,
        failureCases: payload.failureCases || []
      });

      sendJson(response, 200, {
        baseline: result.baseline,
        summary: result.summary,
        capabilityStatus: result.capabilityStatus,
        maturityGaps: result.maturityGaps,
        nextBuildPhases: result.nextBuildPhases
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "dkb_maturity_baseline_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dkb/evidence-writeback") {
    try {
      const payload = await collectRequestBody(request);
      const sourceInput = await resolveWorkbenchSourceInput(projectRoot, payload, { required: false });
      const result = await dependencies.dkbAgent.buildDkbEvidenceWriteback({
        knowledgeBase: payload.knowledgeBase || null,
        semanticGrading: payload.semanticGrading || null,
        evidenceTaskResult: payload.evidenceTaskResult || null,
        sourceRoot: sourceInput.sourceRoot,
        connector: sourceInput.connector,
        registryRoot: payload.registryRoot ? path.resolve(projectRoot, payload.registryRoot) : null,
        sourceOptions: payload.sourceOptions || {},
        chunkStrategy: payload.chunkStrategy || {},
        outputDir: resolveOutputDir(projectRoot, payload.outputDir),
        batchId: payload.batchId || null
      });

      sendJson(response, 200, {
        evidenceWriteback: result.evidenceWriteback,
        registry: result.registry,
        writebackSummary: result.writebackSummary
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "dkb_evidence_writeback_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/pde/semantic-grading") {
    try {
      const payload = await collectRequestBody(request);
      const sourceInput = payload.candidatePool
        ? { sourceRoot: null, connector: payload.connector || null }
        : await resolveWorkbenchSourceInput(projectRoot, payload);
      const result = await dependencies.frontchainAgent.buildPdeSemanticGrading({
        candidatePool: payload.candidatePool || null,
        sourceRoot: sourceInput.sourceRoot,
        connector: sourceInput.connector,
        registryRoot: payload.registryRoot ? path.resolve(projectRoot, payload.registryRoot) : null,
        semanticAdvisories: payload.semanticAdvisories || null,
        sourceOptions: payload.sourceOptions || {},
        chunkStrategy: payload.chunkStrategy || {},
        outputDir: resolveOutputDir(projectRoot, payload.outputDir)
      });

      sendJson(response, 200, {
        semanticGrading: result.semanticGrading,
        gradingSummary: result.gradingSummary,
        humanReviewQueue: result.humanReviewQueue,
        conflictFindings: result.conflictFindings,
        evidenceGaps: result.evidenceGaps,
        boundaryQuestions: result.boundaryQuestions,
        dpfReadiness: result.dpfReadiness,
        diagnostics: result.diagnostics
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "pde_semantic_grading_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/pde/build-strategy-draft") {
    try {
      const payload = await collectRequestBody(request);
      const sourceInput = payload.semanticGrading || payload.candidatePool
        ? { sourceRoot: null, connector: payload.connector || null }
        : await resolveWorkbenchSourceInput(projectRoot, payload);
      const result = await dependencies.frontchainAgent.buildPdeBuildStrategyDraft({
        semanticGrading: payload.semanticGrading || null,
        candidatePool: payload.candidatePool || null,
        sourceRoot: sourceInput.sourceRoot,
        connector: sourceInput.connector,
        registryRoot: payload.registryRoot ? path.resolve(projectRoot, payload.registryRoot) : null,
        semanticAdvisories: payload.semanticAdvisories || null,
        sourceOptions: payload.sourceOptions || {},
        chunkStrategy: payload.chunkStrategy || {},
        outputDir: resolveOutputDir(projectRoot, payload.outputDir)
      });

      sendJson(response, 200, {
        buildStrategyDraft: result.buildStrategyDraft,
        strategySummary: result.strategySummary,
        candidateDecisions: result.candidateDecisions,
        compilationStrategy: result.compilationStrategy,
        diagnostics: result.diagnostics
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "pde_build_strategy_draft_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dpf/pack-patch-candidate") {
    try {
      const payload = await collectRequestBody(request);
      const sourceInput = payload.buildStrategyDraft || payload.semanticGrading || payload.candidatePool
        ? { sourceRoot: null, connector: payload.connector || null }
        : await resolveWorkbenchSourceInput(projectRoot, payload);
      const result = await dependencies.frontchainAgent.buildDpfPackPatchCandidate({
        buildStrategyDraft: payload.buildStrategyDraft || null,
        semanticGrading: payload.semanticGrading || null,
        candidatePool: payload.candidatePool || null,
        sourceRoot: sourceInput.sourceRoot,
        connector: sourceInput.connector,
        registryRoot: payload.registryRoot ? path.resolve(projectRoot, payload.registryRoot) : null,
        semanticAdvisories: payload.semanticAdvisories || null,
        sourceOptions: payload.sourceOptions || {},
        chunkStrategy: payload.chunkStrategy || {},
        outputDir: resolveOutputDir(projectRoot, payload.outputDir)
      });

      sendJson(response, 200, {
        patchCandidate: result.patchCandidate,
        patchCandidateSummary: result.patchCandidateSummary,
        candidateChanges: result.candidateChanges,
        targetPackAreaSuggestions: result.targetPackAreaSuggestions,
        diagnostics: result.diagnostics
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "dpf_pack_patch_candidate_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dpa/pack-blueprint-candidate") {
    try {
      const payload = await collectRequestBody(request);
      const sourceInput = payload.patchCandidate || payload.buildStrategyDraft || payload.semanticGrading || payload.candidatePool
        ? { sourceRoot: null, connector: payload.connector || null }
        : await resolveWorkbenchSourceInput(projectRoot, payload);
      const result = await dependencies.frontchainAgent.buildDpaPackBlueprintCandidate({
        patchCandidate: payload.patchCandidate || null,
        buildStrategyDraft: payload.buildStrategyDraft || null,
        semanticGrading: payload.semanticGrading || null,
        semanticAdvisories: payload.semanticAdvisories || null,
        candidatePool: payload.candidatePool || null,
        sourceRoot: sourceInput.sourceRoot,
        connector: sourceInput.connector,
        registryRoot: payload.registryRoot ? path.resolve(projectRoot, payload.registryRoot) : null,
        sourceOptions: payload.sourceOptions || {},
        chunkStrategy: payload.chunkStrategy || {},
        outputDir: resolveOutputDir(projectRoot, payload.outputDir),
        blueprintDirectives: payload.blueprintDirectives || {}
      });

      sendJson(response, 200, {
        directiveCandidate: result.directiveCandidate,
        blueprintCandidate: result.blueprintCandidate,
        blueprintDirectives: result.blueprintDirectives,
        compilationGate: result.compilationGate,
        blueprintSummary: result.blueprintSummary,
        assetFamilies: result.assetFamilies,
        deliverySurfaces: result.deliverySurfaces,
        bindingSlots: result.bindingSlots,
        bindingRegistrySnapshot: result.bindingRegistrySnapshot,
        governanceGates: result.governanceGates,
        diagnostics: result.diagnostics
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "dpa_pack_blueprint_candidate_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dpa/blueprint-directives-candidate") {
    try {
      const payload = await collectRequestBody(request);
      const sourceInput = payload.patchCandidate || payload.buildStrategyDraft || payload.semanticGrading || payload.candidatePool
        ? { sourceRoot: null, connector: payload.connector || null }
        : await resolveWorkbenchSourceInput(projectRoot, payload);
      const result = await dependencies.frontchainAgent.buildDpaBlueprintDirectivesCandidate({
        patchCandidate: payload.patchCandidate || null,
        buildStrategyDraft: payload.buildStrategyDraft || null,
        semanticGrading: payload.semanticGrading || null,
        candidatePool: payload.candidatePool || null,
        sourceRoot: sourceInput.sourceRoot,
        connector: sourceInput.connector,
        registryRoot: payload.registryRoot ? path.resolve(projectRoot, payload.registryRoot) : null,
        sourceOptions: payload.sourceOptions || {},
        chunkStrategy: payload.chunkStrategy || {},
        outputDir: resolveOutputDir(projectRoot, payload.outputDir)
      });

      sendJson(response, 200, {
        directiveCandidate: result.directiveCandidate,
        suggestedDirectives: result.suggestedDirectives,
        hintCollections: result.hintCollections,
        diagnostics: result.diagnostics
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "dpa_blueprint_directives_candidate_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dpa/pack-asset-graph-candidate") {
    try {
      const payload = await collectRequestBody(request);
      const sourceInput = payload.blueprintCandidate || payload.patchCandidate || payload.buildStrategyDraft || payload.semanticGrading || payload.candidatePool
        ? { sourceRoot: null, connector: payload.connector || null }
        : await resolveWorkbenchSourceInput(projectRoot, payload);
      const result = await dependencies.frontchainAgent.buildDpaPackAssetGraphCandidate({
        blueprintCandidate: payload.blueprintCandidate || null,
        patchCandidate: payload.patchCandidate || null,
        buildStrategyDraft: payload.buildStrategyDraft || null,
        semanticGrading: payload.semanticGrading || null,
        semanticAdvisories: payload.semanticAdvisories || null,
        candidatePool: payload.candidatePool || null,
        sourceRoot: sourceInput.sourceRoot,
        connector: sourceInput.connector,
        registryRoot: payload.registryRoot ? path.resolve(projectRoot, payload.registryRoot) : null,
        sourceOptions: payload.sourceOptions || {},
        chunkStrategy: payload.chunkStrategy || {},
        outputDir: resolveOutputDir(projectRoot, payload.outputDir),
        blueprintDirectives: payload.blueprintDirectives || {}
      });

      sendJson(response, 200, {
        assetGraphCandidate: result.assetGraphCandidate,
        graphSummary: result.graphSummary,
        nodes: result.nodes,
        edges: result.edges,
        diagnostics: result.diagnostics
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "dpa_pack_asset_graph_candidate_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dpa/pack-asset-bundle-candidate") {
    try {
      const payload = await collectRequestBody(request);
      const sourceInput = payload.assetGraphCandidate || payload.blueprintCandidate || payload.patchCandidate || payload.buildStrategyDraft || payload.semanticGrading || payload.candidatePool
        ? { sourceRoot: null, connector: payload.connector || null }
        : await resolveWorkbenchSourceInput(projectRoot, payload);
      const result = await dependencies.frontchainAgent.buildDpaPackAssetBundleCandidate({
        assetGraphCandidate: payload.assetGraphCandidate || null,
        blueprintCandidate: payload.blueprintCandidate || null,
        patchCandidate: payload.patchCandidate || null,
        buildStrategyDraft: payload.buildStrategyDraft || null,
        semanticGrading: payload.semanticGrading || null,
        semanticAdvisories: payload.semanticAdvisories || null,
        candidatePool: payload.candidatePool || null,
        sourceRoot: sourceInput.sourceRoot,
        connector: sourceInput.connector,
        registryRoot: payload.registryRoot ? path.resolve(projectRoot, payload.registryRoot) : null,
        sourceOptions: payload.sourceOptions || {},
        chunkStrategy: payload.chunkStrategy || {},
        outputDir: resolveOutputDir(projectRoot, payload.outputDir),
        blueprintDirectives: payload.blueprintDirectives || {}
      });

      sendJson(response, 200, {
        assetBundleCandidate: result.assetBundleCandidate,
        bundleSummary: result.bundleSummary,
        diagnostics: result.diagnostics
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "dpa_pack_asset_bundle_candidate_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dpa/formal-pack-descriptor-bundle") {
    try {
      const payload = await collectRequestBody(request);
      const result = await dependencies.frontchainAgent.buildDpaFormalPackDescriptorBundle({
        packId: payload.packId || null,
        formalPackDescriptor: payload.formalPackDescriptor || null,
        assetBundleCandidate: payload.assetBundleCandidate || null,
        runtimeAssetRefs: payload.runtimeAssetRefs || null,
        packLabel: payload.packLabel || null,
        domainKey: payload.domainKey || null,
        version: payload.version || null,
        status: payload.status || null,
        nodeBindings: payload.nodeBindings || null,
        packExtensions: payload.packExtensions || null,
        capabilityRegistry: payload.capabilityRegistry || null,
        capabilities: payload.capabilities || null,
        outputDir: resolveOutputDir(projectRoot, payload.outputDir)
      });

      sendJson(response, 200, {
        descriptorBundle: result.descriptorBundle,
        runtimeBindingSummary: result.runtimeBindingSummary
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "dpa_formal_pack_descriptor_bundle_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dpa/formal-pack-registry-index") {
    try {
      const payload = await collectRequestBody(request);
      const result = await dependencies.frontchainAgent.buildDpaFormalPackRegistryIndex({
        descriptors: payload.descriptors || [],
        outputDir: resolveOutputDir(projectRoot, payload.outputDir)
      });

      sendJson(response, 200, {
        registryIndex: result.registryIndex
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "dpa_formal_pack_registry_index_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dpf/pack-review-evaluation") {
    try {
      const payload = await collectRequestBody(request);
      const sourceInput = payload.reviewEvaluation || payload.patchCandidate || payload.buildStrategyDraft || payload.semanticGrading || payload.candidatePool
        ? { sourceRoot: null, connector: payload.connector || null }
        : await resolveWorkbenchSourceInput(projectRoot, payload);
      const result = await dependencies.frontchainAgent.buildPackReviewEvaluation({
        reviewEvaluation: payload.reviewEvaluation || null,
        patchCandidate: payload.patchCandidate || null,
        buildStrategyDraft: payload.buildStrategyDraft || null,
        semanticGrading: payload.semanticGrading || null,
        candidatePool: payload.candidatePool || null,
        sourceRoot: sourceInput.sourceRoot,
        connector: sourceInput.connector,
        registryRoot: payload.registryRoot ? path.resolve(projectRoot, payload.registryRoot) : null,
        sourceOptions: payload.sourceOptions || {},
        chunkStrategy: payload.chunkStrategy || {},
        outputDir: resolveOutputDir(projectRoot, payload.outputDir)
      });

      sendJson(response, 200, {
        reviewEvaluation: result.reviewEvaluation,
        reviewSummary: result.reviewSummary,
        reviewDecision: result.reviewDecision,
        approvalQueue: result.approvalQueue,
        evidenceReviewItems: result.evidenceReviewItems,
        boundaryReviewItems: result.boundaryReviewItems,
        conflictReviewItems: result.conflictReviewItems,
        blockedReleaseItems: result.blockedReleaseItems,
        evaluationSamples: result.evaluationSamples,
        publishReadiness: result.publishReadiness,
        diagnostics: result.diagnostics
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "dpf_pack_review_evaluation_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dpf/pack-review-workbench-view-model") {
    try {
      const payload = await collectRequestBody(request);
      const sourceInput = payload.reviewEvaluation || payload.patchCandidate || payload.buildStrategyDraft || payload.semanticGrading || payload.candidatePool
        ? { sourceRoot: null, connector: payload.connector || null }
        : await resolveWorkbenchSourceInput(projectRoot, payload);
      const result = await dependencies.frontchainAgent.buildPackReviewWorkbenchViewModel({
        reviewEvaluation: payload.reviewEvaluation || null,
        patchCandidate: payload.patchCandidate || null,
        buildStrategyDraft: payload.buildStrategyDraft || null,
        semanticGrading: payload.semanticGrading || null,
        candidatePool: payload.candidatePool || null,
        sourceRoot: sourceInput.sourceRoot,
        connector: sourceInput.connector,
        registryRoot: payload.registryRoot ? path.resolve(projectRoot, payload.registryRoot) : null,
        sourceOptions: payload.sourceOptions || {},
        chunkStrategy: payload.chunkStrategy || {},
        outputDir: resolveOutputDir(projectRoot, payload.outputDir)
      });

      sendJson(response, 200, {
        viewModel: result.viewModel,
        headline: result.headline,
        actionGroups: result.actionGroups,
        priorityQueue: result.priorityQueue,
        reviewSections: result.reviewSections,
        publishReadinessCard: result.publishReadinessCard,
        evaluationPlanCard: result.evaluationPlanCard,
        riskCard: result.riskCard,
        trustLayerCard: result.trustLayerCard,
        draftContractEvolutionCard: result.draftContractEvolutionCard,
        technicalDiagnostics: result.technicalDiagnostics
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "dpf_pack_review_workbench_view_model_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dkb/retrieve") {
    try {
      const payload = await collectRequestBody(request);
      const knowledgeChainInput = await buildKnowledgeChainInput(projectRoot, payload);
      const result = await dependencies.dkbAgent.runBuildTimeKnowledgeChain({
        ...knowledgeChainInput,
        embedding: buildEmbeddingInput(payload, true),
        query: payload.query,
        filters: payload.filters || {},
        topK: payload.topK || 5
      });

      sendJson(response, 200, {
        agent: result.agent,
        boundaryAnswers: result.boundaryAnswers,
        batchId: result.batchId,
        registryRoot: result.registryRoot,
        retrievalResult: result.retrievalResult,
        sourceRegistry: result.sourceRegistry,
        indexModes: result.index.modes,
        embedding: result.index.embedding
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "dkb_retrieve_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dkb/pack-prd-draft") {
    try {
      const payload = await collectRequestBody(request);
      const knowledgeChainInput = await buildKnowledgeChainInput(projectRoot, payload);
      const result = await dependencies.dkbAgent.runBuildTimeKnowledgeChain({
        ...knowledgeChainInput,
        embedding: buildEmbeddingInput(payload, true),
        query: payload.query,
        filters: payload.filters || {},
        topK: payload.topK || 6,
        packCandidate: payload.packCandidate || {},
        failureCases: payload.failureCases || []
      });

      sendJson(response, 200, {
        agent: result.agent,
        boundaryAnswers: result.boundaryAnswers,
        batchId: result.batchId,
        registryRoot: result.registryRoot,
        retrievalResult: result.retrievalResult,
        sourceRegistry: result.sourceRegistry,
        packPrdDraft: result.packPrdDraft
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "dkb_pack_prd_draft_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dkb/pde-input-contract") {
    try {
      const payload = await collectRequestBody(request);
      const knowledgeChainInput = await buildKnowledgeChainInput(projectRoot, payload);
      const result = await dependencies.dkbAgent.runBuildTimeKnowledgeChain({
        ...knowledgeChainInput,
        embedding: buildEmbeddingInput(payload, true),
        query: payload.query,
        filters: payload.filters || {},
        topK: payload.topK || 6,
        packCandidate: payload.packCandidate || {},
        failureCases: payload.failureCases || []
      });

      sendJson(response, 200, {
        agent: result.agent,
        boundaryAnswers: result.boundaryAnswers,
        batchId: result.batchId,
        registryRoot: result.registryRoot,
        sourceRegistry: result.sourceRegistry,
        pdeInputContract: result.pdeInputContract,
        workbenchViews: result.pdeInputContract?.workbenchViews || null
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "dkb_pde_input_contract_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dkb/governance-pack-seed") {
    try {
      const payload = await collectRequestBody(request);
      const result = await dependencies.dkbAgent.runGovernancePackSeed({
        projectRoot,
        outputDir: resolveOutputDir(projectRoot, payload.outputDir),
        packCandidate: payload.packCandidate || {},
        queries: payload.queries || {},
        chunkStrategy: payload.chunkStrategy || {},
        embedding: buildEmbeddingInput(payload, true)
      });

      sendJson(response, 200, {
        generatedBy: result.generatedBy,
        generatedAt: result.generatedAt,
        boundaryAnswers: result.boundaryAnswers,
        sourceRegistry: result.sourceRegistry,
        requiredOutputs: result.requiredOutputs,
        retrievalProfiles: result.retrievalProfiles
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "dkb_governance_pack_seed_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dkb/governance-decision-draft") {
    try {
      const payload = await collectRequestBody(request);
      const result = await dependencies.dkbAgent.runGovernanceDecisionDraft({
        projectRoot,
        outputDir: resolveOutputDir(projectRoot, payload.outputDir),
        packCandidate: payload.packCandidate || {},
        queries: payload.queries || {},
        chunkStrategy: payload.chunkStrategy || {},
        embedding: buildEmbeddingInput(payload, true)
      });

      sendJson(response, 200, {
        generatedBy: result.generatedBy,
        generatedAt: result.generatedAt,
        boundaryAnswers: result.boundaryAnswers,
        ruleCandidateView: result.ruleCandidateView,
        decisionRubric: result.decisionRubric,
        compiledGovernancePackSeed: result.compiledGovernancePackSeed,
        packPrdDraft: result.packPrdDraft,
        pdeInputContract: result.pdeInputContract
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "dkb_governance_decision_draft_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dkb/governance-compile-contract") {
    try {
      const payload = await collectRequestBody(request);
      const result = await dependencies.dkbAgent.runGovernanceCompileContract({
        projectRoot,
        outputDir: resolveOutputDir(projectRoot, payload.outputDir),
        packCandidate: payload.packCandidate || {},
        queries: payload.queries || {},
        chunkStrategy: payload.chunkStrategy || {},
        embedding: buildEmbeddingInput(payload, true)
      });

      sendJson(response, 200, {
        generatedBy: result.generatedBy,
        generatedAt: result.generatedAt,
        boundaryAnswers: result.boundaryAnswers,
        compileContract: result.compileContract,
        reviewBundle: result.reviewBundle,
        formalPackDraftBundle: result.formalPackDraftBundle,
        compiledGovernancePackSeed: result.compiledGovernancePackSeed,
        pdeInputContract: result.pdeInputContract
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "dkb_governance_compile_contract_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dkb/governance-self-audit") {
    try {
      const payload = await collectRequestBody(request);
      const result = await dependencies.dkbAgent.runGovernanceSelfAudit({
        projectRoot,
        outputDir: resolveOutputDir(projectRoot, payload.outputDir),
        packCandidate: payload.packCandidate || {},
        queries: payload.queries || {},
        chunkStrategy: payload.chunkStrategy || {},
        artifact: payload.artifact || {},
        embedding: buildEmbeddingInput(payload, true)
      });

      sendJson(response, 200, {
        generatedBy: result.generatedBy,
        generatedAt: result.generatedAt,
        boundaryAnswers: result.boundaryAnswers,
        auditTarget: result.auditTarget,
        selectedContract: result.selectedContract,
        auditChecks: result.auditChecks,
        issues: result.issues,
        conclusion: result.conclusion,
        selfTestDiagnostics: result.selfTestDiagnostics,
        compileContractRef: result.compileContractRef
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "dkb_governance_self_audit_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dkb/governance-real-sample-audit") {
    try {
      const payload = await collectRequestBody(request);
      const result = await dependencies.dkbAgent.runGovernanceRealSampleAudit({
        projectRoot,
        outputDir: resolveOutputDir(projectRoot, payload.outputDir),
        packCandidate: payload.packCandidate || {},
        queries: payload.queries || {},
        chunkStrategy: payload.chunkStrategy || {},
        samples: payload.samples || null,
        sampleSource: payload.sampleSource || null,
        maxSamples: payload.maxSamples || null,
        embedding: buildEmbeddingInput(payload, true)
      });

      sendJson(response, 200, {
        generatedBy: result.generatedBy,
        generatedAt: result.generatedAt,
        boundaryAnswers: result.boundaryAnswers,
        auditScope: result.auditScope,
        sampleAudits: result.sampleAudits,
        summary: result.summary,
        compileContractRef: result.compileContractRef
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "dkb_governance_real_sample_audit_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dkb/governance-sample-pool") {
    try {
      const payload = await collectRequestBody(request);
      const result = dependencies.dkbAgent.runGovernanceSamplePool({
        projectRoot,
        maxSamples: payload.maxSamples || null
      });

      sendJson(response, 200, {
        generatedBy: result.generatedBy,
        generatedAt: result.generatedAt,
        sampleSource: result.sampleSource,
        buses: result.buses,
        summary: result.summary,
        samples: result.samples.map((sample) => ({
          sampleId: sample.sampleId,
          role: sample.role,
          sourceKind: sample.sourceKind,
          sourcePath: sample.sourcePath,
          outputType: sample.artifact.outputType,
          title: sample.artifact.title,
          evidenceRefCount: sample.artifact.evidenceRefs.length,
          sourceMeta: sample.sourceMeta
        }))
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "dkb_governance_sample_pool_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dkb/governance-review-workbench") {
    try {
      const payload = await collectRequestBody(request);
      const result = await dependencies.dkbAgent.runGovernanceReviewWorkbench({
        projectRoot,
        outputDir: resolveOutputDir(projectRoot, payload.outputDir),
        packCandidate: payload.packCandidate || {},
        queries: payload.queries || {},
        chunkStrategy: payload.chunkStrategy || {},
        samples: payload.samples || null,
        sampleSource: payload.sampleSource || null,
        maxSamples: payload.maxSamples || null,
        embedding: buildEmbeddingInput(payload, true)
      });

      sendJson(response, 200, {
        overview: result.overview,
        reviewRows: result.reviewRows,
        evidenceColumns: result.evidenceColumns,
        issueFilters: result.issueFilters,
        recommendedNextActions: result.recommendedNextActions,
        sourceRefs: result.sourceRefs
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "dkb_governance_review_workbench_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dkb/governance-review-action-contract") {
    try {
      const payload = await collectRequestBody(request);
      const result = await dependencies.dkbAgent.runGovernanceReviewActionContract({
        projectRoot,
        outputDir: resolveOutputDir(projectRoot, payload.outputDir),
        packCandidate: payload.packCandidate || {},
        queries: payload.queries || {},
        chunkStrategy: payload.chunkStrategy || {},
        samples: payload.samples || null,
        sampleSource: payload.sampleSource || null,
        maxSamples: payload.maxSamples || null,
        embedding: buildEmbeddingInput(payload, true)
      });

      sendJson(response, 200, {
        overview: result.overview,
        actionRules: result.actionRules,
        rowActionDecisions: result.rowActionDecisions,
        actionQueues: result.actionQueues,
        actionFilters: result.actionFilters,
        aggregateDecision: result.aggregateDecision,
        pidanDecisionChecklist: result.pidanDecisionChecklist,
        recommendedNextActions: result.recommendedNextActions,
        sourceRefs: result.sourceRefs
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "dkb_governance_review_action_contract_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dkb/governance-live-review-workbench") {
    try {
      const payload = await collectRequestBody(request);
      const result = await dependencies.dkbAgent.runGovernanceLiveReviewWorkbench({
        projectRoot,
        outputDir: resolveOutputDir(projectRoot, payload.outputDir),
        packCandidate: payload.packCandidate || {},
        queries: payload.queries || {},
        chunkStrategy: payload.chunkStrategy || {},
        samples: payload.samples || null,
        sampleSource: payload.sampleSource || "agent_bus",
        maxSamples: payload.maxSamples || null,
        recommendedIntervalMs: payload.recommendedIntervalMs || null,
        embedding: buildEmbeddingInput(payload, false)
      });

      sendJson(response, 200, result);
    } catch (error) {
      sendJson(response, 400, {
        error: "dkb_governance_live_review_workbench_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dkb/governance-workbench-view-model") {
    try {
      const payload = await collectRequestBody(request);
      const result = await dependencies.dkbAgent.runGovernanceWorkbenchViewModel({
        projectRoot,
        outputDir: resolveOutputDir(projectRoot, payload.outputDir),
        packCandidate: payload.packCandidate || {},
        queries: payload.queries || {},
        chunkStrategy: payload.chunkStrategy || {},
        samples: payload.samples || null,
        sampleSource: payload.sampleSource || "agent_bus",
        maxSamples: payload.maxSamples || null,
        recommendedIntervalMs: payload.recommendedIntervalMs || null,
        embedding: buildEmbeddingInput(payload, false)
      });

      sendJson(response, 200, result);
    } catch (error) {
      sendJson(response, 400, {
        error: "dkb_governance_workbench_view_model_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/dkb/governance-workbench-detail-view-model") {
    try {
      const payload = await collectRequestBody(request);
      const result = await dependencies.dkbAgent.runGovernanceWorkbenchDetailViewModel({
        projectRoot,
        outputDir: resolveOutputDir(projectRoot, payload.outputDir),
        packCandidate: payload.packCandidate || {},
        queries: payload.queries || {},
        chunkStrategy: payload.chunkStrategy || {},
        samples: payload.samples || null,
        sampleSource: payload.sampleSource || "agent_bus",
        maxSamples: payload.maxSamples || null,
        recommendedIntervalMs: payload.recommendedIntervalMs || null,
        sampleId: payload.sampleId || null,
        embedding: buildEmbeddingInput(payload, false)
      });

      sendJson(response, 200, result);
    } catch (error) {
      sendJson(response, error.statusCode || 400, {
        error: error.code || "dkb_governance_workbench_detail_view_model_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "GET" && pathname === "/api/v0/dkb/governance-live-review-workbench/events") {
    response.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive"
    });

    let lastRevision = null;
    let closed = false;
    const intervalMs = Math.max(
      1000,
      Number(requestUrl.searchParams.get("intervalMs") || process.env.GOVERNANCE_WORKBENCH_EVENT_INTERVAL_MS || 5000)
    );

    async function emitSnapshot() {
      if (closed) {
        return;
      }
      try {
        const snapshot = await dependencies.dkbAgent.runGovernanceLiveReviewWorkbench({
          projectRoot,
          recommendedIntervalMs: intervalMs,
          sampleSource: "agent_bus",
          embedding: {
            enabled: false
          }
        });
        if (snapshot.revision !== lastRevision) {
          lastRevision = snapshot.revision;
          sendSseEvent(response, "snapshot", snapshot);
        } else {
          sendSseEvent(response, "heartbeat", {
            revision: lastRevision,
            generatedAt: new Date().toISOString()
          });
        }
      } catch (error) {
        sendSseEvent(response, "error", {
          error: "governance_live_snapshot_failed",
          message: error.message
        });
      }
    }

    await emitSnapshot();
    const timer = setInterval(emitSnapshot, intervalMs);
    request.on("close", () => {
      closed = true;
      clearInterval(timer);
    });
    return true;
  }

  return false;
}

module.exports = {
  createBuildtimeDependencies,
  handleBuildtimeRoute
};
