"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { createApp } = require("../api/server");
const { createSessionStore } = require("../modules/runtime-v2");
const {
  createSchoolSafetyV2RuntimeSupport,
  buildSchoolSafetyV2FormalRequest,
  loadSchoolSafetyV2SourceAssets
} = require("../packs/school-safety-v2");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(PROJECT_ROOT, "test-results", "tracewatch-v2-education-event-full-real-20260508");
const OUT_JSON = path.join(OUT_DIR, "tracewatch-v2-education-event-full-real-20260508.summary.json");
const OUT_REPORT = path.join(OUT_DIR, "tracewatch-v2-education-event-full-real-20260508.report.md");

const DEFAULT_ARK_CHAT_URL = "https://ark.cn-beijing.volces.com/api/coding/v3/chat/completions";
const DEFAULT_MODEL = "doubao-seed-2-0-lite-260215";
const SAMPLE_YEAR = 2026;

function ensureDir(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
}

function padNumber(value) {
  return String(value).padStart(2, "0");
}

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function readOptionalEnv(name) {
  const value = process.env[name];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function summarizeApiUrl(apiUrl) {
  const raw = String(apiUrl || "").trim();
  if (!raw) {
    return null;
  }
  try {
    const parsed = new URL(raw);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return raw.split("?")[0] || raw;
  }
}

function resolveProviderConfig() {
  return {
    provider: process.env.TR_FIRST_DRAFT_MODEL_PROVIDER || process.env.SCHOOL_SAFETY_LLM_PROVIDER || "openai-compatible",
    apiUrl: process.env.TR_FIRST_DRAFT_MODEL_API_URL || process.env.SCHOOL_SAFETY_LLM_API_URL || DEFAULT_ARK_CHAT_URL,
    apiKey: process.env.TR_FIRST_DRAFT_MODEL_API_KEY || process.env.ARK_API_KEY || process.env.SCHOOL_SAFETY_LLM_API_KEY || "",
    model: process.env.TR_FIRST_DRAFT_MODEL_NAME || process.env.SCHOOL_SAFETY_LLM_MODEL || DEFAULT_MODEL,
    authMode: process.env.TR_FIRST_DRAFT_MODEL_AUTH_MODE || process.env.SCHOOL_SAFETY_LLM_AUTH_MODE || "bearer",
    timeoutMs: Number(process.env.TR_FIRST_DRAFT_MODEL_TIMEOUT_MS || process.env.SCHOOL_SAFETY_LLM_TIMEOUT_MS || 30000),
    maxTokens: Number(process.env.TR_FIRST_DRAFT_MODEL_MAX_TOKENS || process.env.SCHOOL_SAFETY_LLM_MAX_TOKENS || 1600),
    temperature: Number(process.env.TR_FIRST_DRAFT_MODEL_TEMPERATURE || process.env.SCHOOL_SAFETY_LLM_TEMPERATURE || 0.2)
  };
}

function extractJsonCandidate(text) {
  const raw = String(text || "").trim();
  if (!raw) {
    return null;
  }
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : raw;
  if (candidate.startsWith("{") && candidate.endsWith("}")) {
    return candidate;
  }
  const first = candidate.indexOf("{");
  const last = candidate.lastIndexOf("}");
  return first >= 0 && last > first ? candidate.slice(first, last + 1) : null;
}

function parseModelOutput(content, nodeId) {
  const jsonCandidate = extractJsonCandidate(content);
  if (jsonCandidate) {
    try {
      return JSON.parse(jsonCandidate);
    } catch {
      return null;
    }
  }
  const text = String(content || "").trim();
  if (!text) {
    return null;
  }
  if (nodeId === "tr-v2.first_draft") {
    return {
      title: "",
      body: text,
      sections: [],
      metadata: { adapterNote: "provider_returned_text_not_json" }
    };
  }
  if (nodeId === "tr-v2.finisher") {
    return {
      finalDraft: {
        title: "",
        body: text,
        sections: []
      }
    };
  }
  return { rawText: text };
}

function buildProviderResponseFormat(structuredOutput = null) {
  if (!structuredOutput || typeof structuredOutput !== "object") {
    return null;
  }
  if (structuredOutput.responseFormat === "json_schema" && structuredOutput.responseSchema) {
    return {
      type: "json_schema",
      json_schema: {
        name: String(structuredOutput.policyId || "tad_os_structured_output")
          .replace(/[^A-Za-z0-9_]+/g, "_")
          .slice(0, 64),
        strict: structuredOutput.strict === true,
        schema: structuredOutput.responseSchema
      }
    };
  }
  if (structuredOutput.responseFormat === "json_object") {
    return { type: "json_object" };
  }
  return null;
}

function classifyFetchError(error) {
  if (error?.name === "AbortError") {
    return {
      failureClass: "timeout",
      rawFailureClass: "AbortError",
      providerErrorCode: "AbortError"
    };
  }
  return {
    failureClass: "provider_request_failed",
    rawFailureClass: error?.name || "Error",
    providerErrorCode: error?.code || null
  };
}

let currentSampleLabel = null;

function createRealAssistantClient({ observedCalls }) {
  const baseConfig = resolveProviderConfig();
  return {
    async invokeJsonDetailed({ messages, config = {} }) {
      const started = Date.now();
      const nodeId = config.nodeId || null;
      const nodeTimeoutMs = Number(config.timeoutMs || baseConfig.timeoutMs);
      const nodeMaxTokens = Number(config.maxTokens || baseConfig.maxTokens);
      const thinkingType = normalizeText(config.thinkingType) || null;
      const responseFormat = buildProviderResponseFormat(config.structuredOutput || null);
      const callRecord = {
        sampleLabel: currentSampleLabel,
        nodeId,
        messages: Array.isArray(messages) ? messages : [],
        requestSummary: {
          provider: baseConfig.provider,
          apiUrlSummary: summarizeApiUrl(baseConfig.apiUrl),
          modelName: baseConfig.model,
          credentialPresent: Boolean(baseConfig.apiKey),
          timeoutMs: nodeTimeoutMs,
          maxTokens: nodeMaxTokens,
          thinkingType,
          responseFormatType: responseFormat?.type || null
        },
        routeMeta: null,
        rawProviderContent: null,
        parsedModelOutput: null
      };
      observedCalls.push(callRecord);

      if (!baseConfig.apiKey || !baseConfig.apiUrl || !baseConfig.model) {
        callRecord.routeMeta = {
          ok: false,
          providerInvoked: false,
          failureClass: "config_missing",
          elapsedMs: Date.now() - started
        };
        return { modelOutput: null, routeMeta: callRecord.routeMeta };
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), nodeTimeoutMs);
      let httpStatus = null;
      let contentLength = 0;
      try {
        const requestBody = {
          model: baseConfig.model,
          messages,
          temperature: baseConfig.temperature,
          max_tokens: nodeMaxTokens,
          ...(thinkingType ? { thinking: { type: thinkingType } } : {}),
          ...(responseFormat ? { response_format: responseFormat } : {})
        };
        const response = await fetch(baseConfig.apiUrl, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: baseConfig.authMode === "bearer"
              ? `Bearer ${baseConfig.apiKey}`
              : baseConfig.apiKey
          },
          body: JSON.stringify(requestBody),
          signal: controller.signal
        });
        httpStatus = response.status;
        const rawText = await response.text();
        contentLength = Buffer.byteLength(rawText || "");
        let data = null;
        try {
          data = rawText ? JSON.parse(rawText) : null;
        } catch {
          data = null;
        }

        if (!response.ok) {
          callRecord.routeMeta = {
            ok: false,
            providerInvoked: true,
            httpStatus,
            elapsedMs: Date.now() - started,
            contentLength,
            failureClass: httpStatus === 401 || httpStatus === 403 ? "auth_error" : "provider_http_error",
            providerErrorCode: data?.error?.code || data?.code || String(httpStatus)
          };
          return { modelOutput: null, routeMeta: callRecord.routeMeta };
        }

        const content = data?.choices?.[0]?.message?.content
          || data?.choices?.[0]?.text
          || data?.output_text
          || data?.message?.content
          || "";
        const modelOutput = parseModelOutput(content, nodeId);
        callRecord.rawProviderContent = content;
        callRecord.parsedModelOutput = modelOutput;
        callRecord.routeMeta = {
          ok: true,
          providerInvoked: true,
          httpStatus,
          elapsedMs: Date.now() - started,
          contentLength,
          failureClass: null
        };
        return {
          modelOutput,
          routeMeta: callRecord.routeMeta,
          usage: data?.usage || null
        };
      } catch (error) {
        callRecord.routeMeta = {
          ok: false,
          providerInvoked: true,
          httpStatus,
          elapsedMs: Date.now() - started,
          contentLength,
          ...classifyFetchError(error)
        };
        return { modelOutput: null, routeMeta: callRecord.routeMeta };
      } finally {
        clearTimeout(timeout);
      }
    }
  };
}

function listen(server, host = "127.0.0.1") {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, host, () => {
      const address = server.address();
      resolve(`http://${host}:${address.port}`);
    });
  });
}

async function postJson(url, payload) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload)
  });
  const text = await response.text();
  return {
    statusCode: response.status,
    body: text ? JSON.parse(text) : null
  };
}

function resolveLastWeekdayOfMonth({ year, month, isoWeekday }) {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  for (let day = lastDay; day >= 1; day -= 1) {
    const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay() || 7;
    if (weekday === isoWeekday) {
      return `${year}-${padNumber(month)}-${padNumber(day)}`;
    }
  }
  throw new Error(`unable_to_resolve_last_weekday:${year}-${month}-${isoWeekday}`);
}

function resolveEventIsoDate(eventEntry, year = SAMPLE_YEAR) {
  if (typeof eventEntry.monthDay === "string" && /^\d{2}-\d{2}$/u.test(eventEntry.monthDay)) {
    return `${year}-${eventEntry.monthDay}`;
  }

  if (eventEntry.dateRule?.ruleType === "fixed_month_day") {
    return `${year}-${padNumber(eventEntry.dateRule.month)}-${padNumber(eventEntry.dateRule.day)}`;
  }

  if (eventEntry.dateRule?.ruleType === "last_weekday_of_month") {
    return resolveLastWeekdayOfMonth({
      year,
      month: Number(eventEntry.dateRule.month),
      isoWeekday: Number(eventEntry.dateRule.isoWeekday)
    });
  }

  throw new Error(`unsupported_event_date_rule:${eventEntry.eventKey}`);
}

function pickGradeBand(gradeBandScopes = []) {
  if (!Array.isArray(gradeBandScopes) || gradeBandScopes.length === 0 || gradeBandScopes.includes("all")) {
    return "upper_primary";
  }
  const preference = ["upper_primary", "middle_school", "high_school", "lower_primary"];
  return preference.find((item) => gradeBandScopes.includes(item)) || gradeBandScopes[0];
}

function pickBaseScenarioId(themeScenarioId = "") {
  const normalizedThemeScenarioId = normalizeText(themeScenarioId);
  return normalizedThemeScenarioId === "traffic_safety" ? "anti_drowning" : "traffic_safety";
}

function buildSampleDefinitions() {
  const assets = loadSchoolSafetyV2SourceAssets();
  const events = Array.isArray(assets.educationEventCalendar?.events)
    ? assets.educationEventCalendar.events
    : [];

  const packConfigs = {
    dismissal_1m: {
      recipientMode: "student_oral",
      timeOfDay: "08:00:00+08:00"
    },
    weekly_5m: {
      recipientMode: "parent_group",
      timeOfDay: "09:00:00+08:00"
    }
  };

  return events.flatMap((eventEntry) => {
    const eventDate = resolveEventIsoDate(eventEntry, SAMPLE_YEAR);
    const gradeBand = pickGradeBand(eventEntry.gradeBandScopes || []);
    return (eventEntry.packKindScopes || [])
      .filter((packKind) => packKind === "dismissal_1m" || packKind === "weekly_5m")
      .map((packKind) => {
        const baseScenarioId = pickBaseScenarioId(eventEntry.themeScenarioId);
        const packConfig = packConfigs[packKind];
        return {
          label: `${packKind}_${eventEntry.eventKey}_${eventDate}`,
          eventKey: eventEntry.eventKey,
          eventName: eventEntry.eventName,
          runtimeSupportStatus: eventEntry.runtimeSupportStatus || null,
          expectedThemeScenarioId: normalizeText(eventEntry.themeScenarioId) || null,
          expectedOpeningLeadExample: normalizeText(eventEntry.openingLeadExample) || null,
          scenarioId: baseScenarioId,
          selectedScenarioIds: [baseScenarioId],
          packKind,
          recipientMode: packConfig.recipientMode,
          gradeBand,
          timeContext: {
            requestTime: `${eventDate}T${packConfig.timeOfDay}`,
            timezone: "Asia/Shanghai"
          }
        };
      });
  });
}

function getDraftText(draft = null) {
  const source = draft?.draft || draft?.finalDraft || draft || {};
  const sections = Array.isArray(source.sections) ? source.sections : [];
  return [
    source.title,
    source.body,
    ...sections.map((section) => typeof section === "string" ? section : section?.content || section?.body)
  ].filter(Boolean).join("\n");
}

function extractChain(runMainChainBody = null) {
  const chain = runMainChainBody?.runtimeV2Formal?.chain || {};
  const nodeResults = chain.formalMainline?.nodeResults || chain.nodeResults || {};
  const firstDraft = nodeResults.firstDraft || {};
  const draftCheck = nodeResults.draftCheck || {};
  const repair = nodeResults.repair || {};
  const finisher = nodeResults.finisher || {};
  return {
    formalStatus: chain.formalStatus || null,
    failureStage: chain.failureStage || chain.formalMainline?.failureStage || null,
    failureReason: chain.failureReason || chain.formalMainline?.failureReason || null,
    firstDraft: firstDraft.generatedDraft || firstDraft.draft || null,
    draftCheckStatus: draftCheck.checkResult?.status || null,
    draftCheckIssues: draftCheck.checkResult?.issues || [],
    repairStatus: repair.status || null,
    finisherStatus: finisher.status || null,
    finalDraft: runMainChainBody?.finalDraft?.draft || finisher.generatedDraft || finisher.finalDraft || null,
    finalGuardrailAllowed: runMainChainBody?.finalGuardrailDecision?.allowed === true
  };
}

function findLatestCall(observedCalls = [], sampleLabel, nodeId) {
  for (let index = observedCalls.length - 1; index >= 0; index -= 1) {
    const item = observedCalls[index];
    if (item?.sampleLabel === sampleLabel && item?.nodeId === nodeId) {
      return item;
    }
  }
  return null;
}

function findSampleCalls(observedCalls = [], sampleLabel = "") {
  return observedCalls.filter((item) => item?.sampleLabel === sampleLabel);
}

function summarizeProviderCall(call = null) {
  if (!call || typeof call !== "object") {
    return null;
  }
  return {
    nodeId: call.nodeId || null,
    requestSummary: call.requestSummary || null,
    routeMeta: call.routeMeta || null,
    messageCharCount: JSON.stringify(call.messages || []).length
  };
}

function buildTimingBreakdown({
  sampleCalls = [],
  prepareElapsedMs = null,
  runMainChainElapsedMs = null,
  totalElapsedMs = null
} = {}) {
  const normalizedCalls = Array.isArray(sampleCalls) ? sampleCalls : [];
  const callEntries = normalizedCalls.map((call) => ({
    nodeId: call?.nodeId || null,
    elapsedMs: Number(call?.routeMeta?.elapsedMs) || 0
  }));
  const firstDraftCalls = callEntries.filter((item) => item.nodeId === "tr-v2.first_draft");
  const draftCheckCalls = callEntries.filter((item) => item.nodeId === "tr-v2.draft_check");
  const repairCalls = callEntries.filter((item) => item.nodeId === "tr-v2.repair");
  const finisherCalls = callEntries.filter((item) => item.nodeId === "tr-v2.finisher");
  const llmCallElapsedMs = callEntries.reduce((sum, item) => sum + item.elapsedMs, 0);
  const mainChainElapsedValue = Number(runMainChainElapsedMs) || 0;

  return {
    prepareElapsedMs,
    runMainChainElapsedMs,
    totalElapsedMs,
    llmCallCount: callEntries.length,
    llmCallElapsedMs,
    llmCallSequence: callEntries,
    firstDraftElapsedMs: firstDraftCalls.reduce((sum, item) => sum + item.elapsedMs, 0),
    draftCheckElapsedMs: draftCheckCalls.reduce((sum, item) => sum + item.elapsedMs, 0),
    draftCheckCallCount: draftCheckCalls.length,
    repairElapsedMs: repairCalls.reduce((sum, item) => sum + item.elapsedMs, 0),
    finisherElapsedMs: finisherCalls.reduce((sum, item) => sum + item.elapsedMs, 0),
    nonLlmMainChainElapsedMs: Math.max(0, mainChainElapsedValue - llmCallElapsedMs)
  };
}

function deriveEventFactSummary(sample, pack = {}) {
  if (pack.educationEventFactPresent !== true) {
    return {
      eventFactKey: null,
      eventName: null,
      runtimeSupportStatus: null
    };
  }

  const trace = pack.themePriorityTrace || {};
  return {
    eventFactKey: trace.eventKey || sample.eventKey || null,
    eventName: trace.eventName || sample.eventName || null,
    runtimeSupportStatus: trace.runtimeSupportStatus || sample.runtimeSupportStatus || null
  };
}

function renderMessages(messages = []) {
  return messages.map((message) => `${message.role}:\n${message.content}`).join("\n\n---\n\n");
}

function firstNonEmptyLine(text = "") {
  return String(text || "")
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .find(Boolean) || null;
}

function secondNonEmptyLine(text = "") {
  const lines = String(text || "")
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter(Boolean);
  return lines[1] || lines[0] || null;
}

function buildSummaryStats(samples = []) {
  return {
    sampleCount: samples.length,
    prepareReadyCount: samples.filter((item) => item.api.prepare.status === "ready").length,
    mainCompletedCount: samples.filter((item) => item.chain.formalStatus === "completed").length,
    finalAllowedCount: samples.filter((item) => item.chain.finalGuardrailAllowed === true).length,
    educationEventActivatedCount: samples.filter((item) => item.pack.educationEventActivated === true).length,
    openingAnchorCount: samples.filter((item) => (item.pack.openingPriorityPointIds || []).length > 0).length,
    themePriorityAppliedCount: samples.filter((item) => Boolean(item.pack.themePriorityTrace?.priorityThemeScenarioId)).length
  };
}

function buildReport(summary) {
  const lines = [];
  lines.push("# TraceWatch v2 教育节点全量真实基线");
  lines.push("");
  lines.push(`生成时间：${summary.generatedAt}`);
  lines.push(`Provider：${summary.provider.provider} / ${summary.provider.model} / ${summary.provider.apiUrlSummary}`);
  lines.push("");
  lines.push("## 汇总");
  lines.push("");
  lines.push(`- 样本数：${summary.stats.sampleCount}`);
  lines.push(`- prepare ready：${summary.stats.prepareReadyCount}`);
  lines.push(`- main-chain completed：${summary.stats.mainCompletedCount}`);
  lines.push(`- final guardrail allowed：${summary.stats.finalAllowedCount}`);
  lines.push(`- education_event 节点已激活：${summary.stats.educationEventActivatedCount}`);
  lines.push(`- opening anchor 生效：${summary.stats.openingAnchorCount}`);
  lines.push(`- priority theme 生效：${summary.stats.themePriorityAppliedCount}`);
  lines.push("");
  lines.push("## 总览");
  lines.push("");
  for (const item of summary.samples) {
    lines.push(`- ${item.label}`);
    lines.push(`  event=${item.event.eventKey} / ${item.event.eventName} / runtimeSupport=${item.event.runtimeSupportStatus || "null"}`);
    lines.push(`  packKind=${item.request.packKind} gradeBand=${item.request.gradeBand} recipientMode=${item.request.recipientMode}`);
    lines.push(`  prepare=${item.api.prepare.status} main=${item.chain.formalStatus || "null"} draftCheck=${item.chain.draftCheckStatus || "null"} repair=${item.chain.repairStatus || "null"} finisher=${item.chain.finisherStatus || "null"} finalAllowed=${item.chain.finalGuardrailAllowed}`);
    lines.push(`  selectedScenarioIds=${JSON.stringify(item.pack.selectedScenarioIds || [])} priorityTheme=${item.pack.themePriorityTrace?.priorityThemeScenarioId || "null"} openingAnchor=${JSON.stringify(item.pack.openingPriorityPointIds || [])}`);
    lines.push(`  firstDraft 开头=${JSON.stringify(item.outputs.firstDraftOpeningLine || null)}`);
    lines.push(`  timing prepare=${item.timing.prepareElapsedMs}ms main=${item.timing.runMainChainElapsedMs}ms total=${item.timing.totalElapsedMs}ms`);
  }

  for (const item of summary.samples) {
    lines.push("");
    lines.push(`## ${item.label}`);
    lines.push("");
    lines.push(`- requestTime: ${item.request.timeContext.requestTime}`);
    lines.push(`- event: ${item.event.eventKey} / ${item.event.eventName}`);
    lines.push(`- expectedThemeScenarioId: ${item.event.expectedThemeScenarioId || "null"}`);
    lines.push(`- runtimeSupportStatus: ${item.event.runtimeSupportStatus || "null"}`);
    lines.push(`- selectedScenarioIds(请求): ${JSON.stringify(item.request.selectedScenarioIds)}`);
    lines.push(`- selectedScenarioIds(运行期): ${JSON.stringify(item.pack.selectedScenarioIds || [])}`);
    lines.push(`- educationEventActivated: ${item.pack.educationEventActivated}`);
    lines.push(`- themePriorityTrace: ${JSON.stringify(item.pack.themePriorityTrace || null)}`);
    lines.push(`- openingPriorityPointIds: ${JSON.stringify(item.pack.openingPriorityPointIds || [])}`);
    lines.push(`- requiredCorePointIds: ${JSON.stringify(item.pack.requiredCorePointIds || [])}`);
    lines.push(`- prepareFailure: ${item.api.prepare.failureReason || "null"}`);
    lines.push(`- chainFailure: ${item.chain.failureReason || "null"}`);
    lines.push("");
    lines.push("### firstDraft prompt");
    lines.push("");
    lines.push("```text");
    lines.push(renderMessages(item.prompts.firstDraftMessages || []));
    lines.push("```");
    lines.push("");
    lines.push("### firstDraft");
    lines.push("");
    lines.push("```text");
    lines.push(item.outputs.firstDraftText || "null");
    lines.push("```");
    lines.push("");
    lines.push("### finalDraft");
    lines.push("");
    lines.push("```text");
    lines.push(item.outputs.finalDraftText || "null");
    lines.push("```");
  }

  return lines.join("\n");
}

async function main() {
  const providerConfig = resolveProviderConfig();
  if (!providerConfig.apiKey) {
    throw new Error("missing_provider_api_key");
  }

  const generatedAt = new Date().toISOString();
  const observedCalls = [];
  const sessionStore = createSessionStore({ responseContextTtlMs: 10 * 60 * 1000 });
  const server = createApp({
    sessionStore,
    assistantLlmClient: createRealAssistantClient({ observedCalls }),
    ...createSchoolSafetyV2RuntimeSupport({
      contextFactMode: "optional"
    })
  });
  const baseUrl = await listen(server);
  const samples = buildSampleDefinitions();
  const summary = {
    generatedAt,
    provider: {
      provider: providerConfig.provider,
      model: providerConfig.model,
      apiUrlSummary: summarizeApiUrl(providerConfig.apiUrl)
    },
    apiBaseUrl: baseUrl,
    samples: [],
    stats: null
  };

  try {
    for (const sample of samples) {
      const started = Date.now();
      currentSampleLabel = sample.label;
      const request = buildSchoolSafetyV2FormalRequest({
        requestId: `tracewatch_v2_education_event_full_${sample.label}_${Date.now()}`,
        scenarioId: sample.scenarioId,
        selectedScenarioIds: sample.selectedScenarioIds,
        packKind: sample.packKind,
        recipientMode: sample.recipientMode,
        gradeBand: sample.gradeBand,
        timeContext: sample.timeContext
      });
      const prepareStarted = Date.now();
      const prepare = await postJson(`${baseUrl}/api/v0/prepare`, request);
      const prepareElapsedMs = Date.now() - prepareStarted;
      const responseContextId = prepare.body?.responseContextId || null;
      const prepareView = prepare.body?.runtimeV2Formal?.prepare || {};
      const sessionRecord = responseContextId ? sessionStore.getResponseContext(responseContextId) : null;

      let runMainChain = { statusCode: null, body: null };
      let runMainChainElapsedMs = null;
      if (responseContextId) {
        const runMainChainStarted = Date.now();
        runMainChain = await postJson(`${baseUrl}/api/v0/run-main-chain`, { responseContextId });
        runMainChainElapsedMs = Date.now() - runMainChainStarted;
      }

      const runtimePlan = sessionRecord?.prepareContext?.activeContextV2?.runtimePlan || {};
      const generationObligations = runtimePlan.generationObligations || {};
      const admittedFactSnapshot = runtimePlan.admittedFactSnapshot || {};
      const admittedFacts = Array.isArray(admittedFactSnapshot.admittedFacts) ? admittedFactSnapshot.admittedFacts : [];
      const educationEventFact = admittedFacts.find((fact) => fact?.factType === "school_safety.calendar.education_event") || null;
      const firstDraftCall = findLatestCall(observedCalls, sample.label, "tr-v2.first_draft");
      const draftCheckCall = findLatestCall(observedCalls, sample.label, "tr-v2.draft_check");
      const repairCall = findLatestCall(observedCalls, sample.label, "tr-v2.repair");
      const finisherCall = findLatestCall(observedCalls, sample.label, "tr-v2.finisher");
      const chain = extractChain(runMainChain.body);
      const openingPriorityPointIds = Array.isArray(generationObligations.openingPriorityRequired)
        ? generationObligations.openingPriorityRequired.map((point) => point?.pointId).filter(Boolean)
        : [];
      const requiredCorePointIds = Array.isArray(generationObligations.requiredCorePoints)
        ? generationObligations.requiredCorePoints.map((point) => point?.pointId).filter(Boolean)
        : [];
      const themePriorityTrace = generationObligations.themePriorityTrace || null;
      const educationEventActivated = Boolean(
        educationEventFact
        || themePriorityTrace?.eventFactId
        || openingPriorityPointIds.some((pointId) => String(pointId || "").includes(".education_event."))
        || requiredCorePointIds.some((pointId) => String(pointId || "").includes(".education_event."))
      );
      const packCore = {
        educationEventActivated,
        educationEventFactPresent: Boolean(educationEventFact),
        educationEventFactId: educationEventFact?.factId || themePriorityTrace?.eventFactId || null,
        selectedScenarioIds: Array.isArray(generationObligations.selectedScenarioIds)
          ? generationObligations.selectedScenarioIds
          : [],
        themePriorityTrace,
        openingPriorityPointIds,
        requiredCorePointIds
      };
      const eventFactSummary = deriveEventFactSummary(sample, packCore);
      const firstDraftText = getDraftText(chain.firstDraft);
      const finalDraftText = getDraftText(chain.finalDraft);

      const result = {
        label: sample.label,
        event: {
          eventKey: sample.eventKey,
          eventName: sample.eventName,
          runtimeSupportStatus: sample.runtimeSupportStatus,
          expectedThemeScenarioId: sample.expectedThemeScenarioId,
          expectedOpeningLeadExample: sample.expectedOpeningLeadExample
        },
        request: sample,
        api: {
          prepare: {
            statusCode: prepare.statusCode,
            status: prepare.body?.status || null,
            responseContextIdPresent: Boolean(responseContextId),
            failureStage: prepareView.formalMainlineFailureStage || prepareView.failureStage || null,
            failureReason: prepareView.formalMainlineFailureReason || prepareView.failureReason || null
          },
          runMainChain: {
            statusCode: runMainChain.statusCode
          }
        },
        timing: {
          prepareElapsedMs,
          runMainChainElapsedMs,
          totalElapsedMs: Date.now() - started
        },
        pack: {
          ...packCore,
          ...eventFactSummary
        },
        provider: {
          firstDraft: firstDraftCall ? {
            requestSummary: firstDraftCall.requestSummary,
            routeMeta: firstDraftCall.routeMeta
          } : null,
          draftCheck: draftCheckCall ? {
            requestSummary: draftCheckCall.requestSummary,
            routeMeta: draftCheckCall.routeMeta
          } : null,
          repair: repairCall ? {
            requestSummary: repairCall.requestSummary,
            routeMeta: repairCall.routeMeta
          } : null,
          finisher: finisherCall ? {
            requestSummary: finisherCall.requestSummary,
            routeMeta: finisherCall.routeMeta
          } : null,
          callSequence: findSampleCalls(observedCalls, sample.label).map(summarizeProviderCall).filter(Boolean)
        },
        prompts: {
          firstDraftMessages: firstDraftCall?.messages || [],
          draftCheckMessages: draftCheckCall?.messages || [],
          repairMessages: repairCall?.messages || [],
          finisherMessages: finisherCall?.messages || []
        },
        timingBreakdown: buildTimingBreakdown({
          sampleCalls: findSampleCalls(observedCalls, sample.label),
          prepareElapsedMs,
          runMainChainElapsedMs,
          totalElapsedMs: Date.now() - started
        }),
        chain,
        outputs: {
          firstDraftText,
          finalDraftText,
          firstDraftTitle: chain.firstDraft?.title || null,
          finalDraftTitle: chain.finalDraft?.title || null,
          firstDraftOpeningLine: secondNonEmptyLine(firstDraftText),
          finalDraftOpeningLine: secondNonEmptyLine(finalDraftText),
          firstDraftFirstLine: firstNonEmptyLine(firstDraftText),
          finalDraftFirstLine: firstNonEmptyLine(finalDraftText)
        }
      };

      summary.samples.push(result);
      process.stdout.write(
        `[education-event-full-real] ${sample.label} prepare=${result.api.prepare.status} main=${result.chain.formalStatus || "null"} `
        + `draftCheck=${result.chain.draftCheckStatus || "null"} finalAllowed=${result.chain.finalGuardrailAllowed} `
        + `eventFact=${result.pack.educationEventFactPresent} priorityTheme=${result.pack.themePriorityTrace?.priorityThemeScenarioId || "null"} `
        + `themes=${JSON.stringify(result.pack.selectedScenarioIds)}\n`
      );
    }

    summary.stats = buildSummaryStats(summary.samples);
    ensureDir(OUT_JSON);
    fs.writeFileSync(OUT_JSON, `${JSON.stringify(summary, null, 2)}\n`);
    fs.writeFileSync(OUT_REPORT, `${buildReport(summary)}\n`);
    process.stdout.write(`[education-event-full-real] json=${OUT_JSON}\n`);
    process.stdout.write(`[education-event-full-real] report=${OUT_REPORT}\n`);
  } finally {
    currentSampleLabel = null;
    await new Promise((resolve) => server.close(resolve));
  }
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`[education-event-full-real] failed: ${error.stack || error.message || String(error)}\n`);
    process.exitCode = 1;
  });
}

module.exports = {
  main,
  buildSampleDefinitions
};
