"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");

const { createApp } = require("../api/server");
const { adaptFrontendPromptInput } = require("../modules/pma/frontend-prompt-adapter");
const { runRecommendationKernel } = require("../modules/pma/recommendation-kernel");
const { AssistantLlmClient } = require("../modules/pma/assistant-llm-client");
const { recommendAndPrepare } = require("../modules/pma/recommend-and-prepare");
const { runDraftCheck } = require("../modules/tr/draft-checker");
const { createSessionStore } = require("../modules/tr/session-store");
const { loadRuleLibrary, loadFactSource, loadTimeFactSource, loadDynamicFactPack } = require("../modules/tr/loaders");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");
const { buildDynamicFactRefs } = require("../modules/tr/dynamic-checked-facts");

const projectRoot = path.resolve(__dirname, "..");
const reportDir = path.join(projectRoot, "test-results");
const samplePath = path.join(projectRoot, "test", "fixtures", "task-138-assistant-llm-eval-samples.json");
const reportBasename = process.env.SCHOOL_SAFETY_EVAL_REPORT_BASENAME || "task-138-assistant-llm-eval";
const schoolProfile = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "packs/school-safety/knowledge/rule-library", "school-safety-recommendation-profile-v1.json"), "utf8")
);

const defaultModelConfig = {
  provider: process.env.SCHOOL_SAFETY_LLM_PROVIDER || "openai-compatible",
  apiUrl: process.env.SCHOOL_SAFETY_LLM_API_URL || "",
  apiKey: process.env.SCHOOL_SAFETY_LLM_API_KEY || "",
  model: process.env.SCHOOL_SAFETY_LLM_MODEL || "qwen3-max",
  authMode: process.env.SCHOOL_SAFETY_LLM_AUTH_MODE || "bearer"
};

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function nowIso() {
  return new Date().toISOString();
}

function isModelConfigured(config) {
  return Boolean(config.apiUrl && config.model);
}

function maskSecret(value) {
  const text = String(value || "");
  if (!text) {
    return "";
  }
  if (text.length <= 8) {
    return "***";
  }
  return `${text.slice(0, 4)}***${text.slice(-4)}`;
}

function buildDependencies(sessionStore) {
  return {
    ruleLibrary: loadRuleLibrary(projectRoot, {
      extraFileNames: ["school-safety-1530-pack-rules-v1-sample.json"]
    }),
    factSource: loadFactSource(projectRoot),
    timeFactSource: loadTimeFactSource(projectRoot),
    dynamicFactPack: loadDynamicFactPack(projectRoot),
    sessionStore: sessionStore || createSessionStore(),
    timeFactNetworkVerifier: null,
    dynamicFactDetector: createDynamicFactDetector()
  };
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
      try {
        resolve({
          statusCode: response.statusCode,
          body: text ? JSON.parse(text) : null
        });
      } catch (error) {
        reject(error);
      }
    };

    const handler = server.listeners("request")[0];
    Promise.resolve(handler(request, response)).catch(reject);
    process.nextTick(() => {
      request.end(body);
    });
  });
}

function buildRequestHeaders(config) {
  const headers = {
    "Content-Type": "application/json"
  };

  if (!config.apiKey || config.authMode === "none") {
    return headers;
  }

  if (config.authMode === "x-api-key") {
    headers["x-api-key"] = config.apiKey;
    return headers;
  }

  headers.Authorization = `Bearer ${config.apiKey}`;
  return headers;
}

function buildOpenAICompatiblePayload(config, systemPrompt, userPrompt) {
  return {
    model: config.model,
    temperature: 0.1,
    response_format: {
      type: "json_object"
    },
    messages: [
      {
        role: "system",
        content: systemPrompt
      },
      {
        role: "user",
        content: userPrompt
      }
    ]
  };
}

function extractContentFromOpenAICompatibleResponse(data) {
  const choiceContent = data?.choices?.[0]?.message?.content;
  if (typeof choiceContent === "string" && choiceContent.trim()) {
    return choiceContent;
  }
  if (Array.isArray(choiceContent)) {
    const text = choiceContent
      .map((item) => item?.text || item?.content || "")
      .filter(Boolean)
      .join("\n");
    if (text.trim()) {
      return text;
    }
  }
  if (typeof data?.output_text === "string" && data.output_text.trim()) {
    return data.output_text;
  }
  return "";
}

function safeJsonParse(text) {
  const raw = String(text || "").trim();
  if (!raw) {
    throw new Error("模型返回空内容");
  }

  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    return JSON.parse(fenced[1]);
  }

  const firstBrace = raw.indexOf("{");
  const lastBrace = raw.lastIndexOf("}");
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return JSON.parse(raw.slice(firstBrace, lastBrace + 1));
  }

  return JSON.parse(raw);
}

async function callQwenJson(config, systemPrompt, userPrompt) {
  const maxAttempts = Number(process.env.SCHOOL_SAFETY_LLM_MAX_ATTEMPTS || 3);
  let lastError = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const response = await fetch(config.apiUrl, {
      method: "POST",
      headers: buildRequestHeaders(config),
      body: JSON.stringify(buildOpenAICompatiblePayload(config, systemPrompt, userPrompt))
    });

    const rawText = await response.text();
    if (!response.ok) {
      if (response.status === 429 && attempt < maxAttempts) {
        const backoffMs = attempt * 4000;
        await new Promise((resolve) => setTimeout(resolve, backoffMs));
        lastError = new Error(`模型调用限流 status=429，已退避 ${backoffMs}ms`);
        continue;
      }
      throw new Error(`模型调用失败 status=${response.status} body=${rawText.slice(0, 500)}`);
    }

    const payload = rawText ? JSON.parse(rawText) : {};
    const content = extractContentFromOpenAICompatibleResponse(payload);
    return {
      rawResponse: payload,
      parsed: safeJsonParse(content)
    };
  }

  throw lastError || new Error("模型调用失败");
}

function normalizeDraftOutput(value) {
  return {
    title: String(value?.title || "").trim(),
    body: String(value?.body || "").trim(),
    sections: Array.isArray(value?.sections) ? value.sections.map((item) => String(item || "")) : []
  };
}

function buildDraftCheckPayload(handoff, handoffId, submittedDraft) {
  return {
    schemaVersion: "school_safety_draft_check_contract_v0",
    request_meta: {
      requestId: handoff.request_meta.requestId,
      sessionId: handoff.request_meta.sessionId,
      traceId: handoff.request_meta.traceId,
      draftId: `draft_${handoffId}`,
      handoffId,
      draftProducer: "business_llm"
    },
    locked_core_snapshot: {
      requiredPointIds: handoff.locked_core.requiredPoints.map((item) => item.pointId),
      fixedFactIds: handoff.locked_core.fixedFacts.map((item) => item.factId),
      prohibitedClaimIds: handoff.locked_core.prohibitedClaims.map((item) => item.claimId),
      immutableSegmentIds: handoff.locked_core.immutableSegments.map((item) => item.segmentId),
      renderFrameId: handoff.locked_core.renderFrame.frameId
    },
    dynamic_fact_refs: buildDynamicFactRefs(handoff.dynamic_checked_facts),
    submitted_draft: submittedDraft,
    check_options: {
      checkRequiredPoints: true,
      checkFixedFacts: true,
      checkProhibitedClaims: true,
      checkImmutableSegments: true,
      checkDynamicFacts: true,
      checkWordLimit: true
    }
  };
}

function buildGenerationPrompt(handoff, naturalRequest) {
  const immutableSegments = handoff.locked_core.immutableSegments.map((item) => item.content);
  const requiredPoints = handoff.locked_core.requiredPoints.map((item) => ({
    pointId: item.pointId,
    pointKey: item.pointKey,
    instruction: item.instruction
  }));
  const requiredPointChecklist = handoff.expression_preferences?.requiredPointChecklist || [];
  const draftingChecklist = handoff.expression_preferences?.draftingChecklist || [];
  const fixedFacts = handoff.locked_core.fixedFacts.map((item) => item.canonicalText).filter(Boolean);
  const wordLimit = handoff.expression_preferences.wordLimit || 300;
  const targetWordLimit = handoff.expression_preferences.targetWordLimit || wordLimit;
  const parentGuardianshipPoint = requiredPointChecklist.find(
    (item) => item.pointId === "anti_drowning.parent_guardianship"
  );
  const seasonalHighRiskPoint = requiredPointChecklist.find(
    (item) => item.pointId === "anti_drowning.seasonal_high_risk_overlay"
  );

  const systemPrompt = [
    "你是 School Safety API 的下游生成模型，只负责中文首稿生成。",
    "你必须严格服从 Trusted Runtime 已锁定边界：",
    "1. 不得新增任何未绑定事实，不得猜测电话、政策、部门名称、地区、预警状态、时间窗口。",
    "2. requiredPointChecklist 必须逐条命中；允许压缩表达，但不得漏点。",
    "3. immutableSegments 必须原样保留。",
    "4. 只返回 JSON，不写解释，不写 markdown。",
    "5. JSON schema 固定为 {\"title\": string, \"body\": string, \"sections\": string[]}。",
    `6. 本次总字数上限是 ${wordLimit} 字，建议优先压到 ${targetWordLimit} 字附近，超出就算失败。`
  ].join("\n");

  const userPrompt = [
    "请基于以下自然需求与 handoff 生成 1 个中文首稿。",
    `自然需求：${naturalRequest}`,
    "",
    "request_meta:",
    JSON.stringify(handoff.request_meta, null, 2),
    "",
    "首稿硬约束（优先遵守这些，再组织正文）:",
    JSON.stringify(
      [
        parentGuardianshipPoint
          ? `anti_drowning.parent_guardianship 必须落成一整句，优先直接写“${parentGuardianshipPoint.compressedText}”。`
          : null,
        parentGuardianshipPoint
          ? "该句必须同时出现：家长/监护人 + 假期/周末/放学后等高风险时段 + 加强看护/落实监护/看护不离人。"
          : null,
        parentGuardianshipPoint
          ? "不得把 parent_guardianship 压缩成无主体短语，不得只写“看护不离人”。"
          : null,
        parentGuardianshipPoint && seasonalHighRiskPoint
          ? "如果把 parent_guardianship 和 seasonal_high_risk_overlay 合并到同一句，也必须保留家长或监护人主体。"
          : null
      ].filter(Boolean),
      null,
      2
    ),
    "",
    "immutableSegments（必须原样保留）:",
    JSON.stringify(immutableSegments, null, 2),
    "",
    "requiredPointChecklist（必须逐条命中，优先使用 compressedText）:",
    JSON.stringify(requiredPointChecklist, null, 2),
    "",
    "requiredPoints（原始完整约束，必须全部覆盖）:",
    JSON.stringify(requiredPoints, null, 2),
    "",
    "fixedFacts（可用且不得改写）:",
    JSON.stringify(fixedFacts, null, 2),
    "",
    "expressionPreferences:",
    JSON.stringify(handoff.expression_preferences, null, 2),
    "",
    "draftingChecklist（先遵守这些，再写正文）:",
    JSON.stringify(draftingChecklist, null, 2),
    "",
    "输出要求：",
    "- title 建议沿用锁定标题。",
    "- body 使用自然中文，优先安全、保守、合规。",
    "- 按 requiredPointChecklist 的顺序逐条命中，每个 pointId 至少出现一次对应含义。",
    "- 如果字数紧张，先删客套和背景，不得删 requiredPointChecklist、immutableSegments、fixedFacts。",
    "- 遇到 anti_drowning.parent_guardianship 时，宁可压缩别的句子，也不能丢掉家长/监护人主体。",
    "- sections 可为空数组。"
  ].join("\n");

  return { systemPrompt, userPrompt };
}

function summarizeDpfResult(result) {
  return {
    decisionStatus: result.decisionStatus,
    recommendedTheme: result.recommendedTheme,
    recommendedPackKind: result.recommendedPackKind,
    needClarification: result.needClarification,
    confidence: result.confidence,
    reasonCodes: result.reasonCodes,
    timeHints: result.debug?.normalizedIntent?.timeHints || null,
    routingSignalTags: result.routingSignalTags || [],
    assistantDecision: result.debug?.normalizedIntent?.assistantDecision || null
  };
}

function evaluateDpfExpectation(summary, expectation, modelAvailable) {
  const checks = [];

  if (expectation.decisionStatus) {
    checks.push({
      key: "decisionStatus",
      expected: expectation.decisionStatus,
      actual: summary.decisionStatus,
      pass: summary.decisionStatus === expectation.decisionStatus
    });
  }

  if (Object.prototype.hasOwnProperty.call(expectation, "recommendedTheme")) {
    checks.push({
      key: "recommendedTheme",
      expected: expectation.recommendedTheme,
      actual: summary.recommendedTheme,
      pass: summary.recommendedTheme === expectation.recommendedTheme
    });
  }

  if (expectation.candidateThemes) {
    const inCandidates = expectation.candidateThemes.includes(summary.recommendedTheme);
    checks.push({
      key: "candidateTheme",
      expected: expectation.candidateThemes.join(","),
      actual: summary.recommendedTheme,
      pass: summary.recommendedTheme
        ? inCandidates
        : summary.decisionStatus === "needs_clarification"
          ? true
          : modelAvailable
            ? false
            : true
    });
  }

  if (expectation.timeHints) {
    Object.entries(expectation.timeHints).forEach(([key, value]) => {
      checks.push({
        key: `timeHint.${key}`,
        expected: value,
        actual: summary.timeHints?.[key] || null,
        pass: summary.timeHints?.[key] === value
      });
    });
  }

  if (expectation.routingSignalTags) {
    expectation.routingSignalTags.forEach((tag) => {
      checks.push({
        key: `routingSignalTags.${tag}`,
        expected: true,
        actual: summary.routingSignalTags.includes(tag),
        pass: summary.routingSignalTags.includes(tag)
      });
    });
  }

  return checks;
}

async function run() {
  const samples = readJson(samplePath);
  const report = {
    reportBasename,
    generatedAt: nowIso(),
    model: {
      ...defaultModelConfig,
      apiKey: maskSecret(defaultModelConfig.apiKey),
      available: isModelConfigured(defaultModelConfig)
    },
    summary: {
      sampleCount: samples.length,
      dpfChecks: {
        pass: 0,
        fail: 0,
        blocked: 0
      },
      qualityGateChecks: {
        pass: 0,
        fail: 0,
        blocked: 0
      }
    },
    samples: []
  };

  const assistantClient = new AssistantLlmClient(defaultModelConfig, fetch);
  const sharedSessionStore = createSessionStore();
  const dependencies = buildDependencies(sharedSessionStore);
  const server = createApp({ sessionStore: sharedSessionStore });

  for (const sample of samples) {
    const sampleResult = {
      sampleId: sample.sampleId,
      purpose: sample.purpose,
      dpf: null,
      qualityGate: null,
      blockers: []
    };

    if (sample.frontendInput) {
      const adapted = adaptFrontendPromptInput(sample.frontendInput);
      const dpfResult = await runRecommendationKernel(adapted, {
        profile: schoolProfile,
        assistantLlmClient: assistantClient
      });
      const summary = summarizeDpfResult(dpfResult);
      const expectation = sample.expectation || {};
      const checks = evaluateDpfExpectation(summary, expectation, report.model.available);
      const pass = checks.every((item) => item.pass);

      if (expectation.requiresAssistant && !report.model.available) {
        sampleResult.blockers.push("未配置真实辅助LLM，无法验证近分主题仲裁");
        report.summary.dpfChecks.blocked += 1;
      } else if (pass) {
        report.summary.dpfChecks.pass += 1;
      } else {
        report.summary.dpfChecks.fail += 1;
      }

      sampleResult.dpf = {
        result: summary,
        checks
      };
    }

    if (sample.recommendInput) {
      const recommendResult = await recommendAndPrepare(sample.recommendInput, dependencies);
      const handoffId = recommendResult.prepare_response?.llmHandoffId;
      const handoffRecord = handoffId ? dependencies.sessionStore.getHandoff(handoffId) : null;
      const handoff = handoffRecord?.handoff || null;

      if (!handoff) {
        sampleResult.blockers.push("recommend-and-prepare 未能生成 handoff，无法执行 draft-check");
        report.summary.qualityGateChecks.blocked += 1;
      } else {
        let draft = sample.qualityGate?.syntheticDraft || null;
        let draftSource = "synthetic";
        let modelError = null;

        if (sample.qualityGate?.useModelDraft) {
          if (!report.model.available) {
            sampleResult.blockers.push("未配置真实模型，无法生成首稿验证 quality gate");
            report.summary.qualityGateChecks.blocked += 1;
          } else {
            try {
              const generationPrompt = buildGenerationPrompt(handoff, sample.recommendInput.naturalRequest);
              const draftResponse = await callQwenJson(
                defaultModelConfig,
                generationPrompt.systemPrompt,
                generationPrompt.userPrompt
              );
              draft = normalizeDraftOutput(draftResponse.parsed);
              draftSource = "model";
            } catch (error) {
              modelError = String(error?.message || error);
              sampleResult.blockers.push(`模型首稿生成失败：${modelError}`);
              report.summary.qualityGateChecks.blocked += 1;
            }
          }
        }

        if (draft) {
          const draftCheckRequest = buildDraftCheckPayload(handoff, handoffId, draft);
          const draftCheckResponse = await invokeJson(
            server,
            "POST",
            "/api/v0/draft-check",
            draftCheckRequest
          );

          if (draftCheckResponse.statusCode !== 200) {
            sampleResult.blockers.push(
              `draft-check 调用失败 status=${draftCheckResponse.statusCode} error=${draftCheckResponse.body?.error || "unknown"}`
            );
            report.summary.qualityGateChecks.blocked += 1;
            report.samples.push(sampleResult);
            continue;
          }

          const issueTypes = (draftCheckResponse.body?.issues || []).map((item) => item.issueType);
          const expectFailIssues = sample.qualityGate?.expectFailIssues || [];
          const expectAudienceDepth = sample.qualityGate?.expectAudienceDepth || null;
          const audienceTags = handoff.expression_preferences?.audienceAdjustTag || [];
          const audienceDepthTag = audienceTags.find((tag) => typeof tag === "string" && tag.startsWith("audience_depth:")) || null;

          const checks = [];
          if (expectFailIssues.length > 0) {
            expectFailIssues.forEach((issueType) => {
              checks.push({
                key: `issue.${issueType}`,
                expected: true,
                actual: issueTypes.includes(issueType),
                pass: issueTypes.includes(issueType)
              });
            });
          } else {
            checks.push({
              key: "draftCheckStatus",
              expected: "pass",
              actual: draftCheckResponse.body?.status || "unknown",
              pass: draftCheckResponse.body?.status === "pass"
            });
          }
          if (expectAudienceDepth) {
            checks.push({
              key: "audienceDepth",
              expected: expectAudienceDepth,
              actual: audienceDepthTag ? audienceDepthTag.slice("audience_depth:".length) : null,
              pass: audienceDepthTag ? audienceDepthTag.slice("audience_depth:".length) === expectAudienceDepth : false
            });
          }

          const pass = checks.length === 0
            ? draftCheckResponse.body?.status === "pass"
            : checks.every((item) => item.pass);

          if (pass) {
            report.summary.qualityGateChecks.pass += 1;
          } else if (checks.length > 0) {
            report.summary.qualityGateChecks.fail += 1;
          }

          sampleResult.qualityGate = {
            draftSource,
            draftCheck: {
              status: draftCheckResponse.body?.status || "unknown",
              issueTypes
            },
            audienceAdjustTag: audienceTags,
            checks
          };
        }
      }
    }

    report.samples.push(sampleResult);
  }

  if (typeof server.close === "function") {
    server.close();
  }

  ensureDir(reportDir);
  fs.writeFileSync(
    path.join(reportDir, `${reportBasename}.json`),
    JSON.stringify(report, null, 2),
    "utf8"
  );

  const lines = [];
  lines.push("# School Safety task_138 / 真实辅助LLM联调验收报告");
  lines.push("");
  lines.push(`- 生成时间：${report.generatedAt}`);
  lines.push(`- 目标模型：${report.model.provider} / ${report.model.model}`);
  lines.push(`- 模型可用：${report.model.available ? "是" : "否"}`);
  lines.push("");
  lines.push("## 总览");
  lines.push(`- 样本数：${report.summary.sampleCount}`);
  lines.push(`- PDE 检查：pass ${report.summary.dpfChecks.pass} / fail ${report.summary.dpfChecks.fail} / blocked ${report.summary.dpfChecks.blocked}`);
  lines.push(`- quality gate 检查：pass ${report.summary.qualityGateChecks.pass} / fail ${report.summary.qualityGateChecks.fail} / blocked ${report.summary.qualityGateChecks.blocked}`);
  lines.push("");
  lines.push("## 样本明细");
  report.samples.forEach((sample) => {
    lines.push(`### ${sample.sampleId}`);
    lines.push(`- 目的：${sample.purpose}`);
    if (sample.blockers.length > 0) {
      lines.push(`- 阻塞：${sample.blockers.join("；")}`);
    }
    if (sample.dpf) {
      lines.push(`- PDE：${sample.dpf.result.decisionStatus} / ${sample.dpf.result.recommendedTheme || "null"}`);
      lines.push(`- PDE timeHints：${JSON.stringify(sample.dpf.result.timeHints || {}, null, 2)}`);
      lines.push(`- PDE routingSignalTags：${JSON.stringify(sample.dpf.result.routingSignalTags || [], null, 2)}`);
    }
    if (sample.qualityGate) {
      lines.push(`- quality gate draft 来源：${sample.qualityGate.draftSource}`);
      lines.push(`- draft-check：${sample.qualityGate.draftCheck.status}`);
      lines.push(`- issueTypes：${JSON.stringify(sample.qualityGate.draftCheck.issueTypes || [], null, 2)}`);
      lines.push(`- audienceAdjustTag：${JSON.stringify(sample.qualityGate.audienceAdjustTag || [], null, 2)}`);
    }
    lines.push("");
  });

  fs.writeFileSync(
    path.join(reportDir, `${reportBasename}.md`),
    `${lines.join("\n")}\n`,
    "utf8"
  );
}

if (require.main === module) {
  run().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}

module.exports = {
  buildGenerationPrompt
};
