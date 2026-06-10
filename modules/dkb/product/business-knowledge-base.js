"use strict";

const path = require("node:path");

const { sha256 } = require("../normalization/markdown-frontmatter");
const { buildBoundaryAnswers } = require("./pack-prd-drafter");
const { buildKnowledgeBaseTrustSnapshot } = require("./trust-snapshot");
const {
  attachKnowledgeLifecycle,
  buildKnowledgeLifecycleSummary,
  refreshKnowledgeLifecycleStrategies
} = require("./knowledge-lifecycle");
const {
  attachEntryProfiles,
  buildEntryModelContract,
  buildEntryModelSummary
} = require("./knowledge-entry-model");
const { buildEntryGovernanceLoop } = require("./knowledge-entry-governance-loop");
const { applyKnowledgeLineage } = require("./knowledge-lineage-registry");
const { writeJsonFile } = require("../registry/persistence");
const { buildSourceAuthorityProfile, summarizeScoreList } = require("./scoring");

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeId(value, fallback = "item") {
  const text = normalizeText(value || fallback)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_-]+/gu, "_")
    .replace(/^_+|_+$/gu, "");
  return text || fallback;
}

function shortenText(value, maxLength = 180) {
  const text = normalizeText(value);
  if (text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, maxLength)}…`;
}

function compactObject(value = {}) {
  return Object.fromEntries(
    Object.entries(value || {}).filter(([, item]) => item !== null && item !== undefined)
  );
}

function flattenCandidates(candidatePool = {}) {
  return [
    ...(candidatePool.candidateFacts || []),
    ...(candidatePool.candidateRules || []),
    ...(candidatePool.candidateActionPoints || []),
    ...(candidatePool.candidateConstraints || [])
  ];
}

function buildCandidateMap(candidatePool = {}) {
  return new Map(
    flattenCandidates(candidatePool).map((candidate) => [candidate.candidateId, candidate])
  );
}

function buildGradedCandidateMap(semanticGrading = {}) {
  return new Map(
    (semanticGrading.gradedCandidates || []).map((candidate) => [candidate.candidateId, candidate])
  );
}

function readDocumentScopeValue(document = {}, keys = []) {
  for (const key of keys) {
    const frontmatterValue = document.frontmatter?.[key];
    if (normalizeText(frontmatterValue)) {
      return normalizeText(frontmatterValue);
    }
  }
  for (const key of keys) {
    const metadataValue = document.metadata?.[key];
    if (normalizeText(metadataValue)) {
      return normalizeText(metadataValue);
    }
  }
  return "";
}

function collectDocumentScopeValues(sourceDocuments = [], keys = []) {
  return unique(
    (sourceDocuments || [])
      .map((document) => readDocumentScopeValue(document, keys))
      .filter(Boolean)
  );
}

function resolveScopeField({
  explicitValue,
  documentValues = [],
  fallbackValue,
  normalizedFallback
}) {
  if (normalizeText(explicitValue)) {
    return {
      value: normalizeId(explicitValue, normalizedFallback),
      provenance: "payload"
    };
  }

  if (documentValues.length === 1) {
    return {
      value: normalizeId(documentValues[0], normalizedFallback),
      provenance: "document"
    };
  }

  return {
    value: normalizeId(fallbackValue, normalizedFallback),
    provenance: "generated"
  };
}

function isHttpUrl(value) {
  return /^https?:\/\//iu.test(normalizeText(value));
}

function stripFileExtension(value) {
  return String(value || "").replace(/\.[A-Za-z0-9]+$/u, "");
}

function buildCollectionSeed(baseValue) {
  const normalizedBase = normalizeId(baseValue, "source_materials");
  return /(?:^|_)materials$/u.test(normalizedBase)
    ? normalizedBase
    : normalizeId(`${normalizedBase}_materials`, "collection");
}

function buildSourceSetSeed(baseValue) {
  const normalizedBase = normalizeId(baseValue, "source_materials");
  return /(?:^|_)batch$/u.test(normalizedBase)
    ? normalizedBase
    : normalizeId(`${normalizedBase}_batch`, "source_set");
}

function deriveScopeSeed({
  sourceRoot = null,
  attachedDocuments = [],
  sourceDocuments = []
}) {
  if (Array.isArray(attachedDocuments) && attachedDocuments.length > 0) {
    return "uploaded_materials";
  }

  if (typeof sourceRoot === "string" && normalizeText(sourceRoot)) {
    if (isHttpUrl(sourceRoot)) {
      try {
        const hostname = new URL(sourceRoot).hostname || "web_source";
        return normalizeId(stripFileExtension(hostname), "web_source");
      } catch {
        return "web_source";
      }
    }
    return normalizeId(stripFileExtension(path.basename(sourceRoot)), "source_materials");
  }

  if (Array.isArray(sourceRoot) && sourceRoot.length > 0) {
    const firstUrl = normalizeText(sourceRoot[0]);
    if (isHttpUrl(firstUrl)) {
      try {
        const hostname = new URL(firstUrl).hostname || "web_source";
        return normalizeId(stripFileExtension(hostname), "web_source");
      } catch {
        return "web_source";
      }
    }
  }

  const firstDocument = sourceDocuments.find((item) => normalizeText(item.relativePath || item.title || item.originPath));
  if (!firstDocument) {
    return "source_materials";
  }
  return normalizeId(stripFileExtension(
    firstDocument.relativePath
      ? path.basename(firstDocument.relativePath)
      : firstDocument.title || path.basename(firstDocument.originPath || "source_materials")
  ), "source_materials");
}

function resolveSuggestedScopeField({
  explicitValue,
  documentValues = [],
  generatedValue = null,
  normalizedFallback,
  allowGenerated = true
}) {
  if (normalizeText(explicitValue)) {
    return {
      value: normalizeId(explicitValue, normalizedFallback),
      provenance: "payload"
    };
  }

  if (documentValues.length === 1) {
    return {
      value: normalizeId(documentValues[0], normalizedFallback),
      provenance: "document"
    };
  }

  if (documentValues.length > 1) {
    return {
      value: null,
      provenance: "conflict"
    };
  }

  if (allowGenerated && normalizeText(generatedValue)) {
    return {
      value: normalizeId(generatedValue, normalizedFallback),
      provenance: "generated"
    };
  }

  return {
    value: null,
    provenance: "missing"
  };
}

function buildDkbSourceScopeSuggestion({
  sourceDocuments = [],
  sourceOptions = {},
  sourceSummary = {},
  sourceRoot = null,
  attachedDocuments = []
}) {
  const tenantValues = collectDocumentScopeValues(sourceDocuments, ["tenantId", "tenant"]);
  const projectValues = collectDocumentScopeValues(sourceDocuments, ["projectId", "project"]);
  const domainValues = collectDocumentScopeValues(sourceDocuments, ["domainId", "domain"]);
  const collectionValues = collectDocumentScopeValues(sourceDocuments, ["collectionId", "collection"]);
  const sourceSetValues = collectDocumentScopeValues(sourceDocuments, ["sourceSetId", "sourceSet"]);
  const scopeSeed = deriveScopeSeed({
    sourceRoot,
    attachedDocuments,
    sourceDocuments
  });

  const tenant = resolveSuggestedScopeField({
    explicitValue: sourceOptions.tenantId || sourceOptions.tenant,
    documentValues: tenantValues,
    generatedValue: null,
    normalizedFallback: "tenant",
    allowGenerated: false
  });
  const project = resolveSuggestedScopeField({
    explicitValue: sourceOptions.projectId || sourceOptions.project || sourceSummary.projectId,
    documentValues: projectValues,
    generatedValue: scopeSeed,
    normalizedFallback: "project"
  });
  const domain = resolveSuggestedScopeField({
    explicitValue: sourceOptions.domainId || sourceOptions.domain,
    documentValues: domainValues,
    generatedValue: null,
    normalizedFallback: "domain",
    allowGenerated: false
  });
  const collection = resolveSuggestedScopeField({
    explicitValue: sourceOptions.collectionId || sourceOptions.collection,
    documentValues: collectionValues,
    generatedValue: buildCollectionSeed(project.value || scopeSeed),
    normalizedFallback: "collection"
  });
  const sourceSet = resolveSuggestedScopeField({
    explicitValue: sourceOptions.sourceSetId || sourceOptions.sourceSet,
    documentValues: sourceSetValues,
    generatedValue: buildSourceSetSeed(collection.value || scopeSeed),
    normalizedFallback: "source_set"
  });

  const suggestedScope = {
    tenantId: tenant.value,
    projectId: project.value,
    domainId: domain.value,
    collectionId: collection.value,
    sourceSetId: sourceSet.value
  };
  const normalizedPreviewScope = {
    ...suggestedScope,
    tenantId: suggestedScope.tenantId || "tenant_unassigned"
  };
  const isolationPreview = buildIsolationBoundary({
    sourceDocuments,
    knowledgeScope: normalizedPreviewScope
  });
  const conflictingFields = [
    ["tenantId", tenant.provenance],
    ["projectId", project.provenance],
    ["domainId", domain.provenance],
    ["collectionId", collection.provenance],
    ["sourceSetId", sourceSet.provenance]
  ].filter(([, provenance]) => provenance === "conflict").map(([field]) => field);
  const missingFields = Object.entries(suggestedScope)
    .filter(([, value]) => !normalizeText(value))
    .map(([field]) => field);

  return {
    schemaVersion: "tad_os_dkb_source_scope_suggestion_v1",
    suggestedScope,
    provenance: {
      tenantId: tenant.provenance,
      projectId: project.provenance,
      domainId: domain.provenance,
      collectionId: collection.provenance,
      sourceSetId: sourceSet.provenance
    },
    sourceHint: {
      scopeSeed,
      sourceMode: Array.isArray(sourceRoot)
        ? "webpage_list"
        : normalizeText(sourceRoot)
          ? (isHttpUrl(sourceRoot) ? "webpage" : "directory")
          : attachedDocuments.length > 0
            ? "uploaded_documents"
            : "documents_only"
    },
    documentScopeIndex: {
      tenantIds: tenantValues.map((value) => normalizeId(value, "tenant")),
      projectIds: projectValues.map((value) => normalizeId(value, "project")),
      domainIds: domainValues.map((value) => normalizeId(value, "domain")),
      collectionIds: collectionValues.map((value) => normalizeId(value, "collection")),
      sourceSetIds: sourceSetValues.map((value) => normalizeId(value, "source_set"))
    },
    conflictingFields,
    missingFields,
    isolationPreview,
    recommendedAction: conflictingFields.length > 0
      ? "当前资料的范围标记存在冲突，先拆开或澄清后再继续建包。"
      : missingFields.includes("tenantId") || missingFields.includes("domainId")
        ? "系统已补出稳定默认值，但 tenant 或 domain 仍建议人工确认。"
        : "当前建议值可直接作为资料归属初稿，再继续建包。"
  };
}

function buildKnowledgeScope({
  sourceDocuments = [],
  sourceOptions = {},
  sourceSummary = {},
  batchId = null
}) {
  const batchSuffix = normalizeId(batchId || "batch", "batch").slice(0, 12);
  const tenantValues = collectDocumentScopeValues(sourceDocuments, ["tenantId", "tenant"]);
  const projectValues = collectDocumentScopeValues(sourceDocuments, ["projectId", "project"]);
  const domainValues = collectDocumentScopeValues(sourceDocuments, ["domainId", "domain"]);
  const collectionValues = collectDocumentScopeValues(sourceDocuments, ["collectionId", "collection"]);
  const sourceSetValues = collectDocumentScopeValues(sourceDocuments, ["sourceSetId", "sourceSet"]);

  const tenant = resolveScopeField({
    explicitValue: sourceOptions.tenantId || sourceOptions.tenant,
    documentValues: tenantValues,
    fallbackValue: "tenant_unassigned",
    normalizedFallback: "tenant_unassigned"
  });
  const project = resolveScopeField({
    explicitValue: sourceOptions.projectId || sourceSummary.projectId,
    documentValues: projectValues,
    fallbackValue: `project_${batchSuffix}`,
    normalizedFallback: "project"
  });
  const domain = resolveScopeField({
    explicitValue: sourceOptions.domainId || sourceOptions.domain,
    documentValues: domainValues,
    fallbackValue: "domain_generic",
    normalizedFallback: "domain_generic"
  });
  const collection = resolveScopeField({
    explicitValue: sourceOptions.collectionId || sourceOptions.collection,
    documentValues: collectionValues,
    fallbackValue: `${project.value}__${domain.value}`,
    normalizedFallback: "collection"
  });
  const sourceSet = resolveScopeField({
    explicitValue: sourceOptions.sourceSetId || sourceOptions.sourceSet,
    documentValues: sourceSetValues,
    fallbackValue: `${collection.value}__${batchSuffix}`,
    normalizedFallback: "source_set"
  });

  return {
    tenantId: tenant.value,
    projectId: project.value,
    domainId: domain.value,
    collectionId: collection.value,
    sourceSetId: sourceSet.value,
    provenance: {
      tenantId: tenant.provenance,
      projectId: project.provenance,
      domainId: domain.provenance,
      collectionId: collection.provenance,
      sourceSetId: sourceSet.provenance
    },
    documentScopeIndex: {
      tenantIds: tenantValues.map((value) => normalizeId(value, "tenant")),
      projectIds: projectValues.map((value) => normalizeId(value, "project")),
      domainIds: domainValues.map((value) => normalizeId(value, "domain")),
      collectionIds: collectionValues.map((value) => normalizeId(value, "collection")),
      sourceSetIds: sourceSetValues.map((value) => normalizeId(value, "source_set"))
    }
  };
}

function buildIsolationBoundary({
  sourceDocuments = [],
  knowledgeScope = null
}) {
  const domainValues = collectDocumentScopeValues(sourceDocuments, ["domainId", "domain"])
    .map((value) => normalizeId(value, "domain"))
    .filter((value) => value && value !== "domain");
  const projectValues = collectDocumentScopeValues(sourceDocuments, ["projectId", "project"])
    .map((value) => normalizeId(value, "project"))
    .filter(Boolean);
  const tenantValues = collectDocumentScopeValues(sourceDocuments, ["tenantId", "tenant"])
    .map((value) => normalizeId(value, "tenant"))
    .filter(Boolean);
  const foreignDomainSourceIds = [];

  if (knowledgeScope?.domainId) {
    for (const document of sourceDocuments || []) {
      const rawDomainValue = readDocumentScopeValue(document, ["domainId", "domain"]);
      const domainValue = normalizeId(rawDomainValue, "domain");
      if (rawDomainValue && domainValue !== knowledgeScope.domainId) {
        foreignDomainSourceIds.push(document.sourceId);
      }
    }
  }

  const isolationIssues = [];
  const hasExplicitBatchScopeEvidence = (
    ["explicit", "payload"].includes(knowledgeScope?.provenance?.tenantId)
    && ["explicit", "payload"].includes(knowledgeScope?.provenance?.projectId)
    && ["explicit", "payload"].includes(knowledgeScope?.provenance?.domainId)
  );
  const missingScopeEvidence = tenantValues.length === 0
    && projectValues.length === 0
    && domainValues.length === 0
    && hasExplicitBatchScopeEvidence === false;

  if (knowledgeScope?.tenantId === "tenant_unassigned") {
    isolationIssues.push({
      issueId: "scope_missing_tenant",
      issueType: "missing_scope",
      field: "tenantId",
      severity: "high",
      message: "当前知识库还没有明确 tenantId，不能作为正式企业知识库发布。"
    });
  }
  if ((tenantValues || []).length > 1) {
    isolationIssues.push({
      issueId: "scope_mixed_tenant",
      issueType: "mixed_scope",
      field: "tenantId",
      severity: "high",
      message: "当前资料出现多个 tenant 归属，必须先拆分再继续。"
    });
  }
  if ((projectValues || []).length > 1) {
    isolationIssues.push({
      issueId: "scope_mixed_project",
      issueType: "mixed_scope",
      field: "projectId",
      severity: "high",
      message: "当前资料出现多个 project 归属，必须先拆分项目资料集。"
    });
  }
  if ((domainValues || []).length > 1 || foreignDomainSourceIds.length > 0) {
    isolationIssues.push({
      issueId: "scope_mixed_domain",
      issueType: "mixed_scope",
      field: "domainId",
      severity: "high",
      message: "当前资料出现跨 domain 混入，不能直接当成正式业务知识库。"
    });
  }
  if (missingScopeEvidence) {
    isolationIssues.push({
      issueId: "scope_unverified",
      issueType: "missing_scope_evidence",
      field: "source_scope_metadata",
      severity: "high",
      message: "当前资料批次缺少 document 级范围标记，暂时不能证明已经完成企业级隔离。"
    });
  }

  return {
    isolated: isolationIssues.length === 0,
    isolationIssues,
    foreignDomainSourceIds: unique(foreignDomainSourceIds),
    sourceScopeSummary: {
      tenantCount: tenantValues.length,
      projectCount: projectValues.length,
      domainCount: domainValues.length,
      missingScopeEvidence,
      hasExplicitBatchScopeEvidence
    }
  };
}

function buildSourceDocumentRows(sourceDocuments = []) {
  return (sourceDocuments || []).map((document) => {
    const authorityProfile = buildSourceAuthorityProfile(document);
    return {
    sourceId: document.sourceId,
    title: document.title || null,
    sourceType: document.sourceType || null,
    authorityLevel: authorityProfile.authorityLevel || document.authorityLevel || null,
    sourceAuthorityScore: document.sourceAuthorityScore ?? authorityProfile.sourceAuthorityScore,
    sourceAuthorityBand: document.sourceAuthorityBand || authorityProfile.sourceAuthorityBand || null,
    sourceAuthorityTier: document.sourceAuthorityTier || authorityProfile.sourceAuthorityTier || null,
    relativePath: document.relativePath || null,
    originPath: document.originPath || null,
    tags: document.tags || [],
    declaredDomain: readDocumentScopeValue(document, ["domainId", "domain"]) || null,
    declaredProjectId: readDocumentScopeValue(document, ["projectId", "project"]) || null,
    declaredTenantId: readDocumentScopeValue(document, ["tenantId", "tenant"]) || null,
    checksum: document.checksum || null,
    rawTextPreview: shortenText(document.rawText || "", 220)
  };
  });
}

function buildSourceCatalog({
  sourceDocuments = [],
  candidatePool = {},
  sourceRegistry = null,
  knowledgeScope = null,
  isolationBoundary = null
}) {
  const bySourceType = {};
  const byAuthorityLevel = {};
  const authorityScores = [];

  for (const document of sourceDocuments || []) {
    const authorityProfile = buildSourceAuthorityProfile(document);
    bySourceType[document.sourceType || "unknown"] = (bySourceType[document.sourceType || "unknown"] || 0) + 1;
    byAuthorityLevel[document.authorityLevel || "unknown"] = (byAuthorityLevel[document.authorityLevel || "unknown"] || 0) + 1;
    authorityScores.push(document.sourceAuthorityScore ?? authorityProfile.sourceAuthorityScore);
  }

  return {
    sourceDocumentCount: sourceDocuments.length,
    chunkCount: (candidatePool.chunks || []).length,
    sourceRegistryEntryCount: sourceRegistry?.entryCount || 0,
    sourceTypeDistribution: bySourceType,
    authorityLevelDistribution: byAuthorityLevel,
    authorityScoreSummary: summarizeScoreList(authorityScores),
    sourceDocuments: buildSourceDocumentRows(sourceDocuments),
    scope: knowledgeScope,
    isolationBoundary
  };
}

function mapPdeClassToCollection(pdeClass) {
  switch (pdeClass) {
    case "source_fact":
      return "facts";
    case "business_rule_candidate":
      return "rules";
    case "action_obligation_candidate":
      return "actionObligations";
    case "constraint_candidate":
      return "constraints";
    case "validation_candidate":
      return "validationHints";
    case "prompt_hint_candidate":
      return "promptHints";
    case "non_pack_material":
      return "referenceOnly";
    case "reject_for_pack":
      return "rejected";
    default:
      return "reviewOnly";
  }
}

function buildUsableIn(gradedCandidate = {}) {
  const usableIn = ["rag", "obsidian_reference"];
  if (gradedCandidate.pdeClass !== "reject_for_pack") {
    usableIn.push("prd_candidate");
  }
  if (gradedCandidate.reviewLane !== "reject_from_pack") {
    usableIn.push("pde_candidate");
  }
  if ([
    "eligible_after_pde_review",
    "eligible_after_human_approval"
  ].includes(gradedCandidate.dpfEligibility)) {
    usableIn.push("dpf_candidate_after_review");
  }
  return unique(usableIn);
}

function buildKnowledgeEntry({
  sourceCandidate = {},
  gradedCandidate = {},
  knowledgeScope = null
}) {
  const sourceEvidenceProfile = compactObject({
    sourceAuthorityScore: gradedCandidate.sourceAuthorityScore ?? sourceCandidate.sourceAuthorityScore ?? null,
    sourceAuthorityTier: gradedCandidate.sourceAuthorityTier || sourceCandidate.sourceAuthorityTier || null,
    confidenceScore: gradedCandidate.confidenceScore ?? sourceCandidate.confidenceScore ?? null,
    confidenceBand: gradedCandidate.confidenceBand || sourceCandidate.confidenceBand || null,
    reviewPriorityScore: gradedCandidate.reviewPriorityScore ?? sourceCandidate.reviewPriorityScore ?? null,
    reviewPriorityBand: gradedCandidate.reviewPriorityBand || sourceCandidate.reviewPriorityBand || null,
    evidenceWeightScore: gradedCandidate.evidenceWeightScore ?? sourceCandidate.evidenceWeightScore ?? null,
    evidenceWeightBand: gradedCandidate.evidenceWeightBand || sourceCandidate.evidenceWeightBand || null,
    reviewRoutingHint: gradedCandidate.reviewRoutingHint || sourceCandidate.reviewRoutingHint || null,
    sourceAuthoritySignals: Array.isArray(gradedCandidate.sourceRefs?.[0]?.sourceAuthoritySignals)
      ? gradedCandidate.sourceRefs[0].sourceAuthoritySignals
      : Array.isArray(sourceCandidate.sourceRefs?.[0]?.sourceAuthoritySignals)
        ? sourceCandidate.sourceRefs[0].sourceAuthoritySignals
        : []
  });
  return {
    knowledgeId: `kb_${sha256(`${gradedCandidate.candidateId}\n${gradedCandidate.pdeClass}`).slice(0, 18)}`,
    candidateId: gradedCandidate.candidateId,
    statement: gradedCandidate.statement,
    label: shortenText(gradedCandidate.statement || "", 72),
    knowledgeType: mapPdeClassToCollection(gradedCandidate.pdeClass),
    candidateType: gradedCandidate.candidateType,
    pdeClass: gradedCandidate.pdeClass,
    ruleStrength: gradedCandidate.ruleStrength,
    evidenceStatus: gradedCandidate.evidenceStatus,
    scopeStatus: gradedCandidate.scopeStatus,
    conflictStatus: gradedCandidate.conflictStatus,
    reviewLane: gradedCandidate.reviewLane,
    dpfEligibility: gradedCandidate.dpfEligibility,
    recommendedDecision: gradedCandidate.recommendedDecision,
    authorityLevel: gradedCandidate.authorityLevel,
    sourceAuthorityScore: gradedCandidate.sourceAuthorityScore ?? sourceCandidate.sourceAuthorityScore ?? null,
    sourceAuthorityTier: gradedCandidate.sourceAuthorityTier || sourceCandidate.sourceAuthorityTier || null,
    trustLevel: gradedCandidate.trustLevel || sourceCandidate.trustLevel || "low",
    confidenceScore: gradedCandidate.confidenceScore ?? sourceCandidate.confidenceScore ?? null,
    confidenceBand: gradedCandidate.confidenceBand || sourceCandidate.confidenceBand || null,
    reviewPriorityScore: gradedCandidate.reviewPriorityScore ?? sourceCandidate.reviewPriorityScore ?? null,
    reviewPriorityBand: gradedCandidate.reviewPriorityBand || sourceCandidate.reviewPriorityBand || null,
    evidenceWeightScore: gradedCandidate.evidenceWeightScore ?? sourceCandidate.evidenceWeightScore ?? null,
    evidenceWeightBand: gradedCandidate.evidenceWeightBand || sourceCandidate.evidenceWeightBand || null,
    reviewRoutingHint: gradedCandidate.reviewRoutingHint || sourceCandidate.reviewRoutingHint || null,
    sourceEvidenceProfile,
    usableIn: buildUsableIn(gradedCandidate),
    requiresHumanReview: true,
    canAffectPack: false,
    sourceId: gradedCandidate.sourceId,
    chunkId: gradedCandidate.chunkId,
    sourceType: gradedCandidate.sourceType || sourceCandidate.sourceType || null,
    candidateStructure: gradedCandidate.candidateStructure || sourceCandidate.candidateStructure || null,
    knowledgeObjectRefs: gradedCandidate.knowledgeObjectRefs || sourceCandidate.knowledgeObjectRefs || [],
    evidenceIds: gradedCandidate.evidenceIds || [],
    sourceRefs: gradedCandidate.sourceRefs || sourceCandidate.sourceRefs || [],
    reasons: gradedCandidate.reasons || [],
    scope: {
      tenantId: knowledgeScope?.tenantId || null,
      projectId: knowledgeScope?.projectId || null,
      domainId: knowledgeScope?.domainId || null,
      collectionId: knowledgeScope?.collectionId || null,
      sourceSetId: knowledgeScope?.sourceSetId || null
    }
  };
}

function buildKnowledgeCollections({
  candidatePool = {},
  semanticGrading = {},
  knowledgeScope = null
}) {
  const sourceCandidateMap = buildCandidateMap(candidatePool);
  const gradedCandidateMap = buildGradedCandidateMap(semanticGrading);
  const collections = {
    facts: [],
    rules: [],
    actionObligations: [],
    constraints: [],
    validationHints: [],
    promptHints: [],
    referenceOnly: [],
    rejected: [],
    reviewOnly: []
  };

  for (const gradedCandidate of gradedCandidateMap.values()) {
    const collectionKey = mapPdeClassToCollection(gradedCandidate.pdeClass);
    collections[collectionKey].push(buildKnowledgeEntry({
      sourceCandidate: sourceCandidateMap.get(gradedCandidate.candidateId) || {},
      gradedCandidate,
      knowledgeScope
    }));
  }

  return collections;
}

function buildKnowledgeCollectionsSummary(knowledgeCollections = {}) {
  return Object.fromEntries(
    Object.entries(knowledgeCollections).map(([key, values]) => [key, Array.isArray(values) ? values.length : 0])
  );
}

function buildScopedKnowledgeObjectCollections({
  candidatePool = {},
  knowledgeScope = null
}) {
  const collections = candidatePool.knowledgeObjectCollections || {};
  const scopedCollections = {};

  for (const [key, values] of Object.entries(collections)) {
    scopedCollections[key] = (Array.isArray(values) ? values : []).map((item) => ({
      ...item,
      scope: {
        tenantId: knowledgeScope?.tenantId || null,
        projectId: knowledgeScope?.projectId || null,
        domainId: knowledgeScope?.domainId || null,
        collectionId: knowledgeScope?.collectionId || null,
        sourceSetId: knowledgeScope?.sourceSetId || null
      }
    }));
  }

  return scopedCollections;
}

function buildKnowledgeObjectSummary(knowledgeObjectCollections = {}) {
  return {
    totalObjects: Object.values(knowledgeObjectCollections).reduce(
      (count, items) => count + (Array.isArray(items) ? items.length : 0),
      0
    ),
    typeDistribution: Object.fromEntries(
      Object.entries(knowledgeObjectCollections).map(([key, items]) => [key, Array.isArray(items) ? items.length : 0])
    )
  };
}

function buildKnowledgePipeline({
  sourceCatalog = null,
  candidatePool = {},
  semanticGrading = {},
  sourceRegistry = null,
  knowledgeObjectSummary = null
}) {
  return {
    obsidianLayer: {
      sourceDocumentCount: sourceCatalog?.sourceDocumentCount || 0,
      sourceTypes: unique((sourceCatalog?.sourceDocuments || []).map((item) => item.sourceType)),
      documentTitles: (sourceCatalog?.sourceDocuments || []).map((item) => item.title).filter(Boolean)
    },
    ragLayer: {
      chunkCount: (candidatePool.chunks || []).length,
      sourceRegistryEntryCount: sourceRegistry?.entryCount || 0,
      evidenceTraceEnabled: Array.isArray(candidatePool.candidateEvidenceRefs)
        && candidatePool.candidateEvidenceRefs.length > 0,
      reviewQueueLength: (semanticGrading.humanReviewQueue || []).length
    },
    prdBridge: {
      readyForPrdDraft: (semanticGrading.gradedCandidates || []).length > 0,
      candidateInputCount: (semanticGrading.gradedCandidates || []).length,
      knowledgeObjectCount: knowledgeObjectSummary?.totalObjects || 0,
      requiredDecisions: [
        "确认 tenant / project / domain 是否隔离正确。",
        "确认哪些规则进入 PRD，哪些只保留为背景知识。",
        "确认哪些约束和动作义务需要人工审批后才能进入后续编译。"
      ]
    }
  };
}

function buildIngestionSchedulingProfile({
  sourceCatalog = null,
  candidatePool = {},
  semanticGrading = {},
  knowledgeLifecycleSummary = null,
  entryGovernanceLoop = null
}) {
  const sourceDocumentCount = Number(sourceCatalog?.sourceDocumentCount || 0);
  const chunkCount = Array.isArray(candidatePool.chunks) ? candidatePool.chunks.length : 0;
  const totalCandidateCount = Number(
    candidatePool.reviewSelectionSummary?.totalCandidateCount
      || candidatePool.candidateSummary?.totalCandidates
      || 0
  );
  const selectedCandidateCount = Number(candidatePool.reviewSelectionSummary?.selectedCandidateCount || 0);
  const skippedCandidateCount = Number(candidatePool.reviewSelectionSummary?.skippedCandidateCount || 0);
  const humanReviewQueueCount = Array.isArray(semanticGrading.humanReviewQueue)
    ? semanticGrading.humanReviewQueue.length
    : 0;
  const weightedHumanReviewUniverseCount = Number(
    semanticGrading.humanReviewQueueSummary?.totalCandidateCount
      || (Array.isArray(semanticGrading.gradedCandidates) ? semanticGrading.gradedCandidates.length : 0)
  );
  const weightedHumanReviewSkippedCount = Number(semanticGrading.humanReviewQueueSummary?.skippedCandidateCount || 0);
  const reviewRequiredCount = Number(
    knowledgeLifecycleSummary?.reviewRequiredCount
      || entryGovernanceLoop?.summary?.activeEntryCount
      || 0
  );
  const compiledCandidateCount = Number(knowledgeLifecycleSummary?.compiledCandidateCount || 0);
  const verifiedCandidateCount = Number(knowledgeLifecycleSummary?.verifiedCandidateCount || 0);
  const evidenceGapCount = Array.isArray(semanticGrading.evidenceGaps) ? semanticGrading.evidenceGaps.length : 0;
  const conflictCount = Array.isArray(semanticGrading.conflictFindings) ? semanticGrading.conflictFindings.length : 0;
  const boundaryQuestionCount = Array.isArray(semanticGrading.boundaryQuestions) ? semanticGrading.boundaryQuestions.length : 0;
  const intakeScale = sourceDocumentCount >= 200 || chunkCount >= 4000 || totalCandidateCount >= 2000
    ? "xlarge"
    : sourceDocumentCount >= 80 || chunkCount >= 1600 || totalCandidateCount >= 800
      ? "large"
      : sourceDocumentCount >= 24 || chunkCount >= 480 || totalCandidateCount >= 240
        ? "medium"
        : "small";
  const queuePressureScore = Math.min(
    1,
    Number((
      (
        Math.min(reviewRequiredCount / 240, 1) * 0.34
        + Math.min(humanReviewQueueCount / 160, 1) * 0.21
        + Math.min(evidenceGapCount / 120, 1) * 0.2
        + Math.min(conflictCount / 80, 1) * 0.15
        + Math.min(boundaryQuestionCount / 80, 1) * 0.1
      )
    ).toFixed(4))
  );
  const batchStrategy = intakeScale === "xlarge"
    ? "segmented_windowing"
    : intakeScale === "large"
      ? "batched_windowing"
      : "full_pass";
  const reviewStrategy = queuePressureScore >= 0.72
    ? "weighted_queue_first"
    : queuePressureScore >= 0.38
      ? "weighted_queue_plus_sampled_review"
      : "full_weighted_review";
  const recommendedBatchSize = intakeScale === "xlarge"
    ? 24
    : intakeScale === "large"
      ? 16
      : intakeScale === "medium"
        ? 12
        : 8;
  const recommendedParallelSlots = queuePressureScore >= 0.72
    ? 3
    : queuePressureScore >= 0.38
      ? 2
      : 1;

  return {
    schemaVersion: "tad_os_dkb_ingestion_scheduling_profile_v1",
    intakeScale,
    batchStrategy,
    reviewStrategy,
    recommendedBatchSize,
    recommendedParallelSlots,
    queuePressureScore,
    sourceDocumentCount,
    chunkCount,
    totalCandidateCount,
    selectedCandidateCount,
    skippedCandidateCount,
    weightedHumanReviewUniverseCount,
    weightedHumanReviewSkippedCount,
    reviewRequiredCount,
    humanReviewQueueCount,
    verifiedCandidateCount,
    compiledCandidateCount,
    evidenceGapCount,
    conflictCount,
    boundaryQuestionCount
  };
}

function buildGovernanceQueue({
  candidatePool = {},
  semanticGrading = {}
}) {
  return {
    reviewRequiredCount: (candidatePool.reviewRequiredItems || []).length,
    weightedReviewUniverseCount: candidatePool.reviewSelectionSummary?.totalCandidateCount || flattenCandidates(candidatePool).length,
    weightedReviewSkippedCount: candidatePool.reviewSelectionSummary?.skippedCandidateCount || 0,
    humanReviewQueueCount: (semanticGrading.humanReviewQueue || []).length,
    weightedHumanReviewUniverseCount: semanticGrading.humanReviewQueueSummary?.totalCandidateCount || (semanticGrading.gradedCandidates || []).length,
    weightedHumanReviewSkippedCount: semanticGrading.humanReviewQueueSummary?.skippedCandidateCount || 0,
    evidenceGapCount: (semanticGrading.evidenceGaps || []).length,
    conflictCount: (semanticGrading.conflictFindings || []).length,
    boundaryQuestionCount: (semanticGrading.boundaryQuestions || []).length
  };
}

function buildNextActions({
  knowledgeScope = null,
  isolationBoundary = null,
  governanceQueue = null,
  knowledgeCollectionsSummary = {},
  knowledgeLifecycleRegistrySummary = null
}) {
  const actions = [];

  if (knowledgeScope?.tenantId === "tenant_unassigned") {
    actions.push({
      actionId: "assign_tenant_scope",
      priority: "P0",
      title: "补齐 tenant 归属",
      reason: "没有 tenant 归属的知识库不能作为正式企业知识库继续复用。"
    });
  }

  if (isolationBoundary?.sourceScopeSummary?.missingScopeEvidence) {
    actions.push({
      actionId: "annotate_source_scope",
      priority: "P0",
      title: "补齐资料范围标记",
      reason: "当前文档本身没有 tenant / project / domain 标记，无法证明知识库已经完成正式隔离。"
    });
  }

  if (!isolationBoundary?.isolated) {
    actions.push({
      actionId: "split_mixed_sources",
      priority: "P0",
      title: "处理隔离问题",
      reason: "当前资料要么存在混入，要么缺少足够的范围证据，必须先处理 sourceSet 隔离。"
    });
  }

  if ((governanceQueue?.evidenceGapCount || 0) > 0) {
    actions.push({
      actionId: "fill_evidence_gaps",
      priority: "P1",
      title: "补充证据",
      reason: "证据不足的候选太多，直接进入 PRD 会放大不确定性。"
    });
  }

  if ((governanceQueue?.conflictCount || 0) > 0) {
    actions.push({
      actionId: "review_conflicts",
      priority: "P1",
      title: "处理规则冲突",
      reason: "存在互相冲突的候选规则和约束，不能直接整理成业务规则。"
    });
  }

  if ((knowledgeLifecycleRegistrySummary?.missingCurrentVersionCount || 0) > 0) {
    actions.push({
      actionId: "confirm_missing_knowledge",
      priority: "P1",
      title: "确认缺席知识",
      reason: "有历史知识在当前批次未出现，需要确认是资料缺失、范围变化还是知识已失效。"
    });
  }

  if ((knowledgeLifecycleRegistrySummary?.retiredCurrentVersionCount || 0) > 0) {
    actions.push({
      actionId: "review_retired_knowledge",
      priority: "P1",
      title: "复核退役知识",
      reason: "已有历史知识进入退役状态，需要确认是否真的废止，避免误删长期有效规则。"
    });
  }

  if ((knowledgeLifecycleRegistrySummary?.reactivatedEntryCount || 0) > 0) {
    actions.push({
      actionId: "review_reactivated_knowledge",
      priority: "P1",
      title: "复核重激活知识",
      reason: "有历史退役或缺席知识重新出现，需要确认它是否恢复有效，避免重复或回滚错误。"
    });
  }

  if ((knowledgeCollectionsSummary.facts || 0) > 0 || (knowledgeCollectionsSummary.rules || 0) > 0) {
    actions.push({
      actionId: "draft_prd_from_kb",
      priority: "P1",
      title: "基于知识库起草 PRD",
      reason: "当前知识库已经有足够的事实和规则候选，可以进入 PRD 起草阶段。"
    });
  }

  return actions;
}

function buildSafetyBoundary() {
  return {
    lifecycle: "build_time_business_knowledge_base_only",
    canAffectPack: false,
    canGeneratePackPatch: false,
    requiresHumanReview: true,
    forbiddenActions: [
      "不得把当前知识库直接当成正式 Pack。",
      "不得把当前知识库直接写入运行期主链。",
      "不得绕过人工审批把 action obligation 变成可执行规则。"
    ],
    boundaryAnswers: {
      ...buildBoundaryAnswers(),
      knowledgeBaseRole: "当前对象是企业业务知识库候选层，不是正式运行期规则层。",
      ragRole: "RAG 只负责召回证据和知识对象，不负责最终运行期裁决。",
      prdRole: "PRD 负责把知识库候选整理成产品规则定义，再交给 PDE / DPF。"
    }
  };
}

function buildGovernanceResolutionSafetyBoundary() {
  return {
    lifecycle: "build_time_governance_resolution_only",
    canAffectPack: false,
    requiresHumanReview: true,
    forbiddenActions: [
      "不得把治理回写结果直接视为正式业务事实。",
      "不得绕过 PDE 和人工审批直接影响正式 Pack。",
      "不得把 cross review 建议直接提升成运行期指令。"
    ],
    boundaryAnswers: {
      ...buildBoundaryAnswers(),
      governanceResolutionRole: "当前对象只承载多 agent 审查结果的知识化回写，用于后续 PDE 再判断。",
      pdeConsumptionRole: "PDE 只能把这些回写结果作为二次审查输入，不能把它们当成正式发布结论。"
    }
  };
}

function buildDiagnostics({
  batchId = null,
  registryRoot = null,
  candidatePool = {},
  semanticGrading = {},
  knowledgeScope = null,
  isolationBoundary = null
}) {
  return {
    batchId,
    registryRoot,
    sourceCandidatePoolSchemaVersion: candidatePool.schemaVersion || null,
    semanticGradingSchemaVersion: semanticGrading.schemaVersion || null,
    gradedCandidateCount: (semanticGrading.gradedCandidates || []).length,
    reviewRequiredCount: (candidatePool.reviewRequiredItems || []).length,
    weightedReviewSelection: candidatePool.reviewSelectionSummary || null,
    weightedHumanReviewSelection: semanticGrading.humanReviewQueueSummary || null,
    isolated: isolationBoundary?.isolated || false,
    scopeProvenance: knowledgeScope?.provenance || {},
    runtimeTouched: false
  };
}

function isObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function toArray(value) {
  if (Array.isArray(value)) {
    return value;
  }
  if (value == null) {
    return [];
  }
  return [value];
}

function normalizeCandidateIds(item = {}) {
  if (Array.isArray(item.candidateIds)) {
    return unique(item.candidateIds.map((value) => normalizeText(value)));
  }
  if (Array.isArray(item.candidate_ids)) {
    return unique(item.candidate_ids.map((value) => normalizeText(value)));
  }
  const candidateId = normalizeText(item.candidateId || item.candidate_id);
  return candidateId ? [candidateId] : [];
}

function normalizeResolutionLabel(item) {
  if (typeof item === "string") {
    return normalizeText(item);
  }
  if (!isObject(item)) {
    return "";
  }
  for (const field of ["summary", "reason", "statement", "label", "title", "claim", "status"]) {
    const text = normalizeText(item[field]);
    if (text) {
      return text;
    }
  }
  return "";
}

function buildKnowledgeCandidateIndex(knowledgeBase = {}) {
  const collections = knowledgeBase.knowledgeCollections || {};
  const allCandidates = Object.values(collections)
    .flatMap((items) => Array.isArray(items) ? items : []);
  return new Map(
    allCandidates
      .filter((item) => normalizeText(item?.candidateId))
      .map((item) => [item.candidateId, item])
  );
}

function inferAuthorityRank(authorityLevel) {
  const level = normalizeText(authorityLevel).toUpperCase();
  if (level === "A") {
    return 4;
  }
  if (level === "B+" || level === "B") {
    return 3;
  }
  if (level === "C") {
    return 2;
  }
  if (level === "D") {
    return 1;
  }
  return 0;
}

function pickStrongerAuthorityLevel(currentLevel = null, nextLevel = null) {
  return inferAuthorityRank(nextLevel) > inferAuthorityRank(currentLevel) ? nextLevel : currentLevel;
}

function mergeEvidenceResolution(currentResolution = null, nextResolution = null) {
  const scoreMap = {
    unresolved_gap: 1,
    partially_verified: 2,
    verified: 3,
    verified_with_public_evidence: 4
  };
  const currentScore = scoreMap[normalizeText(currentResolution)] || 0;
  const nextScore = scoreMap[normalizeText(nextResolution)] || 0;
  return nextScore > currentScore ? nextResolution : currentResolution;
}

function dedupeExternalResearchLinks(links = [], maxItems = 5) {
  const deduped = [];
  const seen = new Set();
  for (const item of Array.isArray(links) ? links : []) {
    const link = normalizeText(item?.link);
    const title = normalizeText(item?.title);
    const key = link || title;
    if (!key || seen.has(key)) {
      continue;
    }
    seen.add(key);
    deduped.push(compactObject({
      title: title || null,
      link: link || null,
      authorityLevel: normalizeText(item?.authorityLevel) || null,
      overallScore: Number.isFinite(Number(item?.overallScore)) ? Number(item.overallScore) : null
    }));
  }
  return deduped
    .sort((left, right) => Number(right.overallScore || 0) - Number(left.overallScore || 0))
    .slice(0, maxItems);
}

function inferExternalResearchEvidenceResolution(summary = null) {
  if (!summary || summary.researched !== true) {
    return null;
  }
  if (
    Number(summary.highAuthorityFindingCount || 0) > 0
    || Number(summary.officialFindingCount || 0) > 0
    || inferAuthorityRank(summary.topAuthorityLevel) >= 3
  ) {
    return "verified_with_public_evidence";
  }
  if (Number(summary.findingCount || 0) > 0) {
    return "partially_verified";
  }
  return null;
}

function buildExternalResearchCandidateIndex(evidenceWriteback = null) {
  const queue = Array.isArray(evidenceWriteback?.candidateTaskQueue) ? evidenceWriteback.candidateTaskQueue : [];
  const candidateMap = new Map();

  const ensureCandidate = (candidateId) => {
    const normalizedCandidateId = normalizeText(candidateId);
    if (!normalizedCandidateId) {
      return null;
    }
    const existing = candidateMap.get(normalizedCandidateId);
    if (existing) {
      return existing;
    }
    const created = {
      candidateId: normalizedCandidateId,
      researched: false,
      attemptCount: 0,
      findingCount: 0,
      officialFindingCount: 0,
      highAuthorityFindingCount: 0,
      topAuthorityLevel: null,
      topLinks: [],
      queueItemRefs: []
    };
    candidateMap.set(normalizedCandidateId, created);
    return created;
  };

  for (const item of queue) {
    const summary = ensureCandidate(item?.candidateId);
    if (!summary) {
      continue;
    }
    if (normalizeText(item.externalResearchStatus) === "researched") {
      summary.researched = true;
    }
    summary.attemptCount += Number(item.externalResearchAttemptCount || 0);
    summary.findingCount += Number(item.externalResearchFindingCount || 0);
    summary.officialFindingCount += Number(item.externalResearchOfficialFindingCount || 0);
    summary.highAuthorityFindingCount += Number(item.externalResearchHighAuthorityFindingCount || 0);
    summary.topAuthorityLevel = pickStrongerAuthorityLevel(
      summary.topAuthorityLevel,
      normalizeText(item.externalResearchTopAuthorityLevel) || null
    );
    summary.topLinks.push(...(Array.isArray(item.externalResearchTopLinks) ? item.externalResearchTopLinks : []));
    summary.queueItemRefs.push(compactObject({
      queueItemId: normalizeText(item.queueItemId) || null,
      queueKind: normalizeText(item.queueKind) || null,
      researchStatus: normalizeText(item.externalResearchStatus) || null,
      attemptCount: Number.isFinite(Number(item.externalResearchAttemptCount))
        ? Number(item.externalResearchAttemptCount)
        : null,
      findingCount: Number.isFinite(Number(item.externalResearchFindingCount))
        ? Number(item.externalResearchFindingCount)
        : null,
      highAuthorityFindingCount: Number.isFinite(Number(item.externalResearchHighAuthorityFindingCount))
        ? Number(item.externalResearchHighAuthorityFindingCount)
        : null
    }));
  }

  return new Map(
    Array.from(candidateMap.values()).map((item) => [
      item.candidateId,
      compactObject({
        candidateId: item.candidateId,
        evidenceResolution: inferExternalResearchEvidenceResolution(item),
        researched: item.researched,
        attemptCount: item.attemptCount,
        findingCount: item.findingCount,
        officialFindingCount: item.officialFindingCount,
        highAuthorityFindingCount: item.highAuthorityFindingCount,
        topAuthorityLevel: item.topAuthorityLevel || null,
        topLinks: dedupeExternalResearchLinks(item.topLinks),
        queueItemRefs: item.queueItemRefs
      })
    ])
  );
}

function buildGovernanceResolutionIndex({
  knowledgeBase = {},
  evidenceWriteback = null,
  evidenceResolution = null,
  conflictReview = null
}) {
  const candidateIndex = buildKnowledgeCandidateIndex(knowledgeBase);
  const externalResearchIndex = buildExternalResearchCandidateIndex(evidenceWriteback);
  const resolutionMap = new Map();
  const humanDecisionLabels = [];

  const ensureResolution = (candidateId) => {
    const normalizedCandidateId = normalizeText(candidateId);
    if (!normalizedCandidateId || !candidateIndex.has(normalizedCandidateId)) {
      return null;
    }
    const existing = resolutionMap.get(normalizedCandidateId);
    if (existing) {
      return existing;
    }
    const created = {
      candidateId: normalizedCandidateId,
      evidenceResolution: null,
      conflictResolution: null,
      requiresHumanDecision: false,
      externalEvidenceSummary: null,
      supportingRefs: {
        verifiedFindingRefs: [],
        unresolvedGapRefs: [],
        confirmedConflictRefs: [],
        falseConflictRefs: [],
        boundaryConflictRefs: [],
        humanDecisionRefs: [],
        externalResearchRefs: []
      }
    };
    resolutionMap.set(normalizedCandidateId, created);
    return created;
  };

  for (const item of toArray(evidenceResolution?.verified_findings || evidenceResolution?.verifiedFindings)) {
    const resolution = ensureResolution(item?.candidateId || item?.candidate_id);
    if (!resolution) {
      continue;
    }
    const evidenceStatus = normalizeText(item.status).toLowerCase();
    resolution.evidenceResolution = mergeEvidenceResolution(
      resolution.evidenceResolution,
      evidenceStatus === "partially_verified"
        ? "partially_verified"
        : evidenceStatus === "verified_with_public_evidence"
          ? "verified_with_public_evidence"
          : "verified"
    );
    resolution.supportingRefs.verifiedFindingRefs.push(compactObject({
      findingId: normalizeText(item.findingId || item.finding_id) || null,
      status: normalizeText(item.status) || null,
      sourceId: normalizeText(item.sourceId || item.source_id) || null,
      chunkId: normalizeText(item.chunkId || item.chunk_id) || null,
      sourceType: normalizeText(item.sourceType || item.source_type) || null,
      url: normalizeText(item.url) || null,
      summary: normalizeResolutionLabel(item) || null
    }));
  }

  for (const item of toArray(evidenceResolution?.unresolved_gaps || evidenceResolution?.unresolvedGaps)) {
    const resolution = ensureResolution(item?.candidateId || item?.candidate_id);
    if (!resolution) {
      continue;
    }
    resolution.evidenceResolution = mergeEvidenceResolution(resolution.evidenceResolution, "unresolved_gap");
    resolution.supportingRefs.unresolvedGapRefs.push(compactObject({
      gapId: normalizeText(item.gapId || item.gap_id) || null,
      sourceId: normalizeText(item.sourceId || item.source_id) || null,
      chunkId: normalizeText(item.chunkId || item.chunk_id) || null,
      sourceType: normalizeText(item.sourceType || item.source_type) || null,
      url: normalizeText(item.url) || null,
      reason: normalizeResolutionLabel(item) || null
    }));
  }

  for (const [candidateId, externalResearch] of externalResearchIndex.entries()) {
    const resolution = ensureResolution(candidateId);
    if (!resolution) {
      continue;
    }
    if (externalResearch.evidenceResolution) {
      resolution.evidenceResolution = mergeEvidenceResolution(
        resolution.evidenceResolution,
        externalResearch.evidenceResolution
      );
    }
    resolution.externalEvidenceSummary = compactObject({
      researchStatus: externalResearch.researched ? "researched" : null,
      attemptCount: externalResearch.attemptCount ?? null,
      findingCount: externalResearch.findingCount ?? null,
      officialFindingCount: externalResearch.officialFindingCount ?? null,
      highAuthorityFindingCount: externalResearch.highAuthorityFindingCount ?? null,
      topAuthorityLevel: externalResearch.topAuthorityLevel || null,
      topLinks: externalResearch.topLinks
    });
    resolution.supportingRefs.externalResearchRefs.push(
      ...toArray(externalResearch.queueItemRefs)
    );
  }

  for (const item of toArray(conflictReview?.confirmed_conflicts || conflictReview?.confirmedConflicts)) {
    for (const candidateId of normalizeCandidateIds(item)) {
      const resolution = ensureResolution(candidateId);
      if (!resolution) {
        continue;
      }
      resolution.conflictResolution = "confirmed_conflict";
      resolution.supportingRefs.confirmedConflictRefs.push(compactObject({
        conflictId: normalizeText(item.conflictId || item.conflict_id) || null,
        summary: normalizeResolutionLabel(item) || null
      }));
    }
  }

  for (const item of toArray(conflictReview?.false_conflicts || conflictReview?.falseConflicts)) {
    for (const candidateId of normalizeCandidateIds(item)) {
      const resolution = ensureResolution(candidateId);
      if (!resolution) {
        continue;
      }
      resolution.conflictResolution = "false_conflict";
      resolution.supportingRefs.falseConflictRefs.push(compactObject({
        conflictId: normalizeText(item.conflictId || item.conflict_id) || null,
        summary: normalizeResolutionLabel(item) || null
      }));
    }
  }

  for (const item of toArray(conflictReview?.boundary_conflicts || conflictReview?.boundaryConflicts)) {
    for (const candidateId of normalizeCandidateIds(item)) {
      const resolution = ensureResolution(candidateId);
      if (!resolution) {
        continue;
      }
      resolution.conflictResolution = "boundary_conflict";
      resolution.requiresHumanDecision = true;
      resolution.supportingRefs.boundaryConflictRefs.push(compactObject({
        conflictId: normalizeText(item.boundaryConflictId || item.conflictId || item.conflict_id) || null,
        summary: normalizeResolutionLabel(item) || null
      }));
    }
  }

  for (const item of toArray(conflictReview?.human_decisions_required || conflictReview?.humanDecisionsRequired)) {
    const candidateIds = normalizeCandidateIds(item);
    if (candidateIds.length === 0) {
      const label = normalizeResolutionLabel(item);
      if (label) {
        humanDecisionLabels.push(label);
      }
      continue;
    }
    for (const candidateId of candidateIds) {
      const resolution = ensureResolution(candidateId);
      if (!resolution) {
        continue;
      }
      resolution.requiresHumanDecision = true;
      resolution.supportingRefs.humanDecisionRefs.push(compactObject({
        decisionId: normalizeText(item.decisionId || item.stepId || item.step_id) || null,
        summary: normalizeResolutionLabel(item) || null
      }));
    }
  }

  const candidateResolutionIndex = Array.from(resolutionMap.values()).map((item) => ({
    candidateId: item.candidateId,
    evidenceResolution: item.evidenceResolution,
    conflictResolution: item.conflictResolution,
    requiresHumanDecision: item.requiresHumanDecision,
    externalEvidenceSummary: item.externalEvidenceSummary,
    recommendedPdeAction: item.conflictResolution === "confirmed_conflict"
      ? "conflict_review"
      : item.conflictResolution === "boundary_conflict"
        ? "needs_boundary"
        : ["unresolved_gap", "partially_verified"].includes(item.evidenceResolution)
          ? "needs_evidence"
          : "ready_for_pde_review",
    supportingRefs: item.supportingRefs
  }));

  return {
    candidateResolutionIndex,
    globalHumanDecisionLabels: unique(humanDecisionLabels)
  };
}

function buildGovernanceResolutionSummary({
  candidateResolutionIndex = [],
  crossReview = null
}) {
  return {
    candidateResolutionCount: candidateResolutionIndex.length,
    verifiedCandidateCount: candidateResolutionIndex.filter((item) => (
      item.evidenceResolution === "verified"
      || item.evidenceResolution === "verified_with_public_evidence"
    )).length,
    verifiedWithPublicEvidenceCandidateCount: candidateResolutionIndex.filter(
      (item) => item.evidenceResolution === "verified_with_public_evidence"
    ).length,
    partiallyVerifiedCandidateCount: candidateResolutionIndex.filter(
      (item) => item.evidenceResolution === "partially_verified"
    ).length,
    unresolvedGapCandidateCount: candidateResolutionIndex.filter((item) => item.evidenceResolution === "unresolved_gap").length,
    confirmedConflictCandidateCount: candidateResolutionIndex.filter((item) => item.conflictResolution === "confirmed_conflict").length,
    falseConflictCandidateCount: candidateResolutionIndex.filter((item) => item.conflictResolution === "false_conflict").length,
    boundaryConflictCandidateCount: candidateResolutionIndex.filter((item) => item.conflictResolution === "boundary_conflict").length,
    humanDecisionCandidateCount: candidateResolutionIndex.filter((item) => item.requiresHumanDecision).length,
    finalRecommendationStatus: normalizeText(crossReview?.final_recommendation?.status || crossReview?.finalRecommendation?.status) || null
  };
}

function inferGovernanceQueuePriority(item = {}) {
  if (item.conflictResolution === "confirmed_conflict") {
    return "P1";
  }
  if (item.evidenceResolution === "unresolved_gap") {
    return "P1";
  }
  if (item.evidenceResolution === "partially_verified") {
    return "P2";
  }
  if (item.conflictResolution === "boundary_conflict" || item.requiresHumanDecision) {
    return "P2";
  }
  return "P3";
}

function clampGovernanceAutomationScore(value, fallback = 0) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return fallback;
  }
  if (numeric <= 0) {
    return 0;
  }
  if (numeric >= 1) {
    return 1;
  }
  return Number(numeric.toFixed(4));
}

function mapGovernanceAutomationTier(score) {
  if (score >= 0.74) {
    return "high";
  }
  if (score >= 0.5) {
    return "medium";
  }
  return "low";
}

function buildGovernanceAutomationProfile(item = {}) {
  const externalFindingCount = Number(item.externalEvidenceSummary?.findingCount || 0);
  const reviewSeed = item.evidenceResolution === "unresolved_gap"
    ? 0.86
    : item.evidenceResolution === "partially_verified"
      ? 0.68
      : item.conflictResolution === "confirmed_conflict"
        ? 0.82
        : item.conflictResolution === "boundary_conflict"
          ? 0.58
          : item.requiresHumanDecision
            ? 0.42
            : 0.28;
  const researchBonus = externalFindingCount > 0 ? 0.08 : 0;
  const reasonCodes = [];
  if (item.evidenceResolution) {
    reasonCodes.push(`evidence_${item.evidenceResolution}`);
  }
  if (item.conflictResolution) {
    reasonCodes.push(`conflict_${item.conflictResolution}`);
  }
  if (item.requiresHumanDecision) {
    reasonCodes.push("requires_human_decision");
  }

  if (item.conflictResolution === "boundary_conflict") {
    const automationScore = clampGovernanceAutomationScore(reviewSeed + researchBonus);
    return {
      automationDisposition: "auto_prepare_then_human",
      automationAction: "boundary_brief",
      automationScore,
      automationTier: mapGovernanceAutomationTier(automationScore),
      eligibleForAutonomousLoop: true,
      needsHumanAfterAutomation: true,
      reasonCodes
    };
  }

  if (item.evidenceResolution === "unresolved_gap" || item.evidenceResolution === "partially_verified") {
    const automationScore = clampGovernanceAutomationScore(reviewSeed + researchBonus);
    return {
      automationDisposition: "auto_execute",
      automationAction: "re_evidence",
      automationScore,
      automationTier: mapGovernanceAutomationTier(automationScore),
      eligibleForAutonomousLoop: true,
      needsHumanAfterAutomation: false,
      reasonCodes
    };
  }

  if (item.conflictResolution === "confirmed_conflict") {
    const automationScore = clampGovernanceAutomationScore(reviewSeed + researchBonus);
    return {
      automationDisposition: "auto_execute",
      automationAction: "conflict_recheck",
      automationScore,
      automationTier: mapGovernanceAutomationTier(automationScore),
      eligibleForAutonomousLoop: true,
      needsHumanAfterAutomation: false,
      reasonCodes
    };
  }

  if (item.requiresHumanDecision) {
    const automationScore = clampGovernanceAutomationScore(reviewSeed + researchBonus);
    return {
      automationDisposition: "auto_prepare_then_human",
      automationAction: "human_decision_brief",
      automationScore,
      automationTier: mapGovernanceAutomationTier(automationScore),
      eligibleForAutonomousLoop: true,
      needsHumanAfterAutomation: true,
      reasonCodes
    };
  }

  const automationScore = clampGovernanceAutomationScore(reviewSeed);
  return {
    automationDisposition: "human_only",
    automationAction: "human_review",
    automationScore,
    automationTier: mapGovernanceAutomationTier(automationScore),
    eligibleForAutonomousLoop: false,
    needsHumanAfterAutomation: true,
    reasonCodes
  };
}

function inferGovernanceQueueAction(item = {}) {
  if (item.conflictResolution === "confirmed_conflict") {
    return "先完成冲突裁决";
  }
  if (item.evidenceResolution === "unresolved_gap") {
    return "先补证据再回到 PDE";
  }
  if (item.evidenceResolution === "partially_verified") {
    return "继续补更高等级证据后回到 PDE";
  }
  if (item.conflictResolution === "boundary_conflict") {
    return "先澄清边界范围";
  }
  if (item.requiresHumanDecision) {
    return "先进入人工决策";
  }
  return "可回到 PDE 继续审查";
}

function buildGovernancePriorityQueue({
  candidateResolutionIndex = [],
  globalHumanDecisionLabels = []
}) {
  const priorityOrder = { P1: 0, P2: 1, P3: 2 };
  const queue = [];

  for (const item of candidateResolutionIndex) {
    if (
      item.evidenceResolution !== "unresolved_gap"
      && item.evidenceResolution !== "partially_verified"
      && item.conflictResolution !== "confirmed_conflict"
      && item.conflictResolution !== "boundary_conflict"
      && !item.requiresHumanDecision
    ) {
      continue;
    }
    const automationProfile = buildGovernanceAutomationProfile(item);
    queue.push(compactObject({
      queueItemId: `govq_${normalizeId(`${item.candidateId}_${item.recommendedPdeAction || "review"}`)}`,
      candidateId: item.candidateId,
      priority: inferGovernanceQueuePriority(item),
      action: inferGovernanceQueueAction(item),
      recommendedPdeAction: item.recommendedPdeAction || null,
      evidenceResolution: item.evidenceResolution || null,
      conflictResolution: item.conflictResolution || null,
      requiresHumanDecision: Boolean(item.requiresHumanDecision),
      automationDisposition: automationProfile.automationDisposition,
      automationAction: automationProfile.automationAction,
      automationScore: automationProfile.automationScore,
      automationTier: automationProfile.automationTier,
      eligibleForAutonomousLoop: automationProfile.eligibleForAutonomousLoop,
      needsHumanAfterAutomation: automationProfile.needsHumanAfterAutomation,
      automationReasonCodes: automationProfile.reasonCodes
    }));
  }

  globalHumanDecisionLabels.forEach((label, index) => {
    queue.push(compactObject({
      queueItemId: `govq_human_${index + 1}`,
      priority: "P2",
      action: "先进入人工决策",
      label: shortenText(label, 120) || null,
      requiresHumanDecision: true,
      automationDisposition: "human_only",
      automationAction: "human_decision",
      automationScore: 0.18,
      automationTier: "low",
      eligibleForAutonomousLoop: false,
      needsHumanAfterAutomation: true,
      automationReasonCodes: ["requires_human_decision"]
    }));
  });

  return queue
    .sort((left, right) => {
      const priorityDelta = (priorityOrder[left.priority] ?? 9) - (priorityOrder[right.priority] ?? 9);
      if (priorityDelta !== 0) {
        return priorityDelta;
      }
      return normalizeText(left.candidateId || left.label).localeCompare(
        normalizeText(right.candidateId || right.label),
        "zh-Hans-CN"
      );
    })
    .slice(0, 24);
}

function buildGovernanceResolutionZone({
  knowledgeBase = null,
  evidenceWriteback = null,
  evidenceResolution = null,
  conflictReview = null,
  crossReview = null,
  generatedAt = new Date().toISOString()
}) {
  if (!knowledgeBase || knowledgeBase.schemaVersion !== "tad_os_dkb_business_knowledge_base_v1") {
    throw new Error("buildGovernanceResolutionZone 需要有效的 tad_os_dkb_business_knowledge_base_v1 输入。");
  }

  const { candidateResolutionIndex, globalHumanDecisionLabels } = buildGovernanceResolutionIndex({
    knowledgeBase,
    evidenceWriteback,
    evidenceResolution,
    conflictReview
  });
  const priorityQueue = buildGovernancePriorityQueue({
    candidateResolutionIndex,
    globalHumanDecisionLabels
  });

  return {
    schemaVersion: "tad_os_dkb_governance_resolution_zone_v1",
    generatedBy: "Kepler",
    generatedAt,
    lifecycle: "build_time",
    knowledgeScope: clone(knowledgeBase.knowledgeScope || {}),
    sourceStageRefs: {
      evidenceWritebackSchemaVersion: normalizeText(evidenceWriteback?.schemaVersion) || null,
      evidenceResolutionPresent: Boolean(evidenceResolution && typeof evidenceResolution === "object"),
      conflictReviewPresent: Boolean(conflictReview && typeof conflictReview === "object"),
      crossReviewPresent: Boolean(crossReview && typeof crossReview === "object")
    },
    resolutionSummary: buildGovernanceResolutionSummary({
      candidateResolutionIndex,
      crossReview
    }),
    candidateResolutionIndex,
    priorityQueue,
    globalHumanDecisionLabels,
    finalRecommendation: clone(crossReview?.final_recommendation || crossReview?.finalRecommendation || null),
    safetyBoundary: buildGovernanceResolutionSafetyBoundary()
  };
}

function buildKnowledgeBaseWithGovernanceResolution({
  knowledgeBase = null,
  evidenceWriteback = null,
  evidenceResolution = null,
  conflictReview = null,
  crossReview = null,
  registryRoot = null,
  batchId = null,
  outputDir = null,
  generatedAt = new Date().toISOString()
}) {
  const governanceResolutionZone = buildGovernanceResolutionZone({
    knowledgeBase,
    evidenceWriteback,
    evidenceResolution,
    conflictReview,
    crossReview,
    generatedAt
  });
  const nextKnowledgeBase = clone(knowledgeBase);
  nextKnowledgeBase.governanceResolutionZone = governanceResolutionZone;
  nextKnowledgeBase.knowledgeCollections = attachKnowledgeLifecycle({
    knowledgeCollections: nextKnowledgeBase.knowledgeCollections,
    knowledgeScope: nextKnowledgeBase.knowledgeScope,
    generatedAt: nextKnowledgeBase.generatedAt,
    governanceResolutionZone
  });
  const lineageResult = applyKnowledgeLineage({
    knowledgeCollections: nextKnowledgeBase.knowledgeCollections,
    knowledgeScope: nextKnowledgeBase.knowledgeScope,
    registryRoot,
    generatedAt: nextKnowledgeBase.generatedAt,
    batchId
  });
  nextKnowledgeBase.knowledgeCollections = attachEntryProfiles(
    refreshKnowledgeLifecycleStrategies(lineageResult.knowledgeCollections)
  );
  nextKnowledgeBase.knowledgeLifecycleSummary = buildKnowledgeLifecycleSummary(nextKnowledgeBase.knowledgeCollections);
  nextKnowledgeBase.entryModelSummary = buildEntryModelSummary(nextKnowledgeBase.knowledgeCollections);
  nextKnowledgeBase.entryGovernanceLoop = buildEntryGovernanceLoop({
    knowledgeBase: nextKnowledgeBase,
    governanceResolutionZone,
    evidenceWriteback
  });
  nextKnowledgeBase.knowledgeLifecycleRegistrySummary = lineageResult.knowledgeLifecycleRegistrySummary;
  nextKnowledgeBase.knowledgeLifecycleRegistryView = lineageResult.knowledgeLifecycleRegistryView;
  nextKnowledgeBase.nextActions = buildNextActions({
    knowledgeScope: nextKnowledgeBase.knowledgeScope,
    isolationBoundary: nextKnowledgeBase.isolationBoundary,
    governanceQueue: nextKnowledgeBase.governanceQueue,
    knowledgeCollectionsSummary: nextKnowledgeBase.knowledgeCollectionsSummary,
    knowledgeLifecycleRegistrySummary: nextKnowledgeBase.knowledgeLifecycleRegistrySummary
  });
  nextKnowledgeBase.diagnostics = {
    ...(nextKnowledgeBase.diagnostics || {}),
    governanceResolutionCount: governanceResolutionZone.resolutionSummary.candidateResolutionCount,
    governanceFinalRecommendationStatus: governanceResolutionZone.resolutionSummary.finalRecommendationStatus || null,
    governancePriorityQueueCount: Array.isArray(governanceResolutionZone.priorityQueue)
      ? governanceResolutionZone.priorityQueue.length
      : 0,
    knowledgeLifecycleReviewRequiredCount: nextKnowledgeBase.knowledgeLifecycleSummary.reviewRequiredCount,
    knowledgeLifecycleVerifiedCandidateCount: nextKnowledgeBase.knowledgeLifecycleSummary.verifiedCandidateCount,
    knowledgeLifecycleCompiledCandidateCount: nextKnowledgeBase.knowledgeLifecycleSummary.compiledCandidateCount,
    entryGovernanceActiveCount: nextKnowledgeBase.entryGovernanceLoop.summary.activeEntryCount,
    entryGovernanceReadyCount: nextKnowledgeBase.entryGovernanceLoop.summary.readyEntryCount,
    entryGovernanceBlockedCount: nextKnowledgeBase.entryGovernanceLoop.summary.blockedEntryCount,
    knowledgeLifecycleRegistryEnabled: lineageResult.knowledgeLifecycleRegistrySummary.enabled,
    knowledgeLifecycleRegistryTrackedKeyCount: lineageResult.knowledgeLifecycleRegistrySummary.trackedKnowledgeKeyCount,
    knowledgeLifecycleRegistryCurrentVersionCount: lineageResult.knowledgeLifecycleRegistrySummary.currentVersionCount,
    knowledgeLifecycleRegistryMissingCurrentVersionCount: lineageResult.knowledgeLifecycleRegistrySummary.missingCurrentVersionCount,
    knowledgeLifecycleRegistryRetiredCurrentVersionCount: lineageResult.knowledgeLifecycleRegistrySummary.retiredCurrentVersionCount,
    knowledgeLifecycleRegistryReactivatedEntryCount: lineageResult.knowledgeLifecycleRegistrySummary.reactivatedEntryCount
  };

  if (outputDir) {
    writeJsonFile(path.join(path.resolve(outputDir), "dkb-governance-resolution-zone.json"), governanceResolutionZone);
    writeJsonFile(path.join(path.resolve(outputDir), "dkb-business-knowledge-base.json"), nextKnowledgeBase);
  }

  return {
    knowledgeBase: nextKnowledgeBase,
    governanceResolutionZone,
    resolutionSummary: governanceResolutionZone.resolutionSummary
  };
}

function buildDkbBusinessKnowledgeBase({
  candidatePool,
  semanticGrading,
  sourceDocuments = [],
  sourceRegistry = null,
  sourceOptions = {},
  batchId = null,
  registryRoot = null,
  generatedAt = new Date().toISOString(),
  outputDir = null
}) {
  if (!candidatePool || candidatePool.schemaVersion !== "dkb_source_candidate_pool_v1") {
    throw new Error("buildDkbBusinessKnowledgeBase 需要有效的 dkb_source_candidate_pool_v1 输入。");
  }
  if (!semanticGrading || semanticGrading.schemaVersion !== "pde_semantic_grading_v1") {
    throw new Error("buildDkbBusinessKnowledgeBase 需要有效的 pde_semantic_grading_v1 输入。");
  }

  const knowledgeScope = buildKnowledgeScope({
    sourceDocuments,
    sourceOptions,
    sourceSummary: candidatePool.sourceSummary || {},
    batchId
  });
  const isolationBoundary = buildIsolationBoundary({
    sourceDocuments,
    knowledgeScope
  });
  const sourceCatalog = buildSourceCatalog({
    sourceDocuments,
    candidatePool,
    sourceRegistry,
    knowledgeScope,
    isolationBoundary
  });
  const knowledgeCollections = buildKnowledgeCollections({
    candidatePool,
    semanticGrading,
    knowledgeScope
  });
  const lifecycleAwareKnowledgeCollections = attachKnowledgeLifecycle({
    knowledgeCollections,
    knowledgeScope,
    generatedAt
  });
  const lineageResult = applyKnowledgeLineage({
    knowledgeCollections: lifecycleAwareKnowledgeCollections,
    knowledgeScope,
    registryRoot,
    generatedAt,
    batchId
  });
  const profiledKnowledgeCollections = attachEntryProfiles(
    refreshKnowledgeLifecycleStrategies(lineageResult.knowledgeCollections)
  );
  const knowledgeCollectionsSummary = buildKnowledgeCollectionsSummary(knowledgeCollections);
  const knowledgeLifecycleSummary = buildKnowledgeLifecycleSummary(profiledKnowledgeCollections);
  const entryModelSummary = buildEntryModelSummary(profiledKnowledgeCollections);
  const knowledgeObjectCollections = buildScopedKnowledgeObjectCollections({
    candidatePool,
    knowledgeScope
  });
  const knowledgeObjectSummary = buildKnowledgeObjectSummary(knowledgeObjectCollections);
  const knowledgePipeline = buildKnowledgePipeline({
    sourceCatalog,
    candidatePool,
    semanticGrading,
    sourceRegistry,
    knowledgeObjectSummary
  });
  const governanceQueue = buildGovernanceQueue({
    candidatePool,
    semanticGrading
  });
  const entryGovernanceLoop = buildEntryGovernanceLoop({
    knowledgeBase: {
      knowledgeScope,
      knowledgeCollections: profiledKnowledgeCollections
    }
  });
  const nextActions = buildNextActions({
    knowledgeScope,
    isolationBoundary,
    governanceQueue,
    knowledgeCollectionsSummary,
    knowledgeLifecycleRegistrySummary: lineageResult.knowledgeLifecycleRegistrySummary
  });
  const diagnostics = buildDiagnostics({
    batchId,
    registryRoot,
    candidatePool,
    semanticGrading,
    knowledgeScope,
    isolationBoundary
  });
  const ingestionSchedulingProfile = buildIngestionSchedulingProfile({
    sourceCatalog,
    candidatePool,
    semanticGrading,
    knowledgeLifecycleSummary,
    entryGovernanceLoop
  });

  const knowledgeBase = {
    schemaVersion: "tad_os_dkb_business_knowledge_base_v1",
    generatedBy: "Kepler",
    generatedAt,
    lifecycle: "build_time",
    ownerLayer: "DKB",
    knowledgeState: "candidate_business_knowledge_base",
    targetConsumers: ["RAG", "PRD", "PDE", "DPF", "agent_harness"],
    knowledgeScope,
    sourceCatalog,
    knowledgePipeline,
    ingestionSchedulingProfile,
    knowledgeCollections: profiledKnowledgeCollections,
    knowledgeCollectionsSummary,
    entryModelContract: buildEntryModelContract(),
    entryModelSummary,
    entryGovernanceLoop,
    knowledgeLifecycleSummary,
    knowledgeLifecycleRegistrySummary: lineageResult.knowledgeLifecycleRegistrySummary,
    knowledgeLifecycleRegistryView: lineageResult.knowledgeLifecycleRegistryView,
    knowledgeObjectCollections,
    knowledgeObjectSummary,
    governanceQueue,
    reviewSelectionSummary: candidatePool.reviewSelectionSummary || null,
    humanReviewQueueSummary: semanticGrading.humanReviewQueueSummary || null,
    isolationBoundary,
    nextActions,
    trustSnapshot: buildKnowledgeBaseTrustSnapshot({
      knowledgeScope,
      knowledgeCollectionsSummary,
      governanceQueue,
      isolationBoundary
    }),
    safetyBoundary: buildSafetyBoundary(),
    diagnostics: {
      ...diagnostics,
      ingestionSchedulingIntakeScale: ingestionSchedulingProfile.intakeScale,
      ingestionSchedulingBatchStrategy: ingestionSchedulingProfile.batchStrategy,
      ingestionSchedulingReviewStrategy: ingestionSchedulingProfile.reviewStrategy,
      ingestionSchedulingRecommendedBatchSize: ingestionSchedulingProfile.recommendedBatchSize,
      ingestionSchedulingRecommendedParallelSlots: ingestionSchedulingProfile.recommendedParallelSlots,
      ingestionSchedulingQueuePressureScore: ingestionSchedulingProfile.queuePressureScore,
      entryGovernanceActiveCount: entryGovernanceLoop.summary.activeEntryCount,
      entryGovernanceReadyCount: entryGovernanceLoop.summary.readyEntryCount,
      entryGovernanceBlockedCount: entryGovernanceLoop.summary.blockedEntryCount,
      knowledgeLifecycleRegistryEnabled: lineageResult.knowledgeLifecycleRegistrySummary.enabled,
      knowledgeLifecycleRegistryTrackedKeyCount: lineageResult.knowledgeLifecycleRegistrySummary.trackedKnowledgeKeyCount,
      knowledgeLifecycleRegistryCurrentVersionCount: lineageResult.knowledgeLifecycleRegistrySummary.currentVersionCount,
      knowledgeLifecycleRegistryMissingCurrentVersionCount: lineageResult.knowledgeLifecycleRegistrySummary.missingCurrentVersionCount,
      knowledgeLifecycleRegistryRetiredCurrentVersionCount: lineageResult.knowledgeLifecycleRegistrySummary.retiredCurrentVersionCount,
      knowledgeLifecycleRegistryReactivatedEntryCount: lineageResult.knowledgeLifecycleRegistrySummary.reactivatedEntryCount
    }
  };

  if (outputDir) {
    writeJsonFile(path.join(path.resolve(outputDir), "dkb-business-knowledge-base.json"), knowledgeBase);
  }

  return {
    knowledgeBase,
    knowledgeScope,
    sourceCatalog,
    knowledgeCollectionsSummary,
    knowledgeLifecycleSummary,
    entryModelSummary,
    entryGovernanceLoop,
    knowledgeLifecycleRegistrySummary: lineageResult.knowledgeLifecycleRegistrySummary,
    knowledgeObjectSummary,
    governanceQueue,
    isolationBoundary,
    nextActions,
    diagnostics
  };
}

module.exports = {
  buildDkbSourceScopeSuggestion,
  buildDkbBusinessKnowledgeBase,
  buildGovernanceResolutionZone,
  buildKnowledgeBaseWithGovernanceResolution
};
