"use strict";

const path = require("node:path");

const { sha256 } = require("../dkb/normalization/markdown-frontmatter");
const { buildBoundaryAnswers } = require("../dkb/product/pack-prd-drafter");
const { buildEntryMaturityPolicy } = require("../dkb/product/entry-maturity-policy");
const {
  buildSemanticGradingTrustSnapshot,
  buildBuildStrategyTrustSnapshot
} = require("../dkb/product/trust-snapshot");
const { writeJsonFile } = require("../dkb/registry/persistence");
const {
  mapScoreBand,
  roundScore,
  selectWeightedReviewItems,
  summarizeScoreList
} = require("../dkb/product/scoring");

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function normalizeText(value) {
  return String(value || "").trim();
}

function shortenText(value, maxLength = 180) {
  const text = normalizeText(value);
  if (text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, maxLength)}…`;
}

function normalizeId(value, fallback = "item") {
  const text = normalizeText(value || fallback)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_-]+/gu, "_")
    .replace(/^_+|_+$/gu, "");
  return text || fallback;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value || null));
}

function compactObject(value = {}) {
  return Object.fromEntries(
    Object.entries(value || {}).filter(([, item]) => item !== null && item !== undefined)
  );
}

function summarizeDistribution(values = []) {
  const distribution = {};
  for (const value of values) {
    const normalized = normalizeText(value);
    if (!normalized) {
      continue;
    }
    distribution[normalized] = (distribution[normalized] || 0) + 1;
  }
  return distribution;
}

function incrementDistribution(distribution = {}, value = "") {
  const normalized = normalizeText(value) || "unknown";
  distribution[normalized] = (distribution[normalized] || 0) + 1;
}

function isRemoteConnectorType(connectorType = "") {
  const normalized = normalizeText(connectorType);
  return normalized === "webpage"
    || normalized === "database_record_batch"
    || normalized.startsWith("feishu_")
    || normalized.startsWith("dingtalk_");
}

function isLocalConnectorType(connectorType = "") {
  const normalized = normalizeText(connectorType);
  return normalized === "docx"
    || normalized === "pdf"
    || normalized === "document_directory"
    || normalized === "obsidian_markdown_directory"
    || normalized === "governance_seed_loader"
    || normalized === "internal_knowledge_zone_loader";
}

function inferSourceOriginType({ originPath = "", relativePath = "", connectorType = "" } = {}) {
  const normalizedOriginPath = normalizeText(originPath);
  const normalizedRelativePath = normalizeText(relativePath);
  const normalizedConnectorType = normalizeText(connectorType);

  if (/^https?:\/\//iu.test(normalizedOriginPath)) {
    return "remote_url";
  }
  if (isRemoteConnectorType(normalizedConnectorType)) {
    return "remote_service";
  }
  if (normalizedRelativePath) {
    return "local_directory";
  }
  if (normalizedOriginPath && path.isAbsolute(normalizedOriginPath)) {
    return "local_file";
  }
  if (normalizedOriginPath && /[\\/]/u.test(normalizedOriginPath)) {
    return "local_file";
  }
  if (normalizedConnectorType === "document_directory" || normalizedConnectorType === "obsidian_markdown_directory") {
    return "local_directory";
  }
  if (isLocalConnectorType(normalizedConnectorType)) {
    return "local_file";
  }
  return "unknown_origin";
}

function buildScopeValueSet() {
  return {
    tenantId: [],
    projectId: [],
    domainId: [],
    collectionId: [],
    sourceSetId: []
  };
}

function buildScopeCoverageCounter() {
  return {
    tenantId: 0,
    projectId: 0,
    domainId: 0,
    collectionId: 0,
    sourceSetId: 0
  };
}

function readDeclaredScopeValue(source = {}, key = "") {
  return normalizeText(
    source?.metadata?.[key]
      || source?.frontmatter?.[key]
      || source?.[key]
      || null
  );
}

function pushUniqueValue(target = [], value = "") {
  const normalized = normalizeText(value);
  if (!normalized || target.includes(normalized)) {
    return;
  }
  target.push(normalized);
}

function buildSampleOriginEntry({
  sourceId = null,
  originPath = null,
  sourceType = null,
  connectorType = null
} = {}) {
  return {
    sourceId: normalizeText(sourceId) || null,
    originPath: normalizeText(originPath) || null,
    sourceType: normalizeText(sourceType) || null,
    connectorType: normalizeText(connectorType) || null
  };
}

function summarizeSourceDocumentsForLineage(sourceDocuments = []) {
  const sourceTypeDistribution = {};
  const connectorTypeDistribution = {};
  const originTypeDistribution = {};
  const declaredScopeCoverage = buildScopeCoverageCounter();
  const declaredScopeValues = buildScopeValueSet();
  const sampleOrigins = [];
  const seenSampleKeys = new Set();
  let remoteSourceCount = 0;
  let localSourceCount = 0;
  let unknownSourceCount = 0;

  for (const document of sourceDocuments || []) {
    const sourceType = normalizeText(document?.sourceType || document?.metadata?.sourceType) || "unknown";
    const connectorType = normalizeText(
      document?.metadata?.connectorType
        || document?.frontmatter?.connectorType
        || document?.sourceRegistryRef?.connectorType
        || null
    ) || "unknown";
    const originPath = normalizeText(
      document?.originPath
        || document?.metadata?.sourceUrl
        || document?.metadata?.originPath
        || document?.relativePath
        || null
    );
    const relativePath = normalizeText(document?.relativePath || null);
    const originType = inferSourceOriginType({ originPath, relativePath, connectorType });

    incrementDistribution(sourceTypeDistribution, sourceType);
    incrementDistribution(connectorTypeDistribution, connectorType);
    incrementDistribution(originTypeDistribution, originType);

    if (originType.startsWith("remote")) {
      remoteSourceCount += 1;
    } else if (originType.startsWith("local")) {
      localSourceCount += 1;
    } else {
      unknownSourceCount += 1;
    }

    for (const key of Object.keys(declaredScopeCoverage)) {
      const scopeValue = readDeclaredScopeValue(document, key);
      if (!scopeValue) {
        continue;
      }
      declaredScopeCoverage[key] += 1;
      pushUniqueValue(declaredScopeValues[key], scopeValue);
    }

    const sampleKey = originPath || `${document?.sourceId || "unknown"}:${connectorType}`;
    if (sampleKey && !seenSampleKeys.has(sampleKey) && sampleOrigins.length < 3) {
      seenSampleKeys.add(sampleKey);
      sampleOrigins.push(buildSampleOriginEntry({
        sourceId: document?.sourceId,
        originPath,
        sourceType,
        connectorType
      }));
    }
  }

  return {
    sourceDocumentCount: (sourceDocuments || []).length,
    sourceTypeDistribution,
    connectorTypeDistribution,
    originTypeDistribution,
    remoteSourceCount,
    localSourceCount,
    unknownSourceCount,
    containsRemoteSource: remoteSourceCount > 0,
    mixedSourceTypes: Object.keys(sourceTypeDistribution).length > 1,
    mixedConnectorTypes: Object.keys(connectorTypeDistribution).length > 1,
    declaredScopeCoverage,
    declaredScopeValues,
    sampleOrigins
  };
}

function summarizeSourceRefsForLineage(sourceRefs = []) {
  const sourceTypeDistribution = {};
  const connectorTypeDistribution = {};
  const originTypeDistribution = {};
  const sampleOrigins = [];
  const referencedSourceIds = [];
  const seenSourceIds = new Set();
  const seenSampleKeys = new Set();
  let remoteSourceCount = 0;
  let localSourceCount = 0;
  let unknownSourceCount = 0;

  for (const sourceRef of sourceRefs || []) {
    const sourceId = normalizeText(sourceRef?.sourceId || null);
    const sourceType = normalizeText(
      sourceRef?.sourceRegistryRef?.sourceType
        || sourceRef?.sourceType
        || null
    ) || "unknown";
    const connectorType = normalizeText(
      sourceRef?.sourceRegistryRef?.connectorType
        || sourceRef?.connectorType
        || null
    ) || "unknown";
    const originPath = normalizeText(
      sourceRef?.originPath
        || sourceRef?.sourceRegistryRef?.originRef
        || null
    );
    const relativePath = normalizeText(sourceRef?.relativePath || null);
    const originType = inferSourceOriginType({ originPath, relativePath, connectorType });

    incrementDistribution(sourceTypeDistribution, sourceType);
    incrementDistribution(connectorTypeDistribution, connectorType);
    incrementDistribution(originTypeDistribution, originType);

    if (originType.startsWith("remote")) {
      remoteSourceCount += 1;
    } else if (originType.startsWith("local")) {
      localSourceCount += 1;
    } else {
      unknownSourceCount += 1;
    }

    if (sourceId && !seenSourceIds.has(sourceId)) {
      seenSourceIds.add(sourceId);
      referencedSourceIds.push(sourceId);
    }

    const sampleKey = originPath || `${sourceId || "unknown"}:${connectorType}`;
    if (sampleKey && !seenSampleKeys.has(sampleKey) && sampleOrigins.length < 3) {
      seenSampleKeys.add(sampleKey);
      sampleOrigins.push(buildSampleOriginEntry({
        sourceId,
        originPath,
        sourceType,
        connectorType
      }));
    }
  }

  return {
    referencedSourceCount: referencedSourceIds.length,
    referencedSourceIds,
    referencedSourceTypeDistribution: sourceTypeDistribution,
    referencedConnectorTypeDistribution: connectorTypeDistribution,
    referencedOriginTypeDistribution: originTypeDistribution,
    referencedRemoteSourceCount: remoteSourceCount,
    referencedLocalSourceCount: localSourceCount,
    referencedUnknownSourceCount: unknownSourceCount,
    sampleOrigins
  };
}

function normalizeGovernanceLoopTaskRefs(taskRefs = []) {
  return (Array.isArray(taskRefs) ? taskRefs : [])
    .map((item) => compactObject({
      taskId: normalizeText(item?.taskId) || null,
      queueItemId: normalizeText(item?.queueItemId) || null,
      queueKind: normalizeText(item?.queueKind) || null,
      taskType: normalizeText(item?.taskType) || null,
      taskState: normalizeText(item?.taskState) || null,
      nextActionOwner: normalizeText(item?.nextActionOwner) || null,
      queueSource: normalizeText(item?.queueSource) || null
    }))
    .filter((item) => item.taskId || item.queueItemId);
}

function normalizeGovernanceLoopRef(value = null) {
  if (!value || typeof value !== "object") {
    return null;
  }
  const taskRefs = normalizeGovernanceLoopTaskRefs(value.taskRefs);
  const sampleTaskRefs = Array.isArray(value.sampleTaskRefs) && value.sampleTaskRefs.length > 0
    ? normalizeGovernanceLoopTaskRefs(value.sampleTaskRefs)
    : taskRefs.slice(0, 3);
  return compactObject({
    entryId: value.entryId || null,
    candidateId: value.candidateId || null,
    knowledgeType: value.knowledgeType || null,
    candidateType: value.candidateType || null,
    expressionKind: value.expressionKind || null,
    trustState: value.trustState || null,
    certificationState: value.certificationState || null,
    lifecycleState: value.lifecycleState || null,
    adoptionReadinessState: value.adoptionReadinessState || null,
    sourceAuthorityTier: value.sourceAuthorityTier || null,
    sourceAuthorityBand: value.sourceAuthorityBand || null,
    confidenceBand: value.confidenceBand || null,
    reviewPriorityBand: value.reviewPriorityBand || null,
    maturityScore: Number.isFinite(Number(value.maturityScore)) ? Number(value.maturityScore) : null,
    maturityBand: value.maturityBand || null,
    promotionClass: value.promotionClass || null,
    nextStageHint: value.nextStageHint || null,
    autonomousSuitability: value.autonomousSuitability || null,
    promotionReasonCodes: unique(value.promotionReasonCodes || []),
    adoptionStrategyState: value.adoptionStrategyState || null,
    registryPresenceStatus: value.registryPresenceStatus || null,
    currentStage: value.currentStage || null,
    loopState: value.loopState || null,
    nextAction: value.nextAction || null,
    nextActionOwner: value.nextActionOwner || null,
    automationDisposition: value.automationDisposition || null,
    automationAction: value.automationAction || null,
    eligibleForAutonomousLoop: value.eligibleForAutonomousLoop === true,
    needsHumanAfterAutomation: value.needsHumanAfterAutomation === true,
    queueKinds: unique(value.queueKinds || []),
    taskRefs,
    taskRefCount: Number(value.taskRefCount) || taskRefs.length,
    sampleTaskRefs,
    taskTypeDistribution: value.taskTypeDistribution && typeof value.taskTypeDistribution === "object"
      ? { ...value.taskTypeDistribution }
      : summarizeDistribution(taskRefs.map((item) => item.taskType)),
    taskStateDistribution: value.taskStateDistribution && typeof value.taskStateDistribution === "object"
      ? { ...value.taskStateDistribution }
      : summarizeDistribution(taskRefs.map((item) => item.taskState)),
    taskNextActionOwnerDistribution:
      value.taskNextActionOwnerDistribution && typeof value.taskNextActionOwnerDistribution === "object"
        ? { ...value.taskNextActionOwnerDistribution }
        : summarizeDistribution(taskRefs.map((item) => item.nextActionOwner)),
    taskQueueSourceDistribution:
      value.taskQueueSourceDistribution && typeof value.taskQueueSourceDistribution === "object"
        ? { ...value.taskQueueSourceDistribution }
        : summarizeDistribution(taskRefs.map((item) => item.queueSource)),
    consumerScopes: unique(value.consumerScopes || []),
    evidenceResolution: value.evidenceResolution || null,
    conflictResolution: value.conflictResolution || null,
    requiresHumanDecision: value.requiresHumanDecision === true,
    priority: value.priority || null,
    projectionSource: normalizeText(value.projectionSource)
      || (taskRefs.length > 0 ? "candidate_task_queue_projection" : "entry_state_projection"),
    projectionVersion: normalizeText(value.projectionVersion) || "task_projected_governance_loop_v1"
  });
}

function normalizeLifecycleRef(value = null) {
  if (!value || typeof value !== "object") {
    return null;
  }
  return compactObject({
    sourceCandidateId: value.sourceCandidateId || null,
    sourceCandidateStatus: value.sourceCandidateStatus || null,
    knowledgeType: value.knowledgeType || null,
    candidateType: value.candidateType || null,
    expressionKind: value.expressionKind || null,
    trustState: value.trustState || null,
    certificationState: value.certificationState || null,
    lifecycleState: value.lifecycleState || null,
    adoptionReadinessState: value.adoptionReadinessState || null,
    sourceAuthorityTier: value.sourceAuthorityTier || null,
    sourceAuthorityBand: value.sourceAuthorityBand || null,
    confidenceBand: value.confidenceBand || null,
    reviewPriorityBand: value.reviewPriorityBand || null,
    evidenceWeightBand: value.evidenceWeightBand || null,
    reviewRoutingHint: value.reviewRoutingHint || null,
    adoptionStrategyState: value.adoptionStrategyState || null,
    registryPresenceStatus: value.registryPresenceStatus || null,
    registryPresenceReason: value.registryPresenceReason || null,
    consumerScopes: unique(value.consumerScopes || []),
    knowledgeKey: value.knowledgeKey || null,
    knowledgeObjectRefs: unique(value.knowledgeObjectRefs || []),
    governanceQueueTags: unique(value.governanceQueueTags || [])
  });
}

function getGovernanceLoopTaskRefs(governanceLoopRef = null) {
  return Array.isArray(governanceLoopRef?.taskRefs) ? governanceLoopRef.taskRefs : [];
}

function hasGovernanceLoopTaskOwner(governanceLoopRef = null, owner = "") {
  const normalizedOwner = normalizeText(owner);
  if (!normalizedOwner) {
    return false;
  }
  const distribution = governanceLoopRef?.taskNextActionOwnerDistribution || {};
  if (Number(distribution[normalizedOwner]) > 0) {
    return true;
  }
  return getGovernanceLoopTaskRefs(governanceLoopRef).some((item) => normalizeText(item?.nextActionOwner) === normalizedOwner);
}

function hasGovernanceLoopTaskQueueSource(governanceLoopRef = null, queueSource = "") {
  const normalizedQueueSource = normalizeText(queueSource);
  if (!normalizedQueueSource) {
    return false;
  }
  const distribution = governanceLoopRef?.taskQueueSourceDistribution || {};
  if (Number(distribution[normalizedQueueSource]) > 0) {
    return true;
  }
  return getGovernanceLoopTaskRefs(governanceLoopRef).some((item) => normalizeText(item?.queueSource) === normalizedQueueSource);
}

function governanceLoopSupportsAutonomousResolution(governanceLoopRef = null) {
  return governanceLoopRef?.eligibleForAutonomousLoop === true
    || hasGovernanceLoopTaskOwner(governanceLoopRef, "agent_autonomous")
    || hasGovernanceLoopTaskOwner(governanceLoopRef, "agent_prepare_then_human");
}

function governanceLoopNeedsHumanFollowup(governanceLoopRef = null) {
  return governanceLoopRef?.needsHumanAfterAutomation === true
    || hasGovernanceLoopTaskOwner(governanceLoopRef, "agent_prepare_then_human")
    || hasGovernanceLoopTaskOwner(governanceLoopRef, "human_only");
}

function normalizeCore(statement) {
  return normalizeText(statement)
    .toLowerCase()
    .replace(/应当|应该|必须|需要|要求|规则|规范|标准|不得|禁止|不允许|不能|不可|仅限|除非|请|务必/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, "")
    .trim();
}

function tokenizeStructureText(value = "") {
  return unique(
    normalizeText(value)
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .map((item) => item.trim())
      .filter((item) => item.length >= 2)
      .filter((item) => !/^(必须|应当|应该|需要|要求|规则|规范|标准|不得|禁止|不允许|不能|不可|仅限|除非|请|务必|进行|完成|所有|全部|任何|一律)$/u.test(item))
  );
}

function normalizeScopeFragment(value = "") {
  return normalizeText(value)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "")
    .trim();
}

function extractScopeSegments(statement = "") {
  const text = normalizeText(statement);
  if (!text) {
    return [];
  }

  const matches = text.match(
    /(面向[^，。；,;]+(?:场景|对象|人群|阶段|环节)?|针对[^，。；,;]+(?:场景|对象|人群|阶段|环节)?|适用于[^，。；,;]+|仅限于?[^，。；,;]+|除非[^，。；,;]+|当[^，。；,;]+时|在[^，。；,;]+(?:前|后|中|内)|若[^，。；,;]+|如果[^，。；,;]+|对于[^，。；,;]+(?:场景|对象|流程|阶段)?)/gu
  ) || [];

  return unique(matches.map((item) => normalizeText(item)).filter(Boolean));
}

function extractPolarity(statement = "") {
  const text = normalizeText(statement);
  if (/(不得|禁止|不允许|不能|不可)/u.test(text)) {
    return "must_not";
  }
  if (/(必须|应当|应该|要求|务必|需要)/u.test(text)) {
    return "must";
  }
  return "neutral";
}

function extractActionKey(statement = "") {
  const text = normalizeText(statement);
  const actionPatterns = [
    "复核",
    "审核",
    "校验",
    "验证",
    "检查",
    "核对",
    "确认",
    "提交",
    "整理",
    "补充",
    "建立",
    "接入",
    "输出",
    "执行",
    "推进",
    "保留",
    "记录",
    "登记",
    "同步",
    "归档"
  ];

  for (const action of actionPatterns) {
    if (text.includes(action)) {
      return action;
    }
  }
  return "";
}

function extractSubjectSegments(statement = "") {
  const text = normalizeText(statement);
  const matches = text.match(
    /(面向[^，。；,;]+|针对[^，。；,;]+|对于[^，。；,;]+|由[^，。；,;]+(?:负责|执行|处理)|[^\s，。；,;]+(?:团队|部门|人员|角色|系统|流程|环节))/gu
  ) || [];
  return unique(matches.map((item) => normalizeText(item)).filter(Boolean));
}

function extractObjectTokens(statement = "", actionKey = "") {
  const text = normalizeText(statement);
  if (!text) {
    return [];
  }

  let normalized = text.replace(
    /(面向[^，。；,;]+|针对[^，。；,;]+|适用于[^，。；,;]+|仅限于?[^，。；,;]+|除非[^，。；,;]+|当[^，。；,;]+时|在[^，。；,;]+(?:前|后|中|内)|若[^，。；,;]+|如果[^，。；,;]+)/gu,
    " "
  );
  normalized = normalized.replace(/应当|应该|必须|需要|要求|规则|规范|标准|不得|禁止|不允许|不能|不可|请|务必/gu, " ");
  if (actionKey) {
    normalized = normalized.replace(new RegExp(actionKey, "gu"), " ");
  }
  return tokenizeStructureText(normalized).slice(0, 6);
}

function buildCandidateStructure(candidate = {}) {
  if (candidate.candidateStructure && typeof candidate.candidateStructure === "object") {
    const structure = candidate.candidateStructure;
    return {
      statement: normalizeText(candidate.statement || candidate.label || ""),
      polarity: normalizeText(structure.polarity) || "neutral",
      actionKey: normalizeText(structure.actionKey) || "",
      subjectSegments: unique((structure.subjectSegments || []).map((item) => normalizeText(item)).filter(Boolean)),
      subjectKey: normalizeText((structure.subjectSegments || [])[0] || "") || "",
      objectTokens: unique((structure.objectTokens || []).map((item) => normalizeText(item)).filter(Boolean)),
      scopeSegments: unique((structure.scopeSegments || []).map((item) => normalizeText(item)).filter(Boolean)),
      scopeTokens: unique((structure.scopeTokens || []).map((item) => normalizeScopeFragment(item)).filter(Boolean)),
      anchorTokens: tokenizeStructureText(candidate.statement || candidate.label || ""),
      titlePathTokens: unique(
        (candidate.sourceRefs || [])
          .flatMap((item) => Array.isArray(item?.titlePath) ? item.titlePath : [])
          .map((item) => normalizeScopeFragment(item))
          .filter(Boolean)
      ),
      knowledgeLabels: unique(
        (candidate.knowledgeObjectRefs || [])
          .map((item) => normalizeText(item?.label))
          .filter(Boolean)
      ),
      knowledgeTypes: unique(
        (candidate.knowledgeObjectRefs || [])
          .map((item) => normalizeText(item?.objectType))
          .filter(Boolean)
      ),
      hasExplicitScope: structure.hasExplicitScope === true,
      hasStructuredBoundary: structure.hasStructuredBoundary === true,
      structureSignature: normalizeText(structure.structureSignature) || "",
      comparisonSignature: normalizeText(structure.comparisonSignature) || "",
      duplicateSignature: unique([
        normalizeText(structure.polarity) || "neutral",
        normalizeText(structure.structureSignature) || "",
        ...(structure.scopeTokens || []).map((item) => normalizeScopeFragment(item))
      ].filter(Boolean)).join("|")
    };
  }
  const statement = normalizeText(candidate.statement || candidate.label || "");
  const actionKey = extractActionKey(statement);
  const polarity = extractPolarity(statement);
  const scopeSegments = extractScopeSegments(statement);
  const subjectSegments = extractSubjectSegments(statement);
  const knowledgeLabels = unique(
    (candidate.knowledgeObjectRefs || [])
      .map((item) => normalizeText(item?.label))
      .filter(Boolean)
  );
  const knowledgeTypes = unique(
    (candidate.knowledgeObjectRefs || [])
      .map((item) => normalizeText(item?.objectType))
      .filter(Boolean)
  );
  const objectTokens = extractObjectTokens(statement, actionKey);
  const anchorTokens = tokenizeStructureText(statement);
  const structuralTokens = unique([
    ...subjectSegments.map((item) => normalizeScopeFragment(item)),
    normalizeScopeFragment(actionKey),
    ...objectTokens.map((item) => normalizeScopeFragment(item))
  ].filter(Boolean));
  const scopeTokens = unique(scopeSegments.map((item) => normalizeScopeFragment(item)).filter(Boolean));
  const titlePathTokens = unique(
    (candidate.sourceRefs || [])
      .flatMap((item) => Array.isArray(item?.titlePath) ? item.titlePath : [])
      .map((item) => normalizeScopeFragment(item))
      .filter(Boolean)
  );
  const subjectKey = structuralTokens.find(Boolean) || "";
  const structureSignature = structuralTokens.length >= 2
    ? structuralTokens.join("|")
    : "";
  const comparisonSignature = unique([
    normalizeScopeFragment(actionKey),
    ...objectTokens.map((item) => normalizeScopeFragment(item))
  ].filter(Boolean)).join("|");
  const duplicateSignature = unique([
    polarity,
    structureSignature,
    ...scopeTokens
  ].filter(Boolean)).join("|");
  const hasExplicitScope = scopeSegments.length > 0;
  const hasTypedKnowledgeContext = knowledgeTypes.some((item) => ["actor", "system", "process", "artifact", "policy"].includes(item));
  const hasStructuredBoundary = hasExplicitScope
    || (
      hasTypedKnowledgeContext
      && subjectSegments.length > 0
      && Boolean(actionKey)
      && objectTokens.length > 0
    );

  return {
    statement,
    polarity,
    actionKey,
    subjectSegments,
    subjectKey,
    objectTokens,
    scopeSegments,
    scopeTokens,
    anchorTokens,
    titlePathTokens,
    knowledgeLabels,
    knowledgeTypes,
    hasExplicitScope,
    hasStructuredBoundary,
    structureSignature,
    comparisonSignature,
    duplicateSignature
  };
}

function haveOverlap(left = [], right = []) {
  if (!left.length || !right.length) {
    return false;
  }
  const rightSet = new Set(right);
  return left.some((item) => rightSet.has(item));
}

function areScopeSegmentsCompatible(leftStructure, rightStructure) {
  if (!leftStructure.hasExplicitScope && !rightStructure.hasExplicitScope) {
    return true;
  }
  if (leftStructure.hasExplicitScope !== rightStructure.hasExplicitScope) {
    return false;
  }
  return haveOverlap(leftStructure.scopeTokens, rightStructure.scopeTokens);
}

function flattenCandidates(candidatePool = {}) {
  return [
    ...(candidatePool.candidateFacts || []),
    ...(candidatePool.candidateRules || []),
    ...(candidatePool.candidateActionPoints || []),
    ...(candidatePool.candidateConstraints || [])
  ];
}

function inferAuthorityRank(authorityLevel) {
  const level = normalizeText(authorityLevel || "C").toUpperCase();
  if (level === "A") {
    return 4;
  }
  if (level === "B") {
    return 3;
  }
  if (level === "C") {
    return 2;
  }
  return 1;
}

function isRequiredPointLike(statement) {
  return /required point|必填|必须包含|必须完成|务必|清单|动作点|提交|确认|复核|验收|补充/u.test(statement);
}

function isValidationLike(statement) {
  return /校验|验证|验收|检查|核对|审核|trace|验证条件/u.test(statement);
}

function isPromptHintLike(statement) {
  return /提示|表达|措辞|口吻|文案|语气|示例话术|写法/u.test(statement);
}

function isRejectForPackCandidate(candidate) {
  return candidate.status === "rejected_for_pack"
    || /直接.*(?:写入|进入|变成).*(?:Pack|主链|运行期)|线上规则|正式规则/u.test(candidate.statement || "");
}

function isScopeBroad(statement) {
  return /所有|任何|全部|一律|永远|通用适用|全局适用/u.test(statement);
}

function hasScopeHint(candidate) {
  const structure = buildCandidateStructure(candidate);
  return structure.hasStructuredBoundary;
}

function hasKnowledgeObjectContext(candidate) {
  const refs = Array.isArray(candidate.knowledgeObjectRefs) ? candidate.knowledgeObjectRefs : [];
  if (refs.length < 2) {
    return false;
  }
  const objectTypes = unique(refs.map((item) => normalizeText(item.objectType)).filter(Boolean));
  return objectTypes.some((item) => ["actor", "system", "process", "artifact", "policy"].includes(item));
}

const ALLOWED_PDE_CLASSES = [
  "reject_for_pack",
  "non_pack_material",
  "source_fact",
  "constraint_candidate",
  "action_obligation_candidate",
  "prompt_hint_candidate",
  "validation_candidate",
  "business_rule_candidate"
];

const ALLOWED_EVIDENCE_STATUSES = [
  "insufficient",
  "needs_more_evidence",
  "source_only",
  "sufficient_for_review"
];

const ALLOWED_CONFLICT_STATUSES = [
  "none",
  "possible_duplicate",
  "possible_conflict",
  "contradiction_candidate"
];

const ALLOWED_SCOPE_STATUSES = [
  "scope_clear",
  "scope_missing",
  "scope_too_broad",
  "scope_conflict"
];

function clampScore(value, min = 0, max = 1) {
  const score = Number(value);
  if (!Number.isFinite(score)) {
    return null;
  }
  if (score < min) {
    return min;
  }
  if (score > max) {
    return max;
  }
  return score;
}

function validateAllowedValue(fieldName, value, allowedValues) {
  if (!value) {
    return null;
  }
  const normalizedValue = normalizeText(value);
  if (!allowedValues.includes(normalizedValue)) {
    throw new Error(`${fieldName} 包含不支持的值：${normalizedValue}`);
  }
  return normalizedValue;
}

function normalizeSemanticAdvisory(advisory = {}, index = 0) {
  const candidateId = normalizeText(advisory.candidateId);
  if (!candidateId) {
    throw new Error(`semanticAdvisories[${index}] 缺少 candidateId。`);
  }

  const suggestedPdeClass = validateAllowedValue(
    `semanticAdvisories[${index}].suggestedPdeClass`,
    advisory.suggestedPdeClass,
    ALLOWED_PDE_CLASSES
  );
  const suggestedScopeStatus = validateAllowedValue(
    `semanticAdvisories[${index}].suggestedScopeStatus`,
    advisory.suggestedScopeStatus,
    ALLOWED_SCOPE_STATUSES
  );
  const suggestedConflictStatus = validateAllowedValue(
    `semanticAdvisories[${index}].suggestedConflictStatus`,
    advisory.suggestedConflictStatus,
    ALLOWED_CONFLICT_STATUSES
  );
  const suggestedEvidenceStatus = validateAllowedValue(
    `semanticAdvisories[${index}].suggestedEvidenceStatus`,
    advisory.suggestedEvidenceStatus,
    ALLOWED_EVIDENCE_STATUSES
  );

  if (
    !suggestedPdeClass
    && !suggestedScopeStatus
    && !suggestedConflictStatus
    && !suggestedEvidenceStatus
  ) {
    throw new Error(`semanticAdvisories[${index}] 至少需要提供一个建议字段。`);
  }

  const reason = normalizeText(advisory.reason);
  if (!reason) {
    throw new Error(`semanticAdvisories[${index}] 缺少 reason。`);
  }

  return {
    candidateId,
    suggestedPdeClass,
    suggestedScopeStatus,
    suggestedConflictStatus,
    suggestedEvidenceStatus,
    reason,
    confidence: clampScore(advisory.confidence),
    reviewHints: unique((advisory.reviewHints || []).map((item) => normalizeText(item)).filter(Boolean))
  };
}

function inferAuthoritySupportScore(authorityRank = 1) {
  if (authorityRank >= 4) {
    return 0.96;
  }
  if (authorityRank >= 3) {
    return 0.78;
  }
  if (authorityRank >= 2) {
    return 0.54;
  }
  return 0.28;
}

function inferEvidenceSupportScore(candidate = {}) {
  const evidenceRefCount = Array.isArray(candidate.evidenceIds) ? candidate.evidenceIds.length : 0;
  const sourceRefCount = Array.isArray(candidate.sourceRefs) ? candidate.sourceRefs.length : 0;
  const sourceAuthorityScore = clampScore(candidate.sourceAuthorityScore);
  const baseline = evidenceRefCount > 0 ? 0.72 : 0.24;
  const sourceRefBoost = sourceRefCount > 0 ? 0.12 : 0;
  const authorityBoost = sourceAuthorityScore != null ? sourceAuthorityScore * 0.12 : 0;
  return roundScore(Math.min(1, baseline + sourceRefBoost + authorityBoost));
}

function inferStructureSupportScore(candidate = {}, candidateStructure = {}) {
  const statement = normalizeText(candidate.statement || candidate.label || "");
  let score = 0.18;
  if (candidateStructure.actionKey) {
    score += 0.16;
  }
  if (candidateStructure.hasExplicitScope === true) {
    score += 0.2;
  }
  if (candidateStructure.hasStructuredBoundary === true) {
    score += 0.18;
  }
  if ((candidateStructure.objectTokens || []).length > 0) {
    score += 0.1;
  }
  if ((candidateStructure.subjectSegments || []).length > 0) {
    score += 0.08;
  }
  if (Array.isArray(candidate.knowledgeObjectRefs) && candidate.knowledgeObjectRefs.length > 0) {
    score += 0.06;
  }
  if (
    Array.isArray(candidate.sourceRefs)
    && candidate.sourceRefs.some((item) => Array.isArray(item?.titlePath) && item.titlePath.length > 1)
  ) {
    score += 0.06;
  }
  if (statement && statement.length <= 12 && candidateStructure.actionKey) {
    score += 0.05;
  }
  if (isScopeBroad(statement)) {
    score -= 0.18;
  }
  return roundScore(Math.max(0, Math.min(1, score)));
}

function buildSemanticAdvisorySupportProfile({
  candidate = {},
  candidateStructure = {},
  authorityRank = 1,
  governanceResolution = null
} = {}) {
  const authoritySupport = inferAuthoritySupportScore(authorityRank);
  const evidenceSupport = inferEvidenceSupportScore(candidate);
  const structureSupport = inferStructureSupportScore(candidate, candidateStructure);
  const governanceSupport = (
    governanceResolution?.evidenceResolution === "verified_with_public_evidence"
    || governanceResolution?.evidenceResolution === "verified"
  )
    ? 0.92
    : governanceResolution?.evidenceResolution === "partially_verified"
      ? 0.62
      : 0.42;
  const overallSupportScore = roundScore(
    authoritySupport * 0.24
    + evidenceSupport * 0.28
    + structureSupport * 0.3
    + governanceSupport * 0.18
  );

  return {
    authoritySupport,
    evidenceSupport,
    structureSupport,
    governanceSupport,
    overallSupportScore
  };
}

function inferEvidenceStatusByRank(rank = 0) {
  if (rank >= 4) {
    return "sufficient_for_review";
  }
  if (rank >= 3) {
    return "source_only";
  }
  if (rank >= 2) {
    return "needs_more_evidence";
  }
  return "insufficient";
}

function isScopeClearPromotionAllowed({
  currentScopeStatus = "",
  candidate = {},
  candidateStructure = {},
  supportProfile = {},
  confidence = 0.6
} = {}) {
  if (currentScopeStatus === "scope_conflict" || currentScopeStatus === "scope_too_broad") {
    return false;
  }
  if (candidateStructure.hasExplicitScope === true || candidateStructure.hasStructuredBoundary === true) {
    return confidence >= 0.72 && supportProfile.overallSupportScore >= 0.58;
  }
  const statement = normalizeText(candidate.statement || candidate.label || "");
  const conciseSingleAction = (
    statement.length <= 12
    && candidateStructure.actionKey
    && isScopeBroad(statement) === false
  );
  const evidenceBackedShortForm = (
    conciseSingleAction
    && supportProfile.evidenceSupport >= 0.78
    && confidence >= 0.58
    && supportProfile.overallSupportScore >= 0.5
  );
  if (evidenceBackedShortForm) {
    return true;
  }
  return conciseSingleAction
    && confidence >= 0.82
    && supportProfile.structureSupport >= 0.38
    && supportProfile.evidenceSupport >= 0.68;
}

function isConservativeScopeShift(currentScopeStatus = "", nextScopeStatus = "") {
  return currentScopeStatus === "scope_clear"
    || nextScopeStatus === "scope_conflict"
    || nextScopeStatus === "scope_too_broad"
    || nextScopeStatus === "scope_missing";
}

function isConservativeConflictShift(currentConflictStatus = "", nextConflictStatus = "") {
  return currentConflictStatus === "none"
    || nextConflictStatus === "possible_conflict"
    || nextConflictStatus === "possible_duplicate"
    || nextConflictStatus === "contradiction_candidate";
}

function classifyPdeClassFamily(pdeClass = "") {
  if (pdeClass === "reject_for_pack") {
    return "blocked";
  }
  if (pdeClass === "source_fact") {
    return "fact";
  }
  if (pdeClass === "prompt_hint_candidate" || pdeClass === "non_pack_material") {
    return "hint";
  }
  return "rule";
}

function isCompatiblePdeClassShift(currentPdeClass = "", nextPdeClass = "", candidate = {}, candidateStructure = {}) {
  if (!nextPdeClass || currentPdeClass === nextPdeClass) {
    return true;
  }
  if (currentPdeClass === "reject_for_pack" && nextPdeClass !== "reject_for_pack") {
    return false;
  }
  if (nextPdeClass === "reject_for_pack") {
    return true;
  }
  if (nextPdeClass === "source_fact") {
    return candidate.candidateType === "fact";
  }
  if (nextPdeClass === "constraint_candidate") {
    return candidate.candidateType === "constraint";
  }
  if (nextPdeClass === "action_obligation_candidate") {
    return candidate.candidateType === "action_point" || Boolean(candidateStructure.actionKey);
  }
  if (nextPdeClass === "validation_candidate") {
    return isValidationLike(candidate.statement || "");
  }
  return true;
}

function buildSemanticAdvisoryFusion({
  candidate = {},
  candidateStructure = {},
  authorityRank = 1,
  governanceResolution = null,
  pdeClass,
  evidenceStatus,
  conflictStatus,
  scopeStatus,
  semanticAdvisory = null
}) {
  if (!semanticAdvisory) {
    return {
      pdeClass,
      evidenceStatus,
      conflictStatus,
      scopeStatus,
      semanticAdvisoryFusion: null
    };
  }

  const confidence = semanticAdvisory.confidence == null
    ? 0.6
    : (clampScore(semanticAdvisory.confidence, 0, 1) ?? 0.6);
  const supportProfile = buildSemanticAdvisorySupportProfile({
    candidate,
    candidateStructure,
    authorityRank,
    governanceResolution
  });
  const acceptedFields = [];
  const rejectedFields = [];
  let nextPdeClass = pdeClass;
  let nextEvidenceStatus = evidenceStatus;
  let nextConflictStatus = conflictStatus;
  let nextScopeStatus = scopeStatus;

  const acceptField = (field, from, to) => {
    acceptedFields.push({ field, from, to });
  };
  const rejectField = (field, from, to, reasonCode) => {
    rejectedFields.push({ field, from, to, reasonCode });
  };

  if (semanticAdvisory.suggestedPdeClass && semanticAdvisory.suggestedPdeClass !== pdeClass) {
    const targetFamily = classifyPdeClassFamily(semanticAdvisory.suggestedPdeClass);
    const currentFamily = classifyPdeClassFamily(pdeClass);
    const promotiveShift = currentFamily === "hint" && (targetFamily === "rule" || targetFamily === "fact");
    const conservativeShift = targetFamily === "blocked" || (currentFamily === "rule" && targetFamily === "hint");
    const compatible = isCompatiblePdeClassShift(
      pdeClass,
      semanticAdvisory.suggestedPdeClass,
      candidate,
      candidateStructure
    );
    const threshold = promotiveShift
      ? { confidence: 0.8, support: 0.66 }
      : conservativeShift
        ? { confidence: 0.58, support: 0.42 }
        : { confidence: 0.7, support: 0.56 };
    if (
      compatible
      && confidence >= threshold.confidence
      && supportProfile.overallSupportScore >= threshold.support
    ) {
      nextPdeClass = semanticAdvisory.suggestedPdeClass;
      acceptField("pdeClass", pdeClass, nextPdeClass);
    } else {
      rejectField("pdeClass", pdeClass, semanticAdvisory.suggestedPdeClass, compatible ? "insufficient_support" : "incompatible_shift");
    }
  }

  if (semanticAdvisory.suggestedEvidenceStatus && semanticAdvisory.suggestedEvidenceStatus !== evidenceStatus) {
    const currentRank = inferEvidenceStatusRank(evidenceStatus);
    const targetRank = inferEvidenceStatusRank(semanticAdvisory.suggestedEvidenceStatus);
    const evidenceRefCount = Array.isArray(candidate.evidenceIds) ? candidate.evidenceIds.length : 0;
    let maxPromotableRank = currentRank;
    if (confidence >= 0.58 && (supportProfile.overallSupportScore >= 0.6 || evidenceRefCount > 0)) {
      maxPromotableRank = Math.max(maxPromotableRank, currentRank + 1);
    }
    if (
      confidence >= 0.8
      && supportProfile.overallSupportScore >= 0.64
      && (authorityRank >= 3 || evidenceRefCount > 0)
    ) {
      maxPromotableRank = Math.max(maxPromotableRank, currentRank + 2);
    }
    if (
      governanceResolution?.evidenceResolution === "verified"
      || governanceResolution?.evidenceResolution === "verified_with_public_evidence"
    ) {
      maxPromotableRank = 4;
    }
    if (targetRank <= currentRank) {
      if (confidence >= 0.56) {
        nextEvidenceStatus = semanticAdvisory.suggestedEvidenceStatus;
        acceptField("evidenceStatus", evidenceStatus, nextEvidenceStatus);
      } else {
        rejectField("evidenceStatus", evidenceStatus, semanticAdvisory.suggestedEvidenceStatus, "insufficient_confidence");
      }
    } else {
      const acceptedRank = Math.min(targetRank, maxPromotableRank);
      if (acceptedRank > currentRank) {
        nextEvidenceStatus = inferEvidenceStatusByRank(acceptedRank);
        acceptField("evidenceStatus", evidenceStatus, nextEvidenceStatus);
        if (acceptedRank < targetRank) {
          rejectField("evidenceStatus", nextEvidenceStatus, semanticAdvisory.suggestedEvidenceStatus, "bounded_promotion");
        }
      } else {
        rejectField("evidenceStatus", evidenceStatus, semanticAdvisory.suggestedEvidenceStatus, "unsupported_promotion");
      }
    }
  }

  if (semanticAdvisory.suggestedConflictStatus && semanticAdvisory.suggestedConflictStatus !== conflictStatus) {
    if (semanticAdvisory.suggestedConflictStatus === "none") {
      if (conflictStatus === "contradiction_candidate") {
        rejectField("conflictStatus", conflictStatus, "none", "requires_governance_resolution");
      } else if (
        confidence >= 0.78
        && supportProfile.structureSupport >= 0.52
        && supportProfile.overallSupportScore >= 0.64
      ) {
        nextConflictStatus = "none";
        acceptField("conflictStatus", conflictStatus, nextConflictStatus);
      } else {
        rejectField("conflictStatus", conflictStatus, "none", "insufficient_support");
      }
    } else if (isConservativeConflictShift(conflictStatus, semanticAdvisory.suggestedConflictStatus) && confidence >= 0.56) {
      nextConflictStatus = semanticAdvisory.suggestedConflictStatus;
      acceptField("conflictStatus", conflictStatus, nextConflictStatus);
    } else {
      rejectField("conflictStatus", conflictStatus, semanticAdvisory.suggestedConflictStatus, "unsafe_conflict_clearance");
    }
  }

  if (semanticAdvisory.suggestedScopeStatus && semanticAdvisory.suggestedScopeStatus !== scopeStatus) {
    if (semanticAdvisory.suggestedScopeStatus === "scope_clear") {
      if (isScopeClearPromotionAllowed({
        currentScopeStatus: scopeStatus,
        candidate,
        candidateStructure,
        supportProfile,
        confidence
      })) {
        nextScopeStatus = "scope_clear";
        acceptField("scopeStatus", scopeStatus, nextScopeStatus);
      } else {
        rejectField("scopeStatus", scopeStatus, "scope_clear", "insufficient_scope_support");
      }
    } else if (isConservativeScopeShift(scopeStatus, semanticAdvisory.suggestedScopeStatus) && confidence >= 0.56) {
      nextScopeStatus = semanticAdvisory.suggestedScopeStatus;
      acceptField("scopeStatus", scopeStatus, nextScopeStatus);
    } else {
      rejectField("scopeStatus", scopeStatus, semanticAdvisory.suggestedScopeStatus, "unsafe_scope_clearance");
    }
  }

  const influenceScore = roundScore(
    Math.min(
      1,
      (acceptedFields.length * 0.22)
      + (supportProfile.overallSupportScore * 0.42)
      + (confidence * 0.36)
    )
  );

  return {
    pdeClass: nextPdeClass,
    evidenceStatus: nextEvidenceStatus,
    conflictStatus: nextConflictStatus,
    scopeStatus: nextScopeStatus,
    semanticAdvisoryFusion: {
      supportProfile,
      confidence,
      appliedFieldCount: acceptedFields.length,
      rejectedFieldCount: rejectedFields.length,
      acceptedFields,
      rejectedFields,
      influenceScore
    }
  };
}

function buildSemanticAdvisoryMap(semanticAdvisories = null) {
  if (semanticAdvisories == null) {
    return null;
  }
  if (!Array.isArray(semanticAdvisories)) {
    throw new Error("buildPdeSemanticGrading 传入 semanticAdvisories 时，必须是数组。");
  }

  const advisoryMap = new Map();
  semanticAdvisories.forEach((item, index) => {
    const advisory = normalizeSemanticAdvisory(item, index);
    if (advisoryMap.has(advisory.candidateId)) {
      throw new Error(`semanticAdvisories 中存在重复的 candidateId：${advisory.candidateId}`);
    }
    advisoryMap.set(advisory.candidateId, advisory);
  });
  return advisoryMap;
}

function buildConflictMaps(candidates = [], candidatePool = {}) {
  const byCore = new Map();
  const byStructureSignature = new Map();
  const byComparisonSignature = new Map();
  const conflictHintByCandidateId = new Map();
  const structureByCandidateId = new Map();

  for (const hint of candidatePool.conflictHints || []) {
    for (const candidateId of hint.candidateIds || []) {
      conflictHintByCandidateId.set(candidateId, hint);
    }
  }

  for (const candidate of candidates) {
    const structure = buildCandidateStructure(candidate);
    structureByCandidateId.set(candidate.candidateId, structure);
    const core = normalizeCore(candidate.statement || candidate.label || "");
    if (core.length < 4) {
      if (structure.structureSignature) {
        const structureList = byStructureSignature.get(structure.structureSignature) || [];
        structureList.push(candidate);
        byStructureSignature.set(structure.structureSignature, structureList);
      }
      if (structure.comparisonSignature) {
        const comparisonList = byComparisonSignature.get(structure.comparisonSignature) || [];
        comparisonList.push(candidate);
        byComparisonSignature.set(structure.comparisonSignature, comparisonList);
      }
      continue;
    }
    const list = byCore.get(core) || [];
    list.push(candidate);
    byCore.set(core, list);
    if (structure.structureSignature) {
      const structureList = byStructureSignature.get(structure.structureSignature) || [];
      structureList.push(candidate);
      byStructureSignature.set(structure.structureSignature, structureList);
    }
    if (structure.comparisonSignature) {
      const comparisonList = byComparisonSignature.get(structure.comparisonSignature) || [];
      comparisonList.push(candidate);
      byComparisonSignature.set(structure.comparisonSignature, comparisonList);
    }
  }

  return {
    byCore,
    byStructureSignature,
    byComparisonSignature,
    conflictHintByCandidateId,
    structureByCandidateId
  };
}

function inferPdeClass(candidate) {
  if (isRejectForPackCandidate(candidate)) {
    return "reject_for_pack";
  }
  if (candidate.status === "insufficient_evidence") {
    return candidate.candidateType === "fact" ? "non_pack_material" : "prompt_hint_candidate";
  }
  if (candidate.candidateType === "fact") {
    return "source_fact";
  }
  if (candidate.candidateType === "constraint") {
    return "constraint_candidate";
  }
  if (candidate.candidateType === "action_point") {
    return "action_obligation_candidate";
  }
  if (isPromptHintLike(candidate.statement || "")) {
    return "prompt_hint_candidate";
  }
  if (isValidationLike(candidate.statement || "")) {
    return "validation_candidate";
  }
  return "business_rule_candidate";
}

function inferEvidenceStatus(candidate, authorityRank) {
  if (candidate.status === "insufficient_evidence" || (candidate.evidenceIds || []).length === 0) {
    return "insufficient";
  }
  if (authorityRank <= 2) {
    return "needs_more_evidence";
  }
  if (authorityRank === 3 && candidate.candidateType !== "fact") {
    return "source_only";
  }
  return "sufficient_for_review";
}

function inferEvidenceStatusRank(evidenceStatus) {
  const status = normalizeText(evidenceStatus);
  if (status === "sufficient_for_review") {
    return 4;
  }
  if (status === "source_only") {
    return 3;
  }
  if (status === "needs_more_evidence") {
    return 2;
  }
  if (status === "insufficient") {
    return 1;
  }
  return 0;
}

function pickStrongerEvidenceStatus(currentStatus, nextStatus) {
  return inferEvidenceStatusRank(nextStatus) > inferEvidenceStatusRank(currentStatus)
    ? nextStatus
    : currentStatus;
}

function inferConflictStatus(candidate, conflictMaps) {
  const hint = conflictMaps.conflictHintByCandidateId.get(candidate.candidateId);
  if (hint) {
    return "contradiction_candidate";
  }
  const structure = conflictMaps.structureByCandidateId.get(candidate.candidateId) || buildCandidateStructure(candidate);
  const peerSets = [];
  if (structure.structureSignature) {
    peerSets.push(conflictMaps.byStructureSignature.get(structure.structureSignature) || []);
  }
  if (structure.comparisonSignature) {
    peerSets.push(conflictMaps.byComparisonSignature.get(structure.comparisonSignature) || []);
  }
  const core = normalizeCore(candidate.statement || candidate.label || "");
  if (core) {
    peerSets.push(conflictMaps.byCore.get(core) || []);
  }
  const peerCandidates = unique(
    peerSets
      .flatMap((items) => items || [])
      .filter((item) => item && item.candidateId !== candidate.candidateId)
  );
  if (peerCandidates.length === 0) {
    return "none";
  }

  let possibleDuplicate = false;
  let possibleConflict = false;
  for (const peer of peerCandidates) {
    const peerStructure = conflictMaps.structureByCandidateId.get(peer.candidateId) || buildCandidateStructure(peer);
    const sameStructure = Boolean(structure.structureSignature)
      && structure.structureSignature === peerStructure.structureSignature;
    const sameComparison = Boolean(structure.comparisonSignature)
      && structure.comparisonSignature === peerStructure.comparisonSignature;
    const sameScope = areScopeSegmentsCompatible(structure, peerStructure);
    const explicitScopeDisagreement = structure.hasExplicitScope
      && peerStructure.hasExplicitScope
      && !sameScope;
    const samePolarity = structure.polarity !== "neutral" && structure.polarity === peerStructure.polarity;
    const oppositePolarity = structure.polarity !== "neutral"
      && peerStructure.polarity !== "neutral"
      && structure.polarity !== peerStructure.polarity;

    if (sameStructure && oppositePolarity && sameScope) {
      return "contradiction_candidate";
    }
    if (sameStructure && samePolarity && sameScope) {
      possibleDuplicate = true;
      continue;
    }
    if (sameComparison && oppositePolarity) {
      if (explicitScopeDisagreement) {
        continue;
      }
      possibleConflict = true;
      continue;
    }
    if (sameStructure && !sameScope) {
      if (explicitScopeDisagreement) {
        continue;
      }
      possibleConflict = true;
      continue;
    }
  }
  if (possibleDuplicate) {
    return "possible_duplicate";
  }
  if (possibleConflict) {
    return "possible_conflict";
  }
  return "none";
}

function inferScopeStatus(candidate, conflictStatus) {
  if (conflictStatus === "contradiction_candidate" || conflictStatus === "possible_conflict") {
    return "scope_conflict";
  }
  if (isScopeBroad(candidate.statement || "")) {
    return "scope_too_broad";
  }
  const structure = buildCandidateStructure(candidate);
  if (
    ["rule", "constraint", "action_point"].includes(candidate.candidateType)
    && !structure.hasStructuredBoundary
    && !hasKnowledgeObjectContext(candidate)
  ) {
    return "scope_missing";
  }
  return "scope_clear";
}

function inferRuleStrength(candidate, pdeClass, evidenceStatus, scopeStatus, authorityRank) {
  if (pdeClass === "reject_for_pack" || pdeClass === "non_pack_material") {
    return "not_a_rule";
  }
  if (pdeClass === "source_fact") {
    return "informational";
  }
  if (pdeClass === "prompt_hint_candidate") {
    return "weak_hint";
  }
  if (evidenceStatus === "insufficient") {
    return "weak_hint";
  }
  if (pdeClass === "action_obligation_candidate" || isRequiredPointLike(candidate.statement || "")) {
    return "conditional_rule_candidate";
  }
  if (authorityRank <= 2) {
    return "conditional_rule_candidate";
  }
  if (scopeStatus !== "scope_clear") {
    return "conditional_rule_candidate";
  }
  if (candidate.candidateType === "constraint") {
    return "blocking_rule_candidate_needs_review";
  }
  return "strong_rule_candidate";
}

function inferReviewLane(pdeClass, evidenceStatus, scopeStatus, conflictStatus) {
  if (pdeClass === "reject_for_pack") {
    return "reject_from_pack";
  }
  if (conflictStatus !== "none") {
    return "conflict_review";
  }
  if (evidenceStatus === "insufficient" || evidenceStatus === "needs_more_evidence") {
    return "needs_evidence";
  }
  if (scopeStatus !== "scope_clear") {
    return "needs_boundary";
  }
  return "ready_for_pde_review";
}

function inferDpfEligibility(
  candidate,
  ruleStrength,
  reviewLane,
  authorityRank,
  candidateStructure = null,
  governanceResolution = null
) {
  return buildEntryMaturityPolicy({
    candidateType: candidate.candidateType,
    authorityRank,
    ruleStrength,
    reviewLane,
    evidenceStatus: candidate.evidenceStatus,
    scopeStatus: candidate.scopeStatus,
    conflictStatus: candidate.conflictStatus,
    candidateStructure,
    governanceResolution,
    reviewRoutingHint: candidate.reviewRoutingHint
  }).dpfEligibility;
}

function inferRecommendedDecision(pdeClass, reviewLane, dpfEligibility) {
  if (pdeClass === "reject_for_pack") {
    return "reject_candidate";
  }
  if (reviewLane === "needs_evidence") {
    return "collect_more_evidence";
  }
  if (reviewLane === "needs_boundary") {
    return "clarify_scope";
  }
  if (reviewLane === "conflict_review") {
    return "request_conflict_review";
  }
  if (dpfEligibility === "eligible_after_human_approval") {
    return "hold_for_human_approval";
  }
  if (dpfEligibility === "eligible_after_pde_review") {
    return "advance_to_pde_review";
  }
  return "keep_as_reference_only";
}

function buildReasons(candidate, derived) {
  const reasons = [];
  reasons.push(candidate.reviewReason || "该候选来自建包期候选池，仍需 PDE 分级。");
  if (derived.semanticAdvisory?.reason) {
    reasons.push(`结构化判定建议认为：${derived.semanticAdvisory.reason}`);
  }
  if (derived.pdeClass === "reject_for_pack") {
    reasons.push("候选包含试图直接写入 Pack 或主链的表达，本轮必须拒绝进入 Pack。");
  }
  if (candidate.candidateType === "action_point" || isRequiredPointLike(candidate.statement || "")) {
    reasons.push("该候选带有动作点或 required point 特征，只能按义务候选处理，不能直接判成 blocking 规则。");
  }
  if (derived.evidenceStatus === "needs_more_evidence") {
    reasons.push("当前来源等级或证据密度不足，需要补充更高优先级证据后再审查。");
  }
  if (derived.scopeStatus === "scope_missing") {
    reasons.push("当前候选适用范围不够清楚，需要明确适用场景、对象或阶段。");
  }
  if (derived.scopeStatus === "scope_too_broad") {
    reasons.push("当前候选表述过宽，容易被误用成通用主链规则。");
  }
  if (derived.conflictStatus === "possible_duplicate") {
    reasons.push("当前候选与其他候选表达相近，可能是重复候选，需要人工去重。");
  }
  if (derived.conflictStatus === "possible_conflict" || derived.conflictStatus === "contradiction_candidate") {
    reasons.push("当前候选与其他候选存在潜在冲突，只能做冲突标注，不能直接裁决。");
  }
  if (inferAuthorityRank(candidate.authorityLevel) <= 2) {
    reasons.push("当前来源等级为 C 或 D，不能直接提升为强规则，只能等待 PDE 与人工复核。");
  }
  if (derived.governanceResolution) {
    if (["verified", "verified_with_public_evidence"].includes(derived.governanceResolution.evidenceResolution)) {
      reasons.push("多 agent 证据推进结果显示该候选已有补证结论，可进入下一轮 PDE 审查。");
    }
    if (derived.governanceResolution.evidenceResolution === "partially_verified") {
      reasons.push("多 agent 证据推进结果显示该候选已有部分公开佐证，但还不能直接视为补证完成。");
    }
    if (derived.governanceResolution.evidenceResolution === "unresolved_gap") {
      reasons.push("多 agent 证据推进结果显示该候选仍存在未解决证据缺口。");
    }
    if (derived.governanceResolution.conflictResolution === "confirmed_conflict") {
      reasons.push("多 agent 冲突审查已确认该候选存在真实冲突，当前仍不能直接进入候选编译。");
    }
    if (derived.governanceResolution.conflictResolution === "boundary_conflict") {
      reasons.push("多 agent 冲突审查把该候选归入边界冲突，需要先澄清适用范围。");
    }
    if (derived.governanceResolution.requiresHumanDecision) {
      reasons.push("多 agent 交叉复审仍要求人工裁决，当前只能保持人工审批链路。");
    }
  }
  return unique(reasons);
}

function buildGovernanceResolutionMap(governanceResolutionZone = null) {
  if (!governanceResolutionZone) {
    return null;
  }
  if (governanceResolutionZone.schemaVersion !== "tad_os_dkb_governance_resolution_zone_v1") {
    throw new Error("buildPdeSemanticGrading 传入 governanceResolutionZone 时，必须是有效的 tad_os_dkb_governance_resolution_zone_v1。");
  }
  return new Map(
    (governanceResolutionZone.candidateResolutionIndex || [])
      .filter((item) => normalizeText(item?.candidateId))
      .map((item) => [item.candidateId, item])
  );
}

function applyGovernanceResolution({
  evidenceStatus,
  conflictStatus,
  scopeStatus,
  governanceResolution = null
}) {
  if (!governanceResolution) {
    return {
      evidenceStatus,
      conflictStatus,
      scopeStatus
    };
  }

  let nextEvidenceStatus = evidenceStatus;
  let nextConflictStatus = conflictStatus;
  let nextScopeStatus = scopeStatus;

  if (["verified", "verified_with_public_evidence"].includes(governanceResolution.evidenceResolution)) {
    nextEvidenceStatus = "sufficient_for_review";
  } else if (governanceResolution.evidenceResolution === "partially_verified") {
    nextEvidenceStatus = pickStrongerEvidenceStatus(nextEvidenceStatus, "needs_more_evidence");
  } else if (governanceResolution.evidenceResolution === "unresolved_gap") {
    nextEvidenceStatus = "needs_more_evidence";
  }

  if (governanceResolution.conflictResolution === "confirmed_conflict") {
    nextConflictStatus = "contradiction_candidate";
  } else if (governanceResolution.conflictResolution === "false_conflict") {
    nextConflictStatus = "none";
  } else if (governanceResolution.conflictResolution === "boundary_conflict") {
    nextConflictStatus = "none";
    nextScopeStatus = "scope_conflict";
  }

  return {
    evidenceStatus: nextEvidenceStatus,
    conflictStatus: nextConflictStatus,
    scopeStatus: nextScopeStatus
  };
}

function buildSemanticAdvisoryTrace(semanticAdvisory = null, semanticAdvisoryFusion = null) {
  if (!semanticAdvisory) {
    return null;
  }

  return {
    candidateId: semanticAdvisory.candidateId,
    suggestedPdeClass: semanticAdvisory.suggestedPdeClass || null,
    suggestedScopeStatus: semanticAdvisory.suggestedScopeStatus || null,
    suggestedConflictStatus: semanticAdvisory.suggestedConflictStatus || null,
    suggestedEvidenceStatus: semanticAdvisory.suggestedEvidenceStatus || null,
    reason: semanticAdvisory.reason,
    confidence: semanticAdvisory.confidence,
    reviewHints: clone(semanticAdvisory.reviewHints || []),
    fusion: semanticAdvisoryFusion
      ? {
        supportProfile: clone(semanticAdvisoryFusion.supportProfile || {}),
        appliedFieldCount: Number(semanticAdvisoryFusion.appliedFieldCount || 0),
        rejectedFieldCount: Number(semanticAdvisoryFusion.rejectedFieldCount || 0),
        acceptedFields: clone(semanticAdvisoryFusion.acceptedFields || []),
        rejectedFields: clone(semanticAdvisoryFusion.rejectedFields || []),
        influenceScore: semanticAdvisoryFusion.influenceScore ?? null
      }
      : null
  };
}

function buildGradedCandidate(candidate, conflictMaps, governanceResolutionMap = null, semanticAdvisoryMap = null) {
  const authorityLevel = normalizeText(candidate.authorityLevel || "C").toUpperCase() || "C";
  const authorityRank = inferAuthorityRank(authorityLevel);
  const candidateStructure = buildCandidateStructure(candidate);
  const basePdeClass = inferPdeClass(candidate);
  const baseEvidenceStatus = inferEvidenceStatus(candidate, authorityRank);
  const baseConflictStatus = inferConflictStatus(candidate, conflictMaps);
  const baseScopeStatus = inferScopeStatus(candidate, baseConflictStatus);
  const governanceResolution = governanceResolutionMap?.get(candidate.candidateId) || null;
  const resolved = applyGovernanceResolution({
    evidenceStatus: baseEvidenceStatus,
    conflictStatus: baseConflictStatus,
    scopeStatus: baseScopeStatus,
    governanceResolution
  });
  const semanticAdvisory = semanticAdvisoryMap?.get(candidate.candidateId) || null;
  const advisoryResolved = buildSemanticAdvisoryFusion({
    candidate,
    candidateStructure,
    authorityRank,
    governanceResolution,
    pdeClass: basePdeClass,
    evidenceStatus: resolved.evidenceStatus,
    conflictStatus: resolved.conflictStatus,
    scopeStatus: resolved.scopeStatus,
    semanticAdvisory
  });
  const pdeClass = advisoryResolved.pdeClass;
  const evidenceStatus = advisoryResolved.evidenceStatus;
  const conflictStatus = advisoryResolved.conflictStatus;
  const scopeStatus = advisoryResolved.scopeStatus;
  const ruleStrength = inferRuleStrength(candidate, pdeClass, evidenceStatus, scopeStatus, authorityRank);
  const reviewLane = inferReviewLane(pdeClass, evidenceStatus, scopeStatus, conflictStatus);
  const dpfEligibility = inferDpfEligibility(
    {
      ...candidate,
      evidenceStatus,
      scopeStatus,
      conflictStatus,
      reviewRoutingHint: candidate.reviewRoutingHint || null
    },
    ruleStrength,
    reviewLane,
    authorityRank,
    candidateStructure,
    governanceResolution
  );
  const recommendedDecision = inferRecommendedDecision(pdeClass, reviewLane, dpfEligibility);
  const baseConfidenceScore = Number(candidate.confidenceScore) || 0;
  const laneBoost = {
    reject_from_pack: 0.12,
    conflict_review: 0.18,
    needs_boundary: 0.15,
    needs_evidence: 0.14,
    ready_for_pde_review: 0.04
  }[reviewLane] ?? 0.06;
  const eligibilityBoost = dpfEligibility === "eligible_after_human_approval"
    ? 0.08
    : dpfEligibility === "eligible_after_pde_review"
      ? 0.03
      : 0;
  const semanticAdvisoryBoost = advisoryResolved.semanticAdvisoryFusion
    ? (advisoryResolved.semanticAdvisoryFusion.influenceScore * 0.08)
    : 0;
  const semanticReviewPriorityScore = roundScore(
    (Number(candidate.reviewPriorityScore) || 0) * 0.72
    + laneBoost
    + eligibilityBoost
    + semanticAdvisoryBoost
    + (baseConfidenceScore <= 0.55 ? 0.06 : 0)
  );

  const derived = {
    pdeClass,
    ruleStrength,
    evidenceStatus,
    scopeStatus,
    conflictStatus,
    reviewLane,
    dpfEligibility,
    recommendedDecision,
    governanceResolution: governanceResolution
      ? {
        evidenceResolution: governanceResolution.evidenceResolution || null,
        conflictResolution: governanceResolution.conflictResolution || null,
        requiresHumanDecision: Boolean(governanceResolution.requiresHumanDecision),
        recommendedPdeAction: governanceResolution.recommendedPdeAction || null,
        externalEvidenceSummary: clone(governanceResolution.externalEvidenceSummary || {}),
        supportingRefs: clone(governanceResolution.supportingRefs || {})
      }
      : null,
    semanticAdvisory: buildSemanticAdvisoryTrace(semanticAdvisory, advisoryResolved.semanticAdvisoryFusion)
  };

  return {
    candidateId: candidate.candidateId,
    candidateType: candidate.candidateType,
    statement: candidate.statement,
    sourceId: candidate.sourceId,
    chunkId: candidate.chunkId,
    evidenceIds: candidate.evidenceIds || [],
    authorityLevel,
    trustLevel: candidate.trustLevel || "low",
    sourceAuthorityScore: candidate.sourceAuthorityScore ?? null,
    sourceAuthorityTier: candidate.sourceAuthorityTier || null,
    confidenceScore: baseConfidenceScore,
    confidenceBand: candidate.confidenceBand || mapScoreBand(baseConfidenceScore),
    evidenceWeightScore: candidate.evidenceWeightScore ?? null,
    evidenceWeightBand: candidate.evidenceWeightBand || null,
    reviewRoutingHint: candidate.reviewRoutingHint || null,
    candidateStructure: compactObject({
      polarity: candidateStructure.polarity,
      actionKey: candidateStructure.actionKey || null,
      subjectSegments: candidateStructure.subjectSegments || [],
      objectTokens: candidateStructure.objectTokens || [],
      scopeSegments: candidateStructure.scopeSegments || [],
      scopeTokens: candidateStructure.scopeTokens || [],
      structureSignature: candidateStructure.structureSignature || null,
      comparisonSignature: candidateStructure.comparisonSignature || null,
      hasExplicitScope: candidateStructure.hasExplicitScope === true,
      hasStructuredBoundary: candidateStructure.hasStructuredBoundary === true
    }),
    pdeClass,
    ruleStrength,
    evidenceStatus,
    scopeStatus,
    conflictStatus,
    reviewLane,
    dpfEligibility,
    reviewPriorityScore: semanticReviewPriorityScore,
    reviewPriorityBand: semanticReviewPriorityScore >= 0.82
      ? "critical"
      : semanticReviewPriorityScore >= 0.66
        ? "high"
        : semanticReviewPriorityScore >= 0.5
          ? "medium"
          : "low",
    recommendedDecision,
    reasons: buildReasons(candidate, derived),
    governanceResolution: derived.governanceResolution,
    semanticAdvisory: derived.semanticAdvisory,
    canAffectPack: false,
    requiresHumanReview: true,
    knowledgeObjectRefs: candidate.knowledgeObjectRefs || [],
    sourceRefs: candidate.sourceRefs || [],
    sourceType: candidate.sourceType || null
  };
}

function buildSemanticGroups(gradedCandidates = []) {
  const groups = new Map();

  for (const candidate of gradedCandidates) {
    const sourceRef = candidate.sourceRefs?.[0] || {};
    const titlePath = sourceRef.titlePath || [];
    const label = candidate.knowledgeObjectRefs?.[0]?.label || titlePath[1] || titlePath[0] || candidate.candidateType;
    const groupId = `group_${normalizeId(`${label}_${candidate.candidateType}`, candidate.candidateType)}`;
    const current = groups.get(groupId) || {
      groupId,
      label,
      candidateTypes: [],
      candidateIds: [],
      reviewLanes: [],
      pdeClasses: [],
      sourceIds: []
    };
    current.candidateTypes.push(candidate.candidateType);
    current.candidateIds.push(candidate.candidateId);
    current.reviewLanes.push(candidate.reviewLane);
    current.pdeClasses.push(candidate.pdeClass);
    current.sourceIds.push(candidate.sourceId);
    groups.set(groupId, current);
  }

  return Array.from(groups.values()).map((group) => ({
    groupId: group.groupId,
    label: group.label,
    candidateCount: group.candidateIds.length,
    candidateTypes: unique(group.candidateTypes),
    candidateIds: unique(group.candidateIds),
    reviewLanes: unique(group.reviewLanes),
    pdeClasses: unique(group.pdeClasses),
    sourceIds: unique(group.sourceIds)
  }));
}

function buildConflictFindings(gradedCandidates = []) {
  return gradedCandidates
    .filter((candidate) => candidate.conflictStatus !== "none")
    .map((candidate) => ({
      findingId: `conflict_${candidate.candidateId}`,
      candidateId: candidate.candidateId,
      conflictStatus: candidate.conflictStatus,
      statement: shortenText(candidate.statement, 120),
      sourceId: candidate.sourceId,
      chunkId: candidate.chunkId,
      evidenceIds: candidate.evidenceIds,
      confidenceScore: candidate.confidenceScore,
      reviewPriorityScore: candidate.reviewPriorityScore,
      requiresHumanReview: true
    }));
}

function buildEvidenceGaps(gradedCandidates = []) {
  return gradedCandidates
    .filter((candidate) => candidate.evidenceStatus !== "sufficient_for_review")
    .map((candidate) => ({
      gapId: `evidence_gap_${candidate.candidateId}`,
      candidateId: candidate.candidateId,
      evidenceStatus: candidate.evidenceStatus,
      sourceId: candidate.sourceId,
      chunkId: candidate.chunkId,
      confidenceScore: candidate.confidenceScore,
      reviewPriorityScore: candidate.reviewPriorityScore,
      reason: candidate.reasons[0] || "当前候选需要补充证据。"
    }));
}

function buildBoundaryQuestions(gradedCandidates = []) {
  return gradedCandidates
    .filter((candidate) => candidate.scopeStatus !== "scope_clear")
    .map((candidate) => ({
      questionId: `boundary_${candidate.candidateId}`,
      candidateId: candidate.candidateId,
      scopeStatus: candidate.scopeStatus,
      question: candidate.scopeStatus === "scope_too_broad"
        ? "这条候选是否被写得过宽，需要收窄到特定场景或对象？"
        : candidate.scopeStatus === "scope_conflict"
          ? "这条候选与其他候选的适用范围是否冲突，需要人工澄清？"
          : "这条候选适用于哪个场景、对象或阶段？",
      sourceId: candidate.sourceId,
      chunkId: candidate.chunkId,
      confidenceScore: candidate.confidenceScore,
      reviewPriorityScore: candidate.reviewPriorityScore
    }));
}

function buildHumanReviewQueue(gradedCandidates = []) {
  const weightedSelection = selectWeightedReviewItems(
    (gradedCandidates || []).map((candidate) => ({
      ...candidate,
      reviewItemId: `review_${candidate.candidateId}`,
      mustReview: ["reject_from_pack", "conflict_review"].includes(candidate.reviewLane)
        || candidate.governanceResolution?.requiresHumanDecision === true
        || candidate.reviewPriorityBand === "critical"
        || candidate.reviewRoutingHint === "force_review"
    })),
    {
      scoreField: "reviewPriorityScore",
      targetRatio: 0.52,
      highPriorityThreshold: 0.74,
      baselineThreshold: 0.52
    }
  );
  const selectedIds = new Set(weightedSelection.selectedIds);
  const queueItems = gradedCandidates
    .filter((candidate) => selectedIds.has(candidate.candidateId))
    .map((candidate) => ({
    reviewItemId: `review_${candidate.candidateId}`,
    candidateId: candidate.candidateId,
    reviewLane: candidate.reviewLane,
    dpfEligibility: candidate.dpfEligibility,
    recommendedDecision: candidate.recommendedDecision,
    confidenceScore: candidate.confidenceScore,
    confidenceBand: candidate.confidenceBand,
    reviewPriorityScore: candidate.reviewPriorityScore,
    reviewPriorityBand: candidate.reviewPriorityBand,
    owner: "human_review",
    reason: candidate.reasons[0] || "当前候选需要人工复核。"
  }));
  return {
    items: queueItems,
    summary: {
      policyVersion: weightedSelection.policyVersion,
      totalCandidateCount: weightedSelection.totalItemCount,
      selectedCandidateCount: weightedSelection.selectedCount,
      skippedCandidateCount: weightedSelection.skippedCount,
      targetCount: weightedSelection.targetCount,
      selectedCandidateIds: weightedSelection.selectedIds,
      thresholds: weightedSelection.thresholds
    }
  };
}

function buildGradingSummary(gradedCandidates = []) {
  const byClass = {};
  const byLane = {};
  const byEligibility = {};
  const confidenceScores = [];
  const reviewPriorityScores = [];

  for (const candidate of gradedCandidates) {
    byClass[candidate.pdeClass] = (byClass[candidate.pdeClass] || 0) + 1;
    byLane[candidate.reviewLane] = (byLane[candidate.reviewLane] || 0) + 1;
    byEligibility[candidate.dpfEligibility] = (byEligibility[candidate.dpfEligibility] || 0) + 1;
    confidenceScores.push(candidate.confidenceScore);
    reviewPriorityScores.push(candidate.reviewPriorityScore);
  }

  return {
    totalCandidates: gradedCandidates.length,
    pdeClassDistribution: byClass,
    reviewLaneDistribution: byLane,
    dpfEligibilityDistribution: byEligibility,
    readyForPdeReviewCount: byLane.ready_for_pde_review || 0,
    rejectFromPackCount: byLane.reject_from_pack || 0,
    confidenceScoreSummary: summarizeScoreList(confidenceScores),
    reviewPriorityScoreSummary: summarizeScoreList(reviewPriorityScores)
  };
}

function buildDpfReadiness(gradedCandidates = []) {
  const eligibleAfterPdeReview = gradedCandidates.filter((item) => item.dpfEligibility === "eligible_after_pde_review").length;
  const eligibleAfterHumanApproval = gradedCandidates.filter((item) => item.dpfEligibility === "eligible_after_human_approval").length;
  const rejected = gradedCandidates.filter((item) => item.dpfEligibility === "rejected").length;
  const notEligible = gradedCandidates.filter((item) => item.dpfEligibility === "not_eligible").length;

  return {
    canProceedToDpfCandidateCompilation: false,
    eligibleAfterPdeReview,
    eligibleAfterHumanApproval,
    notEligible,
    rejected,
    reason: "当前对象仍是 PDE 语义分级结果，只能作为 DPF 后续候选编译输入前的审查层。"
  };
}

function buildSafetyBoundary() {
  return {
    lifecycle: "build_time_pde_semantic_grading_only",
    canGeneratePackPatch: false,
    canAffectPack: false,
    requiresHumanReview: true,
    forbiddenActions: [
      "不得直接生成正式 Pack patch。",
      "不得把 PDE 分级结果直接写入正式 Pack。",
      "不得把 C 级或 D 级材料直接提升为 blocking rule。",
      "不得把冲突标注当成最终裁决。"
    ],
    boundaryAnswers: {
      ...buildBoundaryAnswers(),
      pdeVsDkb: "DKB 负责候选池，PDE 负责语义分级与冲突标注，两者都停留在建包期。",
      pdeVsDpf: "当前对象不是 DPF 编译结果，只是给 DPF 准备的可审查输入。",
      humanReview: "所有候选都必须保持人工复核，不得直接影响 Pack。"
    }
  };
}

function buildDiagnostics({
  candidatePool = null,
  gradingSummary = null,
  sourceMode = "candidate_pool",
  governanceResolutionZone = null,
  humanReviewQueueSummary = null,
  semanticAdvisories = null
}) {
  return {
    sourceMode,
    sourceCandidatePoolSchemaVersion: candidatePool?.schemaVersion || null,
    sourceCandidateCount: flattenCandidates(candidatePool || {}).length,
    gradingSummary,
    governanceResolutionCount: Array.isArray(governanceResolutionZone?.candidateResolutionIndex)
      ? governanceResolutionZone.candidateResolutionIndex.length
      : 0,
    governancePriorityQueueCount: Array.isArray(governanceResolutionZone?.priorityQueue)
      ? governanceResolutionZone.priorityQueue.length
      : 0,
    governanceFinalRecommendationStatus: governanceResolutionZone?.finalRecommendation?.status || null,
    governanceResolutionSchemaVersion: governanceResolutionZone?.schemaVersion || null,
    semanticAdvisoryCount: Array.isArray(semanticAdvisories) ? semanticAdvisories.length : 0,
    weightedHumanReviewSelection: humanReviewQueueSummary,
    runtimeTouched: false
  };
}

function buildSourceCandidatePoolRef(candidatePool = {}) {
  const sourceLineageSummary = summarizeSourceDocumentsForLineage(candidatePool.sourceDocuments || []);
  return {
    schemaVersion: candidatePool.schemaVersion || null,
    generatedBy: candidatePool.generatedBy || null,
    generatedAt: candidatePool.generatedAt || null,
    sourceSummary: candidatePool.sourceSummary || null,
    sourceDocumentCount: (candidatePool.sourceDocuments || []).length,
    chunkCount: (candidatePool.chunks || []).length,
    sourceLineageSummary
  };
}

function buildSourceDecisionLineageSummary(candidateDecisions = [], sourceCandidatePoolRef = null) {
  const baseLineage = clone(sourceCandidatePoolRef?.sourceLineageSummary || {});
  const aggregatedSourceRefs = (candidateDecisions || []).flatMap((item) => item.sourceRefs || []);
  const referencedLineage = summarizeSourceRefsForLineage(aggregatedSourceRefs);

  return {
    sourceDocumentCount: Number(baseLineage.sourceDocumentCount || sourceCandidatePoolRef?.sourceDocumentCount || 0),
    sourceTypeDistribution: clone(baseLineage.sourceTypeDistribution || {}),
    connectorTypeDistribution: clone(baseLineage.connectorTypeDistribution || {}),
    originTypeDistribution: clone(baseLineage.originTypeDistribution || {}),
    remoteSourceCount: Number(baseLineage.remoteSourceCount || 0),
    localSourceCount: Number(baseLineage.localSourceCount || 0),
    unknownSourceCount: Number(baseLineage.unknownSourceCount || 0),
    containsRemoteSource: baseLineage.containsRemoteSource === true,
    mixedSourceTypes: baseLineage.mixedSourceTypes === true,
    mixedConnectorTypes: baseLineage.mixedConnectorTypes === true,
    declaredScopeCoverage: clone(baseLineage.declaredScopeCoverage || buildScopeCoverageCounter()),
    declaredScopeValues: clone(baseLineage.declaredScopeValues || buildScopeValueSet()),
    sampleOrigins: clone(baseLineage.sampleOrigins || []),
    referencedSourceCount: referencedLineage.referencedSourceCount,
    referencedSourceIds: clone(referencedLineage.referencedSourceIds || []),
    referencedSourceTypeDistribution: clone(referencedLineage.referencedSourceTypeDistribution || {}),
    referencedConnectorTypeDistribution: clone(referencedLineage.referencedConnectorTypeDistribution || {}),
    referencedOriginTypeDistribution: clone(referencedLineage.referencedOriginTypeDistribution || {}),
    referencedRemoteSourceCount: referencedLineage.referencedRemoteSourceCount,
    referencedLocalSourceCount: referencedLineage.referencedLocalSourceCount,
    referencedUnknownSourceCount: referencedLineage.referencedUnknownSourceCount,
    referencedContainsRemoteSource: referencedLineage.referencedRemoteSourceCount > 0,
    referencedMixedSourceTypes: Object.keys(referencedLineage.referencedSourceTypeDistribution || {}).length > 1,
    referencedMixedConnectorTypes: Object.keys(referencedLineage.referencedConnectorTypeDistribution || {}).length > 1,
    referencedSampleOrigins: clone(referencedLineage.sampleOrigins || [])
  };
}

function targetPackAreaHintForClass(pdeClass) {
  if (pdeClass === "source_fact") {
    return "knowledgeBaseFacts";
  }
  if (pdeClass === "business_rule_candidate") {
    return "businessRules";
  }
  if (pdeClass === "action_obligation_candidate") {
    return "actionObligations";
  }
  if (pdeClass === "constraint_candidate") {
    return "constraints";
  }
  if (pdeClass === "prompt_hint_candidate") {
    return "promptHints";
  }
  if (pdeClass === "validation_candidate") {
    return "validationHints";
  }
  if (pdeClass === "reject_for_pack") {
    return "rejected";
  }
  return "reviewOnly";
}

function inferOperationKind(candidate, targetPackAreaHint) {
  if (candidate.pdeClass === "reject_for_pack") {
    return "reject_candidate";
  }
  if (candidate.dpfEligibility === "eligible_after_human_approval") {
    return "defer_candidate";
  }
  if (["needs_evidence", "needs_boundary", "conflict_review"].includes(candidate.reviewLane)) {
    return "defer_candidate";
  }
  if (candidate.pdeClass === "source_fact") {
    return "add_candidate_fact";
  }
  if (candidate.pdeClass === "business_rule_candidate") {
    return "add_candidate_rule";
  }
  if (candidate.pdeClass === "action_obligation_candidate") {
    return "add_candidate_action_obligation";
  }
  if (candidate.pdeClass === "constraint_candidate") {
    return "add_candidate_constraint";
  }
  if (candidate.pdeClass === "prompt_hint_candidate") {
    return "add_candidate_prompt_hint";
  }
  if (candidate.pdeClass === "validation_candidate") {
    return "add_candidate_validation_hint";
  }
  return targetPackAreaHint === "reviewOnly" ? "keep_as_reference_only" : "defer_candidate";
}

function inferApprovalStatus(candidate, governanceLoopRef = null) {
  if (candidate.dpfEligibility === "rejected" || candidate.reviewLane === "reject_from_pack") {
    return "rejected";
  }
  if (
    governanceLoopRef?.requiresHumanDecision === true
    || governanceLoopRef?.currentStage === "human_decision"
  ) {
    return "requires_human_approval";
  }
  if (candidate.pdeClass === "action_obligation_candidate") {
    return "requires_human_approval";
  }
  if (candidate.reviewLane === "needs_evidence" || candidate.evidenceStatus === "needs_more_evidence") {
    return "requires_evidence_review";
  }
  if (candidate.reviewLane === "needs_boundary") {
    return "requires_boundary_review";
  }
  if (candidate.reviewLane === "conflict_review") {
    return "requires_conflict_review";
  }
  return "requires_human_approval";
}

function buildReviewRequirements(candidate, governanceLoopRef = null, lifecycleRef = null) {
  const requirements = ["human_review_required"];

  if (candidate.reviewLane === "needs_evidence" || candidate.evidenceStatus === "needs_more_evidence") {
    requirements.push("evidence_review_required");
  }
  if (candidate.reviewLane === "needs_boundary" || candidate.scopeStatus !== "scope_clear") {
    requirements.push("boundary_review_required");
  }
  if (candidate.reviewLane === "conflict_review" || candidate.conflictStatus !== "none") {
    requirements.push("conflict_review_required");
  }
  if (candidate.dpfEligibility === "eligible_after_human_approval") {
    requirements.push("human_approval_required_before_pack_change");
  }
  if (candidate.dpfEligibility === "rejected") {
    requirements.push("blocked_from_pack");
  }
  if (candidate.governanceResolution?.evidenceResolution === "partially_verified") {
    requirements.push("supplemental_evidence_followup_required");
  }
  if (candidate.governanceResolution?.evidenceResolution === "verified_with_public_evidence") {
    requirements.push("public_evidence_verified");
  }
  if (candidate.governanceResolution?.evidenceResolution === "unresolved_gap") {
    requirements.push("governance_gap_unresolved");
  }
  if (candidate.governanceResolution?.requiresHumanDecision === true) {
    requirements.push("governance_human_decision_required");
  }
  if (candidate.semanticAdvisory) {
    requirements.push("semantic_advisory_attached");
  }
  if (lifecycleRef?.certificationState === "pending_certification") {
    requirements.push("certification_review_required");
  }
  if (lifecycleRef?.certificationState === "not_trustworthy") {
    requirements.push("lifecycle_marked_not_trustworthy");
  }
  switch (lifecycleRef?.adoptionReadinessState) {
    case "evidence_resolution_required":
      requirements.push("evidence_review_required");
      requirements.push("lifecycle_evidence_resolution_required");
      break;
    case "boundary_clarification_required":
      requirements.push("boundary_review_required");
      requirements.push("lifecycle_boundary_clarification_required");
      break;
    case "conflict_review_required":
      requirements.push("conflict_review_required");
      requirements.push("lifecycle_conflict_review_required");
      break;
    case "human_decision_required":
      requirements.push("lifecycle_human_decision_required");
      break;
    case "ready_for_pde":
      requirements.push("lifecycle_ready_for_pde");
      break;
    case "ready_for_dpf_candidate":
      requirements.push("lifecycle_ready_for_dpf_candidate");
      break;
    default:
      break;
  }
  switch (lifecycleRef?.adoptionStrategyState) {
    case "freeze_retired":
      requirements.push("lifecycle_retired_freeze_required");
      break;
    case "watch_missing":
      requirements.push("lifecycle_missing_presence_review_required");
      break;
    case "revalidate_reactivated":
      requirements.push("lifecycle_reactivated_revalidation_required");
      break;
    case "hold_for_evidence":
      requirements.push("lifecycle_hold_for_evidence");
      break;
    case "hold_for_boundary":
      requirements.push("lifecycle_hold_for_boundary");
      break;
    case "hold_for_conflict":
      requirements.push("lifecycle_hold_for_conflict");
      break;
    case "hold_for_human_decision":
      requirements.push("lifecycle_hold_for_human_decision");
      break;
    case "prefer_pde_review":
      requirements.push("lifecycle_prefer_pde_review");
      break;
    case "allow_dpf_candidate":
      requirements.push("lifecycle_allow_dpf_candidate");
      break;
    default:
      break;
  }
  if (governanceLoopRef?.currentStage === "human_decision") {
    requirements.push("governance_loop_human_decision_required");
  }
  if (governanceLoopSupportsAutonomousResolution(governanceLoopRef)) {
    requirements.push("autonomous_loop_available");
  }
  if (governanceLoopNeedsHumanFollowup(governanceLoopRef)) {
    requirements.push("human_followup_after_autonomous_loop");
  }
  if (hasGovernanceLoopTaskOwner(governanceLoopRef, "agent_prepare_then_human")
    || governanceLoopRef?.nextActionOwner === "agent_prepare_then_human") {
    requirements.push("autonomous_preparation_before_human_review");
  }
  if (hasGovernanceLoopTaskOwner(governanceLoopRef, "agent_autonomous")
    || governanceLoopRef?.nextActionOwner === "agent_autonomous") {
    requirements.push("agent_autonomous_resolution_available");
  }
  if (governanceLoopRef?.loopState === "ready") {
    requirements.push("governance_loop_ready_for_pde");
  }
  if (governanceLoopRef?.loopState === "blocked") {
    requirements.push("governance_loop_blocked");
  }

  return unique(requirements);
}

function inferGovernanceLoopReviewDisposition(governanceLoopRef = null) {
  switch (governanceLoopRef?.currentStage) {
    case "rejected":
      return "rejected_from_pack";
    case "evidence_resolution":
      return "needs_evidence_review";
    case "boundary_clarification":
      return "needs_boundary_review";
    case "conflict_review":
      return "needs_conflict_review";
    case "ready_for_pde":
      return "ready_for_pde_review";
    default:
      return null;
  }
}

function inferReviewDisposition(candidate, governanceLoopRef = null, lifecycleRef = null) {
  const governanceLoopReviewDisposition = inferGovernanceLoopReviewDisposition(governanceLoopRef);
  if (governanceLoopReviewDisposition) {
    return governanceLoopReviewDisposition;
  }
  const lifecycleReviewDisposition = inferLifecycleReviewDisposition(lifecycleRef);
  if (lifecycleReviewDisposition) {
    return lifecycleReviewDisposition;
  }
  if (candidate.reviewLane === "reject_from_pack" || candidate.dpfEligibility === "rejected") {
    return "rejected_from_pack";
  }
  if (candidate.reviewLane === "needs_evidence") {
    return "needs_evidence_review";
  }
  if (candidate.reviewLane === "needs_boundary") {
    return "needs_boundary_review";
  }
  if (candidate.reviewLane === "conflict_review") {
    return "needs_conflict_review";
  }
  if (candidate.reviewLane === "ready_for_pde_review") {
    return "ready_for_pde_review";
  }
  return "reference_only";
}

function inferCandidateCompilationDisposition(candidate, reviewDisposition, governanceLoopRef = null, lifecycleRef = null) {
  const lifecycleEligible = candidate.dpfEligibility === "eligible_after_pde_review";

  if (!governanceLoopRef) {
    if (!lifecycleEligible) {
      return "exclude_from_candidate_compilation";
    }
    if (reviewDisposition !== "ready_for_pde_review") {
      return "exclude_from_candidate_compilation";
    }
    if (!lifecycleRef) {
      return "include_in_candidate_compilation";
    }
    if (lifecycleRef?.certificationState === "not_trustworthy") {
      return "exclude_from_candidate_compilation";
    }
    return "include_in_candidate_compilation";
  }

  if (!lifecycleEligible) {
    return "exclude_from_candidate_compilation";
  }
  if (reviewDisposition === "rejected_from_pack") {
    return "exclude_from_candidate_compilation";
  }
  if (reviewDisposition !== "ready_for_pde_review") {
    return "exclude_from_candidate_compilation";
  }
  if (governanceLoopRef.loopState !== "ready") {
    return "exclude_from_candidate_compilation";
  }
  if (candidate.dpfEligibility === "eligible_after_pde_review" || candidate.dpfEligibility === "eligible_after_human_approval") {
    return "include_in_candidate_compilation";
  }
  return "exclude_from_candidate_compilation";
}

function buildDecisionTags(candidate, reviewRequirements, governanceLoopRef = null) {
  const tags = [
    candidate.pdeClass,
    candidate.reviewLane,
    candidate.dpfEligibility,
    candidate.recommendedDecision
  ];

  if (candidate.evidenceStatus) {
    tags.push(candidate.evidenceStatus);
  }
  if (candidate.scopeStatus) {
    tags.push(candidate.scopeStatus);
  }
  if (candidate.conflictStatus) {
    tags.push(candidate.conflictStatus);
  }
  if (candidate.governanceResolution?.evidenceResolution) {
    tags.push(`gov_evidence_${candidate.governanceResolution.evidenceResolution}`);
  }
  if (candidate.governanceResolution?.conflictResolution) {
    tags.push(`gov_conflict_${candidate.governanceResolution.conflictResolution}`);
  }
  if (candidate.governanceResolution?.recommendedPdeAction) {
    tags.push(`gov_action_${candidate.governanceResolution.recommendedPdeAction}`);
  }
  if (candidate.governanceResolution?.requiresHumanDecision === true) {
    tags.push("gov_human_decision_required");
  }
  if (candidate.semanticAdvisory) {
    tags.push("semantic_advisory_present");
  }
  if (governanceLoopRef?.currentStage) {
    tags.push(`loop_stage_${governanceLoopRef.currentStage}`);
  }
  if (governanceLoopRef?.loopState) {
    tags.push(`loop_state_${governanceLoopRef.loopState}`);
  }
  if (governanceLoopRef?.nextActionOwner) {
    tags.push(`loop_owner_${governanceLoopRef.nextActionOwner}`);
  }
  if (governanceLoopRef?.nextAction) {
    tags.push(`loop_action_${governanceLoopRef.nextAction}`);
  }
  for (const queueKind of governanceLoopRef?.queueKinds || []) {
    tags.push(`loop_queue_${queueKind}`);
  }

  return unique([...tags, ...reviewRequirements]);
}

function buildDecisionGovernanceResolution(governanceResolution = null) {
  if (!governanceResolution) {
    return null;
  }

  return {
    evidenceResolution: governanceResolution.evidenceResolution || null,
    conflictResolution: governanceResolution.conflictResolution || null,
    requiresHumanDecision: Boolean(governanceResolution.requiresHumanDecision),
    recommendedPdeAction: governanceResolution.recommendedPdeAction || null,
    externalEvidenceSummary: clone(governanceResolution.externalEvidenceSummary || null)
  };
}

function buildGovernanceDecisionTrace(governanceResolution = null) {
  if (!governanceResolution) {
    return null;
  }

  const supportingRefs = governanceResolution.supportingRefs || {};
  return {
    hasGovernanceInput: true,
    verifiedFindingCount: Array.isArray(supportingRefs.verifiedFindingRefs) ? supportingRefs.verifiedFindingRefs.length : 0,
    unresolvedGapCount: Array.isArray(supportingRefs.unresolvedGapRefs) ? supportingRefs.unresolvedGapRefs.length : 0,
    confirmedConflictCount: Array.isArray(supportingRefs.confirmedConflictRefs) ? supportingRefs.confirmedConflictRefs.length : 0,
    falseConflictCount: Array.isArray(supportingRefs.falseConflictRefs) ? supportingRefs.falseConflictRefs.length : 0,
    boundaryConflictCount: Array.isArray(supportingRefs.boundaryConflictRefs) ? supportingRefs.boundaryConflictRefs.length : 0,
    humanDecisionCount: Array.isArray(supportingRefs.humanDecisionRefs) ? supportingRefs.humanDecisionRefs.length : 0,
    externalResearchCount: Array.isArray(supportingRefs.externalResearchRefs) ? supportingRefs.externalResearchRefs.length : 0,
    researchStatus: governanceResolution.externalEvidenceSummary?.researchStatus || null,
    topAuthorityLevel: governanceResolution.externalEvidenceSummary?.topAuthorityLevel || null,
    topPublicEvidenceLinks: clone((governanceResolution.externalEvidenceSummary?.topLinks || []).slice(0, 2))
  };
}

function buildPolicyContextSummary(policyContextInput = []) {
  if (!Array.isArray(policyContextInput) || policyContextInput.length === 0) {
    return null;
  }

  const coverageByIntendedOutput = {};
  let sourceRefCount = 0;
  let evidenceRefCount = 0;

  for (const item of policyContextInput) {
    sourceRefCount += Array.isArray(item.sourceRefs) ? item.sourceRefs.length : 0;
    evidenceRefCount += Array.isArray(item.evidenceRefs) ? item.evidenceRefs.length : 0;
    for (const output of item.intendedOutputs || []) {
      coverageByIntendedOutput[output] = (coverageByIntendedOutput[output] || 0) + 1;
    }
  }

  return {
    contextCount: policyContextInput.length,
    contextIds: unique(policyContextInput.map((item) => item.contextId)),
    coverageByIntendedOutput,
    sourceRefCount,
    evidenceRefCount
  };
}

function inferDecisionPolicyOutputs(decision) {
  const outputs = [];

  if (decision.reviewRequirements.includes("boundary_review_required") || decision.blockedFromPack) {
    outputs.push("architecture_judgment");
  }
  if (decision.reviewRequirements.includes("evidence_review_required")) {
    outputs.push("acceptance_conclusion");
  }
  if (
    decision.reviewRequirements.includes("conflict_review_required")
    || decision.canEnterCandidateCompilation
    || decision.reviewDisposition === "ready_for_pde_review"
  ) {
    outputs.push("task_dispatch");
  }

  if (outputs.length === 0) {
    outputs.push("task_dispatch");
  }

  return unique(outputs);
}

function buildDecisionPolicyContextRefs(policyContextInput = [], decision) {
  if (!Array.isArray(policyContextInput) || policyContextInput.length === 0) {
    return [];
  }

  const expectedOutputs = new Set(inferDecisionPolicyOutputs(decision));
  return policyContextInput
    .filter((item) => (item.intendedOutputs || []).some((output) => expectedOutputs.has(output)))
    .slice(0, 4)
    .map((item) => ({
      contextId: item.contextId,
      categoryId: item.categoryId || null,
      label: item.label || null,
      knowledgeTier: item.knowledgeTier || null,
      usageDirective: item.usageDirective || null,
      matchedOutputs: (item.intendedOutputs || []).filter((output) => expectedOutputs.has(output))
    }));
}

function buildRuleLifecycleLookup(ruleStrategyInput = []) {
  const byEvidenceKey = new Map();
  for (const item of Array.isArray(ruleStrategyInput) ? ruleStrategyInput : []) {
    if (!item?.lifecycleRef) {
      continue;
    }
    const lifecycleRef = normalizeLifecycleRef(item.lifecycleRef);
    for (const evidenceRef of item.evidenceRefs || []) {
      const chunkId = normalizeText(evidenceRef?.chunkId);
      const sourceId = normalizeText(evidenceRef?.sourceId);
      if (!chunkId || !sourceId) {
        continue;
      }
      byEvidenceKey.set(`${chunkId}::${sourceId}`, clone(lifecycleRef));
    }
  }
  return byEvidenceKey;
}

function buildRuleGovernanceLoopLookup(ruleStrategyInput = []) {
  const byEvidenceKey = new Map();
  for (const item of Array.isArray(ruleStrategyInput) ? ruleStrategyInput : []) {
    if (!item?.governanceLoopRef) {
      continue;
    }
    const governanceLoopRef = normalizeGovernanceLoopRef(item.governanceLoopRef);
    for (const evidenceRef of item.evidenceRefs || []) {
      const chunkId = normalizeText(evidenceRef?.chunkId);
      const sourceId = normalizeText(evidenceRef?.sourceId);
      if (!chunkId || !sourceId) {
        continue;
      }
      byEvidenceKey.set(`${chunkId}::${sourceId}`, clone(governanceLoopRef));
    }
  }
  return byEvidenceKey;
}

function resolveDecisionLifecycleRef(candidate = {}, ruleLifecycleLookup = null) {
  if (!ruleLifecycleLookup || ruleLifecycleLookup.size === 0) {
    return null;
  }

  const candidateKeys = new Set();
  if (normalizeText(candidate.chunkId) && normalizeText(candidate.sourceId)) {
    candidateKeys.add(`${normalizeText(candidate.chunkId)}::${normalizeText(candidate.sourceId)}`);
  }
  for (const ref of candidate.sourceRefs || []) {
    const chunkId = normalizeText(ref?.chunkId);
    const sourceId = normalizeText(ref?.sourceId);
    if (chunkId && sourceId) {
      candidateKeys.add(`${chunkId}::${sourceId}`);
    }
  }

  for (const key of candidateKeys) {
    if (ruleLifecycleLookup.has(key)) {
      return clone(ruleLifecycleLookup.get(key));
    }
  }
  return null;
}

function resolveDecisionGovernanceLoopRef(candidate = {}, ruleGovernanceLoopLookup = null) {
  if (!ruleGovernanceLoopLookup || ruleGovernanceLoopLookup.size === 0) {
    return null;
  }

  const candidateKeys = new Set();
  if (normalizeText(candidate.chunkId) && normalizeText(candidate.sourceId)) {
    candidateKeys.add(`${normalizeText(candidate.chunkId)}::${normalizeText(candidate.sourceId)}`);
  }
  for (const ref of candidate.sourceRefs || []) {
    const chunkId = normalizeText(ref?.chunkId);
    const sourceId = normalizeText(ref?.sourceId);
    if (chunkId && sourceId) {
      candidateKeys.add(`${chunkId}::${sourceId}`);
    }
  }

  for (const key of candidateKeys) {
    if (ruleGovernanceLoopLookup.has(key)) {
      return clone(ruleGovernanceLoopLookup.get(key));
    }
  }
  return null;
}

function buildLifecycleDecisionTrace(lifecycleRef = null) {
  if (!lifecycleRef) {
    return null;
  }
  return {
    hasLifecycleInput: true,
    sourceCandidateId: lifecycleRef.sourceCandidateId || null,
    sourceCandidateStatus: lifecycleRef.sourceCandidateStatus || null,
    knowledgeType: lifecycleRef.knowledgeType || null,
    candidateType: lifecycleRef.candidateType || null,
    expressionKind: lifecycleRef.expressionKind || null,
    trustState: lifecycleRef.trustState || null,
    certificationState: lifecycleRef.certificationState || null,
    lifecycleState: lifecycleRef.lifecycleState || null,
    adoptionReadinessState: lifecycleRef.adoptionReadinessState || null,
    sourceAuthorityTier: lifecycleRef.sourceAuthorityTier || null,
    sourceAuthorityBand: lifecycleRef.sourceAuthorityBand || null,
    confidenceBand: lifecycleRef.confidenceBand || null,
    reviewPriorityBand: lifecycleRef.reviewPriorityBand || null,
    evidenceWeightBand: lifecycleRef.evidenceWeightBand || null,
    reviewRoutingHint: lifecycleRef.reviewRoutingHint || null,
    adoptionStrategyState: lifecycleRef.adoptionStrategyState || null,
    registryPresenceStatus: lifecycleRef.registryPresenceStatus || null,
    registryPresenceReason: lifecycleRef.registryPresenceReason || null,
    knowledgeKey: lifecycleRef.knowledgeKey || null,
    governanceQueueTags: clone(lifecycleRef.governanceQueueTags || []),
    consumerScopes: clone(lifecycleRef.consumerScopes || []),
    knowledgeObjectRefCount: Array.isArray(lifecycleRef.knowledgeObjectRefs)
      ? lifecycleRef.knowledgeObjectRefs.length
      : 0
  };
}

function buildGovernanceLoopDecisionTrace(governanceLoopRef = null) {
  if (!governanceLoopRef) {
    return null;
  }
  return {
    hasGovernanceLoopInput: true,
    entryId: governanceLoopRef.entryId || null,
    candidateId: governanceLoopRef.candidateId || null,
    knowledgeType: governanceLoopRef.knowledgeType || null,
    candidateType: governanceLoopRef.candidateType || null,
    certificationState: governanceLoopRef.certificationState || null,
    adoptionReadinessState: governanceLoopRef.adoptionReadinessState || null,
    adoptionStrategyState: governanceLoopRef.adoptionStrategyState || null,
    registryPresenceStatus: governanceLoopRef.registryPresenceStatus || null,
    sourceAuthorityTier: governanceLoopRef.sourceAuthorityTier || null,
    confidenceBand: governanceLoopRef.confidenceBand || null,
    reviewPriorityBand: governanceLoopRef.reviewPriorityBand || null,
    maturityScore: Number.isFinite(Number(governanceLoopRef.maturityScore)) ? Number(governanceLoopRef.maturityScore) : null,
    maturityBand: governanceLoopRef.maturityBand || null,
    promotionClass: governanceLoopRef.promotionClass || null,
    nextStageHint: governanceLoopRef.nextStageHint || null,
    autonomousSuitability: governanceLoopRef.autonomousSuitability || null,
    promotionReasonCodes: clone(governanceLoopRef.promotionReasonCodes || []),
    currentStage: governanceLoopRef.currentStage || null,
    loopState: governanceLoopRef.loopState || null,
    nextAction: governanceLoopRef.nextAction || null,
    nextActionOwner: governanceLoopRef.nextActionOwner || null,
    queueKindCount: Array.isArray(governanceLoopRef.queueKinds) ? governanceLoopRef.queueKinds.length : 0,
    taskRefCount: Number(governanceLoopRef.taskRefCount) || 0,
    autonomousEligible: governanceLoopSupportsAutonomousResolution(governanceLoopRef),
    needsHumanAfterAutomation: governanceLoopNeedsHumanFollowup(governanceLoopRef),
    taskNextActionOwnerDistribution: clone(governanceLoopRef.taskNextActionOwnerDistribution || {}),
    taskQueueSourceDistribution: clone(governanceLoopRef.taskQueueSourceDistribution || {}),
    hasCanonicalTaskProjection: hasGovernanceLoopTaskQueueSource(governanceLoopRef, "candidate_task_queue")
  };
}

function inferLifecycleReviewDisposition(lifecycleRef = null) {
  switch (lifecycleRef?.adoptionStrategyState) {
    case "freeze_retired":
      return "rejected_from_pack";
    case "watch_missing":
    case "revalidate_reactivated":
      return "needs_boundary_review";
    default:
      break;
  }
  switch (lifecycleRef?.adoptionReadinessState) {
    case "trace_only":
      return "rejected_from_pack";
    case "evidence_resolution_required":
      return "needs_evidence_review";
    case "boundary_clarification_required":
      return "needs_boundary_review";
    case "conflict_review_required":
      return "needs_conflict_review";
    case "ready_for_pde":
    case "ready_for_dpf_candidate":
      return "ready_for_pde_review";
    default:
      return null;
  }
}

function buildCandidateDecision(
  candidate,
  policyContextInput = [],
  ruleLifecycleLookup = null,
  ruleGovernanceLoopLookup = null
) {
  const targetPackAreaHint = targetPackAreaHintForClass(candidate.pdeClass);
  const lifecycleRef = resolveDecisionLifecycleRef(candidate, ruleLifecycleLookup);
  const governanceLoopRef = resolveDecisionGovernanceLoopRef(candidate, ruleGovernanceLoopLookup);
  const reviewDisposition = inferReviewDisposition(candidate, governanceLoopRef, lifecycleRef);
  const candidateCompilationDisposition = inferCandidateCompilationDisposition(
    candidate,
    reviewDisposition,
    governanceLoopRef,
    lifecycleRef
  );
  const reviewRequirements = buildReviewRequirements(candidate, governanceLoopRef, lifecycleRef);
  const operationKind = inferOperationKind(candidate, targetPackAreaHint);
  const approvalStatus = inferApprovalStatus(candidate, governanceLoopRef);
  const governanceResolution = buildDecisionGovernanceResolution(candidate.governanceResolution);
  const governanceDecisionTrace = buildGovernanceDecisionTrace(candidate.governanceResolution);
  const lifecycleDecisionTrace = buildLifecycleDecisionTrace(lifecycleRef);
  const governanceLoopDecisionTrace = buildGovernanceLoopDecisionTrace(governanceLoopRef);
  const decisionTags = buildDecisionTags(candidate, reviewRequirements, governanceLoopRef);

  if (lifecycleRef?.lifecycleState) {
    decisionTags.push(`lifecycle_${lifecycleRef.lifecycleState}`);
  }
  if (lifecycleRef?.sourceCandidateStatus) {
    decisionTags.push(`lifecycle_source_${lifecycleRef.sourceCandidateStatus}`);
  }
  if (lifecycleRef?.certificationState) {
    decisionTags.push(`lifecycle_certification_${lifecycleRef.certificationState}`);
  }
  if (lifecycleRef?.adoptionReadinessState) {
    decisionTags.push(`lifecycle_adoption_${lifecycleRef.adoptionReadinessState}`);
  }
  if (lifecycleRef?.sourceAuthorityTier) {
    decisionTags.push(`lifecycle_source_tier_${lifecycleRef.sourceAuthorityTier}`);
  }
  if (lifecycleRef?.confidenceBand) {
    decisionTags.push(`lifecycle_confidence_${lifecycleRef.confidenceBand}`);
  }
  if (lifecycleRef?.reviewPriorityBand) {
    decisionTags.push(`lifecycle_review_priority_${lifecycleRef.reviewPriorityBand}`);
  }
  if (lifecycleRef?.evidenceWeightBand) {
    decisionTags.push(`lifecycle_evidence_weight_${lifecycleRef.evidenceWeightBand}`);
  }
  if (lifecycleRef?.reviewRoutingHint) {
    decisionTags.push(`lifecycle_review_route_${lifecycleRef.reviewRoutingHint}`);
  }
  if (lifecycleRef?.adoptionStrategyState) {
    decisionTags.push(`lifecycle_strategy_${lifecycleRef.adoptionStrategyState}`);
  }
  if (lifecycleRef?.registryPresenceStatus) {
    decisionTags.push(`lifecycle_presence_${lifecycleRef.registryPresenceStatus}`);
  }
  for (const tag of lifecycleRef?.governanceQueueTags || []) {
    decisionTags.push(`lifecycle_queue_${tag}`);
  }

  return {
    decisionId: `decision_${sha256(`${candidate.candidateId}\n${candidate.reviewLane}\n${candidate.dpfEligibility}`).slice(0, 18)}`,
    candidateId: candidate.candidateId,
    candidateType: candidate.candidateType,
    pdeClass: candidate.pdeClass,
    ruleStrength: candidate.ruleStrength || null,
    statementDigest: shortenText(candidate.statement, 140),
    authorityLevel: candidate.authorityLevel || null,
    evidenceStatus: candidate.evidenceStatus || null,
    scopeStatus: candidate.scopeStatus || null,
    conflictStatus: candidate.conflictStatus || null,
    reviewLane: candidate.reviewLane,
    dpfEligibility: candidate.dpfEligibility,
    recommendedDecision: candidate.recommendedDecision || null,
    targetPackAreaHint,
    operationKind,
    approvalStatus,
    candidateCompilationDisposition,
    reviewDisposition,
    canEnterCandidateCompilation: candidateCompilationDisposition === "include_in_candidate_compilation",
    mustStayInDeferredQueue: [
      "needs_evidence_review",
      "needs_boundary_review",
      "needs_conflict_review"
    ].includes(reviewDisposition) || candidate.dpfEligibility === "eligible_after_human_approval",
    blockedFromPack: reviewDisposition === "rejected_from_pack",
    reviewRequirements,
    decisionTags: unique(decisionTags),
    governanceResolution,
    governanceDecisionTrace,
    governanceLoopRef,
    governanceLoopDecisionTrace,
    lifecycleRef,
    lifecycleDecisionTrace,
    policyContextRefs: [],
    semanticAdvisory: clone(candidate.semanticAdvisory || null),
    knowledgeObjectRefs: candidate.knowledgeObjectRefs || [],
    sourceRefs: candidate.sourceRefs || [],
    evidenceIds: candidate.evidenceIds || [],
    reasons: unique(candidate.reasons || []),
    canAffectPack: false,
    requiresHumanReview: true
  };
}

function buildStrategySummary(candidateDecisions = []) {
  const targetPackAreaHintDistribution = {};
  const reviewDispositionDistribution = {};
  const candidateCompilationDispositionDistribution = {};

  for (const decision of candidateDecisions) {
    targetPackAreaHintDistribution[decision.targetPackAreaHint] = (targetPackAreaHintDistribution[decision.targetPackAreaHint] || 0) + 1;
    reviewDispositionDistribution[decision.reviewDisposition] = (reviewDispositionDistribution[decision.reviewDisposition] || 0) + 1;
    candidateCompilationDispositionDistribution[decision.candidateCompilationDisposition] = (candidateCompilationDispositionDistribution[decision.candidateCompilationDisposition] || 0) + 1;
  }

  return {
    totalReviewedCandidates: candidateDecisions.length,
    candidateCompilationCount: candidateDecisions.filter((item) => item.canEnterCandidateCompilation).length,
    deferredReviewCount: candidateDecisions.filter((item) => item.mustStayInDeferredQueue).length,
    blockedCount: candidateDecisions.filter((item) => item.blockedFromPack).length,
    referenceOnlyCount: candidateDecisions.filter((item) => item.reviewDisposition === "reference_only").length,
    targetPackAreaHintDistribution,
    reviewDispositionDistribution,
    candidateCompilationDispositionDistribution
  };
}

function buildTargetPackAreaHints(candidateDecisions = []) {
  const grouped = new Map();

  for (const decision of candidateDecisions) {
    if (["rejected", "reviewOnly"].includes(decision.targetPackAreaHint)) {
      continue;
    }
    const current = grouped.get(decision.targetPackAreaHint) || {
      targetPackAreaHint: decision.targetPackAreaHint,
      candidateCount: 0,
      decisionIds: [],
      pdeClasses: [],
      note: `这些候选更接近 ${decision.targetPackAreaHint} 区域，但当前仍然只是建包期候选。`
    };
    current.candidateCount += 1;
    current.decisionIds.push(decision.decisionId);
    current.pdeClasses.push(decision.pdeClass);
    grouped.set(decision.targetPackAreaHint, current);
  }

  return Array.from(grouped.values()).map((item) => ({
    ...item,
    decisionIds: unique(item.decisionIds),
    pdeClasses: unique(item.pdeClasses)
  }));
}

function buildCompilationStrategy(candidateDecisions = []) {
  const candidateCompilationQueue = candidateDecisions
    .filter((item) => item.canEnterCandidateCompilation)
    .map((item) => ({
      decisionId: item.decisionId,
      candidateId: item.candidateId,
      targetPackAreaHint: item.targetPackAreaHint,
      pdeClass: item.pdeClass,
      dpfEligibility: item.dpfEligibility,
      reviewLane: item.reviewLane,
      approvalMode: item.dpfEligibility === "eligible_after_human_approval"
        ? "human_approval_before_candidate_promotion"
        : "pde_review_before_candidate_promotion"
    }));

  const deferredReviewQueue = candidateDecisions
    .filter((item) => item.mustStayInDeferredQueue)
    .map((item) => ({
      decisionId: item.decisionId,
      candidateId: item.candidateId,
      targetPackAreaHint: item.targetPackAreaHint,
      reviewDisposition: item.reviewDisposition,
      reviewRequirements: item.reviewRequirements
    }));

  const blockedQueue = candidateDecisions
    .filter((item) => item.blockedFromPack)
    .map((item) => ({
      decisionId: item.decisionId,
      candidateId: item.candidateId,
      targetPackAreaHint: item.targetPackAreaHint,
      reviewDisposition: item.reviewDisposition,
      blockReasons: item.reasons
    }));

  return {
    candidateCompilationQueue,
    deferredReviewQueue,
    blockedQueue,
    targetPackAreaHints: buildTargetPackAreaHints(candidateDecisions),
    dpfConsumptionHints: {
      outputAudience: "dpf_only",
      preferredDecisionSourceField: "candidateDecisions",
      candidateCompilationQueueField: "compilationStrategy.candidateCompilationQueue",
      deferredReviewQueueField: "compilationStrategy.deferredReviewQueue",
      blockedQueueField: "compilationStrategy.blockedQueue"
    }
  };
}

function buildCompilationGate(candidateDecisions = [], strategySummary = {}) {
  const totalReviewedCandidates = strategySummary.totalReviewedCandidates || candidateDecisions.length || 0;
  const candidateCompilationCount = strategySummary.candidateCompilationCount || 0;
  const deferredReviewCount = strategySummary.deferredReviewCount || 0;
  const blockedCount = strategySummary.blockedCount || 0;
  const referenceOnlyCount = strategySummary.referenceOnlyCount || 0;
  const evidenceReviewCount = candidateDecisions.filter((item) => item.reviewDisposition === "needs_evidence_review").length;
  const boundaryReviewCount = candidateDecisions.filter((item) => item.reviewDisposition === "needs_boundary_review").length;
  const conflictReviewCount = candidateDecisions.filter((item) => item.reviewDisposition === "needs_conflict_review").length;
  const humanApprovalRequiredCount = candidateDecisions.filter((item) => item.approvalStatus === "requires_human_approval").length;
  const governanceHumanDecisionCount = candidateDecisions.filter(
    (item) => item.governanceResolution?.requiresHumanDecision === true
  ).length;

  let status = "blocked_no_candidate_compilation_queue";
  let ready = false;
  let reason = "当前没有可进入 DPF candidate 编译的候选。";
  let nextStage = "pde_semantic_grading";

  if (candidateCompilationCount > 0) {
    status = "ready_for_dpf_candidate_compilation";
    ready = true;
    reason = "当前已形成 candidate compilation queue，可以继续进入 DPF candidate 编译。";
    nextStage = "dpf_pack_patch_candidate";
  } else if (evidenceReviewCount > 0) {
    status = "blocked_by_evidence_review";
    reason = "当前仍有候选缺少证据，必须先完成补证据。";
    nextStage = "pde_evidence_resolution";
  } else if (boundaryReviewCount > 0) {
    status = "blocked_by_boundary_review";
    reason = "当前仍有候选范围边界不清，必须先澄清适用范围。";
    nextStage = "pde_boundary_review";
  } else if (conflictReviewCount > 0) {
    status = "blocked_by_conflict_review";
    reason = "当前仍有候选冲突未裁决，必须先完成冲突审查。";
    nextStage = "pde_conflict_review";
  } else if (blockedCount > 0) {
    status = "blocked_no_promotable_candidates";
    reason = "当前候选已被阻断或拒绝，无法进入 DPF candidate 编译。";
    nextStage = "pde_semantic_grading";
  } else if (totalReviewedCandidates === 0) {
    status = "blocked_empty_strategy";
    reason = "当前没有可供 PDE 决策的候选。";
    nextStage = "dkb_source_candidate_pool";
  }

  const blockingReasons = unique([
    evidenceReviewCount > 0 ? `仍有 ${evidenceReviewCount} 条候选需要补证据。` : null,
    boundaryReviewCount > 0 ? `仍有 ${boundaryReviewCount} 条候选需要澄清边界。` : null,
    conflictReviewCount > 0 ? `仍有 ${conflictReviewCount} 条候选需要冲突审查。` : null,
    blockedCount > 0 ? `仍有 ${blockedCount} 条候选被明确阻断。` : null,
    candidateCompilationCount === 0 ? "当前 candidate compilation queue 为空。" : null
  ]);

  return {
    status,
    ready,
    reason,
    nextStage,
    proceedCondition: ready
      ? "可以进入 DPF candidate 编译，但所有候选仍然保持 candidate only 且必须继续人工审批。"
      : "必须先处理补证据、边界澄清或冲突裁决，才能继续进入 DPF candidate 编译。",
    queueSummary: {
      totalReviewedCandidates,
      candidateCompilationCount,
      deferredReviewCount,
      blockedCount,
      referenceOnlyCount
    },
    reviewReadiness: {
      evidenceReviewCount,
      boundaryReviewCount,
      conflictReviewCount,
      humanApprovalRequiredCount,
      governanceHumanDecisionCount,
      canAutoAdvanceToDpfCandidateCompilation: false
    },
    blockingReasons
  };
}

function buildSourceSemanticGradingRef(semanticGrading = {}) {
  return {
    schemaVersion: semanticGrading.schemaVersion || null,
    generatedBy: semanticGrading.generatedBy || null,
    generatedAt: semanticGrading.generatedAt || null,
    gradingSummary: semanticGrading.gradingSummary || null,
    gradedCandidateCount: (semanticGrading.gradedCandidates || []).length,
    semanticAdvisoryCount: semanticGrading.semanticAdvisoryRef?.advisoryCount || 0,
    sourceLineageSummary: clone(semanticGrading.sourceCandidatePoolRef?.sourceLineageSummary || null)
  };
}

function buildTrustLayerSummary({
  semanticGrading = null,
  policyContextSummary = null,
  candidateDecisions = [],
  strategySummary = null
} = {}) {
  const sourceSummary = semanticGrading?.sourceCandidatePoolRef?.sourceSummary || {};
  const sourceLineageSummary = buildSourceDecisionLineageSummary(
    candidateDecisions,
    semanticGrading?.sourceCandidatePoolRef || null
  );
  const knowledgeLinkedDecisions = (candidateDecisions || []).filter((item) => Array.isArray(item.knowledgeObjectRefs) && item.knowledgeObjectRefs.length > 0);
  const linkedKnowledgeObjectRefCount = knowledgeLinkedDecisions.reduce(
    (count, item) => count + (Array.isArray(item.knowledgeObjectRefs) ? item.knowledgeObjectRefs.length : 0),
    0
  );
  const governedDecisions = (candidateDecisions || []).filter((item) => item.governanceResolution);
  const governanceLoopLinkedDecisions = (candidateDecisions || []).filter((item) => item.governanceLoopRef);

  return {
    sourceLayer: {
      sourceDocumentCount: semanticGrading?.sourceCandidatePoolRef?.sourceDocumentCount || 0,
      chunkCount: semanticGrading?.sourceCandidatePoolRef?.chunkCount || 0,
      authorityLevelDistribution: clone(sourceSummary.authorityLevelDistribution || {}),
      authorityScoreSummary: clone(sourceSummary.authorityScoreSummary || null),
      sourceLineageSummary
    },
    knowledgeLayer: {
      linkedCandidateCount: knowledgeLinkedDecisions.length,
      linkedKnowledgeObjectRefCount
    },
    semanticLayer: {
      gradedCandidateCount: (semanticGrading?.gradedCandidates || []).length,
      semanticAdvisoryCount: semanticGrading?.semanticAdvisoryRef?.advisoryCount || 0,
      readyForPdeReviewCount: semanticGrading?.gradingSummary?.readyForPdeReviewCount || 0,
      deferredReviewCount: strategySummary?.deferredReviewCount || 0
    },
    governanceLayer: {
      policyContextCount: policyContextSummary?.contextCount || 0,
      governanceResolutionCount: semanticGrading?.governanceResolutionRef?.candidateResolutionCount || 0,
      governanceFinalRecommendationStatus: semanticGrading?.governanceResolutionRef?.finalRecommendationStatus || null,
      governanceLoopDecisionCount: governanceLoopLinkedDecisions.length,
      governanceLoopReadyCount: governanceLoopLinkedDecisions.filter((item) => item.governanceLoopRef?.loopState === "ready").length,
      governanceLoopBlockedCount: governanceLoopLinkedDecisions.filter((item) => item.governanceLoopRef?.loopState === "blocked").length,
      autonomousLoopCandidateCount: governanceLoopLinkedDecisions.filter((item) => item.governanceLoopRef?.eligibleForAutonomousLoop === true).length,
      governedDecisionCount: governedDecisions.length,
      humanDecisionCandidateCount: governedDecisions.filter((item) => item.governanceResolution?.requiresHumanDecision === true).length,
      blockedDecisionCount: strategySummary?.blockedCount || 0
    }
  };
}

function buildDecisionContract() {
  return {
    contractVersion: "pde_candidate_review_decision_contract_v1",
    outputAudience: "dpf_only",
    decisionMode: "build_strategy_draft_only",
    candidateCompilationLifecycle: "build_time_candidate_only",
    canAffectPack: false,
    requiresHumanReview: true,
    decisionDimensions: {
      candidateCompilationDisposition: [
        "include_in_candidate_compilation",
        "exclude_from_candidate_compilation"
      ],
      reviewDisposition: [
        "ready_for_pde_review",
        "needs_evidence_review",
        "needs_boundary_review",
        "needs_conflict_review",
        "rejected_from_pack",
        "reference_only"
      ]
    },
    queuePolicy: {
      candidateCompilationQueue: "只表达哪些候选可进入 DPF candidate 编译，不代表可直接影响 Pack。",
      deferredReviewQueue: "表达仍需证据、边界或冲突复核的候选。",
      blockedQueue: "表达明确不能进入 Pack 的候选。"
    }
  };
}

function buildStrategySafetyBoundary() {
  return {
    lifecycle: "build_time_pde_build_strategy_draft_only",
    outputAudience: "dpf_only",
    canGeneratePackPatch: false,
    canAffectPack: false,
    requiresHumanReview: true,
    forbiddenActions: [
      "不得把 build strategy draft 当成正式 Pack 变更。",
      "不得把 candidateCompilationQueue 直接当成批准结果。",
      "不得跳过 deferredReviewQueue 或 blockedQueue 的人工处理。",
      "不得把 PDE 决议草案扩展成运行期策略。"
    ],
    boundaryAnswers: {
      ...buildBoundaryAnswers(),
      pdeDecisionBoundary: "当前对象只是 PDE 审查决议与建包策略草案，供 DPF 候选编译消费。",
      dpfBoundary: "DPF 只能把这些决议当成候选输入，不能据此直接修改正式 Pack。",
      runtimeBoundary: "当前对象不进入请求期主链，也不进入 PMA、TR 或运行期执行。"
    }
  };
}

function buildStrategyDiagnostics({
  semanticGrading = null,
  strategySummary = null,
  policyContextSummary = null,
  compilationGate = null,
  sourceMode = "semantic_grading"
} = {}) {
  return {
    sourceMode,
    sourceSemanticGradingSchemaVersion: semanticGrading?.schemaVersion || null,
    reviewedCandidateCount: (semanticGrading?.gradedCandidates || []).length,
    strategySummary,
    policyContextCount: policyContextSummary?.contextCount || 0,
    governanceResolutionCount: semanticGrading?.governanceResolutionRef?.candidateResolutionCount || 0,
    governanceFinalRecommendationStatus: semanticGrading?.governanceResolutionRef?.finalRecommendationStatus || null,
    compilationGateStatus: compilationGate?.status || null,
    compilationGateReady: compilationGate?.ready === true,
    runtimeTouched: false
  };
}

function buildPdeBuildStrategyDraft({
  semanticGrading,
  pdeInputContract = null,
  generatedAt = new Date().toISOString(),
  outputDir = null,
  sourceMode = "semantic_grading"
}) {
  if (!semanticGrading || semanticGrading.schemaVersion !== "pde_semantic_grading_v1") {
    throw new Error("buildPdeBuildStrategyDraft 需要有效的 pde_semantic_grading_v1 输入。");
  }
  if (pdeInputContract && pdeInputContract.schemaVersion !== "tad_os_pde_input_contract_v1") {
    throw new Error("buildPdeBuildStrategyDraft 传入 pdeInputContract 时，必须是有效的 tad_os_pde_input_contract_v1。");
  }

  const policyContextInput = pdeInputContract?.pdeTasks?.policyContextInput || [];
  const ruleLifecycleLookup = buildRuleLifecycleLookup(pdeInputContract?.pdeTasks?.ruleStrategyInput || []);
  const ruleGovernanceLoopLookup = buildRuleGovernanceLoopLookup(pdeInputContract?.pdeTasks?.ruleStrategyInput || []);
  const policyContextSummary = buildPolicyContextSummary(policyContextInput);
  const candidateDecisions = (semanticGrading.gradedCandidates || []).map((candidate) => {
    const decision = buildCandidateDecision(
      candidate,
      policyContextInput,
      ruleLifecycleLookup,
      ruleGovernanceLoopLookup
    );
    decision.policyContextRefs = buildDecisionPolicyContextRefs(policyContextInput, decision);
    return decision;
  });
  const strategySummary = buildStrategySummary(candidateDecisions);
  const compilationStrategy = buildCompilationStrategy(candidateDecisions);
  const compilationGate = buildCompilationGate(candidateDecisions, strategySummary);
  const diagnostics = buildStrategyDiagnostics({
    semanticGrading,
    strategySummary,
    policyContextSummary,
    compilationGate,
    sourceMode
  });

  const buildStrategyDraft = {
    schemaVersion: "pde_build_strategy_draft_v1",
    generatedBy: "Kepler",
    generatedAt,
    sourceMode,
    sourceSemanticGradingRef: buildSourceSemanticGradingRef(semanticGrading),
    decisionContract: buildDecisionContract(),
    policyContextSummary,
    trustLayerSummary: buildTrustLayerSummary({
      semanticGrading,
      policyContextSummary,
      candidateDecisions,
      strategySummary
    }),
    strategySummary,
    candidateDecisions,
    compilationStrategy,
    compilationGate,
    trustSnapshot: buildBuildStrategyTrustSnapshot({
      strategySummary,
      policyContextSummary
    }),
    safetyBoundary: buildStrategySafetyBoundary(),
    diagnostics
  };

  if (outputDir) {
    writeJsonFile(path.join(path.resolve(outputDir), "pde-build-strategy-draft.json"), buildStrategyDraft);
  }

  return {
    buildStrategyDraft,
    strategySummary,
    candidateDecisions,
    compilationStrategy,
    diagnostics
  };
}

function buildPdeSemanticGrading({
  candidatePool,
  governanceResolutionZone = null,
  semanticAdvisories = null,
  generatedAt = new Date().toISOString(),
  outputDir = null,
  sourceMode = "candidate_pool"
}) {
  if (!candidatePool || candidatePool.schemaVersion !== "dkb_source_candidate_pool_v1") {
    throw new Error("buildPdeSemanticGrading 需要有效的 dkb_source_candidate_pool_v1 输入。");
  }

  const sourceCandidates = flattenCandidates(candidatePool);
  const conflictMaps = buildConflictMaps(sourceCandidates, candidatePool);
  const governanceResolutionMap = buildGovernanceResolutionMap(governanceResolutionZone);
  const semanticAdvisoryMap = buildSemanticAdvisoryMap(semanticAdvisories);
  const gradedCandidates = sourceCandidates.map((candidate) => buildGradedCandidate(
    candidate,
    conflictMaps,
    governanceResolutionMap,
    semanticAdvisoryMap
  ));
  const gradingSummary = buildGradingSummary(gradedCandidates);
  const semanticGroups = buildSemanticGroups(gradedCandidates);
  const conflictFindings = buildConflictFindings(gradedCandidates);
  const evidenceGaps = buildEvidenceGaps(gradedCandidates);
  const boundaryQuestions = buildBoundaryQuestions(gradedCandidates);
  const humanReviewSelection = buildHumanReviewQueue(gradedCandidates);
  const humanReviewQueue = humanReviewSelection.items;
  const dpfReadiness = buildDpfReadiness(gradedCandidates);
  const diagnostics = buildDiagnostics({
    candidatePool,
    gradingSummary,
    sourceMode,
    governanceResolutionZone,
    humanReviewQueueSummary: humanReviewSelection.summary,
    semanticAdvisories
  });

  const semanticGrading = {
    schemaVersion: "pde_semantic_grading_v1",
    generatedBy: "Kepler",
    generatedAt,
    sourceCandidatePoolRef: buildSourceCandidatePoolRef(candidatePool),
    gradingSummary,
    gradedCandidates,
    semanticGroups,
    conflictFindings,
    evidenceGaps,
    boundaryQuestions,
    humanReviewQueue,
    humanReviewQueueSummary: humanReviewSelection.summary,
    dpfReadiness,
    governanceResolutionRef: governanceResolutionZone
      ? {
        schemaVersion: governanceResolutionZone.schemaVersion,
        generatedAt: governanceResolutionZone.generatedAt || null,
        candidateResolutionCount: Array.isArray(governanceResolutionZone.candidateResolutionIndex)
          ? governanceResolutionZone.candidateResolutionIndex.length
          : 0,
        finalRecommendationStatus: governanceResolutionZone.finalRecommendation?.status || null
      }
      : null,
    semanticAdvisoryRef: semanticAdvisoryMap
      ? {
        advisoryCount: semanticAdvisoryMap.size,
        advisedCandidateIds: Array.from(semanticAdvisoryMap.keys())
      }
      : null,
    trustSnapshot: buildSemanticGradingTrustSnapshot({
      gradingSummary,
      dpfReadiness,
      conflictFindings,
      evidenceGaps,
      boundaryQuestions,
      governanceResolutionRef: governanceResolutionZone
        ? {
          candidateResolutionCount: Array.isArray(governanceResolutionZone.candidateResolutionIndex)
            ? governanceResolutionZone.candidateResolutionIndex.length
            : 0
        }
        : null
    }),
    safetyBoundary: buildSafetyBoundary(),
    diagnostics
  };

  if (outputDir) {
    writeJsonFile(path.join(path.resolve(outputDir), "pde-semantic-grading.json"), semanticGrading);
  }

  return {
    semanticGrading,
    gradingSummary,
    humanReviewQueue,
    conflictFindings,
    evidenceGaps,
    boundaryQuestions,
    dpfReadiness,
    diagnostics
  };
}

module.exports = {
  buildPdeSemanticGrading,
  buildPdeBuildStrategyDraft
};
