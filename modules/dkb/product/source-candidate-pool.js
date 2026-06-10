"use strict";

const path = require("node:path");

const { sha256 } = require("../normalization/markdown-frontmatter");
const { buildBoundaryAnswers } = require("./pack-prd-drafter");
const { writeJsonFile } = require("../registry/persistence");
const {
  buildCandidateConfidenceProfile,
  buildEvidenceWeightProfile,
  buildCandidateReviewProfile,
  buildSourceAuthorityProfile,
  selectWeightedReviewItems,
  summarizeScoreList
} = require("./scoring");

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeId(value, fallback = "candidate") {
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

function isMarkdownTableRow(line = "") {
  return /^\s*\|.*\|\s*$/u.test(normalizeText(line));
}

function parseMarkdownTableCells(line = "") {
  return normalizeText(line)
    .replace(/^\|/u, "")
    .replace(/\|$/u, "")
    .split("|")
    .map((item) => normalizeText(item))
    .filter(Boolean);
}

function isMarkdownTableSeparatorRow(line = "") {
  const cells = parseMarkdownTableCells(line);
  return cells.length > 0
    && cells.every((cell) => /^:?-{2,}:?$/u.test(cell.replace(/\s+/gu, "")));
}

function looksLikeMarkdownTableHeader(line = "", nextLine = "") {
  return isMarkdownTableRow(line) && isMarkdownTableSeparatorRow(nextLine);
}

function normalizeMarkdownTableRowStatement(line = "") {
  const cells = parseMarkdownTableCells(line);
  if (cells.length === 0) {
    return "";
  }
  if (cells.length === 1) {
    return cells[0];
  }
  const [subject, ...details] = cells;
  return [subject, details.join("；")]
    .filter(Boolean)
    .join("：")
    .replace(/\s+/gu, " ")
    .trim();
}

function compactObject(value = {}) {
  return Object.fromEntries(
    Object.entries(value || {}).filter(([, item]) => item !== null && item !== undefined)
  );
}

function countPatternMatches(text, pattern) {
  const normalized = normalizeText(text);
  if (!normalized || !(pattern instanceof RegExp)) {
    return 0;
  }
  const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
  return Array.from(normalized.matchAll(new RegExp(pattern.source, flags))).length;
}

function splitStatements(text) {
  const lines = normalizeText(text)
    .split(/[\n\r]+/u)
    .map((item) => normalizeText(item))
    .filter(Boolean);
  const statements = [];
  let index = 0;

  const pushPlainTextStatements = (value) => {
    for (const item of normalizeText(value).split(/(?<=[。！？!?；;])/u)) {
      const normalized = normalizeText(item);
      if (normalized.length >= 8) {
        statements.push(normalized);
      }
    }
  };

  while (index < lines.length) {
    const line = lines[index];
    const nextLine = lines[index + 1] || "";

    if (looksLikeMarkdownTableHeader(line, nextLine)) {
      index += 2;
      while (index < lines.length && isMarkdownTableRow(lines[index])) {
        const tableLine = lines[index];
        if (!isMarkdownTableSeparatorRow(tableLine)) {
          const statement = normalizeMarkdownTableRowStatement(tableLine);
          if (statement.length >= 8) {
            statements.push(statement);
          }
        }
        index += 1;
      }
      continue;
    }

    if (isMarkdownTableRow(line)) {
      if (!isMarkdownTableSeparatorRow(line)) {
        const statement = normalizeMarkdownTableRowStatement(line);
        if (statement.length >= 8) {
          statements.push(statement);
        }
      }
      index += 1;
      continue;
    }

    pushPlainTextStatements(line);
    index += 1;
  }

  return statements;
}

function normalizeKnowledgeObjectLabel(value) {
  let text = normalizeText(value)
    .replace(/[“”"'`()【】\[\]{}<>]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
  if (!text) {
    return "";
  }

  const removablePrefixes = [
    "应当",
    "应该",
    "必须",
    "需要",
    "需",
    "要",
    "请",
    "先",
    "再",
    "并",
    "并且",
    "同时",
    "负责",
    "用于",
    "通过",
    "把",
    "将",
    "对",
    "向",
    "由",
    "按",
    "根据",
    "基于",
    "为了"
  ];
  const removableActions = [
    "建立",
    "整理",
    "确认",
    "保留",
    "补充",
    "维护",
    "形成",
    "同步",
    "接入",
    "导入",
    "输出",
    "生成",
    "处理",
    "推进",
    "编译",
    "发布",
    "复核",
    "审查",
    "核对",
    "澄清",
    "绑定",
    "记录",
    "跟踪",
    "追溯",
    "汇总",
    "拆解",
    "分析",
    "定义",
    "约束",
    "匹配",
    "校验",
    "对比",
    "创建",
    "提供",
    "管理",
    "执行",
    "编排",
    "通知",
    "登记",
    "说明",
    "起草"
  ];

  let changed = true;
  while (changed) {
    changed = false;
    for (const prefix of [...removablePrefixes, ...removableActions]) {
      if (text.startsWith(prefix) && text.length > prefix.length + 1) {
        text = text.slice(prefix.length).trim();
        changed = true;
      }
    }
  }

  return text
    .replace(/^(?:把|将|对|向)\s*/u, "")
    .replace(/[，。；;：:]+$/u, "")
    .trim();
}

function inferKnowledgeObjectType(label, statement = "") {
  const combined = `${normalizeText(label)} ${normalizeText(statement)}`.toLowerCase();
  if (/(用户|客户|家长|老师|学生|管理员|审核人|审批人|业务方|合作商|供应商|团队|部门|角色|agent)/u.test(combined)) {
    return "actor";
  }
  if (/(系统|平台|服务|接口|api|sdk|cli|数据库|知识库|harness|agent|cms|crm|webhook)/u.test(combined)) {
    return "system";
  }
  if (/(流程|审批|复核|验收|同步|接入|导入|编译|发布|审查|检索|分派|处理|回写|构建|生成|维护|通知|记录|登记|追踪)/u.test(combined)) {
    return "process";
  }
  if (/(文档|清单|报告|模板|表单|合同|配置|包|蓝图|bundle|descriptor|registry|profile|schema|资料|记录表|台账|稿|说明)/u.test(combined)) {
    return "artifact";
  }
  if (/(范围|边界|条件|约束|规则|标准|办法|指南|要求|限制|口径|定义|红线|原则)/u.test(combined)) {
    return "policy";
  }
  return "concept";
}

function collectKnowledgeObjectSeeds(statement = "", titlePath = []) {
  const normalizedStatement = normalizeText(statement);
  if (!normalizedStatement) {
    return [];
  }

  const seeds = [];
  const seen = new Set();
  const typedPatterns = [
    {
      objectType: "system",
      regex: /([A-Za-z0-9_\-\u4e00-\u9fff]{2,40}(?:系统|平台|服务|接口|API|SDK|CLI|数据库|知识库|harness|agent))/gu
    },
    {
      objectType: "artifact",
      regex: /([A-Za-z0-9_\-\u4e00-\u9fff]{2,40}(?:文档|清单|报告|模板|表单|合同|配置|记录表|台账|资料|蓝图|包))/gu
    },
    {
      objectType: "process",
      regex: /([A-Za-z0-9_\-\u4e00-\u9fff]{2,40}(?:流程|审批|复核|验收|同步|接入|导入|编译|发布|审查|分派|回写|构建|生成|维护|通知|追踪))/gu
    },
    {
      objectType: "policy",
      regex: /([A-Za-z0-9_\-\u4e00-\u9fff]{2,40}(?:边界|范围|条件|约束|规则|标准|办法|指南|要求|口径|定义|原则))/gu
    }
  ];

  const pushSeed = (objectType, rawLabel) => {
    const label = normalizeKnowledgeObjectLabel(rawLabel);
    if (!label || label.length < 2 || label.length > 48) {
      return;
    }
    const key = `${objectType}::${normalizeId(label, "object")}`;
    if (seen.has(key)) {
      return;
    }
    seen.add(key);
    seeds.push({
      objectType,
      label
    });
  };

  for (const { objectType, regex } of typedPatterns) {
    for (const match of normalizedStatement.matchAll(regex)) {
      pushSeed(objectType, match[1]);
    }
  }

  const segmentSource = normalizeKnowledgeObjectLabel(normalizedStatement);
  const segments = segmentSource
    .split(/[、,，；;]+|(?:以及|及|和|与|并且|并|还有)/u)
    .map((item) => normalizeKnowledgeObjectLabel(item))
    .filter((item) => item.length >= 2 && item.length <= 40);

  for (const segment of segments) {
    pushSeed(inferKnowledgeObjectType(segment, normalizedStatement), segment);
  }

  for (const title of Array.isArray(titlePath) ? titlePath : []) {
    const normalizedTitle = normalizeKnowledgeObjectLabel(title);
    if (normalizedTitle.length >= 2 && normalizedTitle.length <= 40) {
      pushSeed(inferKnowledgeObjectType(normalizedTitle, normalizedStatement), normalizedTitle);
    }
  }

  return seeds.slice(0, 8);
}

function buildKnowledgeObjectCollections(knowledgeChunks = [], candidates = [], sourceRegistry = null, sourceDocumentMap = null) {
  const candidateMapByChunkId = new Map();
  for (const candidate of candidates || []) {
    const chunkId = normalizeText(candidate.chunkId);
    if (!chunkId) {
      continue;
    }
    const list = candidateMapByChunkId.get(chunkId) || [];
    list.push(candidate);
    candidateMapByChunkId.set(chunkId, list);
  }

  const collections = {
    actor: [],
    system: [],
    process: [],
    artifact: [],
    policy: [],
    concept: []
  };
  const objectAggregateMap = new Map();
  const candidateObjectRefsById = new Map();

  for (const chunk of knowledgeChunks || []) {
    const statements = splitStatements(chunk.text || chunk.summary || "");
    const sourceRef = buildSourceRef(chunk, sourceRegistry, sourceDocumentMap);
    const chunkCandidates = candidateMapByChunkId.get(normalizeText(chunk.chunkId)) || [];
    for (const statement of statements) {
      const statementKey = normalizeText(shortenText(statement, 200));
      const relatedCandidates = chunkCandidates.filter((candidate) => normalizeText(candidate.statement) === statementKey);
      const relatedCandidateIds = unique(relatedCandidates.map((candidate) => candidate.candidateId));
      const relatedCandidateTypes = unique(relatedCandidates.map((candidate) => candidate.candidateType));
      const evidenceIds = unique(relatedCandidates.flatMap((candidate) => candidate.evidenceIds || []).filter(Boolean));
      const seeds = collectKnowledgeObjectSeeds(statement, chunk.titlePath || []);

      for (const seed of seeds) {
        const objectKey = `${seed.objectType}::${normalizeId(seed.label, "knowledge_object")}`;
        const current = objectAggregateMap.get(objectKey) || {
          objectId: `obj_${sha256(`${seed.objectType}\n${seed.label}`).slice(0, 18)}`,
          objectType: seed.objectType,
          label: seed.label,
          semanticHandle: normalizeId(seed.label, "knowledge_object"),
          relatedCandidateIds: new Set(),
          relatedCandidateTypes: new Set(),
          sourceIds: new Set(),
          chunkIds: new Set(),
          evidenceIds: new Set(),
          sourceRefs: [],
          supportingStatements: [],
          mentionCount: 0,
          sourceAuthorityScore: sourceRef.sourceAuthorityScore,
          sourceAuthorityTier: sourceRef.sourceAuthorityTier || null
        };

        current.mentionCount += 1;
        current.sourceIds.add(chunk.sourceId);
        current.chunkIds.add(chunk.chunkId);
        for (const candidateId of relatedCandidateIds) {
          current.relatedCandidateIds.add(candidateId);
          const refs = candidateObjectRefsById.get(candidateId) || [];
          refs.push({
            objectId: current.objectId,
            objectType: current.objectType,
            label: current.label
          });
          candidateObjectRefsById.set(candidateId, refs);
        }
        for (const candidateType of relatedCandidateTypes) {
          current.relatedCandidateTypes.add(candidateType);
        }
        for (const evidenceId of evidenceIds) {
          current.evidenceIds.add(evidenceId);
        }
        current.sourceAuthorityScore = Math.max(Number(current.sourceAuthorityScore || 0), Number(sourceRef.sourceAuthorityScore || 0));
        if (!current.sourceAuthorityTier || Number(sourceRef.sourceAuthorityScore || 0) >= Number(current.sourceAuthorityScore || 0)) {
          current.sourceAuthorityTier = sourceRef.sourceAuthorityTier || current.sourceAuthorityTier;
        }
        current.sourceRefs.push(sourceRef);
        current.supportingStatements.push(shortenText(statement, 120));
        objectAggregateMap.set(objectKey, current);
      }
    }
  }

  for (const aggregate of objectAggregateMap.values()) {
    const normalizedObject = compactObject({
      objectId: aggregate.objectId,
      objectType: aggregate.objectType,
      label: aggregate.label,
      semanticHandle: aggregate.semanticHandle,
      mentionCount: aggregate.mentionCount,
      sourceAuthorityScore: Number(aggregate.sourceAuthorityScore || 0),
      sourceAuthorityTier: aggregate.sourceAuthorityTier || null,
      sourceIdCount: aggregate.sourceIds.size,
      chunkIdCount: aggregate.chunkIds.size,
      relatedCandidateCount: aggregate.relatedCandidateIds.size,
      relatedCandidateTypes: unique(Array.from(aggregate.relatedCandidateTypes)),
      relatedCandidateIds: unique(Array.from(aggregate.relatedCandidateIds)),
      evidenceIds: unique(Array.from(aggregate.evidenceIds)),
      supportingStatements: unique(aggregate.supportingStatements).slice(0, 4),
      sourceRefs: unique(
        aggregate.sourceRefs.map((item) => JSON.stringify(item))
      ).map((item) => JSON.parse(item)).slice(0, 4),
      canAffectPack: false,
      requiresHumanReview: true
    });
    collections[aggregate.objectType].push(normalizedObject);
  }

  for (const key of Object.keys(collections)) {
    collections[key].sort((left, right) => {
      const mentionDelta = Number(right.mentionCount || 0) - Number(left.mentionCount || 0);
      if (mentionDelta !== 0) {
        return mentionDelta;
      }
      return Number(right.sourceAuthorityScore || 0) - Number(left.sourceAuthorityScore || 0);
    });
  }

  const knowledgeObjectSummary = {
    totalObjects: Object.values(collections).reduce((count, items) => count + items.length, 0),
    typeDistribution: Object.fromEntries(
      Object.entries(collections).map(([key, items]) => [key, items.length])
    ),
    linkedCandidateCount: candidateObjectRefsById.size
  };

  for (const [candidateId, refs] of candidateObjectRefsById.entries()) {
    const deduped = [];
    const seen = new Set();
    for (const ref of refs) {
      const key = `${ref.objectType}::${ref.label}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      deduped.push(ref);
    }
    candidateObjectRefsById.set(candidateId, deduped.slice(0, 6));
  }

  return {
    knowledgeObjectCollections: collections,
    knowledgeObjectSummary,
    candidateObjectRefsById
  };
}

function inferTrustLevel(authorityLevel) {
  if (authorityLevel === "A") {
    return "high";
  }
  if (authorityLevel === "B") {
    return "medium";
  }
  return "low";
}

function buildSourceDocumentMap(sourceDocuments = []) {
  return new Map(
    (sourceDocuments || [])
      .filter((item) => normalizeText(item?.sourceId))
      .map((item) => [item.sourceId, item])
  );
}

function buildSourceRef(chunk = {}, sourceRegistry = null, sourceDocumentMap = null) {
  const sourceDocument = sourceDocumentMap?.get?.(chunk.sourceId) || null;
  const authorityProfile = sourceDocument
    ? buildSourceAuthorityProfile(sourceDocument)
    : buildSourceAuthorityProfile({
      authorityLevel: chunk.authorityLevel || "C",
      sourceType: chunk.metadata?.sourceType || null,
      title: chunk.title || null,
      relativePath: chunk.sourceRef?.relativePath || null,
      originPath: chunk.sourceRef?.originPath || null,
      metadata: chunk.metadata || {}
    });
  return {
    sourceId: chunk.sourceId,
    chunkId: chunk.chunkId,
    originPath: chunk.sourceRef?.originPath || null,
    relativePath: chunk.sourceRef?.relativePath || null,
    titlePath: chunk.titlePath || [],
    authorityLevel: chunk.authorityLevel || "C",
    sourceAuthorityScore: authorityProfile.sourceAuthorityScore,
    sourceAuthorityBand: authorityProfile.sourceAuthorityBand,
    sourceAuthorityTier: authorityProfile.sourceAuthorityTier,
    sourceAuthoritySignals: authorityProfile.sourceAuthoritySignals,
    authorityScoreInputs: authorityProfile.authorityScoreInputs,
    sourceRegistryRef: sourceRegistry?.bySourceId?.[chunk.sourceId] || null
  };
}

function buildSourceDocuments(sourceDocuments = [], sourceRegistry = null) {
  return (sourceDocuments || []).map((document) => {
    const authorityProfile = buildSourceAuthorityProfile(document);
    return {
    sourceId: document.sourceId,
    title: document.title,
    sourceType: document.sourceType,
    authorityLevel: authorityProfile.authorityLevel,
    sourceAuthorityScore: authorityProfile.sourceAuthorityScore,
    sourceAuthorityBand: authorityProfile.sourceAuthorityBand,
    sourceAuthorityTier: authorityProfile.sourceAuthorityTier,
    sourceAuthoritySignals: authorityProfile.sourceAuthoritySignals,
    originPath: document.originPath,
    relativePath: document.relativePath,
    checksum: document.checksum,
    tags: document.tags || [],
    ingestedAt: document.ingestedAt || null,
    frontmatter: document.frontmatter || {},
    metadata: document.metadata || {},
    rawTextPreview: shortenText(document.rawText || "", 600),
    sourceRegistryRef: sourceRegistry?.bySourceId?.[document.sourceId] || null
  };
  });
}

function buildChunkSummaries(chunks = [], sourceRegistry = null, sourceDocumentMap = null) {
  return (chunks || []).map((chunk) => {
    const sourceRef = buildSourceRef(chunk, sourceRegistry, sourceDocumentMap);
    return {
    chunkId: chunk.chunkId,
    sourceId: chunk.sourceId,
    title: chunk.title,
    titlePath: chunk.titlePath || [],
    chunkType: chunk.chunkType || "knowledge",
    authorityLevel: chunk.authorityLevel || "C",
    sourceAuthorityScore: sourceRef.sourceAuthorityScore,
    sourceAuthorityTier: sourceRef.sourceAuthorityTier,
    summary: shortenText(chunk.summary || chunk.text || "", 180),
    tags: chunk.tags || [],
    sourceRef
  };
  });
}

function buildEvidenceRefs(chunks = [], sourceRegistry = null, sourceDocumentMap = null) {
  return (chunks || []).map((chunk) => {
    const sourceRef = buildSourceRef(chunk, sourceRegistry, sourceDocumentMap);
    return {
    evidenceId: `ev_${sha256(`${chunk.chunkId}\n${chunk.sourceId}\n${chunk.summary || chunk.text || ""}`).slice(0, 18)}`,
    sourceId: chunk.sourceId,
    chunkId: chunk.chunkId,
    title: chunk.title || null,
    titlePath: chunk.titlePath || [],
    excerpt: shortenText(chunk.summary || chunk.text || "", 180),
    authorityLevel: chunk.authorityLevel || "C",
    sourceAuthorityScore: sourceRef.sourceAuthorityScore,
    sourceType: chunk.metadata?.sourceType || null,
    sourceRefs: [sourceRef]
  };
  });
}

function buildSourceSummary(sourceDocuments = [], chunks = [], sourceOptions = {}) {
  const sourceTypes = {};
  const authorityLevels = {};
  const authorityScores = [];

  for (const document of sourceDocuments || []) {
    sourceTypes[document.sourceType] = (sourceTypes[document.sourceType] || 0) + 1;
    authorityLevels[document.authorityLevel] = (authorityLevels[document.authorityLevel] || 0) + 1;
    authorityScores.push(document.sourceAuthorityScore);
  }

  return {
    sourceCount: sourceDocuments.length,
    chunkCount: chunks.length,
    sourceTypeDistribution: sourceTypes,
    authorityLevelDistribution: authorityLevels,
    sourceTypes: unique(sourceDocuments.map((item) => item.sourceType)),
    authorityLevels: unique(sourceDocuments.map((item) => item.authorityLevel)),
    authorityScoreSummary: summarizeScoreList(authorityScores),
    projectId: sourceOptions.projectId || null,
    intakePurpose: sourceOptions.intakePurpose || null
  };
}

function isConstraintStatement(statement) {
  return /不得|禁止|不允许|不可|不能|仅限|除非|红线|must not/iu.test(statement);
}

function isRuleStatement(statement) {
  return /应当|应该|必须|要求|规则|规范|标准|policy|准则/iu.test(statement);
}

function isActionStatement(statement) {
  return /需要|应先|准备|形成|提交|整理|确认|检查|补充|建立|接入|上线前|输出|执行|处理|推进|完成|更新|纳入|覆盖|调整/iu.test(statement);
}

function isRejectedForPackStatement(statement) {
  return /直接.*(?:进入|写入|生成).*(?:Pack|主链|运行期)|上线后立即生效|请求期编排器|运行期主链模块/iu.test(statement);
}

function normalizeScopeFragment(value = "") {
  return normalizeText(value)
    .toLowerCase()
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

function buildCandidateStructure(statement = "", knowledgeObjectRefs = []) {
  const normalizedStatement = normalizeText(statement);
  const actionKey = extractActionKey(normalizedStatement);
  const polarity = extractPolarity(normalizedStatement);
  const scopeSegments = extractScopeSegments(normalizedStatement);
  const subjectSegments = extractSubjectSegments(normalizedStatement);
  const knowledgeTypes = unique(
    (Array.isArray(knowledgeObjectRefs) ? knowledgeObjectRefs : [])
      .map((item) => normalizeText(item?.objectType))
      .filter(Boolean)
  );
  const objectTokens = extractObjectTokens(normalizedStatement, actionKey);
  const structuralTokens = unique([
    ...subjectSegments.map((item) => normalizeScopeFragment(item)),
    normalizeScopeFragment(actionKey),
    ...objectTokens.map((item) => normalizeScopeFragment(item))
  ].filter(Boolean));
  const scopeTokens = unique(scopeSegments.map((item) => normalizeScopeFragment(item)).filter(Boolean));
  const hasExplicitScope = scopeSegments.length > 0;
  const hasTypedKnowledgeContext = knowledgeTypes.some((item) => ["actor", "system", "process", "artifact", "policy"].includes(item));
  const hasStructuredBoundary = hasExplicitScope
    || (
      hasTypedKnowledgeContext
      && subjectSegments.length > 0
      && Boolean(actionKey)
      && objectTokens.length > 0
    );

  return compactObject({
    polarity,
    actionKey: actionKey || null,
    subjectSegments,
    objectTokens,
    scopeSegments,
    scopeTokens,
    structureSignature: structuralTokens.length >= 2 ? structuralTokens.join("|") : null,
    comparisonSignature: unique([
      normalizeScopeFragment(actionKey),
      ...objectTokens.map((item) => normalizeScopeFragment(item))
    ].filter(Boolean)).join("|") || null,
    hasExplicitScope,
    hasStructuredBoundary
  });
}

function isLikelyTitleLikeStatement(statement) {
  const text = normalizeText(statement);
  if (!text) {
    return true;
  }
  const trimmed = text.replace(/^[#>*\-\s]+/u, "").trim();
  if (!trimmed) {
    return true;
  }
  const hasClosingPunctuation = /[。！？!?；;]$/u.test(trimmed);
  const hasVerbSignal = /是|为|包括|包含|具备|采用|支持|提供|位于|拥有|需要|应当|必须|不得|禁止|提交|建立|整理|确认|检查|补充|执行|处理/u.test(trimmed);
  if (/^(?:第?[一二三四五六七八九十\d]+(?:章|节|部分|条)|[（(【\[]?[一二三四五六七八九十\d]+[）)】\].、])/u.test(trimmed)
    && trimmed.length <= 26) {
    return true;
  }
  if (trimmed.length <= 18 && !hasClosingPunctuation && !/[：:]/u.test(trimmed) && !hasVerbSignal) {
    return true;
  }
  return false;
}

function buildCandidateSketch(statement = "") {
  const text = normalizeText(statement);
  const normalized = text.replace(/^[#>*\-\s]+/u, "").trim();
  const constraintSignalCount = countPatternMatches(text, /不得|禁止|不允许|不可|不能|仅限|除非|红线|must not/giu);
  const ruleSignalCount = countPatternMatches(text, /应当|应该|必须|要求|规则|规范|标准|policy|准则/giu);
  const actionSignalCount = countPatternMatches(text, /需要|应先|准备|形成|提交|整理|确认|检查|补充|建立|接入|上线前|输出|执行|处理|推进|保留|同步|复核|核对|登记|记录|追踪|起草|完成|更新|纳入|覆盖|调整/giu);
  const declarativeSignalCount = countPatternMatches(
    text,
    /是|为|包括|包含|具备|采用|支持|提供|位于|拥有|覆盖|用于|由[^，。；,;]+负责|负责方为|归[^，。；,;]+负责|由.+组成|分为/giu
  );
  const scopeSignalCount = countPatternMatches(text, /在|当|针对|面向|适用|仅限|对于|根据|按|如遇|若|如果|前|后|期间/giu);
  const informativeEntityCount = countPatternMatches(text, /系统|平台|服务|接口|流程|资料|文档|清单|合同|配置|规则|标准|客户|用户|部门|团队|角色|模块|权限|数据|证据|来源|chunk|agent|pack|dkb|pde|dpf|crm|api|sdk|cli/giu);
  const numericSignalCount = countPatternMatches(text, /\d+(?:\.\d+)?|[A-Z]{2,}/gu);
  const promotionalSignalCount = countPatternMatches(text, /领先|赋能|生态|一体化|高质量发展|行业标杆|创新驱动|愿景|价值创造|助力|深耕|全链路|全方位|卓越/u);
  const sequenceSignalCount = countPatternMatches(text, /先|再|然后|随后|最终|并|并且|同时/giu);
  const titleLike = isLikelyTitleLikeStatement(text);
  const promotionalLike = promotionalSignalCount > 0 && declarativeSignalCount <= 1 && constraintSignalCount === 0 && ruleSignalCount === 0;
  const structuredDetail = /[：:；;]/u.test(text) || informativeEntityCount > 0 || numericSignalCount > 0;
  const closedSentence = /[。！？!?；;]$/u.test(text);

  const constraintScore = Math.min(
    0.96,
    constraintSignalCount * 0.66
      + scopeSignalCount * 0.08
      + (closedSentence ? 0.05 : 0)
      + (structuredDetail ? 0.04 : 0)
      - (promotionalLike ? 0.08 : 0)
      - (titleLike ? 0.18 : 0)
  );
  const ruleScore = Math.min(
    0.94,
    ruleSignalCount * 0.56
      + Math.min(actionSignalCount, 2) * 0.08
      + scopeSignalCount * 0.06
      + (closedSentence ? 0.05 : 0)
      + (structuredDetail ? 0.04 : 0)
      - (promotionalLike ? 0.08 : 0)
      - (titleLike ? 0.14 : 0)
  );
  const actionScore = Math.min(
    0.94,
    Math.min(actionSignalCount, 3) * 0.24
      + Math.min(sequenceSignalCount, 2) * 0.08
      + scopeSignalCount * 0.04
      + (structuredDetail ? 0.05 : 0)
      - (promotionalLike ? 0.08 : 0)
      - (titleLike ? 0.12 : 0)
  );
  const factScore = Math.min(
    0.94,
    Math.min(declarativeSignalCount, 2) * 0.28
      + Math.min(informativeEntityCount, 3) * 0.08
      + Math.min(numericSignalCount, 2) * 0.05
      + (structuredDetail ? 0.1 : 0)
      + (closedSentence ? 0.06 : 0)
      + (normalized.length >= 14 && normalized.length <= 160 ? 0.12 : 0.04)
      - Math.min(ruleSignalCount, 2) * 0.12
      - Math.min(constraintSignalCount, 1) * 0.16
      - Math.min(actionSignalCount, 2) * 0.1
      - (promotionalLike ? 0.26 : 0)
      - (titleLike ? 0.24 : 0)
  );

  const types = [];
  if (constraintScore >= 0.62) {
    types.push("constraint");
  }
  if (ruleScore >= 0.6) {
    types.push("rule");
  }
  if (actionScore >= 0.58) {
    types.push("action_point");
  }
  if (
    factScore >= 0.56
    && constraintScore < 0.56
    && ruleScore < 0.56
    && actionScore < 0.58
    && !promotionalLike
    && !titleLike
  ) {
    types.push("fact");
  }

  return {
    types,
    typeScores: {
      fact: Number(factScore.toFixed(4)),
      rule: Number(ruleScore.toFixed(4)),
      action_point: Number(actionScore.toFixed(4)),
      constraint: Number(constraintScore.toFixed(4))
    },
    statementSignals: {
      titleLike,
      promotionalLike,
      structuredDetail,
      closedSentence,
      scopeSignalCount,
      declarativeSignalCount,
      informativeEntityCount,
      actionSignalCount,
      ruleSignalCount,
      constraintSignalCount
    }
  };
}

function deriveCandidateStatus(candidateType, authorityLevel, statement) {
  const text = normalizeText(statement);
  if (isRejectedForPackStatement(text)) {
    return "rejected_for_pack";
  }
  if (text.length < 12) {
    return "insufficient_evidence";
  }
  if (candidateType === "fact") {
    if (authorityLevel === "A") {
      return "source_observed";
    }
    if (authorityLevel === "B") {
      return "candidate_only";
    }
    return "review_required";
  }
  if (authorityLevel === "A") {
    return "candidate_only";
  }
  return "review_required";
}

function deriveRecommendedDestination(candidateType, status) {
  if (status === "rejected_for_pack") {
    return "ignore";
  }
  if (status === "insufficient_evidence" || status === "conflict_possible") {
    return "human_review";
  }
  if (candidateType === "fact") {
    return "pde_candidate_fact";
  }
  if (candidateType === "rule") {
    return "pde_candidate_rule";
  }
  if (candidateType === "constraint") {
    return "pde_candidate_constraint";
  }
  return "pde_candidate_action_point";
}

function buildReviewReason(candidateType, status, authorityLevel) {
  if (status === "rejected_for_pack") {
    return "该候选包含直接写入 Pack 或运行期的表达，只能留在人工复核队列。";
  }
  if (status === "insufficient_evidence") {
    return "该候选证据不足，当前只能作为待补证据项。";
  }
  if (status === "conflict_possible") {
    return "该候选与其他候选存在潜在冲突，需要人工裁定。";
  }
  if (candidateType === "fact" && authorityLevel === "A") {
    return "该候选来自高权威来源，可作为 PDE 的事实候选预览，但仍需人工复核。";
  }
  if (candidateType === "constraint") {
    return "该候选可能成为限制条件，但不能直接转成正式 Pack 约束。";
  }
  if (candidateType === "rule") {
    return "该候选可能成为规则输入，但需要 PDE 进一步分级并经人工确认。";
  }
  if (candidateType === "action_point") {
    return "该候选可能成为动作点输入，但需要人工确认适用边界。";
  }
  return "该候选只进入建包期候选池，不会直接影响正式 Pack。";
}

function buildCandidate({
  candidateType,
  statement,
  chunk,
  evidenceId,
  sourceRegistry,
  sourceDocumentMap,
  statementSignals = null,
  candidateSketchScore = null
}) {
  const status = deriveCandidateStatus(candidateType, chunk.authorityLevel || "C", statement);
  const recommendedDestination = deriveRecommendedDestination(candidateType, status);
  const sourceRef = buildSourceRef(chunk, sourceRegistry, sourceDocumentMap);
  const confidenceProfile = buildCandidateConfidenceProfile({
    candidateType,
    statement,
    authorityLevel: chunk.authorityLevel || "C",
    sourceAuthorityScore: sourceRef.sourceAuthorityScore,
    evidenceRefCount: evidenceId ? 1 : 0,
    sourceRefCount: 1,
    status,
    statementSignals,
    candidateSketchScore
  });
  const reviewProfile = buildCandidateReviewProfile({
    candidateType,
    statement,
    authorityLevel: chunk.authorityLevel || "C",
    sourceAuthorityScore: sourceRef.sourceAuthorityScore,
    confidenceScore: confidenceProfile.confidenceScore,
    status,
    statementSignals
  });
  const evidenceWeightProfile = buildEvidenceWeightProfile({
    sourceAuthorityScore: sourceRef.sourceAuthorityScore,
    confidenceScore: confidenceProfile.confidenceScore,
    reviewPriorityScore: reviewProfile.reviewPriorityScore
  });
  const trustLevel = confidenceProfile.confidenceBand === "high"
    ? "high"
    : confidenceProfile.confidenceBand === "medium"
      ? "medium"
      : "low";

  return {
    candidateId: `cand_${sha256(`${candidateType}\n${chunk.chunkId}\n${statement}`).slice(0, 18)}`,
    candidateType,
    label: shortenText(statement, 48),
    statement: shortenText(statement, 200),
    trustLevel,
    status,
    recommendedDestination,
    canEnterPde: !["insufficient_evidence", "rejected_for_pack"].includes(status),
    requiresHumanReview: true,
    canAffectPack: false,
    sourceId: chunk.sourceId,
    chunkId: chunk.chunkId,
    sourceType: chunk.metadata?.sourceType || null,
    authorityLevel: chunk.authorityLevel || "C",
    sourceAuthorityScore: sourceRef.sourceAuthorityScore,
    sourceAuthorityTier: sourceRef.sourceAuthorityTier,
    confidenceScore: confidenceProfile.confidenceScore,
    confidenceBand: confidenceProfile.confidenceBand,
    reviewPriorityScore: reviewProfile.reviewPriorityScore,
    reviewPriorityBand: reviewProfile.reviewPriorityBand,
    evidenceWeightScore: evidenceWeightProfile.evidenceWeightScore,
    evidenceWeightBand: evidenceWeightProfile.evidenceWeightBand,
    reviewRoutingHint: evidenceWeightProfile.reviewRoutingHint,
    evidenceWeightInputs: evidenceWeightProfile.evidenceWeightInputs,
    evidenceIds: [evidenceId],
    sourceRefs: [sourceRef],
    candidateStructure: null,
    reviewReason: buildReviewReason(candidateType, status, chunk.authorityLevel || "C")
  };
}

function collectChunkCandidates(chunk, evidenceId, sourceRegistry, sourceDocumentMap) {
  const statements = splitStatements(chunk.text || chunk.summary || "");
  const candidates = [];
  const seen = new Set();

  for (const statement of statements) {
    const sketch = buildCandidateSketch(statement);
    const types = unique(sketch.types);

    for (const candidateType of types) {
      const dedupeKey = `${candidateType}::${statement}`;
      if (seen.has(dedupeKey)) {
        continue;
      }
      seen.add(dedupeKey);
      candidates.push(buildCandidate({
        candidateType,
        statement,
        chunk,
        evidenceId,
        sourceRegistry,
        sourceDocumentMap,
        statementSignals: sketch.statementSignals,
        candidateSketchScore: sketch.typeScores?.[candidateType] ?? null
      }));
    }
  }

  return candidates;
}

function deriveConflictCore(statement) {
  return normalizeText(statement)
    .toLowerCase()
    .replace(/不得|禁止|不允许|不可|不能|应当|应该|必须|需要|要求|规则|规范|标准|仅限|除非/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, "")
    .trim();
}

function applyConflictHints(candidateMap) {
  const byCore = new Map();
  const conflictHints = [];

  for (const candidate of candidateMap.values()) {
    if (!["rule", "constraint"].includes(candidate.candidateType)) {
      continue;
    }
    const core = deriveConflictCore(candidate.statement);
    if (core.length < 6) {
      continue;
    }
    const list = byCore.get(core) || [];
    list.push(candidate);
    byCore.set(core, list);
  }

  for (const [core, items] of byCore.entries()) {
    const hasRule = items.some((item) => item.candidateType === "rule");
    const hasConstraint = items.some((item) => item.candidateType === "constraint");
    if (!hasRule || !hasConstraint) {
      continue;
    }
    const candidateIds = unique(items.map((item) => item.candidateId));
    for (const item of items) {
      if (item.status !== "rejected_for_pack") {
        item.status = "conflict_possible";
        item.recommendedDestination = "human_review";
        item.canEnterPde = true;
        item.reviewReason = "该候选与其他候选存在规则/限制条件冲突，需要人工裁定后再进入 PDE。";
      }
    }
    conflictHints.push({
      hintId: `conflict_${sha256(`${core}\n${candidateIds.join(",")}`).slice(0, 16)}`,
      candidateIds,
      reason: "同一主题下同时出现规则候选和限制候选，存在潜在冲突。",
      status: "conflict_possible"
    });
  }

  return conflictHints;
}

function buildReviewRequiredItems(candidates = []) {
  const weightedSelection = selectWeightedReviewItems(
    (candidates || []).map((candidate) => ({
      ...candidate,
      reviewItemId: `review_${candidate.candidateId}`,
      mustReview: ["rejected_for_pack", "conflict_possible", "insufficient_evidence"].includes(candidate.status)
        || candidate.reviewRoutingHint === "force_review"
    })),
    {
      scoreField: "reviewPriorityScore",
      targetRatio: 0.58,
      highPriorityThreshold: 0.76,
      baselineThreshold: 0.54
    }
  );

  const selectedIds = new Set(weightedSelection.selectedIds);
  const reviewItems = (candidates || [])
    .filter((candidate) => selectedIds.has(candidate.candidateId))
    .map((candidate) => ({
    reviewItemId: `review_${candidate.candidateId}`,
    candidateId: candidate.candidateId,
    candidateType: candidate.candidateType,
    status: candidate.status,
    confidenceScore: candidate.confidenceScore,
    confidenceBand: candidate.confidenceBand,
    reviewPriorityScore: candidate.reviewPriorityScore,
    reviewPriorityBand: candidate.reviewPriorityBand,
    reason: candidate.reviewReason,
    recommendedDestination: candidate.recommendedDestination,
    owner: "human_review"
  }));

  return {
    items: reviewItems,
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

function buildCandidateSummary(allCandidates = [], evidenceRefs = [], reviewSelectionSummary = null) {
  const byStatus = {};
  const byDestination = {};
  const byType = {
    fact: 0,
    rule: 0,
    action_point: 0,
    constraint: 0
  };
  const confidenceScores = [];
  const reviewPriorityScores = [];
  const evidenceWeightScores = [];
  const reviewRoutingHintDistribution = {};

  for (const candidate of allCandidates) {
    byType[candidate.candidateType] = (byType[candidate.candidateType] || 0) + 1;
    byStatus[candidate.status] = (byStatus[candidate.status] || 0) + 1;
    byDestination[candidate.recommendedDestination] = (byDestination[candidate.recommendedDestination] || 0) + 1;
    confidenceScores.push(candidate.confidenceScore);
    reviewPriorityScores.push(candidate.reviewPriorityScore);
    evidenceWeightScores.push(candidate.evidenceWeightScore);
    if (candidate.reviewRoutingHint) {
      reviewRoutingHintDistribution[candidate.reviewRoutingHint] = (reviewRoutingHintDistribution[candidate.reviewRoutingHint] || 0) + 1;
    }
  }

  return {
    totalCandidates: allCandidates.length,
    candidateFacts: byType.fact || 0,
    candidateRules: byType.rule || 0,
    candidateActionPoints: byType.action_point || 0,
    candidateConstraints: byType.constraint || 0,
    candidateEvidenceRefs: evidenceRefs.length,
    candidateKnowledgeObjectRefs: allCandidates.reduce(
      (count, candidate) => count + (Array.isArray(candidate.knowledgeObjectRefs) ? candidate.knowledgeObjectRefs.length : 0),
      0
    ),
    reviewRequiredCount: reviewSelectionSummary?.selectedCandidateCount || 0,
    weightedReviewUniverseCount: allCandidates.filter((item) => item.requiresHumanReview).length,
    statusDistribution: byStatus,
    recommendedDestinationDistribution: byDestination,
    confidenceScoreSummary: summarizeScoreList(confidenceScores),
    reviewPriorityScoreSummary: summarizeScoreList(reviewPriorityScores),
    evidenceWeightScoreSummary: summarizeScoreList(evidenceWeightScores),
    reviewRoutingHintDistribution
  };
}

function buildPdeInputPreview({
  sourceOptions = {},
  candidateFacts = [],
  candidateRules = [],
  candidateActionPoints = [],
  candidateConstraints = [],
  reviewRequiredItems = []
}) {
  function compact(candidates) {
    return candidates.map((candidate) => ({
      candidateId: candidate.candidateId,
      status: candidate.status,
      recommendedDestination: candidate.recommendedDestination,
      sourceId: candidate.sourceId,
      chunkId: candidate.chunkId,
      canEnterPde: candidate.canEnterPde
    }));
  }

  return {
    schemaVersion: "tad_os_dkb_source_candidate_pde_preview_v1",
    lifecycle: "build_time",
    projectId: sourceOptions.projectId || null,
    intakePurpose: sourceOptions.intakePurpose || null,
    candidateInputs: {
      facts: compact(candidateFacts),
      rules: compact(candidateRules),
      actionPoints: compact(candidateActionPoints),
      constraints: compact(candidateConstraints)
    },
    reviewQueue: reviewRequiredItems.map((item) => item.candidateId),
    downstreamBoundary: {
      pde: "PDE 只能把这些内容当成候选输入，不得当成正式 Pack 规则。",
      dpf: "DPF 后续只能消费经过 PDE / 人工确认后的候选，不得直接编译当前候选池。"
    }
  };
}

function buildSafetyBoundary() {
  return {
    lifecycle: "build_time_candidate_pool_only",
    canGeneratePackPatch: false,
    canAffectPack: false,
    requiresHumanReview: true,
    forbiddenActions: [
      "不得直接生成正式 Pack patch。",
      "不得把候选 required point 直接写进 School Pack。",
      "不得新增运行期 prompt 规则。",
      "不得把候选内容直接写入运行期主链模块。"
    ],
    boundaryAnswers: {
      ...buildBoundaryAnswers(),
      candidatePoolVsPack: "当前对象只表达候选资产，不表达正式 Pack 规则。",
      pdeBoundary: "PDE 只能消费候选摘要、状态和追溯信息，不能把它们直接当成上线规则。",
      dpfBoundary: "DPF 只能在 PDE / 人工确认后生成后续 patch candidate，当前对象本身不产生 Pack patch。"
    }
  };
}

function buildDiagnostics({
  batchId = null,
  registryRoot = null,
  connectorOutput = null,
  sourceDocuments = [],
  chunks = [],
  candidateSummary = {},
  reviewRequiredItems = [],
  reviewSelectionSummary = null
}) {
  return {
    batchId,
    registryRoot,
    connectorType: connectorOutput?.connectorType || null,
    connectorOutputSummary: connectorOutput
      ? {
          importedFileCount: Number(connectorOutput.output?.importedFileCount || 0),
          generatedMarkdownFileCount: Array.isArray(connectorOutput.output?.generatedMarkdownFiles)
            ? connectorOutput.output.generatedMarkdownFiles.length
            : 0,
          skippedFiles: Array.isArray(connectorOutput.output?.skippedFiles)
            ? connectorOutput.output.skippedFiles.map((item) => ({
                relativePath: item.relativePath || null,
                extension: item.extension || null,
                reason: item.reason || null
              }))
            : []
        }
      : null,
    sourceDocumentCount: sourceDocuments.length,
    chunkCount: chunks.length,
    candidateSummary,
    reviewRequiredCount: reviewRequiredItems.length,
    weightedReviewSelection: reviewSelectionSummary,
    parsingWarnings: [],
    runtimeTouched: false
  };
}

function buildDkbSourceCandidatePool({
  sourceDocuments = [],
  knowledgeChunks = [],
  sourceRegistry = null,
  connectorOutput = null,
  batchId = null,
  registryRoot = null,
  sourceOptions = {},
  generatedAt = new Date().toISOString(),
  outputDir = null
}) {
  const normalizedSourceDocuments = buildSourceDocuments(sourceDocuments, sourceRegistry);
  const sourceDocumentMap = buildSourceDocumentMap(normalizedSourceDocuments);
  const chunkSummaries = buildChunkSummaries(knowledgeChunks, sourceRegistry, sourceDocumentMap);
  const candidateEvidenceRefs = buildEvidenceRefs(knowledgeChunks, sourceRegistry, sourceDocumentMap);
  const evidenceByChunkId = new Map(candidateEvidenceRefs.map((item) => [item.chunkId, item]));
  const candidateMap = new Map();

  for (const chunk of knowledgeChunks || []) {
    const evidence = evidenceByChunkId.get(chunk.chunkId);
    const candidates = collectChunkCandidates(chunk, evidence?.evidenceId || null, sourceRegistry, sourceDocumentMap);
    for (const candidate of candidates) {
      candidateMap.set(candidate.candidateId, candidate);
    }
  }

  const conflictHints = applyConflictHints(candidateMap);
  const allCandidates = Array.from(candidateMap.values());
  const knowledgeObjectPool = buildKnowledgeObjectCollections(
    knowledgeChunks,
    allCandidates,
    sourceRegistry,
    sourceDocumentMap
  );
  for (const candidate of allCandidates) {
    candidate.knowledgeObjectRefs = knowledgeObjectPool.candidateObjectRefsById.get(candidate.candidateId) || [];
    candidate.candidateStructure = buildCandidateStructure(candidate.statement, candidate.knowledgeObjectRefs);
  }
  const candidateFacts = allCandidates.filter((item) => item.candidateType === "fact");
  const candidateRules = allCandidates.filter((item) => item.candidateType === "rule");
  const candidateActionPoints = allCandidates.filter((item) => item.candidateType === "action_point");
  const candidateConstraints = allCandidates.filter((item) => item.candidateType === "constraint");
  const reviewSelection = buildReviewRequiredItems(allCandidates);
  const reviewRequiredItems = reviewSelection.items;
  const sourceSummary = buildSourceSummary(normalizedSourceDocuments, chunkSummaries, sourceOptions);
  const candidateSummary = buildCandidateSummary(allCandidates, candidateEvidenceRefs, reviewSelection.summary);
  const pdeInputPreview = buildPdeInputPreview({
    sourceOptions,
    candidateFacts,
    candidateRules,
    candidateActionPoints,
    candidateConstraints,
    reviewRequiredItems
  });
  const diagnostics = buildDiagnostics({
    batchId,
    registryRoot,
    connectorOutput,
    sourceDocuments: normalizedSourceDocuments,
    chunks: chunkSummaries,
    candidateSummary,
    reviewRequiredItems,
    reviewSelectionSummary: reviewSelection.summary
  });

  const candidatePool = {
    schemaVersion: "dkb_source_candidate_pool_v1",
    generatedBy: "Kepler",
    generatedAt,
    sourceSummary,
    sourceDocuments: normalizedSourceDocuments,
    chunks: chunkSummaries,
    candidateFacts,
    candidateRules,
    candidateActionPoints,
    candidateConstraints,
    knowledgeObjectCollections: knowledgeObjectPool.knowledgeObjectCollections,
    knowledgeObjectSummary: knowledgeObjectPool.knowledgeObjectSummary,
    candidateEvidenceRefs,
    reviewRequiredItems,
    reviewSelectionSummary: reviewSelection.summary,
    conflictHints,
    pdeInputPreview,
    safetyBoundary: buildSafetyBoundary(),
    diagnostics
  };

  if (outputDir) {
    writeJsonFile(path.join(path.resolve(outputDir), "dkb-source-candidate-pool.json"), candidatePool);
  }

  return {
    candidatePool,
    sourceSummary,
    candidateSummary,
    reviewRequiredCount: reviewRequiredItems.length,
    pdeInputPreview,
    diagnostics
  };
}

module.exports = {
  buildDkbSourceCandidatePool
};
