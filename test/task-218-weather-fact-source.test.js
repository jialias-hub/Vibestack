const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { loadPackProfile, loadRuleLibrary, loadFactSource, loadDynamicFactPack } = require("../modules/tr/loaders");
const { createTimeFactNetworkVerifier } = require("../modules/tr/time-fact-network-verifier");
const { createSchoolWeatherFactProvider } = require("../packs/school-safety/providers/school-weather-fact-provider");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");
const { createSessionStore } = require("../modules/tr/session-store");
const { prepareSession } = require("../modules/tr/orchestrator");

const projectRoot = path.resolve(__dirname, "..");
const fixtureRoot = path.join(projectRoot, "test", "fixtures");

function readFixture(name) {
  return JSON.parse(fs.readFileSync(path.join(fixtureRoot, name), "utf8"));
}

function createSourceRegistryMap(sourceRegistry = []) {
  return new Map(sourceRegistry.map((item) => [item.sourceId, item]));
}

function createVerifier(overrides = {}) {
  return createTimeFactNetworkVerifier({
    weatherFactProvider: overrides.weatherFactProvider || null,
    transport: overrides.transport,
    now: overrides.now
  });
}

test("task_218 packProfile 应声明结构化天气事实 provider", () => {
  const packProfile = loadPackProfile(projectRoot);

  assert.ok(packProfile.weatherFactProvider);
  assert.equal(packProfile.weatherFactProvider.providerId, "open_meteo");
  assert.deepEqual(packProfile.weatherFactProvider.authEnvNames, []);
  assert.ok(packProfile.weatherFactProvider.regionBindings["330110"]);
  assert.ok(packProfile.weatherFactProvider.regionBindings["330113"]);
});

test("task_218 weather_now 主源成功时应返回 api_primary / verified，并透传结构化值", async () => {
  const timeFactSource = readFixture("time-fact-network-acceptance-source.json");
  const timeFact = timeFactSource.timeFacts.find((item) => item.timeFactId === "tf_accept_weather_now_20250615");
  const provider = createSchoolWeatherFactProvider({
    providerId: "qweather",
    enabled: true
  }, {
    transport: async () => {
      throw new Error("structured_primary_should_short_circuit");
    }
  });
  provider.resolveWeatherNow = async () => ({
    sourceMode: "api_primary",
    sourceState: "verified",
    performed: true,
    checkedAt: "2026-04-12T09:00:00+08:00",
    sourceUrl: "https://api.example.invalid/weather/now",
    matched: true,
    reasonCode: "matched_structured_weather_now",
    observedStatus: "active",
    observedEffectiveFrom: timeFact.effectiveFrom || null,
    observedEffectiveTo: timeFact.effectiveTo || null,
    value: {
      label: "余杭区当日天气态势",
      condition: "阴有大到暴雨",
      temperatureHigh: 30,
      humidityAverage: 85,
      wind: "偏南风3-4级阵风5级",
      shortText: "今天阴有大到暴雨，今天白天最高气温30度，今天平均相对湿度85%。",
      sourceProvider: "qweather"
    }
  });
  const verifier = createVerifier({
    weatherFactProvider: provider
  });

  const result = await verifier.verifyTimeFact({
    timeFact,
    sourceRegistryMap: createSourceRegistryMap(timeFactSource.sourceRegistry),
    requestTime: "2026-04-12T09:00:00+08:00",
    region: {
      countryCode: "CN",
      provinceCode: "330000",
      cityCode: "330100",
      districtCode: "330110"
    }
  });

  assert.equal(result.performed, true);
  assert.equal(result.matched, true);
  assert.equal(result.sourceMode, "api_primary");
  assert.equal(result.sourceState, "verified");
  assert.equal(result.reasonCode, "matched_structured_weather_now");
  assert.equal(result.value.condition, "阴有大到暴雨");
  assert.equal(result.value.sourceProvider, "qweather");
});

test("task_218 warning_status 主源成功时应返回 api_primary / verified，并透传结构化值", async () => {
  const timeFactSource = readFixture("time-fact-network-acceptance-source.json");
  const timeFact = timeFactSource.timeFacts.find((item) => item.timeFactId === "tf_accept_warning_promote_20260405");
  const provider = createSchoolWeatherFactProvider({
    providerId: "qweather",
    enabled: true
  }, {
    transport: async () => {
      throw new Error("structured_primary_should_short_circuit");
    }
  });
  provider.resolveWarningStatus = async () => ({
    sourceMode: "api_primary",
    sourceState: "verified",
    performed: true,
    checkedAt: "2026-04-12T09:00:00+08:00",
    sourceUrl: "https://api.example.invalid/warning/now",
    matched: true,
    reasonCode: "matched_structured_warning_status",
    observedStatus: "active",
    observedEffectiveFrom: timeFact.effectiveFrom || null,
    observedEffectiveTo: timeFact.effectiveTo || null,
    value: {
      label: "余杭区暴雨预警",
      warningType: "暴雨",
      warningLevel: "红色",
      status: "issued",
      issuer: "余杭区气象台",
      shortText: "余杭区已发布暴雨红色预警。",
      sourceProvider: "qweather"
    }
  });
  const verifier = createVerifier({
    weatherFactProvider: provider
  });

  const result = await verifier.verifyTimeFact({
    timeFact,
    sourceRegistryMap: createSourceRegistryMap(timeFactSource.sourceRegistry),
    requestTime: "2026-04-12T09:00:00+08:00",
    region: {
      countryCode: "CN",
      provinceCode: "330000",
      cityCode: "330100",
      districtCode: "330110"
    }
  });

  assert.equal(result.performed, true);
  assert.equal(result.matched, true);
  assert.equal(result.sourceMode, "api_primary");
  assert.equal(result.sourceState, "verified");
  assert.equal(result.reasonCode, "matched_structured_warning_status");
  assert.equal(result.value.warningType, "暴雨");
  assert.equal(result.value.sourceProvider, "qweather");
});

test("task_218 weather_now 主源失败时应安全回退网页抓取 fallback", async () => {
  const timeFactSource = readFixture("time-fact-network-acceptance-source.json");
  const timeFact = timeFactSource.timeFacts.find((item) => item.timeFactId === "tf_accept_weather_now_20250615");
  const verifier = createVerifier({
    weatherFactProvider: {
      resolveWeatherNow: async () => ({
        sourceMode: "unavailable",
        sourceState: "unavailable",
        performed: false,
        reasonCode: "location_unresolved"
      })
    },
    transport: async () => ({
      ok: true,
      status: 200,
      body: "余杭区当日天气态势：阴有大到暴雨；今天白天最高气温30度；今天平均相对湿度85%；偏南风3-4级阵风5级。"
    })
  });

  const result = await verifier.verifyTimeFact({
    timeFact,
    sourceRegistryMap: createSourceRegistryMap(timeFactSource.sourceRegistry),
    requestTime: "2026-04-12T09:00:00+08:00",
    region: {
      countryCode: "CN",
      provinceCode: "330000",
      cityCode: "330100",
      districtCode: "330110"
    }
  });

  assert.equal(result.performed, true);
  assert.equal(result.matched, true);
  assert.equal(result.sourceMode, "page_fallback");
  assert.equal(result.sourceState, "fallback");
  assert.equal(result.reasonCode, "matched_official_weather_now");
});

test("task_218 weather_now 主源和 fallback 都失败时应安全降级", async () => {
  const timeFactSource = readFixture("time-fact-network-acceptance-source.json");
  const timeFact = timeFactSource.timeFacts.find((item) => item.timeFactId === "tf_accept_weather_now_20250615");
  const verifier = createVerifier({
    weatherFactProvider: {
      resolveWeatherNow: async () => ({
        sourceMode: "unavailable",
        sourceState: "unavailable",
        performed: false,
        reasonCode: "location_unresolved"
      })
    },
    transport: async () => ({
      ok: false,
      status: 503,
      body: ""
    })
  });

  const result = await verifier.verifyTimeFact({
    timeFact,
    sourceRegistryMap: createSourceRegistryMap(timeFactSource.sourceRegistry),
    requestTime: "2026-04-12T09:00:00+08:00",
    region: {
      countryCode: "CN",
      provinceCode: "330000",
      cityCode: "330100",
      districtCode: "330110"
    }
  });

  assert.equal(result.matched, false);
  assert.equal(result.sourceMode, "unavailable");
  assert.equal(result.sourceState, "unavailable");
  assert.ok([
    "location_unresolved",
    "network_fetch_failed",
    "official_page_no_match",
    "response_invalid"
  ].includes(result.reasonCode));
});

test("task_218 prepareSession 应把结构化天气值写回 timeFacts 与 handoff", async () => {
  const packProfile = loadPackProfile(projectRoot);
  assert.ok(packProfile.weatherFactProvider);

  const timeFactSource = readFixture("time-fact-network-acceptance-source.json");
  const request = JSON.parse(fs.readFileSync(path.join(projectRoot, "api", "examples", "regression-network-v0", "prepare-weather-now.json"), "utf8"));
  const provider = createSchoolWeatherFactProvider({
    ...packProfile.weatherFactProvider
  }, {
    env: {},
    transport: async ({ url }) => {
      if (url.includes("geocoding-api.open-meteo.com")) {
        return {
          ok: true,
          status: 200,
          body: JSON.stringify({
            results: [
              {
                id: 101210113,
                name: "余杭",
                admin2: "杭州",
                admin1: "浙江",
                country: "中国"
              }
            ]
          })
        };
      }

      return {
        ok: true,
        status: 200,
        body: JSON.stringify({
          current: {
            temperature_2m: 30,
            relative_humidity_2m: 85,
            weather_code: 82,
            wind_speed_10m: 22,
            wind_direction_10m: 180
          },
          hourly: {
            time: ["2026-04-12T09:00", "2026-04-12T10:00"],
            temperature_2m: [30, 29],
            relative_humidity_2m: [85, 83],
            weather_code: [82, 81],
            wind_speed_10m: [22, 18],
            wind_direction_10m: [180, 170]
          }
        })
      };
    }
  });
  const dependencies = {
    ruleLibrary: loadRuleLibrary(projectRoot),
    factSource: loadFactSource(projectRoot),
    timeFactSource,
    dynamicFactPack: loadDynamicFactPack(projectRoot),
    dynamicFactDetector: createDynamicFactDetector(),
    sessionStore: createSessionStore(),
    timeFactNetworkVerifier: createVerifier({
      weatherFactProvider: provider
    })
  };

  const result = await prepareSession(request, dependencies);
  const weatherFact = result.response.timeFacts.find((item) => item.timeFactId === "tf_accept_weather_now_20250615");

  assert.ok(weatherFact);
  assert.equal(weatherFact.networkCheck.sourceMode, "api_primary");
  assert.equal(weatherFact.networkCheck.sourceState, "verified");
  assert.equal(weatherFact.value.condition, "暴雨");
  assert.equal(
    result.response.llmHandoff.dynamic_checked_facts.localRiskAlerts.some((item) => item.factType === "weather_now"),
    true
  );
});
