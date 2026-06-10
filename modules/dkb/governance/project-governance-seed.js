"use strict";

const fs = require("node:fs");
const path = require("node:path");

const { parseMarkdownDocument } = require("../normalization/markdown-frontmatter");
const { buildKnowledgeChunks } = require("../normalization/knowledge-chunker");
const { buildKnowledgeIndex } = require("../indexes/vector-index");
const { retrieveEvidence } = require("../retrieval/rag-retriever");
const { buildSourceRegistry, buildEvidenceRegistry } = require("../registry/source-registry");
const { draftPackPrd, buildBoundaryAnswers } = require("../product/pack-prd-drafter");
const { draftPdeInputContract } = require("../product/pde-input-drafter");
const { writeJsonFile } = require("../registry/persistence");

const DEFAULT_GOVERNANCE_QUERIES = {
  architecture: "TAD OS 主链边界 架构基线 pack-neutral 模块职责",
  decision: "运行期 边界 裁决 obligation weather repair PMA TR",
  validation: "真实复验 验收 证据 天气义务 obligation verified",
  buildtime: "DKB PDE DPF DPA 建包期 pack seed governance workbench",
  internalKnowledge: "架构方案 边界规则 评审标准 模块职责 测试经验 失败案例"
};

const KNOWLEDGE_TIER_WEIGHT = {
  tier_1_foundation: 1,
  tier_2_decision: 0.82,
  tier_2_validation: 0.78,
  tier_3_history: 0.2,
  tier_4_temp: 0.05
};

const STATUS_WEIGHT = {
  active: 1,
  "archive-school": 0.25,
  "archive-validation": 0.3,
  "archive-history": 0.2,
  temp: 0.05
};

const AUTHORITY_BY_TIER = {
  tier_1_foundation: "A",
  tier_2_decision: "A",
  tier_2_validation: "B",
  tier_3_history: "D",
  tier_4_temp: "D"
};

function normalizeText(value) {
  return String(value || "").trim();
}

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function readTextIfExists(filePath) {
  if (!fs.existsSync(filePath)) {
    return "";
  }
  return fs.readFileSync(filePath, "utf8");
}

function toBulletList(values = []) {
  return values.length > 0
    ? values.map((item) => `- ${item}`).join("\n")
    : "- 无";
}

function synthesizeFrontmatter(frontmatter = {}) {
  const lines = ["---"];
  for (const [key, value] of Object.entries(frontmatter)) {
    if (value == null || value === "" || (Array.isArray(value) && value.length === 0)) {
      continue;
    }
    if (Array.isArray(value)) {
      lines.push(`${key}:`);
      for (const item of value) {
        lines.push(`  - ${String(item)}`);
      }
      continue;
    }
    lines.push(`${key}: ${String(value)}`);
  }
  lines.push("---");
  return `${lines.join("\n")}\n`;
}

function buildCatalogDocument(entry, projectRoot) {
  const absolutePath = path.resolve(projectRoot, entry.relativePath);
  const body = readTextIfExists(absolutePath);
  const frontmatter = {
    title: entry.title,
    sourceType: "governance_document",
    authorityLevel: AUTHORITY_BY_TIER[entry.knowledgeTier] || "C",
    domain: "tados_project_governance",
    topic: `${entry.modulePrimary || "generic"}_${entry.docType || "document"}`,
    audience: "governance_buildtime",
    status: entry.status || "active",
    connectorType: "governance_seed_loader",
    originPath: absolutePath,
    originRef: `knowledge://governance/project-document/${entry.docId}`,
    docId: entry.docId,
    docType: entry.docType,
    knowledgeTier: entry.knowledgeTier,
    modulePrimary: entry.modulePrimary,
    authorRole: entry.authorRole,
    useCases: entry.useCases || [],
    tags: unique([
      ...(entry.keywords || []),
      entry.modulePrimary,
      entry.docType,
      entry.knowledgeTier,
      entry.status
    ]),
    priorityWeight: `${KNOWLEDGE_TIER_WEIGHT[entry.knowledgeTier] || 0.1}`
  };
  const governanceHeader = [
    `# ${entry.title}`,
    "",
    "## 治理文档元信息",
    `- docId: ${entry.docId}`,
    `- knowledgeTier: ${entry.knowledgeTier}`,
    `- docType: ${entry.docType}`,
    `- modulePrimary: ${entry.modulePrimary}`,
    `- authorRole: ${entry.authorRole}`,
    `- status: ${entry.status}`,
    "",
    "## 用途",
    toBulletList(entry.useCases || []),
    "",
    "## 关键词",
    toBulletList(entry.keywords || []),
    "",
    "## 原始正文",
    body || "无正文"
  ].join("\n");

  return parseMarkdownDocument({
    filePath: absolutePath,
    relativePath: entry.relativePath,
    content: `${synthesizeFrontmatter(frontmatter)}${governanceHeader}\n`
  });
}

function buildInternalKnowledgeDocument(entry, projectRoot) {
  const absolutePath = path.resolve(projectRoot, entry.relativePath);
  const body = readTextIfExists(absolutePath);
  const frontmatter = {
    title: entry.title,
    sourceType: "internal_governance_knowledge",
    authorityLevel: AUTHORITY_BY_TIER[entry.knowledgeTier] || "B",
    domain: "tados_internal_governance",
    topic: `${entry.categoryId || "internal"}_${entry.modulePrimary || "generic"}`,
    audience: "governance_buildtime",
    status: entry.status || "active",
    connectorType: "internal_knowledge_zone_loader",
    originPath: absolutePath,
    originRef: `knowledge://internal-governance/${entry.docId}`,
    docId: entry.docId,
    docType: entry.docType,
    categoryId: entry.categoryId || null,
    knowledgeTier: entry.knowledgeTier,
    modulePrimary: entry.modulePrimary,
    authorRole: entry.authorRole,
    useCases: entry.useCases || [],
    tags: unique([
      ...(entry.keywords || []),
      "internal_knowledge_zone",
      entry.categoryId,
      entry.modulePrimary,
      entry.docType,
      entry.knowledgeTier,
      entry.status
    ]),
    priorityWeight: `${KNOWLEDGE_TIER_WEIGHT[entry.knowledgeTier] || 0.1}`
  };
  const header = [
    `# ${entry.title}`,
    "",
    "## 内部知识区元信息",
    `- docId: ${entry.docId}`,
    `- categoryId: ${entry.categoryId || ""}`,
    `- knowledgeTier: ${entry.knowledgeTier}`,
    `- docType: ${entry.docType}`,
    `- modulePrimary: ${entry.modulePrimary}`,
    `- authorRole: ${entry.authorRole}`,
    `- status: ${entry.status}`,
    "",
    "## 用途",
    toBulletList(entry.useCases || []),
    "",
    "## 关键词",
    toBulletList(entry.keywords || []),
    "",
    "## 原始正文",
    body || "无正文"
  ].join("\n");

  return parseMarkdownDocument({
    filePath: absolutePath,
    relativePath: entry.relativePath,
    content: `${synthesizeFrontmatter(frontmatter)}${header}\n`
  });
}

function buildMemoryDocument({
  title,
  relativePath,
  absolutePath,
  knowledgeTier,
  docType,
  modulePrimary,
  authorRole,
  body,
  docId
}) {
  return parseMarkdownDocument({
    filePath: absolutePath,
    relativePath,
    content: `${synthesizeFrontmatter({
      title,
      sourceType: "governance_memory",
      authorityLevel: AUTHORITY_BY_TIER[knowledgeTier] || "B",
      domain: "tados_project_governance",
      topic: `${modulePrimary}_${docType}`,
      audience: "governance_buildtime",
      status: "active",
      connectorType: "governance_seed_loader",
      originPath: absolutePath,
      originRef: `knowledge://governance/memory/${docId}`,
      docId,
      docType,
      knowledgeTier,
      modulePrimary,
      authorRole,
      tags: [modulePrimary, docType, knowledgeTier, "memory"],
      priorityWeight: `${KNOWLEDGE_TIER_WEIGHT[knowledgeTier] || 0.8}`
    })}# ${title}

## 记忆定位
- knowledgeTier: ${knowledgeTier}
- docType: ${docType}
- modulePrimary: ${modulePrimary}
- authorRole: ${authorRole}

## 正文
${body}
`
  });
}

function buildBusDocument({
  busPayload,
  absolutePath,
  relativePath,
  title,
  docId,
  knowledgeTier = "tier_2_decision"
}) {
  const taskLines = Object.values(busPayload.tasks || {}).map((task) => {
    const outputs = Array.isArray(task.requiredOutputs) ? task.requiredOutputs.join("、") : "";
    return [
      `### ${task.taskId} ${task.title}`,
      `- owner: ${task.owner || ""}`,
      `- status: ${task.status || ""}`,
      `- summary: ${task.summary || ""}`,
      outputs ? `- requiredOutputs: ${outputs}` : ""
    ].filter(Boolean).join("\n");
  }).join("\n\n");

  return parseMarkdownDocument({
    filePath: absolutePath,
    relativePath,
    content: `${synthesizeFrontmatter({
      title,
      sourceType: "governance_bus",
      authorityLevel: AUTHORITY_BY_TIER[knowledgeTier] || "B",
      domain: "tados_project_governance",
      topic: "governance_task_bus",
      audience: "governance_buildtime",
      status: busPayload.status || "active",
      connectorType: "governance_seed_loader",
      originPath: absolutePath,
      originRef: `knowledge://governance/bus/${docId}`,
      docId,
      docType: "治理任务总线",
      knowledgeTier,
      modulePrimary: "governance",
      authorRole: "项目治理",
      tags: ["governance", "bus", knowledgeTier, busPayload.status || "active"],
      priorityWeight: `${KNOWLEDGE_TIER_WEIGHT[knowledgeTier] || 0.8}`
    })}# ${title}

## 总线定位
- busName: ${busPayload.busName || ""}
- owner: ${busPayload.owner || ""}
- status: ${busPayload.status || ""}

## 范围
${toBulletList(busPayload.positioning?.scope || [])}

## 非范围
${toBulletList(busPayload.positioning?.outOfScope || [])}

## 当前任务
${taskLines || "无任务"}
`
  });
}

function ingestProjectGovernanceSources({
  projectRoot,
  corpusPath,
  internalKnowledgeZoneCorpusPath,
  governanceMemoryPath,
  globalMemoryPath,
  mainBusPath,
  governanceBusPath
}) {
  const corpus = readJson(corpusPath);
  const internalKnowledgeCorpus = readJson(internalKnowledgeZoneCorpusPath);
  const documents = [
    ...(corpus.entries || []).map((entry) => buildCatalogDocument(entry, projectRoot)),
    ...(internalKnowledgeCorpus.entries || []).map((entry) => buildInternalKnowledgeDocument(entry, projectRoot))
  ];

  documents.push(buildMemoryDocument({
    title: "治理 Pack 专用记忆",
    relativePath: path.relative(projectRoot, governanceMemoryPath),
    absolutePath: governanceMemoryPath,
    knowledgeTier: "tier_1_foundation",
    docType: "治理记忆",
    modulePrimary: "governance",
    authorRole: "项目治理",
    body: readTextIfExists(governanceMemoryPath),
    docId: "governance_memory_v1"
  }));

  documents.push(buildMemoryDocument({
    title: "项目总记忆",
    relativePath: path.relative(projectRoot, globalMemoryPath),
    absolutePath: globalMemoryPath,
    knowledgeTier: "tier_1_foundation",
    docType: "项目总记忆",
    modulePrimary: "platform",
    authorRole: "项目治理",
    body: readTextIfExists(globalMemoryPath),
    docId: "global_memory_v1"
  }));

  documents.push(buildBusDocument({
    busPayload: readJson(mainBusPath),
    absolutePath: mainBusPath,
    relativePath: path.relative(projectRoot, mainBusPath),
    title: "TAD OS 主任务总线",
    docId: "main_agent_bus_v1",
    knowledgeTier: "tier_2_decision"
  }));

  documents.push(buildBusDocument({
    busPayload: readJson(governanceBusPath),
    absolutePath: governanceBusPath,
    relativePath: path.relative(projectRoot, governanceBusPath),
    title: "TAD OS 治理 Pack 专用总线",
    docId: "governance_agent_bus_v1",
    knowledgeTier: "tier_1_foundation"
  }));

  return {
    corpus,
    internalKnowledgeCorpus,
    documents
  };
}

function getBoostProfile(query) {
  const text = normalizeText(query);
  return {
    boundaryLike: /主链|边界|宪法|contract|职责|pack-neutral|架构/u.test(text),
    obligationLike: /天气|义务|obligation|repair|verified|复验|裁决/u.test(text),
    buildtimeLike: /dkb|pde|dpf|建包期|pack seed|workbench|治理/u.test(text)
  };
}

function calculateGovernancePriority(item, query) {
  const metadata = item.metadata || {};
  const knowledgeTier = metadata.knowledgeTier || "tier_3_history";
  const status = metadata.status || "active";
  const modulePrimary = metadata.modulePrimary || "generic";
  const docType = metadata.docType || "";
  const profile = getBoostProfile(query);
  let score = Number(item.score || 0);

  score += (KNOWLEDGE_TIER_WEIGHT[knowledgeTier] || 0.1) * 0.25;
  score += (STATUS_WEIGHT[status] || 0.1) * 0.15;

  if (profile.boundaryLike) {
    if (knowledgeTier === "tier_1_foundation") {
      score += 0.3;
    }
    if (["platform", "pack", "pma"].includes(modulePrimary)) {
      score += 0.1;
    }
  }

  if (profile.obligationLike) {
    if (knowledgeTier === "tier_2_decision") {
      score += 0.26;
    }
    if (knowledgeTier === "tier_2_validation") {
      score += 0.22;
    }
    if (["runtime", "pma", "pack"].includes(modulePrimary)) {
      score += 0.08;
    }
    if (docType.includes("复验") || docType.includes("审计")) {
      score += 0.12;
    }
    if (knowledgeTier === "tier_3_history") {
      score -= 0.12;
    }
    if (knowledgeTier === "tier_1_foundation" && (docType.includes("记忆") || docType.includes("总基线"))) {
      score -= 0.24;
    }
    if (modulePrimary === "platform" && knowledgeTier === "tier_1_foundation") {
      score -= 0.1;
    }
  }

  if (profile.buildtimeLike) {
    if (["dkb", "pde", "pack", "governance"].includes(modulePrimary)) {
      score += 0.18;
    }
    if (metadata.docType === "建包期设计") {
      score += 0.12;
    }
  }

  return Number(score.toFixed(6));
}

async function retrieveGovernanceEvidence({
  query,
  topK = 8,
  index,
  embeddingClient = null,
  sourceRegistry = null
}) {
  const result = await retrieveEvidence({
    query,
    topK: Math.max(topK * 3, 12),
    index,
    embeddingClient,
    sourceRegistry
  });

  const reranked = (result.results || [])
    .map((item) => ({
      ...item,
      governanceScore: calculateGovernancePriority(item, query)
    }))
    .sort((left, right) => right.governanceScore - left.governanceScore)
    .slice(0, topK)
    .map((item) => ({
      ...item,
      score: item.governanceScore
    }));

  const payload = {
    ...result,
    query,
    topK,
    resultCount: reranked.length,
    sourceRegistryRefs: reranked.map((item) => item.sourceRegistryRef).filter(Boolean),
    results: reranked
  };
  payload.evidenceRegistry = buildEvidenceRegistry({
    retrievalResult: payload,
    sourceRegistry
  });
  return payload;
}

function buildViewSourceItem(document, sourceRegistry) {
  return {
    docId: document.metadata?.docId || null,
    title: document.title,
    sourceId: document.sourceId,
    sourceType: document.sourceType || document.frontmatter?.sourceType || null,
    relativePath: document.relativePath,
    originPath: document.originPath,
    knowledgeTier: document.metadata?.knowledgeTier || null,
    docType: document.metadata?.docType || null,
    categoryId: document.frontmatter?.categoryId || null,
    modulePrimary: document.metadata?.modulePrimary || null,
    authorRole: document.metadata?.authorRole || null,
    status: document.metadata?.status || null,
    sourceRegistryRef: sourceRegistry?.bySourceId?.[document.sourceId] || null
  };
}

function filterDocuments(documents, predicate) {
  return documents.filter((document) => predicate(document.metadata || {}, document));
}

function buildArchitectureBaselineView({ documents, sourceRegistry }) {
  const viewDocuments = filterDocuments(documents, (metadata) => (
    metadata.knowledgeTier === "tier_1_foundation"
    && ["platform", "product", "pack", "governance"].includes(metadata.modulePrimary)
    && metadata.status === "active"
  ));

  return {
    schemaVersion: "tad_os_governance_architecture_baseline_view_v1",
    viewType: "architecture_baseline_view",
    selectionRule: "tier_1_foundation + active + platform/product/pack/governance",
    items: viewDocuments.map((document) => buildViewSourceItem(document, sourceRegistry))
  };
}

function buildTaskDecisionView({ documents, sourceRegistry, governanceBus }) {
  const decisionDocuments = filterDocuments(documents, (metadata) => (
    metadata.status === "active"
    && (
      metadata.knowledgeTier === "tier_2_decision"
      || metadata.docType === "治理任务总线"
    )
  ));

  return {
    schemaVersion: "tad_os_governance_task_decision_view_v1",
    viewType: "task_decision_view",
    activeTasks: Object.values(governanceBus.tasks || {}).map((task) => ({
      taskId: task.taskId,
      title: task.title,
      owner: task.owner,
      status: task.status,
      requiredOutputs: task.requiredOutputs || []
    })),
    items: decisionDocuments.map((document) => buildViewSourceItem(document, sourceRegistry))
  };
}

function buildValidationEvidenceView({ documents, sourceRegistry }) {
  const validationDocuments = filterDocuments(documents, (metadata) => (
    metadata.knowledgeTier === "tier_2_validation"
    && metadata.status === "active"
  ));

  return {
    schemaVersion: "tad_os_governance_validation_evidence_view_v1",
    viewType: "validation_evidence_view",
    selectionRule: "tier_2_validation + active",
    items: validationDocuments.map((document) => buildViewSourceItem(document, sourceRegistry))
  };
}

function buildGovernanceBuildtimeView({ documents, sourceRegistry }) {
  const buildtimeDocuments = filterDocuments(documents, (metadata) => (
    metadata.status === "active"
    && ["dkb", "pde", "pack", "governance", "platform"].includes(metadata.modulePrimary)
  ));

  return {
    schemaVersion: "tad_os_governance_buildtime_view_v1",
    viewType: "governance_buildtime_view",
    buildtimeStages: [
      "internal_knowledge_zone",
      "knowledge_view",
      "retrieval_evidence",
      "pack_prd_draft",
      "pde_input_contract_seed",
      "DPF compilation seed",
      "DPA assembly contract"
    ],
    items: buildtimeDocuments.map((document) => buildViewSourceItem(document, sourceRegistry))
  };
}

function buildInternalKnowledgeZoneView({ documents, sourceRegistry }) {
  const knowledgeDocuments = documents.filter((document) => (
    document.metadata?.status === "active"
    && (document.sourceType || document.frontmatter?.sourceType) === "internal_governance_knowledge"
  ));
  const categoryMap = new Map();
  for (const document of knowledgeDocuments) {
    const categoryId = document.frontmatter?.categoryId || "uncategorized";
    if (!categoryMap.has(categoryId)) {
      categoryMap.set(categoryId, {
        categoryId,
        label: document.metadata?.docType || categoryId,
        knowledgeTier: document.metadata?.knowledgeTier || null,
        itemCount: 0
      });
    }
    categoryMap.get(categoryId).itemCount += 1;
  }

  return {
    schemaVersion: "tad_os_internal_governance_knowledge_zone_view_v1",
    viewType: "internal_governance_knowledge_zone_view",
    categoryCount: categoryMap.size,
    categories: Array.from(categoryMap.values()),
    items: knowledgeDocuments.map((document) => buildViewSourceItem(document, sourceRegistry))
  };
}

function toPolicyEvidenceRef(item) {
  return {
    chunkId: item.chunkId,
    sourceId: item.sourceId,
    title: item.title || null,
    authorityLevel: item.authorityLevel || "C",
    score: Number.isFinite(item.score) ? item.score : 0,
    matchedBy: item.matchedBy || [],
    sourceRef: item.sourceRef || null,
    sourceRegistryRef: item.sourceRegistryRef || null,
    metadata: item.metadata || {}
  };
}

function inferPolicyOutputs(categoryId) {
  switch (categoryId) {
    case "architecture_strategy":
      return ["architecture_judgment", "task_dispatch"];
    case "boundary_rules":
      return ["architecture_judgment", "task_dispatch", "acceptance_conclusion"];
    case "review_standards":
      return ["acceptance_conclusion", "architecture_judgment"];
    case "module_responsibilities":
      return ["task_dispatch", "architecture_judgment"];
    case "test_experience":
      return ["acceptance_conclusion", "task_dispatch"];
    case "failure_cases":
      return ["architecture_judgment", "acceptance_conclusion", "task_dispatch"];
    default:
      return ["architecture_judgment", "task_dispatch", "acceptance_conclusion"];
  }
}

function inferPolicyDirective(categoryId) {
  switch (categoryId) {
    case "architecture_strategy":
      return "约束长期架构方向与前置链/运行链的分层关系。";
    case "boundary_rules":
      return "作为硬边界使用，禁止用低优先级背景材料覆盖。";
    case "review_standards":
      return "用于决定什么结论算可信，什么结论必须退回补证据。";
    case "module_responsibilities":
      return "用于决定任务应该落到哪个模块，而不是由展示或历史习惯代替归因。";
    case "test_experience":
      return "用于定义真实链路验证、静态扫描和回归检查的最小集合。";
    case "failure_cases":
      return "用于识别反模式，并把失败经验重新转成下轮建包约束。";
    default:
      return "用于为 PDE 提供额外的策略参考上下文。";
  }
}

function buildPolicyContextInput({
  internalKnowledgeZoneView,
  internalKnowledgeRetrieval
}) {
  const itemsByCategory = new Map();
  const categoryBySourceId = new Map();
  const categoryByDocId = new Map();
  for (const item of internalKnowledgeZoneView.items || []) {
    const categoryId = item.categoryId || "uncategorized";
    if (!itemsByCategory.has(categoryId)) {
      itemsByCategory.set(categoryId, []);
    }
    itemsByCategory.get(categoryId).push(item);
    if (item.sourceId) {
      categoryBySourceId.set(item.sourceId, categoryId);
    }
    if (item.docId) {
      categoryByDocId.set(item.docId, categoryId);
    }
  }

  const evidenceByCategory = new Map();
  for (const item of internalKnowledgeRetrieval?.results || []) {
    const categoryId = categoryBySourceId.get(item.sourceId)
      || categoryByDocId.get(item.metadata?.docId)
      || "uncategorized";
    if (!evidenceByCategory.has(categoryId)) {
      evidenceByCategory.set(categoryId, []);
    }
    evidenceByCategory.get(categoryId).push(toPolicyEvidenceRef(item));
  }

  return (internalKnowledgeZoneView.categories || []).map((category) => ({
    contextId: `policy_context_${category.categoryId}`,
    contextType: "reference_policy",
    label: category.label,
    categoryId: category.categoryId,
    knowledgeTier: category.knowledgeTier,
    intendedOutputs: inferPolicyOutputs(category.categoryId),
    usageDirective: inferPolicyDirective(category.categoryId),
    sourceRefs: (itemsByCategory.get(category.categoryId) || []).map((item) => ({
      docId: item.docId,
      sourceId: item.sourceId,
      title: item.title,
      docType: item.docType,
      knowledgeTier: item.knowledgeTier,
      sourceRegistryRef: item.sourceRegistryRef || null
    })),
    evidenceRefs: (() => {
      const evidenceRefs = evidenceByCategory.get(category.categoryId) || [];
      if (evidenceRefs.length >= 1) {
        return evidenceRefs;
      }
      return (itemsByCategory.get(category.categoryId) || []).map((item) => ({
        chunkId: item.sourceId,
        sourceId: item.sourceId,
        title: item.title,
        authorityLevel: AUTHORITY_BY_TIER[item.knowledgeTier] || "B",
        score: 0,
        matchedBy: ["policy_context_source"],
        sourceRef: {
          originPath: item.originPath || null,
          relativePath: item.relativePath || null
        },
        sourceRegistryRef: item.sourceRegistryRef || null,
        metadata: {
          docId: item.docId,
          docType: item.docType,
          categoryId: item.categoryId,
          knowledgeTier: item.knowledgeTier
        }
      }));
    })()
  }));
}

function mergeRetrievalResults({
  query,
  retrievalResults,
  sourceRegistry
}) {
  const seen = new Set();
  const merged = [];
  for (const retrievalResult of retrievalResults) {
    for (const item of retrievalResult.results || []) {
      if (seen.has(item.chunkId)) {
        continue;
      }
      seen.add(item.chunkId);
      merged.push(item);
    }
  }
  const results = merged
    .sort((left, right) => Number(right.score || 0) - Number(left.score || 0))
    .slice(0, 16);

  const payload = {
    schemaVersion: "tad_os_dkb_retrieval_result_v1",
    query,
    filters: {},
    topK: results.length,
    resultCount: results.length,
    sourceRegistryRefs: results.map((item) => item.sourceRegistryRef).filter(Boolean),
    indexModes: {
      keyword: true,
      vector: true
    },
    results
  };
  payload.evidenceRegistry = buildEvidenceRegistry({
    retrievalResult: payload,
    sourceRegistry
  });
  return payload;
}

async function buildProjectGovernancePackSeed({
  projectRoot,
  corpusPath,
  internalKnowledgeZoneCorpusPath,
  governanceMemoryPath,
  globalMemoryPath,
  mainBusPath,
  governanceBusPath,
  embeddingClient = null,
  outputDir = null,
  chunkStrategy = {},
  packCandidate = {},
  queries = {}
}) {
  const resolvedProjectRoot = path.resolve(projectRoot);
  const resolvedCorpusPath = path.resolve(corpusPath);
  const resolvedInternalKnowledgeZoneCorpusPath = path.resolve(
    internalKnowledgeZoneCorpusPath
    || path.join(resolvedProjectRoot, "docs/project-documents/internal-knowledge-zone/internal-knowledge-zone-corpus-v1.json")
  );
  const resolvedGovernanceMemoryPath = path.resolve(governanceMemoryPath);
  const resolvedGlobalMemoryPath = path.resolve(globalMemoryPath);
  const resolvedMainBusPath = path.resolve(mainBusPath);
  const resolvedGovernanceBusPath = path.resolve(governanceBusPath);
  const generatedAt = new Date().toISOString();
  const governanceBus = readJson(resolvedGovernanceBusPath);
  const { documents, corpus, internalKnowledgeCorpus } = ingestProjectGovernanceSources({
    projectRoot: resolvedProjectRoot,
    corpusPath: resolvedCorpusPath,
    internalKnowledgeZoneCorpusPath: resolvedInternalKnowledgeZoneCorpusPath,
    governanceMemoryPath: resolvedGovernanceMemoryPath,
    globalMemoryPath: resolvedGlobalMemoryPath,
    mainBusPath: resolvedMainBusPath,
    governanceBusPath: resolvedGovernanceBusPath
  });
  const sourceRegistry = buildSourceRegistry(documents, {
    generatedAt
  });
  const knowledgeChunks = buildKnowledgeChunks({
    documents,
    chunkStrategy: {
      maxChars: 900,
      minChars: 220,
      ...chunkStrategy
    }
  });
  const index = await buildKnowledgeIndex({
    chunks: knowledgeChunks,
    embeddingClient
  });
  const activeQueries = {
    ...DEFAULT_GOVERNANCE_QUERIES,
    ...queries
  };
  const architectureRetrieval = await retrieveGovernanceEvidence({
    query: activeQueries.architecture,
    topK: 8,
    index,
    embeddingClient,
    sourceRegistry
  });
  const decisionRetrieval = await retrieveGovernanceEvidence({
    query: activeQueries.decision,
    topK: 8,
    index,
    embeddingClient,
    sourceRegistry
  });
  const validationRetrieval = await retrieveGovernanceEvidence({
    query: activeQueries.validation,
    topK: 8,
    index,
    embeddingClient,
    sourceRegistry
  });
  const buildtimeRetrieval = await retrieveGovernanceEvidence({
    query: activeQueries.buildtime,
    topK: 8,
    index,
    embeddingClient,
    sourceRegistry
  });
  const internalKnowledgeRetrieval = await retrieveGovernanceEvidence({
    query: activeQueries.internalKnowledge,
    topK: 8,
    index,
    embeddingClient,
    sourceRegistry
  });

  const architectureBaselineView = buildArchitectureBaselineView({
    documents,
    sourceRegistry
  });
  const taskDecisionView = buildTaskDecisionView({
    documents,
    sourceRegistry,
    governanceBus
  });
  const validationEvidenceView = buildValidationEvidenceView({
    documents,
    sourceRegistry
  });
  const governanceBuildtimeView = buildGovernanceBuildtimeView({
    documents,
    sourceRegistry
  });
  const internalKnowledgeZoneView = buildInternalKnowledgeZoneView({
    documents,
    sourceRegistry
  });
  const policyContextInput = buildPolicyContextInput({
    internalKnowledgeZoneView,
    internalKnowledgeRetrieval
  });

  const seedRetrievalResult = mergeRetrievalResults({
    query: "tados project governance pack seed",
    retrievalResults: [
      architectureRetrieval,
      decisionRetrieval,
      validationRetrieval,
      buildtimeRetrieval,
      internalKnowledgeRetrieval
    ],
    sourceRegistry
  });
  const packSeedCandidate = {
    packId: packCandidate.packId || "tados-project-governance",
    packName: packCandidate.packName || "TADOS Project Governance",
    domain: packCandidate.domain || "governance",
    sourceQuery: seedRetrievalResult.query
  };
  const pdeInputContract = draftPdeInputContract({
    packCandidate: packSeedCandidate,
    sourceDocuments: documents,
    knowledgeChunks,
    retrievalResult: seedRetrievalResult,
    sourceRegistry,
    evidenceRegistry: seedRetrievalResult.evidenceRegistry,
    extraWorkbenchViews: {
      internal_governance_knowledge_zone_view: internalKnowledgeZoneView
    },
    extraPdeTasks: {
      policyContextInput
    },
    generatedAt
  });
  const packPrdDraft = draftPackPrd({
    packCandidate: packSeedCandidate,
    query: seedRetrievalResult.query,
    retrievalResult: seedRetrievalResult,
    pdeInputContract,
    generatedAt
  });

  const result = {
    schemaVersion: "tad_os_governance_pack_seed_result_v1",
    generatedBy: "Kepler",
    generatedAt,
    boundaryAnswers: {
      ...buildBoundaryAnswers(),
      knowledgeViewVsRuntime: "这次输出是在补知识视图和建包期能力，不是补运行期能力。",
      evidencePriority: "主证据优先取现役基线、现役裁决、现役复验；历史归档只作低权重追溯。",
      layerBoundary: "当前只在 DKB / PDE / DPF / DPA 建包期链路内验证，不进入 TR 业务判断。",
      directSupport: "产出直接支撑架构判断、任务分发和验收结论，但不写运行期 prompt。",
      internalDogfood: "内部知识区用于让 TAD OS 在开发和治理阶段先约束自己、审查自己、复盘自己。"
    },
    corpus: {
      schemaVersion: corpus.schemaVersion,
      generatedAt: corpus.generatedAt,
      entryCount: (Array.isArray(corpus.entries) ? corpus.entries.length : 0)
        + (Array.isArray(internalKnowledgeCorpus.entries) ? internalKnowledgeCorpus.entries.length : 0),
      projectDocumentEntryCount: Array.isArray(corpus.entries) ? corpus.entries.length : 0,
      internalKnowledgeEntryCount: Array.isArray(internalKnowledgeCorpus.entries) ? internalKnowledgeCorpus.entries.length : 0
    },
    sourceRegistry,
    documents,
    knowledgeChunks,
    index,
    retrievalProfiles: {
      architecture: architectureRetrieval,
      decision: decisionRetrieval,
      validation: validationRetrieval,
      buildtime: buildtimeRetrieval,
      internalKnowledge: internalKnowledgeRetrieval
    },
    requiredOutputs: {
      architecture_baseline_view: architectureBaselineView,
      task_decision_view: taskDecisionView,
      validation_evidence_view: validationEvidenceView,
      governance_buildtime_view: governanceBuildtimeView,
      internal_governance_knowledge_zone_view: internalKnowledgeZoneView,
      pack_prd_draft: packPrdDraft,
      pde_input_contract_seed: pdeInputContract
    },
    packPrdDraft,
    pdeInputContract
  };

  if (outputDir) {
    const resolvedOutputDir = path.resolve(outputDir);
    writeJsonFile(path.join(resolvedOutputDir, "governance-source-documents.json"), documents);
    writeJsonFile(path.join(resolvedOutputDir, "governance-knowledge-chunks.json"), knowledgeChunks);
    writeJsonFile(path.join(resolvedOutputDir, "governance-source-registry.json"), sourceRegistry);
    writeJsonFile(path.join(resolvedOutputDir, "governance-architecture-baseline-view.json"), architectureBaselineView);
    writeJsonFile(path.join(resolvedOutputDir, "governance-task-decision-view.json"), taskDecisionView);
    writeJsonFile(path.join(resolvedOutputDir, "governance-validation-evidence-view.json"), validationEvidenceView);
    writeJsonFile(path.join(resolvedOutputDir, "governance-buildtime-view.json"), governanceBuildtimeView);
    writeJsonFile(path.join(resolvedOutputDir, "internal-governance-knowledge-zone-view.json"), internalKnowledgeZoneView);
    writeJsonFile(path.join(resolvedOutputDir, "governance-pack-prd-draft.json"), packPrdDraft);
    writeJsonFile(path.join(resolvedOutputDir, "governance-pde-input-contract-seed.json"), pdeInputContract);
  }

  return result;
}

module.exports = {
  DEFAULT_GOVERNANCE_QUERIES,
  ingestProjectGovernanceSources,
  retrieveGovernanceEvidence,
  buildProjectGovernancePackSeed,
  buildArchitectureBaselineView,
  buildTaskDecisionView,
  buildValidationEvidenceView,
  buildGovernanceBuildtimeView,
  buildInternalKnowledgeZoneView
};
