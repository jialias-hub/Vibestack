"use strict";

const fs = require("node:fs");
const path = require("node:path");

const {
  sanitizeFormalRuntimeResponse,
  prepareRuntimeV2Session,
  createSessionStore,
  createFileSessionStoreBackend,
  createResilientAssistantLlmClient,
  createWorkbenchJobWorker,
  createWorkerRegistry,
  createFileWorkerRegistryBackend,
  createRedisWorkerRegistryBackend
} = require("../modules/runtime-v2");
const {
  createJobQueue,
  createFileJobQueueBackend,
  createRedisJobQueueBackend
} = require("../modules/runtime-v2/job-queue");
const {
  createDeploymentBoundAssistantLlmClient
} = require("../modules/runtime-v2/deployment-assistant-client");
const { runRuntimeV2FormalMainChain } = require("../modules/tr-v2/orchestrator");
const { renderPlaygroundShell } = require("./playground-view");
const {
  createSchoolSafetyV2RuntimeSupport,
  buildSchoolSafetyV2FormalRequest,
  loadSchoolSafetyV2SourceAssets,
  PACK_ID
} = require("../packs/school-safety-v2");
const {
  createSchoolSafetyV2PackRuleWorkbenchAdapters
} = require("../packs/school-safety-v2/pack-rule-workbench-adapter");
const {
  createSchoolWeatherFactProvider
} = require("../packs/school-safety-v2/providers/school-weather-fact-provider");
const { renderSchoolSafetyRuntimeWorkbenchShell } = require("./school-safety-runtime-workbench-view");
const {
  sendJson,
  sendHtml,
  collectRequestBody
} = require("./http-utils");

const SCHOOL_SAFETY_WEATHER_FACT_TYPE = "school_safety.weather.current_condition";
const SCHOOL_SAFETY_EDUCATION_EVENT_FACT_TYPE = "school_safety.calendar.education_event";
const WORKBENCH_TIMEZONE = "Asia/Shanghai";
const WORKBENCH_REAL_WEATHER_PRESET = "real_strict";
const SCHOOL_SAFETY_PACK_RULE_WORKBENCH_ADAPTERS = createSchoolSafetyV2PackRuleWorkbenchAdapters();
const DEFAULT_WORKBENCH_RESULT_OUTPUT_DIR = path.resolve(process.cwd(), "test-results", "school-safety-v2-workbench");
const SCHOOL_SAFETY_WORKBENCH_JOB_TYPE = "school_safety_v2_workbench_run";
const WORKBENCH_WEATHER_PRESETS = Object.freeze({
  rain: {
    label: "小雨 / 路滑",
    condition: "小雨",
    signals: ["rain", "slippery"],
    summary: "今天有雨，路面容易湿滑。"
  },
  heavy_rain: {
    label: "中雨 / 积水",
    condition: "中雨",
    signals: ["rain", "heavy_rain", "slippery", "waterlogging"],
    summary: "今天雨势更明显，地面可能有积水。"
  },
  thunderstorm: {
    label: "雷雨 / 雷电",
    condition: "雷雨",
    signals: ["rain", "heavy_rain", "slippery", "thunderstorm"],
    summary: "今天有雷雨，先避开窗边、带电设备和临时停留风险。"
  },
  fog: {
    label: "有雾 / 视线差",
    condition: "有雾",
    signals: ["fog", "low_visibility"],
    summary: "今天能见度偏低，先看清再走。"
  },
  high_temperature: {
    label: "高温",
    condition: "高温",
    signals: ["high_temperature"],
    summary: "今天天热，外出要注意补水和避晒。"
  },
  strong_wind: {
    label: "大风",
    condition: "大风",
    signals: ["strong_wind"],
    summary: "今天风比较大，路上要避开高处坠物风险。"
  },
  snow: {
    label: "降雪 / 路滑",
    condition: "降雪",
    signals: ["snow", "slippery"],
    summary: "今天有雪，地面更滑，行动前先站稳看清。"
  },
  ice: {
    label: "结冰 / 地面打滑",
    condition: "结冰",
    signals: ["ice", "icy", "slippery"],
    summary: "今天地面可能结冰，先放慢脚步，别在滑处停留。"
  }
});
const WORKBENCH_WEATHER_PRESET_ORDER = Object.freeze([
  "rain",
  "heavy_rain",
  "thunderstorm",
  "fog",
  "high_temperature",
  "strong_wind",
  "snow",
  "ice"
]);

const WORKBENCH_RECIPIENT_MODE_LABELS = Object.freeze({
  student_oral: "学生口头提醒",
  parent_group: "家长群同步"
});

function listEducationEventThemeOptions(assets) {
  const entries = Array.isArray(assets?.educationEventCalendar?.events)
    ? assets.educationEventCalendar.events
    : [];

  return entries
    .map((entry) => {
      const value = normalizeText(entry?.eventKey);
      const label = normalizeText(entry?.eventName);
      const mappedScenarioId = normalizeText(entry?.selectionThemeScenarioId || entry?.themeScenarioId);
      if (!value || !label || !mappedScenarioId) {
        return null;
      }

      const supportedPackKinds = Array.isArray(entry?.packKindScopes)
        ? uniqueTextList(entry.packKindScopes)
        : ["dismissal_1m", "weekly_5m", "holiday_30m"];
      const preheatDays = Number(entry?.selectionPreheatWindowDays?.before || 0);
      const description = preheatDays > 0
        ? `教育节点主题；可提前 ${preheatDays} 天预热，正式运行时会自动前置到开头`
        : "教育节点主题；命中当天时会自动前置到开头";

      return {
        value,
        label,
        description,
        supportedPackKinds,
        mappedScenarioId,
        selectionKind: "education_event_theme"
      };
    })
    .filter(Boolean);
}

function resolveEducationEventThemeLabels(assets, selectedThemeIds = []) {
  const optionMap = new Map(
    listEducationEventThemeOptions(assets).map((item) => [item.value, item.label])
  );
  return uniqueTextList(selectedThemeIds)
    .map((themeId) => optionMap.get(themeId) || null)
    .filter(Boolean);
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

function cloneJson(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function uniqueTextList(items = []) {
  return Array.from(new Set((Array.isArray(items) ? items : []).map(normalizeText).filter(Boolean)));
}

function inferGradeBandLabel(grade) {
  const numeric = inferGradeNumber(grade);
  if (!Number.isInteger(numeric) || numeric <= 0) {
    return null;
  }
  if (numeric <= 3) return "小学低年级";
  if (numeric <= 6) return "小学高年级";
  if (numeric <= 9) return "初中";
  return "高中";
}

function inferGradeNumber(grade) {
  if (Number.isInteger(grade) && grade > 0) {
    return grade;
  }
  const text = normalizeText(grade);
  if (!text) {
    return null;
  }
  const directNumber = Number(text);
  if (Number.isInteger(directNumber) && directNumber > 0) {
    return directNumber;
  }
  const namedMap = {
    初一: 7,
    初二: 8,
    初三: 9,
    高一: 10,
    高二: 11,
    高三: 12
  };
  if (namedMap[text]) {
    return namedMap[text];
  }
  const gradeMatch = text.match(/(十一|十二|十|[一二三四五六七八九]|\d{1,2})年级/u);
  if (gradeMatch) {
    return normalizeChineseOrDigitGrade(gradeMatch[1]);
  }
  return normalizeChineseOrDigitGrade(text);
}

function normalizeChineseOrDigitGrade(text) {
  const normalized = normalizeText(text);
  if (!normalized) {
    return null;
  }
  if (/^\d{1,2}$/u.test(normalized)) {
    return Number(normalized);
  }
  const chineseMap = {
    一: 1,
    二: 2,
    三: 3,
    四: 4,
    五: 5,
    六: 6,
    七: 7,
    八: 8,
    九: 9,
    十: 10,
    十一: 11,
    十二: 12
  };
  return chineseMap[normalized] || null;
}

function normalizeWorkbenchGradeValue(grade) {
  if (typeof grade === "string") {
    const text = grade.trim();
    return text || 3;
  }
  if (Number.isInteger(grade) && grade > 0) {
    return grade;
  }
  return 3;
}

function toLocalDatetimeInputValue(date = new Date()) {
  const local = new Date(date.getTime() - (date.getTimezoneOffset() * 60000));
  return local.toISOString().slice(0, 16);
}

function buildSchoolSafetyRuntimeWorkbenchBootModel() {
  const assets = loadSchoolSafetyV2SourceAssets();
  const scenarioOptions = (Array.isArray(assets?.scenarioRegistry?.scenarios) ? assets.scenarioRegistry.scenarios : [])
    .filter((item) => item?.runtimeSupported === true)
    .map((item) => ({
      value: item.scenarioId,
      label: item.label || item.displayName || item.scenarioId,
      description: item.description || item.runtimeSummary || item.scenarioId,
      supportedPackKinds: Array.isArray(item.supportedPackKinds) ? item.supportedPackKinds.slice() : []
    }));
  const educationEventThemeOptions = listEducationEventThemeOptions(assets);
  const packKindOptions = ["dismissal_1m", "weekly_5m", "holiday_30m"].map((packKind) => ({
    value: packKind,
    label: ({
      dismissal_1m: "1 分钟即时短提醒",
      weekly_5m: "5 分钟周度短讲",
      holiday_30m: "30 分钟专题长提醒"
    })[packKind],
    allowedRecipientModes: listAllowedRecipientModesForPackKind(assets, packKind)
  }));
  const recipientModeOptions = Object.entries(WORKBENCH_RECIPIENT_MODE_LABELS).map(([value, label]) => ({
    value,
    label
  }));

  return {
    schemaVersion: "tad_os_school_safety_runtime_workbench_boot_v1",
    scenarios: scenarioOptions,
    educationEventThemes: educationEventThemeOptions,
    packKinds: packKindOptions,
    recipientModes: recipientModeOptions,
    weatherPresets: buildWorkbenchWeatherPresetOptions(),
    defaults: {
      packKind: "dismissal_1m",
      recipientMode: "student_oral",
      selectedScenarioIds: ["traffic_safety"],
      selectedThemeIds: [],
      grade: 3,
      province: "广东省",
      city: "广州市",
      district: "",
      weatherPreset: "none",
      requestTimeLocal: toLocalDatetimeInputValue()
    }
  };
}

function buildWorkbenchWeatherPresetOptions() {
  return [
    { value: "none", label: "不注入天气模拟" },
    { value: WORKBENCH_REAL_WEATHER_PRESET, label: "真实天气 API（严格）" },
    ...WORKBENCH_WEATHER_PRESET_ORDER
      .map((preset) => {
        const profile = WORKBENCH_WEATHER_PRESETS[preset];
        if (!profile?.label) {
          return null;
        }
        return {
          value: preset,
          label: profile.label
        };
      })
      .filter(Boolean)
  ];
}

function listAllowedRecipientModesForPackKind(assets, packKind) {
  const configuredModes = assets?.coreRulePack?.packKinds?.[packKind]?.audienceModeContract?.allowedAudienceModes;
  const declaredModes = Array.isArray(configuredModes)
    ? configuredModes.map(normalizeText).filter(Boolean)
    : [];
  const supportedModes = declaredModes.filter((mode) => WORKBENCH_RECIPIENT_MODE_LABELS[mode]);
  if (supportedModes.length > 0) {
    return supportedModes;
  }
  return ["student_oral"];
}

function isWorkbenchRecipientModeAllowed(assets, packKind, recipientMode) {
  return listAllowedRecipientModesForPackKind(assets, packKind).includes(normalizeText(recipientMode));
}

function buildWeatherPresetFactAdmission({
  preset = "none",
  province = "",
  city = "",
  district = ""
} = {}) {
  if (normalizeText(preset) === WORKBENCH_REAL_WEATHER_PRESET) {
    return null;
  }
  const profile = WORKBENCH_WEATHER_PRESETS[normalizeText(preset)] || null;
  if (!profile) {
    return null;
  }

  const regionLabel = normalizeText(district) || normalizeText(city) || normalizeText(province) || "当前地区";
  return {
    schemaVersion: "tad_os_fact_admission_snapshot_v2",
    admittedFacts: [
      {
        factId: `school_safety.weather.current.workbench.${normalizeText(preset) || "weather"}`,
        factType: SCHOOL_SAFETY_WEATHER_FACT_TYPE,
        admissionState: "ready",
        generationAllowed: true,
        attributes: compactObject({
          scopeLevel: "city",
          condition: profile.condition,
          signals: profile.signals.slice(),
          regionLabel
        }),
        modelFacingSummary: `${regionLabel}${profile.summary}`
      }
    ],
    blockedFacts: [],
    factSources: ["provider:school_safety_v2_workbench_weather_preset"],
    preferredFactSource: "school_safety_v2_workbench_weather_preset",
    decisionSource: "school_safety_v2_workbench_weather_preset"
  };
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

function buildWorkbenchRealWeatherFact({
  weatherResult = {},
  regionLabel = ""
} = {}) {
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
        factId: `school_safety.weather.current.workbench.real.${Date.now()}`,
        factType: SCHOOL_SAFETY_WEATHER_FACT_TYPE,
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
    factSources: ["provider:school_safety_v2_workbench_weather_real"],
    preferredFactSource: "school_safety_v2_workbench_weather_real",
    decisionSource: "school_safety_v2_workbench_weather_real"
  };
}

async function resolveWorkbenchWeatherFactAdmission(payload = {}, baseDependencies = {}) {
  const preset = normalizeText(payload.weatherPreset) || "none";
  if (preset !== WORKBENCH_REAL_WEATHER_PRESET) {
    return {
      ok: true,
      contextFactAdmission: buildWeatherPresetFactAdmission({
        preset,
        province: payload.province,
        city: payload.city,
        district: payload.district
      }),
      weatherResolution: preset === "none"
        ? null
        : {
            mode: "preset",
            sourceState: "simulated",
            preset
          }
    };
  }

  const assets = loadSchoolSafetyV2SourceAssets();
  const weatherProviderConfig = assets?.packProfile?.weatherFactProvider;
  if (!weatherProviderConfig || typeof weatherProviderConfig !== "object") {
    return {
      ok: false,
      weatherResolution: {
        mode: WORKBENCH_REAL_WEATHER_PRESET,
        sourceState: "unavailable",
        reasonCode: "weather_provider_config_missing"
      }
    };
  }

  const regionLabel = normalizeText(payload.district)
    || normalizeText(payload.city)
    || normalizeText(payload.province)
    || "当前地区";
  const weatherContext = {
    region: compactObject({
      countryCode: "CN",
      provinceName: normalizeText(payload.province) || null,
      cityName: normalizeText(payload.city) || null,
      districtName: normalizeText(payload.district) || null
    }),
    regionLabel,
    requestTime: readLocalRequestTimeIso(payload.requestTimeLocal),
    timeFact: {}
  };

  const resolver = typeof baseDependencies.workbenchWeatherResolver === "function"
    ? {
        async resolveWeatherNow(context) {
          return baseDependencies.workbenchWeatherResolver(context);
        }
      }
    : createSchoolWeatherFactProvider(weatherProviderConfig, {
        fetchImpl: baseDependencies.weatherFactFetchImpl,
        env: baseDependencies.env || process.env,
        now: baseDependencies.weatherFactNow
      });

  const weatherResult = await resolver.resolveWeatherNow(weatherContext);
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

function buildSchoolSafetyWorkbenchSupport(baseDependencies = {}) {
  return {
    ...baseDependencies,
    ...createSchoolSafetyV2RuntimeSupport(baseDependencies.runtimeSupportOptions || {})
  };
}

function normalizeDraftPreviewSelection(selection = {}) {
  const requestedPackRef = normalizeText(selection?.targetPackRef) || PACK_ID;
  const adapter = SCHOOL_SAFETY_PACK_RULE_WORKBENCH_ADAPTERS[requestedPackRef];
  if (!adapter) {
    throw new Error(`pack_rule_workbench_adapter_missing:${requestedPackRef}`);
  }
  const assets = adapter.loadSourceAssets();
  return {
    adapter,
    baseAssets: assets,
    normalizedSelection: adapter.normalizeSelection(selection, assets)
  };
}

function buildDraftPreviewAssets({ selection = {}, ruleDraft = {} } = {}) {
  const { adapter, baseAssets, normalizedSelection } = normalizeDraftPreviewSelection(selection);
  return {
    adapter,
    normalizedSelection,
    draftAssets: adapter.applyRuleDraft({
      assets: baseAssets,
      selection: normalizedSelection,
      ruleDraft
    })
  };
}

function extractPromptMessages(messages = []) {
  const safeMessages = Array.isArray(messages) ? messages : [];
  return {
    system: safeMessages.find((item) => item?.role === "system")?.content || "",
    user: safeMessages.find((item) => item?.role === "user")?.content || ""
  };
}

function extractAdmittedFacts(sessionRecord = null) {
  const admittedFacts = sessionRecord?.prepareContext?.preparedRequestV2?.requestContext?.admittedFactSnapshot?.admittedFacts || [];
  const weatherFact = admittedFacts.find((fact) => fact?.factType === SCHOOL_SAFETY_WEATHER_FACT_TYPE) || null;
  const educationEvents = admittedFacts
    .filter((fact) => fact?.factType === SCHOOL_SAFETY_EDUCATION_EVENT_FACT_TYPE)
    .map((fact) => ({
      factId: fact.factId || null,
      eventKey: fact.attributes?.eventKey || null,
      eventName: fact.attributes?.eventName || null,
      themeScenarioId: fact.attributes?.themeScenarioId || null,
      openingLeadExample: fact.attributes?.openingLeadExample || null
    }));

  return {
    weather: weatherFact ? {
      condition: weatherFact.attributes?.condition || null,
      signals: Array.isArray(weatherFact.attributes?.signals) ? weatherFact.attributes.signals.slice() : [],
      summary: weatherFact.modelFacingSummary || null
    } : null,
    educationEvents
  };
}

function summarizeNodeExecution(execution = null, draftFieldName = null) {
  if (!execution || typeof execution !== "object") {
    return null;
  }
  const checkResult = execution.checkResult && typeof execution.checkResult === "object"
    ? {
        status: execution.checkResult.status || null,
        issueCount: execution.checkResult.issueCount ?? null,
        blockingIssueCount: execution.checkResult.blockingIssueCount ?? null,
        repairInstruction: execution.checkResult.repairInstruction || null,
        issues: Array.isArray(execution.checkResult.issues) ? execution.checkResult.issues.slice() : []
      }
    : null;

  return compactObject({
    nodeId: execution.nodeId || null,
    status: execution.status || null,
    failureReason: execution.failureReason || null,
    routeElapsedMs: execution.providerResponse?.elapsedMs
      ?? execution.checkerResponse?.elapsedMs
      ?? execution.repairResponse?.elapsedMs
      ?? execution.finisherResponse?.elapsedMs
      ?? null,
    provider: execution.providerResponse?.requestConfigSummary?.provider
      || execution.checkerResponse?.requestConfigSummary?.provider
      || execution.repairResponse?.requestConfigSummary?.provider
      || null,
    modelName: execution.providerResponse?.requestConfigSummary?.modelName
      || execution.checkerResponse?.requestConfigSummary?.modelName
      || execution.repairResponse?.requestConfigSummary?.modelName
      || null,
    checkResult,
    draft: draftFieldName ? execution[draftFieldName] || null : null
  });
}

function readFormalChain(chainResult = null) {
  return chainResult?.runtimeV2Formal?.chain || null;
}

function readFormalNodeResults(chainResult = null) {
  const formalChain = readFormalChain(chainResult);
  return formalChain?.formalMainline?.nodeResults || formalChain?.nodeResults || null;
}

function buildRuntimeFailureSummary({
  prepareResponse = null,
  chainResult = null,
  weatherResolution = null
} = {}) {
  if (weatherResolution && weatherResolution.ok === false) {
    return {
      phase: "weather",
      category: "weather_resolution_failed",
      reason: weatherResolution.reason || "weather_resolution_failed"
    };
  }

  if (prepareResponse && prepareResponse.status && prepareResponse.status !== "ready") {
    return {
      phase: "prepare",
      category: "prepare_failed",
      reason: prepareResponse?.runtimeV2Formal?.prepare?.failureReason
        || prepareResponse?.errors?.[0]?.message
        || "prepare_failed"
    };
  }

  const formalChain = readFormalChain(chainResult);
  const nodeResults = readFormalNodeResults(chainResult);
  const finalGuardrail = chainResult?.finalGuardrailDecision || null;
  const firstDraft = nodeResults?.firstDraft || null;
  const draftCheck = nodeResults?.draftCheck || null;
  const repair = nodeResults?.repair || null;
  const postFinisherCheck = nodeResults?.postFinisherCheck || null;
  const formalStatus = chainResult?.runtimeV2Formal?.formalStatus || formalChain?.formalStatus || null;
  const failureStage = formalChain?.failureStage || formalChain?.formalMainline?.failureStage || finalGuardrail?.failureStage || null;
  const failureReason = formalChain?.failureReason || formalChain?.formalMainline?.failureReason || finalGuardrail?.failureReason || null;

  if (formalStatus === "completed" && finalGuardrail?.allowed === true) {
    return compactObject({
      phase: "completed",
      category: "completed",
      reason: "completed",
      failureStage,
      failureReason
    });
  }

  if (firstDraft?.status === "failed") {
    return compactObject({
      phase: "firstDraft",
      category: firstDraft.failureClass || "first_draft_execution_failed",
      reason: firstDraft.failureReason || failureReason || "first_draft_execution_failed",
      failureStage,
      failureReason
    });
  }
  if (draftCheck?.status === "failed") {
    return compactObject({
      phase: "draftCheck",
      category: draftCheck.failureClass || "draft_check_execution_failed",
      reason: draftCheck.failureReason || failureReason || "draft_check_execution_failed",
      failureStage,
      failureReason
    });
  }
  if (repair?.status === "failed") {
    return compactObject({
      phase: "repair",
      category: repair.failureClass || "repair_execution_failed",
      reason: repair.failureReason || failureReason || "repair_execution_failed",
      failureStage,
      failureReason
    });
  }
  if (postFinisherCheck?.status === "failed") {
    return compactObject({
      phase: "postFinisherCheck",
      category: postFinisherCheck.failureClass || "post_finisher_check_failed",
      reason: postFinisherCheck.failureReason || failureReason || "post_finisher_check_failed",
      failureStage,
      failureReason
    });
  }
  if (finalGuardrail?.allowed === false) {
    return compactObject({
      phase: "finalGuardrail",
      category: "final_guardrail_blocked",
      reason: finalGuardrail.failureReason || finalGuardrail.decisionCode || failureReason || "final_guardrail_blocked",
      failureStage,
      failureReason
    });
  }

  return compactObject({
    phase: "completed",
    category: "completed",
    reason: "completed",
    failureStage,
    failureReason
  });
}

function buildSchoolSafetyWorkbenchSummary({ selection = {}, chainResult = null, admittedFacts = {} } = {}) {
  const themeLabels = uniqueTextList(selection.selectedScenarioIds);
  const selectedThemeLabels = uniqueTextList(selection.selectedThemeLabels);
  const educationEventNames = uniqueTextList((admittedFacts.educationEvents || []).map((item) => item.eventName));
  const finalAllowed = chainResult?.finalGuardrailDecision?.allowed === true;
  const deliveryStatus = chainResult?.finalGuardrailDecision
    ? (finalAllowed ? "ready" : "blocked")
    : null;
  const summaryParts = [
    `${selection.packKind || "unknown"} 已试跑`,
    themeLabels.length > 0 ? `主题：${themeLabels.join("、")}` : null,
    selectedThemeLabels.length > 0 ? `节点主题：${selectedThemeLabels.join("、")}` : null,
    selection.gradeBandLabel ? `对象：${selection.gradeBandLabel}` : null,
    admittedFacts.weather?.condition ? `天气：${admittedFacts.weather.condition}` : null,
    educationEventNames.length > 0 ? `教育节点：${educationEventNames.join("、")}` : null,
    chainResult?.formalStatus ? `主链：${chainResult.formalStatus}` : null,
    deliveryStatus ? `交付：${deliveryStatus}` : null
  ].filter(Boolean);
  return summaryParts.join("；");
}

function readLocalRequestTimeIso(requestTimeLocal = "") {
  const text = normalizeText(requestTimeLocal);
  if (!text) {
    return new Date().toISOString();
  }
  const value = text.includes(":") && text.length === 16 ? `${text}:00+08:00` : text;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toISOString();
  }
  return parsed.toISOString();
}

function slugifyWorkbenchName(value = "") {
  const normalized = normalizeText(value)
    .replace(/[^\p{L}\p{N}]+/gu, "_")
    .replace(/^_+|_+$/gu, "")
    .slice(0, 80);
  return normalized || `workbench_${Date.now()}`;
}

function formatWorkbenchMarkdownReport({ sampleName = "", payload = {}, result = {}, savedAt = "" } = {}) {
  const lines = [
    `# ${sampleName || "School Safety v2 Workbench Result"}`,
    "",
    `- 保存时间：${savedAt || new Date().toISOString()}`,
    `- PackKind：${result?.selection?.packKind || payload?.packKind || "unknown"}`,
    `- 主题：${Array.isArray(result?.selection?.selectedScenarioIds) ? result.selection.selectedScenarioIds.join("、") : ""}`,
    `- 年级：${result?.selection?.grade || payload?.grade || ""}`,
    `- 年段：${result?.selection?.gradeBandLabel || ""}`,
    `- 地区：${[result?.selection?.province || payload?.province, result?.selection?.city || payload?.city, result?.selection?.district || payload?.district].filter(Boolean).join("")}`,
    `- 天气模式：${result?.selection?.weatherPreset || payload?.weatherPreset || "none"}`,
    `- 主链状态：${result?.formalStatus || "unknown"}`,
    `- 交付状态：${result?.deliveryStatus || "unknown"}`,
    ""
  ];

  if (result?.weatherResolution) {
    lines.push("## 天气诊断", "");
    lines.push("```json");
    lines.push(JSON.stringify(result.weatherResolution, null, 2));
    lines.push("```", "");
  }

  if (result?.summaryText) {
    lines.push("## 运行摘要", "", result.summaryText, "");
  }

  if (result?.failureSummary) {
    lines.push("## 失败归因", "", "```json");
    lines.push(JSON.stringify(result.failureSummary, null, 2));
    lines.push("```", "");
  }

  if (result?.finalDraft) {
    lines.push("## 最终稿", "", "```text");
    lines.push([result.finalDraft.title || "", result.finalDraft.body || ""].filter(Boolean).join("\n"));
    lines.push("```", "");
  }

  if (result?.firstDraft) {
    lines.push("## 首稿", "", "```text");
    lines.push([result.firstDraft.title || "", result.firstDraft.body || ""].filter(Boolean).join("\n"));
    lines.push("```", "");
  }

  if (result?.firstDraftPrompt) {
    lines.push("## 首稿 Prompt", "", "```text");
    lines.push("system:");
    lines.push(result.firstDraftPrompt.system || "");
    lines.push("");
    lines.push("user:");
    lines.push(result.firstDraftPrompt.user || "");
    lines.push("```", "");
  }

  lines.push("## Draft Check / Repair / Guardrail", "", "```json");
  lines.push(JSON.stringify({
    firstDraftExecution: result?.firstDraftExecution || null,
    draftCheck: result?.draftCheck || null,
    draftCheckExecution: result?.draftCheckExecution || null,
    postFinisherCheck: result?.postFinisherCheck || null,
    repair: result?.repair || null,
    finalGuardrail: result?.finalGuardrail || null
  }, null, 2));
  lines.push("```", "");

  return `${lines.join("\n")}\n`;
}

function saveWorkbenchResultSnapshot({ payload = {}, result = {}, outputDir = null, sampleName = "" } = {}) {
  const savedAt = new Date().toISOString();
  const targetDir = path.resolve(outputDir || DEFAULT_WORKBENCH_RESULT_OUTPUT_DIR);
  const slug = slugifyWorkbenchName(sampleName || result?.summaryText || "school_safety_v2_workbench");
  const jsonPath = path.join(targetDir, `${slug}.json`);
  const mdPath = path.join(targetDir, `${slug}.md`);

  fs.mkdirSync(targetDir, { recursive: true });
  fs.writeFileSync(jsonPath, `${JSON.stringify({
    schemaVersion: "tad_os_school_safety_runtime_workbench_saved_result_v1",
    sampleName: sampleName || slug,
    savedAt,
    payload,
    result
  }, null, 2)}\n`, "utf8");
  fs.writeFileSync(mdPath, formatWorkbenchMarkdownReport({
    sampleName: sampleName || slug,
    payload,
    result,
    savedAt
  }), "utf8");

  return {
    sampleName: sampleName || slug,
    savedAt,
    outputDir: targetDir,
    jsonPath,
    mdPath
  };
}

async function runSchoolSafetyV2Workbench(payload = {}, baseDependencies = {}) {
  const startedAt = Date.now();
  let capturedFirstDraftMessages = [];
  const baseAssistantClient = baseDependencies.assistantLlmClient;
  const wrappedAssistantClient = baseAssistantClient
    ? {
        async invokeJsonDetailed(args = {}) {
          if (args?.config?.nodeId === "tr-v2.first_draft" && Array.isArray(args.messages)) {
            capturedFirstDraftMessages = args.messages.map((item) => ({
              role: item?.role || null,
              content: item?.content || ""
            }));
          }
          return baseAssistantClient.invokeJsonDetailed(args);
        }
      }
    : null;
  const dependencies = buildSchoolSafetyWorkbenchSupport({
    ...baseDependencies,
    ...(wrappedAssistantClient ? { assistantLlmClient: wrappedAssistantClient } : {})
  });
  const assets = loadSchoolSafetyV2SourceAssets();
  const selectedScenarioIds = uniqueTextList(payload.selectedScenarioIds);
  const selectedThemeIds = uniqueTextList(payload.selectedThemeIds);
  const primarySelectionIds = selectedScenarioIds.length > 0
    ? selectedScenarioIds
    : (selectedThemeIds.length > 0 ? selectedThemeIds : ["traffic_safety"]);
  const scenarioIds = selectedScenarioIds.length > 0 ? selectedScenarioIds : [];
  const selectedThemeLabels = resolveEducationEventThemeLabels(assets, selectedThemeIds);
  const requestedPackKind = normalizeText(payload.packKind) || "dismissal_1m";
  const requestedRecipientMode = normalizeText(payload.recipientMode) || "student_oral";
  const allowedRecipientModes = listAllowedRecipientModesForPackKind(assets, requestedPackKind);
  if (!isWorkbenchRecipientModeAllowed(assets, requestedPackKind, requestedRecipientMode)) {
    return {
      schemaVersion: "tad_os_school_safety_runtime_workbench_result_v1",
      formalStatus: "failed",
      summaryText: `当前 ${requestedPackKind} 只支持 ${allowedRecipientModes.join(" / ")}，不支持 ${requestedRecipientMode}。`,
      selection: {
        selectedScenarioIds: scenarioIds,
        selectedThemeIds,
        selectedThemeLabels,
        packKind: requestedPackKind,
        recipientMode: requestedRecipientMode,
        grade: normalizeWorkbenchGradeValue(payload.grade),
        gradeBandLabel: inferGradeBandLabel(payload.grade),
        province: normalizeText(payload.province) || null,
        city: normalizeText(payload.city) || null,
        district: normalizeText(payload.district) || null,
        weatherPreset: normalizeText(payload.weatherPreset) || "none"
      },
      validationError: {
        code: "unsupported_recipient_mode_for_pack_kind",
        packKind: requestedPackKind,
        recipientMode: requestedRecipientMode,
        allowedRecipientModes
      },
      request: null,
      prepare: null,
      timings: {
        prepareElapsedMs: null,
        runMainChainElapsedMs: null,
        totalElapsedMs: Date.now() - startedAt
      }
    };
  }
  const weatherAdmission = await resolveWorkbenchWeatherFactAdmission(payload, baseDependencies);
  if (!weatherAdmission.ok) {
    return {
      schemaVersion: "tad_os_school_safety_runtime_workbench_result_v1",
      formalStatus: "failed",
      summaryText: "真实天气解析失败，当前这轮没有进入正式主链。",
      selection: {
        selectedScenarioIds: scenarioIds,
        selectedThemeIds,
        selectedThemeLabels,
        packKind: normalizeText(payload.packKind) || "dismissal_1m",
        recipientMode: normalizeText(payload.recipientMode) || "student_oral",
        grade: normalizeWorkbenchGradeValue(payload.grade),
        gradeBandLabel: inferGradeBandLabel(payload.grade),
        province: normalizeText(payload.province) || null,
        city: normalizeText(payload.city) || null,
        district: normalizeText(payload.district) || null,
        weatherPreset: normalizeText(payload.weatherPreset) || "none"
      },
      request: null,
      prepare: null,
      admittedFacts: {
        weather: null,
        educationEvents: []
      },
      weatherResolution: weatherAdmission.weatherResolution || null,
      firstDraftPrompt: {
        system: "",
        user: ""
      },
      firstDraft: null,
      firstDraftExecution: null,
      draftCheck: null,
      repair: null,
      finalDraft: null,
      finalDraftExecution: null,
      finalGuardrail: null,
      timings: {
        prepareElapsedMs: null,
        runMainChainElapsedMs: null,
        totalElapsedMs: Date.now() - startedAt
      }
    };
  }
  const request = buildSchoolSafetyV2FormalRequest({
    requestId: normalizeText(payload.requestId) || `school_safety_v2_workbench_${Date.now()}`,
    scenarioId: primarySelectionIds[0],
    selectedScenarioIds: scenarioIds.length > 0 ? scenarioIds : null,
    selectedThemeIds: selectedThemeIds.length > 0 ? selectedThemeIds : null,
    packKind: normalizeText(payload.packKind) || "dismissal_1m",
    recipientMode: normalizeText(payload.recipientMode) || "student_oral",
    grade: normalizeWorkbenchGradeValue(payload.grade),
    province: normalizeText(payload.province) || null,
    city: normalizeText(payload.city) || null,
    district: normalizeText(payload.district) || null,
    timeContext: {
      requestTime: readLocalRequestTimeIso(payload.requestTimeLocal),
      timezone: WORKBENCH_TIMEZONE
    },
    contextFactAdmission: weatherAdmission.contextFactAdmission
  });

  const prepareStartedAt = Date.now();
  const prepareSession = await prepareRuntimeV2Session(request, dependencies);
  const prepareElapsedMs = Date.now() - prepareStartedAt;
  const prepareResponse = prepareSession?.response || {};
  const responseContextId = prepareResponse.responseContextId || null;
  const sessionRecord = responseContextId
    ? dependencies.sessionStore.getResponseContext(responseContextId)
    : null;

  if (!responseContextId || !sessionRecord) {
    return {
      schemaVersion: "tad_os_school_safety_runtime_workbench_result_v1",
      formalStatus: "failed",
      summaryText: "prepare 失败，未拿到可运行上下文。",
      selection: {
        selectedScenarioIds: scenarioIds,
        selectedThemeIds,
        selectedThemeLabels,
        packKind: request.inputSlots?.requestPurpose?.packKind || null,
        recipientMode: request.inputSlots?.requestPurpose?.recipientMode || null,
        grade: normalizeWorkbenchGradeValue(payload.grade),
        gradeBandLabel: inferGradeBandLabel(payload.grade)
      },
      request,
      prepare: prepareResponse,
      timings: {
        prepareElapsedMs,
        runMainChainElapsedMs: null,
        totalElapsedMs: Date.now() - startedAt
      }
    };
  }

  const runStartedAt = Date.now();
  const chainResult = await runRuntimeV2FormalMainChain({
    sessionRecord,
    dependencies
  });
  const runMainChainElapsedMs = Date.now() - runStartedAt;
  const admittedFacts = extractAdmittedFacts(sessionRecord);
  const formalStatus = chainResult?.runtimeV2Formal?.formalStatus
    || (chainResult?.finalDraft?.draft ? "completed" : "failed");
  const deliveryStatus = chainResult?.finalGuardrailDecision
    ? (chainResult.finalGuardrailDecision.allowed ? "deliverable" : "blocked")
    : "unknown";
  const postFinisherCheckExecution = chainResult?.runtimeV2Formal?.chain?.nodeResults?.postFinisherCheck || null;
  const nodeResults = readFormalNodeResults(chainResult);

  return {
    schemaVersion: "tad_os_school_safety_runtime_workbench_result_v1",
    formalStatus,
    deliveryStatus,
    summaryText: buildSchoolSafetyWorkbenchSummary({
      selection: {
        selectedScenarioIds: scenarioIds,
        selectedThemeIds,
        selectedThemeLabels,
        packKind: request.inputSlots?.requestPurpose?.packKind || null,
        recipientMode: request.inputSlots?.requestPurpose?.recipientMode || null,
        grade: normalizeWorkbenchGradeValue(payload.grade),
        gradeBandLabel: inferGradeBandLabel(payload.grade)
      },
      chainResult,
      admittedFacts
    }),
    selection: {
      selectedScenarioIds: scenarioIds,
      selectedThemeIds,
      selectedThemeLabels,
      packKind: request.inputSlots?.requestPurpose?.packKind || null,
      recipientMode: request.inputSlots?.requestPurpose?.recipientMode || null,
      grade: normalizeWorkbenchGradeValue(payload.grade),
      gradeBandLabel: inferGradeBandLabel(payload.grade),
      province: normalizeText(payload.province) || null,
      city: normalizeText(payload.city) || null,
      district: normalizeText(payload.district) || null,
      weatherPreset: normalizeText(payload.weatherPreset) || "none"
    },
    request,
    prepare: {
      status: prepareResponse.status || null,
      responseContextId,
      formalPrepare: prepareResponse.runtimeV2Formal?.prepare || null
    },
    admittedFacts,
    weatherResolution: weatherAdmission.weatherResolution || null,
    firstDraftPrompt: extractPromptMessages(capturedFirstDraftMessages),
    firstDraft: chainResult?.firstDraft?.draft || null,
    firstDraftExecution: summarizeNodeExecution(chainResult?.firstDraft?.execution || null, "generatedDraft"),
    draftCheck: chainResult?.firstDraft?.draftCheck || null,
    draftCheckExecution: summarizeNodeExecution(nodeResults?.draftCheck || null),
    postFinisherCheck: summarizeNodeExecution(postFinisherCheckExecution),
    repair: compactObject({
      execution: summarizeNodeExecution(chainResult?.repair?.execution || null, "repairedDraft"),
      draft: chainResult?.repair?.draft || null,
      draftCheck: chainResult?.repair?.draftCheck || null
    }),
    finalDraft: chainResult?.finalDraft?.draft || null,
    finalDraftExecution: summarizeNodeExecution(chainResult?.finalDraft?.execution || null, "finalDraft"),
    finalGuardrail: chainResult?.finalGuardrailDecision || null,
    failureSummary: buildRuntimeFailureSummary({
      prepareResponse,
      chainResult,
      weatherResolution: weatherAdmission.weatherResolution || null
    }),
    timings: {
      prepareElapsedMs,
      runMainChainElapsedMs,
      totalElapsedMs: Date.now() - startedAt
    }
  };
}

async function runSchoolSafetyV2PackRuleDraftWorkbench(payload = {}, baseDependencies = {}) {
  const startedAt = Date.now();
  let capturedFirstDraftMessages = [];
  const baseAssistantClient = baseDependencies.assistantLlmClient;
  const wrappedAssistantClient = baseAssistantClient
    ? {
        async invokeJsonDetailed(args = {}) {
          if (args?.config?.nodeId === "tr-v2.first_draft" && Array.isArray(args.messages)) {
            capturedFirstDraftMessages = args.messages.map((item) => ({
              role: item?.role || null,
              content: item?.content || ""
            }));
          }
          return baseAssistantClient.invokeJsonDetailed(args);
        }
      }
    : null;

  const ruleDraft = payload?.ruleDraft && typeof payload.ruleDraft === "object"
    ? cloneJson(payload.ruleDraft)
    : {};
  const previewBuild = buildDraftPreviewAssets({
    selection: {
      ...(payload?.selection || {}),
      targetPackRef: payload?.targetPackRef || null
    },
    ruleDraft
  });
  const rawRuntimeRequest = payload?.runtimeRequest && typeof payload.runtimeRequest === "object"
    ? payload.runtimeRequest
    : {};
  const runtimeRequest = {
    requestTimeLocal: rawRuntimeRequest.requestTimeLocal,
    weatherPreset: normalizeText(rawRuntimeRequest.factPreset) || normalizeText(rawRuntimeRequest.weatherPreset) || "none",
    province: normalizeText(rawRuntimeRequest.regionLevel1) || normalizeText(rawRuntimeRequest.province) || "",
    city: normalizeText(rawRuntimeRequest.regionLevel2) || normalizeText(rawRuntimeRequest.city) || "",
    district: normalizeText(rawRuntimeRequest.regionLevel3) || normalizeText(rawRuntimeRequest.district) || ""
  };
  const weatherAdmission = await resolveWorkbenchWeatherFactAdmission(runtimeRequest, baseDependencies);

  if (!weatherAdmission.ok) {
    return {
      schemaVersion: "tad_os_school_safety_runtime_workbench_result_v1",
      formalStatus: "failed",
      summaryText: "真实天气解析失败，当前草案没有进入正式主链试跑。",
      selection: {
        selectedScenarioIds: [previewBuild.normalizedSelection.contextProfileRef],
        packKind: previewBuild.normalizedSelection.deliveryProfileRef,
        recipientMode: previewBuild.normalizedSelection.audienceProfileRef,
        grade: previewBuild.normalizedSelection.audienceSegmentRef,
        gradeBandLabel: previewBuild.normalizedSelection.audienceSegmentRef
      },
      draftPreview: {
        enabled: true,
        targetPackRef: previewBuild.adapter.targetPackRef,
        selection: previewBuild.normalizedSelection,
        usesDraftRuleProjection: true
      },
      request: null,
      prepare: null,
      admittedFacts: {
        weather: null,
        educationEvents: []
      },
      weatherResolution: weatherAdmission.weatherResolution || null,
      firstDraftPrompt: {
        system: "",
        user: ""
      },
      firstDraft: null,
      firstDraftExecution: null,
      draftCheck: null,
      repair: null,
      finalDraft: null,
      finalDraftExecution: null,
      finalGuardrail: null,
      timings: {
        prepareElapsedMs: null,
        runMainChainElapsedMs: null,
        totalElapsedMs: Date.now() - startedAt
      }
    };
  }

  const request = buildSchoolSafetyV2FormalRequest({
    requestId: normalizeText(payload.requestId) || `school_safety_v2_draft_preview_${Date.now()}`,
    scenarioId: previewBuild.normalizedSelection.contextProfileRef,
    selectedScenarioIds: [previewBuild.normalizedSelection.contextProfileRef],
    packKind: previewBuild.normalizedSelection.deliveryProfileRef,
    recipientMode: previewBuild.normalizedSelection.audienceProfileRef,
    gradeBand: previewBuild.normalizedSelection.audienceSegmentRef,
    province: normalizeText(runtimeRequest.province) || null,
    city: normalizeText(runtimeRequest.city) || null,
    district: normalizeText(runtimeRequest.district) || null,
    timeContext: {
      requestTime: readLocalRequestTimeIso(runtimeRequest.requestTimeLocal),
      timezone: WORKBENCH_TIMEZONE
    },
    contextFactAdmission: weatherAdmission.contextFactAdmission
  });

  const dependencies = buildSchoolSafetyWorkbenchSupport({
    ...baseDependencies,
    ...(wrappedAssistantClient ? { assistantLlmClient: wrappedAssistantClient } : {}),
    runtimeSupportOptions: {
      assets: previewBuild.draftAssets
    }
  });

  const prepareStartedAt = Date.now();
  const prepareSession = await prepareRuntimeV2Session(request, dependencies);
  const prepareElapsedMs = Date.now() - prepareStartedAt;
  const prepareResponse = prepareSession?.response || {};
  const responseContextId = prepareResponse.responseContextId || null;
  const sessionRecord = responseContextId
    ? dependencies.sessionStore.getResponseContext(responseContextId)
    : null;

  if (!responseContextId || !sessionRecord) {
    return {
      schemaVersion: "tad_os_school_safety_runtime_workbench_result_v1",
      formalStatus: "failed",
      summaryText: "prepare 失败，草案临时 pack 没有拿到可运行上下文。",
      selection: {
        selectedScenarioIds: [previewBuild.normalizedSelection.contextProfileRef],
        packKind: request.inputSlots?.requestPurpose?.packKind || null,
        recipientMode: request.inputSlots?.requestPurpose?.recipientMode || null,
        grade: previewBuild.normalizedSelection.audienceSegmentRef,
        gradeBandLabel: previewBuild.normalizedSelection.audienceSegmentRef
      },
      draftPreview: {
        enabled: true,
        targetPackRef: previewBuild.adapter.targetPackRef,
        selection: previewBuild.normalizedSelection,
        usesDraftRuleProjection: true
      },
      request,
      prepare: prepareResponse,
      timings: {
        prepareElapsedMs,
        runMainChainElapsedMs: null,
        totalElapsedMs: Date.now() - startedAt
      }
    };
  }

  const runStartedAt = Date.now();
  const chainResult = await runRuntimeV2FormalMainChain({
    sessionRecord,
    dependencies
  });
  const runMainChainElapsedMs = Date.now() - runStartedAt;
  const admittedFacts = extractAdmittedFacts(sessionRecord);
  const formalStatus = chainResult?.runtimeV2Formal?.formalStatus
    || (chainResult?.finalDraft?.draft ? "completed" : "failed");
  const deliveryStatus = chainResult?.finalGuardrailDecision
    ? (chainResult.finalGuardrailDecision.allowed ? "deliverable" : "blocked")
    : "unknown";
  const postFinisherCheckExecution = chainResult?.runtimeV2Formal?.chain?.nodeResults?.postFinisherCheck || null;
  const nodeResults = readFormalNodeResults(chainResult);

  return {
    schemaVersion: "tad_os_school_safety_runtime_workbench_result_v1",
    formalStatus,
    deliveryStatus,
    summaryText: buildSchoolSafetyWorkbenchSummary({
      selection: {
        selectedScenarioIds: [previewBuild.normalizedSelection.contextProfileRef],
        packKind: request.inputSlots?.requestPurpose?.packKind || null,
        recipientMode: request.inputSlots?.requestPurpose?.recipientMode || null,
        grade: previewBuild.normalizedSelection.audienceSegmentRef,
        gradeBandLabel: previewBuild.normalizedSelection.audienceSegmentRef
      },
      chainResult,
      admittedFacts
    }),
    selection: {
      selectedScenarioIds: [previewBuild.normalizedSelection.contextProfileRef],
      packKind: request.inputSlots?.requestPurpose?.packKind || null,
      recipientMode: request.inputSlots?.requestPurpose?.recipientMode || null,
      grade: previewBuild.normalizedSelection.audienceSegmentRef,
      gradeBandLabel: previewBuild.normalizedSelection.audienceSegmentRef,
      province: normalizeText(runtimeRequest.province) || null,
      city: normalizeText(runtimeRequest.city) || null,
      district: normalizeText(runtimeRequest.district) || null,
      weatherPreset: normalizeText(runtimeRequest.weatherPreset) || "none"
    },
    draftPreview: {
      enabled: true,
      targetPackRef: previewBuild.adapter.targetPackRef,
      selection: previewBuild.normalizedSelection,
      usesDraftRuleProjection: true
    },
    request,
    prepare: {
      status: prepareResponse.status || null,
      responseContextId,
      formalPrepare: prepareResponse.runtimeV2Formal?.prepare || null
    },
    admittedFacts,
    weatherResolution: weatherAdmission.weatherResolution || null,
    firstDraftPrompt: extractPromptMessages(capturedFirstDraftMessages),
    firstDraft: chainResult?.firstDraft?.draft || null,
    firstDraftExecution: summarizeNodeExecution(chainResult?.firstDraft?.execution || null, "generatedDraft"),
    draftCheck: chainResult?.firstDraft?.draftCheck || null,
    draftCheckExecution: summarizeNodeExecution(nodeResults?.draftCheck || null),
    postFinisherCheck: summarizeNodeExecution(postFinisherCheckExecution),
    repair: compactObject({
      execution: summarizeNodeExecution(chainResult?.repair?.execution || null, "repairedDraft"),
      draft: chainResult?.repair?.draft || null,
      draftCheck: chainResult?.repair?.draftCheck || null
    }),
    finalDraft: chainResult?.finalDraft?.draft || null,
    finalDraftExecution: summarizeNodeExecution(chainResult?.finalDraft?.execution || null, "finalDraft"),
    finalGuardrail: chainResult?.finalGuardrailDecision || null,
    failureSummary: buildRuntimeFailureSummary({
      prepareResponse,
      chainResult,
      weatherResolution: weatherAdmission.weatherResolution || null
    }),
    timings: {
      prepareElapsedMs,
      runMainChainElapsedMs,
      totalElapsedMs: Date.now() - startedAt
    }
  };
}

function sendRuntimeJson(response, statusCode, payload) {
  sendJson(response, statusCode, sanitizeFormalRuntimeResponse(payload));
}

function buildSessionStore(options = {}) {
  if (options.sessionStore) {
    return options.sessionStore;
  }

  if (typeof options.responseContextStoreDir === "string" && options.responseContextStoreDir.trim().length > 0) {
    return createSessionStore({
      responseContextTtlMs: Number.isFinite(options.responseContextTtlMs) && options.responseContextTtlMs > 0
        ? options.responseContextTtlMs
        : 60_000,
      backend: createFileSessionStoreBackend({
        dirPath: options.responseContextStoreDir
      })
    });
  }

  return createSessionStore({
    responseContextTtlMs: Number.isFinite(options.responseContextTtlMs) && options.responseContextTtlMs > 0
      ? options.responseContextTtlMs
      : 60_000
  });
}

function buildAssistantClient(options = {}) {
  const baseClient = options.assistantLlmClient || createDeploymentBoundAssistantLlmClient({
    env: options.env || process.env,
    bindingFilePath: options.providerBindingFilePath || process.env.TAD_OS_PROVIDER_BINDING_FILE
  });

  return createResilientAssistantLlmClient(baseClient, {
    env: options.env || process.env,
    ...(options.assistantLlmResilienceOptions && typeof options.assistantLlmResilienceOptions === "object"
      ? options.assistantLlmResilienceOptions
      : {})
  });
}

function buildWorkbenchJobQueue(options = {}) {
  if (options.workbenchJobQueue) {
    return options.workbenchJobQueue;
  }

  const env = options.env || process.env;
  const backendKind = normalizeText(options.workbenchJobQueueBackend || env.TAD_OS_WORKBENCH_JOB_QUEUE_BACKEND);
  const redisUrl = options.workbenchJobQueueRedisUrl || env.TAD_OS_WORKBENCH_JOB_QUEUE_REDIS_URL || null;
  const redisHost = options.workbenchJobQueueRedisHost || env.TAD_OS_WORKBENCH_JOB_QUEUE_REDIS_HOST || null;
  const redisPort = options.workbenchJobQueueRedisPort || env.TAD_OS_WORKBENCH_JOB_QUEUE_REDIS_PORT || null;
  const leaseTimeoutMs = Number(options.workbenchJobLeaseTimeoutMs || env.TAD_OS_WORKBENCH_JOB_LEASE_TIMEOUT_MS);
  const resolvedLeaseTimeoutMs = Number.isInteger(leaseTimeoutMs) && leaseTimeoutMs > 0 ? leaseTimeoutMs : null;

  if (backendKind === "redis" || normalizeText(redisUrl)) {
    if (!normalizeText(redisUrl) && (!normalizeText(redisHost) || !normalizeText(redisPort))) {
      throw new Error("school_safety_v2_workbench_redis_queue_requires_explicit_connection");
    }
    return createJobQueue({
      backend: createRedisJobQueueBackend({
        url: redisUrl,
        host: redisHost,
        port: redisPort,
        password: options.workbenchJobQueueRedisPassword || env.TAD_OS_WORKBENCH_JOB_QUEUE_REDIS_PASSWORD || null,
        db: options.workbenchJobQueueRedisDb || env.TAD_OS_WORKBENCH_JOB_QUEUE_REDIS_DB || null,
        namespace: options.workbenchJobQueueRedisNamespace || env.TAD_OS_WORKBENCH_JOB_QUEUE_REDIS_NAMESPACE || null
      }),
      ...(resolvedLeaseTimeoutMs ? { leaseTimeoutMs: resolvedLeaseTimeoutMs } : {})
    });
  }

  if (typeof options.workbenchJobQueueStoreDir === "string" && options.workbenchJobQueueStoreDir.trim().length > 0) {
    return createJobQueue({
      backend: createFileJobQueueBackend({
        dirPath: options.workbenchJobQueueStoreDir
      }),
      ...(resolvedLeaseTimeoutMs ? { leaseTimeoutMs: resolvedLeaseTimeoutMs } : {})
    });
  }

  return null;
}

function buildWorkbenchWorkerRegistry(options = {}) {
  if (options.workbenchWorkerRegistry) {
    return options.workbenchWorkerRegistry;
  }

  const env = options.env || process.env;
  const backendKind = normalizeText(options.workbenchWorkerRegistryBackend || env.TAD_OS_WORKBENCH_WORKER_REGISTRY_BACKEND);
  const heartbeatTtlMs = Number(options.workbenchWorkerHeartbeatTtlMs || env.TAD_OS_WORKBENCH_WORKER_HEARTBEAT_TTL_MS);
  const resolvedHeartbeatTtlMs = Number.isInteger(heartbeatTtlMs) && heartbeatTtlMs > 0 ? heartbeatTtlMs : null;

  if (backendKind === "file") {
    const dirPath = normalizeText(options.workbenchWorkerRegistryDir || env.TAD_OS_WORKBENCH_WORKER_REGISTRY_DIR);
    if (!dirPath) {
      throw new Error("school_safety_v2_workbench_worker_registry_file_dir_required");
    }
    return createWorkerRegistry({
      backend: createFileWorkerRegistryBackend({
        dirPath
      }),
      ...(resolvedHeartbeatTtlMs ? { heartbeatTtlMs: resolvedHeartbeatTtlMs } : {})
    });
  }

  if (backendKind === "redis") {
    const redisUrl = options.workbenchWorkerRegistryRedisUrl || env.TAD_OS_WORKBENCH_WORKER_REGISTRY_REDIS_URL || null;
    const redisHost = options.workbenchWorkerRegistryRedisHost || env.TAD_OS_WORKBENCH_WORKER_REGISTRY_REDIS_HOST || null;
    const redisPort = options.workbenchWorkerRegistryRedisPort || env.TAD_OS_WORKBENCH_WORKER_REGISTRY_REDIS_PORT || null;
    if (!normalizeText(redisUrl) && (!normalizeText(redisHost) || !normalizeText(redisPort))) {
      throw new Error("school_safety_v2_workbench_worker_registry_redis_requires_explicit_connection");
    }
    return createWorkerRegistry({
      backend: createRedisWorkerRegistryBackend({
        url: redisUrl,
        host: redisHost,
        port: redisPort,
        password: options.workbenchWorkerRegistryRedisPassword || env.TAD_OS_WORKBENCH_WORKER_REGISTRY_REDIS_PASSWORD || null,
        db: options.workbenchWorkerRegistryRedisDb || env.TAD_OS_WORKBENCH_WORKER_REGISTRY_REDIS_DB || null,
        namespace: options.workbenchWorkerRegistryRedisNamespace || env.TAD_OS_WORKBENCH_WORKER_REGISTRY_REDIS_NAMESPACE || null
      }),
      ...(resolvedHeartbeatTtlMs ? { heartbeatTtlMs: resolvedHeartbeatTtlMs } : {})
    });
  }

  return null;
}

function createRuntimeV2Dependencies(options = {}) {
  if (!options.sessionStore && (!Number.isFinite(options.responseContextTtlMs) || options.responseContextTtlMs <= 0)) {
    throw new Error("createApp requires explicit positive responseContextTtlMs or sessionStore");
  }

  const sessionStore = buildSessionStore(options);

  return {
    sessionStore,
    assistantLlmClient: buildAssistantClient(options),
    env: options.env || process.env,
    weatherFactFetchImpl: options.weatherFactFetchImpl || null,
    weatherFactNow: options.weatherFactNow || null,
    workbenchWeatherResolver: options.workbenchWeatherResolver || null,
    workbenchResultOutputDir: options.workbenchResultOutputDir || process.env.TAD_OS_WORKBENCH_RESULT_OUTPUT_DIR || DEFAULT_WORKBENCH_RESULT_OUTPUT_DIR,
    packResolver: options.packResolver || options.formalPackResolver || null,
    formalPackResolver: options.formalPackResolver || options.packResolver || null,
    packCompiler: options.packCompiler || options.formalRuntimeInputCompiler || null,
    formalRuntimeInputCompiler: options.formalRuntimeInputCompiler || options.packCompiler || null,
    selectionIndex: options.selectionIndex || options.routeSelectionIndex || options.packSelectionIndex || null,
    routeSelectionIndex: options.routeSelectionIndex || options.selectionIndex || null,
    packSelectionIndex: options.packSelectionIndex || options.selectionIndex || null,
    sessionId: options.sessionId || null,
    traceId: options.traceId || null
  };
}

function createSchoolSafetyRuntimeWorkbenchDependencies(options = {}) {
  const sessionStore = buildSessionStore({
    ...options,
    responseContextTtlMs: Number.isFinite(options.responseContextTtlMs) && options.responseContextTtlMs > 0
      ? options.responseContextTtlMs
      : 60_000
  });

  return {
    sessionStore,
    jobQueue: buildWorkbenchJobQueue(options),
    workerRegistry: buildWorkbenchWorkerRegistry(options),
    assistantLlmClient: buildAssistantClient(options),
    env: options.env || process.env,
    weatherFactFetchImpl: options.weatherFactFetchImpl || null,
    weatherFactNow: options.weatherFactNow || null,
    workbenchWeatherResolver: options.workbenchWeatherResolver || null,
    workbenchResultOutputDir: options.workbenchResultOutputDir || process.env.TAD_OS_WORKBENCH_RESULT_OUTPUT_DIR || DEFAULT_WORKBENCH_RESULT_OUTPUT_DIR,
    packResolver: options.packResolver || options.formalPackResolver || null,
    formalPackResolver: options.formalPackResolver || options.packResolver || null,
    packCompiler: options.packCompiler || options.formalRuntimeInputCompiler || null,
    formalRuntimeInputCompiler: options.formalRuntimeInputCompiler || options.packCompiler || null,
    selectionIndex: options.selectionIndex || options.routeSelectionIndex || options.packSelectionIndex || null,
    routeSelectionIndex: options.routeSelectionIndex || options.selectionIndex || null,
    packSelectionIndex: options.packSelectionIndex || options.selectionIndex || null,
    sessionId: options.sessionId || null,
    traceId: options.traceId || null
  };
}

function readRequiredJobQueue(dependencies = {}) {
  if (!dependencies.jobQueue) {
    throw new Error("school_safety_v2_workbench_job_queue_not_configured");
  }
  return dependencies.jobQueue;
}

async function buildWorkbenchRuntimeState(dependencies = {}) {
  const jobQueue = readRequiredJobQueue(dependencies);
  const queueStats = typeof jobQueue.getStats === "function"
    ? await jobQueue.getStats()
    : null;
  const workerStats = dependencies.workerRegistry && typeof dependencies.workerRegistry.getStats === "function"
    ? await dependencies.workerRegistry.getStats()
    : null;
  const workers = dependencies.workerRegistry && typeof dependencies.workerRegistry.listWorkers === "function"
    ? await dependencies.workerRegistry.listWorkers()
    : [];

  return {
    schemaVersion: "tad_os_school_safety_runtime_workbench_runtime_state_v1",
    queue: {
      ...(typeof jobQueue.getConfig === "function" ? jobQueue.getConfig() : {}),
      stats: queueStats
    },
    workers: {
      configured: Boolean(dependencies.workerRegistry),
      ...(dependencies.workerRegistry && typeof dependencies.workerRegistry.getConfig === "function"
        ? dependencies.workerRegistry.getConfig()
        : {}),
      stats: workerStats,
      items: Array.isArray(workers) ? workers : []
    },
    timestamp: new Date().toISOString()
  };
}

async function handleRuntimeV2Route({
  request,
  response,
  requestUrl,
  dependencies,
  host,
  port
}) {
  const pathname = requestUrl.pathname;

  if (request.method === "GET" && pathname === "/health") {
    sendJson(response, 200, {
      status: "ok",
      service: "tad-os-runtime",
      host,
      port,
      timestamp: new Date().toISOString()
    });
    return true;
  }

  if (request.method === "GET" && pathname === "/playground") {
    sendHtml(response, 200, renderPlaygroundShell());
    return true;
  }

  if (request.method === "GET" && pathname === "/school-safety-v2-workbench") {
    sendHtml(response, 200, renderSchoolSafetyRuntimeWorkbenchShell({
      bootModel: buildSchoolSafetyRuntimeWorkbenchBootModel()
    }));
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/prepare") {
    try {
      const payload = await collectRequestBody(request);
      const result = await prepareRuntimeV2Session(payload, dependencies);
      sendRuntimeJson(response, 200, result.response);
    } catch (error) {
      sendJson(response, 400, {
        error: "bad_request",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/run-main-chain") {
    try {
      const payload = await collectRequestBody(request);
      const responseContextId = typeof payload?.responseContextId === "string" ? payload.responseContextId.trim() : "";

      if (!responseContextId) {
        sendJson(response, 400, {
          error: "missing_response_context_id",
          details: ["responseContextId 必须是非空字符串。"]
        });
        return true;
      }

      const sessionRecord = dependencies.sessionStore.getResponseContext(responseContextId);
      if (!sessionRecord) {
        sendJson(response, 404, {
          error: "response_context_not_found",
          details: [`未找到 responseContextId=${responseContextId} 对应的 prepare 上下文，可能已过期或从未写入。`]
        });
        return true;
      }

      if (!sessionRecord?.prepareContext?.runtimeV2FormalPrepare) {
        sendJson(response, 409, {
          error: "formal_prepare_context_missing",
          details: ["当前 responseContext 记录不包含 V2 正式 prepare 上下文，不能启动正式 main-chain。"]
        });
        return true;
      }

      const result = await runRuntimeV2FormalMainChain({
        sessionRecord,
        dependencies
      });
      sendRuntimeJson(response, 200, result);
    } catch (error) {
      sendJson(response, 400, {
        error: "bad_request",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/school-safety-v2/workbench/run") {
    try {
      const payload = await collectRequestBody(request);
      const result = await runSchoolSafetyV2Workbench(payload, dependencies);
      sendJson(response, 200, result);
    } catch (error) {
      sendJson(response, 400, {
        error: "school_safety_v2_workbench_run_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/school-safety-v2/workbench/run-async") {
    try {
      const payload = await collectRequestBody(request);
      const jobQueue = readRequiredJobQueue(dependencies);
      const job = await jobQueue.enqueueJob({
        jobType: SCHOOL_SAFETY_WORKBENCH_JOB_TYPE,
        payload,
        metadata: {
          requestId: normalizeText(payload?.requestId) || null,
          packKind: normalizeText(payload?.packKind) || null,
          recipientMode: normalizeText(payload?.recipientMode) || null
        }
      });
      sendJson(response, 202, {
        schemaVersion: "tad_os_school_safety_runtime_workbench_job_ticket_v1",
        jobId: job.jobId,
        jobType: job.jobType,
        status: job.status
      });
    } catch (error) {
      const statusCode = error.message === "school_safety_v2_workbench_job_queue_not_configured" ? 500 : 400;
      sendJson(response, statusCode, {
        error: error.message === "school_safety_v2_workbench_job_queue_not_configured"
          ? error.message
          : "school_safety_v2_workbench_run_async_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "GET" && pathname === "/api/v0/school-safety-v2/workbench/jobs") {
    try {
      const jobQueue = readRequiredJobQueue(dependencies);
      const jobId = normalizeText(requestUrl.searchParams.get("jobId"));
      if (!jobId) {
        sendJson(response, 400, {
          error: "missing_job_id",
          details: ["jobId 必须是非空字符串。"]
        });
        return true;
      }

      const job = await jobQueue.getJob(jobId);
      if (!job) {
        sendJson(response, 404, {
          error: "workbench_job_not_found",
          details: [`未找到 jobId=${jobId} 对应的异步任务。`]
        });
        return true;
      }

      sendJson(response, 200, job);
    } catch (error) {
      const statusCode = error.message === "school_safety_v2_workbench_job_queue_not_configured" ? 500 : 400;
      sendJson(response, statusCode, {
        error: error.message === "school_safety_v2_workbench_job_queue_not_configured"
          ? error.message
          : "school_safety_v2_workbench_job_query_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "GET" && pathname === "/api/v0/school-safety-v2/workbench/runtime-state") {
    try {
      const state = await buildWorkbenchRuntimeState(dependencies);
      sendJson(response, 200, state);
    } catch (error) {
      const statusCode = error.message === "school_safety_v2_workbench_job_queue_not_configured" ? 500 : 400;
      sendJson(response, statusCode, {
        error: error.message === "school_safety_v2_workbench_job_queue_not_configured"
          ? error.message
          : "school_safety_v2_workbench_runtime_state_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/school-safety-v2/workbench/jobs/run-next") {
    try {
      const payload = await collectRequestBody(request);
      const jobQueue = readRequiredJobQueue(dependencies);
      const worker = createWorkbenchJobWorker({
        jobQueue,
        acceptedJobTypes: [SCHOOL_SAFETY_WORKBENCH_JOB_TYPE],
        resultSchemaVersion: "tad_os_school_safety_runtime_workbench_job_worker_v1",
        workerId: normalizeText(payload?.workerId) || null,
        workerRegistry: dependencies.workerRegistry || null,
        workerMetadata: payload?.workerMetadata && typeof payload.workerMetadata === "object"
          ? payload.workerMetadata
          : null,
        runWorkbench: async (jobPayload = {}) => runSchoolSafetyV2Workbench(jobPayload, dependencies)
      });
      const result = await worker.runNextJob();
      sendJson(response, 200, result);
    } catch (error) {
      const statusCode = error.message === "school_safety_v2_workbench_job_queue_not_configured" ? 500 : 400;
      sendJson(response, statusCode, {
        error: error.message === "school_safety_v2_workbench_job_queue_not_configured"
          ? error.message
          : "school_safety_v2_workbench_job_worker_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/pack-rules/workbench/run-preview") {
    try {
      const payload = await collectRequestBody(request);
      const result = await runSchoolSafetyV2PackRuleDraftWorkbench(payload, dependencies);
      sendJson(response, 200, result);
    } catch (error) {
      sendJson(response, 400, {
        error: "pack_rule_workbench_run_preview_failed",
        details: [error.message]
      });
    }
    return true;
  }

  if (request.method === "POST" && pathname === "/api/v0/school-safety-v2/workbench/save-result") {
    try {
      const payload = await collectRequestBody(request);
      const saved = saveWorkbenchResultSnapshot({
        payload: payload?.payload || null,
        result: payload?.result || null,
        sampleName: normalizeText(payload?.sampleName) || "school_safety_v2_workbench",
        outputDir: dependencies.workbenchResultOutputDir
      });
      sendJson(response, 200, {
        schemaVersion: "tad_os_school_safety_runtime_workbench_saved_result_v1",
        saved
      });
    } catch (error) {
      sendJson(response, 400, {
        error: "school_safety_v2_workbench_save_failed",
        details: [error.message]
      });
    }
    return true;
  }

  return false;
}

module.exports = {
  createRuntimeV2Dependencies,
  handleRuntimeV2Route,
  createSchoolSafetyRuntimeWorkbenchDependencies,
  handleSchoolSafetyRuntimeWorkbenchRoute: handleRuntimeV2Route,
  runSchoolSafetyV2Workbench,
  runSchoolSafetyV2PackRuleDraftWorkbench,
  buildRuntimeFailureSummary
};
