"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");
const os = require("node:os");
const fs = require("node:fs");
const path = require("node:path");

const { createApp } = require("../api/server");

function invoke(server, method, targetPath, payload = null) {
  return new Promise((resolve, reject) => {
    const body = payload ? JSON.stringify(payload) : "";
    const request = new PassThrough();
    request.method = method;
    request.url = targetPath;
    request.headers = {
      "content-type": "application/json",
      "content-length": Buffer.byteLength(body),
      "host": "127.0.0.1"
    };

    const response = new EventEmitter();
    response.writeHead = (statusCode, headers) => {
      response.statusCode = statusCode;
      response.headers = headers;
    };
    response.end = (chunk) => {
      const text = chunk ? chunk.toString("utf8") : "";
      const contentType = response.headers?.["Content-Type"] || response.headers?.["content-type"] || "";
      resolve({
        statusCode: response.statusCode,
        headers: response.headers,
        text,
        body: text && contentType.includes("json") ? JSON.parse(text) : null
      });
    };

    const handler = server.listeners("request")[0];
    Promise.resolve(handler(request, response)).catch(reject);
    process.nextTick(() => request.end(body));
  });
}

function createMinimalPdfBase64(lines) {
  const target = path.join(os.tmpdir(), `workbench-upload-${Date.now()}-${Math.random().toString(16).slice(2)}.pdf`);
  const text = Array.isArray(lines) ? lines.join(" ") : String(lines || "sample pdf");
  const stream = `BT\n/F1 18 Tf\n36 96 Td\n(${text.replace(/[()\\]/gu, "\\$&")}) Tj\nET\n`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${Buffer.byteLength(stream, "utf8")} >>\nstream\n${stream}endstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (let index = 0; index < objects.length; index += 1) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += `${index + 1} 0 obj\n${objects[index]}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let index = 1; index < offsets.length; index += 1) {
    pdf += `${String(offsets[index]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  fs.writeFileSync(target, pdf, "utf8");
  return fs.readFileSync(target).toString("base64");
}

test("企业工作台入口在没有 runtime 配置时也能直接打开", async (t) => {
  const server = createApp();
  t.after(() => server.close());

  const response = await invoke(server, "GET", "/workbench");

  assert.equal(response.statusCode, 200);
  assert.match(response.text, /TAD OS 企业工作台/u);
  assert.match(response.text, /\/api\/v0\/workbench\/overview/u);
  assert.match(response.text, /\/api\/v0\/dkb\/source-candidate-pool/u);
  assert.match(response.text, /\/api\/v0\/pde\/semantic-grading/u);
  assert.match(response.text, /\/api\/v0\/dpf\/pack-patch-candidate/u);
  assert.match(response.text, /\/api\/v0\/dpf\/pack-review-workbench-view-model/u);
  assert.match(response.text, /\/api\/v0\/dkb\/maturity-baseline/u);
  assert.match(response.text, /开始建包/u);
  assert.match(response.text, /企业建包工作台/u);
  assert.match(response.text, /标准建包/u);
  assert.match(response.text, /业务目标/u);
  assert.match(response.text, /业务约束/u);
  assert.match(response.text, /资料类型/u);
  assert.match(response.text, /资料归属/u);
  assert.match(response.text, /模型策略/u);
  assert.match(response.text, /补充要求/u);
  assert.match(response.text, /沿用服务默认/u);
  assert.match(response.text, /显式指定模型/u);
  assert.match(response.text, /高级连接参数/u);
  assert.match(response.text, /llmProviderKindInput/u);
  assert.match(response.text, /llmModelInput/u);
  assert.match(response.text, /buildLlmBindingPayload/u);
  assert.match(response.text, /id="embeddingEnabledInput" type="checkbox" hidden/u);
  assert.match(response.text, /embeddingEnabledInput\.checked = false;/u);
  assert.doesNotMatch(response.text, /id="embeddingEnabledInput" type="checkbox" hidden checked/u);
  assert.match(response.text, /sourceScopeTenantInput/u);
  assert.match(response.text, /sourceScopeProjectInput/u);
  assert.match(response.text, /sourceScopeDomainInput/u);
  assert.match(response.text, /sourceScopeSuggestButton/u);
  assert.match(response.text, /自动建议归属/u);
  assert.match(response.text, /buildSourceOptionsPayload/u);
  assert.match(response.text, /\/api\/v0\/dkb\/source-scope-suggestion/u);
  assert.match(response.text, /accept="\.md,\.markdown,\.txt,\.json,\.csv,\.html,\.htm,\.xml,\.yaml,\.yml,\.docx,\.pdf"/u);
  assert.match(response.text, /id="composerOptionPanelShell" hidden aria-hidden="true"/u);
  assert.match(response.text, /setOptionPanel\(null\)/u);
  assert.match(response.text, /Hermes/u);
  assert.match(response.text, /候选资产/u);
  assert.match(response.text, /结果对比/u);
  assert.match(response.text, /设置与状态/u);
  assert.match(response.text, /DKB 资料拆解/u);
  assert.match(response.text, /PDE 语义分级/u);
  assert.match(response.text, /DPF 候选编译/u);
  assert.match(response.text, /DPF 审查视图/u);
  assert.doesNotMatch(response.text, /平台状态/u);
  assert.doesNotMatch(response.text, /快速动作/u);
  assert.doesNotMatch(response.text, /当前模式/u);
  assert.doesNotMatch(response.text, /最近阶段/u);
  assert.doesNotMatch(response.text, /heroQuickCards/u);
  assert.doesNotMatch(response.text, /composer-option-trigger active/u);
  assert.doesNotMatch(response.text, /先把业务资料拖进来/u);
  assert.doesNotMatch(response.text, /首页只保留业务方真正需要决定的内容/u);
  assert.doesNotMatch(response.text, /优先直接上传本地资料/u);
  assert.doesNotMatch(response.text, /还没有上传本地资料/u);
  assert.match(response.text, /\/api\/v0\/agent-harness\/hermes\/state/u);
  assert.match(response.text, /\/api\/v0\/agent-harness\/hermes\/run-workbench-task/u);
  assert.match(response.text, /\/api\/v0\/agent-harness\/hermes\/run-pack-orchestration/u);
  assert.match(response.text, /\/api\/v0\/agent-harness\/hermes\/resume-pack-orchestration/u);
  assert.match(response.text, /\/api\/v0\/agent-harness\/hermes\/orchestration-progress/u);
  assert.match(response.text, /多角色编排建包/u);
  assert.match(response.text, /继续未完成编排/u);
  assert.match(response.text, /waitForAgentOrchestrationTerminal/u);
  assert.match(response.text, /async: true/u);
  assert.match(response.text, /currentRound\?\.stageId/u);
  assert.match(response.text, /Agent 运行画布/u);
  assert.match(response.text, /先看过程，再看最终结果/u);
  assert.match(response.text, /查看结果/u);
  assert.match(response.text, /id="runView"/u);
  assert.match(response.text, /当前工作台上传暂只支持 md、txt、json、csv、html、xml、yml、yaml、docx、pdf 以及 tad\.source-scope\.json/u);
  assert.match(response.text, /\/pack-rule-workbench/u);
  assert.match(response.text, /\/governance-workbench/u);
  assert.match(response.text, /\/school-safety-v2-workbench/u);
});

test("企业工作台总览接口返回轨道、能力和边界摘要", async (t) => {
  const server = createApp();
  t.after(() => server.close());

  const response = await invoke(server, "GET", "/api/v0/workbench/overview");

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.schemaVersion, "tad_os_enterprise_workbench_overview_v1");
  assert.equal(response.body.positioning.audience, "toB");
  assert.ok(Array.isArray(response.body.tracks));
  assert.ok(response.body.tracks.some((item) => item.trackId === "pack_studio"));
  assert.ok(Array.isArray(response.body.capabilities));
  assert.ok(response.body.capabilities.some((item) => item.capabilityId === "dkb_pipeline"));
  assert.ok(Array.isArray(response.body.boundaries));
  assert.ok(response.body.boundaries.some((item) => item.includes("主链")));
});

test("企业工作台 source-candidate-pool 接口支持只上传本地资料而不填 sourceRoot", async (t) => {
  const server = createApp();
  t.after(() => server.close());

  const response = await invoke(server, "POST", "/api/v0/dkb/source-candidate-pool", {
    attachedDocuments: [
      {
        name: "company-overview.md",
        type: "text/markdown",
        contentBase64: Buffer.from("# 企业资料\n\n- 所有规则都必须保留来源。\n- 正式 Pack 发布前需要人工审批。\n", "utf8").toString("base64")
      }
    ]
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.candidatePool.sourceDocuments.length, 1);
  assert.equal(response.body.candidatePool.sourceDocuments[0].title, "企业资料");
  assert.equal(response.body.reviewRequiredCount > 0, true);
});

test("企业工作台上传入口支持 pdf 与 scope manifest", async (t) => {
  const server = createApp();
  t.after(() => server.close());

  const response = await invoke(server, "POST", "/api/v0/dkb/business-knowledge-base", {
    attachedDocuments: [
      {
        name: "tad.source-scope.json",
        type: "application/json",
        contentBase64: Buffer.from(JSON.stringify({
          defaults: {
            tenantId: "zhuoyi",
            projectId: "generic_pack_bootstrap",
            domainId: "industrial_go_to_market",
            collectionId: "zhuoyi_business_materials",
            sourceSetId: "zhuoyi_business_materials_batch_upload"
          }
        }), "utf8").toString("base64")
      },
      {
        name: "company-overview.md",
        type: "text/markdown",
        contentBase64: Buffer.from("# 企业资料\n\n- 所有规则都必须保留来源。\n", "utf8").toString("base64")
      },
      {
        name: "appendix.pdf",
        type: "application/pdf",
        contentBase64: createMinimalPdfBase64([
          "PDF appendix",
          "policy evidence review required"
        ])
      }
    ]
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.knowledgeBase.knowledgeScope.tenantId, "zhuoyi");
  assert.equal(response.body.knowledgeBase.knowledgeScope.domainId, "industrial_go_to_market");
  assert.equal(response.body.knowledgeBase.sourceCatalog.sourceDocumentCount, 2);
  assert.deepEqual(
    Object.keys(response.body.knowledgeBase.sourceCatalog.sourceTypeDistribution).sort(),
    ["note", "pdf"]
  );
  assert.equal(
    response.body.knowledgeBase.sourceCatalog.sourceDocuments.every((item) => item.declaredTenantId === "zhuoyi"),
    true
  );
});

test("企业工作台可以给上传资料生成范围建议而不要求手写 manifest", async (t) => {
  const server = createApp();
  t.after(() => server.close());

  const response = await invoke(server, "POST", "/api/v0/dkb/source-scope-suggestion", {
    attachedDocuments: [
      {
        name: "company-overview.md",
        type: "text/markdown",
        contentBase64: Buffer.from("# 企业资料\n\n- 所有规则都必须保留来源。\n", "utf8").toString("base64")
      }
    ]
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.schemaVersion, "tad_os_dkb_source_scope_suggestion_v1");
  assert.equal(response.body.suggestedScope.tenantId, null);
  assert.equal(response.body.suggestedScope.projectId, "uploaded_materials");
  assert.equal(response.body.suggestedScope.collectionId, "uploaded_materials");
  assert.equal(response.body.suggestedScope.sourceSetId, "uploaded_materials_batch");
  assert.equal(response.body.provenance.projectId, "generated");
  assert.equal(response.body.provenance.tenantId, "missing");
  assert.ok(Array.isArray(response.body.missingFields));
  assert.ok(response.body.missingFields.includes("tenantId"));
});
