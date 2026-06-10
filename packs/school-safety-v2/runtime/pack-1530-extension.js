const SUPPORTED_PACK_KINDS = new Set([
  "dismissal_1m",
  "weekly_5m",
  "holiday_30m"
]);

const dismissalStudentOralThemeContractV2 = require("../../../docs/project-documents/school-safety-dismissal-1m-student-oral-theme-contract.v2.json");

const DISMISSAL_1M_REQUIRED_POINT_ALLOWLIST = {
  anti_bullying: [
    "anti_bullying.not_acceptable",
    "anti_bullying.seek_trusted_help"
  ],
  anti_drowning: [
    "anti_drowning.no_private_water",
    "anti_drowning.leave_dangerous_edge"
  ],
  traffic_safety: [
    "traffic_safety.road_crossing_boundary",
    "traffic_safety.pickup_route_order"
  ],
  extreme_weather_general_safety: [
    "extreme_weather_general_safety.commute_adjustment",
    "extreme_weather_general_safety.reduce_risky_outdoor_activity"
  ],
  fire_emergency_safety: [
    "fire_emergency_safety.leave_and_report_first",
    "fire_emergency_safety.electrical_device_boundary"
  ],
  food_safety: [
    "food_safety.hand_hygiene_before_eating",
    "food_safety.heat_spoilage_alert"
  ],
  home_safety: [
    "home_safety.appliance_boundary",
    "home_safety.dangerous_items_boundary"
  ]
};

function normalizeText(value) {
  return String(value || "").trim();
}

function normalizeDismissalThemeId(themeId) {
  const normalized = normalizeText(themeId);
  if (!normalized) {
    return "";
  }
  return dismissalStudentOralThemeContractV2?.themeAliases?.[normalized] || normalized;
}

function buildDismissalRequiredPointAllowlist() {
  const fromContract = {};
  const contracts = Array.isArray(dismissalStudentOralThemeContractV2?.themeContracts)
    ? dismissalStudentOralThemeContractV2.themeContracts
    : [];
  for (const contract of contracts) {
    const themeId = normalizeDismissalThemeId(contract?.themeId);
    const pointIds = Array.isArray(contract?.studentExecutableActions)
      ? contract.studentExecutableActions.map((item) => normalizeText(item?.pointId)).filter(Boolean)
      : [];
    if (themeId && pointIds.length > 0) {
      fromContract[themeId] = pointIds;
    }
  }
  return {
    ...fromContract,
    ...DISMISSAL_1M_REQUIRED_POINT_ALLOWLIST
  };
}

const WEEKLY_5M_GOVERNANCE_POINT_KEYS = new Set([
  "shared.holiday_pre_leave_education",
  "pack.1530.5m.limited_core_points"
]);

const HOLIDAY_30M_GOVERNANCE_POINT_KEYS = new Set([
  "shared.holiday_pre_leave_education",
  "shared.school_family_coordination",
  "pack.1530.30m.family_coordination",
  "pack.1530.30m.record_requirement"
]);

function dedupeStrings(items) {
  return Array.from(new Set((items || []).filter(Boolean)));
}

function parsePackKindTag(tags) {
  for (const tag of tags || []) {
    if (typeof tag !== "string") {
      continue;
    }

    const matched = tag.match(/^pack_kind:(.+)$/);
    if (matched && SUPPORTED_PACK_KINDS.has(matched[1])) {
      return matched[1];
    }
  }

  return null;
}

function getPackRequest(specialConsiderations) {
  const tags = Array.isArray(specialConsiderations) ? specialConsiderations.filter(Boolean) : [];
  const tagSet = new Set(tags);
  const packKind = parsePackKindTag(tags);
  const hasPackFamilyTag = tagSet.has("regional_or_school_pack:1530");

  return {
    packFamily: hasPackFamilyTag ? "1530" : null,
    packKind,
    explicitRequested: Boolean(hasPackFamilyTag && packKind),
    tags
  };
}

function matchesPackRuntime(entry, extension, tags) {
  const meta = entry.packRuntimeMeta;
  if (!meta?.isPackRuleAsset) {
    return true;
  }

  const request = getPackRequest(extension?.audience?.specialConsiderations);
  if (!request.explicitRequested) {
    return false;
  }

  const requiredRegionalTagRefs = meta.activationConditions?.requiredRegionalTagRefs || [];
  if (requiredRegionalTagRefs.length > 0 && !requiredRegionalTagRefs.every((tag) => tags.has(tag))) {
    return false;
  }

  if (meta.packKind && request.packKind !== meta.packKind) {
    return false;
  }

  return true;
}

function mergePackRuntimeMeta(current, entry, extension) {
  const meta = entry.packRuntimeMeta;
  if (!meta?.isPackRuleAsset) {
    return current || null;
  }

  const request = getPackRequest(extension?.audience?.specialConsiderations);
  return {
    packFamily: "1530",
    packKind: meta.packKind || current?.packKind || request.packKind || null,
    explicitRequested: request.explicitRequested,
    matchedRuleIds: dedupeStrings([...(current?.matchedRuleIds || []), entry.entryId]),
    requiredStructure: dedupeStrings([...(current?.requiredStructure || []), ...(meta.requiredStructure || [])]),
    llmHandoff: {
      renderFrameId: meta.mappingHints?.llmHandoff?.renderFrameId || current?.llmHandoff?.renderFrameId || null,
      wordLimit: meta.mappingHints?.llmHandoff?.wordLimit || current?.llmHandoff?.wordLimit || null,
      paragraphRequirement:
        meta.mappingHints?.llmHandoff?.paragraphRequirement || current?.llmHandoff?.paragraphRequirement || null,
      emphasisTags: dedupeStrings([
        ...(current?.llmHandoff?.emphasisTags || []),
        ...(meta.mappingHints?.llmHandoff?.emphasisTags || [])
      ])
    },
    draftCheck: {
      expectedIssueTypes: dedupeStrings([
        ...(current?.draftCheck?.expectedIssueTypes || []),
        ...(meta.mappingHints?.draftCheck?.expectedIssueTypes || [])
      ])
    },
    repairInstruction: {
      preferredOperations: dedupeStrings([
        ...(current?.repairInstruction?.preferredOperations || []),
        ...(meta.mappingHints?.repairInstruction?.preferredOperations || [])
      ])
    }
  };
}

function convergeRequiredPoints(requiredPoints, packRuntime, scenario) {
  if (!packRuntime?.packKind || !Array.isArray(requiredPoints)) {
    return requiredPoints || [];
  }

  if (packRuntime.packKind === "dismissal_1m") {
    const normalizedScenario = normalizeDismissalThemeId(scenario);
    const allowlist = buildDismissalRequiredPointAllowlist()[normalizedScenario];
    if (!Array.isArray(allowlist) || allowlist.length === 0) {
      return requiredPoints;
    }

    const allowed = requiredPoints.filter((item) => allowlist.includes(item.pointKey));
    return allowed;
  }

  if (packRuntime.packKind === "weekly_5m") {
    const trimmed = requiredPoints.filter((item) => !WEEKLY_5M_GOVERNANCE_POINT_KEYS.has(item.pointKey));
    return trimmed.length > 0 ? trimmed : requiredPoints;
  }

  if (packRuntime.packKind === "holiday_30m") {
    const trimmed = requiredPoints.filter((item) => !HOLIDAY_30M_GOVERNANCE_POINT_KEYS.has(item.pointKey));
    return trimmed.length > 0 ? trimmed : requiredPoints;
  }

  return requiredPoints;
}

module.exports = {
  extensionId: "school_safety_pack_1530",
  SUPPORTED_PACK_KINDS,
  getPackRequest,
  matchesPackRuntime,
  mergePackRuntimeMeta,
  convergeRequiredPoints
};
