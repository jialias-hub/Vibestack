const { getPackRuntimeRequest } = require("./pack-execution-extensions");

// task_311: 旧属地包运行时工具已退出 orchestrator / fact-resolver 生成链。
// 本模块仅作为历史区域复制测试与兼容资料读取工具保留，不再作为成稿权威来源。

const CITY_CONSUMPTION_SUFFIX = [
  "cityPriorityProfile",
  "cityFactBundle",
  "cityTemplateDelta"
];

const DISTRICT_ONLY_CONSUMPTION_PATH = [
  "hz_city_pack",
  "districtPriorityProfile",
  "districtFactBundle",
  "districtTemplateDelta"
];

function dedupeStrings(items) {
  return Array.from(new Set((items || []).filter(Boolean)));
}

function buildFallbackExpressionSignals(matchedFacts, limit = 3) {
  const picked = [];
  const seen = new Set();

  for (const fact of matchedFacts || []) {
    const candidates = fact.consumptionBoundary?.expressionCandidateSignals || [];
    const candidate = candidates.find((item) => item && !seen.has(item));
    if (!candidate) {
      continue;
    }
    picked.push(candidate);
    seen.add(candidate);
    if (picked.length >= limit) {
      return picked;
    }
  }

  for (const fact of matchedFacts || []) {
    for (const candidate of fact.consumptionBoundary?.expressionCandidateSignals || []) {
      if (!candidate || seen.has(candidate)) {
        continue;
      }
      picked.push(candidate);
      seen.add(candidate);
      if (picked.length >= limit) {
        return picked;
      }
    }
  }

  return picked;
}

function matchesScope(scope, extension) {
  if (!scope || !extension) {
    return false;
  }

  if (scope.countryCode && scope.countryCode !== extension.region.countryCode) {
    return false;
  }
  if (scope.provinceCode && scope.provinceCode !== extension.region.provinceCode) {
    return false;
  }
  if (scope.cityCode && scope.cityCode !== extension.region.cityCode) {
    return false;
  }
  if (scope.districtCode && scope.districtCode !== extension.region.districtCode) {
    return false;
  }
  if (scope.schoolStage && scope.schoolStage !== extension.audience.schoolStage) {
    return false;
  }

  return true;
}

function startsWithPath(loadOrder, prefix) {
  return prefix.every((item, index) => loadOrder[index] === item);
}

function isCityPackHop(value) {
  return typeof value === "string" && value.endsWith("_city_pack");
}

function isProvincePackHop(value) {
  return typeof value === "string" && value.endsWith("_province_pack");
}

function buildCityConsumptionPath(firstHop) {
  return [firstHop, ...CITY_CONSUMPTION_SUFFIX];
}

function buildCityContext({ extension, cityPack, cityFactBundle }) {
  if (!cityPack || !cityFactBundle) {
    return null;
  }

  if (cityFactBundle.cityPackRef !== cityPack.cityPackId) {
    return null;
  }

  if (!matchesScope(cityPack.scope, extension) || !matchesScope(cityFactBundle.scope, extension)) {
    return null;
  }

  const loadOrder = cityPack.consumptionContract?.loadOrder || [];
  const firstHop = loadOrder[0] || null;
  if (!isProvincePackHop(firstHop) || !startsWithPath(loadOrder.slice(1), CITY_CONSUMPTION_SUFFIX)) {
    return null;
  }

  return {
    layer: "city",
    provinceLayer: firstHop,
    provincePackRef: cityPack.provincePackRef || null,
    cityPackId: cityPack.cityPackId,
    cityCode: cityPack.scope?.cityCode || null,
    cityName: cityPack.scope?.cityName || null,
    schoolStage: cityPack.scope?.schoolStage || null,
    consumptionPath: buildCityConsumptionPath(firstHop),
    cityPriorityProfile: cityPack.cityPriorityProfile || null,
    cityTemplateDelta: cityPack.cityTemplateDelta || null,
    cityFactBundle: cityFactBundle.cityFactBundle || [],
    cityDynamicFactWhitelistRefs: cityFactBundle.cityDynamicFactWhitelistRefs || {},
    forbiddenCityDownscope: cityPack.forbiddenCityDownscope || []
  };
}

function buildDistrictContext({ extension, districtDelta, districtFactBundle, cityContext }) {
  if (!districtDelta || !districtFactBundle) {
    return null;
  }

  if (districtFactBundle.districtDeltaRef !== districtDelta.districtDeltaId) {
    return null;
  }

  if (!matchesScope(districtDelta.scope, extension) || !matchesScope(districtFactBundle.scope, extension)) {
    return null;
  }

  if (cityContext && districtDelta.cityPackRef !== cityContext.cityPackId) {
    return null;
  }

  const loadOrder = districtDelta.consumptionContract?.loadOrder || [];
  const districtTail = ["districtPriorityProfile", "districtFactBundle", "districtTemplateDelta"];
  const districtTailMatched = districtTail.every((item, index) => loadOrder[index + 1] === item);

  if (!districtTailMatched) {
    return null;
  }

  const firstHop = loadOrder[0] || null;
  const validFirstHop = cityContext ? isCityPackHop(firstHop) : firstHop === "hz_city_pack";
  if (!validFirstHop) {
    return null;
  }

  return {
    layer: "district",
    districtCode: districtDelta.scope?.districtCode || null,
    districtName: districtDelta.scope?.districtName || null,
    schoolStage: districtDelta.scope?.schoolStage || null,
    districtDeltaId: districtDelta.districtDeltaId,
    cityPackRef: districtDelta.cityPackRef || null,
    consumptionPath: cityContext
      ? [...cityContext.consumptionPath, ...districtTail]
      : DISTRICT_ONLY_CONSUMPTION_PATH,
    districtPriorityProfile: districtDelta.districtPriorityProfile || null,
    districtTemplateDelta: districtDelta.districtTemplateDelta || null,
    forbiddenDistrictDownscope: districtDelta.forbiddenDistrictDownscope || [],
    districtFactBundle: districtFactBundle.districtFactBundle || [],
    ampereWiringContract: districtFactBundle.ampereWiringContract || null
  };
}

function buildRegionalPackContext({ extension, cityPackAssets = [], districtPackAssets = [], districtDelta, districtFactBundle }) {
  const cityContext = cityPackAssets
    .map((asset) => buildCityContext({
      extension,
      cityPack: asset.cityPack,
      cityFactBundle: asset.cityFactBundle
    }))
    .find(Boolean) || null;

  const candidateDistrictAssets = districtPackAssets.length > 0
    ? districtPackAssets
    : (districtDelta && districtFactBundle ? [{ districtDelta, districtFactBundle }] : []);

  const activeDistrictContext = candidateDistrictAssets
    .map((asset) => buildDistrictContext({
      extension,
      districtDelta: asset.districtDelta,
      districtFactBundle: asset.districtFactBundle,
      cityContext
    }))
    .find(Boolean) || null;

  if (!cityContext && !activeDistrictContext) {
    return null;
  }

  return {
    provinceLayer: cityContext?.provinceLayer || (extension.region.provinceCode === "330000" ? "zj_province_pack" : null),
    cityContext,
    districtContext: activeDistrictContext,
    consumptionPath: activeDistrictContext?.consumptionPath || cityContext?.consumptionPath || []
  };
}

function getActivePackKind(extension) {
  return getPackRuntimeRequest(extension?.audience?.specialConsiderations).packKind || null;
}

function getLayerPackTemplateDelta(layerContext, layerType, packKind) {
  if (!layerContext || !packKind) {
    return null;
  }

  const key = layerType === "city" ? "cityTemplateDelta" : "districtTemplateDelta";
  return layerContext[key]?.[packKind] || null;
}

function getLayerPackPriorityOrder(layerContext, layerType, packKind) {
  if (!layerContext || !packKind) {
    return [];
  }

  const key = layerType === "city" ? "cityPriorityProfile" : "districtPriorityProfile";
  return layerContext[key]?.packKindPriorities?.[packKind] || [];
}

function getLayerPackSpecificFacts(layerContext, layerType, packKind) {
  if (!layerContext || !packKind) {
    return [];
  }

  const bundleKey = layerType === "city" ? "cityFactBundle" : "districtFactBundle";
  const priorityKey = layerType === "city" ? "cityPriorityProfile" : "districtPriorityProfile";
  const templateKey = layerType === "city" ? "cityTemplateDelta" : "districtTemplateDelta";

  return (layerContext[bundleKey] || []).filter((fact) => {
    const priorityPackKinds = fact.alignment?.[priorityKey]?.packKinds || [];
    const templatePackKinds = fact.alignment?.[templateKey]?.packKinds || [];
    const supportsRoutingOnly = fact.alignment?.[priorityKey]?.supportsRoutingOnly || [];
    return priorityPackKinds.includes(packKind) || templatePackKinds.includes(packKind) || supportsRoutingOnly.length > 0;
  });
}

function getFactPriorityScore(fact, layerType, priorityOrder) {
  const alignmentKey = layerType === "city" ? "cityPriorityProfile" : "districtPriorityProfile";
  const priorityKeys = fact.alignment?.[alignmentKey]?.priorityKeys || [];
  const scores = priorityKeys
    .map((key) => priorityOrder.indexOf(key))
    .filter((index) => index >= 0);

  return scores.length > 0 ? Math.min(...scores) : Number.POSITIVE_INFINITY;
}

function sortRegionalFacts(facts, layerType, priorityOrder) {
  return [...facts].sort((left, right) => {
    const leftScore = getFactPriorityScore(left, layerType, priorityOrder);
    const rightScore = getFactPriorityScore(right, layerType, priorityOrder);

    if (leftScore !== rightScore) {
      return leftScore - rightScore;
    }

    return String(left.factId).localeCompare(String(right.factId), "zh-CN");
  });
}

function buildLayerSignalSelection(layerContext, layerType, packKind, matchedFacts) {
  const templateKey = layerType === "city" ? "cityTemplateDelta" : "districtTemplateDelta";
  const forbiddenRefsKey = layerType === "city" ? "forbiddenCityDownscopeRefs" : "forbiddenDistrictDownscopeRefs";
  const templateDelta = getLayerPackTemplateDelta(layerContext, layerType, packKind) || {};
  const preferredSignalOrder = templateDelta.preferredSignals || [];
  const supportedPreferredSignals = new Set(
    matchedFacts.flatMap((fact) => fact.alignment?.[templateKey]?.preferredSignals || [])
  );
  const selectedPreferredSignals = preferredSignalOrder.filter((signal) => supportedPreferredSignals.has(signal));
  const expressionCandidateSignals = dedupeStrings(
    matchedFacts.flatMap((fact) => fact.consumptionBoundary?.expressionCandidateSignals || [])
  );

  return {
    preferredSignals: selectedPreferredSignals.length > 0
      ? selectedPreferredSignals
      : buildFallbackExpressionSignals(matchedFacts, 3),
    avoidSignals: templateDelta.avoidSignals || [],
    expressionCandidateSignals,
    helperOnlySignals: dedupeStrings(
      matchedFacts.flatMap((fact) => fact.consumptionBoundary?.helperOnlySignals || [])
    ),
    forbiddenInferences: dedupeStrings(
      matchedFacts.flatMap((fact) => fact.consumptionBoundary?.forbiddenInferences || [])
    ),
    forbiddenDownscopeRefs: dedupeStrings(
      matchedFacts.flatMap((fact) => fact.alignment?.[forbiddenRefsKey] || [])
    )
  };
}

module.exports = {
  buildRegionalPackContext,
  buildCityContext,
  buildDistrictContext,
  getActivePackKind,
  getLayerPackSpecificFacts,
  getLayerPackPriorityOrder,
  getLayerPackTemplateDelta,
  sortRegionalFacts,
  buildLayerSignalSelection,
  CITY_CONSUMPTION_SUFFIX,
  DISTRICT_ONLY_CONSUMPTION_PATH
};
