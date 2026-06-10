"use strict";

const fs = require("node:fs");
const path = require("node:path");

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

const PROJECT_ROOT = path.resolve(__dirname, "..");
const OUTPUT_DIR = path.join(
  PROJECT_ROOT,
  "test-results",
  "tracewatch-v2-doubao-1m-full-coverage-20260512"
);
const OUTPUT_JSON = path.join(OUTPUT_DIR, "summary.json");
const OUTPUT_MD = path.join(OUTPUT_DIR, "report.md");
const TIMEZONE = "Asia/Shanghai";
const BINDING_FILE_PATH = process.env.TAD_OS_PROVIDER_BINDING_FILE
  || "/Users/rick/.codex/secrets/tad-os-runtime-provider.env";
const NON_EVENT_REQUEST_TIME = "2026-05-08T15:30:00+08:00";

const GRADE_BANDS = [
  { gradeBand: "lower_primary", grade: 2, label: "小学低年级" },
  { gradeBand: "upper_primary", grade: 5, label: "小学高年级" },
  { gradeBand: "middle_school", grade: 8, label: "初中" },
  { gradeBand: "high_school", grade: 11, label: "高中" }
];

const THEMES = [
  "traffic_safety",
  "anti_drowning",
  "food_safety",
  "fire_emergency_safety",
  "anti_bullying",
  "home_safety",
  "network_safety",
  "national_security",
  "mental_health",
  "extreme_weather_general_safety",
  "holiday_travel_safety",
  "activity_sports_safety"
];

const WEATHER_PRESETS = {
  rain: {
    condition: "小雨",
    signals: ["rain", "slippery"],
    summary: "今天有雨，路面有些湿滑。"
  },
  heavy_rain: {
    condition: "中雨",
    signals: ["rain", "heavy_rain", "slippery", "waterlogging"],
    summary: "今天雨势明显，路面湿滑，低洼处可能有积水。"
  },
  fog: {
    condition: "有雾",
    signals: ["fog", "low_visibility"],
    summary: "今天有雾，能见度偏低。"
  },
  high_temperature: {
    condition: "高温",
    signals: ["high_temperature"],
    summary: "今天天气炎热，户外活动要注意防晒和补水。"
  },
  strong_wind: {
    condition: "大风",
    signals: ["strong_wind"],
    summary: "今天风比较大，路上要注意周围环境变化。"
  },
  snow: {
    condition: "小雪",
    signals: ["snow", "slippery", "ice"],
    summary: "今天有雪，地面可能湿滑结冰。"
  }
};

const MULTI_THEME_CASES = [
  {
    category: "multi_theme_combo",
    label: "低年级_交通+居家",
    selectedScenarioIds: ["traffic_safety", "home_safety"],
    gradeBand: "lower_primary"
  },
  {
    category: "multi_theme_combo",
    label: "高年级_交通+防溺水",
    selectedScenarioIds: ["traffic_safety", "anti_drowning"],
    gradeBand: "upper_primary"
  },
  {
    category: "multi_theme_combo",
    label: "高年级_消防+活动",
    selectedScenarioIds: ["fire_emergency_safety", "activity_sports_safety"],
    gradeBand: "upper_primary"
  },
  {
    category: "multi_theme_combo",
    label: "初中_交通+食品",
    selectedScenarioIds: ["traffic_safety", "food_safety"],
    gradeBand: "middle_school"
  },
  {
    category: "multi_theme_combo",
    label: "初中_网络+心理",
    selectedScenarioIds: ["network_safety", "mental_health"],
    gradeBand: "middle_school"
  },
  {
    category: "multi_theme_combo",
    label: "高中_交通+假期出行",
    selectedScenarioIds: ["traffic_safety", "holiday_travel_safety"],
    gradeBand: "high_school"
  },
  {
    category: "multi_theme_combo",
    label: "高中_心理+国家安全",
    selectedScenarioIds: ["mental_health", "national_security"],
    gradeBand: "high_school"
  },
  {
    category: "multi_theme_combo",
    label: "高中_防溺水+消防",
    selectedScenarioIds: ["anti_drowning", "fire_emergency_safety"],
    gradeBand: "high_school"
  }
];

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
  return normalizeText(value)
    .replace(/[^\p{L}\p{N}]+/gu, "_")
    .replace(/^_+|_+$/gu, "")
    .slice(0, 140) || `sample_${Date.now()}`;
}

function findGradeConfig(gradeBand = "") {
  return GRADE_BANDS.find((item) => item.gradeBand === gradeBand) || GRADE_BANDS[0];
}

function padNumber(value) {
  return String(value).padStart(2, "0");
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

function resolveEventIsoDate(eventEntry, year = 2026) {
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

function buildSyntheticWeatherFact(presetKey = "rain") {
  const preset = WEATHER_PRESETS[presetKey];
  if (!preset) {
    return null;
  }
  return {
    factId: `school_safety.weather.current.tracewatch.${presetKey}`,
    factType: "school_safety.weather.current_condition",
    admissionState: "ready",
    generationAllowed: true,
    attributes: {
      condition: preset.condition,
      signals: preset.signals.slice(),
      scopeLevel: "city"
    },
    modelFacingSummary: preset.summary
  };
}

function buildFactSnapshot(admittedFacts = []) {
  return {
    schemaVersion: "tad_os_fact_admission_snapshot_v2",
    admittedFacts,
    blockedFacts: [],
    factSources: ["provider:tracewatch.synthetic_weather"],
    preferredFactSource: "tracewatch.synthetic_weather",
    decisionSource: "tracewatch.synthetic_weather"
  };
}

function getDraftText(draft = null) {
  if (!draft || typeof draft !== "object") {
    return "";
  }
  return [
    draft.title,
    draft.body
  ].filter(Boolean).join("\n");
}

function buildObservedCallRecord({ sampleId = "", args = {}, result = null }) {
  const messages = Array.isArray(args.messages) ? args.messages : [];
  return compactObject({
    sampleId,
    nodeId: normalizeText(args?.config?.nodeId) || null,
    requestConfigSummary: result?.routeMeta?.requestConfigSummary || null,
    routeMeta: result?.routeMeta || null,
    systemMessage: messages.find((item) => item?.role === "system")?.content || null,
    userMessage: messages.find((item) => item?.role === "user")?.content || null
  });
}

function pickObservedCall(observedCalls = [], sampleId = "", nodeId = "") {
  return observedCalls.find((item) => item.sampleId === sampleId && item.nodeId === nodeId) || null;
}

function summarizeProviderBinding(call = null) {
  return call?.requestConfigSummary || null;
}

function summarizeNodeExecution(nodeResult = null) {
  if (!nodeResult || typeof nodeResult !== "object") {
    return null;
  }
  return compactObject({
    nodeId: nodeResult.nodeId || null,
    status: nodeResult.status || null,
    failureClass: nodeResult.failureClass || null,
    failureReason: nodeResult.failureReason || null,
    checkResult: nodeResult.checkResult || null
  });
}

function readNodeResults(chainResult = null) {
  const chain = chainResult?.runtimeV2Formal?.chain || null;
  return chain?.formalMainline?.nodeResults || chain?.nodeResults || null;
}

function buildFailureSummary(chainResult = null) {
  const chain = chainResult?.runtimeV2Formal?.chain || null;
  const nodeResults = readNodeResults(chainResult);
  const finalGuardrail = chainResult?.finalGuardrailDecision || null;
  const failureStage = chain?.failureStage || chain?.formalMainline?.failureStage || finalGuardrail?.failureStage || null;
  const failureReason = chain?.failureReason || chain?.formalMainline?.failureReason || finalGuardrail?.failureReason || null;

  if (nodeResults?.firstDraft?.status === "failed") {
    return compactObject({
      phase: "firstDraft",
      category: nodeResults.firstDraft.failureClass || "first_draft_execution_failed",
      reason: nodeResults.firstDraft.failureReason || failureReason || "first_draft_execution_failed",
      failureStage,
      failureReason
    });
  }
  if (nodeResults?.draftCheck?.status === "failed") {
    return compactObject({
      phase: "draftCheck",
      category: nodeResults.draftCheck.failureClass || "draft_check_execution_failed",
      reason: nodeResults.draftCheck.failureReason || failureReason || "draft_check_execution_failed",
      failureStage,
      failureReason
    });
  }
  if (nodeResults?.repair?.status === "failed") {
    return compactObject({
      phase: "repair",
      category: nodeResults.repair.failureClass || "repair_execution_failed",
      reason: nodeResults.repair.failureReason || failureReason || "repair_execution_failed",
      failureStage,
      failureReason
    });
  }
  if (nodeResults?.postFinisherCheck?.status === "failed") {
    return compactObject({
      phase: "postFinisherCheck",
      category: nodeResults.postFinisherCheck.failureClass || "post_finisher_check_failed",
      reason: nodeResults.postFinisherCheck.failureReason || failureReason || "post_finisher_check_failed",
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
    reason: "completed"
  });
}

function compareBinding(actual = null, expected = null) {
  if (!actual && !expected) {
    return { matched: null };
  }
  return {
    matched: Boolean(
      actual?.modelName
      && expected?.modelName
      && actual.modelName === expected.modelName
      && (!expected.providerKind || actual.provider === expected.providerKind)
    ),
    actual,
    expected
  };
}

function buildSingleThemeSamples() {
  const samples = [];
  for (const theme of THEMES) {
    for (const gradeConfig of GRADE_BANDS) {
      samples.push({
        category: "single_theme_full_grades",
        label: `${theme}_${gradeConfig.gradeBand}`,
        scenarioId: theme,
        selectedScenarioIds: [theme],
        gradeBand: gradeConfig.gradeBand,
        grade: gradeConfig.grade,
        requestTime: NON_EVENT_REQUEST_TIME
      });
    }
  }
  return samples;
}

function buildWeatherSamples() {
  return [
    {
      category: "weather_variants",
      label: "rain_traffic_lower_primary",
      scenarioId: "traffic_safety",
      selectedScenarioIds: ["traffic_safety"],
      gradeBand: "lower_primary",
      grade: 2,
      requestTime: NON_EVENT_REQUEST_TIME,
      weatherPreset: "rain"
    },
    {
      category: "weather_variants",
      label: "heavy_rain_traffic_upper_primary",
      scenarioId: "traffic_safety",
      selectedScenarioIds: ["traffic_safety"],
      gradeBand: "upper_primary",
      grade: 5,
      requestTime: NON_EVENT_REQUEST_TIME,
      weatherPreset: "heavy_rain"
    },
    {
      category: "weather_variants",
      label: "fog_traffic_middle_school",
      scenarioId: "traffic_safety",
      selectedScenarioIds: ["traffic_safety"],
      gradeBand: "middle_school",
      grade: 8,
      requestTime: NON_EVENT_REQUEST_TIME,
      weatherPreset: "fog"
    },
    {
      category: "weather_variants",
      label: "strong_wind_extreme_weather_high_school",
      scenarioId: "extreme_weather_general_safety",
      selectedScenarioIds: ["extreme_weather_general_safety"],
      gradeBand: "high_school",
      grade: 11,
      requestTime: NON_EVENT_REQUEST_TIME,
      weatherPreset: "strong_wind"
    },
    {
      category: "weather_variants",
      label: "high_temperature_activity_upper_primary",
      scenarioId: "activity_sports_safety",
      selectedScenarioIds: ["activity_sports_safety"],
      gradeBand: "upper_primary",
      grade: 5,
      requestTime: NON_EVENT_REQUEST_TIME,
      weatherPreset: "high_temperature"
    },
    {
      category: "weather_variants",
      label: "snow_holiday_middle_school",
      scenarioId: "holiday_travel_safety",
      selectedScenarioIds: ["holiday_travel_safety"],
      gradeBand: "middle_school",
      grade: 8,
      requestTime: NON_EVENT_REQUEST_TIME,
      weatherPreset: "snow"
    }
  ];
}

function buildMultiThemeSamples() {
  return MULTI_THEME_CASES.map((item) => {
    const gradeConfig = findGradeConfig(item.gradeBand);
    return {
      category: item.category,
      label: item.label,
      scenarioId: item.selectedScenarioIds[0],
      selectedScenarioIds: item.selectedScenarioIds.slice(),
      gradeBand: item.gradeBand,
      grade: gradeConfig.grade,
      requestTime: NON_EVENT_REQUEST_TIME
    };
  });
}

function buildEducationEventSamples() {
  const assets = loadSchoolSafetyV2SourceAssets();
  const events = Array.isArray(assets.educationEventCalendar?.events)
    ? assets.educationEventCalendar.events
    : [];

  return events
    .filter((item) => Array.isArray(item.packKindScopes) && item.packKindScopes.includes("dismissal_1m"))
    .map((eventEntry) => {
      const gradeBand = pickGradeBand(eventEntry.gradeBandScopes || []);
      const gradeConfig = findGradeConfig(gradeBand);
      return {
        category: "education_event_dates",
        label: `${eventEntry.eventKey}_${resolveEventIsoDate(eventEntry, 2026)}`,
        scenarioId: pickBaseScenarioId(eventEntry.themeScenarioId),
        selectedScenarioIds: [pickBaseScenarioId(eventEntry.themeScenarioId)],
        gradeBand,
        grade: gradeConfig.grade,
        requestTime: `${resolveEventIsoDate(eventEntry, 2026)}T15:30:00+08:00`,
        eventKey: eventEntry.eventKey,
        eventName: eventEntry.eventName,
        eventThemeScenarioId: normalizeText(eventEntry.themeScenarioId) || null
      };
    });
}

function buildSamples() {
  return [
    ...buildSingleThemeSamples(),
    ...buildWeatherSamples(),
    ...buildMultiThemeSamples(),
    ...buildEducationEventSamples()
  ].map((item, index) => ({
    ...item,
    sampleId: `M${String(index + 1).padStart(3, "0")}_${slugify(item.label)}`
  }));
}

async function runSingleSample({
  sample,
  support,
  tracedClient,
  observedCalls,
  deploymentBinding,
  bindingFilePath
}) {
  const request = buildSchoolSafetyV2FormalRequest({
    requestId: `tracewatch_v2_doubao_1m_full_${sample.sampleId}_${Date.now()}`,
    scenarioId: sample.scenarioId,
    selectedScenarioIds: sample.selectedScenarioIds,
    packKind: "dismissal_1m",
    recipientMode: "student_oral",
    gradeBand: sample.gradeBand,
    province: "浙江省",
    city: "杭州市",
    district: "",
    timeContext: {
      requestTime: sample.requestTime,
      timezone: TIMEZONE
    },
    contextFactAdmission: sample.weatherPreset
      ? buildFactSnapshot([buildSyntheticWeatherFact(sample.weatherPreset)])
      : null
  });

  const sessionStore = createSessionStore({ responseContextTtlMs: 20 * 60 * 1000 });
  const dependencies = {
    ...support,
    assistantLlmClient: tracedClient(sample.sampleId),
    sessionStore
  };

  const prepareStartedAt = Date.now();
  const prepareSession = await prepareRuntimeV2Session(request, dependencies);
  const prepareElapsedMs = Date.now() - prepareStartedAt;
  const responseContextId = prepareSession?.response?.responseContextId || null;
  const sessionRecord = responseContextId ? sessionStore.getResponseContext(responseContextId) : null;

  let chainResult = null;
  let runMainChainElapsedMs = null;
  if (sessionRecord) {
    const runStartedAt = Date.now();
    chainResult = await runRuntimeV2FormalMainChain({
      sessionRecord,
      dependencies
    });
    runMainChainElapsedMs = Date.now() - runStartedAt;
  }

  const totalElapsedMs = prepareElapsedMs + (runMainChainElapsedMs || 0);
  const nodeResults = readNodeResults(chainResult);
  const firstDraftCall = pickObservedCall(observedCalls, sample.sampleId, "tr-v2.first_draft");
  const draftCheckCall = pickObservedCall(observedCalls, sample.sampleId, "tr-v2.draft_check");
  const repairCall = pickObservedCall(observedCalls, sample.sampleId, "tr-v2.repair");
  const finisherCall = pickObservedCall(observedCalls, sample.sampleId, "tr-v2.finisher");
  const failureSummary = buildFailureSummary(chainResult);

  return {
    sampleId: sample.sampleId,
    category: sample.category,
    label: sample.label,
    eventKey: sample.eventKey || null,
    eventName: sample.eventName || null,
    eventThemeScenarioId: sample.eventThemeScenarioId || null,
    weatherPreset: sample.weatherPreset || null,
    request: {
      selectedScenarioIds: sample.selectedScenarioIds.slice(),
      gradeBand: sample.gradeBand,
      grade: sample.grade,
      requestTime: sample.requestTime
    },
    prepare: {
      status: prepareSession?.response?.status || null,
      formalStatus: prepareSession?.response?.runtimeV2Formal?.prepare?.formalStatus || null,
      elapsedMs: prepareElapsedMs
    },
    chain: {
      formalStatus: chainResult?.runtimeV2Formal?.formalStatus
        || (chainResult?.finalDraft?.draft ? "completed" : "failed"),
      finalAllowed: chainResult?.finalGuardrailDecision?.allowed === true,
      elapsedMs: runMainChainElapsedMs,
      totalElapsedMs,
      failureStage: failureSummary.failureStage || null,
      failureReason: failureSummary.failureReason || null
    },
    attribution: failureSummary,
    nodeBindings: {
      expected: {
        firstDraft: deploymentBinding?.nodeBindings?.first_draft || null,
        draftCheck: deploymentBinding?.nodeBindings?.draft_check || null,
        repair: deploymentBinding?.nodeBindings?.repair || null
      },
      actual: {
        firstDraft: summarizeProviderBinding(firstDraftCall),
        draftCheck: summarizeProviderBinding(draftCheckCall),
        repair: summarizeProviderBinding(repairCall),
        finisher: summarizeProviderBinding(finisherCall)
      },
      comparisons: {
        firstDraft: compareBinding(
          summarizeProviderBinding(firstDraftCall),
          deploymentBinding?.nodeBindings?.first_draft || null
        ),
        draftCheck: compareBinding(
          summarizeProviderBinding(draftCheckCall),
          deploymentBinding?.nodeBindings?.draft_check || null
        ),
        repair: compareBinding(
          summarizeProviderBinding(repairCall),
          deploymentBinding?.nodeBindings?.repair || null
        )
      },
      bindingFilePath
    },
    drafts: {
      firstDraft: chainResult?.firstDraft?.draft || null,
      finalDraft: chainResult?.finalDraft?.draft || null
    },
    diagnostics: {
      draftCheck: chainResult?.firstDraft?.draftCheck || null,
      draftCheckExecution: summarizeNodeExecution(nodeResults?.draftCheck || null),
      repair: compactObject({
        execution: summarizeNodeExecution(chainResult?.repair?.execution || null),
        draft: chainResult?.repair?.draft || null,
        draftCheck: chainResult?.repair?.draftCheck || null
      }),
      postFinisherCheck: summarizeNodeExecution(nodeResults?.postFinisherCheck || null),
      finalGuardrail: chainResult?.finalGuardrailDecision || null
    }
  };
}

function buildSummary(results = [], deploymentBinding = null) {
  const completed = results.filter((item) => item.chain.formalStatus === "completed");
  const finalAllowed = results.filter((item) => item.chain.finalAllowed === true);
  const failures = results.filter((item) => item.chain.finalAllowed !== true || item.chain.formalStatus !== "completed");
  const average = (items, fieldPath) => {
    const values = items
      .map((item) => fieldPath.split(".").reduce((current, key) => (current == null ? null : current[key]), item))
      .filter((value) => Number.isFinite(value));
    if (values.length === 0) {
      return null;
    }
    return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
  };

  const categories = Object.fromEntries(
    uniqueList(results.map((item) => item.category)).map((category) => {
      const categoryItems = results.filter((item) => item.category === category);
      return [category, {
        sampleCount: categoryItems.length,
        completedCount: categoryItems.filter((item) => item.chain.formalStatus === "completed").length,
        finalAllowedCount: categoryItems.filter((item) => item.chain.finalAllowed === true).length
      }];
    })
  );

  return {
    generatedAt: new Date().toISOString(),
    sampleCount: results.length,
    completedCount: completed.length,
    finalAllowedCount: finalAllowed.length,
    failedCount: failures.length,
    averageTotalElapsedMs: average(results, "chain.totalElapsedMs"),
    maxTotalElapsedMs: Math.max(...results.map((item) => item.chain.totalElapsedMs || 0)),
    averagePrepareElapsedMs: average(results, "prepare.elapsedMs"),
    averageMainChainElapsedMs: average(results, "chain.elapsedMs"),
    categories,
    doubaoExpectation: {
      firstDraftModel: deploymentBinding?.nodeBindings?.first_draft?.modelName || null,
      draftCheckModel: deploymentBinding?.nodeBindings?.draft_check?.modelName || null,
      repairModel: deploymentBinding?.nodeBindings?.repair?.modelName || null
    },
    doubaoMatchedCount: {
      firstDraft: results.filter((item) => item.nodeBindings.comparisons.firstDraft.matched === true).length,
      draftCheck: results.filter((item) => item.nodeBindings.comparisons.draftCheck.matched === true).length,
      repair: results.filter((item) => item.nodeBindings.comparisons.repair.matched === true).length
    },
    gradeBandsCovered: uniqueList(results.map((item) => item.request.gradeBand)),
    themesCovered: uniqueList(results.flatMap((item) => item.request.selectedScenarioIds)),
    weatherPresetsCovered: uniqueList(results.map((item) => item.weatherPreset)),
    educationEventKeysCovered: uniqueList(results.map((item) => item.eventKey)),
    failedSamples: failures.map((item) => ({
      sampleId: item.sampleId,
      label: item.label,
      category: item.category,
      phase: item.attribution.phase || null,
      categoryCode: item.attribution.category || null,
      reason: item.attribution.reason || null
    }))
  };
}

function buildMarkdownReport(summary, results = []) {
  const lines = [];
  lines.push("# TraceWatch v2 Doubao 1m 全覆盖矩阵");
  lines.push("");
  lines.push(`- 生成时间：${summary.generatedAt}`);
  lines.push(`- 样本数：${summary.sampleCount}`);
  lines.push(`- completed：${summary.completedCount}`);
  lines.push(`- finalAllowed：${summary.finalAllowedCount}`);
  lines.push(`- failed：${summary.failedCount}`);
  lines.push(`- 平均总耗时：${summary.averageTotalElapsedMs}ms`);
  lines.push(`- 最长总耗时：${summary.maxTotalElapsedMs}ms`);
  lines.push(`- Doubao 期望 firstDraft：${summary.doubaoExpectation.firstDraftModel || "null"}`);
  lines.push(`- Doubao 期望 draftCheck：${summary.doubaoExpectation.draftCheckModel || "null"}`);
  lines.push(`- Doubao 期望 repair：${summary.doubaoExpectation.repairModel || "null"}`);
  lines.push(`- 实际绑定命中 firstDraft：${summary.doubaoMatchedCount.firstDraft}/${summary.sampleCount}`);
  lines.push(`- 实际绑定命中 draftCheck：${summary.doubaoMatchedCount.draftCheck}/${summary.sampleCount}`);
  lines.push(`- 实际绑定命中 repair：${summary.doubaoMatchedCount.repair}/${summary.sampleCount}`);
  lines.push(`- 年段覆盖：${summary.gradeBandsCovered.join("、")}`);
  lines.push(`- 主题覆盖：${summary.themesCovered.join("、")}`);
  lines.push(`- 天气覆盖：${summary.weatherPresetsCovered.join("、") || "无"}`);
  lines.push(`- 特殊节点覆盖：${summary.educationEventKeysCovered.join("、") || "无"}`);
  lines.push("");
  lines.push("## 分类汇总");
  lines.push("");
  for (const [category, item] of Object.entries(summary.categories || {})) {
    lines.push(`- ${category}: ${item.finalAllowedCount}/${item.sampleCount} finalAllowed`);
  }

  if (Array.isArray(summary.failedSamples) && summary.failedSamples.length > 0) {
    lines.push("");
    lines.push("## 失败样本");
    lines.push("");
    for (const item of summary.failedSamples) {
      lines.push(`- ${item.sampleId} ${item.label} / ${item.category} / ${item.phase || "unknown"} / ${item.reason || "unknown"}`);
    }
  }

  lines.push("");
  lines.push("## 样本总览");
  lines.push("");
  for (const item of results) {
    lines.push(`- ${item.sampleId} | ${item.category} | ${item.label} | ${item.request.gradeBand} | ${item.request.selectedScenarioIds.join(" + ")} | weather=${item.weatherPreset || "none"} | event=${item.eventKey || "none"} | completed=${item.chain.formalStatus} | finalAllowed=${item.chain.finalAllowed} | total=${item.chain.totalElapsedMs}ms`);
  }

  lines.push("");
  lines.push("## 失败详单");
  lines.push("");
  const failedResults = results.filter((item) => item.chain.finalAllowed !== true || item.chain.formalStatus !== "completed");
  if (failedResults.length === 0) {
    lines.push("无。");
  } else {
    for (const item of failedResults) {
      lines.push(`### ${item.sampleId} ${item.label}`);
      lines.push("");
      lines.push("```json");
      lines.push(JSON.stringify({
        attribution: item.attribution,
        nodeBindings: item.nodeBindings,
        diagnostics: item.diagnostics,
        drafts: {
          firstDraft: getDraftText(item.drafts.firstDraft),
          finalDraft: getDraftText(item.drafts.finalDraft)
        }
      }, null, 2));
      lines.push("```");
      lines.push("");
    }
  }

  return `${lines.join("\n")}\n`;
}

async function main() {
  ensureDir(OUTPUT_DIR);
  const deploymentBinding = resolveDeploymentBinding({
    env: process.env,
    bindingFilePath: BINDING_FILE_PATH
  });
  const baseClient = createDeploymentBoundAssistantLlmClient({
    env: process.env,
    bindingFilePath: BINDING_FILE_PATH
  });
  const support = createSchoolSafetyV2RuntimeSupport({
    contextFactMode: "optional"
  });
  const observedCalls = [];
  const tracedClient = (sampleId) => ({
    async invokeJsonDetailed(args = {}) {
      const result = await baseClient.invokeJsonDetailed(args);
      observedCalls.push(buildObservedCallRecord({
        sampleId,
        args,
        result
      }));
      return result;
    }
  });

  const samples = buildSamples();
  const results = [];

  for (const sample of samples) {
    process.stdout.write(`[doubao-1m-full] running ${sample.sampleId} ${sample.label}\n`);
    results.push(await runSingleSample({
      sample,
      support,
      tracedClient,
      observedCalls,
      deploymentBinding,
      bindingFilePath: BINDING_FILE_PATH
    }));
  }

  const summary = buildSummary(results, deploymentBinding);
  writeJson(OUTPUT_JSON, {
    summary,
    results
  });
  writeText(OUTPUT_MD, buildMarkdownReport(summary, results));

  process.stdout.write(`[doubao-1m-full] json=${OUTPUT_JSON}\n`);
  process.stdout.write(`[doubao-1m-full] report=${OUTPUT_MD}\n`);
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`[doubao-1m-full] failed: ${error.stack || error.message || String(error)}\n`);
    process.exitCode = 1;
  });
}

module.exports = {
  buildSamples,
  buildSummary,
  main
};
