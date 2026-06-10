"use strict";

const schemaInstance = require("../profiles/school-safety-dismissal-1m-pack-schema-instance-v1.json");
const { listOpeningPolicyDisallowedPhrases } = require("./opening-policy-utils");

function normalizeText(value) {
  return String(value || "").trim();
}

function uniqueTextList(items = []) {
  return Array.from(new Set(
    (Array.isArray(items) ? items : [])
      .map((item) => normalizeText(item))
      .filter(Boolean)
  ));
}

const CONTENT_UNIT_MAP = new Map(
  (Array.isArray(schemaInstance?.contentUnits) ? schemaInstance.contentUnits : [])
    .map((item) => [normalizeText(item?.contentUnitId), item])
    .filter(([key]) => key)
);

const AUDIENCE_PROFILE_MAP = new Map(
  (Array.isArray(schemaInstance?.audienceProfiles) ? schemaInstance.audienceProfiles : [])
    .map((item) => {
      const profileId = normalizeText(item?.audienceProfileId);
      const gradeBand = profileId.startsWith("school_safety.audience.")
        ? profileId.slice("school_safety.audience.".length)
        : "";
      return [gradeBand, item];
    })
    .filter(([key]) => key)
);

const OBLIGATION_MAP = new Map(
  (Array.isArray(schemaInstance?.obligations) ? schemaInstance.obligations : [])
    .map((item) => [normalizeText(item?.obligationId), item])
    .filter(([key]) => key)
);

function getDismissalSchemaInstance() {
  return schemaInstance;
}

function getDismissalDeliveryContract() {
  const contracts = Array.isArray(schemaInstance?.deliveryContracts) ? schemaInstance.deliveryContracts : [];
  return contracts.find((item) => item?.deliveryContractId === "school_safety.delivery.dismissal_1m_student_oral") || null;
}

function getDismissalOpeningPolicy() {
  return getDismissalDeliveryContract()?.openingPolicy || null;
}

function getDismissalValidationContract() {
  return schemaInstance?.validationContract || null;
}

function getDismissalRepairContract() {
  return schemaInstance?.repairContract || null;
}

function getDismissalRuntimeProfile() {
  const profiles = Array.isArray(schemaInstance?.runtimeProfiles) ? schemaInstance.runtimeProfiles : [];
  return profiles.find((item) => item?.runtimeProfileId === "school_safety.runtime.dismissal_1m_fast_natural") || null;
}

function getDismissalAudienceProfile(gradeBand = "") {
  return AUDIENCE_PROFILE_MAP.get(normalizeText(gradeBand)) || null;
}

function getDismissalAudienceExecutionProfile(gradeBand = "") {
  const audienceProfile = getDismissalAudienceProfile(gradeBand);
  const appellation = normalizeText(audienceProfile?.appellation);
  const directAddressSignals = uniqueTextList(
    audienceProfile?.openingPolicy?.directAddressSignals
    || (appellation ? [appellation] : [])
  );
  const openingSignals = uniqueTextList(
    audienceProfile?.openingPolicy?.acceptedSignals
    || directAddressSignals
  );
  const closureAcceptedSignals = uniqueTextList(audienceProfile?.closurePolicy?.acceptedSignals || []);

  if (!audienceProfile && directAddressSignals.length === 0 && openingSignals.length === 0 && closureAcceptedSignals.length === 0) {
    return null;
  }

  return {
    label: normalizeText(audienceProfile?.label) || null,
    appellation: appellation || null,
    toneRequirement: normalizeText(audienceProfile?.tonePolicy?.toneRequirement) || null,
    directAddressSignals,
    openingSignals,
    closureAcceptedSignals
  };
}

function getDismissalObligation(obligationId = "") {
  return OBLIGATION_MAP.get(normalizeText(obligationId)) || null;
}

function resolveDismissalContentUnitLabel(contentUnitId = "") {
  const unit = CONTENT_UNIT_MAP.get(normalizeText(contentUnitId));
  return normalizeText(unit?.label) || normalizeText(contentUnitId) || null;
}

function listDismissalForbiddenSceneWords() {
  const contract = getDismissalDeliveryContract();
  return uniqueTextList(contract?.forbiddenSceneWords || []);
}

function getDismissalForbiddenSceneFrameSummary() {
  const contract = getDismissalDeliveryContract();
  return normalizeText(contract?.forbiddenSceneFrameSummary) || null;
}

function listDismissalForbiddenOpeningFillers() {
  return listOpeningPolicyDisallowedPhrases(getDismissalOpeningPolicy());
}

function listDismissalObligationsByContentUnits(contentUnitIds = []) {
  const obligationIds = [];
  for (const contentUnitId of Array.isArray(contentUnitIds) ? contentUnitIds : []) {
    const unit = CONTENT_UNIT_MAP.get(normalizeText(contentUnitId));
    const refs = Array.isArray(unit?.obligationRefs) ? unit.obligationRefs : [];
    for (const ref of refs) {
      const id = normalizeText(ref);
      if (id) {
        obligationIds.push(id);
      }
    }
  }

  return uniqueTextList(obligationIds)
    .map((item) => OBLIGATION_MAP.get(item))
    .filter(Boolean);
}

function summarizeDismissalValidationModes(contentUnitIds = []) {
  const normalizedContentUnitIds = uniqueTextList(contentUnitIds);
  const selectedLabels = normalizedContentUnitIds
    .map((item) => resolveDismissalContentUnitLabel(item))
    .filter(Boolean);
  const flexibleLabels = [];
  const strictLabels = [];
  const mixedLabels = [];

  for (const contentUnitId of normalizedContentUnitIds) {
    const label = resolveDismissalContentUnitLabel(contentUnitId);
    if (!label) {
      continue;
    }
    const obligations = listDismissalObligationsByContentUnits([contentUnitId]);
    let hasFlexible = false;
    let hasStrict = false;

    for (const obligation of obligations) {
      const mode = normalizeText(obligation?.validationMode);
      if (mode === "semantic_flexible") {
        hasFlexible = true;
      }
      if (mode === "semantic_strict" || mode === "literal_strict") {
        hasStrict = true;
      }
    }

    if (hasFlexible && hasStrict) {
      mixedLabels.push(label);
      continue;
    }
    if (hasFlexible) {
      flexibleLabels.push(label);
      continue;
    }
    if (hasStrict) {
      strictLabels.push(label);
    }
  }

  return {
    selectedLabels,
    flexibleUnitLabels: uniqueTextList(flexibleLabels),
    strictUnitLabels: uniqueTextList(strictLabels),
    mixedUnitLabels: uniqueTextList(mixedLabels)
  };
}

module.exports = {
  getDismissalSchemaInstance,
  getDismissalDeliveryContract,
  getDismissalOpeningPolicy,
  getDismissalValidationContract,
  getDismissalRepairContract,
  getDismissalRuntimeProfile,
  getDismissalAudienceProfile,
  getDismissalAudienceExecutionProfile,
  getDismissalObligation,
  resolveDismissalContentUnitLabel,
  listDismissalForbiddenSceneWords,
  listDismissalForbiddenOpeningFillers,
  getDismissalForbiddenSceneFrameSummary,
  listDismissalObligationsByContentUnits,
  summarizeDismissalValidationModes
};
