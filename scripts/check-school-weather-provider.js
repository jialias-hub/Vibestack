"use strict";

const path = require("node:path");
const { loadPackProfile } = require("../modules/tr/loaders");
const { createSchoolWeatherFactProvider } = require("../packs/school-safety-v2/providers/school-weather-fact-provider");

const PROJECT_ROOT = path.resolve(__dirname, "..");

function parseArgs(argv = []) {
  const options = {
    districtCode: "330110",
    cityCode: null,
    provinceCode: null,
    districtName: null,
    cityName: null,
    provinceName: null,
    countryCode: "CN",
    json: false
  };

  for (const arg of argv) {
    if (arg === "--json") {
      options.json = true;
      continue;
    }
    if (arg.startsWith("--district=")) {
      options.districtCode = arg.split("=")[1] || options.districtCode;
      continue;
    }
    if (arg.startsWith("--district-name=")) {
      options.districtName = arg.split("=")[1] || null;
      continue;
    }
    if (arg.startsWith("--city=")) {
      options.cityCode = arg.split("=")[1] || null;
      continue;
    }
    if (arg.startsWith("--city-name=")) {
      options.cityName = arg.split("=")[1] || null;
      continue;
    }
    if (arg.startsWith("--province=")) {
      options.provinceCode = arg.split("=")[1] || null;
      continue;
    }
    if (arg.startsWith("--province-name=")) {
      options.provinceName = arg.split("=")[1] || null;
    }
  }

  return options;
}

function buildRegion({ districtCode, cityCode, provinceCode, countryCode }) {
  const normalizedDistrict = districtCode || null;
  const normalizedCity = cityCode || (normalizedDistrict ? `${normalizedDistrict.slice(0, 4)}00` : null);
  const normalizedProvince = provinceCode || (normalizedDistrict ? `${normalizedDistrict.slice(0, 2)}0000` : null);

  return {
    countryCode: countryCode || "CN",
    provinceCode: normalizedProvince,
    cityCode: normalizedCity,
    districtCode: normalizedDistrict
  };
}

function buildRegionContext(options = {}) {
  const region = buildRegion(options);
  return compactObject({
    ...region,
    provinceName: options.provinceName || null,
    cityName: options.cityName || null,
    districtName: options.districtName || null,
    regionLabel: options.districtName || options.cityName || options.provinceName || null
  });
}

function compactObject(value) {
  return Object.fromEntries(
    Object.entries(value || {}).filter(([, item]) => item !== null && item !== undefined && item !== "")
  );
}

function summarizeProbeResult(result = {}) {
  return compactObject({
    sourceMode: result.sourceMode || null,
    sourceState: result.sourceState || null,
    reasonCode: result.reasonCode || null,
    failureCategory: result.failureCategory || null,
    sourceUrl: result.sourceUrl || null,
    providerAudit: result.providerAudit || null,
    value: result.value || null
  });
}

function summarizeHourlyProbe(result = {}) {
  const preview = Array.isArray(result?.value?.hourlyPreview) ? result.value.hourlyPreview : [];
  return compactObject({
    available: preview.length > 0,
    sampleCount: preview.length,
    firstSample: preview[0] || null
  });
}

async function runCheckSchoolWeatherProvider(options = {}) {
  const packProfile = loadPackProfile(PROJECT_ROOT);
  const providerConfig = packProfile.weatherFactProvider || null;

  if (!providerConfig) {
    return {
      checkedAt: new Date().toISOString(),
      status: "provider_missing",
      config: {
        providerConfigured: false
      }
    };
  }

  const provider = createSchoolWeatherFactProvider(providerConfig, {
    env: process.env
  });
  const regionContext = buildRegionContext(options);
  const region = buildRegion(options);
  const regionBinding = providerConfig.regionBindings?.[region.districtCode]
    || providerConfig.regionBindings?.[region.cityCode]
    || providerConfig.defaultLocation
    || null;
  const primaryProvider = providerConfig.providers?.primary_api || {};
  const secondaryProvider = providerConfig.providers?.secondary_api || {};

  const configSummary = {
    providerConfigured: true,
    providerId: providerConfig.providerId || "open_meteo",
    authEnvNames: providerConfig.authEnvNames || [providerConfig.apiKeyEnv || null].filter(Boolean),
    authConfigured: providerConfig.authType === "none"
      ? true
      : (providerConfig.authEnvNames || [providerConfig.apiKeyEnv || null].filter(Boolean))
        .some((envName) => typeof process.env[envName] === "string" && process.env[envName].trim()),
    authRequired: providerConfig.authType !== "none",
    apiHostConfigured: providerConfig.apiHostEnv
      ? Boolean((process.env[providerConfig.apiHostEnv] || "").trim())
      : true,
    geoApiHostConfigured: providerConfig.geoApiHostEnv
      ? Boolean((process.env[providerConfig.geoApiHostEnv] || "").trim())
      : true,
    timeoutMs: providerConfig.timeoutMs || null,
    primaryProviderId: primaryProvider.providerId || null,
    secondaryProviderId: secondaryProvider.providerId || null,
    secondaryEnabled: secondaryProvider.enabled !== false
  };

  const geo = typeof provider.resolveGeoLocation === "function"
    ? await provider.resolveGeoLocation({
      region,
      regionLabel: regionContext.regionLabel || regionBinding?.label || regionBinding?.regionLabel || null
    })
    : null;
  const weatherNow = await provider.resolveWeatherNow({
    region,
    regionLabel: regionContext.regionLabel || regionBinding?.label || regionBinding?.regionLabel || null,
    requestTime: new Date().toISOString(),
    timeFact: {}
  });
  const warningStatus = await provider.resolveWarningStatus({
    region,
    regionLabel: regionContext.regionLabel || regionBinding?.label || regionBinding?.regionLabel || null,
    requestTime: new Date().toISOString(),
    timeFact: {}
  });

  return {
    checkedAt: new Date().toISOString(),
    status: "ok",
    region,
    regionContext,
    config: configSummary,
    geo: summarizeProbeResult(geo),
    weatherNow: summarizeProbeResult(weatherNow),
    hourly: summarizeHourlyProbe(weatherNow),
    warningStatus: summarizeProbeResult(warningStatus)
  };
}

function renderHumanReadable(result) {
  return [
    `checkedAt: ${result.checkedAt}`,
    `provider: ${result.config?.providerId || "unknown"}`,
    `authConfigured: ${result.config?.authConfigured ? "yes" : "no"}`,
    `primaryProvider: ${result.config?.primaryProviderId || "none"}`,
    `secondaryEnabled: ${result.config?.secondaryEnabled ? "yes" : "no"}`,
    `geo: ${result.geo?.reasonCode || "n/a"} (${result.geo?.sourceState || "unknown"})`,
    `weatherNow: ${result.weatherNow?.reasonCode || "n/a"} (${result.weatherNow?.sourceState || "unknown"})`,
    `hourly: ${result.hourly?.available ? "available" : "missing"}`,
    `warningStatus: ${result.warningStatus?.reasonCode || "n/a"} (${result.warningStatus?.sourceState || "unknown"})`
  ].join("\n");
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const result = await runCheckSchoolWeatherProvider(options);
  if (options.json) {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }

  process.stdout.write(`${renderHumanReadable(result)}\n`);
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`${error.stack || error.message}\n`);
    process.exitCode = 1;
  });
}

module.exports = {
  runCheckSchoolWeatherProvider
};
