"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");

const { loadPackProfile } = require("../modules/tr/loaders");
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

function createVerifier(overrides = {}) {
  return createTimeFactNetworkVerifier({
    weatherFactProvider: overrides.weatherFactProvider || null,
    transport: overrides.transport,
    now: overrides.now || (() => "2026-04-13T12:00:00+08:00")
  });
}

function createOpenMeteoProvider(transport, extraConfig = {}, env = {}) {
  const packProfile = loadPackProfile(projectRoot);
  return createSchoolWeatherFactProvider({
    ...packProfile.weatherFactProvider,
    ...extraConfig
  }, {
    transport,
    env
  });
}

test("task_228 Open-Meteo 主源成功时应返回 api_primary / verified", async () => {
  const provider = createOpenMeteoProvider(async () => ({
    ok: true,
    status: 200,
    body: JSON.stringify({
      current: {
        temperature_2m: 28,
        relative_humidity_2m: 71,
        weather_code: 2,
        wind_speed_10m: 14,
        wind_direction_10m: 135
      },
      hourly: {
        time: ["2026-04-13T12:00", "2026-04-13T13:00", "2026-04-13T14:00"],
        temperature_2m: [28, 29, 29],
        relative_humidity_2m: [71, 68, 66],
        weather_code: [2, 2, 1],
        wind_speed_10m: [14, 16, 18],
        wind_direction_10m: [135, 145, 150]
      }
    })
  }));

  const result = await provider.resolveWeatherNow({
    region: baseRegion(),
    regionLabel: "杭州市余杭区",
    requestTime: "2026-04-13T12:00:00+08:00",
    timeFact: {}
  });

  assert.equal(result.sourceMode, "api_primary");
  assert.equal(result.sourceState, "verified");
  assert.equal(result.reasonCode, "matched_structured_weather_now");
  assert.equal(result.value.sourceProvider, "open_meteo");
  assert.equal(result.value.condition, "多云");
  assert.equal(result.value.hourlyPreview.length, 3);
});

test("task_228 Open-Meteo 无 key 模式应可直接成功", async () => {
  const provider = createOpenMeteoProvider(async () => ({
    ok: true,
    status: 200,
    body: JSON.stringify({
      current: {
        temperature_2m: 24,
        relative_humidity_2m: 60,
        weather_code: 0,
        wind_speed_10m: 8,
        wind_direction_10m: 90
      }
    })
  }), {}, {});

  const result = await provider.resolveWeatherNow({
    region: baseRegion(),
    regionLabel: "杭州市余杭区",
    requestTime: "2026-04-13T12:00:00+08:00",
    timeFact: {}
  });

  assert.equal(result.sourceState, "verified");
  assert.equal(result.providerAudit.apiKeyEnv || null, null);
  assert.equal(result.value.sourceProvider, "open_meteo");
});

test("task_228 geo/经纬度映射成功时应返回 bound_coordinates 或 geoapi_lookup", async () => {
  const provider = createOpenMeteoProvider(async () => ({
    ok: true,
    status: 200,
    body: JSON.stringify({
      current: {
        temperature_2m: 24,
        relative_humidity_2m: 60,
        weather_code: 0,
        wind_speed_10m: 8,
        wind_direction_10m: 90
      }
    })
  }));

  const result = await provider.resolveGeoLocation({
    region: baseRegion(),
    regionLabel: "杭州市余杭区"
  });

  assert.equal(result.sourceState, "verified");
  assert.ok(["district_binding", "geoapi_lookup", "bound_coordinates"].includes(result.value.locationResolution));
  assert.equal(typeof result.value.latitude, "number");
  assert.equal(typeof result.value.longitude, "number");
  assert.ok(["bound_coordinates_used", "geo_resolved"].includes(result.providerAudit.geoStatus));
});

test("task_228 主源失败时应回退 page_fallback", async () => {
  const { timeFact, sourceRegistryMap } = createWeatherNowFact();
  const provider = createOpenMeteoProvider(async () => ({
    ok: false,
    status: 503,
    body: ""
  }));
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
    requestTime: "2026-04-13T12:00:00+08:00",
    region: baseRegion()
  });

  assert.equal(result.sourceMode, "page_fallback");
  assert.equal(result.failureCategory, "fallback_used");
  assert.equal(result.providerAttempt.failureCategory, "provider_request_failed");
});

test("task_228 探针输出应无认证依赖且仍保持脱敏", async () => {
  const originalFetch = global.fetch;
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
                admin1: "浙江",
                admin2: "杭州",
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
  process.env.OPEN_METEO_API_HOST = "https://api.open-meteo.com";
  process.env.OPEN_METEO_GEOAPI_HOST = "https://geocoding-api.open-meteo.com";

  try {
    const result = await runCheckSchoolWeatherProvider({
      districtCode: "330110"
    });
    const rendered = JSON.stringify(result);

    assert.equal(result.config.authRequired, false);
    assert.equal(result.config.authConfigured, true);
    assert.equal(result.weatherNow.reasonCode, "matched_structured_weather_now");
    assert.equal(result.hourly.available, true);
    assert.ok(!rendered.includes("QWEATHER"));
    assert.ok(!rendered.includes("token="));
    assert.ok(!rendered.includes("key="));
  } finally {
    global.fetch = originalFetch;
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
