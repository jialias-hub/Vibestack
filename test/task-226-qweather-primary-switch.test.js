"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");

const { createSchoolWeatherFactProvider } = require("../packs/school-safety/providers/school-weather-fact-provider");
const { createTimeFactNetworkVerifier } = require("../modules/tr/time-fact-network-verifier");
const { runCheckSchoolWeatherProvider } = require("../scripts/check-school-weather-provider");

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
    now: overrides.now || (() => "2026-04-13T10:00:00+08:00")
  });
}

function baseRegion() {
  return {
    countryCode: "CN",
    provinceCode: "330000",
    cityCode: "330100",
    districtCode: "330110"
  };
}

function createWeatherNowFact() {
  const source = readFixture("time-fact-network-acceptance-source.json");
  return {
    timeFact: source.timeFacts.find((item) => item.timeFactId === "tf_accept_weather_now_20250615"),
    sourceRegistryMap: createSourceRegistryMap(source.sourceRegistry)
  };
}

function createWarningFact() {
  const source = readFixture("time-fact-network-acceptance-source.json");
  return {
    timeFact: source.timeFacts.find((item) => item.timeFactId === "tf_accept_warning_promote_20260405"),
    sourceRegistryMap: createSourceRegistryMap(source.sourceRegistry)
  };
}

function createQWeatherProvider(transport, env = {}) {
  return createSchoolWeatherFactProvider({
    providerId: "qweather",
    enabled: true,
    authType: "query_api_key",
    authEnvNames: ["QWEATHER_TOKEN", "QWEATHER_API_KEY"],
    apiHostEnv: "QWEATHER_API_HOST",
    geoApiHostEnv: "QWEATHER_GEOAPI_HOST",
    timeoutMs: 5000,
    providerOrder: ["primary_api", "page_fallback"],
    endpointTemplates: {
      weatherNow: "https://devapi.qweather.com/v7/weather/now?location={{locationId}}&key={{apiKey}}",
      warningStatus: "https://devapi.qweather.com/v7/warning/now?location={{locationId}}&key={{apiKey}}",
      geoLookup: "https://geoapi.qweather.com/v2/city/lookup?location={{locationQuery}}&adm={{adm}}&range={{range}}&number={{number}}&lang={{lang}}&key={{apiKey}}"
    },
    providers: {
      primary_api: {
        providerId: "qweather",
        enabled: true,
        authType: "query_api_key",
        authEnvNames: ["QWEATHER_TOKEN", "QWEATHER_API_KEY"],
        timeoutMs: 5000,
        endpointTemplates: {
          weatherNow: "https://devapi.qweather.com/v7/weather/now?location={{locationId}}&key={{apiKey}}",
          warningStatus: "https://devapi.qweather.com/v7/warning/now?location={{locationId}}&key={{apiKey}}",
          geoLookup: "https://geoapi.qweather.com/v2/city/lookup?location={{locationQuery}}&adm={{adm}}&range={{range}}&number={{number}}&lang={{lang}}&key={{apiKey}}"
        },
        geoStrategy: {
          enabled: true,
          defaultNumber: 1,
          defaultRange: "cn",
          lang: "zh"
        }
      }
    },
    regionBindings: {
      "330110": {
        locationCode: "330110",
        label: "杭州市余杭区",
        regionLabel: "余杭区",
        cityLabel: "杭州市",
        provinceLabel: "浙江省",
        countryLabel: "中国",
        geoLookup: {
          locationQuery: "余杭",
          adm: "杭州",
          range: "cn",
          number: 1,
          lang: "zh"
        }
      }
    }
  }, {
    transport,
    env
  });
}

test("task_226 QWeather weather_now 成功时应作为 api_primary 返回", async () => {
  const provider = createQWeatherProvider(async ({ url }) => {
    if (url.includes("geoapi.qweather.com")) {
      return {
        ok: true,
        status: 200,
        body: JSON.stringify({
          code: "200",
          location: [
            {
              id: "101210113",
              name: "余杭",
              adm2: "杭州",
              adm1: "浙江",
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
        code: "200",
        now: {
          text: "多云",
          temp: "27",
          humidity: "74",
          windDir: "东风",
          windScale: "2级"
        }
      })
    };
  }, {
    QWEATHER_TOKEN: "real-qweather-token"
  });

  const result = await provider.resolveWeatherNow({
    region: baseRegion(),
    regionLabel: "杭州市余杭区",
    requestTime: "2026-04-13T10:00:00+08:00",
    timeFact: {}
  });

  assert.equal(result.sourceMode, "api_primary");
  assert.equal(result.sourceState, "verified");
  assert.equal(result.reasonCode, "matched_structured_weather_now");
  assert.equal(result.value.condition, "多云");
  assert.equal(result.value.sourceProvider, "qweather");
});

test("task_226 QWeather warning_status 成功时应作为 api_primary 返回", async () => {
  const provider = createQWeatherProvider(async ({ url }) => {
    if (url.includes("geoapi.qweather.com")) {
      return {
        ok: true,
        status: 200,
        body: JSON.stringify({
          code: "200",
          location: [
            {
              id: "101210113",
              name: "余杭",
              adm2: "杭州",
              adm1: "浙江",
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
        code: "200",
        warning: [
          {
            title: "余杭区暴雨黄色预警",
            type: "暴雨",
            level: "黄色",
            status: "active",
            text: "余杭区气象台已发布暴雨黄色预警。",
            sender: "余杭区气象台"
          }
        ]
      })
    };
  }, {
    QWEATHER_TOKEN: "real-qweather-token"
  });

  const result = await provider.resolveWarningStatus({
    region: baseRegion(),
    regionLabel: "杭州市余杭区",
    requestTime: "2026-04-13T10:00:00+08:00",
    timeFact: {}
  });

  assert.equal(result.sourceMode, "api_primary");
  assert.equal(result.sourceState, "verified");
  assert.equal(result.reasonCode, "matched_structured_warning_status");
  assert.equal(result.value.warningType, "暴雨");
  assert.equal(result.value.warningLevel, "黄色");
});

test("task_226 Geo 解析成功时应返回标准化 location", async () => {
  const provider = createQWeatherProvider(async () => ({
    ok: true,
    status: 200,
    body: JSON.stringify({
      code: "200",
      location: [
        {
          id: "101210113",
          name: "余杭",
          adm2: "杭州",
          adm1: "浙江",
          country: "中国",
          lat: "30.27",
          lon: "119.98"
        }
      ]
    })
  }), {
    QWEATHER_TOKEN: "real-qweather-token"
  });

  const result = await provider.resolveGeoLocation({
    region: baseRegion(),
    regionLabel: "杭州市余杭区"
  });

  assert.equal(result.sourceState, "verified");
  assert.equal(result.reasonCode, "geo_lookup_success");
  assert.equal(result.value.locationId, "101210113");
  assert.equal(result.value.regionLabel, "余杭");
  assert.equal(result.providerAudit.geoStatus, "geo_resolved");
});

test("task_226 QWeather 主源失败时应退到 page_fallback，而不是冒充主源成功", async () => {
  const { timeFact, sourceRegistryMap } = createWeatherNowFact();
  const provider = createQWeatherProvider(async ({ url }) => {
    if (url.includes("geoapi.qweather.com")) {
      return {
        ok: true,
        status: 200,
        body: JSON.stringify({
          code: "200",
          location: [
            {
              id: "101210113",
              name: "余杭",
              adm2: "杭州",
              adm1: "浙江",
              country: "中国"
            }
          ]
        })
      };
    }

    return {
      ok: false,
      status: 502,
      body: ""
    };
  }, {
    QWEATHER_TOKEN: "real-qweather-token"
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
    requestTime: "2026-04-13T10:00:00+08:00",
    region: baseRegion()
  });

  assert.equal(result.sourceMode, "page_fallback");
  assert.equal(result.failureCategory, "fallback_used");
  assert.equal(result.providerAttempt.failureCategory, "provider_request_failed");
});

test("task_226 token 缺失时应给出明确 config_missing 诊断", async () => {
  const { timeFact, sourceRegistryMap } = createWarningFact();
  const provider = createQWeatherProvider(async () => {
    throw new Error("should_not_request_when_token_missing");
  }, {});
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
    requestTime: "2026-04-13T10:00:00+08:00",
    region: baseRegion()
  });

  assert.equal(result.sourceMode, "unavailable");
  assert.equal(result.failureCategory, "config_missing");
  assert.equal(result.providerAttempt.reasonCode, "api_key_missing");
});

test("task_226 健康探针输出应脱敏，不泄露 token", async () => {
  const originalFetch = global.fetch;
  const originalToken = process.env.QWEATHER_TOKEN;
  const originalApiHost = process.env.OPEN_METEO_API_HOST;
  const originalGeoHost = process.env.OPEN_METEO_GEOAPI_HOST;

  global.fetch = async (url) => {
    const target = String(url);
    if (target.includes("geocoding-api.open-meteo.com")) {
      return {
        ok: true,
        status: 200,
        async text() {
          return JSON.stringify({
            results: [
              {
                id: 101210113,
                name: "余杭",
                admin2: "杭州",
                admin1: "浙江",
                country: "中国",
                latitude: 30.27,
                longitude: 120.29
              }
            ]
          });
        }
      };
    }

    return {
      ok: true,
      status: 200,
      async text() {
        return JSON.stringify({
          current: {
            temperature_2m: 25,
            relative_humidity_2m: 55,
            weather_code: 1,
            wind_speed_10m: 10,
            wind_direction_10m: 100
          },
          hourly: {
            time: ["2026-04-13T12:00"],
            temperature_2m: [25],
            relative_humidity_2m: [55],
            weather_code: [1],
            wind_speed_10m: [10],
            wind_direction_10m: [100]
          }
        });
      }
    };
  };
  process.env.QWEATHER_TOKEN = "super-secret-token";
  process.env.OPEN_METEO_API_HOST = "https://api.open-meteo.com";
  process.env.OPEN_METEO_GEOAPI_HOST = "https://geocoding-api.open-meteo.com";

  try {
    const result = await runCheckSchoolWeatherProvider({
      districtCode: "330110"
    });
    const rendered = JSON.stringify(result);

    assert.equal(result.geo.reasonCode, "geo_lookup_success");
    assert.equal(result.weatherNow.reasonCode, "matched_structured_weather_now");
    assert.equal(result.warningStatus.reasonCode, "endpoint_unavailable");
    assert.ok(!rendered.includes("super-secret-token"));
    assert.ok(rendered.includes("key=***") || !rendered.includes("key="));
  } finally {
    global.fetch = originalFetch;
    if (originalToken === undefined) {
      delete process.env.QWEATHER_TOKEN;
    } else {
      process.env.QWEATHER_TOKEN = originalToken;
    }
    if (originalApiHost === undefined) {
      delete process.env.OPEN_METEO_API_HOST;
    } else {
      process.env.OPEN_METEO_API_HOST = originalApiHost;
    }
    if (originalGeoHost === undefined) {
      delete process.env.OPEN_METEO_GEOAPI_HOST;
    } else {
      process.env.OPEN_METEO_GEOAPI_HOST = originalGeoHost;
    }
  }
});
