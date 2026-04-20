"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { createTimeFactNetworkVerifier } = require("../modules/tr/time-fact-network-verifier");
const { createSchoolWeatherFactProvider } = require("../packs/school-safety/providers/school-weather-fact-provider");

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
    now: overrides.now || (() => "2026-04-12T09:00:00+08:00")
  });
}

function createWeatherNowFact() {
  const source = readFixture("time-fact-network-acceptance-source.json");
  return {
    timeFact: source.timeFacts.find((item) => item.timeFactId === "tf_accept_weather_now_20250615"),
    sourceRegistryMap: createSourceRegistryMap(source.sourceRegistry)
  };
}

function baseRegion() {
  return {
    countryCode: "CN",
    provinceCode: "330000",
    cityCode: "330100",
    districtCode: "330110"
  };
}

test("task_220 配置缺失时应归因为 config_missing，而不是笼统 unavailable", async () => {
  const { timeFact, sourceRegistryMap } = createWeatherNowFact();
  const provider = createSchoolWeatherFactProvider({
    providerId: "qweather",
    enabled: true,
    apiKeyEnv: "QWEATHER_API_KEY",
    endpointTemplates: {
      weatherNow: "https://devapi.qweather.com/v7/weather/now?location={{locationId}}&key={{apiKey}}"
    },
    regionBindings: {
      "330110": {
        locationId: "330110",
        label: "杭州市余杭区",
        regionLabel: "余杭区"
      }
    }
  }, {
    env: {},
    transport: async () => {
      throw new Error("should_not_request_when_api_key_missing");
    }
  });
  const verifier = createVerifier({
    weatherFactProvider: provider,
    transport: async () => ({
      ok: false,
      status: 503,
      body: ""
    })
  });

  const result = await verifier.verifyTimeFact({
    timeFact,
    sourceRegistryMap,
    requestTime: "2026-04-12T09:00:00+08:00",
    region: baseRegion()
  });

  assert.equal(result.sourceMode, "unavailable");
  assert.equal(result.failureCategory, "config_missing");
  assert.equal(result.providerAttempt.failureCategory, "config_missing");
  assert.equal(result.providerAttempt.reasonCode, "api_key_missing");
  assert.match(result.providerAttempt.providerAudit.sourceUrl || "", /^\s*$/);
});

test("task_220 地区无法解析时应归因为 location_unresolved", async () => {
  const { timeFact, sourceRegistryMap } = createWeatherNowFact();
  const provider = createSchoolWeatherFactProvider({
    providerId: "qweather",
    enabled: true,
    apiKeyEnv: "QWEATHER_API_KEY",
    endpointTemplates: {
      weatherNow: "https://devapi.qweather.com/v7/weather/now?location={{locationId}}&key={{apiKey}}"
    },
    regionBindings: {}
  }, {
    env: {
      QWEATHER_API_KEY: "demo-key"
    }
  });
  const verifier = createVerifier({
    weatherFactProvider: provider,
    transport: async () => ({
      ok: false,
      status: 503,
      body: ""
    })
  });

  const result = await verifier.verifyTimeFact({
    timeFact,
    sourceRegistryMap,
    requestTime: "2026-04-12T09:00:00+08:00",
    region: baseRegion()
  });

  assert.equal(result.sourceMode, "unavailable");
  assert.equal(result.failureCategory, "location_unresolved");
  assert.equal(result.providerAttempt.reasonCode, "location_unresolved");
  assert.equal(result.providerAttempt.providerAudit.locationState, "location_unresolved");
});

test("task_220 主源超时时应标记 provider_timeout，并真实触发 fallback", async () => {
  const { timeFact, sourceRegistryMap } = createWeatherNowFact();
  const provider = createSchoolWeatherFactProvider({
    providerId: "qweather",
    enabled: true,
    apiKeyEnv: "QWEATHER_API_KEY",
    timeoutMs: 2000,
    endpointTemplates: {
      weatherNow: "https://devapi.qweather.com/v7/weather/now?location={{locationId}}&key={{apiKey}}"
    },
    regionBindings: {
      "330110": {
        locationId: "330110",
        label: "杭州市余杭区",
        regionLabel: "余杭区"
      }
    }
  }, {
    env: {
      QWEATHER_API_KEY: "real-key"
    },
    transport: async () => {
      const error = new Error("timeout");
      error.name = "AbortError";
      throw error;
    }
  });
  const verifier = createVerifier({
    weatherFactProvider: provider,
    transport: async () => ({
      ok: true,
      status: 200,
      body: "余杭区当日天气态势：阴有大到暴雨；今天白天最高气温30度；今天平均相对湿度85%；偏南风3-4级阵风5级。"
    })
  });

  const result = await verifier.verifyTimeFact({
    timeFact,
    sourceRegistryMap,
    requestTime: "2026-04-12T09:00:00+08:00",
    region: baseRegion()
  });

  assert.equal(result.sourceMode, "page_fallback");
  assert.equal(result.sourceState, "fallback");
  assert.equal(result.failureCategory, "fallback_used");
  assert.equal(result.providerAttempt.failureCategory, "provider_timeout");
  assert.equal(result.fallbackAttempt.used, true);
  assert.equal(result.fallbackAttempt.reasonCode, "matched_official_weather_now");
});

test("task_220 主源成功时应输出 api_primary 且审计字段不泄露密钥", async () => {
  const { timeFact, sourceRegistryMap } = createWeatherNowFact();
  const provider = createSchoolWeatherFactProvider({
    providerId: "qweather",
    enabled: true,
    apiKeyEnv: "QWEATHER_API_KEY",
    timeoutMs: 3000,
    endpointTemplates: {
      weatherNow: "https://devapi.qweather.com/v7/weather/now?location={{locationId}}&key={{apiKey}}"
    },
    regionBindings: {
      "330110": {
        locationId: "330110",
        label: "杭州市余杭区",
        regionLabel: "余杭区"
      }
    }
  }, {
    env: {
      QWEATHER_API_KEY: "real-secret-key"
    },
    transport: async () => ({
      ok: true,
      status: 200,
      body: JSON.stringify({
        now: {
          text: "雷阵雨",
          temp: 28,
          humidity: 88,
          windDir: "东南风",
          windScale: "3级"
        }
      })
    })
  });
  const verifier = createVerifier({
    weatherFactProvider: provider,
    transport: async () => {
      throw new Error("fallback_should_not_run");
    }
  });

  const result = await verifier.verifyTimeFact({
    timeFact,
    sourceRegistryMap,
    requestTime: "2026-04-12T09:00:00+08:00",
    region: baseRegion()
  });

  assert.equal(result.sourceMode, "api_primary");
  assert.equal(result.sourceState, "verified");
  assert.equal(result.reasonCode, "matched_structured_weather_now");
  assert.equal(result.value.condition, "雷阵雨");
  assert.equal(result.providerAttempt.providerAudit.timeoutMs, 3000);
  assert.ok(result.providerAttempt.sourceUrl.includes("key=***"));
  assert.ok(!result.providerAttempt.sourceUrl.includes("real-secret-key"));
});

test("task_220 主源请求失败但 fallback 成功时应保留 provider_request_failed 归因", async () => {
  const { timeFact, sourceRegistryMap } = createWeatherNowFact();
  const provider = createSchoolWeatherFactProvider({
    providerId: "qweather",
    enabled: true,
    apiKeyEnv: "QWEATHER_API_KEY",
    endpointTemplates: {
      weatherNow: "https://devapi.qweather.com/v7/weather/now?location={{locationId}}&key={{apiKey}}"
    },
    regionBindings: {
      "330110": {
        locationId: "330110",
        label: "杭州市余杭区",
        regionLabel: "余杭区"
      }
    }
  }, {
    env: {
      QWEATHER_API_KEY: "demo-key"
    },
    transport: async () => ({
      ok: false,
      status: 502,
      body: ""
    })
  });
  const verifier = createVerifier({
    weatherFactProvider: provider,
    transport: async () => ({
      ok: true,
      status: 200,
      body: "余杭区当日天气态势：阴有大到暴雨；今天白天最高气温30度；今天平均相对湿度85%；偏南风3-4级阵风5级。"
    })
  });

  const result = await verifier.verifyTimeFact({
    timeFact,
    sourceRegistryMap,
    requestTime: "2026-04-12T09:00:00+08:00",
    region: baseRegion()
  });

  assert.equal(result.sourceMode, "page_fallback");
  assert.equal(result.failureCategory, "fallback_used");
  assert.equal(result.providerAttempt.failureCategory, "provider_request_failed");
  assert.equal(result.providerAttempt.providerAudit.httpStatus, 502);
});

test("task_220 主源与 fallback 都失败时应保留明确失败分类且不打挂主链", async () => {
  const { timeFact, sourceRegistryMap } = createWeatherNowFact();
  const provider = createSchoolWeatherFactProvider({
    providerId: "qweather",
    enabled: true,
    apiKeyEnv: "QWEATHER_API_KEY",
    endpointTemplates: {
      weatherNow: "https://devapi.qweather.com/v7/weather/now?location={{locationId}}&key={{apiKey}}"
    },
    regionBindings: {
      "330110": {
        locationId: "330110",
        label: "杭州市余杭区",
        regionLabel: "余杭区"
      }
    }
  }, {
    env: {
      QWEATHER_API_KEY: "demo-key"
    },
    transport: async () => ({
      ok: true,
      status: 200,
      body: "not-json-body"
    })
  });
  const verifier = createVerifier({
    weatherFactProvider: provider,
    transport: async () => ({
      ok: false,
      status: 503,
      body: ""
    })
  });

  const result = await verifier.verifyTimeFact({
    timeFact,
    sourceRegistryMap,
    requestTime: "2026-04-12T09:00:00+08:00",
    region: baseRegion()
  });

  assert.equal(result.sourceMode, "unavailable");
  assert.equal(result.sourceState, "unavailable");
  assert.equal(result.failureCategory, "response_invalid");
  assert.equal(result.providerAttempt.failureCategory, "response_invalid");
  assert.equal(result.fallbackAttempt.used, false);
  assert.equal(result.fallbackAttempt.reasonCode, "official_page_no_match");
  assert.equal(result.reasonCode, "response_invalid");
});
