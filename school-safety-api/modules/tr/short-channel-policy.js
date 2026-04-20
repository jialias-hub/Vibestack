const SHORT_CHANNEL_TYPES = new Set(["sms", "broadcast", "poster_copy", "parent_group"]);
const { getRequiredPointVariants } = require("./pack-execution-context");

const SHORT_CHANNEL_TARGET_WORD_LIMITS = {
  sms: {
    normal: 80,
    tight: 60,
    extreme: 45
  },
  broadcast: {
    normal: 110,
    tight: 90,
    extreme: 70
  },
  poster_copy: {
    normal: 70,
    tight: 45,
    extreme: 30
  },
  parent_group: {
    normal: 110,
    tight: 90,
    extreme: 70
  }
};

function normalizeText(text) {
  return String(text || "")
    .replace(/[，。；、：！!？?（）()\-\n\r]/g, "")
    .replace(/\s+/g, "");
}

function isShortChannel(channel) {
  return channel?.lengthBudget === "short" && SHORT_CHANNEL_TYPES.has(channel.type);
}

function getShortChannelTargetWordLimit(channelType, compressionMode) {
  return SHORT_CHANNEL_TARGET_WORD_LIMITS[channelType]?.[compressionMode] || 120;
}

function buildCanonicalFactText(binding) {
  if (!binding) {
    return "";
  }

  if (binding.factType === "emergency_contact") {
    return `${binding.value.label}：${binding.value.phoneNumber}`;
  }

  if (binding.value?.policyTitle) {
    return binding.value.documentNumber
      ? `${binding.value.policyTitle}（${binding.value.documentNumber}）`
      : binding.value.policyTitle;
  }

  return "";
}

function selectPrimaryEmergencyFact(factBindings, scenario) {
  const contacts = (factBindings || []).filter((item) => item.factType === "emergency_contact");
  if (contacts.length === 0) {
    return null;
  }

  const desiredPhones = scenario === "anti_drowning" ? ["120", "110"] : ["110"];
  for (const phoneNumber of desiredPhones) {
    const matched = contacts.find((item) => item.value.phoneNumber === phoneNumber);
    if (matched) {
      return matched;
    }
  }

  return contacts[0];
}

function summarizeTimeFactForShort(timeFact) {
  if (!timeFact || timeFact.freshnessStatus !== "verified_current") {
    return "";
  }

  if (timeFact.factType === "holiday_window") {
    const holidayName = timeFact.value?.holidayName || timeFact.value?.label || "假期";
    return `${holidayName}涉水风险高`;
  }

  if (timeFact.factType === "special_campaign_window") {
    const campaignName = timeFact.value?.campaignName || timeFact.value?.label || "当前专项提醒";
    return `${campaignName}期间提高警惕`;
  }

  if (timeFact.factType === "warning_status") {
    const label = timeFact.value?.label || "当前预警";
    return `${label}，注意远离危险水域`;
  }

  return timeFact.value?.shortText || timeFact.value?.label || "";
}

function buildSelectedFactBindingIds(channelType, compressionMode, scenario, factBindings) {
  const primaryEmergencyFact = selectPrimaryEmergencyFact(factBindings, scenario);
  if (!primaryEmergencyFact) {
    return [];
  }

  if ((channelType === "sms" || channelType === "parent_group") && compressionMode === "normal") {
    return [primaryEmergencyFact.factBindingId];
  }

  return [];
}

function decideCompressionMode({
  channelType,
  requiredPoints,
  selectedLockedChars,
  hasRiskTip,
  selectedFixedFactCount
}) {
  const hardLimit = 120;
  const ratio = hardLimit > 0 ? selectedLockedChars / hardLimit : 0;

  if (
    requiredPoints.length >= 4
    || ratio > 0.6
    || (channelType === "poster_copy" && requiredPoints.length >= 3)
  ) {
    return "extreme";
  }

  if (
    ratio > 0.4
    || selectedLockedChars > 24
    || selectedFixedFactCount > 0
    || (requiredPoints.length >= 3 && (channelType !== "broadcast" || hasRiskTip))
    || hasRiskTip
  ) {
    return "tight";
  }

  if (
    requiredPoints.length >= 3
    || ratio > 0.4
  ) {
    return "normal";
  }

  return "normal";
}

function buildShortChannelPlan({
  channelType,
  lengthBudget,
  scenario,
  requiredPoints,
  factBindings,
  timeFacts,
  titleText
}) {
  if (lengthBudget !== "short" || !SHORT_CHANNEL_TYPES.has(channelType)) {
    return {
      enabled: false
    };
  }

  const verifiedTimeFacts = (timeFacts || []).filter((item) => item.freshnessStatus === "verified_current");
  const primaryTimeFact = verifiedTimeFacts[0] || null;
  const riskTipText = summarizeTimeFactForShort(primaryTimeFact);
  const selectedFixedFactIdsPreview = buildSelectedFactBindingIds(channelType, "normal", scenario, factBindings);
  const selectedFixedFactTextsPreview = selectedFixedFactIdsPreview
    .map((factBindingId) => factBindings.find((item) => item.factBindingId === factBindingId))
    .map((binding) => buildCanonicalFactText(binding))
    .filter(Boolean);
  const selectedLockedChars = normalizeText(
    (channelType === "poster_copy" || channelType === "broadcast" ? titleText || "" : "")
  ).length
    + normalizeText(riskTipText).length
    + selectedFixedFactTextsPreview.reduce((sum, item) => sum + normalizeText(item).length, 0);
  const compressionMode = decideCompressionMode({
    channelType,
    requiredPoints: requiredPoints || [],
    selectedLockedChars,
    hasRiskTip: Boolean(riskTipText),
    selectedFixedFactCount: selectedFixedFactTextsPreview.length
  });
  const selectedFixedFactIds = buildSelectedFactBindingIds(channelType, compressionMode, scenario, factBindings);
  const selectedFixedFacts = selectedFixedFactIds
    .map((factBindingId) => factBindings.find((item) => item.factBindingId === factBindingId))
    .filter(Boolean);
  const traceOnlyFactIds = (factBindings || [])
    .map((item) => item.factBindingId)
    .filter((factBindingId) => !selectedFixedFactIds.includes(factBindingId));

  let immutableKinds = [];
  if (channelType === "poster_copy") {
    immutableKinds = ["title"];
  } else if (channelType === "broadcast" && compressionMode === "normal") {
    immutableKinds = ["title"];
  }

  const sectionKinds = [];
  if (channelType === "poster_copy" || (channelType === "broadcast" && compressionMode === "normal")) {
    sectionKinds.push("title");
  }
  if (riskTipText) {
    sectionKinds.push("risk_tip");
  }
  sectionKinds.push("action_list");
  if (selectedFixedFacts.length > 0) {
    sectionKinds.push("contact_block");
  }

  const selectedLockedTextLength = normalizeText(
    [
      immutableKinds.includes("title") ? titleText || "" : "",
      riskTipText,
      ...selectedFixedFacts.map((binding) => buildCanonicalFactText(binding))
    ].join("")
  ).length;

  return {
    enabled: true,
    channelType,
    compressionMode,
    targetWordLimit: getShortChannelTargetWordLimit(channelType, compressionMode),
    immutableKinds,
    sectionKinds,
    selectedFixedFactIds,
    traceOnlyFactIds,
    primaryTimeFactId: primaryTimeFact?.timeFactId || null,
    riskTipText,
    selectedLockedTextLength
  };
}

function getCompressedRequiredPointText(pointId, fallbackInstruction) {
  const variants = getRequiredPointVariants()[pointId];
  if (variants && variants.length > 0) {
    return variants[0];
  }

  return fallbackInstruction || pointId;
}

function isRequiredPointCovered(pointId, text, fallbackInstruction) {
  const normalizedText = normalizeText(text);
  const variants = [
    ...(getRequiredPointVariants()[pointId] || []),
    fallbackInstruction || ""
  ].filter(Boolean);

  return variants.some((variant) => normalizedText.includes(normalizeText(variant)));
}

module.exports = {
  buildCanonicalFactText,
  buildShortChannelPlan,
  getCompressedRequiredPointText,
  getShortChannelTargetWordLimit,
  isRequiredPointCovered,
  isShortChannel,
  summarizeTimeFactForShort
};
