"use strict";

function compactObject(value) {
  const entries = Object.entries(value || {}).filter(([, item]) => {
    if (item === null || item === undefined) {
      return false;
    }
    if (Array.isArray(item)) {
      return item.length > 0;
    }
    if (typeof item === "string") {
      return item.length > 0;
    }
    if (typeof item === "object") {
      return Object.keys(item).length > 0;
    }
    return true;
  });

  return Object.fromEntries(entries);
}

function createDefaultTransport(fetchImpl) {
  return async function transport({ url, timeoutMs = 5000 }) {
    if (typeof fetchImpl !== "function") {
      throw new Error("fetch_unavailable");
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetchImpl(url, {
        method: "GET",
        redirect: "follow",
        signal: controller.signal,
        headers: {
          "User-Agent": "tad-os-runtime/0.1"
        }
      });

      return {
        ok: response.ok,
        status: response.status,
        body: await response.text()
      };
    } catch (error) {
      if (error?.name === "AbortError") {
        const timeoutError = new Error("provider_timeout");
        timeoutError.code = "provider_timeout";
        throw timeoutError;
      }

      throw error;
    } finally {
      clearTimeout(timer);
    }
  };
}

function tryParseJson(body) {
  if (body && typeof body === "object" && !Array.isArray(body)) {
    return body;
  }
  if (typeof body !== "string") {
    return null;
  }

  const text = body.trim();
  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch (_error) {
    return null;
  }
}

function pickFirstString(values) {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }
  return null;
}

function uniqueStringList(values = []) {
  return Array.from(new Set(
    (Array.isArray(values) ? values : [])
      .map((value) => (typeof value === "string" ? value.trim() : ""))
      .filter(Boolean)
  ));
}

function stripChineseAdministrativeSuffix(value) {
  let current = typeof value === "string" ? value.trim() : "";
  if (!current) {
    return "";
  }

  const suffixPattern = /(特别行政区|自治区|自治州|自治县|自治旗|地区|新区|省|市|区|县|盟|旗)$/u;
  while (suffixPattern.test(current)) {
    current = current.replace(suffixPattern, "").trim();
  }
  return current;
}

function buildGeoLookupCandidates(baseLocation = {}) {
  const exactQueries = [
    baseLocation.geoLookup?.locationQuery,
    baseLocation.locationQuery,
    baseLocation.regionLabel,
    baseLocation.label,
    baseLocation.cityLabel,
    baseLocation.provinceLabel
  ];
  const looseQueries = [
    baseLocation.cityLabel,
    baseLocation.label,
    baseLocation.regionLabel,
    baseLocation.provinceLabel,
    baseLocation.regionLabel
  ];

  const queryCandidates = uniqueStringList([
    ...exactQueries,
    ...looseQueries.map((item) => stripChineseAdministrativeSuffix(item))
  ]);

  return {
    queryCandidates,
    adm: pickFirstString([
      baseLocation.geoLookup?.adm,
      baseLocation.cityLabel,
      stripChineseAdministrativeSuffix(baseLocation.cityLabel),
      baseLocation.provinceLabel
    ]),
    range: pickFirstString([
      baseLocation.geoLookup?.range
    ]),
    number: pickFirstString([
      String(baseLocation.geoLookup?.number || "")
    ]),
    lang: pickFirstString([
      baseLocation.geoLookup?.lang
    ])
  };
}

function pickFirstEnvValue(env, envNames = []) {
  for (const envName of envNames) {
    if (!envName) {
      continue;
    }
    const value = env?.[envName];
    if (typeof value === "string" && value.trim()) {
      return {
        envName,
        value: value.trim()
      };
    }
  }

  return {
    envName: envNames[0] || null,
    value: ""
  };
}

function sanitizeUrl(rawUrl) {
  if (!rawUrl) {
    return null;
  }

  try {
    const parsed = new URL(rawUrl);

    for (const key of ["key", "apikey", "apiKey", "token", "access_token"]) {
      if (parsed.searchParams.has(key)) {
        parsed.searchParams.set(key, "***");
      }
    }

    return parsed.toString();
  } catch (_error) {
    return String(rawUrl).replace(/([?&](?:key|apikey|apiKey|token|access_token)=)[^&]*/g, "$1***");
  }
}

function safeLowerText(value) {
  return String(value || "").trim().toLowerCase();
}

function isQWeatherSuccessCode(code) {
  return String(code || "") === "200";
}

function classifyQWeatherApiCode(code, endpointType) {
  const normalized = String(code || "").trim();

  if (!normalized || normalized === "200") {
    return null;
  }

  if (normalized === "401") {
    return {
      failureCategory: "auth_invalid",
      reasonCode: "auth_invalid"
    };
  }

  if (normalized === "402") {
    return {
      failureCategory: "quota_blocked",
      reasonCode: "quota_blocked"
    };
  }

  if (normalized === "403") {
    return {
      failureCategory: endpointType === "geo_lookup" ? "location_unresolved" : "forbidden_plan_scope",
      reasonCode: endpointType === "geo_lookup" ? "location_unresolved" : "forbidden_plan_scope"
    };
  }

  if (normalized === "404") {
    return {
      failureCategory: endpointType === "geo_lookup" ? "location_unresolved" : "endpoint_not_allowed",
      reasonCode: endpointType === "geo_lookup" ? "location_unresolved" : "endpoint_not_allowed"
    };
  }

  if (normalized === "429") {
    return {
      failureCategory: "quota_blocked",
      reasonCode: "quota_blocked"
    };
  }

  return {
    failureCategory: endpointType === "geo_lookup" ? "location_unresolved" : "provider_request_failed",
    reasonCode: endpointType === "geo_lookup" ? "location_unresolved" : "provider_request_failed"
  };
}

function buildErrorSignalText(responseBody) {
  const json = tryParseJson(responseBody);
  const values = [];

  if (typeof responseBody === "string") {
    values.push(responseBody);
  }
  if (json && typeof json === "object") {
    values.push(
      json.code,
      json.message,
      json.error,
      json.error?.message,
      json.status,
      json.reason,
      json.msg,
      json.note
    );
  }

  return values
    .map((item) => safeLowerText(item))
    .filter(Boolean)
    .join(" ");
}

function includesAnyPattern(text, patterns) {
  return patterns.some((pattern) => text.includes(pattern));
}

function classifyHttpFailure(response, endpointType) {
  const status = Number(response?.status);
  const signalText = buildErrorSignalText(response?.body);

  if (status === 401) {
    return {
      failureCategory: "auth_invalid",
      reasonCode: "auth_invalid"
    };
  }

  if (status === 429) {
    return {
      failureCategory: "quota_blocked",
      reasonCode: "quota_blocked"
    };
  }

  if (status === 403) {
    if (includesAnyPattern(signalText, [
      "invalid key",
      "invalid token",
      "invalid apikey",
      "api key is invalid",
      "authentication failed",
      "auth failed",
      "signature error",
      "signature invalid",
      "unauthorized",
      "credential"
    ])) {
      return {
        failureCategory: "auth_invalid",
        reasonCode: "auth_invalid"
      };
    }

    if (includesAnyPattern(signalText, [
      "quota",
      "rate limit",
      "too many requests",
      "exceeded",
      "余额不足",
      "额度",
      "次数用尽"
    ])) {
      return {
        failureCategory: "quota_blocked",
        reasonCode: "quota_blocked"
      };
    }

    if (includesAnyPattern(signalText, [
      "referer",
      "ip forbidden",
      "ip not allowed",
      "ip whitelist",
      "white list",
      "whitelist",
      "来源限制"
    ])) {
      return {
        failureCategory: "referer_or_ip_forbidden",
        reasonCode: "referer_or_ip_forbidden"
      };
    }

    if (includesAnyPattern(signalText, [
      "endpoint",
      "api path",
      "not allowed on this endpoint",
      "unsupported api",
      "unsupported endpoint",
      "method not allowed",
      "接口未开通",
      "接口不可用"
    ])) {
      return {
        failureCategory: "endpoint_not_allowed",
        reasonCode: "endpoint_not_allowed"
      };
    }

    if (includesAnyPattern(signalText, [
      "plan",
      "subscription",
      "product not enabled",
      "feature not enabled",
      "套餐",
      "当前版本",
      "当前方案",
      "升级套餐"
    ])) {
      return {
        failureCategory: "forbidden_plan_scope",
        reasonCode: "forbidden_plan_scope"
      };
    }

    return {
      failureCategory: "provider_request_failed",
      reasonCode: "forbidden_unknown"
    };
  }

  if (status === 404 || status === 405) {
    return {
      failureCategory: "endpoint_not_allowed",
      reasonCode: "endpoint_not_allowed"
    };
  }

  return {
    failureCategory: "provider_request_failed",
    reasonCode: "provider_request_failed"
  };
}

function toPositiveInteger(value, fallbackValue) {
  const normalized = Number(value);
  return Number.isInteger(normalized) && normalized > 0 ? normalized : fallbackValue;
}

function buildLocationParamSummary(location) {
  return compactObject({
    locationId: location?.locationId || location?.locationCode || null,
    regionCode: location?.regionCode || null,
    locationResolution: location?.locationResolution || null,
    latitude: location?.latitude || location?.lat || null,
    longitude: location?.longitude || location?.lon || null,
    geoQuery: location?.geoQuery || null,
    geoAdm: location?.geoAdm || null
  });
}

function normalizeProviderEntries(providerConfig = {}) {
  function resolveAuthEnvNames(entry = null) {
    if (entry && Array.isArray(entry.authEnvNames)) {
      return entry.authEnvNames;
    }
    if (Array.isArray(providerConfig.authEnvNames)) {
      return providerConfig.authEnvNames;
    }
    return [entry?.apiKeyEnv || providerConfig.apiKeyEnv || "QWEATHER_TOKEN", "QWEATHER_API_KEY"];
  }

  if (providerConfig.providers && typeof providerConfig.providers === "object") {
    const providerOrder = Array.isArray(providerConfig.providerOrder) && providerConfig.providerOrder.length > 0
      ? providerConfig.providerOrder
      : Object.keys(providerConfig.providers);

    return providerOrder
      .map((providerKey) => {
        const entry = providerConfig.providers[providerKey];
        if (!entry || typeof entry !== "object") {
          return null;
        }

        return {
          providerRole: providerKey,
          providerId: entry.providerId || providerKey,
          enabled: entry.enabled !== false,
          authType: entry.authType || providerConfig.authType || "query_api_key",
          authEnvNames: resolveAuthEnvNames(entry),
          timeoutMs: toPositiveInteger(entry.timeoutMs, toPositiveInteger(providerConfig.timeoutMs, 5000)),
          endpointTemplates: entry.endpointTemplates || providerConfig.endpointTemplates || {},
          regionBindings: entry.regionBindings || providerConfig.regionBindings || {},
          defaultLocation: entry.defaultLocation || providerConfig.defaultLocation || null,
          geoStrategy: entry.geoStrategy || providerConfig.geoStrategy || {},
          apiHostEnv: entry.apiHostEnv || providerConfig.apiHostEnv || null,
          geoApiHostEnv: entry.geoApiHostEnv || providerConfig.geoApiHostEnv || null
        };
      })
      .filter(Boolean);
  }

  return [{
    providerRole: "primary_api",
    providerId: providerConfig.providerId || "qweather",
    enabled: providerConfig.enabled !== false,
    authType: providerConfig.authType || "query_api_key",
    authEnvNames: resolveAuthEnvNames(),
    timeoutMs: toPositiveInteger(providerConfig.timeoutMs, 5000),
    endpointTemplates: providerConfig.endpointTemplates || {},
    regionBindings: providerConfig.regionBindings || {},
    defaultLocation: providerConfig.defaultLocation || null,
    geoStrategy: providerConfig.geoStrategy || {},
    apiHostEnv: providerConfig.apiHostEnv || null,
    geoApiHostEnv: providerConfig.geoApiHostEnv || null
  }];
}

function resolveRegionLocation(region, providerConfig = {}) {
  const bindings = providerConfig.regionBindings || {};
  const lookupOrder = [
    { code: region?.districtCode, source: "district_binding" },
    { code: region?.cityCode, source: "city_binding" },
    { code: region?.provinceCode, source: "province_binding" },
    { code: region?.countryCode, source: "country_binding" }
  ].filter((item) => item.code);

  for (const item of lookupOrder) {
    if (bindings[item.code]) {
      return {
        regionCode: item.code,
        locationResolution: item.source,
        ...bindings[item.code]
      };
    }
  }

  return null;
}

function buildTargetRegionSeed(region = {}, regionLabel = null) {
  const districtName = pickFirstString([region.districtName]);
  const cityName = pickFirstString([region.cityName]);
  const provinceName = pickFirstString([region.provinceName]);
  const normalizedRegionLabel = pickFirstString([regionLabel, districtName, cityName, provinceName]);
  const locationQuery = pickFirstString([
    districtName,
    cityName,
    normalizedRegionLabel,
    provinceName
  ]);

  if (!locationQuery) {
    return null;
  }

  return compactObject({
    regionCode: region.districtCode || region.cityCode || region.provinceCode || region.countryCode || null,
    regionLabel: normalizedRegionLabel,
    label: normalizedRegionLabel,
    cityLabel: cityName || null,
    provinceLabel: provinceName || null,
    countryLabel: pickFirstString([region.countryName, region.countryCode === "CN" ? "中国" : null]),
    locationResolution: "target_region_seed",
    geoLookup: compactObject({
      locationQuery,
      adm: pickFirstString([cityName, provinceName]),
      number: 1,
      lang: "zh"
    })
  });
}

function buildRequestUrl(template, params = {}) {
  if (!template) {
    return null;
  }

  return String(template).replace(/\{\{([^}]+)\}\}/g, (_, key) => {
    const trimmed = String(key || "").trim();
    const value = params[trimmed];
    return value === null || value === undefined ? "" : encodeURIComponent(String(value));
  });
}

function applyHostOverride(template, hostOverride) {
  if (!template || !hostOverride) {
    return template;
  }

  try {
    const parsedTemplate = new URL(template);
    const parsedHost = new URL(hostOverride);
    parsedTemplate.protocol = parsedHost.protocol;
    parsedTemplate.host = parsedHost.host;
    return parsedTemplate.toString();
  } catch (_error) {
    return template;
  }
}

function normalizeWeatherNowPayload(payload, context = {}) {
  if (context.sourceProvider === "open_meteo") {
    const location = context.location || {};
    const current = payload?.current || payload?.current_weather || {};
    const hourly = payload?.hourly || {};
    const weatherCode = Number.isFinite(Number(
      current.weather_code
      ?? current.weathercode
      ?? hourly.weather_code?.[0]
      ?? hourly.weathercode?.[0]
    ))
      ? Number(
        current.weather_code
        ?? current.weathercode
        ?? hourly.weather_code?.[0]
        ?? hourly.weathercode?.[0]
      )
      : null;
    const condition = pickFirstString([
      describeOpenMeteoWeatherCode(weatherCode),
      payload?.condition
    ]);
    const temperatureHigh = Number.isFinite(Number(
      current.temperature_2m
      ?? current.temperature
      ?? current.temp
      ?? hourly.temperature_2m?.[0]
      ?? hourly.temperature?.[0]
    ))
      ? Number(
        current.temperature_2m
        ?? current.temperature
        ?? current.temp
        ?? hourly.temperature_2m?.[0]
        ?? hourly.temperature?.[0]
      )
      : null;
    const humidityAverage = Number.isFinite(Number(
      current.relative_humidity_2m
      ?? current.relativehumidity_2m
      ?? hourly.relative_humidity_2m?.[0]
      ?? hourly.relativehumidity_2m?.[0]
    ))
      ? Number(
        current.relative_humidity_2m
        ?? current.relativehumidity_2m
        ?? hourly.relative_humidity_2m?.[0]
        ?? hourly.relativehumidity_2m?.[0]
      )
      : null;
    const windSpeed = Number.isFinite(Number(
      current.wind_speed_10m
      ?? current.windspeed_10m
      ?? current.windspeed
      ?? hourly.wind_speed_10m?.[0]
      ?? hourly.windspeed_10m?.[0]
    ))
      ? Number(
        current.wind_speed_10m
        ?? current.windspeed_10m
        ?? current.windspeed
        ?? hourly.wind_speed_10m?.[0]
        ?? hourly.windspeed_10m?.[0]
      )
      : null;
    const windDirection = Number.isFinite(Number(
      current.wind_direction_10m
      ?? current.winddirection_10m
      ?? current.winddirection
      ?? hourly.wind_direction_10m?.[0]
      ?? hourly.winddirection_10m?.[0]
    ))
      ? Number(
        current.wind_direction_10m
        ?? current.winddirection_10m
        ?? current.winddirection
        ?? hourly.wind_direction_10m?.[0]
        ?? hourly.winddirection_10m?.[0]
      )
      : null;
    const precipitation = readOpenMeteoWeatherValue(current, hourly, "precipitation");
    const rain = readOpenMeteoWeatherValue(current, hourly, "rain");
    const showers = readOpenMeteoWeatherValue(current, hourly, "showers");
    const wetSummary = buildOpenMeteoWetSummary({
      precipitation,
      rain,
      showers
    });
    const wind = buildOpenMeteoWindText(windDirection, windSpeed);
    const signals = classifyOpenMeteoSignals({
      weatherCode,
      precipitation,
      rain,
      showers
    });
    const phenomena = uniqueStringList([
      condition,
      wetSummary
    ]);
    const hourlyPreview = buildOpenMeteoHourlyPreview(hourly);

    return compactObject({
      label: pickFirstString([
        payload?.label,
        location?.regionLabel ? `${location.regionLabel}当前天气` : null,
        location?.label ? `${location.label}当前天气` : null,
        "当前天气"
      ]),
      condition,
      temperatureHigh,
      humidityAverage,
      wind,
      phenomena,
      signals,
      precipitation,
      rain,
      showers,
      trend: payload?.trend || null,
      shortText: pickFirstString([
        payload?.shortText,
        buildOpenMeteoShortText({ condition, temperatureHigh, humidityAverage, wind, wetSummary }),
        condition ? `当前天气为${condition}` : null
      ]),
      regionScope: pickFirstString([
        location?.regionCode ? String(location.regionCode) : null,
        location?.locationId ? String(location.locationId) : null,
        location?.regionLabel,
        location?.label,
        context.regionLabel
      ]),
      hourlyPreview,
      sourceProvider: "open_meteo"
    });
  }

  const now = payload?.now || payload?.data?.now || payload?.current || payload?.result?.now || payload || {};
  const location = payload?.location || payload?.data?.location || context.location || {};
  const condition = pickFirstString([
    now.text,
    now.condition,
    now.weather,
    payload.text,
    payload.condition
  ]);
  const temperatureHigh = Number.isFinite(Number(now.temp ?? now.temperature ?? now.tempMax ?? payload.temperatureHigh))
    ? Number(now.temp ?? now.temperature ?? now.tempMax ?? payload.temperatureHigh)
    : null;
  const humidityAverage = Number.isFinite(Number(now.humidity ?? now.humidityAverage ?? payload.humidityAverage))
    ? Number(now.humidity ?? now.humidityAverage ?? payload.humidityAverage)
    : null;
  const wind = pickFirstString([
    now.windDir && now.windScale ? `${now.windDir}${now.windScale}` : null,
    now.windScale ? `风力${now.windScale}` : null,
    now.wind,
    payload.wind
  ]);
  const phenomena = Array.isArray(payload?.phenomena)
    ? payload.phenomena.filter(Boolean)
    : (condition ? [condition] : []);

  return compactObject({
    label: pickFirstString([
      payload?.label,
      now.text,
      location?.name ? `${location.name}当日天气态势` : null,
      "当日天气态势"
    ]),
    condition,
    temperatureHigh,
    humidityAverage,
    wind,
    phenomena,
    trend: payload?.trend || now.trend || null,
    shortText: pickFirstString([
      payload?.shortText,
      now.summary,
      condition ? `当前天气为${condition}` : null
    ]),
    regionScope: pickFirstString([
      location?.regionCode ? String(location.regionCode) : null,
      location?.locationId ? String(location.locationId) : null,
      location?.name,
      context.regionLabel
    ]),
    sourceProvider: context.sourceProvider || "qweather"
  });
}

function normalizeWarningStatusPayload(payload, context = {}) {
  const warning = payload?.warning?.[0]
    || payload?.data?.warning?.[0]
    || payload?.alerts?.[0]
    || payload?.warning
    || payload?.data?.warning
    || payload
    || {};
  const warningLevel = pickFirstString([
    warning.level,
    warning.warningLevel,
    warning.severity,
    warning.color
  ]);
  const warningType = pickFirstString([
    warning.type,
    warning.warningType,
    warning.category
  ]);
  const status = pickFirstString([
    warning.status,
    payload?.status,
    warning.state
  ]) || "issued";
  const issuer = pickFirstString([
    warning.publishtimeIssuer,
    warning.issuer,
    warning.publisher,
    payload?.issuer
  ]);

  return compactObject({
    label: pickFirstString([
      warning.title,
      warning.label,
      warningType ? `${warningType}${warningLevel || ""}预警` : null,
      "预警"
    ]),
    warningType,
    warningLevel,
    status,
    issuer,
    shortText: pickFirstString([
      warning.text,
      payload?.shortText,
      warningType ? `${issuer || "气象部门"}已发布${warningType}${warningLevel || ""}预警` : null
    ]),
    regionScope: context.regionLabel || null,
    sourceProvider: context.sourceProvider || "qweather"
  });
}

function normalizeGeoPayload(payload, fallbackLocation = {}) {
  if (Array.isArray(payload?.results)) {
    const location = payload.results[0];
    if (!location || typeof location !== "object") {
      return null;
    }

    return compactObject({
      locationId: pickFirstString([
        location.id ? String(location.id) : null,
        fallbackLocation.locationId,
        fallbackLocation.locationCode
      ]),
      locationCode: pickFirstString([
        location.postcode ? String(location.postcode) : null,
        fallbackLocation.locationCode
      ]),
      label: pickFirstString([
        [location.country, location.admin1, location.admin2, location.name].filter(Boolean).join(" "),
        location.name,
        fallbackLocation.label
      ]),
      regionLabel: pickFirstString([location.name, location.admin2, fallbackLocation.regionLabel]),
      cityLabel: pickFirstString([location.admin2, fallbackLocation.cityLabel]),
      provinceLabel: pickFirstString([location.admin1, fallbackLocation.provinceLabel]),
      countryLabel: pickFirstString([location.country, fallbackLocation.countryLabel]),
      latitude: Number.isFinite(Number(location.latitude)) ? Number(location.latitude) : null,
      longitude: Number.isFinite(Number(location.longitude)) ? Number(location.longitude) : null,
      locationResolution: "geoapi_lookup"
    });
  }

  const location = Array.isArray(payload?.location) ? payload.location[0] : null;
  if (!location || typeof location !== "object") {
    return null;
  }

  return compactObject({
    locationId: pickFirstString([location.id, location.fxLinkId, fallbackLocation.locationId]),
    locationCode: pickFirstString([location.adm2, location.adm1, fallbackLocation.locationCode]),
    label: pickFirstString([
      [location.country, location.adm1, location.adm2, location.name].filter(Boolean).join(" "),
      location.name,
      fallbackLocation.label
    ]),
    regionLabel: pickFirstString([location.name, location.adm2, fallbackLocation.regionLabel]),
    cityLabel: pickFirstString([location.adm2, location.adm1, fallbackLocation.cityLabel]),
    provinceLabel: pickFirstString([location.adm1, fallbackLocation.provinceLabel]),
    countryLabel: pickFirstString([location.country, fallbackLocation.countryLabel]),
    lat: pickFirstString([location.lat]),
    lon: pickFirstString([location.lon]),
    locationResolution: "geoapi_lookup"
  });
}

function normalizeGeoMatchLabel(value) {
  return String(value || "")
    .trim()
    .replace(/(特别行政区|自治州|地区|省|市|区|县|盟)/g, "")
    .replace(/\s+/g, "");
}

function classifyGeoLocationMatchTarget(targetLocation = {}, normalizedLocation = {}) {
  const targetDistrict = normalizeGeoMatchLabel(targetLocation.regionLabel);
  const targetCity = normalizeGeoMatchLabel(targetLocation.cityLabel);
  const targetProvince = normalizeGeoMatchLabel(targetLocation.provinceLabel);
  const resolvedLabels = [
    normalizedLocation.label,
    normalizedLocation.regionLabel,
    normalizedLocation.cityLabel,
    normalizedLocation.provinceLabel
  ]
    .map((item) => normalizeGeoMatchLabel(item))
    .filter(Boolean);
  const containsLabel = (label) => !label || resolvedLabels.some((item) => item.includes(label) || label.includes(item));
  const districtMatched = containsLabel(targetDistrict);
  const cityMatched = containsLabel(targetCity);
  const provinceMatched = containsLabel(targetProvince);

  if (targetDistrict && districtMatched && cityMatched && provinceMatched) {
    return {
      matched: true,
      matchLevel: "district_exact"
    };
  }
  if (targetCity && cityMatched && provinceMatched) {
    return {
      matched: true,
      matchLevel: targetDistrict ? "district_city_fallback" : "city_exact"
    };
  }
  if (targetProvince && provinceMatched) {
    return {
      matched: true,
      matchLevel: targetDistrict || targetCity ? "district_province_fallback" : "province_exact"
    };
  }

  return {
    matched: resolvedLabels.length > 0,
    matchLevel: "no_match"
  };
}

function buildProviderAudit(fields = {}) {
  return compactObject({
    providerId: fields.providerId || "weather_provider",
    providerRole: fields.providerRole || null,
    endpointType: fields.endpointType || null,
    endpointPath: fields.endpointPath || null,
    authType: fields.authType || null,
    configState: fields.configState || null,
    locationState: fields.locationState || null,
    resolvedRegionCode: fields.resolvedRegionCode || null,
    resolvedLocationId: fields.resolvedLocationId || null,
    resolvedLocationLabel: fields.resolvedLocationLabel || null,
    locationResolution: fields.locationResolution || null,
    locationParamSummary: fields.locationParamSummary || null,
    timeoutMs: fields.timeoutMs || null,
    requestAttempted: fields.requestAttempted === true,
    httpStatus: fields.httpStatus ?? null,
    sourceUrl: sanitizeUrl(fields.sourceUrl),
    failureCategory: fields.failureCategory || null,
    errorCategory: fields.errorCategory || fields.failureCategory || null,
    apiKeyEnv: fields.apiKeyEnv || null,
    endpointConfigured: fields.endpointConfigured === true,
    geoStatus: fields.geoStatus || null,
    geoReasonCode: fields.geoReasonCode || null,
    geoSourceUrl: sanitizeUrl(fields.geoSourceUrl || null),
    geoResolution: fields.geoResolution || null,
    geoProviderRole: fields.geoProviderRole || null
  });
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

  return codeMap[code] || null;
}

function toFiniteNumber(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function readOpenMeteoWeatherValue(current = {}, hourly = {}, key = "") {
  const currentValue = toFiniteNumber(current?.[key]);
  if (currentValue !== null) {
    return currentValue;
  }
  const hourlyValue = Array.isArray(hourly?.[key]) ? toFiniteNumber(hourly[key][0]) : null;
  return hourlyValue;
}

function buildOpenMeteoWetSummary({ precipitation = null, rain = null, showers = null } = {}) {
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

function classifyOpenMeteoSignals({
  weatherCode,
  precipitation = null,
  rain = null,
  showers = null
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

  return Array.from(signals);
}

function buildOpenMeteoWindText(direction, speed) {
  const directionLabel = Number.isFinite(direction)
    ? `${Math.round(direction)}度`
    : null;
  const speedLabel = Number.isFinite(speed)
    ? `${Math.round(speed)}公里/小时`
    : null;

  if (directionLabel && speedLabel) {
    return `${directionLabel}风，风速约${speedLabel}`;
  }
  if (speedLabel) {
    return `风速约${speedLabel}`;
  }
  return directionLabel;
}

function buildOpenMeteoShortText({ condition, temperatureHigh, humidityAverage, wind, wetSummary = null }) {
  const parts = [];

  if (condition) {
    parts.push(`当前${condition}`);
  }
  if (wetSummary) {
    parts.push(wetSummary);
  }
  if (Number.isFinite(temperatureHigh)) {
    parts.push(`气温约${temperatureHigh}度`);
  }
  if (Number.isFinite(humidityAverage)) {
    parts.push(`相对湿度约${humidityAverage}%`);
  }
  if (wind) {
    parts.push(wind);
  }

  return parts.join("，");
}

function buildOpenMeteoHourlyPreview(hourly = {}) {
  const times = Array.isArray(hourly.time) ? hourly.time : [];
  const temperatures = Array.isArray(hourly.temperature_2m) ? hourly.temperature_2m : [];
  const weatherCodes = Array.isArray(hourly.weather_code) ? hourly.weather_code : [];
  const precipitations = Array.isArray(hourly.precipitation) ? hourly.precipitation : [];
  const rains = Array.isArray(hourly.rain) ? hourly.rain : [];
  const showers = Array.isArray(hourly.showers) ? hourly.showers : [];

  return times.slice(0, 3).map((time, index) => compactObject({
    time,
    temperature: Number.isFinite(Number(temperatures[index])) ? Number(temperatures[index]) : null,
    condition: describeOpenMeteoWeatherCode(Number(weatherCodes[index])),
    precipitation: toFiniteNumber(precipitations[index]),
    rain: toFiniteNumber(rains[index]),
    showers: toFiniteNumber(showers[index])
  })).filter((item) => Object.keys(item).length > 0);
}

function buildUnavailableResult(fields = {}) {
  const failureCategory = fields.failureCategory || "provider_request_failed";
  const providerAudit = buildProviderAudit({
    ...fields.providerAudit,
    failureCategory,
    sourceUrl: fields.sourceUrl || fields.providerAudit?.sourceUrl || null
  });

  return compactObject({
    sourceMode: "unavailable",
    sourceState: "unavailable",
    performed: false,
    reasonCode: fields.reasonCode || failureCategory,
    failureCategory,
    checkedAt: fields.checkedAt || null,
    sourceUrl: sanitizeUrl(fields.sourceUrl || null),
    providerAudit
  });
}

function buildTargetRegion(region = {}) {
  return compactObject({
    countryCode: region.countryCode || "CN",
    provinceCode: region.provinceCode || null,
    cityCode: region.cityCode || null,
    districtCode: region.districtCode || null
  });
}

function doesResolvedRegionMatchTarget(targetRegion, resolvedRegionCode) {
  const normalizedCode = pickFirstString([resolvedRegionCode]);
  if (!normalizedCode) {
    return false;
  }
  if (targetRegion?.districtCode) {
    return normalizedCode === targetRegion.districtCode;
  }
  if (targetRegion?.cityCode) {
    return normalizedCode === targetRegion.cityCode;
  }
  if (targetRegion?.provinceCode) {
    return normalizedCode === targetRegion.provinceCode;
  }
  return false;
}

function buildWeatherFactAdmissionEnvelope(result = {}, context = {}) {
  const providerAudit = result.providerAudit || {};
  const targetRegion = buildTargetRegion(context.region || {});
  const resolvedRegion = compactObject({
    regionCode: providerAudit.resolvedRegionCode || null,
    locationId: providerAudit.resolvedLocationId || null,
    locationLabel: providerAudit.resolvedLocationLabel || null
  });
  const resolutionMode = providerAudit.locationResolution || null;
  const sourceState = result.sourceState || null;
  let admissionState = "admitted";
  let canEnterGeneration = true;

  if (sourceState !== "verified") {
    admissionState = "source_not_verified";
    canEnterGeneration = false;
  } else if (!targetRegion.cityCode && !targetRegion.districtCode) {
    admissionState = "target_region_missing";
    canEnterGeneration = false;
  } else if (resolutionMode === "default_location") {
    admissionState = "default_location_audit_only";
    canEnterGeneration = false;
  } else if (!doesResolvedRegionMatchTarget(targetRegion, providerAudit.resolvedRegionCode)) {
    admissionState = "resolved_target_region_mismatch";
    canEnterGeneration = false;
  }

  return {
    targetRegion,
    resolvedRegion,
    resolutionMode,
    sourceState,
    admissionState,
    canEnterGeneration
  };
}

function attachWeatherFactAdmissionEnvelope(result, endpointType, context = {}) {
  if (endpointType !== "weather_now" || !result || typeof result !== "object") {
    return result;
  }

  const weatherFactAdmissionContract = buildWeatherFactAdmissionEnvelope(result, context);
  const nextValue = (result.value && typeof result.value === "object")
    ? {
        ...result.value,
        factAdmissionEnvelope: weatherFactAdmissionContract
      }
    : result.value;

  return {
    ...result,
    value: nextValue,
    weatherFactAdmissionContract
  };
}

function classifyTransportError(error) {
  if (!error) {
    return {
      failureCategory: "provider_request_failed",
      reasonCode: "provider_request_failed"
    };
  }

  if (error.code === "provider_timeout" || error.message === "provider_timeout") {
    return {
      failureCategory: "provider_timeout",
      reasonCode: "provider_timeout"
    };
  }

  if (error.name === "AbortError") {
    return {
      failureCategory: "provider_timeout",
      reasonCode: "provider_timeout"
    };
  }

  if (error.message === "fetch_unavailable") {
    return {
      failureCategory: "config_missing",
      reasonCode: "fetch_unavailable"
    };
  }

  return {
    failureCategory: "provider_request_failed",
    reasonCode: "provider_request_failed"
  };
}

function shouldUseGeoLookup(providerEntry) {
  const endpointTemplates = providerEntry.endpointTemplates || {};
  const geoStrategy = providerEntry.geoStrategy || {};

  return endpointTemplates.geoLookup && geoStrategy.enabled !== false;
}

function requiresAuth(providerEntry) {
  return providerEntry.authType !== "none";
}

function resolveEndpointTemplate(providerEntry, endpointType, env) {
  const endpointTemplates = providerEntry.endpointTemplates || {};
  const template = endpointType === "weather_now"
    ? endpointTemplates.weatherNow
    : (endpointType === "warning_status" ? endpointTemplates.warningStatus : endpointTemplates.geoLookup);

  if (!template) {
    return null;
  }

  const hostOverride = endpointType === "geo_lookup"
    ? env?.[providerEntry.geoApiHostEnv || ""]
    : env?.[providerEntry.apiHostEnv || ""];

  return applyHostOverride(template, hostOverride);
}

function createSchoolWeatherFactProvider(providerConfig = {}, options = {}) {
  const transport = options.transport || createDefaultTransport(options.fetchImpl || globalThis.fetch);
  const now = typeof options.now === "function" ? options.now : () => new Date().toISOString();
  const env = options.env || process.env;
  const providerEntries = normalizeProviderEntries(providerConfig);
  const providerId = providerConfig.providerId || providerEntries[0]?.providerId || "qweather";

  function buildEndpointPath(url) {
    if (!url) {
      return null;
    }

    try {
      const parsed = new URL(url);
      return parsed.pathname || null;
    } catch (_error) {
      return null;
    }
  }

  async function requestGeoLookup(providerEntry, context = {}, baseLocation = {}, authState = {}) {
    const geoStrategy = providerEntry.geoStrategy || {};
    const template = resolveEndpointTemplate(providerEntry, "geo_lookup", env);

    if (!template || geoStrategy.enabled === false) {
      return {
        ok: false,
        failureCategory: "location_unresolved",
        reasonCode: "location_unresolved",
        providerAudit: buildProviderAudit({
          providerId: providerEntry.providerId,
          providerRole: providerEntry.providerRole,
          endpointType: "geo_lookup",
          authType: providerEntry.authType,
          configState: template ? "geo_disabled" : "geo_endpoint_missing",
          locationState: "location_unresolved",
          resolvedRegionCode: baseLocation.regionCode || null,
          resolvedLocationId: baseLocation.locationId || baseLocation.locationCode || null,
          resolvedLocationLabel: baseLocation.label || baseLocation.regionLabel || null,
          locationResolution: baseLocation.locationResolution || null,
          locationParamSummary: buildLocationParamSummary(baseLocation),
          timeoutMs: providerEntry.timeoutMs,
          apiKeyEnv: authState.envName || null,
          endpointConfigured: Boolean(template),
          geoStatus: template ? "geo_disabled" : "geo_endpoint_missing",
          geoProviderRole: providerEntry.providerRole
        })
      };
    }

    const binding = baseLocation || {};
    const geoLookupCandidates = buildGeoLookupCandidates(binding);
    const locationQueries = uniqueStringList([
      ...geoLookupCandidates.queryCandidates,
      pickFirstString([
        binding.geoLookup?.locationQuery,
        binding.locationQuery,
        binding.regionLabel,
        binding.label
      ])
    ]);
    const adm = pickFirstString([
      geoLookupCandidates.adm,
      binding.geoLookup?.adm,
      binding.cityLabel,
      binding.provinceLabel
    ]);
    const range = pickFirstString([
      geoLookupCandidates.range,
      geoStrategy.defaultRange,
      "cn"
    ]);
    const number = pickFirstString([
      geoLookupCandidates.number,
      String(geoStrategy.defaultNumber || ""),
      "1"
    ]);
    const lang = pickFirstString([
      geoLookupCandidates.lang,
      geoStrategy.lang,
      "zh"
    ]);

    if (locationQueries.length === 0) {
      return {
        ok: false,
        failureCategory: "location_unresolved",
        reasonCode: "location_unresolved",
        providerAudit: buildProviderAudit({
          providerId: providerEntry.providerId,
          providerRole: providerEntry.providerRole,
          endpointType: "geo_lookup",
          authType: providerEntry.authType,
          configState: "geo_query_missing",
          locationState: "location_unresolved",
          resolvedRegionCode: binding.regionCode || null,
          resolvedLocationLabel: binding.label || binding.regionLabel || null,
          locationResolution: binding.locationResolution || null,
          locationParamSummary: buildLocationParamSummary(binding),
          timeoutMs: providerEntry.timeoutMs,
          apiKeyEnv: authState.envName || null,
          endpointConfigured: true,
          geoStatus: "geo_query_missing",
          geoProviderRole: providerEntry.providerRole
        })
      };
    }
    let lastFailureResult = null;

    for (const locationQuery of locationQueries) {
      const url = buildRequestUrl(template, {
        apiKey: authState.value || "",
        locationQuery,
        adm,
        range,
        number,
        lang,
        regionCode: binding.regionCode || "",
        locationId: binding.locationId || binding.locationCode || ""
      });

      try {
        const response = await transport({
          url,
          timeoutMs: providerEntry.timeoutMs,
          providerId: providerEntry.providerId,
          endpointType: "geo_lookup",
          context
        });

        if (!response || response.ok === false) {
          const classifiedResponse = classifyHttpFailure(response, "geo_lookup");
          lastFailureResult = {
            ok: false,
            failureCategory: classifiedResponse.failureCategory,
            reasonCode: classifiedResponse.reasonCode,
            providerAudit: buildProviderAudit({
              providerId: providerEntry.providerId,
              providerRole: providerEntry.providerRole,
              endpointType: "geo_lookup",
              endpointPath: buildEndpointPath(url),
              authType: providerEntry.authType,
              configState: "ready",
              locationState: "location_unresolved",
              resolvedRegionCode: binding.regionCode || null,
              resolvedLocationLabel: binding.label || binding.regionLabel || null,
              locationResolution: binding.locationResolution || null,
              locationParamSummary: buildLocationParamSummary({
                ...binding,
                geoQuery: locationQuery,
                geoAdm: adm
              }),
              timeoutMs: providerEntry.timeoutMs,
              requestAttempted: true,
              httpStatus: response?.status ?? null,
              sourceUrl: url,
              apiKeyEnv: authState.envName || null,
              endpointConfigured: true,
              geoStatus: "geo_request_failed",
              geoReasonCode: classifiedResponse.reasonCode,
              geoSourceUrl: url,
              geoProviderRole: providerEntry.providerRole
            })
          };
          continue;
        }

        const payload = tryParseJson(response.body);
        const codeFailure = classifyQWeatherApiCode(payload?.code, "geo_lookup");
        if (codeFailure) {
          lastFailureResult = {
            ok: false,
            failureCategory: codeFailure.failureCategory,
            reasonCode: codeFailure.reasonCode,
            providerAudit: buildProviderAudit({
              providerId: providerEntry.providerId,
              providerRole: providerEntry.providerRole,
              endpointType: "geo_lookup",
              endpointPath: buildEndpointPath(url),
              authType: providerEntry.authType,
              configState: "ready",
              locationState: "location_unresolved",
              resolvedRegionCode: binding.regionCode || null,
              resolvedLocationLabel: binding.label || binding.regionLabel || null,
              locationResolution: binding.locationResolution || null,
              locationParamSummary: buildLocationParamSummary({
                ...binding,
                geoQuery: locationQuery,
                geoAdm: adm
              }),
              timeoutMs: providerEntry.timeoutMs,
              requestAttempted: true,
              httpStatus: response?.status ?? null,
              sourceUrl: url,
              apiKeyEnv: authState.envName || null,
              endpointConfigured: true,
              geoStatus: "geo_api_code_failed",
              geoReasonCode: codeFailure.reasonCode,
              geoSourceUrl: url,
              geoProviderRole: providerEntry.providerRole
            })
          };
          continue;
        }

        const normalizedLocation = normalizeGeoPayload(payload, {
          ...binding,
          geoQuery: locationQuery,
          geoAdm: adm
        });
        const geoMatch = normalizedLocation?.locationId
          ? classifyGeoLocationMatchTarget(binding, normalizedLocation)
          : { matched: false, matchLevel: "no_match" };
        if (!geoMatch.matched) {
          lastFailureResult = {
            ok: false,
            failureCategory: "location_unresolved",
            reasonCode: "location_unresolved",
            providerAudit: buildProviderAudit({
              providerId: providerEntry.providerId,
              providerRole: providerEntry.providerRole,
              endpointType: "geo_lookup",
              endpointPath: buildEndpointPath(url),
              authType: providerEntry.authType,
              configState: "ready",
              locationState: "location_unresolved",
              resolvedRegionCode: binding.regionCode || null,
              resolvedLocationLabel: binding.label || binding.regionLabel || null,
              locationResolution: binding.locationResolution || null,
              locationParamSummary: buildLocationParamSummary({
                ...binding,
                geoQuery: locationQuery,
                geoAdm: adm
              }),
              timeoutMs: providerEntry.timeoutMs,
              requestAttempted: true,
              httpStatus: response?.status ?? null,
              sourceUrl: url,
              apiKeyEnv: authState.envName || null,
              endpointConfigured: true,
              geoStatus: "geo_response_invalid",
              geoReasonCode: "location_unresolved",
              geoSourceUrl: url,
              geoProviderRole: providerEntry.providerRole
            })
          };
          continue;
        }

        const geoResolution = geoMatch.matchLevel === "district_exact"
          ? "geoapi_lookup"
          : (geoMatch.matchLevel === "district_city_fallback"
            ? "geoapi_lookup_city_fallback"
            : (geoMatch.matchLevel === "district_province_fallback"
              ? "geoapi_lookup_province_fallback"
              : "geoapi_lookup"));

        return {
          ok: true,
          location: {
            ...binding,
            ...normalizedLocation,
            regionCode: binding.regionCode || null,
            locationResolution: geoResolution,
            geoQuery: locationQuery,
            geoAdm: adm
          },
          providerAudit: buildProviderAudit({
            providerId: providerEntry.providerId,
            providerRole: providerEntry.providerRole,
            endpointType: "geo_lookup",
            endpointPath: buildEndpointPath(url),
            authType: providerEntry.authType,
            configState: "ready",
            locationState: "resolved",
            resolvedRegionCode: binding.regionCode || null,
            resolvedLocationId: normalizedLocation.locationId || null,
            resolvedLocationLabel: normalizedLocation.label || normalizedLocation.regionLabel || null,
            locationResolution: geoResolution,
            locationParamSummary: buildLocationParamSummary({
              ...normalizedLocation,
              regionCode: binding.regionCode || null,
              geoQuery: locationQuery,
              geoAdm: adm
            }),
            timeoutMs: providerEntry.timeoutMs,
            requestAttempted: true,
            httpStatus: response?.status ?? null,
            sourceUrl: url,
            apiKeyEnv: authState.envName || null,
            endpointConfigured: true,
            geoStatus: "geo_resolved",
            geoReasonCode: "geo_lookup_success",
            geoSourceUrl: url,
            geoResolution,
            geoProviderRole: providerEntry.providerRole
          })
        };
      } catch (error) {
        const classified = classifyTransportError(error);
        lastFailureResult = {
          ok: false,
          failureCategory: classified.failureCategory === "provider_timeout"
            ? "provider_timeout"
            : "location_unresolved",
          reasonCode: classified.reasonCode === "provider_timeout"
            ? "provider_timeout"
            : "location_unresolved",
          providerAudit: buildProviderAudit({
            providerId: providerEntry.providerId,
            providerRole: providerEntry.providerRole,
            endpointType: "geo_lookup",
            endpointPath: buildEndpointPath(url),
            authType: providerEntry.authType,
            configState: "ready",
            locationState: "location_unresolved",
            resolvedRegionCode: baseLocation.regionCode || null,
            resolvedLocationLabel: baseLocation.label || baseLocation.regionLabel || null,
            locationResolution: baseLocation.locationResolution || null,
            locationParamSummary: buildLocationParamSummary({
              ...baseLocation,
              geoQuery: locationQuery,
              geoAdm: adm
            }),
            timeoutMs: providerEntry.timeoutMs,
            requestAttempted: true,
            sourceUrl: url,
            apiKeyEnv: authState.envName || null,
            endpointConfigured: true,
            geoStatus: classified.failureCategory === "provider_timeout" ? "geo_timeout" : "geo_transport_failed",
            geoReasonCode: classified.reasonCode,
            geoSourceUrl: url,
            geoProviderRole: providerEntry.providerRole
          })
        };
      }
    }

    return lastFailureResult || {
      ok: false,
      failureCategory: "location_unresolved",
      reasonCode: "location_unresolved",
      providerAudit: buildProviderAudit({
        providerId: providerEntry.providerId,
        providerRole: providerEntry.providerRole,
        endpointType: "geo_lookup",
        authType: providerEntry.authType,
        configState: "ready",
        locationState: "location_unresolved",
        resolvedRegionCode: binding.regionCode || null,
        resolvedLocationLabel: binding.label || binding.regionLabel || null,
        locationResolution: binding.locationResolution || null,
        locationParamSummary: buildLocationParamSummary(binding),
        timeoutMs: providerEntry.timeoutMs,
        apiKeyEnv: authState.envName || null,
        endpointConfigured: true,
        geoStatus: "geo_query_exhausted",
        geoReasonCode: "location_unresolved",
        geoProviderRole: providerEntry.providerRole
      })
    };
  }

  async function resolveLocationContext(providerEntry, context = {}, authState = {}) {
    const boundLocation = resolveRegionLocation(context.region, providerEntry);
    const targetLocation = boundLocation || buildTargetRegionSeed(context.region, context.regionLabel);
    if (!targetLocation) {
      return {
        ok: false,
        failureCategory: "location_unresolved",
        reasonCode: "location_unresolved",
        providerAudit: buildProviderAudit({
          providerId: providerEntry.providerId,
          providerRole: providerEntry.providerRole,
          endpointType: "geo_lookup",
          authType: providerEntry.authType,
          configState: "ready",
          locationState: "location_unresolved",
          timeoutMs: providerEntry.timeoutMs,
          apiKeyEnv: authState.envName || null,
          endpointConfigured: shouldUseGeoLookup(providerEntry),
          geoStatus: "base_location_missing",
          geoProviderRole: providerEntry.providerRole
        })
      };
    }

    if (Number.isFinite(Number(targetLocation.latitude ?? targetLocation.lat))
      && Number.isFinite(Number(targetLocation.longitude ?? targetLocation.lon))) {
      return {
        ok: true,
        location: {
          ...targetLocation,
          latitude: Number(targetLocation.latitude ?? targetLocation.lat),
          longitude: Number(targetLocation.longitude ?? targetLocation.lon),
          locationResolution: targetLocation.locationResolution || "bound_coordinates"
        },
        providerAudit: buildProviderAudit({
          providerId: providerEntry.providerId,
          providerRole: providerEntry.providerRole,
          endpointType: "geo_lookup",
          authType: providerEntry.authType,
          configState: "ready",
          locationState: "resolved",
          resolvedRegionCode: targetLocation.regionCode || null,
          resolvedLocationId: targetLocation.locationId || targetLocation.locationCode || null,
          resolvedLocationLabel: targetLocation.label || targetLocation.regionLabel || null,
          locationResolution: targetLocation.locationResolution || "bound_coordinates",
          locationParamSummary: buildLocationParamSummary({
            ...targetLocation,
            latitude: Number(targetLocation.latitude ?? targetLocation.lat),
            longitude: Number(targetLocation.longitude ?? targetLocation.lon)
          }),
          timeoutMs: providerEntry.timeoutMs,
          apiKeyEnv: authState.envName || null,
          endpointConfigured: shouldUseGeoLookup(providerEntry),
          geoStatus: "bound_coordinates_used",
          geoReasonCode: "bound_coordinates_used",
          geoProviderRole: providerEntry.providerRole
        })
      };
    }

    if (!shouldUseGeoLookup(providerEntry)) {
      if (targetLocation.locationId || targetLocation.locationCode) {
        return {
          ok: true,
          location: {
            ...targetLocation,
            locationResolution: targetLocation.locationResolution || "binding_location_id"
          },
          providerAudit: buildProviderAudit({
            providerId: providerEntry.providerId,
            providerRole: providerEntry.providerRole,
            endpointType: "geo_lookup",
            authType: providerEntry.authType,
            configState: "ready",
            locationState: "resolved",
            resolvedRegionCode: targetLocation.regionCode || null,
            resolvedLocationId: targetLocation.locationId || targetLocation.locationCode || null,
            resolvedLocationLabel: targetLocation.label || targetLocation.regionLabel || null,
            locationResolution: targetLocation.locationResolution || "binding_location_id",
            locationParamSummary: buildLocationParamSummary(targetLocation),
            timeoutMs: providerEntry.timeoutMs,
            apiKeyEnv: authState.envName || null,
            endpointConfigured: false,
            geoStatus: "binding_location_id_used",
            geoReasonCode: "binding_location_id_used",
            geoProviderRole: providerEntry.providerRole
          })
        };
      }

      return {
        ok: false,
        failureCategory: "location_unresolved",
        reasonCode: "location_unresolved",
        providerAudit: buildProviderAudit({
          providerId: providerEntry.providerId,
          providerRole: providerEntry.providerRole,
          endpointType: "geo_lookup",
          authType: providerEntry.authType,
          configState: "geo_not_enabled",
          locationState: "location_unresolved",
          resolvedRegionCode: targetLocation.regionCode || null,
          resolvedLocationLabel: targetLocation.label || targetLocation.regionLabel || null,
          locationResolution: targetLocation.locationResolution || null,
          locationParamSummary: buildLocationParamSummary(targetLocation),
          timeoutMs: providerEntry.timeoutMs,
          apiKeyEnv: authState.envName || null,
          endpointConfigured: false,
          geoStatus: "geo_not_enabled",
          geoProviderRole: providerEntry.providerRole
        })
      };
    }

    const geoResult = await requestGeoLookup(providerEntry, context, targetLocation, authState);
    if (geoResult.ok) {
      return geoResult;
    }

    if (boundLocation && (boundLocation.locationId || boundLocation.locationCode)) {
      return {
        ok: true,
        location: {
          ...boundLocation,
          locationResolution: "binding_location_id_fallback"
        },
        providerAudit: buildProviderAudit({
          ...geoResult.providerAudit,
          locationState: "resolved",
          resolvedRegionCode: boundLocation.regionCode || null,
          resolvedLocationId: boundLocation.locationId || boundLocation.locationCode || null,
          resolvedLocationLabel: boundLocation.label || boundLocation.regionLabel || null,
          locationResolution: "binding_location_id_fallback",
          locationParamSummary: buildLocationParamSummary(boundLocation),
          geoStatus: "geo_failed_binding_fallback_used",
          geoReasonCode: geoResult.reasonCode
        })
      };
    }

    return geoResult;
  }

  async function requestStructuredPayload(providerEntry, endpointType, context) {
    const enabled = providerEntry.enabled !== false;
    const timeoutMs = toPositiveInteger(providerEntry.timeoutMs, 5000);
    const authState = pickFirstEnvValue(env, providerEntry.authEnvNames || []);
    const apiKeyEnv = authState.envName || null;
    const template = resolveEndpointTemplate(providerEntry, endpointType, env);

    if (!enabled) {
      return buildUnavailableResult({
        checkedAt: now(),
        reasonCode: "provider_disabled",
        failureCategory: "config_missing",
        providerAudit: {
          providerId: providerEntry.providerId,
          providerRole: providerEntry.providerRole,
          endpointType,
          authType: providerEntry.authType,
          configState: "provider_disabled",
          timeoutMs,
          apiKeyEnv
        }
      });
    }

    if (requiresAuth(providerEntry) && !authState.value) {
      return buildUnavailableResult({
        checkedAt: now(),
        reasonCode: "api_key_missing",
        failureCategory: "config_missing",
        providerAudit: {
          providerId: providerEntry.providerId,
          providerRole: providerEntry.providerRole,
          endpointType,
          authType: providerEntry.authType,
          configState: "api_key_missing",
          locationState: "pending",
          timeoutMs,
          apiKeyEnv,
          endpointConfigured: Boolean(template)
        }
      });
    }

    const locationState = await resolveLocationContext(providerEntry, context, authState);
    if (!locationState.ok) {
      return buildUnavailableResult({
        checkedAt: now(),
        reasonCode: locationState.reasonCode,
        failureCategory: locationState.failureCategory,
        providerAudit: {
          ...locationState.providerAudit,
          endpointType
        }
      });
    }

    const location = locationState.location;
    const apiKey = authState.value;

    const url = buildRequestUrl(template, {
      apiKey,
      locationId: location.locationId || location.locationCode || location.regionCode || "",
      regionCode: location.regionCode || "",
      locationLabel: location.label || location.regionLabel || "",
      latitude: location.latitude ?? location.lat ?? "",
      longitude: location.longitude ?? location.lon ?? "",
      currentVars: "temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m,precipitation,rain,showers",
      hourlyVars: "temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m,precipitation,rain,showers",
      timezone: "Asia/Shanghai"
    });

    if (!url) {
      return buildUnavailableResult({
        checkedAt: now(),
        reasonCode: "endpoint_unavailable",
        failureCategory: "config_missing",
        providerAudit: {
          providerId: providerEntry.providerId,
          providerRole: providerEntry.providerRole,
          endpointType,
          authType: providerEntry.authType,
          configState: "endpoint_unavailable",
          locationState: "resolved",
          resolvedRegionCode: location.regionCode || null,
          resolvedLocationId: location.locationId || location.locationCode || null,
          resolvedLocationLabel: location.label || location.regionLabel || null,
          locationResolution: location.locationResolution || null,
          locationParamSummary: buildLocationParamSummary(location),
          timeoutMs,
          apiKeyEnv,
          endpointConfigured: false
        }
      });
    }

    try {
      const response = await transport({
        url,
        timeoutMs,
        providerId,
        endpointType,
        context
      });
      if (!response || response.ok === false) {
        const classifiedResponse = classifyHttpFailure(response, endpointType);
        return buildUnavailableResult({
          checkedAt: now(),
          sourceUrl: url,
          reasonCode: classifiedResponse.reasonCode,
          failureCategory: classifiedResponse.failureCategory,
          providerAudit: {
            providerId: providerEntry.providerId,
            providerRole: providerEntry.providerRole,
            endpointType,
            endpointPath: buildEndpointPath(url),
            authType: providerEntry.authType,
            configState: "ready",
            locationState: "resolved",
            resolvedRegionCode: location.regionCode || null,
            resolvedLocationId: location.locationId || location.locationCode || null,
            resolvedLocationLabel: location.label || location.regionLabel || null,
            locationResolution: location.locationResolution || null,
            locationParamSummary: buildLocationParamSummary(location),
            timeoutMs,
            requestAttempted: true,
            httpStatus: response?.status ?? null,
            sourceUrl: url,
            failureCategory: classifiedResponse.failureCategory,
            apiKeyEnv,
            endpointConfigured: true,
            geoStatus: locationState.providerAudit?.geoStatus || null,
            geoReasonCode: locationState.providerAudit?.geoReasonCode || null,
            geoSourceUrl: locationState.providerAudit?.geoSourceUrl || null,
            geoResolution: location.locationResolution || null,
            geoProviderRole: providerEntry.providerRole
          }
        });
      }

      const payload = tryParseJson(response.body);
      const codeFailure = providerEntry.providerId === "qweather"
        ? classifyQWeatherApiCode(payload?.code, endpointType)
        : null;
      if (codeFailure) {
        return buildUnavailableResult({
          checkedAt: now(),
          sourceUrl: url,
          reasonCode: codeFailure.reasonCode,
          failureCategory: codeFailure.failureCategory,
          providerAudit: {
            providerId: providerEntry.providerId,
            providerRole: providerEntry.providerRole,
            endpointType,
            endpointPath: buildEndpointPath(url),
            authType: providerEntry.authType,
            configState: "ready",
            locationState: "resolved",
            resolvedRegionCode: location.regionCode || null,
            resolvedLocationId: location.locationId || location.locationCode || null,
            resolvedLocationLabel: location.label || location.regionLabel || null,
            locationResolution: location.locationResolution || null,
            locationParamSummary: buildLocationParamSummary(location),
            timeoutMs,
            requestAttempted: true,
            httpStatus: response?.status ?? null,
            sourceUrl: url,
            failureCategory: codeFailure.failureCategory,
            apiKeyEnv,
            endpointConfigured: true,
            geoStatus: locationState.providerAudit?.geoStatus || null,
            geoReasonCode: locationState.providerAudit?.geoReasonCode || null,
            geoSourceUrl: locationState.providerAudit?.geoSourceUrl || null,
            geoResolution: location.locationResolution || null,
            geoProviderRole: providerEntry.providerRole
          }
        });
      }

      if (!payload) {
        return buildUnavailableResult({
          checkedAt: now(),
          sourceUrl: url,
          reasonCode: "response_invalid",
          failureCategory: "response_invalid",
          providerAudit: {
            providerId: providerEntry.providerId,
            providerRole: providerEntry.providerRole,
            endpointType,
            endpointPath: buildEndpointPath(url),
            authType: providerEntry.authType,
            configState: "ready",
            locationState: "resolved",
            resolvedRegionCode: location.regionCode || null,
            resolvedLocationId: location.locationId || location.locationCode || null,
            resolvedLocationLabel: location.label || location.regionLabel || null,
            locationResolution: location.locationResolution || null,
            locationParamSummary: buildLocationParamSummary(location),
            timeoutMs,
            requestAttempted: true,
            httpStatus: response?.status ?? null,
            sourceUrl: url,
            apiKeyEnv,
            endpointConfigured: true,
            geoStatus: locationState.providerAudit?.geoStatus || null,
            geoReasonCode: locationState.providerAudit?.geoReasonCode || null,
            geoSourceUrl: locationState.providerAudit?.geoSourceUrl || null,
            geoResolution: location.locationResolution || null,
            geoProviderRole: providerEntry.providerRole
          }
        });
      }

      if (endpointType === "weather_now") {
        const value = normalizeWeatherNowPayload(payload, {
          location,
          regionLabel: location.label || location.regionLabel || null,
          sourceProvider: providerEntry.providerId
        });
        if (Object.keys(value).length === 0) {
          return buildUnavailableResult({
            checkedAt: now(),
            sourceUrl: url,
            reasonCode: "response_invalid",
            failureCategory: "response_invalid",
            providerAudit: {
              providerId: providerEntry.providerId,
              providerRole: providerEntry.providerRole,
              endpointType,
              endpointPath: buildEndpointPath(url),
              authType: providerEntry.authType,
              configState: "ready",
              locationState: "resolved",
              resolvedRegionCode: location.regionCode || null,
              resolvedLocationId: location.locationId || location.locationCode || null,
              resolvedLocationLabel: location.label || location.regionLabel || null,
              locationResolution: location.locationResolution || null,
              locationParamSummary: buildLocationParamSummary(location),
              timeoutMs,
              requestAttempted: true,
              httpStatus: response?.status ?? null,
              sourceUrl: url,
              apiKeyEnv,
              endpointConfigured: true,
              geoStatus: locationState.providerAudit?.geoStatus || null,
              geoReasonCode: locationState.providerAudit?.geoReasonCode || null,
              geoSourceUrl: locationState.providerAudit?.geoSourceUrl || null,
              geoResolution: location.locationResolution || null,
              geoProviderRole: providerEntry.providerRole
            }
          });
        }

        return {
          sourceMode: providerEntry.providerRole === "secondary_api" ? "api_secondary" : "api_primary",
          sourceState: "verified",
          performed: true,
          checkedAt: now(),
          sourceUrl: sanitizeUrl(url),
          matched: true,
          reasonCode: "matched_structured_weather_now",
          failureCategory: null,
          observedStatus: "active",
          observedEffectiveFrom: context.timeFact?.effectiveFrom || null,
          observedEffectiveTo: context.timeFact?.effectiveTo || null,
          value,
          providerAudit: buildProviderAudit({
            providerId: providerEntry.providerId,
            providerRole: providerEntry.providerRole,
            endpointType,
            endpointPath: buildEndpointPath(url),
            authType: providerEntry.authType,
            configState: "ready",
            locationState: "resolved",
            resolvedRegionCode: location.regionCode || null,
            resolvedLocationId: location.locationId || location.locationCode || null,
            resolvedLocationLabel: location.label || location.regionLabel || null,
            locationResolution: location.locationResolution || null,
            locationParamSummary: buildLocationParamSummary(location),
            timeoutMs,
            requestAttempted: true,
            httpStatus: response?.status ?? null,
            sourceUrl: url,
            apiKeyEnv,
            endpointConfigured: true,
            geoStatus: locationState.providerAudit?.geoStatus || null,
            geoReasonCode: locationState.providerAudit?.geoReasonCode || null,
            geoSourceUrl: locationState.providerAudit?.geoSourceUrl || null,
            geoResolution: location.locationResolution || null,
            geoProviderRole: providerEntry.providerRole
          })
        };
      }

      if (endpointType === "warning_status") {
        const value = normalizeWarningStatusPayload(payload, {
          location,
          regionLabel: location.label || location.regionLabel || null,
          sourceProvider: providerEntry.providerId
        });
        if (Object.keys(value).length === 0) {
          return buildUnavailableResult({
            checkedAt: now(),
            sourceUrl: url,
            reasonCode: "response_invalid",
            failureCategory: "response_invalid",
            providerAudit: {
              providerId: providerEntry.providerId,
              providerRole: providerEntry.providerRole,
              endpointType,
              endpointPath: buildEndpointPath(url),
              authType: providerEntry.authType,
              configState: "ready",
              locationState: "resolved",
              resolvedRegionCode: location.regionCode || null,
              resolvedLocationId: location.locationId || location.locationCode || null,
              resolvedLocationLabel: location.label || location.regionLabel || null,
              locationResolution: location.locationResolution || null,
              locationParamSummary: buildLocationParamSummary(location),
              timeoutMs,
              requestAttempted: true,
              httpStatus: response?.status ?? null,
              sourceUrl: url,
              apiKeyEnv,
              endpointConfigured: true,
              geoStatus: locationState.providerAudit?.geoStatus || null,
              geoReasonCode: locationState.providerAudit?.geoReasonCode || null,
              geoSourceUrl: locationState.providerAudit?.geoSourceUrl || null,
              geoResolution: location.locationResolution || null,
              geoProviderRole: providerEntry.providerRole
            }
          });
        }

        const observedStatus = String(value.status || "issued").toLowerCase() === "released"
          ? "expired"
          : "active";

        return {
          sourceMode: providerEntry.providerRole === "secondary_api" ? "api_secondary" : "api_primary",
          sourceState: "verified",
          performed: true,
          checkedAt: now(),
          sourceUrl: sanitizeUrl(url),
          matched: true,
          reasonCode: "matched_structured_warning_status",
          failureCategory: null,
          observedStatus,
          observedEffectiveFrom: context.timeFact?.effectiveFrom || null,
          observedEffectiveTo: context.timeFact?.effectiveTo || null,
          value,
          providerAudit: buildProviderAudit({
            providerId: providerEntry.providerId,
            providerRole: providerEntry.providerRole,
            endpointType,
            endpointPath: buildEndpointPath(url),
            authType: providerEntry.authType,
            configState: "ready",
            locationState: "resolved",
            resolvedRegionCode: location.regionCode || null,
            resolvedLocationId: location.locationId || location.locationCode || null,
            resolvedLocationLabel: location.label || location.regionLabel || null,
            locationResolution: location.locationResolution || null,
            locationParamSummary: buildLocationParamSummary(location),
            timeoutMs,
            requestAttempted: true,
            httpStatus: response?.status ?? null,
            sourceUrl: url,
            apiKeyEnv,
            endpointConfigured: true,
            geoStatus: locationState.providerAudit?.geoStatus || null,
            geoReasonCode: locationState.providerAudit?.geoReasonCode || null,
            geoSourceUrl: locationState.providerAudit?.geoSourceUrl || null,
            geoResolution: location.locationResolution || null,
            geoProviderRole: providerEntry.providerRole
          })
        };
      }

      return buildUnavailableResult({
        checkedAt: now(),
        sourceUrl: url,
        reasonCode: "unsupported_endpoint",
        failureCategory: "config_missing",
        providerAudit: {
          providerId: providerEntry.providerId,
          providerRole: providerEntry.providerRole,
          endpointType,
          endpointPath: buildEndpointPath(url),
          authType: providerEntry.authType,
          configState: "unsupported_endpoint",
          locationState: "resolved",
          resolvedRegionCode: location.regionCode || null,
          resolvedLocationId: location.locationId || location.locationCode || null,
          resolvedLocationLabel: location.label || location.regionLabel || null,
          locationResolution: location.locationResolution || null,
          locationParamSummary: buildLocationParamSummary(location),
          timeoutMs,
          requestAttempted: false,
          sourceUrl: url,
          apiKeyEnv,
          endpointConfigured: true,
          geoStatus: locationState.providerAudit?.geoStatus || null,
          geoReasonCode: locationState.providerAudit?.geoReasonCode || null,
          geoSourceUrl: locationState.providerAudit?.geoSourceUrl || null,
          geoResolution: location.locationResolution || null,
          geoProviderRole: providerEntry.providerRole
        }
      });
    } catch (error) {
      const classified = classifyTransportError(error);
      return buildUnavailableResult({
        checkedAt: now(),
        sourceUrl: url,
        reasonCode: classified.reasonCode,
        failureCategory: classified.failureCategory,
        providerAudit: {
          providerId: providerEntry.providerId,
          providerRole: providerEntry.providerRole,
          endpointType,
          endpointPath: buildEndpointPath(url),
          authType: providerEntry.authType,
          configState: classified.failureCategory === "config_missing" ? "fetch_unavailable" : "ready",
          locationState: "resolved",
          resolvedRegionCode: location.regionCode || null,
          resolvedLocationId: location.locationId || location.locationCode || null,
          resolvedLocationLabel: location.label || location.regionLabel || null,
          locationResolution: location.locationResolution || null,
          locationParamSummary: buildLocationParamSummary(location),
          timeoutMs,
          requestAttempted: true,
          sourceUrl: url,
          apiKeyEnv,
          endpointConfigured: true,
          geoStatus: locationState.providerAudit?.geoStatus || null,
          geoReasonCode: locationState.providerAudit?.geoReasonCode || null,
          geoSourceUrl: locationState.providerAudit?.geoSourceUrl || null,
          geoResolution: location.locationResolution || null,
          geoProviderRole: providerEntry.providerRole
        }
      });
    }
  }

  async function resolveWithProviderChain(endpointType, context = {}) {
    const attempts = [];
    let lastResult = null;

    for (const providerEntry of providerEntries) {
      if (!providerEntry || providerEntry.providerRole === "page_fallback" || providerEntry.enabled === false) {
        continue;
      }
      const result = attachWeatherFactAdmissionEnvelope(
        await requestStructuredPayload(providerEntry, endpointType, context),
        endpointType,
        context
      );
      attempts.push(compactObject({
        sourceMode: result.sourceMode || "unavailable",
        sourceState: result.sourceState || "unavailable",
        reasonCode: result.reasonCode || null,
        failureCategory: result.failureCategory || null,
        performed: result.performed === true,
        checkedAt: result.checkedAt || null,
        sourceUrl: result.sourceUrl || null,
        providerAudit: result.providerAudit || null
      }));
      lastResult = result;

      if (result?.performed === true && result?.matched === true && result?.sourceState === "verified") {
        return {
          ...result,
          providerAttempt: attempts[0] || null,
          providerAttempts: attempts
        };
      }
    }

    return {
      ...(lastResult || buildUnavailableResult({
        checkedAt: now(),
        reasonCode: "weather_provider_missing",
        failureCategory: "config_missing"
      })),
      providerAttempt: attempts[0] || null,
      providerAttempts: attempts
    };
  }

  return {
    providerId,
    enabled: providerEntries.some((item) => item.enabled !== false),
    async resolveWeatherNow(context = {}) {
      return resolveWithProviderChain("weather_now", context);
    },
    async resolveWarningStatus(context = {}) {
      return resolveWithProviderChain("warning_status", context);
    },
    async resolveGeoLocation(context = {}) {
      const providerEntry = providerEntries.find((item) => item.providerRole === "primary_api" && item.enabled !== false)
        || providerEntries.find((item) => item.enabled !== false)
        || null;
      if (!providerEntry) {
        return buildUnavailableResult({
          checkedAt: now(),
          reasonCode: "weather_provider_missing",
          failureCategory: "config_missing"
        });
      }

      const authState = pickFirstEnvValue(env, providerEntry.authEnvNames || []);
      if (requiresAuth(providerEntry) && !authState.value) {
        return buildUnavailableResult({
          checkedAt: now(),
          reasonCode: "api_key_missing",
          failureCategory: "config_missing",
          providerAudit: {
            providerId: providerEntry.providerId,
            providerRole: providerEntry.providerRole,
            endpointType: "geo_lookup",
            authType: providerEntry.authType,
            configState: "api_key_missing",
            locationState: "pending",
            timeoutMs: providerEntry.timeoutMs,
            apiKeyEnv: authState.envName || null,
            endpointConfigured: shouldUseGeoLookup(providerEntry)
          }
        });
      }

      const locationResult = await resolveLocationContext(providerEntry, context, authState);
      if (!locationResult.ok) {
        return buildUnavailableResult({
          checkedAt: now(),
          reasonCode: locationResult.reasonCode,
          failureCategory: locationResult.failureCategory,
          providerAudit: locationResult.providerAudit
        });
      }

      return {
        sourceMode: "api_primary",
        sourceState: "verified",
        performed: true,
        matched: true,
        checkedAt: now(),
        reasonCode: "geo_lookup_success",
        value: locationResult.location,
        providerAudit: locationResult.providerAudit,
        sourceUrl: locationResult.providerAudit?.geoSourceUrl || null
      };
    }
  };
}

module.exports = {
  createSchoolWeatherFactProvider
};
