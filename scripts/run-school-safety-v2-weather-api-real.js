"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { createApp } = require("../api/server");
const { createSessionStore } = require("../modules/runtime-v2");
const {
  createSchoolSafetyV2RuntimeSupport,
  buildSchoolSafetyV2FormalRequest
} = require("../packs/school-safety-v2");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const OUT_JSON = path.join(PROJECT_ROOT, "test-results", "school-safety-v2-weather-api-real.json");
const OUT_REPORT = path.join(PROJECT_ROOT, "test-results", "school-safety-v2-weather-api-real.md");

const DEFAULT_ARK_CHAT_URL = "https://ark.cn-beijing.volces.com/api/coding/v3/chat/completions";
const DEFAULT_MODEL = "doubao-seed-2-0-lite-260215";
const WEATHER_RULE_ID_PREFIX = "school_safety.traffic_safety.weather.";
const WEATHER_POINT_ID_PREFIX = "traffic_safety.context.weather.";
const CITY_RULE_ID_PREFIX = "school_safety.traffic_safety.city.";
const CITY_POINT_ID_PREFIX = "traffic_safety.context.city.";
const DEFAULT_WEATHER_SIGNAL_THRESHOLDS = {
  highTemperatureC: 35,
  strongWindKmh: 39
};

function ensureDir(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
}

function readRequiredEnv(env, name) {
  const value = env[name];
  if (typeof value === "string" && value.trim()) {
    return value.trim();
  }
  throw new Error(`missing_required_env:${name}`);
}

function readOptionalEnv(env, name) {
  const value = env[name];
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function readCsvEnv(env, name) {
  const raw = readOptionalEnv(env, name);
  if (!raw) {
    return [];
  }
  return Array.from(new Set(raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)));
}

function toNumberOrNull(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function readOptionalNumberEnv(env, name, fallback = null) {
  const raw = readOptionalEnv(env, name);
  if (!raw) {
    return fallback;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function isChinaCityCoordinate(latitude, longitude) {
  return Number.isFinite(latitude)
    && Number.isFinite(longitude)
    && latitude >= 3
    && latitude <= 54
    && longitude >= 73
    && longitude <= 135;
}

function compactObject(value = {}) {
  return Object.fromEntries(Object.entries(value).filter(([, item]) => {
    if (item === null || item === undefined) {
      return false;
    }
    if (Array.isArray(item)) {
      return item.length > 0;
    }
    if (typeof item === "object") {
      return Object.keys(item).length > 0;
    }
    if (typeof item === "string") {
      return item.trim().length > 0;
    }
    return true;
  }));
}

function buildRegionContextFromLocation(location = {}, env = process.env) {
  const districtName = readOptionalEnv(env, "SCHOOL_SAFETY_V2_DISTRICT_NAME");
  const districtCode = readOptionalEnv(env, "SCHOOL_SAFETY_V2_DISTRICT_CODE");
  return compactObject({
    countryCode: "CN",
    provinceCode: location.provinceCode || null,
    cityCode: location.cityCode || null,
    districtCode: districtCode || null,
    provinceName: location.provinceName || null,
    cityName: location.cityName || null,
    districtName: districtName || null,
    regionLabel: districtName || location.cityName || null
  });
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

function resolveProviderConfig(env = process.env) {
  return {
    provider: env.TR_FIRST_DRAFT_MODEL_PROVIDER || env.SCHOOL_SAFETY_LLM_PROVIDER || "openai-compatible",
    apiUrl: env.TR_FIRST_DRAFT_MODEL_API_URL || env.SCHOOL_SAFETY_LLM_API_URL || DEFAULT_ARK_CHAT_URL,
    apiKey: env.TR_FIRST_DRAFT_MODEL_API_KEY || env.ARK_API_KEY || env.SCHOOL_SAFETY_LLM_API_KEY || "",
    model: env.TR_FIRST_DRAFT_MODEL_NAME || env.SCHOOL_SAFETY_LLM_MODEL || DEFAULT_MODEL,
    authMode: env.TR_FIRST_DRAFT_MODEL_AUTH_MODE || env.SCHOOL_SAFETY_LLM_AUTH_MODE || "bearer",
    timeoutMs: Number(env.TR_FIRST_DRAFT_MODEL_TIMEOUT_MS || env.SCHOOL_SAFETY_LLM_TIMEOUT_MS || 30000),
    maxTokens: Number(env.TR_FIRST_DRAFT_MODEL_MAX_TOKENS || env.SCHOOL_SAFETY_LLM_MAX_TOKENS || 1200),
    temperature: Number(env.TR_FIRST_DRAFT_MODEL_TEMPERATURE || env.SCHOOL_SAFETY_LLM_TEMPERATURE || 0.2)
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
      // 标题花括号等普通文本可能被误识别成 JSON 起点，失败后继续走文本回退。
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

function createRealAssistantClient({ observedCalls }) {
  const baseConfig = resolveProviderConfig();
  return {
    async invokeJsonDetailed({ messages, config = {} }) {
      const started = Date.now();
      const nodeId = config.nodeId || null;
      const nodeTimeoutMs = Number(config.timeoutMs || baseConfig.timeoutMs);
      const nodeMaxTokens = Number(config.maxTokens || baseConfig.maxTokens);
      const thinkingType = typeof config.thinkingType === "string" && config.thinkingType.trim()
        ? config.thinkingType.trim()
        : null;
      const responseFormat = buildProviderResponseFormat(config.structuredOutput || null);
      const callRecord = {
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
          thinkingDisabled: thinkingType === "disabled",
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
            authorization: baseConfig.authMode === "bearer" ? `Bearer ${baseConfig.apiKey}` : baseConfig.apiKey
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

function describeOpenMeteoWeatherCode(code) {
  const codeMap = {
    0: "晴",
    1: "大致晴朗",
    2: "多云",
    3: "阴",
    45: "有雾",
    48: "雾凇",
    51: "毛毛雨",
    53: "小雨",
    55: "中雨",
    56: "冻雨",
    57: "强冻雨",
    61: "小雨",
    63: "中雨",
    65: "大雨",
    66: "冻雨",
    67: "强冻雨",
    71: "小雪",
    73: "中雪",
    75: "大雪",
    77: "阵雪",
    80: "阵雨",
    81: "强阵雨",
    82: "暴雨",
    85: "阵雪",
    86: "强阵雪",
    95: "雷阵雨",
    96: "雷雨伴冰雹",
    99: "强雷雨伴冰雹"
  };
  return codeMap[code] || "未知天气";
}

function toFiniteNumber(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function classifyWeatherSignals({
  weatherCode,
  temperature = null,
  windSpeed = null,
  precipitation = null,
  rain = null,
  showers = null,
  highTemperatureC = DEFAULT_WEATHER_SIGNAL_THRESHOLDS.highTemperatureC,
  strongWindKmh = DEFAULT_WEATHER_SIGNAL_THRESHOLDS.strongWindKmh
} = {}) {
  const code = Number(weatherCode);
  const signals = new Set();
  const wetValues = [precipitation, rain, showers].map(toFiniteNumber).filter((value) => value !== null);
  const maxWetValue = wetValues.length > 0 ? Math.max(...wetValues) : null;
  if ([45, 48].includes(code)) {
    signals.add("fog");
  }
  if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99].includes(code)) {
    signals.add("rain");
    signals.add("slippery");
  }
  if ([65, 82].includes(code)) {
    signals.add("waterlogging");
  }
  if ([71, 73, 75, 77, 85, 86].includes(code)) {
    signals.add("snow");
    signals.add("slippery");
  }
  if (wetValues.some((value) => value > 0)) {
    signals.add("rain");
    signals.add("slippery");
  }
  if (maxWetValue !== null && maxWetValue >= 5) {
    signals.add("waterlogging");
  }
  if (Number.isFinite(temperature) && temperature >= highTemperatureC) {
    signals.add("high_temperature");
  }
  if (Number.isFinite(windSpeed) && windSpeed >= strongWindKmh) {
    signals.add("strong_wind");
  }
  return Array.from(signals);
}

function buildWeatherActionSummary(signals = []) {
  const actions = [];
  if (signals.includes("rain") || signals.includes("waterlogging") || signals.includes("slippery")) {
    actions.push("下雨或路面湿滑时，过路口、上下车和经过车辆旁边要放慢脚步、保持距离");
  }
  if (signals.includes("snow")) {
    actions.push("下雪或路面打滑时，不追跑，台阶和坡道要站稳再走");
  }
  if (signals.includes("fog")) {
    actions.push("有雾能见度低时，过路口先停一停、看清车辆和信号再走");
  }
  if (signals.includes("high_temperature")) {
    actions.push("高温时注意补水、少在太阳下久站，不舒服马上求助");
  }
  if (signals.includes("strong_wind")) {
    actions.push("大风时远离广告牌、树枝、围挡和临时搭建物");
  }
  return actions;
}

function buildWetWeatherSummary({ precipitation = null, rain = null, showers = null } = {}) {
  const values = [precipitation, rain, showers].map(toFiniteNumber).filter((value) => value !== null);
  if (values.length === 0 || values.every((value) => value <= 0)) {
    return null;
  }
  const maxWetValue = Math.max(...values);
  if (maxWetValue >= 5) {
    return "有降水，路面偏湿滑，局部可能有积水";
  }
  return "有降水，路面偏湿滑";
}

const ACCEPTED_CITY_CONTEXT_SIGNALS = new Set([
  "city_peak_traffic_congestion",
  "high_e_bike_density",
  "waterfront_route_sections",
  "city_roadwork_or_temporary_control"
]);

function normalizeCityContextSignals(signals = []) {
  const normalized = Array.from(new Set(signals
    .map((item) => String(item || "").trim())
    .filter(Boolean)));
  const invalidSignals = normalized.filter((item) => !ACCEPTED_CITY_CONTEXT_SIGNALS.has(item));
  if (invalidSignals.length > 0) {
    throw new Error(`invalid_city_context_signals:${invalidSignals.join(",")}`);
  }
  return normalized;
}

function buildCityContextSummary({ cityName, signals }) {
  const labels = {
    city_peak_traffic_congestion: "早晚高峰车流较密",
    high_e_bike_density: "电动车通行较多",
    waterfront_route_sections: "部分路线靠近临水路段",
    city_roadwork_or_temporary_control: "部分道路可能有施工或临时管控"
  };
  const signalLabels = signals.map((signal) => labels[signal]).filter(Boolean);
  if (signalLabels.length === 0) {
    return null;
  }
  return `${cityName}市级通行特点：${signalLabels.join("，")}。过路口和经过车辆旁边要提前观察、放慢脚步、保持距离。`;
}

function buildCityContextFact({ location, signals = [] } = {}) {
  if (signals.length === 0) {
    return null;
  }
  return {
    factId: `school_safety.place_context.city_profile.${location.cityCode}`,
    factType: "school_safety.place_context.city_profile",
    admissionState: "ready",
    generationAllowed: true,
    attributes: compactObject({
      scopeLevel: "city",
      cityCode: location.cityCode,
      cityName: location.cityName,
      provinceCode: location.provinceCode || null,
      provinceName: location.provinceName || null,
      signals
    }),
    modelFacingSummary: buildCityContextSummary({
      cityName: location.cityName,
      signals
    })
  };
}

async function fetchJsonOrThrow(url, { timeoutMs = 8000 } = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { method: "GET", signal: controller.signal });
    const text = await response.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    if (!response.ok || !data) {
      throw new Error(`external_api_failed:${response.status}`);
    }
    return data;
  } finally {
    clearTimeout(timeout);
  }
}

async function resolveCityLocation({ env = process.env } = {}) {
  const cityName = readRequiredEnv(env, "SCHOOL_SAFETY_V2_CITY_NAME");
  const cityCode = readRequiredEnv(env, "SCHOOL_SAFETY_V2_CITY_CODE");
  const provinceName = readOptionalEnv(env, "SCHOOL_SAFETY_V2_PROVINCE_NAME");
  const provinceCode = readOptionalEnv(env, "SCHOOL_SAFETY_V2_PROVINCE_CODE");
  const latitudeRaw = readOptionalEnv(env, "SCHOOL_SAFETY_V2_CITY_LATITUDE");
  const longitudeRaw = readOptionalEnv(env, "SCHOOL_SAFETY_V2_CITY_LONGITUDE");
  const latitude = toNumberOrNull(latitudeRaw);
  const longitude = toNumberOrNull(longitudeRaw);

  if (latitudeRaw || longitudeRaw) {
    if (!isChinaCityCoordinate(latitude, longitude)) {
      throw new Error("invalid_city_coordinates");
    }
    return compactObject({
      cityName,
      cityCode,
      provinceName,
      provinceCode,
      latitude,
      longitude,
      resolution: "explicit_city_coordinates"
    });
  }

  const geocodeUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityName)}&count=1&language=zh&countryCode=CN`;
  const geocode = await fetchJsonOrThrow(geocodeUrl);
  const location = Array.isArray(geocode.results) ? geocode.results[0] : null;
  if (!location || !Number.isFinite(Number(location.latitude)) || !Number.isFinite(Number(location.longitude))) {
    throw new Error("city_geo_resolution_failed");
  }

  return compactObject({
    cityName,
    cityCode,
    provinceName,
    provinceCode,
    latitude: Number(location.latitude),
    longitude: Number(location.longitude),
    resolvedLabel: [location.country, location.admin1, location.admin2, location.name].filter(Boolean).join(" "),
    resolution: "open_meteo_geocoding_api"
  });
}

async function resolveWeatherFactAdmissionSnapshot({ env = process.env } = {}) {
  const location = await resolveCityLocation({ env });
  const regionContext = buildRegionContextFromLocation(location, env);
  const cityContextSignals = normalizeCityContextSignals(readCsvEnv(env, "SCHOOL_SAFETY_V2_CITY_CONTEXT_SIGNALS"));
  const weatherSignalThresholds = {
    highTemperatureC: readOptionalNumberEnv(
      env,
      "SCHOOL_SAFETY_V2_HIGH_TEMPERATURE_C",
      DEFAULT_WEATHER_SIGNAL_THRESHOLDS.highTemperatureC
    ),
    strongWindKmh: readOptionalNumberEnv(
      env,
      "SCHOOL_SAFETY_V2_STRONG_WIND_KMH",
      DEFAULT_WEATHER_SIGNAL_THRESHOLDS.strongWindKmh
    )
  };
  const weatherUrl = [
    "https://api.open-meteo.com/v1/forecast",
    `?latitude=${encodeURIComponent(location.latitude)}`,
    `&longitude=${encodeURIComponent(location.longitude)}`,
    "&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m,precipitation,rain,showers",
    "&forecast_days=1",
    "&timezone=Asia%2FShanghai"
  ].join("");
  const weatherPayload = await fetchJsonOrThrow(weatherUrl);
  const current = weatherPayload.current || {};
  const weatherCode = Number(current.weather_code);
  const condition = describeOpenMeteoWeatherCode(weatherCode);
  const temperature = Number.isFinite(Number(current.temperature_2m)) ? Number(current.temperature_2m) : null;
  const humidity = Number.isFinite(Number(current.relative_humidity_2m)) ? Number(current.relative_humidity_2m) : null;
  const windSpeed = Number.isFinite(Number(current.wind_speed_10m)) ? Number(current.wind_speed_10m) : null;
  const precipitation = toFiniteNumber(current.precipitation);
  const rain = toFiniteNumber(current.rain);
  const showers = toFiniteNumber(current.showers);
  const wetSummary = buildWetWeatherSummary({
    precipitation,
    rain,
    showers
  });
  const signals = classifyWeatherSignals({
    weatherCode,
    temperature,
    windSpeed,
    precipitation,
    rain,
    showers,
    highTemperatureC: weatherSignalThresholds.highTemperatureC,
    strongWindKmh: weatherSignalThresholds.strongWindKmh
  });
  const weatherSummary = [
    `当前${location.cityName}天气为${condition}`,
    wetSummary,
    Number.isFinite(temperature) ? `气温约${temperature}度` : null,
    Number.isFinite(humidity) ? `相对湿度约${humidity}%` : null,
    Number.isFinite(windSpeed) ? `风速约${windSpeed}公里/小时` : null
  ].filter(Boolean).join("，");
  const actionSummary = buildWeatherActionSummary(signals);
  const modelFacingSummary = signals.length > 0
    ? `${weatherSummary}。${actionSummary.join("；")}。`
    : `${weatherSummary}。当前未达到 Pack 声明的异常天气触发条件。`;
  const fact = {
    factId: `school_safety.weather.current.${location.cityCode}`,
    factType: "school_safety.weather.current_condition",
    admissionState: "ready",
    generationAllowed: true,
    attributes: compactObject({
      scopeLevel: "city",
      cityCode: location.cityCode,
      cityName: location.cityName,
      provinceCode: location.provinceCode || null,
      provinceName: location.provinceName || null,
      provider: "open_meteo",
      weatherCode,
      condition,
      signals,
      precipitation,
      rain,
      showers,
      temperature,
      humidity,
      windSpeed,
      highTemperatureThresholdC: weatherSignalThresholds.highTemperatureC,
      strongWindThresholdKmh: weatherSignalThresholds.strongWindKmh
    }),
    modelFacingSummary
  };
  const cityContextFact = buildCityContextFact({ location, signals: cityContextSignals });
  const admittedFacts = [
    fact,
    cityContextFact
  ].filter(Boolean);
  const factSources = [
    "provider:open_meteo_weather_api",
    cityContextFact ? "provider:school_safety_v2_city_context_api_input" : null
  ].filter(Boolean);
  const snapshot = {
    schemaVersion: "tad_os_fact_admission_snapshot_v2",
    admittedFacts,
    blockedFacts: [],
    factSources,
    preferredFactSource: "open_meteo_weather_api",
    decisionSource: "open_meteo_weather_api"
  };

  return {
    location,
    regionContext,
    weatherApi: {
      provider: "open_meteo",
      weatherUrl,
      weatherCode,
      condition,
      signals,
      modelFacingSummary,
      thresholds: weatherSignalThresholds
    },
    cityContext: cityContextFact ? {
      signals: cityContextFact.attributes.signals,
      modelFacingSummary: cityContextFact.modelFacingSummary
    } : null,
    factAdmissionSnapshot: snapshot
  };
}

function resolveChainRequestConfig(env = process.env) {
  const scenarioId = readOptionalEnv(env, "SCHOOL_SAFETY_V2_SCENARIO_ID") || "traffic_safety";
  const selectedScenarioIds = readCsvEnv(env, "SCHOOL_SAFETY_V2_SELECTED_SCENARIO_IDS");
  return {
    scenarioId,
    selectedScenarioIds: selectedScenarioIds.length > 0 ? selectedScenarioIds : [scenarioId],
    packKind: readOptionalEnv(env, "SCHOOL_SAFETY_V2_PACK_KIND") || "dismissal_1m",
    recipientMode: readOptionalEnv(env, "SCHOOL_SAFETY_V2_RECIPIENT_MODE") || "student_oral",
    gradeBand: readOptionalEnv(env, "SCHOOL_SAFETY_V2_GRADE_BAND") || "lower_primary"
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
  const finisher = nodeResults.finisher || {};
  return {
    formalStatus: chain.formalStatus || null,
    failureStage: chain.failureStage || chain.formalMainline?.failureStage || null,
    failureReason: chain.failureReason || chain.formalMainline?.failureReason || null,
    firstDraft: firstDraft.generatedDraft || firstDraft.draft || null,
    draftCheckStatus: draftCheck.checkResult?.status || null,
    draftCheckIssues: draftCheck.checkResult?.issues || [],
    finisherStatus: finisher.status || null,
    finalDraft: runMainChainBody?.finalDraft?.draft || finisher.generatedDraft || finisher.finalDraft || null,
    finalGuardrailAllowed: runMainChainBody?.finalGuardrailDecision?.allowed === true
  };
}

function renderMessages(messages = []) {
  return messages.map((message) => `${message.role}:\n${message.content}`).join("\n\n---\n\n");
}

function isTypedWeatherRuleId(ruleId) {
  return typeof ruleId === "string" && ruleId.startsWith(WEATHER_RULE_ID_PREFIX);
}

function isTypedWeatherPointId(pointId) {
  return typeof pointId === "string" && pointId.startsWith(WEATHER_POINT_ID_PREFIX);
}

function isTypedCityRuleId(ruleId) {
  return typeof ruleId === "string" && ruleId.startsWith(CITY_RULE_ID_PREFIX);
}

function isTypedCityPointId(pointId) {
  return typeof pointId === "string" && pointId.startsWith(CITY_POINT_ID_PREFIX);
}

function renderReport(result) {
  const lines = [];
  lines.push("# School Safety v2 天气事实 API 直连复验");
  lines.push("");
  lines.push(`生成时间：${result.generatedAt}`);
  lines.push("");
  lines.push("## API 调用链路");
  lines.push("");
  lines.push(`- 天气 API provider：${result.weatherApi.provider}`);
  lines.push(`- 城市：${result.location.cityName}（${result.location.cityCode}）`);
  lines.push(`- 城市定位方式：${result.location.resolution}`);
  lines.push(`- 天气：${result.weatherApi.condition}，signals=${JSON.stringify(result.weatherApi.signals)}`);
  lines.push(`- 天气阈值：${JSON.stringify(result.weatherApi.thresholds || {})}`);
  lines.push(`- 市级属地信号：${JSON.stringify(result.cityContext?.signals || [])}`);
  lines.push(`- 天气 API 耗时：${result.timing.weatherApiElapsedMs}ms`);
  lines.push(`- 本地 HTTP API：${result.api.baseUrl}`);
  lines.push(`- prepare HTTP：${result.api.prepare.statusCode}，status=${result.api.prepare.status}，${result.timing.prepareElapsedMs}ms`);
  lines.push(`- run-main-chain HTTP：${result.api.runMainChain.statusCode}，${result.timing.runMainChainElapsedMs}ms`);
  lines.push(`- API 总耗时：${result.timing.totalElapsedMs}ms`);
  lines.push("");
  lines.push("## 请求配置");
  lines.push("");
  lines.push(`- 主主题：${result.request.scenarioId}`);
  lines.push(`- 选中主题：${JSON.stringify(result.request.selectedScenarioIds)}`);
  lines.push(`- packKind：${result.request.packKind}`);
  lines.push(`- recipientMode：${result.request.recipientMode}`);
  lines.push(`- gradeBand：${result.request.gradeBand}`);
  lines.push("");
  lines.push("## Pack 触发结果");
  lines.push("");
  lines.push(`- contextFactMode：${result.pack.contextFactMode}`);
  lines.push(`- 天气 fact 进入 Pack：${result.pack.weatherFactAdmitted}`);
  lines.push(`- 天气条件规则命中：${result.pack.weatherRuleMatched}`);
  lines.push(`- 天气 required point 追加：${result.pack.weatherRequiredPointPresent}`);
  lines.push(`- 市级属地 fact 进入 Pack：${result.pack.cityContextFactAdmitted}`);
  lines.push(`- 市级属地条件规则命中：${result.pack.cityContextRuleMatched}`);
  lines.push(`- 市级属地 required point 追加：${result.pack.cityContextRequiredPointPresent}`);
  lines.push(`- firstDraft prompt 包含天气义务：${result.pack.firstDraftPromptContainsWeatherObligation}`);
  lines.push(`- firstDraft prompt 包含市级属地义务：${result.pack.firstDraftPromptContainsCityContextObligation}`);
  lines.push(`- firstDraft prompt 包含标题候选池：${result.pack.firstDraftPromptContainsTitleInstruction}`);
  lines.push(`- firstDraft prompt 包含开头优先提示：${result.pack.firstDraftPromptContainsOpeningPriorityInstruction}`);
  lines.push(`- 开头优先点：${JSON.stringify(result.pack.openingPriorityPointIds)}`);
  lines.push("");
  lines.push("## 生成结果");
  lines.push("");
  lines.push(`- firstDraft provider：${result.provider.firstDraft?.routeMeta?.failureClass || "ok"}，${result.provider.firstDraft?.routeMeta?.elapsedMs ?? "null"}ms`);
  lines.push(`- draftCheck：${result.chain.draftCheckStatus || "null"}`);
  lines.push(`- finisher：${result.chain.finisherStatus || "null"}`);
  lines.push(`- finalGuardrail.allowed：${result.chain.finalGuardrailAllowed}`);
  lines.push(`- firstDraft 标题：${result.outputs.firstDraftTitle || "null"}`);
  lines.push(`- finalDraft 标题：${result.outputs.finalDraftTitle || "null"}`);
  lines.push("");
  lines.push("## 标题策略");
  lines.push("");
  lines.push(`- 标题示例：${result.pack.titleExample || "null"}`);
  lines.push(`- 标题候选池：${JSON.stringify(result.pack.titleExamples || [])}`);
  lines.push("");
  lines.push("### firstDraft prompt");
  lines.push("");
  lines.push("```text");
  lines.push(renderMessages(result.prompts.firstDraftMessages));
  lines.push("```");
  lines.push("");
  lines.push("### firstDraft 输出");
  lines.push("");
  lines.push("```text");
  lines.push(result.outputs.firstDraftText || "null");
  lines.push("```");
  lines.push("");
  lines.push("### finalDraft 输出");
  lines.push("");
  lines.push("```text");
  lines.push(result.outputs.finalDraftText || "null");
  lines.push("```");
  return lines.join("\n");
}

async function main() {
  const generatedAt = new Date().toISOString();
  const totalStarted = Date.now();
  const observedCalls = [];
  const requestConfig = resolveChainRequestConfig();
  const weatherStarted = Date.now();
  const weatherResolution = await resolveWeatherFactAdmissionSnapshot();
  const weatherApiElapsedMs = Date.now() - weatherStarted;
  const sessionStore = createSessionStore({ responseContextTtlMs: 10 * 60 * 1000 });
  const server = createApp({
    sessionStore,
    assistantLlmClient: createRealAssistantClient({ observedCalls }),
    ...createSchoolSafetyV2RuntimeSupport({
      contextFactMode: "optional"
    })
  });
  const baseUrl = await listen(server);

  try {
    const request = buildSchoolSafetyV2FormalRequest({
      requestId: `school_safety_v2_weather_api_real_${Date.now()}`,
      scenarioId: requestConfig.scenarioId,
      selectedScenarioIds: requestConfig.selectedScenarioIds,
      packKind: requestConfig.packKind,
      recipientMode: requestConfig.recipientMode,
      gradeBand: requestConfig.gradeBand,
      regionContext: weatherResolution.regionContext,
      contextFactAdmission: weatherResolution.factAdmissionSnapshot
    });
    const prepareStarted = Date.now();
    const prepare = await postJson(`${baseUrl}/api/v0/prepare`, request);
    const prepareElapsedMs = Date.now() - prepareStarted;
    const responseContextId = prepare.body?.responseContextId || null;
    const sessionRecord = responseContextId ? sessionStore.getResponseContext(responseContextId) : null;
    let runMainChain = { statusCode: null, body: null };
    let runMainChainElapsedMs = null;
    if (responseContextId) {
      const runMainChainStarted = Date.now();
      runMainChain = await postJson(`${baseUrl}/api/v0/run-main-chain`, { responseContextId });
      runMainChainElapsedMs = Date.now() - runMainChainStarted;
    }

    const activeContext = sessionRecord?.prepareContext?.activeContextV2 || {};
    const runtimePlan = activeContext.runtimePlan || {};
    const firstDraftCard = sessionRecord?.prepareContext?.runtimeExecutionBundleV2?.firstDraftCard || {};
    const requiredPointIds = Array.isArray(firstDraftCard.generationObligations?.requiredCorePoints)
      ? firstDraftCard.generationObligations.requiredCorePoints.map((point) => point.pointId)
      : [];
    const openingPriorityRequired = Array.isArray(firstDraftCard.generationObligations?.openingPriorityRequired)
      ? firstDraftCard.generationObligations.openingPriorityRequired
      : [];
    const outputContract = firstDraftCard.generationObligations?.outputContract || {};
    const firstDraftCall = observedCalls.find((call) => call.nodeId === "tr-v2.first_draft") || null;
    const draftCheckCall = observedCalls.find((call) => call.nodeId === "tr-v2.draft_check") || null;
    const finisherCall = observedCalls.find((call) => call.nodeId === "tr-v2.finisher") || null;
    const chain = extractChain(runMainChain.body);
    const firstDraftPromptText = JSON.stringify(firstDraftCall?.messages || []);
    const weatherObligationPattern = /雨雪雾|积水|路面湿滑/u;
    const cityContextObligationPattern = /本市早晚高峰车流|电动车较多|临水路段|道路临时管控|提前观察/u;
    const titleInstructionPattern = /标题候选池/u;
    const openingPriorityPattern = /下面这些是已经命中的当天情况|正文开头第一句先顺着点出来|开头先顺带点一下/u;
    const result = {
      generatedAt,
      request: requestConfig,
      timing: {
        weatherApiElapsedMs,
        prepareElapsedMs,
        runMainChainElapsedMs,
        totalElapsedMs: Date.now() - totalStarted
      },
      location: weatherResolution.location,
      regionContext: weatherResolution.regionContext,
      weatherApi: weatherResolution.weatherApi,
      cityContext: weatherResolution.cityContext,
      api: {
        baseUrl,
        prepare: {
          statusCode: prepare.statusCode,
          status: prepare.body?.status || null,
          responseContextIdPresent: Boolean(responseContextId)
        },
        runMainChain: {
          statusCode: runMainChain.statusCode
        }
      },
      pack: {
        contextFactMode: "optional",
        weatherFactAdmitted: firstDraftCard.admittedFacts?.admittedFacts?.some((fact) => fact.factType === "school_safety.weather.current_condition") === true,
        cityContextFactAdmitted: firstDraftCard.admittedFacts?.admittedFacts?.some((fact) => fact.factType === "school_safety.place_context.city_profile") === true,
        weatherRuleMatched: Array.isArray(runtimePlan.conditionalObligationEvaluation?.matchedRuleIds)
          && runtimePlan.conditionalObligationEvaluation.matchedRuleIds.some(isTypedWeatherRuleId),
        cityContextRuleMatched: Array.isArray(runtimePlan.conditionalObligationEvaluation?.matchedRuleIds)
          && runtimePlan.conditionalObligationEvaluation.matchedRuleIds.some(isTypedCityRuleId),
        weatherRequiredPointPresent: requiredPointIds.some(isTypedWeatherPointId),
        cityContextRequiredPointPresent: requiredPointIds.some(isTypedCityPointId),
        firstDraftPromptContainsWeatherObligation: weatherObligationPattern.test(firstDraftPromptText),
        firstDraftPromptContainsCityContextObligation: cityContextObligationPattern.test(firstDraftPromptText),
        firstDraftPromptContainsTitleInstruction: titleInstructionPattern.test(firstDraftPromptText),
        firstDraftPromptContainsOpeningPriorityInstruction: openingPriorityPattern.test(firstDraftPromptText),
        openingPriorityPointIds: openingPriorityRequired.map((point) => point.pointId).filter(Boolean),
        titleExample: outputContract.titleExample || null,
        titleExamples: Array.isArray(outputContract.titleExamples) ? outputContract.titleExamples : []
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
        finisher: finisherCall ? {
          requestSummary: finisherCall.requestSummary,
          routeMeta: finisherCall.routeMeta
        } : null
      },
      prompts: {
        firstDraftMessages: firstDraftCall?.messages || [],
        draftCheckMessages: draftCheckCall?.messages || []
      },
      chain,
      outputs: {
        firstDraftTitle: chain.firstDraft?.title || null,
        firstDraftText: getDraftText(chain.firstDraft),
        finalDraftTitle: chain.finalDraft?.title || null,
        finalDraftText: getDraftText(chain.finalDraft)
      }
    };

    ensureDir(OUT_JSON);
    fs.writeFileSync(OUT_JSON, `${JSON.stringify(result, null, 2)}\n`);
    fs.writeFileSync(OUT_REPORT, `${renderReport(result)}\n`);

    process.stdout.write([
      `[weather-api-real] city=${result.location.cityName} condition=${result.weatherApi.condition} signals=${JSON.stringify(result.weatherApi.signals)}`,
      `[weather-api-real] cityContextSignals=${JSON.stringify(result.cityContext?.signals || [])}`,
      `[weather-api-real] prepare=${result.api.prepare.status} weatherRuleMatched=${result.pack.weatherRuleMatched} weatherPoint=${result.pack.weatherRequiredPointPresent}`,
      `[weather-api-real] draftCheck=${result.chain.draftCheckStatus || "null"} finalAllowed=${result.chain.finalGuardrailAllowed}`,
      `[weather-api-real] json=${OUT_JSON}`,
      `[weather-api-real] report=${OUT_REPORT}`
    ].join("\n") + "\n");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`[weather-api-real] failed: ${error.stack || error.message || String(error)}\n`);
    process.exitCode = 1;
  });
}

module.exports = {
  main,
  resolveWeatherFactAdmissionSnapshot
};
