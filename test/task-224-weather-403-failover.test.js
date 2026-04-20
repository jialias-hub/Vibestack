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

function createChainedProvider(transport) {
  return createSchoolWeatherFactProvider({
    providerId: "qweather",
    enabled: true,
    authType: "query_api_key",
    authEnvNames: ["QWEATHER_TOKEN", "QWEATHER_API_KEY"],
    timeoutMs: 5000,
    providerOrder: ["primary_api", "secondary_api", "page_fallback"],
    providers: {
      primary_api: {
        providerId: "qweather",
        enabled: true,
        authType: "query_api_key",
        authEnvNames: ["QWEATHER_TOKEN", "QWEATHER_API_KEY"],
        timeoutMs: 5000,
        endpointTemplates: {
          weatherNow: "https://devapi.qweather.com/v7/weather/now?location={{locationId}}&key={{apiKey}}",
          warningStatus: "https://devapi.qweather.com/v7/warning/now?location={{locationId}}&key={{apiKey}}"
        },
        geoStrategy: {
          enabled: false
        }
      },
      secondary_api: {
        providerId: "legacy_structured_weather_provider",
        enabled: true,
        authType: "query_api_key",
        authEnvNames: ["SCHOOL_WEATHER_SECONDARY_API_KEY"],
        timeoutMs: 5000,
        endpointTemplates: {
          weatherNow: "https://secondary-weather.example.invalid/v1/weather/now?location={{locationId}}&token={{apiKey}}",
          warningStatus: "https://secondary-weather.example.invalid/v1/warning/now?location={{locationId}}&token={{apiKey}}"
        }
      }
    },
    regionBindings: {
      "330110": {
        locationId: "330110",
        locationCode: "330110",
        label: "杭州市余杭区",
        regionLabel: "余杭区"
      },
      "330113": {
        locationId: "330113",
        locationCode: "330113",
        label: "杭州市临平区",
        regionLabel: "临平区"
      }
    }
  }, {
    env: {
      QWEATHER_TOKEN: "primary-real-key",
      SCHOOL_WEATHER_SECONDARY_API_KEY: "secondary-real-key"
    },
    transport
  });
}

test("task_224 403 + auth_invalid 应被单独归因为 auth_invalid，且不泄露真实 key", async () => {
  const { timeFact, sourceRegistryMap } = createWeatherNowFact();
  const provider = createChainedProvider(async ({ url }) => {
    if (url.includes("devapi.qweather.com")) {
      return {
        ok: false,
        status: 403,
        body: JSON.stringify({
          code: "40101",
          message: "invalid key"
        })
      };
    }

    return {
      ok: false,
      status: 403,
      body: JSON.stringify({
        message: "plan not enabled"
      })
    };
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
  assert.equal(result.providerAttempt.failureCategory, "auth_invalid");
  assert.equal(result.providerAttempt.reasonCode, "auth_invalid");
  assert.equal(result.providerAttempt.providerAudit.httpStatus, 403);
  assert.equal(result.providerAttempt.providerAudit.authType, "query_api_key");
  assert.ok(Array.isArray(result.providerAttempts));
  assert.equal(result.providerAttempts[0].failureCategory, "auth_invalid");
  assert.ok(result.providerAttempt.sourceUrl.includes("key=***"));
  assert.ok(!result.providerAttempt.sourceUrl.includes("primary-real-key"));
});

test("task_224 403 + endpoint_not_allowed 应被单独归因为 endpoint_not_allowed", async () => {
  const { timeFact, sourceRegistryMap } = createWeatherNowFact();
  const provider = createChainedProvider(async ({ url }) => {
    if (url.includes("devapi.qweather.com")) {
      return {
        ok: false,
        status: 403,
        body: JSON.stringify({
          message: "endpoint not allowed for current app"
        })
      };
    }

    return {
      ok: false,
      status: 403,
      body: JSON.stringify({
        message: "endpoint not allowed for current app"
      })
    };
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
  assert.equal(result.providerAttempt.failureCategory, "endpoint_not_allowed");
  assert.equal(result.providerAttempt.reasonCode, "endpoint_not_allowed");
  assert.equal(result.providerAttempt.providerAudit.endpointType, "weather_now");
  assert.equal(result.providerAttempt.providerAudit.endpointPath, "/v7/weather/now");
});

test("task_224 403 primary -> secondary_api success 时应切到第二结构化主源", async () => {
  const { timeFact, sourceRegistryMap } = createWeatherNowFact();
  const provider = createChainedProvider(async ({ url }) => {
    if (url.includes("devapi.qweather.com")) {
      return {
        ok: false,
        status: 403,
        body: JSON.stringify({
          message: "referer forbidden"
        })
      };
    }

    return {
      ok: true,
      status: 200,
      body: JSON.stringify({
        now: {
          text: "阵雨",
          temp: 26,
          humidity: 82,
          windDir: "东风",
          windScale: "2级"
        }
      })
    };
  });
  const verifier = createVerifier({
    weatherFactProvider: provider,
    transport: async () => {
      throw new Error("page_fallback_should_not_run");
    }
  });

  const result = await verifier.verifyTimeFact({
    timeFact,
    sourceRegistryMap,
    requestTime: "2026-04-12T09:00:00+08:00",
    region: baseRegion()
  });

  assert.equal(result.sourceMode, "api_secondary");
  assert.equal(result.sourceState, "verified");
  assert.equal(result.reasonCode, "matched_structured_weather_now");
  assert.equal(result.value.condition, "阵雨");
  assert.equal(result.providerAttempt.failureCategory, "referer_or_ip_forbidden");
  assert.equal(result.providerAttempts.length, 2);
  assert.equal(result.providerAttempts[1].providerAudit.providerRole, "secondary_api");
  assert.equal(result.providerAttempts[1].providerAudit.providerId, "legacy_structured_weather_provider");
});

test("task_224 403 primary -> secondary_api fail -> page_fallback success 时应走受控兜底", async () => {
  const { timeFact, sourceRegistryMap } = createWeatherNowFact();
  const provider = createChainedProvider(async ({ url }) => {
    if (url.includes("devapi.qweather.com")) {
      return {
        ok: false,
        status: 403,
        body: JSON.stringify({
          message: "plan not enabled"
        })
      };
    }

    return {
      ok: false,
      status: 403,
      body: JSON.stringify({
        message: "endpoint not allowed for current app"
      })
    };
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
  assert.equal(result.providerAttempt.failureCategory, "forbidden_plan_scope");
  assert.equal(result.providerAttempts.length, 2);
  assert.equal(result.providerAttempts[1].failureCategory, "endpoint_not_allowed");
  assert.equal(result.fallbackAttempt.used, true);
});

test("task_224 primary / secondary / page_fallback 都失败时应安全降级", async () => {
  const { timeFact, sourceRegistryMap } = createWeatherNowFact();
  const provider = createChainedProvider(async ({ url }) => {
    if (url.includes("devapi.qweather.com")) {
      return {
        ok: false,
        status: 403,
        body: JSON.stringify({
          message: "quota exceeded"
        })
      };
    }

    return {
      ok: false,
      status: 403,
      body: JSON.stringify({
        message: "invalid key"
      })
    };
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
  assert.ok(Array.isArray(result.providerAttempts));
  assert.equal(result.providerAttempts.length, 2);
  assert.equal(result.providerAttempts[0].failureCategory, "quota_blocked");
  assert.equal(result.providerAttempts[1].failureCategory, "auth_invalid");
  assert.equal(result.fallbackAttempt.used, false);
  assert.ok([
    "quota_blocked",
    "auth_invalid",
    "network_fetch_failed",
    "verification_skipped",
    "provider_request_failed"
  ].includes(result.reasonCode));
});
