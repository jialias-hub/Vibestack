"use strict";

const fs = require("node:fs");
const path = require("node:path");

const { getActivePackProfile } = require("../tr/pack-execution-context");
const packKindPolicyAsset = require("../../packs/school-safety/manual-rules/1530-packkind-policy.v1.json");
const defaultSchoolPackProfile = require("../../packs/school-safety/profiles/school-safety-pack-profile-v1.json");
const {
  loadSchoolRequestStrategySources
} = require("../../packs/school-safety/request-strategies");

const SCHOOL_PACK_REQUEST_ARTIFACTS_SCHEMA_VERSION = "school_safety_pack_request_artifacts_v1";
const SCHOOL_KNOWLEDGE_FACT_SOURCE_DIR = path.join(
  __dirname,
  "../../packs/school-safety/knowledge/fact-source"
);
const THEME_ALIAS_TO_ID = {
  交通安全: "traffic_safety",
  交通: "traffic_safety",
  防溺水: "anti_drowning",
  涉水安全: "anti_drowning",
  防欺凌: "anti_bullying",
  欺凌防护: "anti_bullying",
  网络安全: "network_security",
  网络风险: "network_security",
  消防安全: "fire_emergency_safety",
  消防: "fire_emergency_safety",
  食品安全: "food_safety",
  居家安全: "home_safety",
  家庭安全: "home_safety",
  防走失: "anti_abduction",
  防拐骗: "anti_abduction",
  防磕碰: "activity_sports_safety",
  社会实践安全: "holiday_travel_safety",
  假期出行安全: "holiday_travel_safety",
  心理健康: "mental_health",
  防诈骗: "anti_fraud",
  实验室基础风险: "lab_safety",
  地质灾害: "geological_disaster_safety"
};

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function clone(value) {
  return JSON.parse(JSON.stringify(value || {}));
}

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeRegionLabel(value) {
  return normalizeText(value).replace(/\s+/g, "");
}

function isObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function hasPackProfileContent(packProfile) {
  return isObject(packProfile) && Object.keys(packProfile).length > 0;
}

function buildRegionLabelAliases(label) {
  const normalized = normalizeRegionLabel(label);
  if (!normalized) {
    return [];
  }

  const aliases = new Set([normalized]);
  const stripped = normalized.replace(/(省|市|自治区|特别行政区|自治州|地区|盟)$/u, "");
  if (stripped && stripped !== normalized) {
    aliases.add(stripped);
  }

  return Array.from(aliases);
}

function registerRegionCodeByLabel(index, label, code) {
  const normalizedCode = normalizeText(code);
  if (!normalizedCode) {
    return;
  }

  for (const alias of buildRegionLabelAliases(label)) {
    if (!index[alias]) {
      index[alias] = normalizedCode;
    }
  }
}

function listJsonFiles(directoryPath) {
  try {
    return fs.readdirSync(directoryPath)
      .filter((fileName) => fileName.endsWith(".json"))
      .map((fileName) => path.join(directoryPath, fileName));
  } catch (_error) {
    return [];
  }
}

function readJsonFile(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch (_error) {
    return null;
  }
}

let cachedSupplementalRegionIdentityIndex = null;

function loadSupplementalRegionIdentityIndex() {
  if (cachedSupplementalRegionIdentityIndex) {
    return clone(cachedSupplementalRegionIdentityIndex);
  }

  const provinceCodeByLabel = {};
  const cityCodeByLabel = {};
  const districtCodeByLabel = {};
  const sourceArtifacts = [];

  for (const filePath of listJsonFiles(SCHOOL_KNOWLEDGE_FACT_SOURCE_DIR)) {
    const payload = readJsonFile(filePath);
    const scope = payload?.scope || {};
    const provinceCode = normalizeText(scope.provinceCode);
    const cityCode = normalizeText(scope.cityCode);
    const districtCode = normalizeText(scope.districtCode);
    const provinceName = normalizeText(scope.provinceName);
    const cityName = normalizeText(scope.cityName);
    const districtName = normalizeText(scope.districtName || scope.regionName || scope.label);

    registerRegionCodeByLabel(provinceCodeByLabel, provinceName, provinceCode);
    registerRegionCodeByLabel(cityCodeByLabel, cityName, cityCode);
    registerRegionCodeByLabel(districtCodeByLabel, districtName, districtCode);

    if (provinceName || cityName || districtName) {
      sourceArtifacts.push(path.basename(filePath));
    }
  }

  cachedSupplementalRegionIdentityIndex = {
    provinceCodeByLabel,
    cityCodeByLabel,
    districtCodeByLabel,
    sourceArtifacts: unique(sourceArtifacts)
  };

  return clone(cachedSupplementalRegionIdentityIndex);
}

function deriveProvinceCodeFromLocationCode(locationCode) {
  const text = String(locationCode || "");
  if (!/^\d{6}$/.test(text)) {
    return null;
  }
  return `${text.slice(0, 2)}0000`;
}

function deriveCityCodeFromLocationCode(locationCode) {
  const text = String(locationCode || "");
  if (!/^\d{6}$/.test(text)) {
    return null;
  }
  if (text.endsWith("0000")) {
    return null;
  }
  if (text.endsWith("00")) {
    return text;
  }
  return `${text.slice(0, 4)}00`;
}

function compileRegionBindingIndex(packProfile = {}) {
  const weatherProvider = packProfile?.weatherFactProvider || packProfile?.dynamicFactProviders?.weather || {};
  const regionBindings = weatherProvider.regionBindings || {};
  const defaultLocation = weatherProvider.defaultLocation || null;
  const provinceCodeByLabel = {};
  const cityCodeByLabel = {};
  const districtCodeByLabel = {};
  const supplementalIdentityIndex = loadSupplementalRegionIdentityIndex();

  const registerLocation = (location, locationCodeOverride = null) => {
    if (!location) {
      return;
    }

    const locationCode = String(locationCodeOverride || location.locationCode || "");
    const provinceCode = deriveProvinceCodeFromLocationCode(locationCode);
    const cityCode = deriveCityCodeFromLocationCode(locationCode) || locationCode;
    const districtCode = /^\d{6}$/.test(locationCode) && !locationCode.endsWith("00") ? locationCode : null;

    registerRegionCodeByLabel(provinceCodeByLabel, location.provinceLabel, provinceCode);
    registerRegionCodeByLabel(cityCodeByLabel, location.cityLabel, cityCode);
    registerRegionCodeByLabel(districtCodeByLabel, location.regionLabel, districtCode);
    registerRegionCodeByLabel(districtCodeByLabel, location.label, districtCode);
  };

  for (const [locationCode, binding] of Object.entries(regionBindings)) {
    registerLocation(binding, locationCode);
  }
  registerLocation(defaultLocation, defaultLocation?.locationCode || null);

  for (const [label, code] of Object.entries(supplementalIdentityIndex.provinceCodeByLabel || {})) {
    if (!provinceCodeByLabel[label]) {
      provinceCodeByLabel[label] = code;
    }
  }
  for (const [label, code] of Object.entries(supplementalIdentityIndex.cityCodeByLabel || {})) {
    if (!cityCodeByLabel[label]) {
      cityCodeByLabel[label] = code;
    }
  }
  for (const [label, code] of Object.entries(supplementalIdentityIndex.districtCodeByLabel || {})) {
    if (!districtCodeByLabel[label]) {
      districtCodeByLabel[label] = code;
    }
  }

  return {
    provinceCodeByLabel,
    cityCodeByLabel,
    districtCodeByLabel,
    identityOnly: true,
    legacyLocalityRuntimeAuthorityEnabled: false,
    sourceArtifacts: {
      weatherRegionBindingsEnabled: Object.keys(regionBindings).length > 0,
      defaultLocationEnabled: Boolean(defaultLocation),
      supplementalIdentityCatalog: supplementalIdentityIndex.sourceArtifacts || []
    },
    defaultLocation: defaultLocation
      ? {
          locationCode: defaultLocation.locationCode || null,
          provinceLabel: defaultLocation.provinceLabel || null,
          cityLabel: defaultLocation.cityLabel || null,
          regionLabel: defaultLocation.regionLabel || null
        }
      : null
  };
}

function compilePrepareAdmissionPlan(policy = {}) {
  return {
    hardRequiredFields: Array.isArray(policy.hardRequiredFields) ? policy.hardRequiredFields.slice() : [],
    derivableFields: policy.derivableFields && typeof policy.derivableFields === "object"
      ? JSON.parse(JSON.stringify(policy.derivableFields))
      : {},
    frontendMustProvideOneOf: Array.isArray(policy.frontendMustProvideOneOf) ? policy.frontendMustProvideOneOf.slice() : [],
    optionalFields: Array.isArray(policy.optionalFields) ? policy.optionalFields.slice() : []
  };
}

function compileBusinessPromptBackbonePlanFromSource(config = {}) {
  const templates = config.templates && typeof config.templates === "object" ? config.templates : {};

  return {
    minimumScore: Number(config.minimumScore || 1),
    templatesByPackKind: Object.entries(templates).reduce((result, [packKind, template]) => {
      result[packKind] = {
        intentTerms: unique(Array.isArray(template.intentTerms) ? template.intentTerms : []),
        currentTimeTags: unique(Array.isArray(template.currentTimeTags) ? template.currentTimeTags : []),
        lengthPreferences: unique(Array.isArray(template.lengthPreferences) ? template.lengthPreferences : []),
        priority: Number(template.priority || 0),
        intentTermWeight: Number(template.intentTermWeight || 10),
        currentTimeTagWeight: Number(template.currentTimeTagWeight || 4),
        lengthPreferenceWeight: Number(template.lengthPreferenceWeight || 2),
        selectionReason: template.selectionReason || null,
        businessPromptBackboneSummary: template.businessPromptBackboneSummary || null
      };
      return result;
    }, {})
  };
}

function compileAudiencePlan(policy = {}) {
  return {
    explicitTargetAudiencePaths: Array.isArray(policy.explicitTargetAudiencePaths)
      ? policy.explicitTargetAudiencePaths.slice()
      : [],
    appellationRules: (Array.isArray(policy.appellationRules) ? policy.appellationRules : []).map((rule) => ({
      includesAny: Array.isArray(rule.includesAny) ? rule.includesAny.slice() : [],
      targetAudience: rule.targetAudience
    })),
    channelFallbackMap: {
      ...(policy.channelFallbackMap || {})
    }
  };
}

function compileTimePlan(policy = {}) {
  return JSON.parse(JSON.stringify(policy || {}));
}

function compileThemeRecommendationPlanPolicy(policy = {}) {
  return {
    defaultThemeCountByPackKind: {
      ...(policy.defaultThemeCountByPackKind || {})
    },
    tagCountThemeCountRules: (Array.isArray(policy.tagCountThemeCountRules) ? policy.tagCountThemeCountRules : [])
      .map((rule) => ({
        minTagCount: Number(rule?.minTagCount || 0),
        themeCount: Number(rule?.themeCount || 0)
      }))
      .filter((rule) => Number.isFinite(rule.minTagCount) && Number.isFinite(rule.themeCount) && rule.themeCount > 0)
      .sort((left, right) => right.minTagCount - left.minTagCount),
    themePoolsByPackKind: Object.entries(policy.themePoolsByPackKind || {}).reduce((result, [packKind, themes]) => {
      result[packKind] = unique(Array.isArray(themes) ? themes : []);
      return result;
    }, {}),
    gradeGroupBoosts: Object.entries(policy.gradeGroupBoosts || {}).reduce((result, [gradeGroup, themes]) => {
      result[gradeGroup] = unique(Array.isArray(themes) ? themes : []);
      return result;
    }, {}),
    timeSlotBoosts: Object.entries(policy.timeSlotBoosts || {}).reduce((result, [timeSlot, themes]) => {
      result[timeSlot] = unique(Array.isArray(themes) ? themes : []);
      return result;
    }, {}),
    currentTimeTagBoosts: Object.entries(policy.currentTimeTagBoosts || {}).reduce((result, [currentTimeTag, themes]) => {
      result[currentTimeTag] = unique(Array.isArray(themes) ? themes : []);
      return result;
    }, {}),
    regionPresenceBoostsByPackKind: Object.entries(policy.regionPresenceBoostsByPackKind || {}).reduce((result, [packKind, themes]) => {
      result[packKind] = unique(Array.isArray(themes) ? themes : []);
      return result;
    }, {}),
    sceneKeywordBoostRules: (Array.isArray(policy.sceneKeywordBoostRules) ? policy.sceneKeywordBoostRules : []).map((rule) => ({
      includesAny: unique(Array.isArray(rule.includesAny) ? rule.includesAny : []),
      themes: unique(Array.isArray(rule.themes) ? rule.themes : [])
    }))
  };
}

function compileGenerationPlanPolicy(policy = {}) {
  return {
    defaultThemeCountByPackKind: {
      ...(policy.defaultThemeCountByPackKind || {})
    },
    defaultContentLengthByPackKind: {
      ...(policy.defaultContentLengthByPackKind || {})
    },
    contentLengthStepPerExtraTheme: Number(policy.contentLengthStepPerExtraTheme || 0),
    displayModeByPackKind: {
      ...(policy.displayModeByPackKind || {})
    },
    perThemeSentenceRangeByPackKind: Object.entries(policy.perThemeSentenceRangeByPackKind || {}).reduce((result, [packKind, range]) => {
      result[packKind] = Array.isArray(range) ? range.map(Number).filter(Number.isFinite) : [];
      return result;
    }, {}),
    endingSummarySentenceCountByPackKind: {
      ...(policy.endingSummarySentenceCountByPackKind || {})
    }
  };
}

function compileProductionFinisherPolicy(source = {}) {
  return clone(source?.finisherPoliciesByPackKind || {});
}

function compileProductionReadinessPolicy(source = {}) {
  return clone(source?.readinessPoliciesByPackKind || {});
}

function compileRetiredLocalityPackStatus(source = {}) {
  const runtimePolicy = source.runtimePolicy || {};
  const retainedMaterialGroups = Array.isArray(source.retainedMaterialGroups)
    ? source.retainedMaterialGroups
    : [];

  return {
    schemaVersion: "school_retired_locality_pack_status_compiled_v1",
    sourceArtifact: "retired-locality-pack-manifest.v1.json",
    status: source.status || "retired_from_runtime_authority",
    trustedForRuntime: false,
    supersededBy: source.supersededBy || "scene-bundle-locality-overlay.v1.json",
    oldLocalityPackRuntimeAuthorityEnabled: false,
    compileAsRuntimeAuthority: false,
    requestTimeSelectionEnabled: false,
    candidateSelectionMode: "disabled",
    newLocalityEnhancementAuthority: runtimePolicy.newLocalityEnhancementAuthority
      || "packs/school-safety/manual-rules/scene-bundle-locality-overlay.v1.json",
    retainedMaterialGroups: retainedMaterialGroups.map((group) => ({
      groupId: group.groupId || null,
      trustedForRuntime: false,
      supersededBy: group.supersededBy || source.supersededBy || "scene-bundle-locality-overlay.v1.json",
      pathPatterns: Array.isArray(group.pathPatterns) ? group.pathPatterns.slice() : [],
      allowedUse: Array.isArray(group.allowedUse) ? group.allowedUse.slice() : [],
      forbiddenUse: Array.isArray(group.forbiddenUse) ? group.forbiddenUse.slice() : []
    })),
    deletionPolicy: clone(source.deletionPolicy || {}),
    guardrails: [
      "旧属地包只保留为历史资料、工厂夹具或测试夹具",
      "旧 city/district priority profile 不再作为请求期运行时权威",
      "旧 city/district template delta 不再作为正文模板来源",
      "新属地增强唯一方向是 scene-bundle-locality-overlay.v1.json",
      "本状态工件不得替换 compiledSceneBundlePolicy 或开启候选链"
    ]
  };
}

function compileSceneBundleAssetLayers(source = {}, runtimeThemeNormalization = {}, receptionLayer = {}) {
  const core = clone(source.core || {});
  const localityOverlay = clone(source.localityOverlay || {});
  const evidenceMap = clone(source.evidenceMap || {});
  const themeMappingByCode = new Map(
    (runtimeThemeNormalization.themeMappings || []).map((item) => [item.themeCode, item])
  );
  const readyBundles = Array.isArray(core.readyBundles) ? core.readyBundles : [];
  const pendingBundles = Array.isArray(core.pendingBundles) ? core.pendingBundles : [];
  const executableReadyBundles = readyBundles.filter((bundle) => {
    const themeMapping = themeMappingByCode.get(bundle.themeCode) || {};
    return bundle.runtimeThemeStatus === "ready"
      && Boolean(bundle.runtimeThemeId)
      && themeMapping.runtimeThemeId === bundle.runtimeThemeId
      && String(themeMapping.status || "").startsWith("confirmed");
  });

  return {
    schemaVersion: "school_scene_bundle_asset_layers_compiled_v1",
    sourceArtifact: "compiledSceneBundleAssetLayers",
    runtimeStatus: "precompiled_assets_only",
    authority: {
      runtimeAuthority: "compiledSceneBundleAssetLayers",
      requestTimeSelectionEnabled: false,
      compileBoundary: "pack_and_dpf_only",
      trustedForRuntime: false
    },
    receptionLayerSummary: {
      trustedForRuntime: Boolean(receptionLayer.trustedForRuntime),
      uniqueReferenceEntry: receptionLayer.uniqueReferenceEntry || null
    },
    readyBundleIds: executableReadyBundles.map((bundle) => bundle.bundleId),
    pendingBundleIds: pendingBundles.map((bundle) => bundle.bundleId),
    pendingThemeCodes: pendingBundles.map((bundle) => bundle.themeCode),
    executableReadyBundles,
    pendingBundles,
    localityOverlays: Array.isArray(localityOverlay.overlays) ? localityOverlay.overlays : [],
    evidenceEntries: Array.isArray(evidenceMap.evidenceEntries) ? evidenceMap.evidenceEntries : [],
    compileGuardrails: [
      "pending 主题不得被编译为 ready 可执行 bundle",
      "属地增强只保留为 overlay，不进入固定城市规则",
      "证据映射只作编译追溯，不进入正文生成",
      "本轮不替换 task_306 的 compiledSceneBundlePolicy"
    ]
  };
}

function buildIndexByBundleId(items = [], bundleIdSelector) {
  return (Array.isArray(items) ? items : []).reduce((result, item) => {
    const bundleIds = unique(bundleIdSelector(item));
    for (const bundleId of bundleIds) {
      if (!result[bundleId]) {
        result[bundleId] = [];
      }
      result[bundleId].push(clone(item));
    }
    return result;
  }, {});
}

function buildIndexByThemeCode(items = [], themeCodeSelector) {
  return (Array.isArray(items) ? items : []).reduce((result, item) => {
    const themeCodes = unique(themeCodeSelector(item));
    for (const themeCode of themeCodes) {
      if (!result[themeCode]) {
        result[themeCode] = [];
      }
      result[themeCode].push(clone(item));
    }
    return result;
  }, {});
}

function compileCandidateBundle(bundle = {}) {
  const contentCandidates = bundle.contentCandidates || {};

  return {
    bundleId: bundle.bundleId || null,
    themeCode: bundle.themeCode || null,
    runtimeThemeId: bundle.runtimeThemeId || null,
    runtimeThemeStatus: bundle.runtimeThemeStatus || null,
    packKinds: unique(bundle.packKinds || []),
    deliveryModes: unique(bundle.deliveryModes || []),
    gradeBands: unique(bundle.gradeBands || []),
    dateRoles: unique(bundle.dateRoles || []),
    weatherRoles: unique(bundle.weatherRoles || []),
    localityRoleRefs: unique(bundle.localityRoleRefs || []),
    priority: Number(bundle.priority || 0),
    primaryRiskScene: bundle.primaryRiskScene || null,
    secondarySceneHints: unique(bundle.secondarySceneHints || []),
    contentCandidates: {
      actionPoints: unique(contentCandidates.actionPoints || []),
      parentResponsibilityPoints: unique(contentCandidates.parentResponsibilityPoints || [])
    },
    referenceOnlyContent: {
      teacherLeadPoints: unique(contentCandidates.teacherLeadPoints || [])
    },
    referenceOnlyFields: unique(bundle.referenceOnlyFields || []),
    forbiddenRuntimeAssumptions: unique(bundle.forbiddenRuntimeAssumptions || []),
    sourceMaterialRefs: unique(bundle.sourceMaterialRefs || [])
  };
}

function compileSceneBundleCandidateLayers(source = {}, runtimeThemeNormalization = {}, receptionLayer = {}) {
  const core = clone(source.core || {});
  const localityOverlay = clone(source.localityOverlay || {});
  const evidenceMap = clone(source.evidenceMap || {});
  const candidateRuntimeGate = clone(source.candidateRuntimeGate || {
    requestTimeSelectionEnabled: false,
    defaultMode: "disabled",
    allowedModes: ["disabled", "simulation_only"],
    forbiddenModes: ["runtime_replace", "runtime_merge"],
    requiredBeforeRuntimeEnable: []
  });
  const themeMappingByCode = new Map(
    (runtimeThemeNormalization.themeMappings || []).map((item) => [item.themeCode, item])
  );
  const readyBundles = Array.isArray(core.readyBundles) ? core.readyBundles : [];
  const pendingBundles = Array.isArray(core.pendingBundles) ? core.pendingBundles : [];
  const candidateBundles = readyBundles
    .filter((bundle) => {
      const themeMapping = themeMappingByCode.get(bundle.themeCode) || {};
      return bundle.runtimeThemeStatus === "ready"
        && Boolean(bundle.runtimeThemeId)
        && themeMapping.runtimeThemeId === bundle.runtimeThemeId
        && String(themeMapping.status || "").startsWith("confirmed");
    })
    .map(compileCandidateBundle);
  const candidateThemeCodes = new Set(candidateBundles.map((bundle) => bundle.themeCode));
  const overlays = Array.isArray(localityOverlay.overlays) ? localityOverlay.overlays : [];
  const evidenceEntries = Array.isArray(evidenceMap.evidenceEntries) ? evidenceMap.evidenceEntries : [];
  const pendingThemeCodes = unique([
    ...pendingBundles.map((bundle) => bundle.themeCode),
    ...(runtimeThemeNormalization.themeMappings || [])
      .filter((item) => !String(item.status || "").startsWith("confirmed"))
      .map((item) => item.themeCode)
  ]);

  return {
    schemaVersion: "school_scene_bundle_candidate_layers_v1",
    sourceArtifact: "compiledSceneBundleCandidateLayers",
    requestTimeSelectionEnabled: false,
    candidateSelectionMode: "disabled",
    candidateRuntimeGate: {
      ...candidateRuntimeGate,
      requestTimeSelectionEnabled: false,
      defaultMode: "disabled",
      allowedModes: ["disabled", "simulation_only"],
      forbiddenModes: unique([
        ...(candidateRuntimeGate.forbiddenModes || []),
        "runtime_replace",
        "runtime_merge"
      ])
    },
    readyBundleCount: candidateBundles.length,
    pendingBundleCount: pendingBundles.length,
    readyThemeCodes: unique(candidateBundles.map((bundle) => bundle.themeCode)),
    pendingThemeCodes,
    candidateBundles,
    pendingBundles: pendingBundles.map((bundle) => ({
      bundleId: bundle.bundleId || null,
      themeCode: bundle.themeCode || null,
      runtimeThemeId: bundle.runtimeThemeId || null,
      runtimeThemeStatus: bundle.runtimeThemeStatus || "pending",
      pendingReason: themeMappingByCode.get(bundle.themeCode)?.status || "pending_manual_confirmation",
      sourceMaterialRefs: unique(bundle.sourceMaterialRefs || [])
    })),
    localityOverlayIndex: {
      byBundleId: buildIndexByBundleId(overlays, (overlay) => overlay.appliesToBundleIds || []),
      byLocalityRole: buildIndexByThemeCode(overlays, (overlay) => overlay.localityRoles || [])
    },
    evidenceIndex: {
      byBundleId: buildIndexByBundleId(evidenceEntries, (entry) => entry.appliesToBundleIds || []),
      byThemeCode: buildIndexByThemeCode(evidenceEntries, (entry) => entry.appliesToThemeCodes || [])
    },
    guardrails: [
      "requestTimeSelectionEnabled 必须保持 false",
      "candidateSelectionMode 默认 disabled，只允许测试或模拟读取",
      "pending 主题不得进入 candidateBundles",
      "天气、日期、属地不得切换前端显式主题",
      "evidenceIndex 只作审计，不进入正文候选",
      "本工件不得替换 task_306 的 compiledSceneBundlePolicy"
    ],
    compileWarnings: [
      ...pendingThemeCodes.map((themeCode) => `${themeCode} 仍为 pending，不进入 ready 候选`),
      ...readyBundles
        .filter((bundle) => !candidateThemeCodes.has(bundle.themeCode))
        .map((bundle) => `${bundle.themeCode} 未通过工程 runtimeThemeId 映射确认`)
    ],
    receptionLayerSummary: {
      trustedForRuntime: Boolean(receptionLayer.trustedForRuntime),
      uniqueReferenceEntry: receptionLayer.uniqueReferenceEntry || null
    }
  };
}

function resolveThemeAlias(themeLabel, themeCatalogByAlias = {}) {
  const normalized = normalizeText(themeLabel);
  if (!normalized) {
    return null;
  }

  return THEME_ALIAS_TO_ID[normalized]
    || themeCatalogByAlias[normalized]
    || null;
}

function buildThemeCatalogByAlias(manualPolicy = {}) {
  const result = {};
  for (const item of manualPolicy.themeActionBoundaryCatalog || []) {
    const themeId = item.themeId || null;
    if (!themeId) {
      continue;
    }
    for (const alias of [
      item.displayName,
      item.guideThemeLabel,
      ...(Array.isArray(item.coreRiskFocus) ? item.coreRiskFocus : [])
    ]) {
      const normalized = normalizeText(alias);
      if (normalized) {
        result[normalized] = themeId;
      }
    }
  }
  return result;
}

function compilePackKindPolicy(manualPolicy = {}) {
  const packKindPolicies = manualPolicy.packKindPolicies || {};
  const tagCountInterpretation = manualPolicy.tagCountInterpretation || {};

  return Object.entries(packKindPolicies).reduce((result, [packKind, policy]) => {
    result[packKind] = {
      packKind,
      positioning: policy.positioning || null,
      executionWindow: policy.executionWindow || null,
      goal: policy.goal || null,
      themeCount: clone(policy.themeCount || {}),
      maxCoreActionPoints: Number.isFinite(Number(policy.maxCoreActionPoints))
        ? Number(policy.maxCoreActionPoints)
        : null,
      targetWordCount: Number.isFinite(Number(policy.targetWordCount))
        ? Number(policy.targetWordCount)
        : null,
      maxWordCount: Number.isFinite(Number(policy.maxWordCount))
        ? Number(policy.maxWordCount)
        : null,
      wordCountTolerancePercent: Number.isFinite(Number(policy.wordCountTolerancePercent))
        ? Number(policy.wordCountTolerancePercent)
        : 0,
      requiredModules: Array.isArray(policy.requiredModules) ? policy.requiredModules.slice() : [],
      optionalModules: Array.isArray(policy.optionalModules) ? policy.optionalModules.slice() : [],
      structureContract: Array.isArray(policy.structureContract) ? policy.structureContract.slice() : [],
      toneContract: Array.isArray(policy.toneContract) ? policy.toneContract.slice() : [],
      forbiddenPatterns: Array.isArray(policy.forbiddenPatterns) ? policy.forbiddenPatterns.slice() : [],
      homeSchoolBoundary: Array.isArray(policy.homeSchoolBoundary) ? policy.homeSchoolBoundary.slice() : [],
      managementOnlyRequirements: Array.isArray(policy.managementOnlyRequirements)
        ? policy.managementOnlyRequirements.slice()
        : [],
      tagCountInterpretation: clone(tagCountInterpretation[packKind] || {})
    };
    return result;
  }, {});
}

function compilePrimaryScenePolicy(manualPolicy = {}, gradeCatalog = {}) {
  const packKindPolicies = manualPolicy.packKindPolicies || {};

  return Object.entries(packKindPolicies).reduce((result, [packKind, policy]) => {
    const semanticMeaning = manualPolicy.tagCountInterpretation?.[packKind]?.semanticMeaning || null;
    result[packKind] = {
      packKind,
      primarySceneMode: packKind === "dismissal_1m" ? "single_primary_scene" : "structured_multi_scene",
      semanticMeaning,
      allowParallelThemes: packKind !== "dismissal_1m",
      maxVisibleThemes: packKind === "dismissal_1m" ? 1 : Number(policy?.themeCount?.max || 0) || null,
      sourcePriority: [
        "p0_p1_dynamic_signal",
        "scene_keyword",
        "grade_risk_pool",
        "time_window",
        "locality_background",
        "seasonal_weather_background"
      ],
      gradeRiskPools: Object.entries(gradeCatalog).reduce((poolResult, [gradeBand, gradePolicy]) => {
        poolResult[gradeBand] = Array.isArray(gradePolicy.riskFocusThemeIds)
          ? gradePolicy.riskFocusThemeIds.slice()
          : [];
        return poolResult;
      }, {})
    };
    return result;
  }, {});
}

function compileActionBoundaryCatalog(manualPolicy = {}) {
  const catalog = Array.isArray(manualPolicy.themeActionBoundaryCatalog)
    ? manualPolicy.themeActionBoundaryCatalog
    : [];

  return catalog.reduce((result, item) => {
    if (!item?.themeId) {
      return result;
    }

    result[item.themeId] = {
      themeId: item.themeId,
      displayName: item.displayName || item.themeId,
      guideThemeLabel: item.guideThemeLabel || null,
      applicablePackKinds: Array.isArray(item.applicablePackKinds) ? item.applicablePackKinds.slice() : [],
      coreRiskFocus: Array.isArray(item.coreRiskFocus) ? item.coreRiskFocus.slice() : [],
      allowedActionSemantics: Array.isArray(item.allowedActionSemantics) ? item.allowedActionSemantics.slice() : [],
      forbiddenOverreach: Array.isArray(item.forbiddenOverreach) ? item.forbiddenOverreach.slice() : [],
      minimumExpressionShape: Array.isArray(item.minimumExpressionShape) ? item.minimumExpressionShape.slice() : [],
      gradeBiasNotes: Array.isArray(item.gradeBiasNotes) ? item.gradeBiasNotes.slice() : [],
      themeKeywords: unique([
        item.displayName,
        item.guideThemeLabel,
        ...(Array.isArray(item.coreRiskFocus) ? item.coreRiskFocus : []),
        ...(Array.isArray(item.allowedActionSemantics) ? item.allowedActionSemantics : [])
      ])
    };
    return result;
  }, {});
}

function compileActionPointExpressionCatalog(packProfile = {}) {
  const requiredPointVariants = isObject(packProfile?.requiredPointVariants)
    ? packProfile.requiredPointVariants
    : {};

  return Object.entries(requiredPointVariants).reduce((result, [pointId, variants]) => {
    const normalizedPointId = normalizeText(pointId);
    if (!normalizedPointId) {
      return result;
    }

    const texts = unique(
      (Array.isArray(variants) ? variants : [])
        .map((item) => normalizeText(item))
        .filter(Boolean)
    );
    if (texts.length === 0) {
      return result;
    }

    result[normalizedPointId] = {
      pointId: normalizedPointId,
      themeId: normalizedPointId.includes(".")
        ? normalizeText(normalizedPointId.split(".")[0])
        : null,
      canonicalText: texts[0],
      variants: texts.slice(0, 8),
      sourceArtifact: "school-safety-pack-profile-v1.requiredPointVariants"
    };
    return result;
  }, {});
}

function compileStructureModules(packKindPolicy = {}) {
  return Object.entries(packKindPolicy).reduce((result, [packKind, policy]) => {
    result[packKind] = {
      packKind,
      requiredModules: Array.isArray(policy.requiredModules) ? policy.requiredModules.slice() : [],
      optionalModules: Array.isArray(policy.optionalModules) ? policy.optionalModules.slice() : [],
      structureContract: Array.isArray(policy.structureContract) ? policy.structureContract.slice() : [],
      toneContract: Array.isArray(policy.toneContract) ? policy.toneContract.slice() : []
    };
    return result;
  }, {});
}

function compileGradeAdaptationPolicy(manualPolicy = {}) {
  const themeCatalogByAlias = buildThemeCatalogByAlias(manualPolicy);

  return (Array.isArray(manualPolicy.gradeAdaptationPolicy) ? manualPolicy.gradeAdaptationPolicy : []).reduce((result, item) => {
    if (!item?.gradeBand) {
      return result;
    }

    result[item.gradeBand] = {
      gradeBand: item.gradeBand,
      displayName: item.displayName || item.gradeBand,
      riskFocus: Array.isArray(item.riskFocus) ? item.riskFocus.slice() : [],
      riskFocusThemeIds: unique(
        (item.riskFocus || [])
          .map((label) => resolveThemeAlias(label, themeCatalogByAlias))
          .filter(Boolean)
      ),
      languageRequirements: Array.isArray(item.languageRequirements) ? item.languageRequirements.slice() : [],
      mustDo: Array.isArray(item.mustDo) ? item.mustDo.slice() : [],
      mustAvoid: Array.isArray(item.mustAvoid) ? item.mustAvoid.slice() : [],
      packKindLimits: clone(item.packKindLimits || {})
    };
    return result;
  }, {});
}

function compileWeatherRolePolicy(manualPolicy = {}) {
  const policy = clone(manualPolicy.weatherRolePolicy || {});
  policy.priorityLayers = Array.isArray(policy.priorityLayers)
    ? policy.priorityLayers.map((item) => ({
        priority: item.priority || null,
        signalTypes: Array.isArray(item.signalTypes) ? item.signalTypes.slice() : [],
        allowedInfluence: Array.isArray(item.allowedInfluence) ? item.allowedInfluence.slice() : [],
        forbiddenInfluence: Array.isArray(item.forbiddenInfluence) ? item.forbiddenInfluence.slice() : []
      }))
    : [];
  return policy;
}

function compileLocalityExpressionPolicy(manualPolicy = {}) {
  return clone(manualPolicy.localityExpressionPolicy || {});
}

function compileAudienceModePolicy(manualPolicy = {}) {
  const entries = Array.isArray(manualPolicy.audienceModePolicy)
    ? manualPolicy.audienceModePolicy
    : [];

  return entries.reduce((result, item) => {
    if (!item?.mode) {
      return result;
    }

    result[item.mode] = {
      mode: item.mode,
      positioning: item.positioning || null,
      whenToUse: Array.isArray(item.whenToUse) ? item.whenToUse.slice() : [],
      mustContain: Array.isArray(item.mustContain) ? item.mustContain.slice() : [],
      mustAvoid: Array.isArray(item.mustAvoid) ? item.mustAvoid.slice() : []
    };
    return result;
  }, {});
}

function buildDraftCheckTargetsByPackKind(draftCheckPolicyMatrix = {}) {
  return Object.entries(draftCheckPolicyMatrix.contractsByPackKind || {}).reduce((result, [packKind, contract]) => {
    const defaultScenario = contract?.scenarios?.default
      || contract?.scenarios?.traffic_safety
      || Object.values(contract?.scenarios || {})[0]
      || {};
    const validationMatrix = defaultScenario.validationMatrix || {};
    result[packKind] = {
      packKind,
      sourceArtifact: "compiledDraftCheckPolicyMatrix",
      scenario: contract?.scenarios?.default ? "default" : (contract?.scenarios?.traffic_safety ? "traffic_safety" : "first_available"),
      strictImmutableKinds: Array.isArray(defaultScenario.strictImmutableKinds)
        ? defaultScenario.strictImmutableKinds.slice()
        : [],
      issueTypes: unique(
        Object.values(validationMatrix)
          .map((rule) => rule?.issueType)
          .filter(Boolean)
      ),
      validationKeys: Object.keys(validationMatrix)
    };
    return result;
  }, {});
}

function compileSceneBundlePolicy(source = {}, compiled = {}) {
  const compiledPackKindPolicy = compiled.compiledPackKindPolicy || {};
  const compiledPrimaryScenePolicy = compiled.compiledPrimaryScenePolicy || {};
  const compiledActionBoundaryCatalog = compiled.compiledActionBoundaryCatalog || {};
  const compiledDraftCheckPolicyMatrix = compiled.compiledDraftCheckPolicyMatrix || {};

  return {
    schemaVersion: source.schemaVersion || "school_safety_scene_bundle_policy_v1",
    authority: clone(source.authority || {
      runtimeAuthority: "compiledSceneBundlePolicy",
      legacyRuleMode: "source_material_or_compatibility_mapping"
    }),
    fieldAuthorities: clone(source.fieldAuthorities || {}),
    packKindSceneContracts: Object.entries(compiledPackKindPolicy).reduce((result, [packKind, policy]) => {
      const primaryScenePolicy = compiledPrimaryScenePolicy[packKind] || {};
      result[packKind] = {
        packKind,
        positioning: policy.positioning || null,
        executionWindow: policy.executionWindow || null,
        tagCountSemanticMeaning: policy.tagCountInterpretation?.semanticMeaning || null,
        primarySceneMode: primaryScenePolicy.primarySceneMode || null,
        allowParallelThemes: Boolean(primaryScenePolicy.allowParallelThemes),
        themeCount: clone(policy.themeCount || {}),
        maxCoreActionPoints: policy.maxCoreActionPoints || null,
        requiredModules: Array.isArray(policy.requiredModules) ? policy.requiredModules.slice() : [],
        optionalModules: Array.isArray(policy.optionalModules) ? policy.optionalModules.slice() : [],
        structureContract: Array.isArray(policy.structureContract) ? policy.structureContract.slice() : [],
        toneContract: Array.isArray(policy.toneContract) ? policy.toneContract.slice() : [],
        forbiddenPatterns: Array.isArray(policy.forbiddenPatterns) ? policy.forbiddenPatterns.slice() : []
      };
      return result;
    }, {}),
    themeActionCatalog: Object.entries(compiledActionBoundaryCatalog).reduce((result, [themeId, item]) => {
      result[themeId] = {
        themeId,
        displayName: item.displayName || themeId,
        guideThemeLabel: item.guideThemeLabel || null,
        applicablePackKinds: Array.isArray(item.applicablePackKinds) ? item.applicablePackKinds.slice() : [],
        coreRiskFocus: Array.isArray(item.coreRiskFocus) ? item.coreRiskFocus.slice() : [],
        allowedActionSemantics: Array.isArray(item.allowedActionSemantics) ? item.allowedActionSemantics.slice() : [],
        forbiddenOverreach: Array.isArray(item.forbiddenOverreach) ? item.forbiddenOverreach.slice() : [],
        minimumExpressionShape: Array.isArray(item.minimumExpressionShape) ? item.minimumExpressionShape.slice() : [],
        themeKeywords: Array.isArray(item.themeKeywords) ? item.themeKeywords.slice() : []
      };
      return result;
    }, {}),
    gradeAdaptationPolicy: clone(compiled.compiledGradeAdaptationPolicy || {}),
    weatherRolePolicy: {
      ...clone(source.weatherRolePolicy || {}),
      compiledPriorityLayers: clone(compiled.compiledWeatherRolePolicy?.priorityLayers || []),
      defaultGuardrails: Array.isArray(compiled.compiledWeatherRolePolicy?.defaultGuardrails)
        ? compiled.compiledWeatherRolePolicy.defaultGuardrails.slice()
        : []
    },
    localityRolePolicy: {
      ...clone(source.localityRolePolicy || {}),
      expressionPolicy: clone(compiled.compiledLocalityExpressionPolicy || {})
    },
    dateRolePolicy: clone(source.dateRolePolicy || {}),
    audienceModePolicy: clone(compiled.compiledAudienceModePolicy || {}),
    deliveryModePolicy: clone(source.deliveryModePolicy || {}),
    expressionHintPolicy: clone(source.expressionHintPolicy || {}),
    draftCheckTargetsByPackKind: buildDraftCheckTargetsByPackKind(compiledDraftCheckPolicyMatrix),
    singleRuntimeAuthorityChecks: Array.isArray(source.singleRuntimeAuthorityChecks)
      ? source.singleRuntimeAuthorityChecks.map((item) => ({ ...item }))
      : []
  };
}

function buildThemeKeywordsFromCatalog(actionCatalog = {}) {
  return Object.entries(actionCatalog).reduce((result, [themeId, item]) => {
    result[themeId] = Array.isArray(item.themeKeywords) ? item.themeKeywords.slice(0, 12) : [];
    return result;
  }, {});
}

function buildDraftCheckContracts(manualPolicy = {}, actionCatalog = {}, packProfile = {}) {
  const themeKeywords = buildThemeKeywordsFromCatalog(actionCatalog);
  const packKindPolicies = manualPolicy.packKindPolicies || {};
  const sourceDismissalContract = packProfile?.trAuthoringPrompt?.draftCheckContracts?.dismissal_1m?.scenarios?.traffic_safety || {};
  const dismissalPolicy = packKindPolicies.dismissal_1m || {};
  const weeklyPolicy = packKindPolicies.weekly_5m || {};
  const holidayPolicy = packKindPolicies.holiday_30m || {};

  return {
    dismissal_1m: {
      strictImmutableKinds: [],
      scenarios: {
        traffic_safety: {
          strictImmutableKinds: Array.isArray(sourceDismissalContract.strictImmutableKinds)
            ? sourceDismissalContract.strictImmutableKinds.slice()
            : [],
          titlePolicy: clone(sourceDismissalContract.titlePolicy || {
            mode: "dynamic_validation",
            allowRewrite: true,
            summary: "1分钟提醒标题按动态标题规则校验，不按旧标题原文锁定。"
          }),
          dynamicTitleSpec: clone(sourceDismissalContract.dynamicTitleSpec || {
            keywordsAny: ["提醒", "安全"],
            maxLength: 14,
            summary: "标题要短、清楚，能看出安全提醒属性。"
          }),
          exactRequired: Array.isArray(sourceDismissalContract.exactRequired)
            ? sourceDismissalContract.exactRequired.slice()
            : [],
          semanticRequired: Array.isArray(sourceDismissalContract.semanticRequired)
            ? sourceDismissalContract.semanticRequired.slice()
            : [],
          actionBoundaryRequired: Array.isArray(sourceDismissalContract.actionBoundaryRequired)
            ? sourceDismissalContract.actionBoundaryRequired.slice()
            : [],
          forbidden: unique([
            ...(Array.isArray(sourceDismissalContract.forbidden) ? sourceDismissalContract.forbidden : []),
            ...(dismissalPolicy.forbiddenPatterns || [])
          ]),
          optional: unique([
            ...(Array.isArray(sourceDismissalContract.optional) ? sourceDismissalContract.optional : []),
            ...(dismissalPolicy.optionalModules || [])
          ]),
          validationMatrix: {
            ...(sourceDismissalContract.validationMatrix || {}),
            packkindScene: {
              issueType: "packkind_scene_mismatch",
              severity: "P1",
              summary: "1分钟提醒必须围绕单主风险场景展开。"
            },
            singleSceneLimit: {
              issueType: "dismissal_topic_overexpanded",
              severity: "P1",
              summary: "1分钟提醒不能扩成多个并列主题。",
              maxVisibleThemes: 1,
              themeKeywords
            },
            actionPointLimit: {
              issueType: "action_point_limit_exceeded",
              severity: "P1",
              summary: "1分钟提醒动作点不能超过当前 1530 合同上限。",
              useRequestedActionPointCount: true,
              hardCap: Number(dismissalPolicy.maxCoreActionPoints || 3)
            },
            localityExpression: {
              issueType: "locality_expression_overclaim",
              severity: "P2",
              summary: "属地表达超出允许边界，出现了过度推断或具体地点编造。",
              forbiddenPhrases: Array.isArray(manualPolicy.localityExpressionPolicy?.forbiddenPractices)
                ? manualPolicy.localityExpressionPolicy.forbiddenPractices.slice()
                : []
            },
            audienceMode: {
              issueType: "audience_mode_mismatch",
              severity: "P2",
              summary: "1分钟提醒应保持学生动作提醒加轻量家长承接，不应变成纯家长任务单。",
              studentFirstKeywordGroups: [["先", "不", "别", "慢一点", "看清", "按约定"]],
              parentFollowupKeywordGroups: [["家长", "回家后", "接送", "陪同", "看护", "提醒"]]
            },
            toneFit: {
              issueType: "tone_fit_missing",
              severity: "P2",
              summary: "1分钟提醒语气不符合老师即时提醒的表达边界。",
              forbiddenPhrases: unique([
                ...(sourceDismissalContract.validationMatrix?.parentGroupTone?.forbiddenPhrases || []),
                "工作部署",
                "专项治理",
                "现通知如下"
              ])
            }
          }
        }
      }
    },
    weekly_5m: {
      strictImmutableKinds: [],
      scenarios: {
        default: {
          strictImmutableKinds: [],
          titlePolicy: {
            mode: "dynamic_validation",
            allowRewrite: true,
            summary: "weekly_5m 标题按动态标题校验。"
          },
          dynamicTitleSpec: {
            keywordsAny: ["提醒", "安全", "周"],
            maxLength: 16,
            summary: "周提醒标题要能看出周度提醒属性。"
          },
          exactRequired: [],
          semanticRequired: [],
          actionBoundaryRequired: [],
          forbidden: Array.isArray(weeklyPolicy.forbiddenPatterns) ? weeklyPolicy.forbiddenPatterns.slice() : [],
          optional: Array.isArray(weeklyPolicy.optionalModules) ? weeklyPolicy.optionalModules.slice() : [],
          validationMatrix: {
            packkindScene: {
              issueType: "packkind_scene_mismatch",
              severity: "P1",
              summary: "weekly_5m 必须体现周度回看与周末前提醒。"
            },
            weeklyRecap: {
              issueType: "weekly_recap_missing",
              severity: "P1",
              summary: "weekly_5m 缺少本周复盘信号。",
              keywordsAny: ["本周", "这周", "一周", "回看", "回顾"]
            },
            homeSchoolReminder: {
              issueType: "home_school_reminder_missing",
              severity: "P1",
              summary: "weekly_5m 必须带家校承接提醒。",
              keywordGroups: [
                ["家长", "家庭", "回家后", "周末"],
                ["提醒", "看护", "配合", "再问一句", "一起"]
              ]
            },
            weatherRole: {
              issueType: "weather_role_mismatch",
              severity: "P2",
              summary: "天气角色与已编译天气层级不一致。",
              keywordsAny: ["天气", "预警", "雷雨", "暴雨", "大风", "高温", "积水"]
            },
            localityExpression: {
              issueType: "locality_expression_overclaim",
              severity: "P2",
              summary: "属地表达超出允许边界。",
              forbiddenPhrases: Array.isArray(manualPolicy.localityExpressionPolicy?.forbiddenPractices)
                ? manualPolicy.localityExpressionPolicy.forbiddenPractices.slice()
                : []
            },
            audienceMode: {
              issueType: "audience_mode_mismatch",
              severity: "P2",
              summary: "weekly_5m 要先写学生边界，再写家长承接。",
              studentFirstKeywordGroups: [["学生", "孩子", "同学", "大家"], ["注意", "记住", "别", "不"]],
              parentFollowupKeywordGroups: [["家长", "家庭", "回家后", "周末"], ["提醒", "看护", "关注", "配合"]]
            },
            toneFit: {
              issueType: "tone_fit_missing",
              severity: "P2",
              summary: "weekly_5m 语气偏离老师周度提醒口吻。",
              forbiddenPhrases: ["现通知如下", "工作总结", "台账", "专项整治", "栏目播报"]
            }
          }
        }
      }
    },
    holiday_30m: {
      strictImmutableKinds: [],
      scenarios: {
        default: {
          strictImmutableKinds: [],
          titlePolicy: {
            mode: "dynamic_validation",
            allowRewrite: true,
            summary: "holiday_30m 标题按动态标题校验。"
          },
          dynamicTitleSpec: {
            keywordsAny: ["提醒", "安全", "假期", "假前"],
            maxLength: 18,
            summary: "假前专题标题要短而清楚。"
          },
          exactRequired: [],
          semanticRequired: [],
          actionBoundaryRequired: [],
          forbidden: Array.isArray(holidayPolicy.forbiddenPatterns) ? holidayPolicy.forbiddenPatterns.slice() : [],
          optional: Array.isArray(holidayPolicy.optionalModules) ? holidayPolicy.optionalModules.slice() : [],
          validationMatrix: {
            packkindScene: {
              issueType: "packkind_scene_mismatch",
              severity: "P1",
              summary: "holiday_30m 必须是系统性专题提醒，而不是单段普通通知。"
            },
            holidayRequiredModules: {
              issueType: "holiday_required_module_missing",
              severity: "P1",
              summary: "holiday_30m 缺少四大核心模块。",
              moduleRules: [
                {
                  module: "风险警示",
                  keywordGroups: [["风险", "危险", "高发"], ["提醒", "警惕", "留意", "注意"]]
                },
                {
                  module: "行为规范",
                  keywordGroups: [["不", "别", "禁止", "不要"], ["做到", "遵守", "规范", "边界"]]
                },
                {
                  module: "应急处置",
                  keywordGroups: [["如果", "遇到", "发现", "一旦"], ["先", "立即", "马上", "呼救", "求助"]]
                },
                {
                  module: "家校责任",
                  keywordGroups: [["家长", "家庭", "学校", "老师"], ["提醒", "监护", "配合", "责任"]]
                }
              ]
            },
            weatherRole: {
              issueType: "weather_role_mismatch",
              severity: "P2",
              summary: "天气角色与已编译天气层级不一致。",
              keywordsAny: ["天气", "预警", "雷雨", "暴雨", "大风", "高温", "积水"]
            },
            localityExpression: {
              issueType: "locality_expression_overclaim",
              severity: "P2",
              summary: "属地表达超出允许边界。",
              forbiddenPhrases: Array.isArray(manualPolicy.localityExpressionPolicy?.forbiddenPractices)
                ? manualPolicy.localityExpressionPolicy.forbiddenPractices.slice()
                : []
            },
            audienceMode: {
              issueType: "audience_mode_mismatch",
              severity: "P2",
              summary: "holiday_30m 要同时保留学生动作和家长承接责任。",
              studentFirstKeywordGroups: [["学生", "孩子", "同学"], ["怎么做", "做到", "不要", "先", "记住"]],
              parentFollowupKeywordGroups: [["家长", "家庭", "监护"], ["提醒", "配合", "看护", "责任"]]
            },
            toneFit: {
              issueType: "tone_fit_missing",
              severity: "P2",
              summary: "holiday_30m 不能写成制度转发稿。",
              forbiddenPhrases: ["现通知如下", "根据文件要求", "请各班落实", "台账", "回执", "专项部署"]
            }
          }
        }
      }
    }
  };
}

function compileDraftCheckPolicyMatrix(manualPolicy = {}, actionCatalog = {}, packProfile = {}) {
  return {
    commonChecks: clone(manualPolicy.draftCheckPolicyMatrix?.commonChecks || []),
    byPackKind: clone(manualPolicy.draftCheckPolicyMatrix?.byPackKind || {}),
    contractsByPackKind: buildDraftCheckContracts(manualPolicy, actionCatalog, packProfile)
  };
}

function resolveRequestStrategySources(packProfile = {}, options = {}) {
  if (options.requestStrategySources && typeof options.requestStrategySources === "object") {
    return options.requestStrategySources;
  }
  return loadSchoolRequestStrategySources({ packProfile });
}

function resolveSchoolPackProfile(options = {}) {
  const explicitPackProfile = options.packProfile || options.packBundle?.packProfile || null;
  if (hasPackProfileContent(explicitPackProfile)) {
    return explicitPackProfile;
  }

  const activePackProfile = getActivePackProfile();
  if (hasPackProfileContent(activePackProfile)) {
    return activePackProfile;
  }

  return defaultSchoolPackProfile;
}

function compileSchoolPackRequestArtifacts(options = {}) {
  const packProfile = resolveSchoolPackProfile(options);
  const requestStrategySources = resolveRequestStrategySources(packProfile, options);
  const packKindPolicy = compilePackKindPolicy(packKindPolicyAsset);
  const actionBoundaryCatalog = compileActionBoundaryCatalog(packKindPolicyAsset);
  const actionPointExpressionCatalog = compileActionPointExpressionCatalog(packProfile);
  const gradeAdaptationPolicy = compileGradeAdaptationPolicy(packKindPolicyAsset);
  const primaryScenePolicy = compilePrimaryScenePolicy(packKindPolicyAsset, gradeAdaptationPolicy);
  const weatherRolePolicy = compileWeatherRolePolicy(packKindPolicyAsset);
  const localityExpressionPolicy = compileLocalityExpressionPolicy(packKindPolicyAsset);
  const audienceModePolicy = compileAudienceModePolicy(packKindPolicyAsset);
  const draftCheckPolicyMatrix = compileDraftCheckPolicyMatrix(packKindPolicyAsset, actionBoundaryCatalog, packProfile);
  const compiledBase = {
    compiledPackKindPolicy: packKindPolicy,
    compiledPrimaryScenePolicy: primaryScenePolicy,
    compiledActionBoundaryCatalog: actionBoundaryCatalog,
    compiledActionPointExpressionCatalog: actionPointExpressionCatalog,
    compiledGradeAdaptationPolicy: gradeAdaptationPolicy,
    compiledWeatherRolePolicy: weatherRolePolicy,
    compiledLocalityExpressionPolicy: localityExpressionPolicy,
    compiledAudienceModePolicy: audienceModePolicy,
    compiledDraftCheckPolicyMatrix: draftCheckPolicyMatrix
  };

  return {
    schemaVersion: SCHOOL_PACK_REQUEST_ARTIFACTS_SCHEMA_VERSION,
    packId: packProfile.packId || "school-safety",
    audiencePlan: compileAudiencePlan(requestStrategySources.audience || {}),
    timePlan: compileTimePlan(requestStrategySources.time || {}),
    prepareAdmissionPlan: compilePrepareAdmissionPlan(requestStrategySources.prepareAdmission || {}),
    businessPromptBackbonePlan: compileBusinessPromptBackbonePlanFromSource(requestStrategySources.businessPromptBackbone || {}),
    themeRecommendationPlanPolicy: compileThemeRecommendationPlanPolicy(requestStrategySources.themeRecommendation || {}),
    generationPlanPolicy: compileGenerationPlanPolicy(requestStrategySources.generationPlan || {}),
    regionBindingIndex: compileRegionBindingIndex(packProfile),
    compiledPackKindPolicy: packKindPolicy,
    compiledPrimaryScenePolicy: primaryScenePolicy,
    compiledActionBoundaryCatalog: actionBoundaryCatalog,
    compiledActionPointExpressionCatalog: actionPointExpressionCatalog,
    compiledStructureModules: compileStructureModules(packKindPolicy),
    compiledGradeAdaptationPolicy: gradeAdaptationPolicy,
    compiledWeatherRolePolicy: weatherRolePolicy,
    compiledLocalityExpressionPolicy: localityExpressionPolicy,
    compiledAudienceModePolicy: audienceModePolicy,
    compiledDraftCheckPolicyMatrix: draftCheckPolicyMatrix,
    compiledSceneBundlePolicy: compileSceneBundlePolicy(requestStrategySources.sceneBundle || {}, compiledBase),
    compiledSceneBundleAssetLayers: compileSceneBundleAssetLayers(
      requestStrategySources.sceneBundleAssets || {},
      requestStrategySources.runtimeThemeNormalization || {},
      requestStrategySources.receptionLayer || {}
    ),
    compiledSceneBundleCandidateLayers: compileSceneBundleCandidateLayers(
      requestStrategySources.sceneBundleAssets || {},
      requestStrategySources.runtimeThemeNormalization || {},
      requestStrategySources.receptionLayer || {}
    ),
    compiledRetiredLocalityPackStatus: compileRetiredLocalityPackStatus(
      requestStrategySources.retiredLocalityPack || {}
    ),
    compiledProductionFinisherPolicy: compileProductionFinisherPolicy(requestStrategySources.productionFinisher || {}),
    compiledProductionReadinessPolicy: compileProductionReadinessPolicy(requestStrategySources.productionFinisher || {})
  };
}

module.exports = {
  SCHOOL_PACK_REQUEST_ARTIFACTS_SCHEMA_VERSION,
  compileSchoolPackRequestArtifacts
};
