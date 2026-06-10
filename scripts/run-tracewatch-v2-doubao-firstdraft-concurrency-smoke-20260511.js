"use strict";

const fs = require("node:fs");
const path = require("node:path");

const { createRuntimeV2Dependencies } = require("../api/runtime-v2-routes");
const { prepareRuntimeV2Session, createSessionStore } = require("../modules/runtime-v2");
const { runRuntimeV2FormalMainChain } = require("../modules/tr-v2/orchestrator");
const {
  createDeploymentBoundAssistantLlmClient,
  resolveDeploymentBinding
} = require("../modules/runtime-v2/deployment-assistant-client");
const {
  createSchoolSafetyV2RuntimeSupport,
  buildSchoolSafetyV2FormalRequest,
  loadSchoolSafetyV2SourceAssets
} = require("../packs/school-safety-v2");
const {
  createSchoolWeatherFactProvider
} = require("../packs/school-safety-v2/providers/school-weather-fact-provider");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const OUTPUT_DIR = path.join(
  PROJECT_ROOT,
  "test-results",
  "tracewatch-v2-doubao-firstdraft-concurrency-smoke-20260511"
);
const TIMEZONE = "Asia/Shanghai";
const WORKBENCH_REAL_WEATHER_PRESET = "real_strict";
const WEATHER_FACT_TYPE = "school_safety.weather.current_condition";
const SAMPLE_REQUEST_TIME = "2026-05-11T17:30:00+08:00";
const PROHIBITED_SCENE_WORDS = ["放学", "离校", "回家", "到家"];
const DEFAULT_BINDING_FILE_PATH = process.env.TAD_OS_PROVIDER_BINDING_FILE
  || "/Users/rick/.codex/secrets/tad-os-runtime-provider.env";
const DOUBAO_BINDING_FILE_PATH = path.join(OUTPUT_DIR, "binding-first-draft-doubao.env");
const DEFAULT_CONCURRENCY = 6;
const DEFAULT_RUNS_PER_SAMPLE = 4;

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function writeJson(filePath, value) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function writeText(filePath, text) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, text, "utf8");
}

function buildDoubaoFirstDraftBindingFile() {
  const baseContent = fs.readFileSync(DEFAULT_BINDING_FILE_PATH, "utf8");
  const overrideContent = [
    "",
    "# TraceWatch Doubao firstDraft smoke override",
    "export TAD_OS_PROVIDER_KIND_FIRST_DRAFT='openai-compatible'",
    "export TAD_OS_PROVIDER_BASE_URL_FIRST_DRAFT='https://ark.cn-beijing.volces.com/api/coding/v3/chat/completions'",
    "export TAD_OS_PROVIDER_AUTH_MODE_FIRST_DRAFT='bearer'",
    "export TAD_OS_MODEL_FIRST_DRAFT='doubao-seed-2-0-lite-260215'",
    ""
  ].join("\n");
  writeText(DOUBAO_BINDING_FILE_PATH, `${baseContent.trimEnd()}\n${overrideContent}`);
}

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function compactObject(value = {}) {
  return Object.fromEntries(
    Object.entries(value).filter(([, item]) => {
      if (item === null || item === undefined) {
        return false;
      }
      if (typeof item === "string") {
        return item.trim().length > 0;
      }
      if (Array.isArray(item)) {
        return item.length > 0;
      }
      if (typeof item === "object") {
        return Object.keys(item).length > 0;
      }
      return true;
    })
  );
}

function uniqueList(items = []) {
  return Array.from(new Set((Array.isArray(items) ? items : []).map(normalizeText).filter(Boolean)));
}

function slugify(value) {
  const normalized = normalizeText(value)
    .replace(/[^\p{L}\p{N}]+/gu, "_")
    .replace(/^_+|_+$/gu, "")
    .slice(0, 120);
  return normalized || `sample_${Date.now()}`;
}

function formatChinaLocalIso(date = new Date()) {
  const formatter = new Intl.DateTimeFormat("sv-SE", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  });
  const parts = Object.fromEntries(
    formatter.formatToParts(date)
      .filter((item) => item.type !== "literal")
      .map((item) => [item.type, item.value])
  );
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}+08:00`;
}

function inferGradeBand(grade) {
  const value = Number(grade);
  if (!Number.isInteger(value) || value <= 0) {
    return null;
  }
  if (value <= 3) return "lower_primary";
  if (value <= 6) return "upper_primary";
  if (value <= 9) return "middle_school";
  return "high_school";
}

function inferGradeBandLabel(grade) {
  const band = inferGradeBand(grade);
  return {
    lower_primary: "小学低年级",
    upper_primary: "小学高年级",
    middle_school: "初中",
    high_school: "高中"
  }[band] || null;
}

function buildWeatherSignalsFromText(text = "") {
  const normalized = normalizeText(text);
  const signals = new Set();

  if (!normalized) {
    return [];
  }
  if (/(雨|阵雨|雷雨|雷阵雨|冻雨)/u.test(normalized)) {
    signals.add("rain");
    signals.add("slippery");
  }
  if (/(中雨|大雨|暴雨|强阵雨|雷暴雨)/u.test(normalized)) {
    signals.add("heavy_rain");
    signals.add("waterlogging");
  }
  if (/(雷雨|雷阵雨|雷暴)/u.test(normalized)) {
    signals.add("thunderstorm");
  }
  if (/雪/u.test(normalized)) {
    signals.add("snow");
    signals.add("slippery");
  }
  if (/(冰|结冰|冰冻|霜冻|冻雨)/u.test(normalized)) {
    signals.add("ice");
    signals.add("icy");
    signals.add("slippery");
  }
  if (/冻雨/u.test(normalized)) {
    signals.add("freezing_rain");
  }
  if (/(雾|霾|能见度)/u.test(normalized)) {
    signals.add("fog");
    signals.add("low_visibility");
  }
  if (/(高温|酷热|炎热|热浪)/u.test(normalized)) {
    signals.add("high_temperature");
  }
  if (/(大风|强风|阵风|狂风|风很大)/u.test(normalized)) {
    signals.add("strong_wind");
  }

  return Array.from(signals);
}

function inferWeatherSignalsFromResolvedValue(weatherValue = {}) {
  const signalSet = new Set(
    Array.isArray(weatherValue.signals)
      ? weatherValue.signals.map((item) => normalizeText(item)).filter(Boolean)
      : []
  );
  const wetValues = [weatherValue.precipitation, weatherValue.rain, weatherValue.showers]
    .map((item) => Number(item))
    .filter((item) => Number.isFinite(item));
  if (wetValues.some((item) => item > 0)) {
    signalSet.add("rain");
    signalSet.add("slippery");
  }
  if (wetValues.length > 0 && Math.max(...wetValues) >= 5) {
    signalSet.add("waterlogging");
  }
  const textCandidates = [
    weatherValue.condition,
    weatherValue.shortText,
    weatherValue.wind,
    ...(Array.isArray(weatherValue.phenomena) ? weatherValue.phenomena : [])
  ];
  for (const text of textCandidates) {
    for (const signal of buildWeatherSignalsFromText(text)) {
      signalSet.add(signal);
    }
  }
  return Array.from(signalSet);
}

function buildWorkbenchRealWeatherFact({ weatherResult = {}, regionLabel = "" } = {}) {
  const weatherValue = weatherResult.value || {};
  const signals = inferWeatherSignalsFromResolvedValue(weatherValue);
  const condition = weatherValue.condition || null;
  const summary = weatherValue.shortText || (condition ? `${regionLabel || "当前地区"}当前天气为${condition}` : null);
  const precipitation = Number.isFinite(Number(weatherValue.precipitation)) ? Number(weatherValue.precipitation) : null;
  const rain = Number.isFinite(Number(weatherValue.rain)) ? Number(weatherValue.rain) : null;
  const showers = Number.isFinite(Number(weatherValue.showers)) ? Number(weatherValue.showers) : null;

  return {
    schemaVersion: "tad_os_fact_admission_snapshot_v2",
    admittedFacts: [
      {
        factId: `school_safety.weather.current.tracewatch.real.${Date.now()}`,
        factType: WEATHER_FACT_TYPE,
        admissionState: "ready",
        generationAllowed: true,
        attributes: compactObject({
          scopeLevel: "city",
          condition,
          signals,
          precipitation,
          rain,
          showers,
          regionLabel: regionLabel || null
        }),
        modelFacingSummary: summary
      }
    ],
    blockedFacts: [],
    factSources: ["provider:school_safety_v2_tracewatch_weather_real"],
    preferredFactSource: "school_safety_v2_tracewatch_weather_real",
    decisionSource: "school_safety_v2_tracewatch_weather_real"
  };
}

async function resolveRealWeather({ sample, weatherProvider }) {
  const regionLabel = normalizeText(sample.district)
    || normalizeText(sample.city)
    || normalizeText(sample.province)
    || "当前地区";
  const weatherContext = {
    region: compactObject({
      countryCode: "CN",
      provinceName: normalizeText(sample.province) || null,
      cityName: normalizeText(sample.city) || null,
      districtName: normalizeText(sample.district) || null
    }),
    regionLabel,
    requestTime: sample.requestTimeLocal || SAMPLE_REQUEST_TIME,
    timeFact: {}
  };
  const weatherResult = await weatherProvider.resolveWeatherNow(weatherContext);
  const weatherResolution = {
    mode: WORKBENCH_REAL_WEATHER_PRESET,
    sourceState: weatherResult?.sourceState || "unavailable",
    reasonCode: weatherResult?.reasonCode || null,
    failureCategory: weatherResult?.failureCategory || null,
    checkedAt: weatherResult?.checkedAt || null,
    sourceUrl: weatherResult?.sourceUrl || null,
    providerAudit: weatherResult?.providerAudit || null,
    providerAttempts: Array.isArray(weatherResult?.providerAttempts) ? weatherResult.providerAttempts : [],
    value: weatherResult?.value || null,
    inferredSignals: inferWeatherSignalsFromResolvedValue(weatherResult?.value || {})
  };

  if (weatherResult?.sourceState !== "verified" || weatherResult?.matched !== true || !weatherResult?.value) {
    return {
      ok: false,
      contextFactAdmission: null,
      weatherResolution
    };
  }

  return {
    ok: true,
    contextFactAdmission: buildWorkbenchRealWeatherFact({
      weatherResult,
      regionLabel
    }),
    weatherResolution
  };
}

function getDraftText(draft = null) {
  if (!draft || typeof draft !== "object") {
    return "";
  }
  const parts = [];
  if (typeof draft.title === "string" && draft.title.trim()) {
    parts.push(draft.title.trim());
  }
  if (typeof draft.body === "string" && draft.body.trim()) {
    parts.push(draft.body.trim());
  }
  const sections = Array.isArray(draft.sections) ? draft.sections : [];
  for (const section of sections) {
    if (typeof section === "string" && section.trim()) {
      parts.push(section.trim());
      continue;
    }
    if (section && typeof section === "object") {
      if (typeof section.title === "string" && section.title.trim()) {
        parts.push(section.title.trim());
      }
      if (typeof section.body === "string" && section.body.trim()) {
        parts.push(section.body.trim());
      }
      if (typeof section.content === "string" && section.content.trim()) {
        parts.push(section.content.trim());
      }
    }
  }
  return parts.join("\n");
}

function splitSentences(text = "") {
  return normalizeText(text)
    .split(/(?<=[。！？!?])/u)
    .map((item) => item.trim())
    .filter(Boolean);
}

function extractOpeningText(text = "", sentenceCount = 2) {
  return splitSentences(text).slice(0, sentenceCount).join("");
}

function extractParagraphs(text = "") {
  return normalizeText(text)
    .split(/\n{2,}/u)
    .map((item) => item.trim())
    .filter(Boolean);
}

function buildWeatherKeywords(weather = {}) {
  const keywords = new Set();
  if (weather?.condition) {
    keywords.add(weather.condition);
    for (const signal of buildWeatherSignalsFromText(weather.condition)) {
      if (signal === "rain") keywords.add("雨");
      if (signal === "slippery") keywords.add("路滑");
      if (signal === "fog") keywords.add("雾");
      if (signal === "low_visibility") keywords.add("能见度");
      if (signal === "high_temperature") keywords.add("高温");
      if (signal === "strong_wind") keywords.add("大风");
    }
  }
  for (const signal of Array.isArray(weather?.signals) ? weather.signals : []) {
    if (signal === "rain") keywords.add("雨");
    if (signal === "slippery") keywords.add("路滑");
    if (signal === "fog") keywords.add("雾");
    if (signal === "low_visibility") keywords.add("能见度");
    if (signal === "high_temperature") keywords.add("高温");
    if (signal === "strong_wind") keywords.add("大风");
  }
  return Array.from(keywords);
}

function analyzeOpeningWeatherMention(finalDraft = null, admittedWeather = null) {
  const text = getDraftText(finalDraft);
  const opening = extractOpeningText(text, 2);
  const keywords = buildWeatherKeywords(admittedWeather);
  return {
    openingText: opening,
    mentioned: keywords.some((keyword) => keyword && opening.includes(keyword)),
    keywords
  };
}

function analyzeTitleCompliance(draft = null) {
  const title = normalizeText(draft?.title);
  return {
    title,
    compliant: /^\{[^{}]+\}$/u.test(title)
  };
}

function analyzeMultiThemeStructure(sample, finalDraft = null) {
  const text = getDraftText(finalDraft);
  const paragraphs = extractParagraphs(text);
  const bracketCount = (text.match(/【[^】]{1,12}】/gu) || []).length;
  const transitionCount = (text.match(/另外|同时|还要|还有|再说|也要|也别忘了/gu) || []).length;
  const themeCount = Array.isArray(sample.selectedScenarioIds) ? sample.selectedScenarioIds.length : 1;
  const segmented = themeCount <= 1 ? null : paragraphs.length >= Math.min(themeCount, 2) && bracketCount >= Math.min(themeCount, 2);
  const obviousTransition = themeCount <= 1 ? null : (transitionCount > 0 || bracketCount >= themeCount);
  return {
    themeCount,
    paragraphs: paragraphs.length,
    bracketCount,
    transitionCount,
    segmented,
    obviousTransition
  };
}

function analyzeForbiddenSceneWords(text = "") {
  const hits = PROHIBITED_SCENE_WORDS.filter((word) => text.includes(word));
  const fabricatedWitnessLikeHits = [];
  for (const pattern of ["刚才", "刚刚", "一路上", "校门口车很多", "老师看到", "我看到", "眼前这会儿"]) {
    if (text.includes(pattern)) {
      fabricatedWitnessLikeHits.push(pattern);
    }
  }
  return {
    hits,
    fabricatedWitnessLikeHits,
    violated: hits.length > 0 || fabricatedWitnessLikeHits.length > 0
  };
}

function normalizeExecutionBinding(call = null) {
  return call?.requestConfigSummary || null;
}

function pickObservedCall(observedCalls = [], nodeId = "") {
  return observedCalls.find((item) => item.nodeId === nodeId) || null;
}

function buildObservedCallRecord({ args = {}, result = null }) {
  const messages = Array.isArray(args.messages) ? args.messages : [];
  return compactObject({
    nodeId: normalizeText(args?.config?.nodeId) || null,
    requestConfigSummary: result?.routeMeta?.requestConfigSummary || null,
    routeMeta: result?.routeMeta || null,
    messageCount: messages.length,
    systemMessage: messages.find((item) => item?.role === "system")?.content || null,
    userMessage: messages.find((item) => item?.role === "user")?.content || null
  });
}

function extractAdmittedFacts(sessionRecord = null) {
  const admittedFacts = sessionRecord?.prepareContext?.preparedRequestV2?.requestContext?.admittedFactSnapshot?.admittedFacts || [];
  const weatherFact = admittedFacts.find((fact) => fact?.factType === WEATHER_FACT_TYPE) || null;
  return {
    weather: weatherFact
      ? {
          factId: weatherFact.factId || null,
          condition: weatherFact.attributes?.condition || null,
          signals: Array.isArray(weatherFact.attributes?.signals) ? weatherFact.attributes.signals.slice() : [],
          summary: weatherFact.modelFacingSummary || null
        }
      : null,
    allFacts: admittedFacts
  };
}

function buildRequestInfo({ sample, requestId }) {
  return {
    requestId,
    selectedScenarioIds: sample.selectedScenarioIds.slice(),
    packKind: sample.packKind,
    recipientMode: sample.recipientMode,
    grade: sample.grade,
    gradeBand: inferGradeBand(sample.grade),
    gradeBandLabel: inferGradeBandLabel(sample.grade),
    province: sample.province,
    city: sample.city,
    district: sample.district || null,
    requestTimeLocal: sample.requestTimeLocal
  };
}

function buildPrepareSummary(prepareSession = null, sessionRecord = null, elapsedMs = null) {
  const response = prepareSession?.response || {};
  const formalPrepare = response?.runtimeV2Formal?.prepare || null;
  return {
    status: response?.status || null,
    responseContextId: response?.responseContextId || null,
    prepareElapsedMs: elapsedMs,
    formalPrepare: formalPrepare
      ? {
          formalStatus: formalPrepare.formalStatus || null,
          formalMainlineStatus: formalPrepare.formalMainline?.status || formalPrepare.formalMainlineStatus || null,
          formalMainlineFailureStage: formalPrepare.formalMainline?.failureStage || formalPrepare.formalMainlineFailureStage || null,
          formalMainlineFailureReason: formalPrepare.formalMainline?.failureReason || formalPrepare.formalMainlineFailureReason || null,
          preparedRequestSummary: formalPrepare.preparedRequestSummary || null,
          activeContextV2Summary: formalPrepare.activeContextV2Summary || null,
          bundleSummaryV2: formalPrepare.formalMainline?.bundleSummaryV2 || formalPrepare.bundleSummaryV2 || null
        }
      : null,
    activeContext: sessionRecord?.prepareContext?.activeContextV2 || null,
    runtimeExecutionBundle: sessionRecord?.prepareContext?.runtimeExecutionBundleV2 || null
  };
}

function buildMainChainSummary(chainResult = null, elapsedMs = null, totalElapsedMs = null) {
  const formalChain = chainResult?.runtimeV2Formal?.chain || null;
  const nodeResults = formalChain?.formalMainline?.nodeResults || formalChain?.nodeResults || null;
  const finalGuardrail = chainResult?.finalGuardrailDecision || null;
  const formalStatus = formalChain?.formalStatus || (chainResult?.finalDraft?.draft ? "completed" : "failed");
  return {
    formalStatus,
    deliveryStatus: finalGuardrail ? (finalGuardrail.allowed ? "deliverable" : "blocked") : "unknown",
    runMainChainElapsedMs: elapsedMs,
    totalElapsedMs,
    failureStage: formalChain?.failureStage || formalChain?.formalMainline?.failureStage || finalGuardrail?.failureStage || null,
    failureReason: formalChain?.failureReason || formalChain?.formalMainline?.failureReason || finalGuardrail?.failureReason || null,
    runtimeStrategyPack: nodeResults?.finisher?.runtimeStrategyPack || null,
    deliveryDiagnostics: chainResult?.deliveryDiagnostics || null,
    finalGuardrail
  };
}

function buildNodeExecutionSummary(nodeResult = null, observedCall = null, promptOverride = null) {
  if (!nodeResult) {
    return null;
  }
  const requestConfigSummary = normalizeExecutionBinding(observedCall);
  return compactObject({
    nodeId: nodeResult.nodeId || observedCall?.nodeId || null,
    status: nodeResult.status || null,
    failureClass: nodeResult.failureClass || null,
    failureReason: nodeResult.failureReason || null,
    routeMeta: observedCall?.routeMeta || null,
    requestConfigSummary,
    prompt: promptOverride || null,
    checkResult: nodeResult.checkResult || null,
    generatedDraft: nodeResult.generatedDraft || null,
    repairedDraft: nodeResult.repairedDraft || null,
    finalDraft: nodeResult.finalDraft || null
  });
}

function buildProblemAttribution({
  weatherOk,
  weatherResolution,
  prepareSession,
  chainResult,
  nodeResults,
  finalGuardrail
}) {
  if (!weatherOk) {
    return {
      phase: "weather_entry",
      category: weatherResolution?.failureCategory || "weather_unavailable",
      reason: weatherResolution?.reasonCode || "weather_not_verified"
    };
  }
  if (prepareSession?.response?.status !== "ready") {
    return {
      phase: "prepare",
      category: "prepare_failed",
      reason: prepareSession?.response?.runtimeV2Formal?.prepare?.failureReason
        || prepareSession?.response?.errors?.[0]?.message
        || "prepare_failed"
    };
  }
  const firstDraft = nodeResults?.firstDraft || null;
  if (firstDraft?.status === "failed") {
    return {
      phase: "firstDraft",
      category: firstDraft.failureClass || "first_draft_execution_failed",
      reason: firstDraft.failureReason || "first_draft_execution_failed"
    };
  }
  const draftCheck = nodeResults?.draftCheck || null;
  if (draftCheck?.status === "failed") {
    return {
      phase: "draftCheck",
      category: draftCheck.failureClass || "draft_check_execution_failed",
      reason: draftCheck.failureReason || "draft_check_execution_failed"
    };
  }
  const repair = nodeResults?.repair || null;
  if (repair?.status === "failed") {
    return {
      phase: "repair",
      category: repair.failureClass || "repair_execution_failed",
      reason: repair.failureReason || "repair_execution_failed"
    };
  }
  const postFinisherCheck = nodeResults?.postFinisherCheck || null;
  if (postFinisherCheck?.status === "failed") {
    return {
      phase: "postFinisherCheck",
      category: postFinisherCheck.failureClass || "post_finisher_check_failed",
      reason: postFinisherCheck.failureReason || "post_finisher_check_failed"
    };
  }
  if (finalGuardrail?.allowed === false) {
    return {
      phase: "finalGuardrail",
      category: "final_guardrail_blocked",
      reason: finalGuardrail.failureReason || finalGuardrail.decisionCode || "final_guardrail_blocked"
    };
  }
  return {
    phase: "completed",
    category: "completed",
    reason: "completed"
  };
}

function buildConclusion({
  sample,
  admittedFacts,
  firstDraft,
  finalDraft,
  openingWeather,
  multiTheme,
  titleCompliance,
  prohibitedScene
}) {
  const effectiveDraft = finalDraft || firstDraft || null;
  const finalText = getDraftText(effectiveDraft);
  const admittedWeather = admittedFacts?.weather || null;
  const weatherAbnormal = Array.isArray(admittedWeather?.signals)
    && admittedWeather.signals.some((signal) => ["rain", "slippery", "fog", "low_visibility", "high_temperature", "strong_wind", "heavy_rain"].includes(signal));
  return {
    firstDraftModelBoundToFirstDraftSlot: null,
    draftCheckModelBoundToDraftCheckSlot: null,
    weatherEnteredAdmittedFacts: Boolean(admittedWeather),
    abnormalWeatherEnteredOpeningFirstTwoSentences: weatherAbnormal ? openingWeather.mentioned : null,
    multiThemeSegmentedClearly: multiTheme.segmented,
    multiThemeHasObviousTransition: multiTheme.obviousTransition,
    titleUsesBraces: titleCompliance.compliant,
    fabricatedFactAssessment: prohibitedScene.fabricatedWitnessLikeHits.length > 0 ? "pending_review" : "not_observed",
    prohibitedSceneWordsDetected: prohibitedScene.hits,
    prohibitedWitnessLikePhrases: prohibitedScene.fabricatedWitnessLikeHits,
    forbiddenSceneViolated: prohibitedScene.violated,
    finalDraftPreview: finalText.slice(0, 220)
  };
}

function compareBindingAgainstDeployment(bindingConfig = null, deploymentBinding = null) {
  if (!bindingConfig) {
    return {
      matched: null,
      expected: null
    };
  }
  const slotKey = bindingConfig.bindingSlotKey || null;
  const expectedNodeBinding = slotKey ? deploymentBinding?.nodeBindings?.[slotKey] || null : null;
  const expected = compactObject({
    slotKey,
    providerKind: expectedNodeBinding?.providerKind || deploymentBinding?.providerKind || null,
    providerBaseUrl: expectedNodeBinding?.providerBaseUrl || deploymentBinding?.providerBaseUrl || null,
    modelName: expectedNodeBinding?.modelName || null
  });
  const matched = Boolean(
    slotKey
    && bindingConfig.modelName
    && expected.modelName
    && bindingConfig.modelName === expected.modelName
    && (!expected.providerKind || expected.providerKind === bindingConfig.provider)
  );
  return {
    matched,
    expected
  };
}

function classifyWeatherBucket(weather = null) {
  const signals = Array.isArray(weather?.signals) ? weather.signals : [];
  const condition = normalizeText(weather?.condition);
  if (signals.some((signal) => ["fog", "low_visibility", "strong_wind", "high_temperature"].includes(signal))) {
    return "abnormal_other";
  }
  if (signals.some((signal) => ["rain", "slippery", "heavy_rain", "waterlogging"].includes(signal))) {
    return "rain";
  }
  if (condition) {
    return "normal";
  }
  return "unknown";
}

function buildMarkdownReport(sampleResult) {
  const lines = [];
  lines.push(`# ${sampleResult.testName}`);
  lines.push("");
  lines.push(`- 样本标识：${sampleResult.sampleId}`);
  lines.push(`- 请求标识：${sampleResult.requestId}`);
  lines.push(`- 运行时间：${sampleResult.request.requestTimeLocal}`);
  lines.push(`- packKind：${sampleResult.request.packKind}`);
  lines.push(`- scenario：${sampleResult.request.selectedScenarioIds.join(" + ")}`);
  lines.push(`- grade：${sampleResult.request.grade}（${sampleResult.request.gradeBandLabel || "未知"}）`);
  lines.push(`- recipientMode：${sampleResult.request.recipientMode}`);
  lines.push(`- 地区：${[sampleResult.request.province, sampleResult.request.city, sampleResult.request.district].filter(Boolean).join(" / ")}`);
  lines.push("");

  lines.push("## 1. 请求信息");
  lines.push("");
  lines.push("```json");
  lines.push(JSON.stringify(sampleResult.request, null, 2));
  lines.push("```");
  lines.push("");

  lines.push("## 2. 天气信息");
  lines.push("");
  lines.push("```json");
  lines.push(JSON.stringify({
    weatherResolution: sampleResult.weather.weatherResolution,
    admittedFactsWeather: sampleResult.weather.admittedFactsWeather
  }, null, 2));
  lines.push("```");
  lines.push("");

  lines.push("## 3. Prepare 结果");
  lines.push("");
  lines.push("```json");
  lines.push(JSON.stringify(sampleResult.prepare, null, 2));
  lines.push("```");
  lines.push("");

  lines.push("## 4. Main Chain 结果");
  lines.push("");
  lines.push("```json");
  lines.push(JSON.stringify(sampleResult.mainChain, null, 2));
  lines.push("```");
  lines.push("");

  lines.push("## 5. 耗时拆解");
  lines.push("");
  lines.push("```json");
  lines.push(JSON.stringify(sampleResult.timingBreakdown, null, 2));
  lines.push("```");
  lines.push("");

  lines.push("## 6. 节点模型绑定");
  lines.push("");
  lines.push("```json");
  lines.push(JSON.stringify(sampleResult.nodeBindings, null, 2));
  lines.push("```");
  lines.push("");

  lines.push("## 7. firstDraft Prompt");
  lines.push("");
  lines.push("### system");
  lines.push("");
  lines.push("```text");
  lines.push(sampleResult.firstDraftPrompt.system || "");
  lines.push("```");
  lines.push("");
  lines.push("### user");
  lines.push("");
  lines.push("```text");
  lines.push(sampleResult.firstDraftPrompt.user || "");
  lines.push("```");
  lines.push("");

  lines.push("## 8. firstDraft 实际内容");
  lines.push("");
  lines.push("```text");
  lines.push(getDraftText(sampleResult.firstDraft) || "");
  lines.push("```");
  lines.push("");

  lines.push("## 9. draftCheck / repair / finalGuardrail");
  lines.push("");
  lines.push("```json");
  lines.push(JSON.stringify({
    draftCheck: sampleResult.draftCheck,
    repair: sampleResult.repair,
    finalGuardrail: sampleResult.finalGuardrail
  }, null, 2));
  lines.push("```");
  lines.push("");

  lines.push("## 10. finalDraft 实际内容");
  lines.push("");
  lines.push("```text");
  lines.push(getDraftText(sampleResult.finalDraft) || "");
  lines.push("```");
  lines.push("");

  lines.push("## 11. 归因与结论");
  lines.push("");
  lines.push("```json");
  lines.push(JSON.stringify({
    attribution: sampleResult.attribution,
    conclusion: sampleResult.conclusion
  }, null, 2));
  lines.push("```");
  lines.push("");

  lines.push("## 12. 原始返回");
  lines.push("");
  lines.push("```json");
  lines.push(JSON.stringify(sampleResult.raw, null, 2));
  lines.push("```");
  lines.push("");

  return `${lines.join("\n")}\n`;
}

function summarizePrompt(prompt = "") {
  return normalizeText(prompt).slice(0, 220);
}

function buildSampleDefinitions() {
  return [
    {
      sampleKey: "S01",
      testName: "低年级交通-北京-晴",
      selectedScenarioIds: ["traffic_safety"],
      packKind: "dismissal_1m",
      recipientMode: "student_oral",
      grade: 2,
      province: "北京市",
      city: "北京市",
      district: "",
      requestTimeLocal: SAMPLE_REQUEST_TIME,
      stabilityTarget: true
    },
    {
      sampleKey: "S02",
      testName: "高年级防溺水-杭州-多云",
      selectedScenarioIds: ["anti_drowning"],
      packKind: "dismissal_1m",
      recipientMode: "student_oral",
      grade: 5,
      province: "浙江省",
      city: "杭州市",
      district: "",
      requestTimeLocal: SAMPLE_REQUEST_TIME,
      stabilityTarget: false
    },
    {
      sampleKey: "S03",
      testName: "初中消防-重庆-阴",
      selectedScenarioIds: ["fire_emergency_safety"],
      packKind: "dismissal_1m",
      recipientMode: "student_oral",
      grade: 8,
      province: "重庆市",
      city: "重庆市",
      district: "",
      requestTimeLocal: SAMPLE_REQUEST_TIME,
      stabilityTarget: true
    },
    {
      sampleKey: "S04",
      testName: "高中心理健康-哈尔滨-多云",
      selectedScenarioIds: ["mental_health"],
      packKind: "dismissal_1m",
      recipientMode: "student_oral",
      grade: 11,
      province: "黑龙江省",
      city: "哈尔滨市",
      district: "",
      requestTimeLocal: SAMPLE_REQUEST_TIME,
      stabilityTarget: true
    },
    {
      sampleKey: "S05",
      testName: "高年级食品安全-昆明-小雨",
      selectedScenarioIds: ["food_safety"],
      packKind: "dismissal_1m",
      recipientMode: "student_oral",
      grade: 5,
      province: "云南省",
      city: "昆明市",
      district: "",
      requestTimeLocal: SAMPLE_REQUEST_TIME,
      stabilityTarget: false
    },
    {
      sampleKey: "S06",
      testName: "初中网络安全-广州-多云",
      selectedScenarioIds: ["network_safety"],
      packKind: "dismissal_1m",
      recipientMode: "student_oral",
      grade: 8,
      province: "广东省",
      city: "广州市",
      district: "",
      requestTimeLocal: SAMPLE_REQUEST_TIME,
      stabilityTarget: false
    },
    {
      sampleKey: "S07",
      testName: "高中多主题-深圳-交通+防溺水",
      selectedScenarioIds: ["traffic_safety", "anti_drowning"],
      packKind: "dismissal_1m",
      recipientMode: "student_oral",
      grade: 11,
      province: "广东省",
      city: "深圳市",
      district: "",
      requestTimeLocal: SAMPLE_REQUEST_TIME,
      stabilityTarget: true
    },
    {
      sampleKey: "S08",
      testName: "高年级多主题-福州-交通+食品",
      selectedScenarioIds: ["traffic_safety", "food_safety"],
      packKind: "dismissal_1m",
      recipientMode: "student_oral",
      grade: 5,
      province: "福建省",
      city: "福州市",
      district: "",
      requestTimeLocal: SAMPLE_REQUEST_TIME,
      stabilityTarget: false
    },
    {
      sampleKey: "S09",
      testName: "初中多主题-成都-消防+活动",
      selectedScenarioIds: ["fire_emergency_safety", "activity_sports_safety"],
      packKind: "dismissal_1m",
      recipientMode: "student_oral",
      grade: 8,
      province: "四川省",
      city: "成都市",
      district: "",
      requestTimeLocal: SAMPLE_REQUEST_TIME,
      stabilityTarget: false
    }
  ];
}

async function probeAdditionalAbnormalWeatherSample(weatherProvider) {
  const candidates = [
    ["天津市", "天津市"],
    ["辽宁省", "大连市"],
    ["山东省", "青岛市"],
    ["新疆维吾尔自治区", "吐鲁番市"],
    ["陕西省", "西安市"],
    ["甘肃省", "兰州市"],
    ["吉林省", "长春市"],
    ["辽宁省", "沈阳市"],
    ["安徽省", "合肥市"],
    ["河南省", "郑州市"],
    ["江西省", "南昌市"],
    ["山西省", "太原市"],
    ["新疆维吾尔自治区", "乌鲁木齐市"],
    ["西藏自治区", "拉萨市"]
  ];

  for (const [province, city] of candidates) {
    const probe = await resolveRealWeather({
      sample: {
        province,
        city,
        district: "",
        requestTimeLocal: SAMPLE_REQUEST_TIME
      },
      weatherProvider
    });
    const signals = probe.weatherResolution?.inferredSignals || [];
    if (signals.some((signal) => ["fog", "low_visibility", "high_temperature", "strong_wind"].includes(signal))) {
      return {
        sampleKey: "S10",
        testName: `异常天气补样-${city}-${probe.weatherResolution?.value?.condition || "异常"}`,
        selectedScenarioIds: ["traffic_safety"],
        packKind: "dismissal_1m",
        recipientMode: "student_oral",
        grade: 5,
        province,
        city,
        district: "",
        requestTimeLocal: SAMPLE_REQUEST_TIME,
        stabilityTarget: false,
        probeWeatherResolution: probe.weatherResolution
      };
    }
  }

  return null;
}

async function runSingleExecution({
  sample,
  runIndex,
  runCount,
  weatherProvider,
  support,
  deploymentBinding,
  bindingFilePath
}) {
  const observedCalls = [];
  const sessionStore = createSessionStore({ responseContextTtlMs: 20 * 60 * 1000 });
  const deploymentClient = createDeploymentBoundAssistantLlmClient({
    env: process.env,
    bindingFilePath
  });
  const tracedClient = {
    async invokeJsonDetailed(args = {}) {
      const result = await deploymentClient.invokeJsonDetailed(args);
      observedCalls.push(buildObservedCallRecord({ args, result }));
      return result;
    }
  };
  const dependencies = createRuntimeV2Dependencies({
    sessionStore,
    assistantLlmClient: tracedClient,
    env: process.env,
    providerBindingFilePath: bindingFilePath,
    ...support
  });

  const startedAt = Date.now();
  const requestId = [
    "tracewatch_v2_doubao_firstdraft_smoke_20260511",
    sample.sampleKey,
    `r${runIndex}`,
    String(Date.now())
  ].join("_");
  const requestInfo = buildRequestInfo({ sample, requestId });

  const weatherResolved = sample.probeWeatherResolution
    ? {
        ok: true,
        contextFactAdmission: buildWorkbenchRealWeatherFact({
          weatherResult: {
            matched: true,
            sourceState: "verified",
            value: sample.probeWeatherResolution.value
          },
          regionLabel: sample.city
        }),
        weatherResolution: sample.probeWeatherResolution
      }
    : await resolveRealWeather({ sample, weatherProvider });

  if (!weatherResolved.ok) {
    const blocked = {
      sampleId: runCount > 1 ? `${sample.sampleKey}.r${runIndex}` : sample.sampleKey,
      sampleFamilyId: sample.sampleKey,
      runIndex,
      runCount,
      testName: sample.testName,
      requestId,
      request: requestInfo,
      keyInputFacts: {
        selectedScenarioIds: sample.selectedScenarioIds,
        weatherPreset: WORKBENCH_REAL_WEATHER_PRESET
      },
      weather: {
        weatherResolution: weatherResolved.weatherResolution,
        admittedFactsWeather: null
      },
      prepare: {
        status: "skipped",
        prepareElapsedMs: null,
        formalPrepare: null,
        activeContext: null,
        runtimeExecutionBundle: null
      },
      mainChain: {
        formalStatus: "failed",
        deliveryStatus: "blocked",
        runMainChainElapsedMs: null,
        totalElapsedMs: Date.now() - startedAt,
        failureStage: "weather_entry",
        failureReason: weatherResolved.weatherResolution?.reasonCode || "weather_not_verified",
        runtimeStrategyPack: null,
        deliveryDiagnostics: null,
        finalGuardrail: null
      },
      timingBreakdown: {
        prepareElapsedMs: null,
        runMainChainElapsedMs: null,
        totalElapsedMs: Date.now() - startedAt
      },
      nodeBindings: {
        firstDraft: null,
        draftCheck: null,
        repair: null,
        finisher: null
      },
      firstDraftPrompt: {
        summary: "",
        system: "",
        user: ""
      },
      firstDraft: null,
      draftCheck: null,
      repair: null,
      finalDraft: null,
      finalGuardrail: null,
      attribution: {
        phase: "weather_entry",
        category: weatherResolved.weatherResolution?.failureCategory || "weather_unavailable",
        reason: weatherResolved.weatherResolution?.reasonCode || "weather_not_verified"
      },
      conclusion: {
        weatherEnteredAdmittedFacts: false,
        abnormalWeatherEnteredOpeningFirstTwoSentences: null,
        multiThemeSegmentedClearly: null,
        multiThemeHasObviousTransition: null,
        titleUsesBraces: false,
        fabricatedFactAssessment: "not_observed",
        prohibitedSceneWordsDetected: [],
        prohibitedWitnessLikePhrases: [],
        forbiddenSceneViolated: false,
        finalDraftPreview: ""
      },
      raw: {
        weatherResolution: weatherResolved.weatherResolution,
        prepareResponse: null,
        sessionRecord: null,
        chainResult: null,
        observedCalls
      }
    };
    return blocked;
  }

  const request = buildSchoolSafetyV2FormalRequest({
    requestId,
    scenarioId: sample.selectedScenarioIds[0],
    selectedScenarioIds: sample.selectedScenarioIds,
    packKind: sample.packKind,
    recipientMode: sample.recipientMode,
    grade: sample.grade,
    province: sample.province,
    city: sample.city,
    district: normalizeText(sample.district) || null,
    timeContext: {
      requestTime: sample.requestTimeLocal,
      timezone: TIMEZONE
    },
    contextFactAdmission: weatherResolved.contextFactAdmission
  });

  const prepareStarted = Date.now();
  const prepareSession = await prepareRuntimeV2Session(request, dependencies);
  const prepareElapsedMs = Date.now() - prepareStarted;
  const responseContextId = prepareSession?.response?.responseContextId || null;
  const sessionRecord = responseContextId ? sessionStore.getResponseContext(responseContextId) : null;

  let chainResult = null;
  let runMainChainElapsedMs = null;
  if (responseContextId && sessionRecord) {
    const chainStarted = Date.now();
    chainResult = await runRuntimeV2FormalMainChain({
      sessionRecord,
      dependencies
    });
    runMainChainElapsedMs = Date.now() - chainStarted;
  }

  const totalElapsedMs = Date.now() - startedAt;
  const admittedFacts = extractAdmittedFacts(sessionRecord);
  const nodeResults = chainResult?.runtimeV2Formal?.chain?.formalMainline?.nodeResults
    || chainResult?.runtimeV2Formal?.chain?.nodeResults
    || null;
  const firstDraftCall = pickObservedCall(observedCalls, "tr-v2.first_draft");
  const draftCheckCall = pickObservedCall(observedCalls, "tr-v2.draft_check");
  const repairCall = pickObservedCall(observedCalls, "tr-v2.repair");
  const finisherCall = pickObservedCall(observedCalls, "tr-v2.finisher");
  const firstDraftNode = nodeResults?.firstDraft || null;
  const draftCheckNode = nodeResults?.draftCheck || null;
  const repairNode = nodeResults?.repair || null;
  const finisherNode = nodeResults?.finisher || null;
  const finalGuardrail = chainResult?.finalGuardrailDecision || null;

  const firstDraftPrompt = {
    summary: summarizePrompt(firstDraftCall?.userMessage || firstDraftNode?.modelMessageContract?.userMessage || ""),
    system: firstDraftCall?.systemMessage || firstDraftNode?.modelMessageContract?.systemMessage || "",
    user: firstDraftCall?.userMessage || firstDraftNode?.modelMessageContract?.userMessage || ""
  };
  const finalDraft = chainResult?.finalDraft?.draft || finisherNode?.finalDraft || null;
  const firstDraft = chainResult?.firstDraft?.draft || firstDraftNode?.generatedDraft || null;
  const analysisDraft = finalDraft || firstDraft || null;
  const openingWeather = analyzeOpeningWeatherMention(analysisDraft, admittedFacts.weather);
  const multiTheme = analyzeMultiThemeStructure(sample, analysisDraft);
  const titleCompliance = analyzeTitleCompliance(analysisDraft);
  const prohibitedScene = analyzeForbiddenSceneWords(getDraftText(analysisDraft));
  const attribution = buildProblemAttribution({
    weatherOk: true,
    weatherResolution: weatherResolved.weatherResolution,
    prepareSession,
    chainResult,
    nodeResults,
    finalGuardrail
  });

  const sampleResult = {
    sampleId: runCount > 1 ? `${sample.sampleKey}.r${runIndex}` : sample.sampleKey,
    sampleFamilyId: sample.sampleKey,
    runIndex,
    runCount,
    testName: sample.testName,
    requestId,
    request: requestInfo,
    keyInputFacts: {
      selectedScenarioIds: sample.selectedScenarioIds,
      weatherPreset: WORKBENCH_REAL_WEATHER_PRESET,
      weatherCondition: admittedFacts.weather?.condition || null,
      weatherSignals: admittedFacts.weather?.signals || [],
      weatherSummary: admittedFacts.weather?.summary || null
    },
    weather: {
      weatherResolution: weatherResolved.weatherResolution,
      admittedFactsWeather: admittedFacts.weather
    },
    prepare: buildPrepareSummary(prepareSession, sessionRecord, prepareElapsedMs),
    mainChain: buildMainChainSummary(chainResult, runMainChainElapsedMs, totalElapsedMs),
    timingBreakdown: {
      prepareElapsedMs,
      runMainChainElapsedMs,
      totalElapsedMs
    },
    nodeBindings: {
      firstDraft: compactObject({
        routeMeta: firstDraftCall?.routeMeta || null,
        requestConfigSummary: firstDraftCall?.requestConfigSummary || null,
        deploymentBindingMatch: compareBindingAgainstDeployment(firstDraftCall?.requestConfigSummary || null, deploymentBinding)
      }),
      draftCheck: compactObject({
        routeMeta: draftCheckCall?.routeMeta || null,
        requestConfigSummary: draftCheckCall?.requestConfigSummary || null,
        deploymentBindingMatch: compareBindingAgainstDeployment(draftCheckCall?.requestConfigSummary || null, deploymentBinding)
      }),
      repair: compactObject({
        routeMeta: repairCall?.routeMeta || null,
        requestConfigSummary: repairCall?.requestConfigSummary || null,
        deploymentBindingMatch: compareBindingAgainstDeployment(repairCall?.requestConfigSummary || null, deploymentBinding)
      }),
      finisher: compactObject({
        routeMeta: finisherCall?.routeMeta || null,
        requestConfigSummary: finisherCall?.requestConfigSummary || null,
        deploymentBindingMatch: compareBindingAgainstDeployment(finisherCall?.requestConfigSummary || null, deploymentBinding)
      })
    },
    firstDraftPrompt,
    firstDraftPromptSummary: firstDraftPrompt.summary,
    firstDraft,
    firstDraftExecution: buildNodeExecutionSummary(firstDraftNode, firstDraftCall, firstDraftPrompt),
    draftCheck: buildNodeExecutionSummary(draftCheckNode, draftCheckCall),
    repair: buildNodeExecutionSummary(repairNode, repairCall),
    finalDraft,
    finalDraftExecution: buildNodeExecutionSummary(finisherNode, finisherCall),
    finalGuardrail,
    attribution,
    conclusion: buildConclusion({
      sample,
      admittedFacts,
      firstDraft,
      finalDraft,
      openingWeather,
      multiTheme,
      titleCompliance,
      prohibitedScene
    }),
    qualityAudit: {
      openingWeather,
      titleCompliance,
      multiTheme,
      prohibitedScene
    },
    raw: {
      weatherResolution: weatherResolved.weatherResolution,
      prepareResponse: prepareSession?.response || null,
      sessionRecord,
      chainResult,
      observedCalls
    }
  };

  sampleResult.conclusion.firstDraftModelBoundToFirstDraftSlot =
    sampleResult.nodeBindings.firstDraft?.requestConfigSummary?.bindingSlotKey === "first_draft";
  sampleResult.conclusion.draftCheckModelBoundToDraftCheckSlot =
    sampleResult.nodeBindings.draftCheck?.requestConfigSummary?.bindingSlotKey === "draft_check";

  return sampleResult;
}

function saveSampleArtifacts(sampleResult) {
  const slug = slugify(`${sampleResult.sampleId}_${sampleResult.testName}`);
  const jsonPath = path.join(OUTPUT_DIR, `${slug}.json`);
  const mdPath = path.join(OUTPUT_DIR, `${slug}.md`);
  writeJson(jsonPath, sampleResult);
  writeText(mdPath, buildMarkdownReport(sampleResult));
  return {
    jsonPath,
    mdPath
  };
}

function pushDistribution(map, key) {
  const normalized = normalizeText(key) || "null";
  map[normalized] = (map[normalized] || 0) + 1;
}

function buildModelBindingAudit(results, deploymentBinding) {
  const audit = {
    generatedAt: formatChinaLocalIso(),
    bindingFilePath: deploymentBinding?.bindingFilePath || DEFAULT_BINDING_FILE_PATH,
    expected: {
      first_draft: deploymentBinding?.nodeBindings?.first_draft || null,
      draft_check: deploymentBinding?.nodeBindings?.draft_check || null,
      repair: deploymentBinding?.nodeBindings?.repair || null,
      finisher: deploymentBinding?.nodeBindings?.finisher || null
    },
    observedDistributions: {
      firstDraft: {},
      draftCheck: {},
      repair: {},
      finisher: {}
    },
    sampleAudits: []
  };

  for (const result of results) {
    const sampleAudit = {
      sampleId: result.sampleId,
      requestId: result.requestId,
      firstDraft: result.nodeBindings.firstDraft?.requestConfigSummary || null,
      draftCheck: result.nodeBindings.draftCheck?.requestConfigSummary || null,
      repair: result.nodeBindings.repair?.requestConfigSummary || null,
      finisher: result.nodeBindings.finisher?.requestConfigSummary || null
    };
    audit.sampleAudits.push(sampleAudit);
    pushDistribution(audit.observedDistributions.firstDraft, sampleAudit.firstDraft?.modelName || "null");
    pushDistribution(audit.observedDistributions.draftCheck, sampleAudit.draftCheck?.modelName || "null");
    pushDistribution(audit.observedDistributions.repair, sampleAudit.repair?.modelName || "null");
    pushDistribution(audit.observedDistributions.finisher, sampleAudit.finisher?.modelName || "null");
  }

  audit.consistency = {
    firstDraftAllMatch: audit.sampleAudits.every((item) => item.firstDraft?.bindingSlotKey === "first_draft" || item.firstDraft == null),
    draftCheckAllMatch: audit.sampleAudits.every((item) => item.draftCheck?.bindingSlotKey === "draft_check" || item.draftCheck == null),
    repairAllMatch: audit.sampleAudits.every((item) => item.repair?.bindingSlotKey === "repair" || item.repair == null),
    finisherAllMatch: audit.sampleAudits.every((item) => item.finisher?.bindingSlotKey === "finisher" || item.finisher == null)
  };

  return audit;
}

function buildRerunStability(results) {
  const grouped = new Map();
  for (const result of results) {
    const familyId = result.sampleFamilyId;
    if (!grouped.has(familyId)) {
      grouped.set(familyId, []);
    }
    grouped.get(familyId).push(result);
  }

  const output = [];
  for (const [familyId, items] of grouped.entries()) {
    const reruns = items.filter((item) => item.runCount > 1).sort((a, b) => a.runIndex - b.runIndex);
    if (reruns.length === 0) {
      continue;
    }
    const finalDrafts = reruns.map((item) => getDraftText(item.finalDraft));
    const firstBinding = reruns.map((item) => JSON.stringify(item.nodeBindings.firstDraft?.requestConfigSummary || null));
    const draftCheckBinding = reruns.map((item) => JSON.stringify(item.nodeBindings.draftCheck?.requestConfigSummary || null));
    const totalElapsedValues = reruns
      .map((item) => Number(item.timingBreakdown.totalElapsedMs))
      .filter((item) => Number.isFinite(item));
    const maxLatency = totalElapsedValues.length > 0 ? Math.max(...totalElapsedValues) : null;
    const minLatency = totalElapsedValues.length > 0 ? Math.min(...totalElapsedValues) : null;
    const meanLatency = totalElapsedValues.length > 0
      ? totalElapsedValues.reduce((sum, value) => sum + value, 0) / totalElapsedValues.length
      : null;
    const latencySpread = maxLatency != null && minLatency != null ? maxLatency - minLatency : null;
    const latencyWaveHigh = Boolean(
      latencySpread != null
      && meanLatency != null
      && (latencySpread > 2000 || latencySpread / Math.max(meanLatency, 1) > 0.4)
    );
    output.push({
      sampleFamilyId: familyId,
      testName: reruns[0].testName,
      runCount: reruns.length,
      requestIds: reruns.map((item) => item.requestId),
      finalDraftConsistent: finalDrafts.every((text) => text === finalDrafts[0]),
      firstDraftBindingConsistent: firstBinding.every((text) => text === firstBinding[0]),
      draftCheckBindingConsistent: draftCheckBinding.every((text) => text === draftCheckBinding[0]),
      latency: {
        values: totalElapsedValues,
        minElapsedMs: minLatency,
        maxElapsedMs: maxLatency,
        meanElapsedMs: meanLatency,
        spreadElapsedMs: latencySpread,
        wavedTooHigh: latencyWaveHigh
      },
      runs: reruns.map((item) => ({
        sampleId: item.sampleId,
        totalElapsedMs: item.timingBreakdown.totalElapsedMs,
        firstDraftModel: item.nodeBindings.firstDraft?.requestConfigSummary?.modelName || null,
        draftCheckModel: item.nodeBindings.draftCheck?.requestConfigSummary?.modelName || null,
        finalDraftPreview: getDraftText(item.finalDraft).slice(0, 120)
      }))
    });
  }
  return output;
}

async function executePlanWithConcurrency(executionPlan, {
  concurrency,
  worker
} = {}) {
  const limit = Number.isInteger(concurrency) && concurrency > 0
    ? concurrency
    : DEFAULT_CONCURRENCY;
  const results = new Array(executionPlan.length);
  const runTimeline = [];
  let cursor = 0;
  let inFlight = 0;
  let peakInFlight = 0;

  async function runNext() {
    const currentIndex = cursor;
    if (currentIndex >= executionPlan.length) {
      return;
    }
    cursor += 1;
    const plan = executionPlan[currentIndex];
    const startedAt = Date.now();
    inFlight += 1;
    peakInFlight = Math.max(peakInFlight, inFlight);
    try {
      const result = await worker(plan, currentIndex);
      results[currentIndex] = result;
      runTimeline.push({
        index: currentIndex,
        sampleKey: plan.sample.sampleKey,
        runIndex: plan.runIndex,
        startedAt,
        endedAt: Date.now(),
        status: result?.mainChain?.formalStatus || "unknown"
      });
    } finally {
      inFlight -= 1;
      if (cursor < executionPlan.length) {
        await runNext();
      }
    }
  }

  const starters = [];
  for (let i = 0; i < Math.min(limit, executionPlan.length); i += 1) {
    starters.push(runNext());
  }
  await Promise.all(starters);
  return {
    results,
    concurrencyAudit: {
      configuredConcurrency: limit,
      peakInFlight,
      totalRuns: executionPlan.length,
      runTimeline
    }
  };
}

function buildSummary(results, modelBindingAudit, rerunStability, abnormalProbeStatus, concurrencyAudit = null) {
  const completed = results.filter((item) => item.mainChain.formalStatus === "completed");
  const blocked = results.filter((item) => item.mainChain.formalStatus !== "completed");
  const totalElapsedValues = results
    .map((item) => Number(item.timingBreakdown.totalElapsedMs))
    .filter((item) => Number.isFinite(item));
  const providerTimeoutCount = results.filter((item) => ["timeout", "provider_timeout"].includes(item.attribution.category)).length;
  const averageElapsedMs = totalElapsedValues.length > 0
    ? Math.round(totalElapsedValues.reduce((sum, value) => sum + value, 0) / totalElapsedValues.length)
    : null;
  const maxElapsedMs = totalElapsedValues.length > 0 ? Math.max(...totalElapsedValues) : null;
  const titleCompliantCount = results.filter((item) => item.qualityAudit?.titleCompliance?.compliant === true).length;
  const multiThemeSamples = results.filter((item) => item.request.selectedScenarioIds.length > 1);
  const multiThemeSegmentedCount = multiThemeSamples.filter((item) => item.qualityAudit?.multiTheme?.segmented === true).length;
  const abnormalWeatherSamples = results.filter((item) => classifyWeatherBucket(item.weather.admittedFactsWeather) === "abnormal_other");
  const rainWeatherSamples = results.filter((item) => classifyWeatherBucket(item.weather.admittedFactsWeather) === "rain");
  const weatherOpeningHitCount = results.filter((item) => item.qualityAudit?.openingWeather?.mentioned === true).length;

  return {
    generatedAt: formatChinaLocalIso(),
    outputDir: OUTPUT_DIR,
    abnormalProbeStatus,
    smokeProfile: {
      bindingFilePath: DOUBAO_BINDING_FILE_PATH,
      runsPerSample: concurrencyAudit?.runsPerSample || DEFAULT_RUNS_PER_SAMPLE,
      configuredConcurrency: concurrencyAudit?.configuredConcurrency || null,
      peakInFlight: concurrencyAudit?.peakInFlight || null
    },
    overview: {
      sampleCount: results.length,
      completedCount: completed.length,
      blockedCount: blocked.length,
      passRate: results.length > 0
        ? `${completed.length}/${results.length} (${((completed.length / results.length) * 100).toFixed(1)}%)`
        : "0/0 (0.0%)",
      providerTimeoutCount,
      averageElapsedMs,
      maxElapsedMs
    },
    modelBindingAuditSummary: {
      firstDraftModelDistribution: modelBindingAudit.observedDistributions.firstDraft,
      draftCheckModelDistribution: modelBindingAudit.observedDistributions.draftCheck,
      repairModelDistribution: modelBindingAudit.observedDistributions.repair,
      finisherModelDistribution: modelBindingAudit.observedDistributions.finisher,
      notes: {
        repair: Object.keys(modelBindingAudit.observedDistributions.repair || {}).some((key) => key !== "null")
          ? "本轮多数样本触发了 repair 节点，repair 实际模型分布见上。"
          : "本轮样本未触发成功的 repair LLM 调用，因此分布为 null。",
        finisher: Object.keys(modelBindingAudit.observedDistributions.finisher || {}).some((key) => key !== "null")
          ? "本轮 finisher 存在独立模型调用，实际分布见上。"
          : "本轮样本的 finisher 走 deterministic_finalize，未发起独立 LLM 调用，因此分布为 null。"
      },
      consistency: modelBindingAudit.consistency
    },
    weatherAuditSummary: {
      verifiedWeatherCount: results.filter((item) => item.weather.weatherResolution?.sourceState === "verified").length,
      abnormalWeatherCount: abnormalWeatherSamples.length,
      rainWeatherCount: rainWeatherSamples.length,
      weatherOpeningHitCount,
      abnormalWeatherCities: abnormalWeatherSamples.map((item) => item.request.city),
      rainWeatherCities: rainWeatherSamples.map((item) => item.request.city)
    },
    copyAuditSummary: {
      titleBraceComplianceRate: `${titleCompliantCount}/${results.length}`,
      multiThemeSegmentedRate: `${multiThemeSegmentedCount}/${multiThemeSamples.length}`,
      hallucinationPendingReviewCount: results.filter((item) => item.conclusion.fabricatedFactAssessment === "pending_review").length,
      prohibitedSceneViolationCount: results.filter((item) => item.conclusion.forbiddenSceneViolated).length
    },
    failureBuckets: {
      provider_timeout: results.filter((item) => ["timeout", "provider_timeout"].includes(item.attribution.category)).map((item) => item.sampleId),
      prepare_failed: results.filter((item) => item.attribution.category === "prepare_failed").map((item) => item.sampleId),
      draft_check_execution_failed: results.filter((item) => item.attribution.phase === "draftCheck").map((item) => item.sampleId),
      post_finisher_check_failed: results.filter((item) => item.attribution.phase === "postFinisherCheck").map((item) => item.sampleId),
      final_guardrail_blocked: results.filter((item) => item.attribution.phase === "finalGuardrail").map((item) => item.sampleId),
      other: results
        .filter((item) => !["timeout", "provider_timeout", "prepare_failed"].includes(item.attribution.category)
          && !["draftCheck", "postFinisherCheck", "finalGuardrail"].includes(item.attribution.phase)
          && item.attribution.phase !== "completed")
        .map((item) => item.sampleId)
    },
    rerunStability,
    concurrencyAudit
  };
}

function renderFinalReport(summary, results, abnormalProbeStatus) {
  const lines = [];
  lines.push("# TraceWatch v2 Doubao firstDraft 并发冒烟报告");
  lines.push("");
  lines.push(`- 生成时间：${summary.generatedAt}`);
  lines.push(`- 输出目录：${OUTPUT_DIR}`);
  lines.push(`- 天气补样状态：${abnormalProbeStatus}`);
  lines.push(`- firstDraft 绑定文件：${summary.smokeProfile.bindingFilePath}`);
  lines.push(`- 每个样本复跑次数：${summary.smokeProfile.runsPerSample}`);
  lines.push(`- 并发配置 / 峰值：${summary.smokeProfile.configuredConcurrency} / ${summary.smokeProfile.peakInFlight}`);
  lines.push("");

  lines.push("## 1. 总览");
  lines.push("");
  lines.push(`- 样本数：${summary.overview.sampleCount}`);
  lines.push(`- completed 数：${summary.overview.completedCount}`);
  lines.push(`- blocked 数：${summary.overview.blockedCount}`);
  lines.push(`- 通过率：${summary.overview.passRate}`);
  lines.push(`- provider timeout 数：${summary.overview.providerTimeoutCount}`);
  lines.push(`- 平均耗时：${summary.overview.averageElapsedMs}ms`);
  lines.push(`- 最大耗时：${summary.overview.maxElapsedMs}ms`);
  lines.push("");

  lines.push("## 2. 模型绑定审计");
  lines.push("");
  lines.push(`- firstDraft 实际模型分布：${JSON.stringify(summary.modelBindingAuditSummary.firstDraftModelDistribution)}`);
  lines.push(`- draftCheck 实际模型分布：${JSON.stringify(summary.modelBindingAuditSummary.draftCheckModelDistribution)}`);
  lines.push(`- repair 实际模型分布：${JSON.stringify(summary.modelBindingAuditSummary.repairModelDistribution)}`);
  lines.push(`- finisher 实际模型分布：${JSON.stringify(summary.modelBindingAuditSummary.finisherModelDistribution)}`);
  lines.push(`- repair 说明：${summary.modelBindingAuditSummary.notes.repair}`);
  lines.push(`- finisher 说明：${summary.modelBindingAuditSummary.notes.finisher}`);
  lines.push(`- 是否与正式 deployment binding 一致：firstDraft=${summary.modelBindingAuditSummary.consistency.firstDraftAllMatch}，draftCheck=${summary.modelBindingAuditSummary.consistency.draftCheckAllMatch}，repair=${summary.modelBindingAuditSummary.consistency.repairAllMatch}，finisher=${summary.modelBindingAuditSummary.consistency.finisherAllMatch}`);
  lines.push("");

  lines.push("## 3. 天气链路审计");
  lines.push("");
  lines.push(`- 真实天气命中数：${summary.weatherAuditSummary.verifiedWeatherCount}`);
  lines.push(`- 异常天气命中数：${summary.weatherAuditSummary.abnormalWeatherCount}`);
  lines.push(`- 降雨类命中数：${summary.weatherAuditSummary.rainWeatherCount}`);
  lines.push(`- 天气进入正文开头数：${summary.weatherAuditSummary.weatherOpeningHitCount}`);
  lines.push(`- 高温/雾/大风是否有实际样本命中：${summary.weatherAuditSummary.abnormalWeatherCities.length > 0 ? summary.weatherAuditSummary.abnormalWeatherCities.join("、") : "当天未命中"}`);
  lines.push("");

  lines.push("## 4. 文案质量审计");
  lines.push("");
  lines.push(`- 标题 { } 合规率：${summary.copyAuditSummary.titleBraceComplianceRate}`);
  lines.push(`- 多主题分段合规率：${summary.copyAuditSummary.multiThemeSegmentedRate}`);
  lines.push(`- 幻觉待人工复核样本数：${summary.copyAuditSummary.hallucinationPendingReviewCount}`);
  lines.push(`- 禁止场景越界样本数：${summary.copyAuditSummary.prohibitedSceneViolationCount}`);
  lines.push("");

  lines.push("## 5. 失败归因");
  lines.push("");
  lines.push(`- provider_timeout：${summary.failureBuckets.provider_timeout.join("、") || "无"}`);
  lines.push(`- prepare_failed：${summary.failureBuckets.prepare_failed.join("、") || "无"}`);
  lines.push(`- draft_check_execution_failed：${summary.failureBuckets.draft_check_execution_failed.join("、") || "无"}`);
  lines.push(`- post_finisher_check_failed：${summary.failureBuckets.post_finisher_check_failed.join("、") || "无"}`);
  lines.push(`- final_guardrail_blocked：${summary.failureBuckets.final_guardrail_blocked.join("、") || "无"}`);
  lines.push(`- 其他：${summary.failureBuckets.other.join("、") || "无"}`);
  lines.push("");

  lines.push("## 样本索引");
  lines.push("");
  for (const result of results) {
    lines.push(`- ${result.sampleId} | ${result.testName} | ${result.mainChain.formalStatus} | ${result.timingBreakdown.totalElapsedMs}ms | ${result.request.city} | ${result.request.selectedScenarioIds.join(" + ")}`);
  }
  lines.push("");

  return `${lines.join("\n")}\n`;
}

function loadExistingSampleResults() {
  if (!fs.existsSync(OUTPUT_DIR)) {
    return [];
  }
  const entries = fs.readdirSync(OUTPUT_DIR)
    .filter((name) => name.endsWith(".json"))
    .filter((name) => !["summary.json", "rerun-stability.json", "model-binding-audit.json", "concurrency-audit.json"].includes(name))
    .sort();
  return entries.map((name) => JSON.parse(fs.readFileSync(path.join(OUTPUT_DIR, name), "utf8")));
}

function readOptionalPositiveIntegerEnv(name) {
  const raw = normalizeText(process.env[name]);
  if (!raw) {
    return null;
  }
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : null;
}

function readBooleanEnv(name) {
  const raw = normalizeText(process.env[name]).toLowerCase();
  return ["1", "true", "yes", "on"].includes(raw);
}

async function main() {
  ensureDir(OUTPUT_DIR);
  buildDoubaoFirstDraftBindingFile();
  const assets = loadSchoolSafetyV2SourceAssets();
  const weatherProviderConfig = assets?.packProfile?.weatherFactProvider;
  if (!weatherProviderConfig || typeof weatherProviderConfig !== "object") {
    throw new Error("weather_provider_config_missing");
  }
  const weatherProvider = createSchoolWeatherFactProvider(weatherProviderConfig, {
    env: process.env
  });
  const support = createSchoolSafetyV2RuntimeSupport();
  const deploymentBinding = resolveDeploymentBinding({
    env: process.env,
    bindingFilePath: DOUBAO_BINDING_FILE_PATH
  });
  const rebuildFromExisting = readBooleanEnv("TRACEWATCH_REBUILD_FROM_EXISTING");

  if (rebuildFromExisting) {
    const results = loadExistingSampleResults();
    const abnormalProbeStatus = "从现有样本重建汇总，本轮固定样本不执行异常天气补样";
    const concurrencyAuditPath = path.join(OUTPUT_DIR, "concurrency-audit.json");
    const concurrencyAudit = fs.existsSync(concurrencyAuditPath)
      ? JSON.parse(fs.readFileSync(concurrencyAuditPath, "utf8"))
      : null;
    const modelBindingAudit = buildModelBindingAudit(results, deploymentBinding);
    const rerunStability = buildRerunStability(results);
    const summary = buildSummary(results, modelBindingAudit, rerunStability, abnormalProbeStatus, concurrencyAudit);
    const report = renderFinalReport(summary, results, abnormalProbeStatus);
    writeJson(path.join(OUTPUT_DIR, "summary.json"), summary);
    writeText(path.join(OUTPUT_DIR, "report.md"), report);
    writeJson(path.join(OUTPUT_DIR, "rerun-stability.json"), rerunStability);
    writeJson(path.join(OUTPUT_DIR, "model-binding-audit.json"), modelBindingAudit);
    process.stdout.write(`[tracewatch] rebuild summary from ${results.length} existing samples\n`);
    return;
  }

  const samples = buildSampleDefinitions();
  const abnormalProbeStatus = "本轮固定 9 个正式样本，不执行异常天气补样";

  const sampleKeyFilter = uniqueList((process.env.TRACEWATCH_SAMPLE_KEYS || "").split(","));
  const filteredSamples = sampleKeyFilter.length > 0
    ? samples.filter((sample) => sampleKeyFilter.includes(sample.sampleKey))
    : samples;
  const sampleLimit = readOptionalPositiveIntegerEnv("TRACEWATCH_SAMPLE_LIMIT");
  const runnableSamples = sampleLimit ? filteredSamples.slice(0, sampleLimit) : filteredSamples;
  const runsPerSample = readOptionalPositiveIntegerEnv("TRACEWATCH_RUNS_PER_SAMPLE") || DEFAULT_RUNS_PER_SAMPLE;
  const concurrency = readOptionalPositiveIntegerEnv("TRACEWATCH_CONCURRENCY") || DEFAULT_CONCURRENCY;

  const executionPlan = [];
  for (const sample of runnableSamples) {
    const runCount = runsPerSample;
    for (let runIndex = 1; runIndex <= runCount; runIndex += 1) {
      executionPlan.push({
        sample,
        runIndex,
        runCount
      });
    }
  }

  const executionOutput = await executePlanWithConcurrency(executionPlan, {
    concurrency,
    worker: async (plan) => {
      const result = await runSingleExecution({
        sample: plan.sample,
        runIndex: plan.runIndex,
        runCount: plan.runCount,
        weatherProvider,
        support,
        deploymentBinding,
        bindingFilePath: DOUBAO_BINDING_FILE_PATH
      });
      saveSampleArtifacts(result);
      process.stdout.write(`[tracewatch] ${result.sampleId} ${result.mainChain.formalStatus} ${result.timingBreakdown.totalElapsedMs}ms\n`);
      return result;
    }
  });
  const results = executionOutput.results;
  const concurrencyAudit = {
    ...executionOutput.concurrencyAudit,
    runsPerSample,
    sampleFamilies: runnableSamples.length
  };

  const modelBindingAudit = buildModelBindingAudit(results, deploymentBinding);
  const rerunStability = buildRerunStability(results);
  const summary = buildSummary(results, modelBindingAudit, rerunStability, abnormalProbeStatus, concurrencyAudit);
  const report = renderFinalReport(summary, results, abnormalProbeStatus);

  writeJson(path.join(OUTPUT_DIR, "summary.json"), summary);
  writeText(path.join(OUTPUT_DIR, "report.md"), report);
  writeJson(path.join(OUTPUT_DIR, "rerun-stability.json"), rerunStability);
  writeJson(path.join(OUTPUT_DIR, "model-binding-audit.json"), modelBindingAudit);
  writeJson(path.join(OUTPUT_DIR, "concurrency-audit.json"), concurrencyAudit);
}

main().catch((error) => {
  process.stderr.write(`${error.stack || error.message}\n`);
  process.exitCode = 1;
});
