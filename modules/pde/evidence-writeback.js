"use strict";

const fs = require("node:fs");
const path = require("node:path");

const { sha256 } = require("../dkb/normalization/markdown-frontmatter");
const { buildBoundaryAnswers } = require("../dkb/product/pack-prd-drafter");
const { buildEntryMaturityPolicy } = require("../dkb/product/entry-maturity-policy");
const { writeJsonFile } = require("../dkb/registry/persistence");

const EVIDENCE_WRITEBACK_REGISTRY_FILE_NAME = "dkb-evidence-writeback-registry.json";

function normalizeText(value) {
  return String(value || "").trim();
}

function pickReadableTextFromObject(value = {}, fields = []) {
  for (const field of fields) {
    const text = normalizeText(value?.[field]);
    if (text) {
      return text;
    }
  }
  return "";
}

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function compactObject(value = {}) {
  return Object.fromEntries(
    Object.entries(value || {}).filter(([, item]) => item !== null && item !== undefined)
  );
}

function clampUnit(value, fallback = 0) {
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

function shortenText(value, maxLength = 180) {
  const text = normalizeText(value);
  if (!text) {
    return "";
  }
  if (text.length <= maxLength) {
    return text;
  }
  return `${text.slice(0, maxLength)}…`;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value || null));
}

function parsePipeTableCells(value = "") {
  return normalizeText(value)
    .replace(/^\|/u, "")
    .replace(/\|$/u, "")
    .split("|")
    .map((item) => normalizeText(item))
    .filter(Boolean);
}

function isStructuralColumnLabelText(value = "") {
  const normalized = normalizeText(value);
  if (!normalized || /^\|?-{2,}/u.test(normalized)) {
    return false;
  }
  if (!/^\|.*\|$/u.test(normalized)) {
    return false;
  }
  const cells = parsePipeTableCells(normalized);
  if (cells.length < 2) {
    return false;
  }
  return cells.every((cell) => (
    cell.length <= 14
    && /[。！？!?]/u.test(cell) === false
    && /(?:必须|应当|不得|不能|需要|完成|覆盖|更新|提醒|教育|执行)/u.test(cell) === false
  ));
}

function sanitizeTitlePathEntry(value = "") {
  return normalizeText(value)
    .replace(/^\d+(?:\.\d+)*\s*/u, "")
    .replace(/^[一二三四五六七八九十]+[、.．]\s*/u, "")
    .trim();
}

function extractCandidateSemanticHints(candidate = {}) {
  const sourceRef = Array.isArray(candidate.sourceRefs) ? candidate.sourceRefs[0] : null;
  const titlePath = Array.isArray(sourceRef?.titlePath)
    ? sourceRef.titlePath.map((item) => sanitizeTitlePathEntry(item)).filter(Boolean)
    : [];
  const semanticHints = [];
  for (const entry of titlePath.slice(1)) {
    if (entry && semanticHints.includes(entry) === false) {
      semanticHints.push(entry);
    }
  }
  return semanticHints.slice(-2);
}

function normalizeOptionalNumber(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : null;
}

function buildTaskTitle(prefix, label, suffix = "") {
  const normalizedPrefix = normalizeText(prefix);
  const normalizedLabel = normalizeText(label);
  const normalizedSuffix = normalizeText(suffix);
  return [normalizedPrefix, normalizedLabel, normalizedSuffix].filter(Boolean).join(" ");
}

function buildDefaultPriority(index) {
  if (index <= 0) {
    return "P1";
  }
  if (index === 1) {
    return "P2";
  }
  return "P3";
}

function readJsonFileIfExists(filePath) {
  try {
    if (!filePath || !fs.existsSync(filePath)) {
      return null;
    }
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (_error) {
    return null;
  }
}

function buildSemanticCandidateMap(semanticGrading = {}) {
  const candidates = semanticGrading.gradedCandidates || semanticGrading.semanticGrading?.gradedCandidates || [];
  return new Map(
    candidates.map((candidate) => [candidate.candidateId, candidate])
  );
}

function buildCandidateSalvageIndex(semanticGrading = {}) {
  const shortlist = semanticGrading.candidateSalvageShortlist || semanticGrading.semanticGrading?.candidateSalvageShortlist || null;
  const index = new Map();
  const sections = [
    ["direct_compilation", shortlist?.directCompilationCandidates || []],
    ["evidence_priority", shortlist?.evidencePriorityCandidates || []],
    ["conflict_priority", shortlist?.conflictPriorityCandidates || []],
    ["drop_recommended", shortlist?.dropRecommendedCandidates || []]
  ];

  for (const [bucket, items] of sections) {
    for (const item of Array.isArray(items) ? items : []) {
      const candidateId = normalizeText(item?.candidateId);
      if (!candidateId) {
        continue;
      }
      index.set(candidateId, compactObject({
        bucket,
        structuralPotentialScore: clampUnit(item.structuralPotentialScore, 0),
        structuralPotentialBand: normalizeText(item.structuralPotentialBand) || null,
        nextAction: normalizeText(item.nextAction) || null,
        shortlistRank: Number.isFinite(Number(item.shortlistRank)) ? Number(item.shortlistRank) : null
      }));
    }
  }

  return {
    shortlist,
    index
  };
}

function buildSemanticFusionDispatchProfile(candidate = {}) {
  const fusion = candidate?.semanticAdvisory?.fusion;
  if (!fusion || typeof fusion !== "object") {
    return {
      llmValueScore: 0.42,
      llmValueBand: "medium",
      llmDispatchHint: "neutral",
      llmDispatchReasons: ["no_semantic_fusion_signal"]
    };
  }

  const influenceScore = clampUnit(fusion.influenceScore, 0);
  const supportProfile = fusion.supportProfile || {};
  const supportScore = clampUnit(supportProfile.overallSupportScore, 0.42);
  const appliedFieldCount = Number(fusion.appliedFieldCount || 0);
  const rejectedFieldCount = Number(fusion.rejectedFieldCount || 0);
  const hasEvidenceRejection = Array.isArray(fusion.rejectedFields)
    && fusion.rejectedFields.some((item) => normalizeText(item?.field) === "evidenceStatus");
  const hasAppliedPromotion = Array.isArray(fusion.acceptedFields)
    && fusion.acceptedFields.some((item) => (
      normalizeText(item?.field) === "evidenceStatus"
      || normalizeText(item?.field) === "scopeStatus"
      || normalizeText(item?.field) === "pdeClass"
    ));
  const rawScore = (
    influenceScore * 0.44
    + supportScore * 0.28
    + Math.min(appliedFieldCount, 3) * 0.12
    - Math.min(rejectedFieldCount, 3) * 0.08
    + (hasAppliedPromotion ? 0.08 : 0)
    - (hasEvidenceRejection ? 0.06 : 0)
  );
  const llmValueScore = clampUnit(rawScore, 0.18);
  const llmValueBand = llmValueScore >= 0.74
    ? "high"
    : llmValueScore >= 0.48
      ? "medium"
      : "low";
  const llmDispatchHint = (
    hasEvidenceRejection
      ? "defer_to_evidence_chain"
      : hasAppliedPromotion && llmValueScore >= 0.66
        ? "prioritize_llm_resolution"
        : rejectedFieldCount > appliedFieldCount
          ? "use_lightweight_validation_first"
          : "neutral"
  );
  return {
    llmValueScore,
    llmValueBand,
    llmDispatchHint,
    llmDispatchReasons: compactObject({
      appliedFieldCount,
      rejectedFieldCount,
      influenceScore,
      supportScore,
      hasEvidenceRejection,
      hasAppliedPromotion
    })
  };
}

function buildKnowledgeScope(knowledgeBase = {}) {
  return compactObject({
    tenantId: normalizeText(knowledgeBase.knowledgeScope?.tenantId) || null,
    projectId: normalizeText(knowledgeBase.knowledgeScope?.projectId) || null,
    domainId: normalizeText(knowledgeBase.knowledgeScope?.domainId) || null,
    collectionId: normalizeText(knowledgeBase.knowledgeScope?.collectionId) || null,
    sourceSetId: normalizeText(knowledgeBase.knowledgeScope?.sourceSetId) || null
  });
}

function buildKnowledgeCandidateMap(knowledgeBase = {}) {
  const collections = knowledgeBase.knowledgeCollections || {};
  const allCandidates = [
    ...(collections.facts || []),
    ...(collections.rules || []),
    ...(collections.actionObligations || []),
    ...(collections.constraints || []),
    ...(collections.validationHints || []),
    ...(collections.promptHints || [])
  ];
  return new Map(
    allCandidates
      .filter((item) => normalizeText(item?.candidateId))
      .map((item) => [item.candidateId, item])
  );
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

function incrementDistribution(distribution = {}, value = "") {
  const normalized = normalizeText(value) || "unknown";
  distribution[normalized] = (distribution[normalized] || 0) + 1;
}

function pickPrimaryDistributionKey(distribution = {}) {
  return Object.entries(distribution || {})
    .sort((left, right) => {
      if (left[1] !== right[1]) {
        return right[1] - left[1];
      }
      return String(left[0]).localeCompare(String(right[0]), "zh-Hans-CN");
    })
    .map(([key]) => normalizeText(key))
    .find(Boolean) || null;
}

function readScopeValueFromSourceRef(sourceRef = {}, candidate = {}, key = "") {
  return normalizeText(
    sourceRef?.[key]
      || sourceRef?.metadata?.[key]
      || sourceRef?.sourceRegistryRef?.[key]
      || candidate?.scope?.[key]
      || candidate?.[key]
      || null
  );
}

function inferSourceScopeCoverageSummary(sourceRefs = [], knowledgeScope = {}, candidate = {}) {
  const scopeKeys = ["tenantId", "projectId", "domainId", "collectionId", "sourceSetId"];
  const expectedScopeKeys = scopeKeys.filter((key) => normalizeText(knowledgeScope?.[key]));
  if (expectedScopeKeys.length === 0) {
    return {
      scopeCoverageLevel: "unknown",
      scopeCoverageScore: null
    };
  }

  let bestMatchedKeyCount = 0;
  for (const sourceRef of Array.isArray(sourceRefs) ? sourceRefs : []) {
    let matchedKeyCount = 0;
    for (const key of expectedScopeKeys) {
      const expectedValue = normalizeText(knowledgeScope?.[key]);
      const actualValue = readScopeValueFromSourceRef(sourceRef, candidate, key);
      if (expectedValue && actualValue && expectedValue === actualValue) {
        matchedKeyCount += 1;
      }
    }
    if (matchedKeyCount > bestMatchedKeyCount) {
      bestMatchedKeyCount = matchedKeyCount;
    }
  }

  const score = Number((bestMatchedKeyCount / expectedScopeKeys.length).toFixed(4));
  if (bestMatchedKeyCount === 0) {
    return {
      scopeCoverageLevel: "none",
      scopeCoverageScore: score
    };
  }
  if (bestMatchedKeyCount >= expectedScopeKeys.length) {
    return {
      scopeCoverageLevel: "full",
      scopeCoverageScore: score
    };
  }
  return {
    scopeCoverageLevel: "partial",
    scopeCoverageScore: score
  };
}

function inferSourceTrustWeight(candidate = {}) {
  const directScore = Number(candidate.sourceAuthorityScore);
  if (Number.isFinite(directScore) && directScore >= 0) {
    return clampUnit(directScore, 0.5);
  }
  const authorityTier = normalizeText(candidate.sourceAuthorityTier || candidate.sourceRefs?.[0]?.sourceAuthorityTier);
  if (authorityTier === "tier_1_authoritative") {
    return 0.92;
  }
  if (authorityTier === "tier_2_verified") {
    return 0.76;
  }
  if (authorityTier === "tier_3_reference") {
    return 0.58;
  }
  if (authorityTier) {
    return 0.44;
  }
  return null;
}

function resolveCandidateMaturityProfile(candidate = {}) {
  return buildEntryMaturityPolicy({
    candidateType: candidate.candidateType,
    authorityLevel: candidate.authorityLevel,
    sourceAuthorityTier: candidate.sourceAuthorityTier,
    ruleStrength: candidate.ruleStrength,
    reviewLane: candidate.reviewLane,
    evidenceStatus: candidate.evidenceStatus,
    scopeStatus: candidate.scopeStatus,
    conflictStatus: candidate.conflictStatus,
    candidateStructure: candidate.candidateStructure,
    governanceResolution: candidate.governanceResolution || candidate.knowledgeLifecycle?.governanceProjection || null,
    reviewRoutingHint: candidate.reviewRoutingHint
  });
}

function buildCandidateSourceLineageHint(candidate = {}, knowledgeScope = {}) {
  const sourceRefs = Array.isArray(candidate.sourceRefs) && candidate.sourceRefs.length > 0
    ? candidate.sourceRefs
    : [{
      sourceType: candidate.sourceType || null,
      originPath: candidate.originPath || null,
      relativePath: candidate.relativePath || null
    }];
  const sourceTypeDistribution = {};
  const connectorTypeDistribution = {};
  const originTypeDistribution = {};
  let remoteSourceCount = 0;
  let localSourceCount = 0;
  let unknownSourceCount = 0;

  for (const sourceRef of sourceRefs) {
    const sourceType = normalizeText(
      sourceRef?.sourceRegistryRef?.sourceType
        || sourceRef?.sourceType
        || candidate?.sourceType
        || null
    ) || "unknown";
    const connectorType = normalizeText(
      sourceRef?.sourceRegistryRef?.connectorType
        || sourceRef?.connectorType
        || sourceRef?.metadata?.connectorType
        || null
    ) || "unknown";
    const originPath = normalizeText(sourceRef?.originPath || sourceRef?.sourceRegistryRef?.originRef || null);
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
  }

  const scopeCoverageSummary = inferSourceScopeCoverageSummary(sourceRefs, knowledgeScope, candidate);
  return compactObject({
    sourceRefCount: sourceRefs.length,
    containsRemoteSource: remoteSourceCount > 0,
    containsLocalSource: localSourceCount > 0,
    remoteSourceCount,
    localSourceCount,
    unknownSourceCount,
    primarySourceType: pickPrimaryDistributionKey(sourceTypeDistribution),
    primaryConnectorType: pickPrimaryDistributionKey(connectorTypeDistribution),
    primaryOriginType: pickPrimaryDistributionKey(originTypeDistribution),
    mixedSourceRisk: (
      remoteSourceCount > 0
      && localSourceCount > 0
    ) || Object.keys(connectorTypeDistribution).length > 1,
    scopeCoverageLevel: scopeCoverageSummary.scopeCoverageLevel,
    scopeCoverageScore: scopeCoverageSummary.scopeCoverageScore,
    sourceTrustWeight: inferSourceTrustWeight(candidate)
  });
}

function pickCandidateSourceLabel(candidate = {}) {
  const sourceRef = Array.isArray(candidate.sourceRefs) ? candidate.sourceRefs[0] : null;
  const titlePath = Array.isArray(sourceRef?.titlePath) ? sourceRef.titlePath.filter(Boolean) : [];
  return normalizeText(titlePath[0] || sourceRef?.originPath || candidate.label || candidate.statement);
}

function inferEvidenceAcquisitionMode(candidate = {}, queueKind = "evidence_gap_resolution") {
  const text = [
    candidate.statement,
    candidate.label,
    pickCandidateSourceLabel(candidate),
    ...(candidate.reasons || [])
  ].map((item) => normalizeText(item)).join("\n");

  if (queueKind === "conflict_review" && normalizeText(candidate.conflictStatus) === "possible_duplicate") {
    return "local_compare_first";
  }

  if (/(合作商|代理分销|审批|营销方案|回本周期|客户名单|内部|渠道推荐清单|落地状态)/u.test(text)) {
    return "internal_material_first";
  }

  if (/(官网|白皮书|蓝皮书|市场规模|行业|电厂|集团|产品线|资质|证书|专利|亿元|系统解决方案)/u.test(text)) {
    return "public_web_first";
  }

  if (queueKind === "boundary_clarification") {
    return "internal_definition_first";
  }

  return "mixed_research";
}

function buildEvidenceQueryHints(candidate = {}, queueKind = "evidence_gap_resolution") {
  const statement = normalizeText(candidate.statement || candidate.label);
  const sourceLabel = pickCandidateSourceLabel(candidate);
  const acquisitionMode = inferEvidenceAcquisitionMode(candidate, queueKind);
  const semanticHints = extractCandidateSemanticHints(candidate);
  const structuralStatement = isStructuralColumnLabelText(statement);
  const hints = [];

  if (statement && !structuralStatement) {
    hints.push(shortenText(statement, 120));
  }
  if (sourceLabel && sourceLabel !== statement) {
    hints.push(shortenText(sourceLabel, 100));
  }
  for (const hint of semanticHints) {
    hints.push(shortenText(hint, 100));
  }

  const semanticBase = semanticHints[semanticHints.length - 1] || sourceLabel || "";

  if (acquisitionMode === "public_web_first" || acquisitionMode === "mixed_research") {
    const publicBase = statement && !structuralStatement ? statement : semanticBase;
    if (publicBase) {
      hints.push(shortenText(`${publicBase} 官方要求`, 120));
      hints.push(shortenText(`${publicBase} 主管部门 通知`, 120));
    }
    if (statement && !structuralStatement) {
      hints.push(shortenText(`${statement} 官网`, 120));
      hints.push(shortenText(`${statement} 行业 白皮书`, 120));
    }
  }

  if (acquisitionMode === "internal_definition_first" && semanticBase) {
    hints.push(shortenText(`${semanticBase} 适用范围`, 120));
    hints.push(shortenText(`${semanticBase} 生效条件`, 120));
  }

  if (queueKind === "conflict_review" && statement && !structuralStatement) {
    hints.push(shortenText(`${statement} 数据 对比`, 120));
  }

  return unique(hints.filter(Boolean)).slice(0, 4);
}

function buildExpectedEvidenceList(candidate = {}, queueKind = "evidence_gap_resolution") {
  const acquisitionMode = inferEvidenceAcquisitionMode(candidate, queueKind);
  if (acquisitionMode === "public_web_first") {
    return ["企业官网", "行业白皮书", "第三方权威数据"];
  }
  if (acquisitionMode === "local_compare_first") {
    return ["本地源文件比对", "重复项定位", "来源映射关系"];
  }
  if (acquisitionMode === "internal_definition_first") {
    return ["业务边界定义", "适用场景说明", "生效条件说明"];
  }
  if (acquisitionMode === "internal_material_first") {
    return ["内部审批材料", "合作协议", "项目验收材料"];
  }
  return ["企业官网", "内部材料", "第三方权威数据"];
}

function buildQueuePriority(candidate = {}, queueKind = "evidence_gap_resolution") {
  const reviewPriorityScore = Number(candidate.reviewPriorityScore) || 0;
  const reviewRoutingHint = normalizeText(candidate.reviewRoutingHint);
  const lifecycleStrategyState = normalizeText(candidate.entryProfile?.adoptionStrategyState || candidate.knowledgeLifecycle?.adoptionStrategy?.strategyState);
  const registryPresenceStatus = normalizeText(candidate.entryProfile?.registryPresenceStatus || candidate.knowledgeLifecycle?.registryPresenceStatus);
  const evidenceWeightBand = normalizeText(candidate.evidenceWeightBand);
  const maturityProfile = resolveCandidateMaturityProfile(candidate);

  if (registryPresenceStatus === "retired") {
    return "P1";
  }
  if (lifecycleStrategyState === "revalidate_reactivated") {
    return "P1";
  }
  if (reviewRoutingHint === "force_review") {
    return "P1";
  }
  if (queueKind === "conflict_review" && normalizeText(candidate.conflictStatus) === "possible_duplicate") {
    return "P1";
  }
  if (normalizeText(candidate.reviewLane) === "conflict_review") {
    return "P1";
  }
  if (reviewPriorityScore >= 0.8) {
    return "P1";
  }
  if (normalizeText(candidate.evidenceStatus) === "needs_more_evidence") {
    return "P1";
  }
  if (maturityProfile.nextStageHint === "evidence_resolution" || maturityProfile.nextStageHint === "conflict_review") {
    return "P1";
  }
  if (evidenceWeightBand === "low") {
    return "P2";
  }
  if (maturityProfile.autonomousSuitability === "agent_resolution_candidate") {
    return "P2";
  }
  if (reviewPriorityScore >= 0.62) {
    return "P2";
  }
  if (queueKind === "boundary_clarification") {
    return "P2";
  }
  return "P3";
}

function mapAutomationTier(score) {
  if (score >= 0.74) {
    return "high";
  }
  if (score >= 0.5) {
    return "medium";
  }
  return "low";
}

function buildQueueAutomationProfile({
  candidate = {},
  queueKind = "evidence_gap_resolution",
  acquisitionMode = "mixed_research",
  publicWebResearchAllowed = false,
  requiresInternalMaterial = false
} = {}) {
  const reviewPriorityScore = clampUnit(candidate.reviewPriorityScore, 0.46);
  const sourceAuthorityScore = clampUnit(candidate.sourceAuthorityScore, 0.48);
  const confidenceScore = clampUnit(candidate.confidenceScore, 0.5);
  const reviewRoutingHint = normalizeText(candidate.reviewRoutingHint);
  const lifecycleStrategyState = normalizeText(candidate.entryProfile?.adoptionStrategyState || candidate.knowledgeLifecycle?.adoptionStrategy?.strategyState);
  const registryPresenceStatus = normalizeText(candidate.entryProfile?.registryPresenceStatus || candidate.knowledgeLifecycle?.registryPresenceStatus);
  const maturityProfile = resolveCandidateMaturityProfile(candidate);
  const reasonCodes = [];

  if (acquisitionMode === "local_compare_first") {
    reasonCodes.push("local_compare_first");
  }
  if (publicWebResearchAllowed) {
    reasonCodes.push("public_web_research_allowed");
  }
  if (requiresInternalMaterial) {
    reasonCodes.push("internal_material_required");
  }
  if (queueKind === "boundary_clarification") {
    reasonCodes.push("boundary_clarification");
  }
  if (queueKind === "conflict_review") {
    reasonCodes.push("conflict_review");
  }
  if (reviewRoutingHint) {
    reasonCodes.push(`review_route_${reviewRoutingHint}`);
  }
  if (maturityProfile.promotionClass) {
    reasonCodes.push(`promotion_class_${maturityProfile.promotionClass}`);
  }
  if (maturityProfile.nextStageHint) {
    reasonCodes.push(`next_stage_${maturityProfile.nextStageHint}`);
  }
  if (maturityProfile.autonomousSuitability) {
    reasonCodes.push(`autonomy_${maturityProfile.autonomousSuitability}`);
  }
  if (lifecycleStrategyState) {
    reasonCodes.push(`lifecycle_strategy_${lifecycleStrategyState}`);
  }
  if (registryPresenceStatus) {
    reasonCodes.push(`registry_presence_${registryPresenceStatus}`);
  }

  if (registryPresenceStatus === "retired") {
    return {
      automationDisposition: "human_only",
      automationAction: "retired_entry_review",
      automationScore: clampUnit(reviewPriorityScore * 0.26 + 0.1),
      automationTier: "low",
      eligibleForAutonomousLoop: false,
      canUseWebResearch: false,
      needsHumanAfterAutomation: true,
      reasonCodes
    };
  }

  if (maturityProfile.autonomousSuitability === "human_only") {
    const automationScore = clampUnit(reviewPriorityScore * 0.22 + sourceAuthorityScore * 0.08 + 0.06);
    return {
      automationDisposition: "human_only",
      automationAction: queueKind === "conflict_review" ? "human_conflict_review" : "human_review_gate",
      automationScore,
      automationTier: mapAutomationTier(automationScore),
      eligibleForAutonomousLoop: false,
      canUseWebResearch: false,
      needsHumanAfterAutomation: true,
      reasonCodes
    };
  }

  if (lifecycleStrategyState === "revalidate_reactivated") {
    const automationScore = clampUnit(reviewPriorityScore * 0.44 + sourceAuthorityScore * 0.18 + 0.16);
    return {
      automationDisposition: "auto_prepare_then_human",
      automationAction: "reactivation_revalidation_brief",
      automationScore,
      automationTier: mapAutomationTier(automationScore),
      eligibleForAutonomousLoop: true,
      canUseWebResearch: publicWebResearchAllowed,
      needsHumanAfterAutomation: true,
      reasonCodes
    };
  }

  if (reviewRoutingHint === "force_review") {
    const automationScore = clampUnit(reviewPriorityScore * 0.32 + sourceAuthorityScore * 0.12 + 0.08);
    return {
      automationDisposition: "auto_prepare_then_human",
      automationAction: queueKind === "boundary_clarification" ? "boundary_brief" : "human_review_brief",
      automationScore,
      automationTier: mapAutomationTier(automationScore),
      eligibleForAutonomousLoop: true,
      canUseWebResearch: publicWebResearchAllowed && !requiresInternalMaterial,
      needsHumanAfterAutomation: true,
      reasonCodes
    };
  }

  if (acquisitionMode === "local_compare_first") {
    const automationScore = clampUnit(reviewPriorityScore * 0.52 + sourceAuthorityScore * 0.2 + 0.28);
    return {
      automationDisposition: "auto_execute",
      automationAction: "local_compare",
      automationScore,
      automationTier: mapAutomationTier(automationScore),
      eligibleForAutonomousLoop: true,
      canUseWebResearch: false,
      needsHumanAfterAutomation: queueKind === "conflict_review",
      reasonCodes
    };
  }

  if (publicWebResearchAllowed && !requiresInternalMaterial) {
    const automationScore = clampUnit(reviewPriorityScore * 0.48 + sourceAuthorityScore * 0.22 + (1 - confidenceScore) * 0.1 + 0.2);
    return {
      automationDisposition: maturityProfile.autonomousSuitability === "agent_prepare_then_human"
        ? "auto_prepare_then_human"
        : "auto_execute",
      automationAction: queueKind === "conflict_review" ? "web_conflict_verification" : "web_research",
      automationScore,
      automationTier: mapAutomationTier(automationScore),
      eligibleForAutonomousLoop: true,
      canUseWebResearch: true,
      needsHumanAfterAutomation: queueKind === "boundary_clarification" || maturityProfile.autonomousSuitability === "agent_prepare_then_human",
      reasonCodes
    };
  }

  if (publicWebResearchAllowed && requiresInternalMaterial) {
    const automationScore = clampUnit(reviewPriorityScore * 0.42 + sourceAuthorityScore * 0.18 + 0.14);
    return {
      automationDisposition: "auto_prepare_then_human",
      automationAction: queueKind === "boundary_clarification"
        ? "boundary_brief_plus_web_research"
        : "web_research_plus_internal",
      automationScore,
      automationTier: mapAutomationTier(automationScore),
      eligibleForAutonomousLoop: true,
      canUseWebResearch: true,
      needsHumanAfterAutomation: true,
      reasonCodes
    };
  }

  if (requiresInternalMaterial) {
    const automationScore = clampUnit(reviewPriorityScore * 0.38 + sourceAuthorityScore * 0.16 + 0.08);
    return {
      automationDisposition: "auto_prepare_then_human",
      automationAction: queueKind === "boundary_clarification" ? "boundary_brief" : "internal_material_request",
      automationScore,
      automationTier: mapAutomationTier(automationScore),
      eligibleForAutonomousLoop: true,
      canUseWebResearch: false,
      needsHumanAfterAutomation: true,
      reasonCodes
    };
  }

  const automationScore = clampUnit(reviewPriorityScore * 0.36 + sourceAuthorityScore * 0.14);
  return {
    automationDisposition: "human_only",
    automationAction: queueKind === "boundary_clarification"
      ? "human_boundary_review"
      : queueKind === "conflict_review"
        ? "human_conflict_review"
        : "human_evidence_review",
    automationScore,
    automationTier: mapAutomationTier(automationScore),
    eligibleForAutonomousLoop: false,
    canUseWebResearch: false,
    needsHumanAfterAutomation: true,
    reasonCodes
  };
}

function buildCandidateDispatchProfile({
  candidate = {},
  maturityProfile = {},
  automationProfile = {},
  semanticFusionDispatch = {},
  sourceLineageHint = {},
  salvageHint = null,
  acquisitionMode = "mixed_research"
} = {}) {
  return compactObject({
    llm: compactObject({
      valueScore: clampUnit(semanticFusionDispatch.llmValueScore, 0),
      valueBand: normalizeText(semanticFusionDispatch.llmValueBand) || null,
      dispatchHint: normalizeText(semanticFusionDispatch.llmDispatchHint) || null
    }),
    lifecycle: compactObject({
      maturityScore: clampUnit(maturityProfile.maturityScore, 0),
      maturityBand: normalizeText(maturityProfile.maturityBand) || null,
      promotionClass: normalizeText(maturityProfile.promotionClass) || null,
      nextStageHint: normalizeText(maturityProfile.nextStageHint) || null,
      autonomousSuitability: normalizeText(maturityProfile.autonomousSuitability) || null
    }),
    salvage: compactObject({
      bucket: normalizeText(salvageHint?.bucket) || null,
      priorityScore: salvageHint?.structuralPotentialScore ?? candidate.reviewPriorityScore ?? null,
      priorityBand: normalizeText(salvageHint?.structuralPotentialBand || candidate.reviewPriorityBand) || null,
      nextAction: normalizeText(salvageHint?.nextAction) || null,
      shortlisted: Boolean(salvageHint)
    }),
    review: compactObject({
      routingHint: normalizeText(candidate.reviewRoutingHint) || null,
      priorityScore: Number(candidate.reviewPriorityScore) || null,
      priorityBand: normalizeText(candidate.reviewPriorityBand) || null,
      confidenceScore: Number(candidate.confidenceScore) || null,
      confidenceBand: normalizeText(candidate.confidenceBand) || null,
      authorityLevel: normalizeText(candidate.authorityLevel) || null,
      sourceAuthorityScore: Number(candidate.sourceAuthorityScore) || null
    }),
    execution: compactObject({
      acquisitionMode: normalizeText(acquisitionMode) || null,
      automationDisposition: normalizeText(automationProfile.automationDisposition) || null,
      automationAction: normalizeText(automationProfile.automationAction) || null,
      nextActionOwner: normalizeText(inferQueueNextActionOwner(automationProfile)) || null,
      publicWebResearchAllowed: automationProfile.canUseWebResearch === true,
      requiresInternalMaterial: acquisitionMode === "internal_material_first" || acquisitionMode === "internal_definition_first",
      eligibleForAutonomousLoop: automationProfile.eligibleForAutonomousLoop === true,
      needsHumanAfterAutomation: automationProfile.needsHumanAfterAutomation === true
    }),
    trust: compactObject({
      evidenceStatus: normalizeText(candidate.evidenceStatus) || null,
      conflictStatus: normalizeText(candidate.conflictStatus) || null,
      scopeStatus: normalizeText(candidate.scopeStatus) || null
    }),
    sourceLineage: compactObject({
      containsRemoteSource: sourceLineageHint.containsRemoteSource === true,
      containsLocalSource: sourceLineageHint.containsLocalSource === true,
      primarySourceType: normalizeText(sourceLineageHint.primarySourceType) || null,
      primaryConnectorType: normalizeText(sourceLineageHint.primaryConnectorType) || null,
      primaryOriginType: normalizeText(sourceLineageHint.primaryOriginType) || null,
      mixedSourceRisk: sourceLineageHint.mixedSourceRisk === true,
      scopeCoverageLevel: normalizeText(sourceLineageHint.scopeCoverageLevel) || null,
      sourceTrustWeight: normalizeOptionalNumber(sourceLineageHint.sourceTrustWeight)
    })
  });
}

function mapQueueKindToTaskType(queueKind = "evidence_gap_resolution") {
  const normalizedQueueKind = normalizeText(queueKind);
  if (normalizedQueueKind === "conflict_review") {
    return "conflict_review_task";
  }
  if (normalizedQueueKind === "boundary_clarification") {
    return "boundary_clarification_task";
  }
  if (normalizedQueueKind === "evidence_gap_resolution") {
    return "evidence_resolution_task";
  }
  return "frontchain_review_task";
}

function buildFrontchainTaskId(queueItemId = "", queueKind = "", candidateId = "") {
  const normalizedQueueItemId = normalizeText(queueItemId);
  if (normalizedQueueItemId) {
    return `frontchain_${normalizedQueueItemId}`;
  }
  return [
    "frontchain",
    normalizeText(queueKind) || "generic",
    normalizeText(candidateId) || "candidate"
  ].join("_");
}

function inferQueueNextActionOwner(automationProfile = {}) {
  const automationDisposition = normalizeText(automationProfile.automationDisposition);
  if (automationDisposition === "human_only") {
    return "human_only";
  }
  if (automationDisposition === "auto_prepare_then_human") {
    return "agent_prepare_then_human";
  }
  if (automationDisposition === "auto_execute" && automationProfile.needsHumanAfterAutomation === true) {
    return "agent_prepare_then_human";
  }
  if (automationDisposition === "auto_execute") {
    return "agent_autonomous";
  }
  return "queued_for_governance";
}

function inferQueueTaskState(automationProfile = {}) {
  const automationDisposition = normalizeText(automationProfile.automationDisposition);
  if (automationDisposition === "human_only") {
    return "human_waiting";
  }
  if (automationDisposition === "auto_prepare_then_human") {
    return "preparing";
  }
  if (automationDisposition === "auto_execute") {
    return "ready";
  }
  return "queued";
}

function buildCandidateTaskQueue({
  knowledgeBase = {},
  semanticGrading = {}
}) {
  const candidateMap = buildKnowledgeCandidateMap(knowledgeBase);
  const salvageIndexState = buildCandidateSalvageIndex(semanticGrading);
  const salvageIndex = salvageIndexState.index;
  const evidenceGaps = Array.isArray(semanticGrading.evidenceGaps) ? semanticGrading.evidenceGaps : [];
  const conflictFindings = Array.isArray(semanticGrading.conflictFindings) ? semanticGrading.conflictFindings : [];
  const boundaryQuestions = Array.isArray(semanticGrading.boundaryQuestions) ? semanticGrading.boundaryQuestions : [];
  const queueItems = [];

  const pushQueueItem = (queueKind, seed = {}, extra = {}) => {
    const candidateId = normalizeText(seed.candidateId);
    if (!candidateId || !candidateMap.has(candidateId)) {
      return;
    }
    const candidate = candidateMap.get(candidateId);
    const salvageHint = salvageIndex.get(candidateId) || null;
    const acquisitionMode = inferEvidenceAcquisitionMode(candidate, queueKind);
    const queryHints = buildEvidenceQueryHints(candidate, queueKind);
    const expectedEvidence = buildExpectedEvidenceList(candidate, queueKind);
    const publicWebResearchAllowed = acquisitionMode !== "local_compare_first" && queryHints.length > 0;
    const requiresInternalMaterial = acquisitionMode === "internal_material_first" || acquisitionMode === "internal_definition_first";
    const automationProfile = buildQueueAutomationProfile({
      candidate,
      queueKind,
      acquisitionMode,
      publicWebResearchAllowed,
      requiresInternalMaterial
    });
    const maturityProfile = resolveCandidateMaturityProfile(candidate);
    const semanticFusionDispatch = buildSemanticFusionDispatchProfile(candidate);
    const sourceLineageHint = buildCandidateSourceLineageHint(candidate, knowledgeBase.knowledgeScope || {});
    const dispatchProfile = buildCandidateDispatchProfile({
      candidate,
      maturityProfile,
      automationProfile,
      semanticFusionDispatch,
      sourceLineageHint,
      salvageHint,
      acquisitionMode
    });
    const statement = normalizeText(candidate.statement || candidate.label);
    const queueItemId = `evq_${sha256(`${queueKind}\n${candidateId}\n${seed.gapId || seed.findingId || seed.questionId || ""}`).slice(0, 18)}`;
    queueItems.push(compactObject({
      taskId: buildFrontchainTaskId(queueItemId, queueKind, candidateId),
      taskType: mapQueueKindToTaskType(queueKind),
      taskState: inferQueueTaskState(automationProfile),
      queueItemId,
      queueSource: "candidate_task_queue",
      queueKind,
      candidateId,
      sourceId: normalizeText(candidate.sourceId) || null,
      chunkId: normalizeText(candidate.chunkId) || null,
      candidateType: normalizeText(candidate.candidateType) || null,
      pdeClass: normalizeText(candidate.pdeClass) || null,
      reviewLane: normalizeText(candidate.reviewLane) || null,
      authorityLevel: normalizeText(candidate.authorityLevel) || null,
      sourceAuthorityScore: Number(candidate.sourceAuthorityScore) || null,
      sourceType: normalizeText(candidate.sourceType) || null,
      confidenceScore: Number(candidate.confidenceScore) || null,
      confidenceBand: normalizeText(candidate.confidenceBand) || null,
      reviewPriorityScore: Number(candidate.reviewPriorityScore) || null,
      reviewPriorityBand: normalizeText(candidate.reviewPriorityBand) || null,
      evidenceWeightBand: normalizeText(candidate.evidenceWeightBand) || null,
      reviewRoutingHint: normalizeText(candidate.reviewRoutingHint) || null,
      maturityScore: maturityProfile.maturityScore,
      maturityBand: normalizeText(maturityProfile.maturityBand) || null,
      promotionClass: normalizeText(maturityProfile.promotionClass) || null,
      nextStageHint: normalizeText(maturityProfile.nextStageHint) || null,
      autonomousSuitability: normalizeText(maturityProfile.autonomousSuitability) || null,
      promotionReasonCodes: Array.isArray(maturityProfile.explanationCodes) ? maturityProfile.explanationCodes.slice() : [],
      adoptionStrategyState: normalizeText(candidate.entryProfile?.adoptionStrategyState || candidate.knowledgeLifecycle?.adoptionStrategy?.strategyState) || null,
      registryPresenceStatus: normalizeText(candidate.entryProfile?.registryPresenceStatus || candidate.knowledgeLifecycle?.registryPresenceStatus) || null,
      acquisitionMode,
      publicWebResearchAllowed,
      requiresInternalMaterial,
      priority: buildQueuePriority(candidate, queueKind),
      automationDisposition: automationProfile.automationDisposition,
      automationAction: automationProfile.automationAction,
      automationScore: automationProfile.automationScore,
      automationTier: automationProfile.automationTier,
      eligibleForAutonomousLoop: automationProfile.eligibleForAutonomousLoop,
      canUseWebResearch: automationProfile.canUseWebResearch,
      needsHumanAfterAutomation: automationProfile.needsHumanAfterAutomation,
      llmValueScore: semanticFusionDispatch.llmValueScore,
      llmValueBand: semanticFusionDispatch.llmValueBand,
      llmDispatchHint: semanticFusionDispatch.llmDispatchHint,
      llmDispatchReasons: semanticFusionDispatch.llmDispatchReasons,
      nextActionOwner: inferQueueNextActionOwner(automationProfile),
      dispatchProfile,
      automationReasonCodes: automationProfile.reasonCodes,
      salvageBucket: normalizeText(salvageHint?.bucket) || null,
      salvagePriorityScore: salvageHint?.structuralPotentialScore ?? candidate.reviewPriorityScore ?? null,
      salvagePriorityBand: normalizeText(salvageHint?.structuralPotentialBand || candidate.reviewPriorityBand) || null,
      salvageNextAction: normalizeText(salvageHint?.nextAction) || null,
      shortlistedForSalvage: Boolean(salvageHint),
      sourceLineageHint,
      statement: shortenText(statement, 160) || null,
      sourceLabel: shortenText(pickCandidateSourceLabel(candidate), 100) || null,
      reason: shortenText(seed.reason || seed.question || statement, 160) || null,
      queryHints,
      expectedEvidence,
      conflictStatus: normalizeText(candidate.conflictStatus || seed.conflictStatus) || null,
      evidenceStatus: normalizeText(candidate.evidenceStatus || seed.evidenceStatus) || null,
      scopeStatus: normalizeText(candidate.scopeStatus || seed.scopeStatus) || null,
      ...extra
    }));
  };

  evidenceGaps.forEach((item) => pushQueueItem("evidence_gap_resolution", item));
  conflictFindings.forEach((item) => pushQueueItem("conflict_review", item));
  boundaryQuestions.forEach((item) => pushQueueItem("boundary_clarification", item));

  queueItems.sort((left, right) => {
    const priorityOrder = { P1: 0, P2: 1, P3: 2 };
    const routingOrder = {
      force_review: 0,
      weighted_review: 1,
      sampled_review: 2
    };
    const modeOrder = {
      local_compare_first: 0,
      public_web_first: 1,
      mixed_research: 2,
      internal_material_first: 3,
      internal_definition_first: 4
    };
    const leftPriority = priorityOrder[left.priority] ?? 9;
    const rightPriority = priorityOrder[right.priority] ?? 9;
    if (leftPriority !== rightPriority) {
      return leftPriority - rightPriority;
    }
    const leftRouting = routingOrder[left.reviewRoutingHint] ?? 9;
    const rightRouting = routingOrder[right.reviewRoutingHint] ?? 9;
    if (leftRouting !== rightRouting) {
      return leftRouting - rightRouting;
    }
    const leftSalvageBucket = normalizeText(left.salvageBucket);
    const rightSalvageBucket = normalizeText(right.salvageBucket);
    const salvageBucketOrder = {
      direct_compilation: 0,
      evidence_priority: 1,
      conflict_priority: 2,
      drop_recommended: 4
    };
    const leftSalvageOrder = salvageBucketOrder[leftSalvageBucket] ?? 3;
    const rightSalvageOrder = salvageBucketOrder[rightSalvageBucket] ?? 3;
    if (leftSalvageOrder !== rightSalvageOrder) {
      return leftSalvageOrder - rightSalvageOrder;
    }
    const leftSalvageScore = Number(left.salvagePriorityScore) || 0;
    const rightSalvageScore = Number(right.salvagePriorityScore) || 0;
    if (leftSalvageScore !== rightSalvageScore) {
      return rightSalvageScore - leftSalvageScore;
    }
    const leftLlmValueScore = Number(left.llmValueScore) || 0;
    const rightLlmValueScore = Number(right.llmValueScore) || 0;
    if (leftLlmValueScore !== rightLlmValueScore) {
      return rightLlmValueScore - leftLlmValueScore;
    }
    const leftMode = modeOrder[left.acquisitionMode] ?? 9;
    const rightMode = modeOrder[right.acquisitionMode] ?? 9;
    if (leftMode !== rightMode) {
      return leftMode - rightMode;
    }
    return String(left.candidateId).localeCompare(String(right.candidateId), "zh-Hans-CN");
  });

  const queueSummary = {
    totalItemCount: queueItems.length,
    evidenceGapItemCount: queueItems.filter((item) => item.queueKind === "evidence_gap_resolution").length,
    conflictItemCount: queueItems.filter((item) => item.queueKind === "conflict_review").length,
    boundaryItemCount: queueItems.filter((item) => item.queueKind === "boundary_clarification").length,
    publicResearchItemCount: queueItems.filter((item) => item.publicWebResearchAllowed).length,
    internalMaterialItemCount: queueItems.filter((item) => item.requiresInternalMaterial).length,
    duplicateReviewItemCount: queueItems.filter((item) => item.acquisitionMode === "local_compare_first").length,
    autoExecutableItemCount: queueItems.filter((item) => item.automationDisposition === "auto_execute").length,
    autoPreparatoryItemCount: queueItems.filter((item) => item.automationDisposition === "auto_prepare_then_human").length,
    humanOnlyItemCount: queueItems.filter((item) => item.automationDisposition === "human_only").length,
    autonomousReadyItemCount: queueItems.filter((item) => item.autonomousSuitability === "autonomous_ready").length,
    agentResolutionCandidateCount: queueItems.filter((item) => item.autonomousSuitability === "agent_resolution_candidate").length,
    forceReviewItemCount: queueItems.filter((item) => item.reviewRoutingHint === "force_review").length,
    reactivationReviewItemCount: queueItems.filter((item) => item.adoptionStrategyState === "revalidate_reactivated").length,
    retiredEntryItemCount: queueItems.filter((item) => item.registryPresenceStatus === "retired").length,
    webResearchAutomationItemCount: queueItems.filter((item) => item.automationAction && item.automationAction.includes("web_research")).length,
    localCompareAutomationItemCount: queueItems.filter((item) => item.automationAction === "local_compare").length,
    highAutomationItemCount: queueItems.filter((item) => item.automationTier === "high").length,
    highLlmValueItemCount: queueItems.filter((item) => item.llmValueBand === "high").length,
    lowLlmValueItemCount: queueItems.filter((item) => item.llmValueBand === "low").length,
    highPriorityItemCount: queueItems.filter((item) => item.priority === "P1").length,
    mediumPriorityItemCount: queueItems.filter((item) => item.priority === "P2").length,
    salvageShortlistedItemCount: queueItems.filter((item) => item.shortlistedForSalvage === true).length,
    salvageEvidencePriorityItemCount: queueItems.filter((item) => item.salvageBucket === "evidence_priority").length,
    salvageConflictPriorityItemCount: queueItems.filter((item) => item.salvageBucket === "conflict_priority").length,
    remoteSourceItemCount: queueItems.filter((item) => item.sourceLineageHint?.containsRemoteSource === true).length,
    localSourceItemCount: queueItems.filter((item) => item.sourceLineageHint?.containsLocalSource === true).length,
    mixedSourceRiskItemCount: queueItems.filter((item) => item.sourceLineageHint?.mixedSourceRisk === true).length,
    weakScopeCoverageItemCount: queueItems.filter((item) => (
      item.sourceLineageHint?.scopeCoverageLevel === "none"
      || item.sourceLineageHint?.scopeCoverageLevel === "partial"
    )).length
  };

  return {
    queueSummary,
    queueItems,
    salvageShortlistSummary: compactObject({
      schemaVersion: normalizeText(salvageIndexState.shortlist?.schemaVersion) || null,
      topRecommendation: normalizeText(salvageIndexState.shortlist?.summary?.topRecommendation) || null,
      directCompilationCount: Number(salvageIndexState.shortlist?.summary?.directCompilationCount || 0),
      evidencePriorityCount: Number(salvageIndexState.shortlist?.summary?.evidencePriorityCount || 0),
      conflictPriorityCount: Number(salvageIndexState.shortlist?.summary?.conflictPriorityCount || 0),
      dropRecommendedCount: Number(salvageIndexState.shortlist?.summary?.dropRecommendedCount || 0)
    })
  };
}

function normalizeEvidenceTaskResult(evidenceTaskResult = {}) {
  const parsed = evidenceTaskResult.finalResponseJson || evidenceTaskResult;
  if (!parsed || typeof parsed !== "object") {
    throw new Error("invalid_evidence_task_result");
  }
  const readableFields = [
    "label",
    "title",
    "summary",
    "statement",
    "reason",
    "name",
    "text",
    "description",
    "content",
    "writeback_content",
    "source_type",
    "step",
    "gap_type",
    "status"
  ];
  const normalizeStructuredList = (items, mapper) => (
    Array.isArray(items)
      ? items
        .map((item) => {
          if (item && typeof item === "object") {
            return mapper(item);
          }
          const text = normalizeText(item);
          return text ? mapper({ label: text }) : null;
        })
        .filter((item) => item && Object.keys(item).length > 0)
      : []
  );
  const normalizeEvidenceGapList = (items) => (
    normalizeStructuredList(items, (item) => {
      const label = pickReadableTextFromObject(item, readableFields);
      const description = normalizeText(item.description || item.content);
      return compactObject({
        label: label || description || null,
        candidateId: normalizeText(item.candidateId || item.relatedCandidateId || item.id) || null,
        reason: normalizeText(item.reason) || description || null,
        gapType: normalizeText(item.gap_type || item.gapType) || null,
        count: normalizeOptionalNumber(item.count)
      });
    })
  );
  const normalizeTaskList = (items, type) => (
    normalizeStructuredList(items, (item) => {
      const label = pickReadableTextFromObject(item, readableFields);
      const description = normalizeText(
        item.description
        || item.content
        || item.reason
        || item.summary
        || item.status
      );
      return compactObject({
        label: label || description || null,
        description: description || (label && description !== label ? description : null) || null,
        priority: normalizeText(item.priority || item.step) || null,
        sourceType: type === "recommended_source"
          ? normalizeText(item.source_type || item.sourceType) || null
          : null,
        fields: Array.isArray(item.fields)
          ? item.fields.map((field) => normalizeText(field)).filter(Boolean)
          : null,
        candidateIds: Array.isArray(item.candidate_ids || item.candidateIds)
          ? unique((item.candidate_ids || item.candidateIds).map((candidateId) => normalizeText(candidateId)))
          : null,
        queryHints: Array.isArray(item.query_hints || item.queryHints)
          ? unique((item.query_hints || item.queryHints).map((query) => normalizeText(query)))
          : null,
        expectedEvidence: Array.isArray(item.expected_evidence || item.expectedEvidence)
          ? unique((item.expected_evidence || item.expectedEvidence).map((entry) => normalizeText(entry)))
          : null,
        gapType: type === "verification_step"
          ? normalizeText(item.gap_type || item.gapType) || null
          : null,
        status: type === "writeback_plan"
          ? normalizeText(item.status) || null
          : null
      });
    })
  );
  const normalizeStringList = (items) => (
    normalizeStructuredList(items, (item) => {
      const label = pickReadableTextFromObject(item, readableFields);
      return label ? { label } : null;
    }).map((item) => item.label)
  );
  return {
    evidenceSummary: normalizeText(parsed.evidence_summary || parsed.evidenceSummary),
    evidenceGaps: normalizeEvidenceGapList(parsed.evidence_gaps || parsed.evidenceGaps),
    recommendedSources: normalizeTaskList(parsed.recommended_sources || parsed.recommendedSources, "recommended_source"),
    verificationSteps: normalizeTaskList(parsed.verification_steps || parsed.verificationSteps, "verification_step"),
    dkbWritebackPlan: normalizeTaskList(parsed.dkb_writeback_plan || parsed.dkbWritebackPlan, "writeback_plan"),
    majorUncertainties: normalizeStringList(parsed.major_uncertainties || parsed.majorUncertainties)
  };
}

function buildDerivedVerificationSteps(evidenceTask = {}) {
  if (Array.isArray(evidenceTask.verificationSteps) && evidenceTask.verificationSteps.length > 0) {
    return evidenceTask.verificationSteps;
  }

  const sourceHints = (evidenceTask.recommendedSources || [])
    .map((item) => normalizeText(item.label))
    .filter(Boolean)
    .slice(0, 3);

  return (evidenceTask.evidenceGaps || []).map((gapItem, index) => {
    const gapLabel = normalizeText(gapItem.label || gapItem.reason || gapItem.gapType || `gap_${index + 1}`);
    const queryBase = shortenText(gapLabel, 80) || `gap_${index + 1}`;
    const queryHints = sourceHints.length > 0
      ? sourceHints.map((sourceLabel) => `${sourceLabel} ${queryBase}`)
      : [queryBase];
    return compactObject({
      label: buildTaskTitle("核查证据缺口", shortenText(gapLabel, 72)),
      description: normalizeText(gapItem.reason) || gapLabel || "需要先完成一轮外部或内部来源核查。",
      priority: buildDefaultPriority(index),
      gapType: normalizeText(gapItem.gapType) || null,
      candidateIds: gapItem.candidateId ? [normalizeText(gapItem.candidateId)] : null,
      queryHints,
      expectedEvidence: sourceHints
    });
  });
}

function matchGapToCandidateId(gapLabel, candidateMap) {
  const normalizedGap = normalizeText(gapLabel);
  if (!normalizedGap) {
    return null;
  }
  if (candidateMap.has(normalizedGap)) {
    return normalizedGap;
  }
  for (const candidate of candidateMap.values()) {
    if (normalizeText(candidate.candidateId) === normalizedGap) {
      return candidate.candidateId;
    }
    if (normalizeText(candidate.statement).includes(normalizedGap)) {
      return candidate.candidateId;
    }
  }
  return null;
}

function buildGapWritebackItems({
  evidenceTask = {},
  semanticGrading = {},
  knowledgeScope = {}
}) {
  const candidateMap = buildSemanticCandidateMap(semanticGrading);
  return evidenceTask.evidenceGaps.map((gapItem, index) => {
    const gapLabel = normalizeText(gapItem?.label);
    const candidateId = normalizeText(gapItem?.candidateId) || matchGapToCandidateId(gapLabel, candidateMap);
    const candidate = candidateId ? candidateMap.get(candidateId) : null;
    return {
      writebackItemId: `evw_${sha256(`${gapLabel}\n${candidateId || "unknown"}\n${index}`).slice(0, 18)}`,
      itemType: "candidate_evidence_gap",
      status: "candidate",
      title: candidate
        ? `为 ${candidate.candidateId} 补充证据`
        : buildTaskTitle(
          "补充证据：",
          shortenText(gapLabel, 64),
          gapItem?.count ? `(${gapItem.count}项)` : ""
        ),
      summary: candidate
        ? shortenText(candidate.statement || gapLabel, 160)
        : shortenText(gapItem?.reason || gapLabel, 160),
      candidateId: candidate?.candidateId || null,
      sourceId: candidate?.sourceId || null,
      chunkId: candidate?.chunkId || null,
      pdeClass: candidate?.pdeClass || null,
      reviewLane: candidate?.reviewLane || null,
      evidenceStatus: candidate?.evidenceStatus || null,
      gapType: normalizeText(gapItem?.gapType) || null,
      gapCount: normalizeOptionalNumber(gapItem?.count),
      reason: normalizeText(gapItem?.reason) || candidate?.reasons?.[0] || "当前候选存在证据缺口，需要补充外部或内部材料。",
      recommendedSources: evidenceTask.recommendedSources,
      verificationSteps: evidenceTask.verificationSteps,
      dkbWritebackPlan: evidenceTask.dkbWritebackPlan,
      majorUncertainties: evidenceTask.majorUncertainties,
      knowledgeScope,
      requiresHumanReview: true,
      canAffectPack: false
    };
  });
}

function buildRecommendedSourceItems({
  evidenceTask = {},
  knowledgeScope = {}
}) {
  return evidenceTask.recommendedSources.map((sourceItem, index) => ({
    writebackItemId: `evw_${sha256(`${sourceItem.label}\n${sourceItem.priority || "priority"}\nsource\n${index}`).slice(0, 18)}`,
    itemType: "candidate_recommended_source",
    status: "candidate",
    title: buildTaskTitle(
      "补证据来源",
      sourceItem.priority ? `${sourceItem.priority} ·` : "",
      sourceItem.label
    ),
    summary: shortenText(sourceItem.description || sourceItem.label, 180),
    sourceType: sourceItem.sourceType || null,
    priority: sourceItem.priority || null,
    knowledgeScope,
    requiresHumanReview: true,
    canAffectPack: false
  }));
}

function buildVerificationTaskItems({
  evidenceTask = {},
  knowledgeScope = {}
}) {
  return evidenceTask.verificationSteps.map((stepItem, index) => ({
    writebackItemId: `evw_${sha256(`${stepItem.label}\n${stepItem.priority || "priority"}\nverification\n${index}`).slice(0, 18)}`,
    itemType: "candidate_verification_step",
    status: "candidate",
    title: buildTaskTitle(
      "执行核查",
      stepItem.priority ? `${stepItem.priority} ·` : "",
      stepItem.label
    ),
    summary: shortenText(stepItem.description || stepItem.label, 180),
    priority: stepItem.priority || null,
    gapType: stepItem.gapType || null,
    candidateIds: Array.isArray(stepItem.candidateIds) ? stepItem.candidateIds : null,
    queryHints: Array.isArray(stepItem.queryHints) ? stepItem.queryHints : null,
    expectedEvidence: Array.isArray(stepItem.expectedEvidence) ? stepItem.expectedEvidence : null,
    recommendedSources: evidenceTask.recommendedSources,
    knowledgeScope,
    requiresHumanReview: true,
    canAffectPack: false
  }));
}

function buildWritebackPlanItems({
  evidenceTask = {},
  knowledgeScope = {}
}) {
  return evidenceTask.dkbWritebackPlan.map((planItem, index) => ({
    writebackItemId: `evw_${sha256(`${planItem.label}\n${planItem.status || "status"}\nwriteback_plan\n${index}`).slice(0, 18)}`,
    itemType: "candidate_writeback_plan",
    status: "candidate",
    title: buildTaskTitle("执行回写计划", planItem.label),
    summary: shortenText(planItem.description || planItem.label, 180),
    fields: planItem.fields || [],
    planStatus: planItem.status || null,
    knowledgeScope,
    requiresHumanReview: true,
    canAffectPack: false
  }));
}

function buildSourceIntakeItem({
  evidenceTask = {},
  knowledgeScope = {}
}) {
  return {
    writebackItemId: `evw_${sha256(`${knowledgeScope.sourceSetId || "source_set"}\nsource_intake`).slice(0, 18)}`,
    itemType: "candidate_source_intake_plan",
    status: "candidate",
    title: "新增证据来源接入计划",
    summary: shortenText(
      evidenceTask.evidenceSummary || "根据证据补充结果，准备新增一批可进入 DKB 的来源材料。",
      180
    ),
    recommendedSources: evidenceTask.recommendedSources,
    verificationSteps: evidenceTask.verificationSteps,
    dkbWritebackPlan: evidenceTask.dkbWritebackPlan,
    majorUncertainties: evidenceTask.majorUncertainties,
    knowledgeScope,
    requiresHumanReview: true,
    canAffectPack: false
  };
}

function loadEvidenceWritebackRegistry(registryRoot) {
  if (!registryRoot) {
    return null;
  }
  return readJsonFileIfExists(path.join(path.resolve(registryRoot), EVIDENCE_WRITEBACK_REGISTRY_FILE_NAME));
}

function buildEvidenceWritebackRegistry(previousRegistry = null, artifact = {}) {
  const previousEntries = Array.isArray(previousRegistry?.entries) ? clone(previousRegistry.entries) : [];
  const previousBatches = Array.isArray(previousRegistry?.batches) ? clone(previousRegistry.batches) : [];
  const existingIds = new Set(previousEntries.map((item) => item.writebackItemId));
  const newEntries = [];

  for (const item of artifact.writebackItems || []) {
    if (existingIds.has(item.writebackItemId)) {
      continue;
    }
    existingIds.add(item.writebackItemId);
    newEntries.push(item);
  }

  const entries = previousEntries.concat(newEntries);
  const batches = previousBatches.concat([{
    batchId: artifact.batchId,
    generatedAt: artifact.generatedAt,
    sourceSetId: artifact.knowledgeScope?.sourceSetId || null,
    itemCount: (artifact.writebackItems || []).length,
    evidenceGapCount: artifact.writebackSummary?.evidenceGapCount || 0,
    recommendedSourceCount: artifact.writebackSummary?.recommendedSourceCount || 0
  }]);

  return {
    schemaVersion: "tad_os_dkb_evidence_writeback_registry_v1",
    generatedAt: artifact.generatedAt,
    batchCount: batches.length,
    entryCount: entries.length,
    entries,
    batches
  };
}

function buildSafetyBoundary() {
  return {
    lifecycle: "build_time_evidence_writeback_only",
    canAffectPack: false,
    requiresHumanReview: true,
    forbiddenActions: [
      "不得把补证据建议直接当成正式知识事实。",
      "不得把补证据结果直接改成正式 Pack 规则。",
      "不得绕过人工审批直接发布。"
    ],
    boundaryAnswers: {
      ...buildBoundaryAnswers(),
      writebackRole: "当前对象只把证据补充结果回写成 DKB 候选任务，不代表正式知识入库完成。",
      humanReview: "所有回写项都必须保持人工复核，不得自动影响正式 Pack。"
    }
  };
}

function buildDkbEvidenceWriteback({
  knowledgeBase = null,
  semanticGrading = null,
  evidenceTaskResult = null,
  batchId = null,
  registryRoot = null,
  outputDir = null,
  generatedAt = new Date().toISOString()
} = {}) {
  if (!knowledgeBase || knowledgeBase.schemaVersion !== "tad_os_dkb_business_knowledge_base_v1") {
    throw new Error("buildDkbEvidenceWriteback 需要有效的 tad_os_dkb_business_knowledge_base_v1 输入。");
  }
  if (!semanticGrading || semanticGrading.schemaVersion !== "pde_semantic_grading_v1") {
    throw new Error("buildDkbEvidenceWriteback 需要有效的 pde_semantic_grading_v1 输入。");
  }

  const evidenceTask = normalizeEvidenceTaskResult(evidenceTaskResult);
  evidenceTask.verificationSteps = buildDerivedVerificationSteps(evidenceTask);
  const knowledgeScope = buildKnowledgeScope(knowledgeBase);
  const writebackItems = [
    ...buildGapWritebackItems({
      evidenceTask,
      semanticGrading,
      knowledgeScope
    }),
    ...buildRecommendedSourceItems({
      evidenceTask,
      knowledgeScope
    }),
    ...buildVerificationTaskItems({
      evidenceTask,
      knowledgeScope
    }),
    ...buildWritebackPlanItems({
      evidenceTask,
      knowledgeScope
    })
  ];

  if (evidenceTask.recommendedSources.length > 0 || evidenceTask.dkbWritebackPlan.length > 0) {
    writebackItems.push(buildSourceIntakeItem({
      evidenceTask,
      knowledgeScope
    }));
  }

  const artifactBatchId = normalizeText(batchId) || `evidence_writeback_${sha256(`${generatedAt}\n${knowledgeScope.sourceSetId || "source_set"}`).slice(0, 12)}`;
  const candidateTaskQueue = buildCandidateTaskQueue({
    knowledgeBase,
    semanticGrading
  });
  const writebackSummary = {
    itemCount: writebackItems.length,
    evidenceGapCount: evidenceTask.evidenceGaps.length,
    recommendedSourceCount: evidenceTask.recommendedSources.length,
    verificationStepCount: evidenceTask.verificationSteps.length,
    dkbWritebackPlanCount: evidenceTask.dkbWritebackPlan.length,
    majorUncertaintyCount: evidenceTask.majorUncertainties.length,
    candidateTaskQueueCount: candidateTaskQueue.queueSummary.totalItemCount,
    publicResearchQueueCount: candidateTaskQueue.queueSummary.publicResearchItemCount
  };
  const artifact = {
    schemaVersion: "tad_os_dkb_evidence_writeback_v1",
    generatedBy: "Kepler",
    generatedAt,
    lifecycle: "build_time",
    ownerLayer: "DKB",
    batchId: artifactBatchId,
    knowledgeScope,
    sourceEvidenceTask: {
      evidenceSummary: evidenceTask.evidenceSummary || null,
      evidenceGaps: evidenceTask.evidenceGaps,
      recommendedSources: evidenceTask.recommendedSources,
      verificationSteps: evidenceTask.verificationSteps,
      dkbWritebackPlan: evidenceTask.dkbWritebackPlan,
      majorUncertainties: evidenceTask.majorUncertainties
    },
    candidateTaskQueueSummary: candidateTaskQueue.queueSummary,
    candidateTaskQueue: candidateTaskQueue.queueItems,
    candidateSalvageShortlistSummary: candidateTaskQueue.salvageShortlistSummary || null,
    writebackSummary,
    writebackItems,
    safetyBoundary: buildSafetyBoundary(),
    diagnostics: {
      registryRoot: registryRoot ? path.resolve(registryRoot) : null,
      runtimeTouched: false
    }
  };

  let registry = null;
  if (registryRoot) {
    const previousRegistry = loadEvidenceWritebackRegistry(registryRoot);
    registry = buildEvidenceWritebackRegistry(previousRegistry, artifact);
    writeJsonFile(
      path.join(path.resolve(registryRoot), EVIDENCE_WRITEBACK_REGISTRY_FILE_NAME),
      registry
    );
  }

  if (outputDir) {
    writeJsonFile(path.join(path.resolve(outputDir), "dkb-evidence-writeback.json"), artifact);
  }

  return {
    evidenceWriteback: artifact,
    registry,
    writebackSummary
  };
}

module.exports = {
  EVIDENCE_WRITEBACK_REGISTRY_FILE_NAME,
  buildDkbEvidenceWriteback
};
