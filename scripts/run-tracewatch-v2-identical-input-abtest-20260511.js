"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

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
  "tracewatch-v2-identical-input-abtest-20260511"
);
const FORMAL_BINDING_FILE = process.env.TAD_OS_PROVIDER_BINDING_FILE
  || "/Users/rick/.codex/secrets/tad-os-runtime-provider.env";
const ALT_BINDING_FILE = path.join(OUTPUT_DIR, "binding-first-draft-doubao.env");
const SAMPLE_REQUEST_TIME = "2026-05-11T17:30:00+08:00";
const TIMEZONE = "Asia/Shanghai";
const WEATHER_FACT_TYPE = "school_safety.weather.current_condition";
const PROHIBITED_SCENE_WORDS = ["放学", "离校", "回家", "到家"];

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

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function compactObject(value = {}) {
  return Object.fromEntries(
    Object.entries(value || {}).filter(([, item]) => {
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

function sha256(value) {
  return crypto.createHash("sha256").update(String(value || "")).digest("hex");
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
  return {
    lower_primary: "小学低年级",
    upper_primary: "小学高年级",
    middle_school: "初中",
    high_school: "高中"
  }[inferGradeBand(grade)] || null;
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

function buildWorkbenchRealWeatherFact({ weatherValue = {}, regionLabel = "" } = {}) {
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
        factId: `school_safety.weather.current.tracewatch.abtest.${Date.now()}`,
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
  return {
    regionLabel,
    weatherResolution: {
      mode: "real_strict",
      sourceState: weatherResult?.sourceState || "unavailable",
      reasonCode: weatherResult?.reasonCode || null,
      failureCategory: weatherResult?.failureCategory || null,
      checkedAt: weatherResult?.checkedAt || null,
      sourceUrl: weatherResult?.sourceUrl || null,
      providerAudit: weatherResult?.providerAudit || null,
      providerAttempts: Array.isArray(weatherResult?.providerAttempts) ? weatherResult.providerAttempts : [],
      value: weatherResult?.value || null,
      inferredSignals: inferWeatherSignalsFromResolvedValue(weatherResult?.value || {})
    }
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

function pickObservedCall(observedCalls = [], nodeId = "") {
  return observedCalls.find((item) => item.nodeId === nodeId) || null;
}

function buildObservedCallRecord({ args = {}, result = null }) {
  const messages = Array.isArray(args.messages) ? args.messages : [];
  return compactObject({
    nodeId: normalizeText(args?.config?.nodeId) || null,
    requestConfigSummary: result?.routeMeta?.requestConfigSummary || null,
    routeMeta: result?.routeMeta || null,
    systemMessage: messages.find((item) => item?.role === "system")?.content || null,
    userMessage: messages.find((item) => item?.role === "user")?.content || null
  });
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
  const finalGuardrail = chainResult?.finalGuardrailDecision || null;
  const formalStatus = formalChain?.formalStatus || (chainResult?.finalDraft?.draft ? "completed" : "failed");
  return {
    formalStatus,
    deliveryStatus: finalGuardrail ? (finalGuardrail.allowed ? "deliverable" : "blocked") : "unknown",
    runMainChainElapsedMs: elapsedMs,
    totalElapsedMs,
    failureStage: formalChain?.failureStage || formalChain?.formalMainline?.failureStage || finalGuardrail?.failureStage || null,
    failureReason: formalChain?.failureReason || formalChain?.formalMainline?.failureReason || finalGuardrail?.failureReason || null,
    deliveryDiagnostics: chainResult?.deliveryDiagnostics || null,
    finalGuardrail
  };
}

function buildNodeExecutionSummary(nodeResult = null, observedCall = null, promptOverride = null) {
  if (!nodeResult) {
    return null;
  }
  return compactObject({
    nodeId: nodeResult.nodeId || observedCall?.nodeId || null,
    status: nodeResult.status || null,
    failureClass: nodeResult.failureClass || null,
    failureReason: nodeResult.failureReason || null,
    routeMeta: observedCall?.routeMeta || null,
    requestConfigSummary: observedCall?.requestConfigSummary || null,
    prompt: promptOverride || null,
    checkResult: nodeResult.checkResult || null,
    generatedDraft: nodeResult.generatedDraft || null,
    repairedDraft: nodeResult.repairedDraft || null,
    finalDraft: nodeResult.finalDraft || null
  });
}

function buildProblemAttribution({ prepareSession, nodeResults, finalGuardrail }) {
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

function analyzeTitleCompliance(draft = null) {
  const title = normalizeText(draft?.title);
  return {
    title,
    compliant: /^\{[^{}]+\}$/u.test(title)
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

function summarizePrompt(prompt = "") {
  return normalizeText(prompt).slice(0, 220);
}

function buildSampleDefinitions() {
  return [
    {
      sampleKey: "AB01",
      testName: "低年级交通-北京",
      selectedScenarioIds: ["traffic_safety"],
      packKind: "dismissal_1m",
      recipientMode: "student_oral",
      grade: 2,
      province: "北京市",
      city: "北京市",
      district: "",
      requestTimeLocal: SAMPLE_REQUEST_TIME
    },
    {
      sampleKey: "AB02",
      testName: "高年级防溺水-杭州",
      selectedScenarioIds: ["anti_drowning"],
      packKind: "dismissal_1m",
      recipientMode: "student_oral",
      grade: 5,
      province: "浙江省",
      city: "杭州市",
      district: "",
      requestTimeLocal: SAMPLE_REQUEST_TIME
    },
    {
      sampleKey: "AB03",
      testName: "高中心理健康-哈尔滨",
      selectedScenarioIds: ["mental_health"],
      packKind: "dismissal_1m",
      recipientMode: "student_oral",
      grade: 11,
      province: "黑龙江省",
      city: "哈尔滨市",
      district: "",
      requestTimeLocal: SAMPLE_REQUEST_TIME
    }
  ];
}

function buildAltBindingFile() {
  const baseContent = fs.readFileSync(FORMAL_BINDING_FILE, "utf8");
  const overrideContent = [
    "",
    "# TraceWatch identical-input A/B override",
    "export TAD_OS_PROVIDER_KIND_FIRST_DRAFT='openai-compatible'",
    "export TAD_OS_PROVIDER_BASE_URL_FIRST_DRAFT='https://ark.cn-beijing.volces.com/api/coding/v3/chat/completions'",
    "export TAD_OS_PROVIDER_AUTH_MODE_FIRST_DRAFT='bearer'",
    "export TAD_OS_MODEL_FIRST_DRAFT='doubao-seed-2-0-lite-260215'",
    ""
  ].join("\n");
  writeText(ALT_BINDING_FILE, `${baseContent.trimEnd()}\n${overrideContent}`);
}

async function runSingleExecution({
  sample,
  variantLabel,
  bindingFilePath,
  weatherResolution,
  regionLabel,
  support
}) {
  const observedCalls = [];
  const sessionStore = createSessionStore({ responseContextTtlMs: 20 * 60 * 1000 });
  const deploymentBinding = resolveDeploymentBinding({
    env: process.env,
    bindingFilePath
  });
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
    "tracewatch_v2_abtest_20260511",
    sample.sampleKey,
    variantLabel,
    String(Date.now())
  ].join("_");
  const requestInfo = buildRequestInfo({ sample, requestId });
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
    contextFactAdmission: buildWorkbenchRealWeatherFact({
      weatherValue: weatherResolution.value || {},
      regionLabel
    })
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
  const firstDraft = chainResult?.firstDraft?.draft || firstDraftNode?.generatedDraft || null;
  const finalDraft = chainResult?.finalDraft?.draft || finisherNode?.finalDraft || null;
  const attribution = buildProblemAttribution({
    prepareSession,
    nodeResults,
    finalGuardrail
  });

  const result = {
    sampleId: sample.sampleKey,
    variantLabel,
    testName: sample.testName,
    requestId,
    request: requestInfo,
    semanticInput: {
      selectedScenarioIds: sample.selectedScenarioIds.slice(),
      packKind: sample.packKind,
      recipientMode: sample.recipientMode,
      grade: sample.grade,
      province: sample.province,
      city: sample.city,
      district: sample.district || null,
      requestTimeLocal: sample.requestTimeLocal
    },
    semanticInputHash: sha256(JSON.stringify({
      selectedScenarioIds: sample.selectedScenarioIds,
      packKind: sample.packKind,
      recipientMode: sample.recipientMode,
      grade: sample.grade,
      province: sample.province,
      city: sample.city,
      district: sample.district || null,
      requestTimeLocal: sample.requestTimeLocal
    })),
    weather: {
      weatherResolution,
      admittedFactsWeather: admittedFacts.weather,
      weatherSnapshotHash: sha256(JSON.stringify(weatherResolution.value || {}))
    },
    binding: {
      bindingFilePath,
      deploymentBinding
    },
    prepare: buildPrepareSummary(prepareSession, sessionRecord, prepareElapsedMs),
    mainChain: buildMainChainSummary(chainResult, runMainChainElapsedMs, totalElapsedMs),
    timingBreakdown: {
      prepareElapsedMs,
      runMainChainElapsedMs,
      totalElapsedMs
    },
    firstDraftPrompt,
    firstDraftPromptHash: sha256(`${firstDraftPrompt.system}\n---\n${firstDraftPrompt.user}`),
    nodeBindings: {
      firstDraft: compactObject({
        routeMeta: firstDraftCall?.routeMeta || null,
        requestConfigSummary: firstDraftCall?.requestConfigSummary || null
      }),
      draftCheck: compactObject({
        routeMeta: draftCheckCall?.routeMeta || null,
        requestConfigSummary: draftCheckCall?.requestConfigSummary || null
      }),
      repair: compactObject({
        routeMeta: repairCall?.routeMeta || null,
        requestConfigSummary: repairCall?.requestConfigSummary || null
      }),
      finisher: compactObject({
        routeMeta: finisherCall?.routeMeta || null,
        requestConfigSummary: finisherCall?.requestConfigSummary || null
      })
    },
    firstDraft,
    firstDraftExecution: buildNodeExecutionSummary(firstDraftNode, firstDraftCall, firstDraftPrompt),
    draftCheck: buildNodeExecutionSummary(draftCheckNode, draftCheckCall),
    repair: buildNodeExecutionSummary(repairNode, repairCall),
    finalDraft,
    finalDraftExecution: buildNodeExecutionSummary(finisherNode, finisherCall),
    finalGuardrail,
    titleCompliance: analyzeTitleCompliance(finalDraft || firstDraft),
    prohibitedScene: analyzeForbiddenSceneWords(getDraftText(finalDraft || firstDraft)),
    attribution,
    raw: {
      prepareResponse: prepareSession?.response || null,
      chainResult,
      observedCalls
    }
  };

  return result;
}

function saveVariantArtifacts(result) {
  const baseName = `${result.sampleId}_${result.variantLabel}`;
  writeJson(path.join(OUTPUT_DIR, `${baseName}.json`), result);
  const lines = [];
  lines.push(`# ${result.testName} / ${result.variantLabel}`);
  lines.push("");
  lines.push(`- requestId：${result.requestId}`);
  lines.push(`- bindingFile：${result.binding.bindingFilePath}`);
  lines.push(`- totalElapsedMs：${result.timingBreakdown.totalElapsedMs}`);
  lines.push(`- runMainChainElapsedMs：${result.timingBreakdown.runMainChainElapsedMs}`);
  lines.push(`- firstDraft model：${result.nodeBindings.firstDraft?.requestConfigSummary?.modelName || "null"}`);
  lines.push(`- draftCheck model：${result.nodeBindings.draftCheck?.requestConfigSummary?.modelName || "null"}`);
  lines.push(`- titleBraces：${result.titleCompliance.compliant}`);
  lines.push(`- prohibitedSceneViolated：${result.prohibitedScene.violated}`);
  lines.push("");
  lines.push("## firstDraft");
  lines.push("");
  lines.push("```text");
  lines.push(getDraftText(result.firstDraft));
  lines.push("```");
  lines.push("");
  lines.push("## finalDraft");
  lines.push("");
  lines.push("```text");
  lines.push(getDraftText(result.finalDraft));
  lines.push("```");
  lines.push("");
  lines.push("## draftCheck");
  lines.push("");
  lines.push("```json");
  lines.push(JSON.stringify(result.draftCheck, null, 2));
  lines.push("```");
  lines.push("");
  writeText(path.join(OUTPUT_DIR, `${baseName}.md`), `${lines.join("\n")}\n`);
}

function buildPairComparison(sample, formalResult, abResult) {
  const normalizeBindingForCompare = (config = null) => {
    if (!config || typeof config !== "object") {
      return null;
    }
    return compactObject({
      provider: config.provider || null,
      apiUrlSummary: config.apiUrlSummary || null,
      modelName: config.modelName || null,
      timeoutMs: config.timeoutMs || null,
      maxTokens: config.maxTokens || null,
      thinkingType: config.thinkingType || null,
      responseFormatType: config.responseFormatType || null,
      bindingScope: config.bindingScope || null,
      bindingSlotKey: config.bindingSlotKey || null
    });
  };
  return {
    sampleId: sample.sampleKey,
    testName: sample.testName,
    semanticInputHashEqual: formalResult.semanticInputHash === abResult.semanticInputHash,
    weatherSnapshotHashEqual: formalResult.weather.weatherSnapshotHash === abResult.weather.weatherSnapshotHash,
    firstDraftPromptHashEqual: formalResult.firstDraftPromptHash === abResult.firstDraftPromptHash,
    draftCheckBindingEqual:
      JSON.stringify(normalizeBindingForCompare(formalResult.nodeBindings.draftCheck?.requestConfigSummary || null))
      === JSON.stringify(normalizeBindingForCompare(abResult.nodeBindings.draftCheck?.requestConfigSummary || null)),
    firstDraftBindingEqual:
      JSON.stringify(normalizeBindingForCompare(formalResult.nodeBindings.firstDraft?.requestConfigSummary || null))
      === JSON.stringify(normalizeBindingForCompare(abResult.nodeBindings.firstDraft?.requestConfigSummary || null)),
    formal: {
      requestId: formalResult.requestId,
      totalElapsedMs: formalResult.timingBreakdown.totalElapsedMs,
      runMainChainElapsedMs: formalResult.timingBreakdown.runMainChainElapsedMs,
      prepareElapsedMs: formalResult.timingBreakdown.prepareElapsedMs,
      firstDraftModel: formalResult.nodeBindings.firstDraft?.requestConfigSummary?.modelName || null,
      firstDraftApiUrl: formalResult.nodeBindings.firstDraft?.requestConfigSummary?.apiUrlSummary || null,
      draftCheckModel: formalResult.nodeBindings.draftCheck?.requestConfigSummary?.modelName || null,
      titleCompliant: formalResult.titleCompliance.compliant,
      prohibitedScene: formalResult.prohibitedScene,
      attribution: formalResult.attribution,
      firstDraftText: getDraftText(formalResult.firstDraft),
      finalDraftText: getDraftText(formalResult.finalDraft)
    },
    ab: {
      requestId: abResult.requestId,
      totalElapsedMs: abResult.timingBreakdown.totalElapsedMs,
      runMainChainElapsedMs: abResult.timingBreakdown.runMainChainElapsedMs,
      prepareElapsedMs: abResult.timingBreakdown.prepareElapsedMs,
      firstDraftModel: abResult.nodeBindings.firstDraft?.requestConfigSummary?.modelName || null,
      firstDraftApiUrl: abResult.nodeBindings.firstDraft?.requestConfigSummary?.apiUrlSummary || null,
      draftCheckModel: abResult.nodeBindings.draftCheck?.requestConfigSummary?.modelName || null,
      titleCompliant: abResult.titleCompliance.compliant,
      prohibitedScene: abResult.prohibitedScene,
      attribution: abResult.attribution,
      firstDraftText: getDraftText(abResult.firstDraft),
      finalDraftText: getDraftText(abResult.finalDraft)
    }
  };
}

function buildSummary(pairResults = []) {
  const totals = [];
  const lines = [];
  lines.push("# TraceWatch 同字段输入 A/B Test");
  lines.push("");
  lines.push(`- 生成时间：${formatChinaLocalIso()}`);
  lines.push(`- 输出目录：${OUTPUT_DIR}`);
  lines.push(`- 正式 binding：${FORMAL_BINDING_FILE}`);
  lines.push(`- A/B 对照 binding：${ALT_BINDING_FILE}`);
  lines.push("");

  for (const pair of pairResults) {
    totals.push({
      formal: pair.formal.totalElapsedMs,
      ab: pair.ab.totalElapsedMs
    });
    lines.push(`## ${pair.sampleId} ${pair.testName}`);
    lines.push("");
    lines.push(`- semanticInputHashEqual：${pair.semanticInputHashEqual}`);
    lines.push(`- weatherSnapshotHashEqual：${pair.weatherSnapshotHashEqual}`);
    lines.push(`- firstDraftPromptHashEqual：${pair.firstDraftPromptHashEqual}`);
    lines.push(`- draftCheckBindingEqual：${pair.draftCheckBindingEqual}`);
    lines.push(`- firstDraftBindingEqual：${pair.firstDraftBindingEqual}`);
    lines.push(`- A 正式 firstDraft：${pair.formal.firstDraftModel} | ${pair.formal.totalElapsedMs}ms`);
    lines.push(`- B 对照 firstDraft：${pair.ab.firstDraftModel} | ${pair.ab.totalElapsedMs}ms`);
    lines.push(`- A 标题合规 / 越界：${pair.formal.titleCompliant} / ${pair.formal.prohibitedScene.violated}`);
    lines.push(`- B 标题合规 / 越界：${pair.ab.titleCompliant} / ${pair.ab.prohibitedScene.violated}`);
    lines.push("");
  }

  const avgFormal = totals.length > 0
    ? Math.round(totals.reduce((sum, item) => sum + Number(item.formal || 0), 0) / totals.length)
    : null;
  const avgAb = totals.length > 0
    ? Math.round(totals.reduce((sum, item) => sum + Number(item.ab || 0), 0) / totals.length)
    : null;

  return {
    generatedAt: formatChinaLocalIso(),
    outputDir: OUTPUT_DIR,
    formalBindingFile: FORMAL_BINDING_FILE,
    abBindingFile: ALT_BINDING_FILE,
    sampleCount: pairResults.length,
    averageTotalElapsedMs: {
      formal: avgFormal,
      ab: avgAb
    },
    pairResults,
    reportMarkdown: `${lines.join("\n")}\n`
  };
}

async function main() {
  ensureDir(OUTPUT_DIR);
  buildAltBindingFile();

  const assets = loadSchoolSafetyV2SourceAssets();
  const weatherProviderConfig = assets?.packProfile?.weatherFactProvider;
  if (!weatherProviderConfig || typeof weatherProviderConfig !== "object") {
    throw new Error("weather_provider_config_missing");
  }
  const weatherProvider = createSchoolWeatherFactProvider(weatherProviderConfig, {
    env: process.env
  });
  const support = createSchoolSafetyV2RuntimeSupport();
  const samples = buildSampleDefinitions();
  const pairResults = [];

  for (const sample of samples) {
    const weatherResolved = await resolveRealWeather({ sample, weatherProvider });
    if (weatherResolved.weatherResolution.sourceState !== "verified" || !weatherResolved.weatherResolution.value) {
      const blocked = {
        sampleId: sample.sampleKey,
        testName: sample.testName,
        weatherResolution: weatherResolved.weatherResolution,
        blockedReason: weatherResolved.weatherResolution.reasonCode || "weather_not_verified"
      };
      writeJson(path.join(OUTPUT_DIR, `${sample.sampleKey}_blocked.json`), blocked);
      pairResults.push({
        sampleId: sample.sampleKey,
        testName: sample.testName,
        blocked: true,
        blockedReason: blocked.blockedReason,
        weatherResolution: blocked.weatherResolution
      });
      process.stdout.write(`[abtest] ${sample.sampleKey} blocked weather=${blocked.blockedReason}\n`);
      continue;
    }

    const formalResult = await runSingleExecution({
      sample,
      variantLabel: "A_formal_deepseek",
      bindingFilePath: FORMAL_BINDING_FILE,
      weatherResolution: weatherResolved.weatherResolution,
      regionLabel: weatherResolved.regionLabel,
      support
    });
    saveVariantArtifacts(formalResult);
    process.stdout.write(`[abtest] ${sample.sampleKey} formal ${formalResult.timingBreakdown.totalElapsedMs}ms\n`);

    const abResult = await runSingleExecution({
      sample,
      variantLabel: "B_firstDraft_doubao",
      bindingFilePath: ALT_BINDING_FILE,
      weatherResolution: weatherResolved.weatherResolution,
      regionLabel: weatherResolved.regionLabel,
      support
    });
    saveVariantArtifacts(abResult);
    process.stdout.write(`[abtest] ${sample.sampleKey} ab ${abResult.timingBreakdown.totalElapsedMs}ms\n`);

    const pair = buildPairComparison(sample, formalResult, abResult);
    pair.weatherResolution = weatherResolved.weatherResolution;
    writeJson(path.join(OUTPUT_DIR, `${sample.sampleKey}_pair.json`), pair);
    pairResults.push(pair);
  }

  const summary = buildSummary(pairResults);
  writeJson(path.join(OUTPUT_DIR, "summary.json"), summary);
  writeText(path.join(OUTPUT_DIR, "report.md"), summary.reportMarkdown);
  process.stdout.write(`[abtest] done pairs=${pairResults.length}\n`);
}

main().catch((error) => {
  console.error("[abtest] fatal", error);
  process.exitCode = 1;
});
