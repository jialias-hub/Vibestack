"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");

const { createKeplerDkbAgent } = require("../modules/dkb");
const { resolvePythonBin } = require("../modules/dkb/connectors/docx-connector");
const { createApp } = require("../api/server");

function createSampleVault(baseDir) {
  const vaultDir = fs.mkdtempSync(path.join(baseDir, "kepler-candidate-pool-"));
  fs.mkdirSync(path.join(vaultDir, "notes"), { recursive: true });

  fs.writeFileSync(path.join(vaultDir, "notes", "governance.md"), `---
title: 治理候选资料
tags:
  - governance
  - candidate
authorityLevel: A
domain: governance
---
# 背景
所有结论都需要保留来源和证据摘要。

## 规则候选
应当先核对来源，再形成候选规则。
不得把候选内容直接写入正式 Pack。

## 动作点
需要整理复核清单，并确认边界说明。`, "utf8");

  fs.writeFileSync(path.join(vaultDir, "notes", "integration.md"), `---
title: 集成说明
tags:
  - integration
authorityLevel: A
domain: governance
---
# 集成
需要建立审批流程，并把资料同步到 CRM 系统，最终输出复核清单。`, "utf8");

  fs.writeFileSync(path.join(vaultDir, "notes", "constraints.md"), `---
title: 约束补充
tags: [constraints]
authorityLevel: B
---
# 约束
必须保留 chunk 级追溯。
不能跳过人工复核。
`, "utf8");

  return vaultDir;
}

function createTableDrivenVault(baseDir) {
  const vaultDir = fs.mkdtempSync(path.join(baseDir, "kepler-candidate-pool-table-"));
  fs.mkdirSync(path.join(vaultDir, "notes"), { recursive: true });
  fs.writeFileSync(path.join(vaultDir, "notes", "table-rules.md"), `---
title: 动态风险适配规则
authorityLevel: B
domain: governance
---
# 风险适配

|风险等级|信号类型|适配规则|执行要求|
|---|---|---|---|
|P0 最高优先级|教育部发布红色预警|必须覆盖核心主题|24小时内完成更新|
|P1 高优先级|属地发布黄色预警|纳入当日提醒|当日完成内容调整|
  `, "utf8");
  return vaultDir;
}

function createNoiseHeavyVault(baseDir) {
  const vaultDir = fs.mkdtempSync(path.join(baseDir, "kepler-candidate-pool-noise-"));
  fs.mkdirSync(path.join(vaultDir, "notes"), { recursive: true });
  fs.writeFileSync(path.join(vaultDir, "notes", "brochure.md"), `---
title: 卓异环境介绍材料
authorityLevel: C
domain: generic
---
# 公司介绍
创新驱动 高质量发展 全链路生态赋能。

## 解决方案亮点
一体化平台助力客户实现卓越增长。

## 资料要求
提交客户资料前必须核对来源。
需要整理复核清单，并确认责任人。
`, "utf8");
  return vaultDir;
}

function createDeclarativeFactVault(baseDir) {
  const vaultDir = fs.mkdtempSync(path.join(baseDir, "kepler-candidate-pool-fact-"));
  fs.mkdirSync(path.join(vaultDir, "notes"), { recursive: true });
  fs.writeFileSync(path.join(vaultDir, "notes", "facts.md"), `---
title: 事实资料
authorityLevel: A
domain: governance
---
# 事实
渠道合作商准入流程由审核团队负责。
CRM 系统用于记录合作商资料。
合作商档案包括来源编号和证据摘要。
合作资料必须保留来源编号。`, "utf8");
  return vaultDir;
}

function createMinimalDocx(baseDir, fileName = "candidate-pool-sample.docx") {
  const filePath = path.join(baseDir, fileName);
  const pythonBin = resolvePythonBin();
  const script = `
import sys
import zipfile

target = sys.argv[1]
document_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>用户材料候选池样本</w:t></w:r></w:p>
    <w:p><w:r><w:t>应当保留来源登记和 chunk 级引用。</w:t></w:r></w:p>
    <w:p><w:r><w:t>不得把候选内容直接写入正式 Pack。</w:t></w:r></w:p>
    <w:p><w:r><w:t>需要补充人工复核说明和动作点。</w:t></w:r></w:p>
    <w:sectPr/>
  </w:body>
</w:document>
"""
content_types = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>
"""
rels = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>
"""

with zipfile.ZipFile(target, "w", compression=zipfile.ZIP_DEFLATED) as archive:
    archive.writestr("[Content_Types].xml", content_types)
    archive.writestr("_rels/.rels", rels)
    archive.writestr("word/document.xml", document_xml)
`;
  execFileSync(pythonBin, ["-c", script, filePath], { stdio: "pipe" });
  return filePath;
}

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

function flattenCandidates(candidatePool) {
  return [
    ...(candidatePool.candidateFacts || []),
    ...(candidatePool.candidateRules || []),
    ...(candidatePool.candidateActionPoints || []),
    ...(candidatePool.candidateConstraints || [])
  ];
}

test("task109 markdown 与 docx source 可以进入候选池", async () => {
  const agent = createKeplerDkbAgent();
  const markdownRoot = createSampleVault(os.tmpdir());
  const markdownResult = await agent.buildDkbSourceCandidatePool({
    sourceRoot: markdownRoot,
    sourceOptions: {
      sourceType: "markdown",
      authorityLevel: "A",
      projectId: "school_pack_buildtime",
      intakePurpose: "pack_candidate_discovery"
    },
    chunkStrategy: {
      maxChars: 140,
      minChars: 40
    }
  });

  assert.equal(markdownResult.candidatePool.schemaVersion, "dkb_source_candidate_pool_v1");
  assert.ok(markdownResult.candidatePool.sourceDocuments.length > 0);
  assert.ok(markdownResult.candidatePool.chunks.length > 0);

  const docxRoot = fs.mkdtempSync(path.join(os.tmpdir(), "kepler-docx-source-pool-"));
  const docxPath = createMinimalDocx(docxRoot);
  const docxResult = await agent.buildDkbSourceCandidatePool({
    sourceRoot: docxPath,
    connector: {
      connectorId: "docx_v1",
      connectorType: "docx"
    },
    sourceOptions: {
      tenantId: "zhuoyi",
      domainId: "industrial_distribution",
      authorityLevel: "C",
      projectId: "school_pack_buildtime",
      intakePurpose: "pack_candidate_discovery"
    }
  });

  assert.equal(docxResult.candidatePool.schemaVersion, "dkb_source_candidate_pool_v1");
  assert.equal(docxResult.candidatePool.sourceDocuments[0].sourceType, "docx");
  assert.equal(docxResult.candidatePool.sourceDocuments[0].metadata.tenantId, "zhuoyi");
  assert.equal(docxResult.candidatePool.sourceDocuments[0].metadata.projectId, "school_pack_buildtime");
  assert.equal(docxResult.candidatePool.sourceDocuments[0].metadata.domainId, "industrial_distribution");
  assert.ok(docxResult.candidatePool.chunks.length > 0);
});

test("task109 候选项必须可追溯且不能直接影响 Pack", async () => {
  const agent = createKeplerDkbAgent();
  const markdownRoot = createSampleVault(os.tmpdir());
  const result = await agent.buildDkbSourceCandidatePool({
    sourceRoot: markdownRoot,
    sourceOptions: {
      sourceType: "markdown",
      authorityLevel: "A",
      projectId: "school_pack_buildtime",
      intakePurpose: "pack_candidate_discovery"
    },
    chunkStrategy: {
      maxChars: 140,
      minChars: 40
    }
  });

  const allCandidates = flattenCandidates(result.candidatePool);
  assert.ok(allCandidates.length > 0);
  assert.equal(typeof result.candidatePool.sourceDocuments[0].sourceAuthorityScore, "number");
  assert.ok(Array.isArray(result.candidatePool.sourceDocuments[0].sourceAuthoritySignals));
  assert.ok(result.candidatePool.sourceSummary.authorityScoreSummary.avg > 0);
  assert.ok(result.candidatePool.reviewSelectionSummary.selectedCandidateCount > 0);
  assert.ok(result.candidatePool.reviewSelectionSummary.selectedCandidateCount <= allCandidates.length);
  assert.ok(result.candidatePool.knowledgeObjectSummary.totalObjects > 0);
  assert.ok((result.candidatePool.knowledgeObjectCollections.process || []).length > 0);
  assert.ok((result.candidatePool.knowledgeObjectCollections.system || []).length > 0);
  assert.ok((result.candidatePool.knowledgeObjectCollections.artifact || []).length > 0);
  for (const candidate of allCandidates) {
    assert.ok(candidate.candidateId);
    assert.ok(candidate.candidateType);
    assert.ok(candidate.sourceId);
    assert.ok(candidate.chunkId);
    assert.ok(Array.isArray(candidate.sourceRefs));
    assert.ok(candidate.status);
    assert.ok(candidate.recommendedDestination);
    assert.equal(typeof candidate.confidenceScore, "number");
    assert.equal(typeof candidate.reviewPriorityScore, "number");
    assert.equal(typeof candidate.evidenceWeightScore, "number");
    assert.ok(["high", "medium", "low"].includes(candidate.evidenceWeightBand));
    assert.ok(["force_review", "weighted_review", "sampled_review"].includes(candidate.reviewRoutingHint));
    assert.equal(candidate.requiresHumanReview, true);
    assert.equal(candidate.canAffectPack, false);
    assert.ok(Array.isArray(candidate.knowledgeObjectRefs));
    assert.ok(candidate.candidateStructure && typeof candidate.candidateStructure === "object");
  }
  assert.ok(allCandidates.some((candidate) => candidate.knowledgeObjectRefs.length > 0));

  assert.equal("packPatch" in result.candidatePool, false);
  assert.equal("compiledPack" in result.candidatePool, false);
  assert.equal(result.candidatePool.safetyBoundary.canAffectPack, false);
  assert.equal(result.candidatePool.safetyBoundary.canGeneratePackPatch, false);
});

test("task109 markdown 表格规则会优先提取真实数据行而不是表头", async () => {
  const agent = createKeplerDkbAgent();
  const vaultDir = createTableDrivenVault(os.tmpdir());
  const result = await agent.buildDkbSourceCandidatePool({
    sourceRoot: vaultDir,
    sourceOptions: {
      sourceType: "markdown",
      authorityLevel: "B",
      projectId: "generic_pack_buildtime",
      intakePurpose: "pack_candidate_discovery"
    },
    chunkStrategy: {
      maxChars: 400,
      minChars: 40
    }
  });

  const allCandidates = flattenCandidates(result.candidatePool);
  assert.equal(
    allCandidates.some((candidate) => candidate.statement === "|风险等级|信号类型|适配规则|执行要求|"),
    false
  );
  assert.equal(
    allCandidates.some((candidate) => candidate.statement.includes("P0 最高优先级") && candidate.statement.includes("教育部发布红色预警")),
    true
  );
  assert.equal(
    allCandidates.some((candidate) => candidate.candidateType === "rule" && candidate.statement.includes("必须覆盖核心主题")),
    true
  );
  assert.equal(
    allCandidates.some((candidate) => candidate.candidateType === "action_point" && candidate.statement.includes("当日完成内容调整")),
    true
  );
});

test("task109 标题与宣传语噪声不会被过度抽成 fact，但规则和动作候选仍可保留", async () => {
  const agent = createKeplerDkbAgent();
  const vaultDir = createNoiseHeavyVault(os.tmpdir());
  const result = await agent.buildDkbSourceCandidatePool({
    sourceRoot: vaultDir,
    sourceOptions: {
      sourceType: "markdown",
      authorityLevel: "C",
      projectId: "generic_pack_buildtime",
      intakePurpose: "pack_candidate_discovery"
    },
    chunkStrategy: {
      maxChars: 220,
      minChars: 20
    }
  });

  const allCandidates = flattenCandidates(result.candidatePool);
  const factStatements = (result.candidatePool.candidateFacts || []).map((item) => item.statement);

  assert.equal(factStatements.includes("公司介绍"), false);
  assert.equal(factStatements.includes("解决方案亮点"), false);
  assert.equal(factStatements.includes("创新驱动 高质量发展 全链路生态赋能。"), false);
  assert.equal(factStatements.includes("一体化平台助力客户实现卓越增长。"), false);
  assert.equal(
    allCandidates.some((candidate) => candidate.candidateType === "rule" && candidate.statement.includes("提交客户资料前必须核对来源")),
    true
  );
  assert.equal(
    allCandidates.some((candidate) => candidate.candidateType === "action_point" && candidate.statement.includes("需要整理复核清单，并确认责任人")),
    true
  );
  const actionCandidate = allCandidates.find(
    (candidate) => candidate.candidateType === "action_point" && candidate.statement.includes("需要整理复核清单，并确认责任人")
  );
  assert.equal(actionCandidate.candidateStructure.actionKey, "复核");
  assert.equal(actionCandidate.candidateStructure.polarity, "must");
  assert.equal(actionCandidate.candidateStructure.hasStructuredBoundary, false);
});

test("task109 陈述性事实句可以进入 fact，而规范句仍停留在 rule", async () => {
  const agent = createKeplerDkbAgent();
  const vaultDir = createDeclarativeFactVault(os.tmpdir());
  const result = await agent.buildDkbSourceCandidatePool({
    sourceRoot: vaultDir,
    sourceOptions: {
      sourceType: "markdown",
      authorityLevel: "A",
      projectId: "generic_pack_buildtime",
      intakePurpose: "pack_candidate_discovery"
    },
    chunkStrategy: {
      maxChars: 220,
      minChars: 20
    }
  });

  const factStatements = (result.candidatePool.candidateFacts || []).map((item) => item.statement);
  const ruleStatements = (result.candidatePool.candidateRules || []).map((item) => item.statement);

  assert.equal(factStatements.includes("渠道合作商准入流程由审核团队负责。"), true);
  assert.equal(factStatements.includes("CRM 系统用于记录合作商资料。"), true);
  assert.equal(factStatements.includes("合作商档案包括来源编号和证据摘要。"), true);
  assert.equal(ruleStatements.includes("合作资料必须保留来源编号。"), true);
  assert.equal(factStatements.includes("合作资料必须保留来源编号。"), false);
});

test("task109 API 应返回轻量 candidate pool 结果", async (t) => {
  const projectTempRoot = path.resolve(__dirname, "..", "tmp");
  fs.mkdirSync(projectTempRoot, { recursive: true });
  const tempRoot = fs.mkdtempSync(path.join(projectTempRoot, "kepler-candidate-pool-api-"));
  const vaultDir = createSampleVault(tempRoot);
  const server = createApp({
    dkbAgent: createKeplerDkbAgent(),
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const response = await invokeJson(server, "POST", "/api/v0/dkb/source-candidate-pool", {
    sourceRoot: path.relative(path.resolve(__dirname, ".."), vaultDir),
    sourceOptions: {
      sourceType: "markdown",
      authorityLevel: "A",
      projectId: "school_pack_buildtime",
      intakePurpose: "pack_candidate_discovery"
    },
    chunkStrategy: {
      maxChars: 140,
      minChars: 40
    }
  });

  assert.equal(response.statusCode, 200);
  assert.ok(response.body.candidatePool);
  assert.ok(response.body.sourceSummary);
  assert.ok(response.body.candidateSummary);
  assert.equal(typeof response.body.reviewRequiredCount, "number");
  assert.ok(response.body.pdeInputPreview);
  assert.ok(response.body.diagnostics);
  assert.equal(response.body.candidatePool.sourceDocuments[0].rawText, undefined);
  assert.equal(response.body.candidatePool.chunks[0].text, undefined);
  assert.equal("packPatch" in response.body.candidatePool, false);
  assert.equal("compiledPack" in response.body.candidatePool, false);
});

test("task109 候选池模块不直接引用运行期主链路径", () => {
  const filePath = path.resolve(__dirname, "../modules/dkb/product/source-candidate-pool.js");
  const fileContent = fs.readFileSync(filePath, "utf8");

  assert.equal(/modules\/pma\//u.test(fileContent), false);
  assert.equal(/modules\/tr\//u.test(fileContent), false);
  assert.equal(/packs\/school-safety\/request-compiler\.js/u.test(fileContent), false);
});
