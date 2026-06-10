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
const {
  loadSchoolSafetyV2SourceAssets
} = require("../packs/school-safety-v2");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const RUN_ID = process.env.TRACEWATCH_RUN_ID || "tracewatch-v2-longform-real-mainline-matrix-20260517";
const OUTPUT_DIR = path.join(PROJECT_ROOT, "test-results", RUN_ID);
const SAMPLE_DIR = path.join(OUTPUT_DIR, "samples");
const SUMMARY_JSON_PATH = path.join(OUTPUT_DIR, "summary.json");
const REPORT_MD_PATH = path.join(OUTPUT_DIR, "report.md");
const CALL_AUDIT_JSON_PATH = path.join(OUTPUT_DIR, "model-binding-audit.json");
const BINDING_FILE_PATH = process.env.TAD_OS_PROVIDER_BINDING_FILE
  || "/Users/rick/.codex/secrets/tad-os-runtime-provider.env";

const GRADE_CONFIGS = {
  lower_primary: {
    gradeBand: "lower_primary",
    grade: 2,
    gradeLabel: "小学低年级",
    province: "浙江省",
    city: "杭州市"
  },
  upper_primary: {
    gradeBand: "upper_primary",
    grade: 5,
    gradeLabel: "小学高年级",
    province: "广东省",
    city: "广州市"
  },
  middle_school: {
    gradeBand: "middle_school",
    grade: 8,
    gradeLabel: "初中",
    province: "四川省",
    city: "成都市"
  },
  high_school: {
    gradeBand: "high_school",
    grade: 11,
    gradeLabel: "高中",
    province: "黑龙江省",
    city: "哈尔滨市"
  }
};

const WEATHER_TERMS = {
  rain: ["下雨", "小雨", "雨天", "路滑", "湿滑"],
  heavy_rain: ["中雨", "大雨", "暴雨", "积水", "湿滑", "路滑"],
  fog: ["有雾", "大雾", "雾天", "能见度", "视线"],
  high_temperature: ["高温", "炎热", "补水", "中暑", "暴晒"],
  strong_wind: ["大风", "风大", "高空坠物", "被风吹", "风力"],
  thunderstorm: ["雷雨", "雷电", "打雷", "雷暴", "避雷"]
};

const PREHEAT_RELATION_PATTERN = /(马上就是|快到|临近|再过几天|离.+不远了)/u;

const WEEKLY_SAMPLE_BLUEPRINTS = [
  {
    category: "single_theme_grade_coverage",
    label: "周讲_低年级_交通单主题",
    packKind: "weekly_5m",
    gradeBand: "lower_primary",
    requestTimeLocal: "2026-05-15T10:00",
    selectedScenarioIds: ["traffic_safety"]
  },
  {
    category: "single_theme_grade_coverage",
    label: "周讲_高年级_食品单主题",
    packKind: "weekly_5m",
    gradeBand: "upper_primary",
    requestTimeLocal: "2026-06-05T10:00",
    selectedScenarioIds: ["food_safety"]
  },
  {
    category: "single_theme_grade_coverage",
    label: "周讲_初中_心理单主题",
    packKind: "weekly_5m",
    gradeBand: "middle_school",
    requestTimeLocal: "2026-10-10T10:00",
    selectedScenarioIds: ["mental_health"]
  },
  {
    category: "single_theme_grade_coverage",
    label: "周讲_高中_消防单主题",
    packKind: "weekly_5m",
    gradeBand: "high_school",
    requestTimeLocal: "2026-11-09T10:00",
    selectedScenarioIds: ["fire_emergency_safety"]
  },
  {
    category: "weather_relevance",
    label: "周讲_交通_大雾关联天气",
    packKind: "weekly_5m",
    gradeBand: "middle_school",
    weatherPreset: "fog",
    requestTimeLocal: "2026-12-02T10:00",
    selectedScenarioIds: ["traffic_safety"]
  },
  {
    category: "weather_relevance",
    label: "周讲_食品_高温关联天气",
    packKind: "weekly_5m",
    gradeBand: "upper_primary",
    weatherPreset: "high_temperature",
    requestTimeLocal: "2026-06-07T10:00",
    selectedScenarioIds: ["food_safety"]
  },
  {
    category: "weather_relevance",
    label: "周讲_心理_小雨非强关联",
    packKind: "weekly_5m",
    gradeBand: "high_school",
    weatherPreset: "rain",
    requestTimeLocal: "2026-05-21T10:00",
    selectedScenarioIds: ["mental_health"]
  },
  {
    category: "multi_theme_combo",
    label: "周讲_高年级_交通防欺凌消防活动",
    packKind: "weekly_5m",
    gradeBand: "upper_primary",
    requestTimeLocal: "2026-05-22T10:00",
    selectedScenarioIds: [
      "traffic_safety",
      "anti_bullying",
      "fire_emergency_safety",
      "activity_sports_safety"
    ]
  },
  {
    category: "multi_theme_combo",
    label: "周讲_初中_网络心理国家安全",
    packKind: "weekly_5m",
    gradeBand: "middle_school",
    requestTimeLocal: "2026-04-15T10:00",
    selectedScenarioIds: [
      "network_safety",
      "mental_health",
      "national_security"
    ]
  }
];

const HOLIDAY_SINGLE_THEME_BLUEPRINTS = [
  {
    category: "single_theme_grade_coverage",
    label: "假前_低年级_假期出行单主题",
    packKind: "holiday_30m",
    gradeBand: "lower_primary",
    requestTimeLocal: "2026-04-30T10:00",
    selectedScenarioIds: ["holiday_travel_safety"]
  },
  {
    category: "single_theme_grade_coverage",
    label: "假前_高年级_防溺水单主题",
    packKind: "holiday_30m",
    gradeBand: "upper_primary",
    requestTimeLocal: "2026-06-20T10:00",
    selectedScenarioIds: ["anti_drowning"]
  },
  {
    category: "single_theme_grade_coverage",
    label: "假前_初中_交通单主题",
    packKind: "holiday_30m",
    gradeBand: "middle_school",
    requestTimeLocal: "2026-12-01T10:00",
    selectedScenarioIds: ["traffic_safety"]
  },
  {
    category: "single_theme_grade_coverage",
    label: "假前_高中_消防单主题",
    packKind: "holiday_30m",
    gradeBand: "high_school",
    requestTimeLocal: "2026-11-09T10:00",
    selectedScenarioIds: ["fire_emergency_safety"]
  },
  {
    category: "single_theme_grade_coverage",
    label: "假前_低年级_居家单主题",
    packKind: "holiday_30m",
    gradeBand: "lower_primary",
    requestTimeLocal: "2026-07-18T10:00",
    selectedScenarioIds: ["home_safety"]
  },
  {
    category: "single_theme_grade_coverage",
    label: "假前_高年级_活动单主题",
    packKind: "holiday_30m",
    gradeBand: "upper_primary",
    requestTimeLocal: "2026-05-28T10:00",
    selectedScenarioIds: ["activity_sports_safety"]
  },
  {
    category: "single_theme_grade_coverage",
    label: "假前_初中_禁毒单主题",
    packKind: "holiday_30m",
    gradeBand: "middle_school",
    requestTimeLocal: "2026-06-24T10:00",
    selectedScenarioIds: ["anti_drug_safety"]
  },
  {
    category: "single_theme_grade_coverage",
    label: "假前_高中_防欺凌单主题",
    packKind: "holiday_30m",
    gradeBand: "high_school",
    requestTimeLocal: "2026-05-21T10:00",
    selectedScenarioIds: ["anti_bullying"]
  }
];

const HOLIDAY_WEATHER_BLUEPRINTS = [
  {
    category: "weather_relevance",
    label: "假前_交通_大雾关联天气",
    packKind: "holiday_30m",
    gradeBand: "middle_school",
    weatherPreset: "fog",
    requestTimeLocal: "2026-12-02T10:00",
    selectedScenarioIds: ["traffic_safety"]
  },
  {
    category: "weather_relevance",
    label: "假前_交通_降雪关联天气",
    packKind: "holiday_30m",
    gradeBand: "high_school",
    weatherPreset: "snow",
    requestTimeLocal: "2026-12-18T10:00",
    selectedScenarioIds: ["traffic_safety"]
  },
  {
    category: "weather_relevance",
    label: "假前_防溺水_下雨关联天气",
    packKind: "holiday_30m",
    gradeBand: "upper_primary",
    weatherPreset: "rain",
    requestTimeLocal: "2026-06-19T10:00",
    selectedScenarioIds: ["anti_drowning"]
  },
  {
    category: "weather_relevance",
    label: "假前_防溺水_高温关联天气",
    packKind: "holiday_30m",
    gradeBand: "upper_primary",
    weatherPreset: "high_temperature",
    requestTimeLocal: "2026-06-20T10:00",
    selectedScenarioIds: ["anti_drowning"]
  },
  {
    category: "weather_relevance",
    label: "假前_食品_高温关联天气",
    packKind: "holiday_30m",
    gradeBand: "middle_school",
    weatherPreset: "high_temperature",
    requestTimeLocal: "2026-06-07T10:00",
    selectedScenarioIds: ["food_safety"]
  },
  {
    category: "weather_relevance",
    label: "假前_居家_雷雨关联天气",
    packKind: "holiday_30m",
    gradeBand: "lower_primary",
    weatherPreset: "thunderstorm",
    requestTimeLocal: "2026-07-18T10:00",
    selectedScenarioIds: ["home_safety"]
  },
  {
    category: "weather_relevance",
    label: "假前_居家_大风关联天气",
    packKind: "holiday_30m",
    gradeBand: "lower_primary",
    weatherPreset: "strong_wind",
    requestTimeLocal: "2026-09-21T10:00",
    selectedScenarioIds: ["home_safety"]
  },
  {
    category: "weather_relevance",
    label: "假前_一般天气安全_大风",
    packKind: "holiday_30m",
    gradeBand: "upper_primary",
    weatherPreset: "strong_wind",
    requestTimeLocal: "2026-09-20T10:00",
    selectedScenarioIds: ["extreme_weather_general_safety"]
  },
  {
    category: "weather_relevance",
    label: "假前_一般天气安全_雷雨",
    packKind: "holiday_30m",
    gradeBand: "upper_primary",
    weatherPreset: "thunderstorm",
    requestTimeLocal: "2026-09-20T10:00",
    selectedScenarioIds: ["extreme_weather_general_safety"]
  }
];

const HOLIDAY_MULTI_THEME_BLUEPRINTS = [
  {
    category: "multi_theme_combo",
    label: "假前_高年级_出行防溺水消防居家",
    packKind: "holiday_30m",
    gradeBand: "upper_primary",
    requestTimeLocal: "2026-06-24T10:00",
    selectedScenarioIds: [
      "holiday_travel_safety",
      "anti_drowning",
      "fire_emergency_safety",
      "home_safety"
    ]
  },
  {
    category: "multi_theme_combo",
    label: "假前_高中_交通消防禁毒居家",
    packKind: "holiday_30m",
    gradeBand: "high_school",
    requestTimeLocal: "2026-11-07T10:00",
    selectedScenarioIds: [
      "traffic_safety",
      "fire_emergency_safety",
      "anti_drug_safety",
      "home_safety"
    ]
  },
  {
    category: "multi_theme_combo",
    label: "假前_多主题_雷雨下的居家消防",
    packKind: "holiday_30m",
    gradeBand: "middle_school",
    weatherPreset: "thunderstorm",
    requestTimeLocal: "2026-07-18T10:00",
    selectedScenarioIds: [
      "home_safety",
      "fire_emergency_safety"
    ]
  },
  {
    category: "multi_theme_combo",
    label: "假前_多主题_大风下的出行与天气安全",
    packKind: "holiday_30m",
    gradeBand: "upper_primary",
    weatherPreset: "strong_wind",
    requestTimeLocal: "2026-09-20T10:00",
    selectedScenarioIds: [
      "holiday_travel_safety",
      "traffic_safety",
      "extreme_weather_general_safety"
    ]
  }
];

const HOLIDAY_SAMPLE_BLUEPRINTS = [
  ...HOLIDAY_SINGLE_THEME_BLUEPRINTS,
  ...HOLIDAY_WEATHER_BLUEPRINTS,
  ...HOLIDAY_MULTI_THEME_BLUEPRINTS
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
  if (typeof eventEntry?.monthDay === "string" && /^\d{2}-\d{2}$/u.test(eventEntry.monthDay)) {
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
  const base = new Date(Number(yearText), Number(monthText) - 1, Number(dayText));
  base.setDate(base.getDate() + Number(dayOffset || 0));
  return `${base.getFullYear()}-${padNumber(base.getMonth() + 1)}-${padNumber(base.getDate())}`;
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
  return scopes[0];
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

function countBracketSegments(text = "") {
  const matches = String(text || "").match(/【[^】\n]{2,24}】/gu);
  return matches ? matches.length : 0;
}

function readPromptCharLength(call = null) {
  return normalizeText(call?.userMessage).length;
}

function getDraftText(draft = null) {
  if (!draft || typeof draft !== "object") {
    return "";
  }
  return [draft.title, draft.body].filter(Boolean).join("\n");
}

function extractRepairPlan(result = {}) {
  return result?.draftCheckExecution?.checkResult?.repairPlan
    || result?.repair?.draftCheck?.repairPlan
    || null;
}

function buildQualitySignals(sample = {}, result = {}) {
  const finalDraft = result?.finalDraft || {};
  const firstDraft = result?.firstDraft || {};
  const firstDraftPrompt = normalizeText(result?.firstDraftPrompt?.user);
  const finalText = [String(finalDraft.title || ""), String(finalDraft.body || "")].join("\n");
  const weatherTerms = WEATHER_TERMS[sample.weatherPreset] || [];
  const weatherPromptMentioned = weatherTerms.some((term) => firstDraftPrompt.includes(term));
  const weatherFinalMentioned = weatherTerms.some((term) => finalText.includes(term));
  const eventName = normalizeText(sample.eventName);

  return {
    firstDraftPromptChars: firstDraftPrompt.length,
    draftCheckPromptChars: readPromptCharLength(sample.observed?.draftCheck),
    repairPromptChars: readPromptCharLength(sample.observed?.repair),
    finalTitleBraceOk: /^\{[^{}]+\}$/u.test(normalizeText(finalDraft.title)),
    firstDraftTitleBraceOk: /^\{[^{}]+\}$/u.test(normalizeText(firstDraft.title)),
    finalBracketSegments: countBracketSegments(finalDraft.body || ""),
    firstDraftBracketSegments: countBracketSegments(firstDraft.body || ""),
    englishLeakDetected: /[A-Za-z]{4,}/u.test(finalText),
    weeklySceneLeakDetected: /(放学|离校|出了校门|回家路上|接上孩子后)/u.test(finalText),
    weatherPromptMentioned,
    weatherFinalMentioned,
    eventPromptMentioned: eventName ? firstDraftPrompt.includes(eventName) : false,
    eventFinalMentioned: eventName ? finalText.includes(eventName.replace(/^全国/u, "")) || finalText.includes(eventName) : false,
    preheatPromptMentioned: sample.eventMode === "selected_theme_preheat" ? PREHEAT_RELATION_PATTERN.test(firstDraftPrompt) : false,
    preheatFinalMentioned: sample.eventMode === "selected_theme_preheat" ? PREHEAT_RELATION_PATTERN.test(finalText) : false,
    preheatCollapsedToToday: sample.eventMode === "selected_theme_preheat" && eventName
      ? finalText.includes(`今天是${eventName}`) || finalText.includes(`今天是${eventName.replace(/^全国/u, "")}`)
      : false,
    repairPlanPresent: Boolean(extractRepairPlan(result)),
    repairTriggered: result?.repair?.execution?.status === "executed",
    finalParagraphCount: String(finalDraft.body || "")
      .split(/\n\s*\n/u)
      .map((item) => item.trim())
      .filter(Boolean)
      .length
  };
}

function buildPayload(sample = {}) {
  const gradeConfig = GRADE_CONFIGS[sample.gradeBand] || GRADE_CONFIGS.lower_primary;
  return compactObject({
    packKind: sample.packKind,
    recipientMode: "student_oral",
    grade: gradeConfig.grade,
    province: sample.province || gradeConfig.province,
    city: sample.city || gradeConfig.city,
    district: sample.district || "",
    weatherPreset: sample.weatherPreset || "none",
    requestTimeLocal: sample.requestTimeLocal || "2026-05-16T10:00",
    selectedScenarioIds: sample.selectedScenarioIds || [],
    selectedThemeIds: sample.selectedThemeIds || []
  });
}

function buildWeeklySamples() {
  return WEEKLY_SAMPLE_BLUEPRINTS.map((item, index) => ({
    ...item,
    sampleId: `W5M${String(index + 1).padStart(3, "0")}_${slugify(item.label)}`
  }));
}

function buildHolidaySamples() {
  return HOLIDAY_SAMPLE_BLUEPRINTS.map((item, index) => ({
    ...item,
    sampleId: `H30M${String(index + 1).padStart(3, "0")}_${slugify(item.label)}`
  }));
}

function buildEventSamples({ bootEventThemes = [], eventEntries = [] }) {
  const bootThemeMap = new Map(
    (Array.isArray(bootEventThemes) ? bootEventThemes : []).map((item) => [item.value, item])
  );
  const eventMap = new Map(
    (Array.isArray(eventEntries) ? eventEntries : []).map((item) => [item.eventKey, item])
  );

  const pairs = [
    {
      packKind: "weekly_5m",
      eventKey: "national_disaster_prevention_day",
      eventMode: "selected_theme_preheat",
      label: "周讲_显式主题预热_防灾减灾",
      gradeBand: "upper_primary"
    },
    {
      packKind: "weekly_5m",
      eventKey: "national_student_safety_education_day",
      eventMode: "auto_date",
      label: "周讲_自动日期_安全教育日"
    },
    {
      packKind: "holiday_30m",
      eventKey: "international_day_against_drug_abuse",
      eventMode: "selected_theme_preheat",
      label: "假前_显式主题预热_国际禁毒日",
      gradeBand: "middle_school"
    },
    {
      packKind: "holiday_30m",
      eventKey: "national_fire_safety_day",
      eventMode: "auto_date",
      label: "假前_自动日期_全国消防日"
    }
  ];

  return pairs.map((item, index) => {
    const eventEntry = eventMap.get(item.eventKey);
    const bootTheme = bootThemeMap.get(item.eventKey);
    if (!eventEntry) {
      throw new Error(`missing_event_entry:${item.eventKey}`);
    }

    const isoDate = resolveEventIsoDate(eventEntry, 2026);
    const requestTimeLocal = item.eventMode === "selected_theme_preheat"
      ? toRequestTimeLocal(shiftIsoDate(isoDate, -2), "10:00")
      : toRequestTimeLocal(isoDate, "10:00");
    const selectedThemeIds = item.eventMode === "selected_theme_preheat" ? [item.eventKey] : [];
    const selectedScenarioIds = item.eventMode === "auto_date"
      ? [normalizeText(eventEntry.themeScenarioId) || "traffic_safety"]
      : [];
    const gradeBand = item.gradeBand || pickEventGradeBand(eventEntry);

    return {
      sampleId: `EVT${String(index + 1).padStart(3, "0")}_${slugify(item.label)}`,
      category: item.eventMode === "selected_theme_preheat" ? "education_event_selected_preheat" : "education_event_auto",
      label: item.label,
      packKind: item.packKind,
      eventKey: item.eventKey,
      eventName: eventEntry.eventName,
      eventMode: item.eventMode,
      gradeBand,
      requestTimeLocal,
      selectedThemeIds,
      selectedScenarioIds,
      bootThemeLabel: bootTheme?.label || null
    };
  });
}

async function runSingleSample({
  server,
  sample,
  observedCalls,
  deploymentBinding
}) {
  const payload = buildPayload(sample);
  const startedAt = Date.now();
  const response = await invoke(server, "POST", "/api/v0/school-safety-v2/workbench/run", payload);
  const elapsedMs = Date.now() - startedAt;
  const result = response.body || null;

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
  const qualitySignals = buildQualitySignals(sample, result);

  return {
    sampleId: sample.sampleId,
    category: sample.category,
    label: sample.label,
    packKind: sample.packKind,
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
    repairPlan: extractRepairPlan(result),
    failureSummary: result?.failureSummary || null
  };
}

function average(items = [], getter) {
  const values = items.map(getter).filter((value) => Number.isFinite(value));
  if (values.length === 0) {
    return null;
  }
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

function buildPackSummary(results = [], packKind = "") {
  const scoped = results.filter((item) => item.packKind === packKind);
  const failed = scoped.filter((item) => item.result?.formalStatus !== "completed" || item.result?.finalGuardrail?.allowed !== true);
  return {
    sampleCount: scoped.length,
    completedCount: scoped.filter((item) => item.result?.formalStatus === "completed").length,
    finalAllowedCount: scoped.filter((item) => item.result?.finalGuardrail?.allowed === true).length,
    repairTriggeredCount: scoped.filter((item) => item.result?.repair?.execution?.status === "executed").length,
    repairPlanPresentCount: scoped.filter((item) => item.qualitySignals?.repairPlanPresent === true).length,
    averageTotalElapsedMs: average(scoped, (item) => item.result?.timings?.totalElapsedMs ?? item.elapsedMs),
    averageFirstDraftPromptChars: average(scoped, (item) => item.qualitySignals?.firstDraftPromptChars),
    averageDraftCheckPromptChars: average(scoped, (item) => item.qualitySignals?.draftCheckPromptChars),
    averageRepairPromptChars: average(scoped, (item) => item.qualitySignals?.repairPromptChars),
    failedSamples: failed.map((item) => ({
      sampleId: item.sampleId,
      label: item.label,
      failurePhase: item.failureSummary?.phase || item.result?.failureSummary?.phase || null,
      failureReason: item.failureSummary?.reason || item.result?.failureSummary?.reason || null,
      totalElapsedMs: item.result?.timings?.totalElapsedMs ?? item.elapsedMs ?? null
    }))
  };
}

function buildSummary(results = [], deploymentBinding = null) {
  const failed = results.filter((item) => item.result?.formalStatus !== "completed" || item.result?.finalGuardrail?.allowed !== true);
  return {
    generatedAt: new Date().toISOString(),
    runId: RUN_ID,
    sampleCount: results.length,
    completedCount: results.filter((item) => item.result?.formalStatus === "completed").length,
    finalAllowedCount: results.filter((item) => item.result?.finalGuardrail?.allowed === true).length,
    failedCount: failed.length,
    averageTotalElapsedMs: average(results, (item) => item.result?.timings?.totalElapsedMs ?? item.elapsedMs),
    maxTotalElapsedMs: Math.max(...results.map((item) => item.result?.timings?.totalElapsedMs ?? item.elapsedMs ?? 0)),
    averagePrepareElapsedMs: average(results, (item) => item.result?.timings?.prepareElapsedMs),
    averageMainChainElapsedMs: average(results, (item) => item.result?.timings?.runMainChainElapsedMs),
    averageFirstDraftPromptChars: average(results, (item) => item.qualitySignals?.firstDraftPromptChars),
    averageDraftCheckPromptChars: average(results, (item) => item.qualitySignals?.draftCheckPromptChars),
    averageRepairPromptChars: average(results, (item) => item.qualitySignals?.repairPromptChars),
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
    packSummaries: {
      weekly_5m: buildPackSummary(results, "weekly_5m"),
      holiday_30m: buildPackSummary(results, "holiday_30m")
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
    eventKeysCovered: uniqueList(results.map((item) => item.eventKey)),
    qualitySignalCounts: {
      finalTitleBraceOk: results.filter((item) => item.qualitySignals?.finalTitleBraceOk === true).length,
      finalHasBracketSegments: results.filter((item) => item.qualitySignals?.finalBracketSegments > 0).length,
      englishLeakDetected: results.filter((item) => item.qualitySignals?.englishLeakDetected === true).length,
      weeklySceneLeakDetected: results.filter((item) => item.qualitySignals?.weeklySceneLeakDetected === true).length,
      repairPlanPresent: results.filter((item) => item.qualitySignals?.repairPlanPresent === true).length,
      repairTriggered: results.filter((item) => item.result?.repair?.execution?.status === "executed").length,
      preheatPromptMentioned: results.filter((item) => item.qualitySignals?.preheatPromptMentioned === true).length,
      preheatFinalMentioned: results.filter((item) => item.qualitySignals?.preheatFinalMentioned === true).length,
      preheatCollapsedToToday: results.filter((item) => item.qualitySignals?.preheatCollapsedToToday === true).length
    },
    failedSamples: failed.map((item) => ({
      sampleId: item.sampleId,
      packKind: item.packKind,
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
  lines.push("# TraceWatch longform 正式链路矩阵");
  lines.push("");
  lines.push(`- 生成时间：${summary.generatedAt}`);
  lines.push(`- 运行编号：${summary.runId}`);
  lines.push(`- 样本数：${summary.sampleCount}`);
  lines.push(`- completed：${summary.completedCount}`);
  lines.push(`- finalAllowed：${summary.finalAllowedCount}`);
  lines.push(`- failed：${summary.failedCount}`);
  lines.push(`- 平均总耗时：${summary.averageTotalElapsedMs}ms`);
  lines.push(`- 最长总耗时：${summary.maxTotalElapsedMs}ms`);
  lines.push(`- 平均首稿 prompt 长度：${summary.averageFirstDraftPromptChars} 字`);
  lines.push(`- 平均 draftCheck prompt 长度：${summary.averageDraftCheckPromptChars} 字`);
  lines.push(`- 平均 repair prompt 长度：${summary.averageRepairPromptChars} 字`);
  lines.push(`- 期望 firstDraft 模型：${summary.expectedBindings?.firstDraft?.modelName || "null"}`);
  lines.push(`- 期望 draftCheck 模型：${summary.expectedBindings?.draftCheck?.modelName || "null"}`);
  lines.push(`- 期望 repair 模型：${summary.expectedBindings?.repair?.modelName || "null"}`);
  lines.push(`- 期望 finisher 模型：${summary.expectedBindings?.finisher?.modelName || "null"}`);
  lines.push(`- 实际绑定命中 firstDraft：${summary.bindingMatchCounts?.firstDraft || 0}/${summary.sampleCount}`);
  lines.push(`- 实际绑定命中 draftCheck：${summary.bindingMatchCounts?.draftCheck || 0}/${summary.sampleCount}`);
  lines.push(`- 实际绑定命中 repair：${summary.bindingMatchCounts?.repair || 0}/${summary.sampleCount}`);
  lines.push(`- 实际绑定命中 finisher：${summary.bindingMatchCounts?.finisher || 0}/${summary.sampleCount}`);
  lines.push("");
  lines.push("## Pack 汇总");
  lines.push("");
  for (const [packKind, item] of Object.entries(summary.packSummaries || {})) {
    lines.push(`### ${packKind}`);
    lines.push("");
    lines.push(`- 样本数：${item.sampleCount}`);
    lines.push(`- completed：${item.completedCount}`);
    lines.push(`- finalAllowed：${item.finalAllowedCount}`);
    lines.push(`- repairPlan 出现：${item.repairPlanPresentCount}`);
    lines.push(`- repair 实际触发：${item.repairTriggeredCount}`);
    lines.push(`- 平均总耗时：${item.averageTotalElapsedMs}ms`);
    lines.push(`- 平均首稿 prompt：${item.averageFirstDraftPromptChars} 字`);
    lines.push(`- 平均 draftCheck prompt：${item.averageDraftCheckPromptChars} 字`);
    lines.push(`- 平均 repair prompt：${item.averageRepairPromptChars} 字`);
    lines.push("");
  }
  lines.push("## 覆盖面");
  lines.push("");
  lines.push(`- 年段：${(summary.gradeBandsCovered || []).join("、")}`);
  lines.push(`- 场景：${(summary.themesCovered || []).join("、")}`);
  lines.push(`- 显式节点主题：${(summary.selectedThemeIdsCovered || []).join("、") || "无"}`);
  lines.push(`- 天气：${(summary.weatherPresetsCovered || []).join("、") || "无"}`);
  lines.push(`- 教育节点：${(summary.eventKeysCovered || []).join("、") || "无"}`);
  lines.push("");
  lines.push("## 质量信号");
  lines.push("");
  lines.push(`- 终稿标题花括号合规：${summary.qualitySignalCounts?.finalTitleBraceOk || 0}/${summary.sampleCount}`);
  lines.push(`- 终稿存在【】段标：${summary.qualitySignalCounts?.finalHasBracketSegments || 0}/${summary.sampleCount}`);
  lines.push(`- 英文泄漏：${summary.qualitySignalCounts?.englishLeakDetected || 0}`);
  lines.push(`- 周讲场景词泄漏：${summary.qualitySignalCounts?.weeklySceneLeakDetected || 0}`);
  lines.push(`- repairPlan 出现：${summary.qualitySignalCounts?.repairPlanPresent || 0}`);
  lines.push(`- repair 触发：${summary.qualitySignalCounts?.repairTriggered || 0}`);
  lines.push(`- 预热样本 prompt 保留预热关系：${summary.qualitySignalCounts?.preheatPromptMentioned || 0}`);
  lines.push(`- 预热样本终稿保留预热关系：${summary.qualitySignalCounts?.preheatFinalMentioned || 0}`);
  lines.push(`- 预热样本被压成当天口径：${summary.qualitySignalCounts?.preheatCollapsedToToday || 0}`);

  if (Array.isArray(summary.failedSamples) && summary.failedSamples.length > 0) {
    lines.push("");
    lines.push("## 失败样本");
    lines.push("");
    for (const item of summary.failedSamples) {
      lines.push(`- ${item.sampleId} | ${item.packKind} | ${item.category} | ${item.label} | ${item.failurePhase || "unknown"} | ${item.failureReason || "unknown"} | ${item.totalElapsedMs || "null"}ms`);
    }
  }

  lines.push("");
  lines.push("## 样本总览");
  lines.push("");
  for (const item of results) {
    lines.push(
      `- ${item.sampleId} | ${item.packKind} | ${item.category} | ${item.label} | grade=${item.request.grade} | scenarios=${(item.request.selectedScenarioIds || []).join(" + ") || "none"} | themes=${(item.request.selectedThemeIds || []).join(" + ") || "none"} | weather=${item.weatherPreset || "none"} | formal=${item.result?.formalStatus || "null"} | finalAllowed=${item.result?.finalGuardrail?.allowed} | total=${item.result?.timings?.totalElapsedMs ?? item.elapsedMs}ms`
    );
  }

  return `${lines.join("\n")}\n`;
}

async function main() {
  ensureDir(OUTPUT_DIR);
  ensureDir(SAMPLE_DIR);

  const assets = loadSchoolSafetyV2SourceAssets();
  const eventEntries = Array.isArray(assets?.educationEventCalendar?.events)
    ? assets.educationEventCalendar.events
    : [];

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
  const eventSamples = buildEventSamples({
    bootEventThemes: Array.isArray(boot.educationEventThemes) ? boot.educationEventThemes : [],
    eventEntries
  });
  const samples = [
    ...buildWeeklySamples(),
    ...buildHolidaySamples(),
    ...eventSamples
  ];

  const results = [];
  for (const sample of samples) {
    currentSampleId = sample.sampleId;
    process.stdout.write(`[longform-matrix] running ${sample.sampleId} ${sample.label}\n`);
    try {
      const result = await runSingleSample({
        server,
        sample,
        observedCalls,
        deploymentBinding
      });
      results.push(result);
      writeJson(path.join(SAMPLE_DIR, `${sample.sampleId}.json`), result);
    } catch (error) {
      const failedResult = {
        sampleId: sample.sampleId,
        category: sample.category,
        label: sample.label,
        packKind: sample.packKind,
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
        repairPlan: null,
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

  process.stdout.write(`[longform-matrix] summary=${SUMMARY_JSON_PATH}\n`);
  process.stdout.write(`[longform-matrix] report=${REPORT_MD_PATH}\n`);
  process.stdout.write(`[longform-matrix] bindings=${CALL_AUDIT_JSON_PATH}\n`);
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`[longform-matrix] failed: ${error.stack || error.message || String(error)}\n`);
    process.exitCode = 1;
  });
}

module.exports = {
  buildSummary,
  buildMarkdownReport,
  main
};
