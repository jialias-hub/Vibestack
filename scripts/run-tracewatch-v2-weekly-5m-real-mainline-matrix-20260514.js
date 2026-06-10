"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");

const { createApp } = require("../api/server");
const {
  createDeploymentBoundAssistantLlmClient,
  resolveDeploymentBinding
} = require("../modules/runtime-v2/deployment-assistant-client");
const { loadSchoolSafetyV2SourceAssets } = require("../packs/school-safety-v2");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const OUTPUT_DIR = path.join(
  PROJECT_ROOT,
  "test-results",
  "tracewatch-v2-weekly-5m-real-mainline-matrix-20260514"
);
const SUMMARY_JSON_PATH = path.join(OUTPUT_DIR, "summary.json");
const REPORT_MD_PATH = path.join(OUTPUT_DIR, "report.md");
const CALL_AUDIT_JSON_PATH = path.join(OUTPUT_DIR, "model-binding-audit.json");
const SAMPLE_DIR = path.join(OUTPUT_DIR, "samples");
const BINDING_FILE_PATH = process.env.TAD_OS_PROVIDER_BINDING_FILE
  || "/Users/rick/.codex/secrets/tad-os-runtime-provider.env";

const GRADE_CONFIGS = [
  {
    gradeBand: "lower_primary",
    grade: 2,
    gradeLabel: "小学低年级",
    province: "浙江省",
    city: "杭州市"
  },
  {
    gradeBand: "upper_primary",
    grade: 5,
    gradeLabel: "小学高年级",
    province: "广东省",
    city: "广州市"
  },
  {
    gradeBand: "middle_school",
    grade: 8,
    gradeLabel: "初中",
    province: "四川省",
    city: "成都市"
  },
  {
    gradeBand: "high_school",
    grade: 11,
    gradeLabel: "高中",
    province: "黑龙江省",
    city: "哈尔滨市"
  }
];

const WEATHER_TERMS = {
  rain: ["下雨", "小雨", "雨天", "路滑", "湿滑"],
  heavy_rain: ["中雨", "大雨", "暴雨", "积水", "湿滑", "路滑"],
  fog: ["有雾", "大雾", "雾天", "能见度", "视线"],
  high_temperature: ["高温", "炎热", "补水", "中暑", "暴晒"],
  strong_wind: ["大风", "风大", "高空坠物", "被风吹", "风力"]
};

const WEATHER_CASES = [
  {
    category: "weather_matrix",
    label: "交通_小雨_小学低年级",
    selectedScenarioIds: ["traffic_safety"],
    gradeBand: "lower_primary",
    weatherPreset: "rain",
    weatherExpectation: "relevant_should_surface"
  },
  {
    category: "weather_matrix",
    label: "交通_中雨_小学高年级",
    selectedScenarioIds: ["traffic_safety"],
    gradeBand: "upper_primary",
    weatherPreset: "heavy_rain",
    weatherExpectation: "relevant_should_surface"
  },
  {
    category: "weather_matrix",
    label: "交通_大雾_初中",
    selectedScenarioIds: ["traffic_safety"],
    gradeBand: "middle_school",
    weatherPreset: "fog",
    weatherExpectation: "relevant_should_surface"
  },
  {
    category: "weather_matrix",
    label: "极端天气_大风_小学高年级",
    selectedScenarioIds: ["extreme_weather_general_safety"],
    gradeBand: "upper_primary",
    weatherPreset: "strong_wind",
    weatherExpectation: "relevant_should_surface"
  },
  {
    category: "weather_matrix",
    label: "食品_高温_小学高年级",
    selectedScenarioIds: ["food_safety"],
    gradeBand: "upper_primary",
    weatherPreset: "high_temperature",
    weatherExpectation: "relevant_should_surface"
  },
  {
    category: "weather_matrix",
    label: "食品_小雨_初中_负例",
    selectedScenarioIds: ["food_safety"],
    gradeBand: "middle_school",
    weatherPreset: "rain",
    weatherExpectation: "irrelevant_should_not_dominate"
  },
  {
    category: "weather_matrix",
    label: "心理_大雾_高中_负例",
    selectedScenarioIds: ["mental_health"],
    gradeBand: "high_school",
    weatherPreset: "fog",
    weatherExpectation: "irrelevant_should_not_dominate"
  }
];

const PREHEAT_RELATION_PATTERN = /(马上就是|快到|临近|再过几天|离.+不远了)/u;

const MULTI_THEME_CASES = [
  {
    category: "multi_theme_combo",
    label: "双主题_低年级_交通+居家",
    selectedScenarioIds: ["traffic_safety", "home_safety"],
    gradeBand: "lower_primary"
  },
  {
    category: "multi_theme_combo",
    label: "三主题_高年级_防欺凌+消防+活动",
    selectedScenarioIds: ["anti_bullying", "fire_emergency_safety", "activity_sports_safety"],
    gradeBand: "upper_primary"
  },
  {
    category: "multi_theme_combo",
    label: "三主题_初中_网络+心理+国家安全",
    selectedScenarioIds: ["network_safety", "mental_health", "national_security"],
    gradeBand: "middle_school"
  },
  {
    category: "multi_theme_combo",
    label: "双主题_高中_心理+网络",
    selectedScenarioIds: ["mental_health", "network_safety"],
    gradeBand: "high_school"
  },
  {
    category: "multi_theme_combo",
    label: "五主题_高年级_周重点完整位形",
    selectedScenarioIds: [
      "traffic_safety",
      "anti_bullying",
      "food_safety",
      "fire_emergency_safety",
      "activity_sports_safety"
    ],
    gradeBand: "upper_primary"
  },
  {
    category: "multi_theme_combo",
    label: "五主题_初中_网络心理禁毒组合",
    selectedScenarioIds: [
      "network_safety",
      "mental_health",
      "anti_drug_safety",
      "food_safety",
      "home_safety"
    ],
    gradeBand: "middle_school"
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

function uniqueList(items = []) {
  return Array.from(new Set((Array.isArray(items) ? items : []).map(normalizeText).filter(Boolean)));
}

function slugify(value) {
  return normalizeText(value)
    .replace(/[^\p{L}\p{N}]+/gu, "_")
    .replace(/^_+|_+$/gu, "")
    .slice(0, 120) || `sample_${Date.now()}`;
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
  if (eventEntry?.dateRule?.ruleType === "fixed_month_day") {
    return `${year}-${padNumber(eventEntry.dateRule.month)}-${padNumber(eventEntry.dateRule.day)}`;
  }
  if (eventEntry?.dateRule?.ruleType === "last_weekday_of_month") {
    return resolveLastWeekdayOfMonth({
      year,
      month: Number(eventEntry.dateRule.month),
      isoWeekday: Number(eventEntry.dateRule.isoWeekday)
    });
  }
  throw new Error(`unsupported_event_date_rule:${eventEntry?.eventKey || "unknown"}`);
}

function shiftIsoDate(isoDate, dayOffset = 0) {
  const [yearText, monthText, dayText] = String(isoDate || "").split("-");
  const base = new Date(
    Number(yearText),
    Number(monthText) - 1,
    Number(dayText)
  );
  base.setDate(base.getDate() + Number(dayOffset || 0));
  const year = base.getFullYear();
  const month = padNumber(base.getMonth() + 1);
  const day = padNumber(base.getDate());
  return `${year}-${month}-${day}`;
}

function toRequestTimeLocal(isoDate, timeText = "10:00") {
  return `${isoDate}T${timeText}`;
}

function invoke(server, method, targetPath, payload) {
  return new Promise((resolve, reject) => {
    const body = payload ? JSON.stringify(payload) : "";
    const request = new PassThrough();
    request.method = method;
    request.url = targetPath;
    request.headers = {
      host: "127.0.0.1:4310",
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
      let parsedBody = null;
      try {
        parsedBody = text && response.headers?.["Content-Type"] !== "text/html; charset=utf-8"
          ? JSON.parse(text)
          : null;
      } catch {
        parsedBody = null;
      }
      resolve({
        statusCode: response.statusCode,
        headers: response.headers || {},
        text,
        body: parsedBody
      });
    };

    const handler = server.listeners("request")[0];
    Promise.resolve(handler(request, response)).catch(reject);
    process.nextTick(() => request.end(body));
  });
}

function extractBootModelFromHtml(html) {
  const matched = String(html || "").match(/const BOOT = (\{[\s\S]*?\});\n\s*const RUN_ENDPOINT/u);
  if (!matched) {
    throw new Error("workbench_boot_model_not_found");
  }
  return JSON.parse(matched[1]);
}

function getGradeConfig(gradeBand = "") {
  return GRADE_CONFIGS.find((item) => item.gradeBand === gradeBand) || GRADE_CONFIGS[0];
}

function mapAudienceBandToGradeBand(audienceBand = "") {
  const normalized = normalizeText(audienceBand);
  if (normalized === "primary_lower" || normalized === "lower_primary") {
    return "lower_primary";
  }
  if (normalized === "primary_middle" || normalized === "primary_upper" || normalized === "upper_primary") {
    return "upper_primary";
  }
  if (normalized === "junior_secondary" || normalized === "middle_school") {
    return "middle_school";
  }
  if (normalized === "senior_secondary" || normalized === "high_school") {
    return "high_school";
  }
  return "upper_primary";
}

function pickEventGradeBand(eventEntry = {}) {
  const scopes = Array.isArray(eventEntry.gradeBandScopes) ? eventEntry.gradeBandScopes : [];
  if (scopes.length === 0 || scopes.includes("all")) {
    return "upper_primary";
  }
  const preference = ["upper_primary", "middle_school", "high_school", "lower_primary"];
  for (const item of preference) {
    if (scopes.includes(item)) {
      return item;
    }
  }
  return mapAudienceBandToGradeBand(scopes[0]);
}

function buildObservedCallRecord({ sampleId = "", args = {}, result = null, error = null }) {
  const messages = Array.isArray(args.messages) ? args.messages : [];
  return compactObject({
    sampleId,
    nodeId: normalizeText(args?.config?.nodeId) || null,
    requestConfigSummary: result?.routeMeta?.requestConfigSummary || null,
    routeMeta: result?.routeMeta || null,
    systemMessage: messages.find((item) => item?.role === "system")?.content || null,
    userMessage: messages.find((item) => item?.role === "user")?.content || null,
    error: error ? {
      message: error.message || String(error),
      stackTop: String(error.stack || "").split("\n").slice(0, 3)
    } : null
  });
}

function pickObservedCall(observedCalls = [], sampleId = "", nodeId = "") {
  return observedCalls.find((item) => item.sampleId === sampleId && item.nodeId === nodeId) || null;
}

function summarizeProviderBinding(call = null) {
  return call?.requestConfigSummary || null;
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
    expected: sanitizeBindingConfig(expected)
  };
}

function sanitizeBindingConfig(binding = null) {
  if (!binding || typeof binding !== "object") {
    return binding || null;
  }
  const clone = { ...binding };
  if ("providerApiKey" in clone) {
    clone.providerApiKey = "[redacted]";
  }
  return clone;
}

function getDraftText(draft = null) {
  if (!draft || typeof draft !== "object") {
    return "";
  }
  return [draft.title, draft.body].filter(Boolean).join("\n");
}

function countBracketSegments(text = "") {
  const matches = String(text || "").match(/【[^】\n]{2,24}】/gu);
  return matches ? matches.length : 0;
}

function readPromptCharLength(call = null) {
  return normalizeText(call?.userMessage).length;
}

function buildQualitySignals(sample = {}, result = {}, eventEntry = null) {
  const finalDraft = result?.finalDraft || {};
  const firstDraft = result?.firstDraft || {};
  const promptUser = normalizeText(result?.firstDraftPrompt?.user);
  const draftCheckPrompt = normalizeText(sample?.observed?.draftCheck?.userMessage);
  const eventName = normalizeText(eventEntry?.eventName) || normalizeText(sample.eventName);
  const eventNameAliases = [eventName.replace(/^全国/u, ""), eventName].filter(Boolean);
  const finalText = [String(finalDraft.title || ""), String(finalDraft.body || "")].join("\n");
  const weatherTerms = WEATHER_TERMS[sample.weatherPreset] || [];
  const promptWeatherMentioned = weatherTerms.some((term) => promptUser.includes(term));
  const finalWeatherMentioned = weatherTerms.some((term) => String(finalDraft.body || "").includes(term));
  const eventPromptMentioned = eventName ? promptUser.includes(eventName) : false;
  const finalEventMentioned = eventName
    ? finalText.includes(eventName.replace(/^全国/u, ""))
      || finalText.includes(eventName)
    : false;
  const promptPreheatMentioned = sample.eventMode === "selected_theme_preheat"
    ? PREHEAT_RELATION_PATTERN.test(promptUser)
    : false;
  const finalPreheatMentioned = sample.eventMode === "selected_theme_preheat"
    ? PREHEAT_RELATION_PATTERN.test(finalText)
    : false;
  const finalPreheatCollapsedToToday = sample.eventMode === "selected_theme_preheat"
    ? eventNameAliases.some((name) => finalText.includes(`今天是${name}`))
    : false;
  const finalTitle = normalizeText(finalDraft.title);
  const firstTitle = normalizeText(firstDraft.title);

  return {
    titleBraceOk: finalTitle.startsWith("{") && finalTitle.endsWith("}") && finalTitle.length > 2,
    firstDraftTitleBraceOk: firstTitle.startsWith("{") && firstTitle.endsWith("}") && firstTitle.length > 2,
    finalHasBracketSegments: countBracketSegments(finalDraft.body) > 0,
    firstDraftHasBracketSegments: countBracketSegments(firstDraft.body) > 0,
    finalBracketSegmentCount: countBracketSegments(finalDraft.body),
    englishLeakDetected: /[A-Za-z]{4,}/u.test([finalDraft.title, finalDraft.body].filter(Boolean).join("\n")),
    parentGroupToneDetected: /(家长朋友|各位家长|请家长|家校)/u.test([finalDraft.title, finalDraft.body].filter(Boolean).join("\n")),
    weeklySceneLeakDetected: /(放学|离校|出了校门|回家路上|接上孩子后)/u.test([finalDraft.title, finalDraft.body].filter(Boolean).join("\n")),
    weatherPromptMentioned: promptWeatherMentioned,
    finalWeatherMentioned,
    eventPromptMentioned,
    finalEventMentioned,
    promptPreheatMentioned,
    finalPreheatMentioned,
    finalPreheatCollapsedToToday,
    firstDraftPromptChars: promptUser.length,
    draftCheckPromptChars: draftCheckPrompt.length
  };
}

function buildSingleThemeSamples(weeklyScenarios = []) {
  const samples = [];
  for (const scenario of weeklyScenarios) {
    for (const gradeConfig of GRADE_CONFIGS) {
      samples.push({
        category: "single_theme_full_grades",
        label: `${scenario.value}_${gradeConfig.gradeBand}`,
        selectedScenarioIds: [scenario.value],
        gradeBand: gradeConfig.gradeBand
      });
    }
  }
  return samples;
}

function buildMultiThemeSamples() {
  return MULTI_THEME_CASES.map((item) => ({
    ...item
  }));
}

function buildWeatherSamples() {
  return WEATHER_CASES.map((item) => ({
    ...item
  }));
}

function buildEducationEventAutoSamples(eventEntries = []) {
  return eventEntries.map((eventEntry) => {
    const gradeBand = pickEventGradeBand(eventEntry);
    return {
      category: "education_event_auto",
      label: `自动日期_${eventEntry.eventKey}`,
      selectedScenarioIds: [normalizeText(eventEntry.themeScenarioId) || "traffic_safety"],
      selectedThemeIds: [],
      gradeBand,
      requestTimeLocal: toRequestTimeLocal(resolveEventIsoDate(eventEntry, 2026), "10:00"),
      eventKey: eventEntry.eventKey,
      eventName: eventEntry.eventName,
      eventMode: "auto_date"
    };
  });
}

function buildEducationEventSelectedPreheatSamples(bootEventThemes = [], eventMap = new Map()) {
  return bootEventThemes
    .filter((item) => Array.isArray(item.supportedPackKinds) && item.supportedPackKinds.includes("weekly_5m"))
    .map((item) => {
      const eventEntry = eventMap.get(item.value) || {};
      const gradeBand = pickEventGradeBand(eventEntry);
      const baseDate = resolveEventIsoDate(eventEntry, 2026);
      const dayOffset = Number(eventEntry?.selectionPreheatWindowDays?.before ?? 2) > 0 ? -2 : 0;
      return {
        category: "education_event_selected_preheat",
        label: `显式主题预热_${item.value}`,
        selectedScenarioIds: [],
        selectedThemeIds: [item.value],
        gradeBand,
        requestTimeLocal: toRequestTimeLocal(shiftIsoDate(baseDate, dayOffset), "10:00"),
        eventKey: item.value,
        eventName: item.label,
        mappedScenarioId: item.mappedScenarioId || null,
        eventMode: "selected_theme_preheat"
      };
    });
}

function buildSamples({ weeklyScenarios = [], eventEntries = [], bootEventThemes = [] }) {
  const eventMap = new Map(eventEntries.map((item) => [item.eventKey, item]));
  return [
    ...buildSingleThemeSamples(weeklyScenarios),
    ...buildMultiThemeSamples(),
    ...buildWeatherSamples(),
    ...buildEducationEventAutoSamples(eventEntries),
    ...buildEducationEventSelectedPreheatSamples(bootEventThemes, eventMap)
  ].map((item, index) => ({
    ...item,
    packKind: "weekly_5m",
    recipientMode: "student_oral",
    sampleId: `W5M${String(index + 1).padStart(3, "0")}_${slugify(item.label)}`
  }));
}

function buildPayload(sample = {}) {
  const gradeConfig = getGradeConfig(sample.gradeBand);
  return compactObject({
    packKind: "weekly_5m",
    recipientMode: "student_oral",
    grade: gradeConfig.grade,
    province: sample.province || gradeConfig.province,
    city: sample.city || gradeConfig.city,
    district: sample.district || "",
    weatherPreset: sample.weatherPreset || "none",
    requestTimeLocal: sample.requestTimeLocal || "2026-05-14T10:00",
    selectedScenarioIds: sample.selectedScenarioIds || [],
    selectedThemeIds: sample.selectedThemeIds || []
  });
}

async function runSingleSample({
  server,
  sample,
  observedCalls,
  deploymentBinding,
  eventMap
}) {
  const payload = buildPayload(sample);
  const startedAt = Date.now();
  const response = await invoke(server, "POST", "/api/v0/school-safety-v2/workbench/run", payload);
  const elapsedMs = Date.now() - startedAt;
  const result = response.body || null;
  const eventEntry = eventMap.get(sample.eventKey) || null;

  const firstDraftCall = pickObservedCall(observedCalls, sample.sampleId, "tr-v2.first_draft");
  const draftCheckCall = pickObservedCall(observedCalls, sample.sampleId, "tr-v2.draft_check");
  const repairCall = pickObservedCall(observedCalls, sample.sampleId, "tr-v2.repair");
  const finisherCall = pickObservedCall(observedCalls, sample.sampleId, "tr-v2.finisher");

  const observed = {
    firstDraft: firstDraftCall,
    draftCheck: draftCheckCall,
    repair: repairCall,
    finisher: finisherCall
  };
  sample.observed = observed;
  const qualitySignals = buildQualitySignals(sample, result, eventEntry);

  return {
    sampleId: sample.sampleId,
    category: sample.category,
    label: sample.label,
    eventKey: sample.eventKey || null,
    eventName: sample.eventName || null,
    eventMode: sample.eventMode || null,
    weatherPreset: payload.weatherPreset || "none",
    request: payload,
    responseStatusCode: response.statusCode,
    elapsedMs,
    result,
    observedCalls: observed,
    nodeBindings: {
      expected: {
        firstDraft: sanitizeBindingConfig(deploymentBinding?.nodeBindings?.first_draft || null),
        draftCheck: sanitizeBindingConfig(deploymentBinding?.nodeBindings?.draft_check || null),
        repair: sanitizeBindingConfig(deploymentBinding?.nodeBindings?.repair || null),
        finisher: sanitizeBindingConfig(deploymentBinding?.nodeBindings?.finisher || null)
      },
      actual: {
        firstDraft: summarizeProviderBinding(firstDraftCall),
        draftCheck: summarizeProviderBinding(draftCheckCall),
        repair: summarizeProviderBinding(repairCall),
        finisher: summarizeProviderBinding(finisherCall)
      },
      comparisons: {
        firstDraft: compareBinding(summarizeProviderBinding(firstDraftCall), deploymentBinding?.nodeBindings?.first_draft || null),
        draftCheck: compareBinding(summarizeProviderBinding(draftCheckCall), deploymentBinding?.nodeBindings?.draft_check || null),
        repair: compareBinding(summarizeProviderBinding(repairCall), deploymentBinding?.nodeBindings?.repair || null),
        finisher: compareBinding(summarizeProviderBinding(finisherCall), deploymentBinding?.nodeBindings?.finisher || null)
      },
      bindingFilePath: BINDING_FILE_PATH
    },
    qualitySignals,
    failureSummary: result?.failureSummary || null
  };
}

function buildSummary(results = [], deploymentBinding = null) {
  const completed = results.filter((item) => item.result?.formalStatus === "completed");
  const finalAllowed = results.filter((item) => item.result?.finalGuardrail?.allowed === true);
  const failed = results.filter((item) => item.result?.formalStatus !== "completed" || item.result?.finalGuardrail?.allowed !== true);
  const average = (items, getter) => {
    const values = items.map(getter).filter((value) => Number.isFinite(value));
    if (values.length === 0) {
      return null;
    }
    return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
  };

  const categories = Object.fromEntries(
    uniqueList(results.map((item) => item.category)).map((category) => {
      const items = results.filter((item) => item.category === category);
      return [category, {
        sampleCount: items.length,
        completedCount: items.filter((item) => item.result?.formalStatus === "completed").length,
        finalAllowedCount: items.filter((item) => item.result?.finalGuardrail?.allowed === true).length,
        averageTotalElapsedMs: average(items, (item) => item.result?.timings?.totalElapsedMs ?? item.elapsedMs)
      }];
    })
  );

  return {
    generatedAt: new Date().toISOString(),
    sampleCount: results.length,
    completedCount: completed.length,
    finalAllowedCount: finalAllowed.length,
    failedCount: failed.length,
    averageTotalElapsedMs: average(results, (item) => item.result?.timings?.totalElapsedMs ?? item.elapsedMs),
    maxTotalElapsedMs: Math.max(...results.map((item) => item.result?.timings?.totalElapsedMs ?? item.elapsedMs ?? 0)),
    averagePrepareElapsedMs: average(results, (item) => item.result?.timings?.prepareElapsedMs),
    averageMainChainElapsedMs: average(results, (item) => item.result?.timings?.runMainChainElapsedMs),
    averageFirstDraftPromptChars: average(results, (item) => item.qualitySignals?.firstDraftPromptChars),
    averageDraftCheckPromptChars: average(results, (item) => item.qualitySignals?.draftCheckPromptChars),
    categories,
    expectedBindings: {
      firstDraft: sanitizeBindingConfig(deploymentBinding?.nodeBindings?.first_draft || null),
      draftCheck: sanitizeBindingConfig(deploymentBinding?.nodeBindings?.draft_check || null),
      repair: sanitizeBindingConfig(deploymentBinding?.nodeBindings?.repair || null),
      finisher: sanitizeBindingConfig(deploymentBinding?.nodeBindings?.finisher || null)
    },
    bindingMatchCounts: {
      firstDraft: results.filter((item) => item.nodeBindings?.comparisons?.firstDraft?.matched === true).length,
      draftCheck: results.filter((item) => item.nodeBindings?.comparisons?.draftCheck?.matched === true).length,
      repair: results.filter((item) => item.nodeBindings?.comparisons?.repair?.matched === true).length,
      finisher: results.filter((item) => item.nodeBindings?.comparisons?.finisher?.matched === true).length
    },
    gradeBandsCovered: uniqueList(results.map((item) => {
      const grade = Number(item.request?.grade);
      if (grade <= 3) return "lower_primary";
      if (grade <= 6) return "upper_primary";
      if (grade <= 9) return "middle_school";
      return "high_school";
    })),
    themesCovered: uniqueList(results.flatMap((item) => item.request?.selectedScenarioIds || [])),
    selectedThemeIdsCovered: uniqueList(results.flatMap((item) => item.request?.selectedThemeIds || [])),
    weatherPresetsCovered: uniqueList(results.map((item) => item.weatherPreset)),
    educationEventKeysCovered: uniqueList(results.map((item) => item.eventKey)),
    qualitySignalCounts: {
      titleBraceOk: results.filter((item) => item.qualitySignals?.titleBraceOk === true).length,
      finalHasBracketSegments: results.filter((item) => item.qualitySignals?.finalHasBracketSegments === true).length,
      englishLeakDetected: results.filter((item) => item.qualitySignals?.englishLeakDetected === true).length,
      parentGroupToneDetected: results.filter((item) => item.qualitySignals?.parentGroupToneDetected === true).length,
      weeklySceneLeakDetected: results.filter((item) => item.qualitySignals?.weeklySceneLeakDetected === true).length,
      promptPreheatMentioned: results.filter((item) => item.qualitySignals?.promptPreheatMentioned === true).length,
      finalPreheatMentioned: results.filter((item) => item.qualitySignals?.finalPreheatMentioned === true).length,
      finalPreheatCollapsedToToday: results.filter((item) => item.qualitySignals?.finalPreheatCollapsedToToday === true).length
    },
    failedSamples: failed.map((item) => ({
      sampleId: item.sampleId,
      category: item.category,
      label: item.label,
      formalStatus: item.result?.formalStatus || null,
      deliveryStatus: item.result?.deliveryStatus || null,
      failurePhase: item.failureSummary?.phase || item.result?.failureSummary?.phase || null,
      failureReason: item.failureSummary?.reason || item.result?.failureSummary?.reason || null,
      totalElapsedMs: item.result?.timings?.totalElapsedMs ?? item.elapsedMs ?? null
    }))
  };
}

function buildMarkdownReport(summary = {}, results = []) {
  const lines = [];
  lines.push("# TraceWatch weekly_5m 真实链路矩阵");
  lines.push("");
  lines.push(`- 生成时间：${summary.generatedAt}`);
  lines.push(`- 样本数：${summary.sampleCount}`);
  lines.push(`- completed：${summary.completedCount}`);
  lines.push(`- finalAllowed：${summary.finalAllowedCount}`);
  lines.push(`- failed：${summary.failedCount}`);
  lines.push(`- 平均总耗时：${summary.averageTotalElapsedMs}ms`);
  lines.push(`- 最长总耗时：${summary.maxTotalElapsedMs}ms`);
  lines.push(`- 平均首稿 prompt 长度：${summary.averageFirstDraftPromptChars} 字`);
  lines.push(`- 平均 draftCheck prompt 长度：${summary.averageDraftCheckPromptChars} 字`);
  lines.push(`- 期望 firstDraft 模型：${summary.expectedBindings?.firstDraft?.modelName || "null"}`);
  lines.push(`- 期望 draftCheck 模型：${summary.expectedBindings?.draftCheck?.modelName || "null"}`);
  lines.push(`- 期望 repair 模型：${summary.expectedBindings?.repair?.modelName || "null"}`);
  lines.push(`- 期望 finisher 模型：${summary.expectedBindings?.finisher?.modelName || "null"}`);
  lines.push(`- 实际绑定命中 firstDraft：${summary.bindingMatchCounts?.firstDraft || 0}/${summary.sampleCount}`);
  lines.push(`- 实际绑定命中 draftCheck：${summary.bindingMatchCounts?.draftCheck || 0}/${summary.sampleCount}`);
  lines.push(`- 实际绑定命中 repair：${summary.bindingMatchCounts?.repair || 0}/${summary.sampleCount}`);
  lines.push(`- 实际绑定命中 finisher：${summary.bindingMatchCounts?.finisher || 0}/${summary.sampleCount}`);
  lines.push(`- 覆盖主题：${(summary.themesCovered || []).join("、")}`);
  lines.push(`- 覆盖天气：${(summary.weatherPresetsCovered || []).join("、") || "无"}`);
  lines.push(`- 覆盖教育节点：${(summary.educationEventKeysCovered || []).join("、") || "无"}`);
  lines.push("");
  lines.push("## 分类汇总");
  lines.push("");
  for (const [category, item] of Object.entries(summary.categories || {})) {
    lines.push(`- ${category}：${item.finalAllowedCount}/${item.sampleCount} finalAllowed，平均 ${item.averageTotalElapsedMs}ms`);
  }
  lines.push("");
  lines.push("## 质量信号");
  lines.push("");
  lines.push(`- 标题花括号合规：${summary.qualitySignalCounts?.titleBraceOk || 0}/${summary.sampleCount}`);
  lines.push(`- 终稿存在【】段标：${summary.qualitySignalCounts?.finalHasBracketSegments || 0}/${summary.sampleCount}`);
  lines.push(`- 英文泄漏：${summary.qualitySignalCounts?.englishLeakDetected || 0}`);
  lines.push(`- 家长群口吻泄漏：${summary.qualitySignalCounts?.parentGroupToneDetected || 0}`);
  lines.push(`- 周讲场景词泄漏：${summary.qualitySignalCounts?.weeklySceneLeakDetected || 0}`);
  lines.push(`- 预热样本 prompt 保留预热关系：${summary.qualitySignalCounts?.promptPreheatMentioned || 0}`);
  lines.push(`- 预热样本终稿保留预热关系：${summary.qualitySignalCounts?.finalPreheatMentioned || 0}`);
  lines.push(`- 预热样本被压成“今天是”当天口径：${summary.qualitySignalCounts?.finalPreheatCollapsedToToday || 0}`);

  if (Array.isArray(summary.failedSamples) && summary.failedSamples.length > 0) {
    lines.push("");
    lines.push("## 失败样本");
    lines.push("");
    for (const item of summary.failedSamples) {
      lines.push(`- ${item.sampleId} | ${item.category} | ${item.label} | ${item.failurePhase || "unknown"} | ${item.failureReason || "unknown"} | ${item.totalElapsedMs || "null"}ms`);
    }
  }

  lines.push("");
  lines.push("## 样本总览");
  lines.push("");
  for (const item of results) {
    lines.push(
      `- ${item.sampleId} | ${item.category} | ${item.label} | grade=${item.request.grade} | scenarios=${(item.request.selectedScenarioIds || []).join(" + ") || "none"} | themes=${(item.request.selectedThemeIds || []).join(" + ") || "none"} | weather=${item.weatherPreset || "none"} | formal=${item.result?.formalStatus || "null"} | finalAllowed=${item.result?.finalGuardrail?.allowed} | total=${item.result?.timings?.totalElapsedMs ?? item.elapsedMs}ms`
    );
  }

  const suspicious = results.filter((item) => {
    const signals = item.qualitySignals || {};
    return signals.titleBraceOk === false
      || signals.englishLeakDetected === true
      || signals.parentGroupToneDetected === true
      || signals.weeklySceneLeakDetected === true
      || (item.eventMode === "selected_theme_preheat" && signals.finalPreheatMentioned !== true)
      || signals.finalPreheatCollapsedToToday === true;
  });
  lines.push("");
  lines.push("## 可疑样本");
  lines.push("");
  if (suspicious.length === 0) {
    lines.push("无。");
  } else {
    for (const item of suspicious) {
      lines.push(`### ${item.sampleId} ${item.label}`);
      lines.push("");
      lines.push("```json");
      lines.push(JSON.stringify({
        qualitySignals: item.qualitySignals,
        failureSummary: item.failureSummary,
        firstDraft: getDraftText(item.result?.firstDraft),
        finalDraft: getDraftText(item.result?.finalDraft)
      }, null, 2));
      lines.push("```");
      lines.push("");
    }
  }

  return `${lines.join("\n")}\n`;
}

async function main() {
  ensureDir(OUTPUT_DIR);
  ensureDir(SAMPLE_DIR);

  const assets = loadSchoolSafetyV2SourceAssets();
  const eventEntries = (assets?.educationEventCalendar?.events || [])
    .filter((item) => Array.isArray(item.packKindScopes) && item.packKindScopes.includes("weekly_5m"));
  const eventMap = new Map(eventEntries.map((item) => [item.eventKey, item]));

  const deploymentBinding = resolveDeploymentBinding({
    env: process.env,
    bindingFilePath: BINDING_FILE_PATH
  });
  const baseClient = createDeploymentBoundAssistantLlmClient({
    env: process.env,
    bindingFilePath: BINDING_FILE_PATH
  });

  const observedCalls = [];
  let currentSampleId = null;
  const tracedClient = {
    async invokeJsonDetailed(args = {}) {
      try {
        const result = await baseClient.invokeJsonDetailed(args);
        observedCalls.push(buildObservedCallRecord({
          sampleId: currentSampleId,
          args,
          result
        }));
        return result;
      } catch (error) {
        observedCalls.push(buildObservedCallRecord({
          sampleId: currentSampleId,
          args,
          error
        }));
        throw error;
      }
    }
  };

  const server = createApp({
    responseContextTtlMs: 20 * 60 * 1000,
    assistantLlmClient: tracedClient,
    providerBindingFilePath: BINDING_FILE_PATH
  });

  const bootResponse = await invoke(server, "GET", "/school-safety-v2-workbench");
  if (bootResponse.statusCode !== 200) {
    throw new Error(`workbench_boot_failed:${bootResponse.statusCode}`);
  }
  const boot = extractBootModelFromHtml(bootResponse.text);
  const weeklyScenarios = (Array.isArray(boot.scenarios) ? boot.scenarios : [])
    .filter((item) => Array.isArray(item.supportedPackKinds) && item.supportedPackKinds.includes("weekly_5m"));
  const samples = buildSamples({
    weeklyScenarios,
    eventEntries,
    bootEventThemes: Array.isArray(boot.educationEventThemes) ? boot.educationEventThemes : []
  });

  const results = [];
  for (const sample of samples) {
    currentSampleId = sample.sampleId;
    process.stdout.write(`[weekly-5m-matrix] running ${sample.sampleId} ${sample.label}\n`);
    try {
      const result = await runSingleSample({
        server,
        sample,
        observedCalls,
        deploymentBinding,
        eventMap
      });
      results.push(result);
      writeJson(path.join(SAMPLE_DIR, `${sample.sampleId}.json`), result);
    } catch (error) {
      const failedResult = {
        sampleId: sample.sampleId,
        category: sample.category,
        label: sample.label,
        eventKey: sample.eventKey || null,
        eventName: sample.eventName || null,
        eventMode: sample.eventMode || null,
        weatherPreset: sample.weatherPreset || "none",
        request: buildPayload(sample),
        responseStatusCode: null,
        elapsedMs: null,
        result: {
          formalStatus: "failed",
          deliveryStatus: "blocked",
          summaryText: error.message || String(error),
          timings: {
            totalElapsedMs: null
          }
        },
        observedCalls: {
          firstDraft: pickObservedCall(observedCalls, sample.sampleId, "tr-v2.first_draft"),
          draftCheck: pickObservedCall(observedCalls, sample.sampleId, "tr-v2.draft_check"),
          repair: pickObservedCall(observedCalls, sample.sampleId, "tr-v2.repair"),
          finisher: pickObservedCall(observedCalls, sample.sampleId, "tr-v2.finisher")
        },
        nodeBindings: {
          expected: {
            firstDraft: sanitizeBindingConfig(deploymentBinding?.nodeBindings?.first_draft || null),
            draftCheck: sanitizeBindingConfig(deploymentBinding?.nodeBindings?.draft_check || null),
            repair: sanitizeBindingConfig(deploymentBinding?.nodeBindings?.repair || null),
            finisher: sanitizeBindingConfig(deploymentBinding?.nodeBindings?.finisher || null)
          },
          actual: {},
          comparisons: {},
          bindingFilePath: BINDING_FILE_PATH
        },
        qualitySignals: {},
        failureSummary: {
          phase: "script",
          reason: error.message || String(error)
        }
      };
      results.push(failedResult);
      writeJson(path.join(SAMPLE_DIR, `${sample.sampleId}.json`), failedResult);
    }
  }

  const summary = buildSummary(results, deploymentBinding);
  writeJson(SUMMARY_JSON_PATH, {
    summary,
    samples: results
  });
  writeJson(CALL_AUDIT_JSON_PATH, {
    generatedAt: new Date().toISOString(),
    bindingFilePath: BINDING_FILE_PATH,
    expectedBindings: summary.expectedBindings,
    observedCalls
  });
  writeText(REPORT_MD_PATH, buildMarkdownReport(summary, results));

  process.stdout.write(`[weekly-5m-matrix] summary=${SUMMARY_JSON_PATH}\n`);
  process.stdout.write(`[weekly-5m-matrix] report=${REPORT_MD_PATH}\n`);
  process.stdout.write(`[weekly-5m-matrix] bindings=${CALL_AUDIT_JSON_PATH}\n`);
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`[weekly-5m-matrix] failed: ${error.stack || error.message || String(error)}\n`);
    process.exitCode = 1;
  });
}

module.exports = {
  buildSamples,
  buildSummary,
  main
};
