"use strict";

const {
  getSchoolPackKindSharedConfig
} = require("./packkind-shared-config");

const PREHEAT_OPENING_PATTERN = /(马上就是|快到|临近|临近着|快到(?:了)?|离.+不远了)/u;
const DEFAULT_LONGFORM_PACK_KIND = "weekly_5m";
const DEFAULT_PARAGRAPH_RANGE = [5, 7];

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

function readThemeLabels(scenarioLabelText = "") {
  return uniqueTextList(normalizeText(scenarioLabelText).split("、"));
}

function readPerThemeSentenceRange(outputContract = null) {
  const range = outputContract?.multiThemePolicy?.perThemeSentenceRange;
  return Array.isArray(range) ? range : null;
}

function readLongformPackSharedConfig(packKind = DEFAULT_LONGFORM_PACK_KIND) {
  return getSchoolPackKindSharedConfig(packKind) || {};
}

function readPreferredParagraphRange(packKind = DEFAULT_LONGFORM_PACK_KIND) {
  const longformPackSharedConfig = readLongformPackSharedConfig(packKind);
  const range = longformPackSharedConfig?.structureContractDetails?.paragraphPolicy?.preferredRange;
  if (!Array.isArray(range) || range.length !== 2) {
    return DEFAULT_PARAGRAPH_RANGE.slice();
  }

  const [minValue, maxValue] = range.map((item) => Number(item));
  if (!Number.isFinite(minValue) || !Number.isFinite(maxValue) || minValue <= 0 || maxValue < minValue) {
    return DEFAULT_PARAGRAPH_RANGE.slice();
  }

  return [minValue, maxValue];
}

function hasPreheatLead(openingLeadExamples = []) {
  return uniqueTextList(openingLeadExamples).some((item) => PREHEAT_OPENING_PATTERN.test(item));
}

function readLongformSharedContract({
  packKind = DEFAULT_LONGFORM_PACK_KIND,
  scenarioLabelText = "",
  outputContract = null,
  maxActionCount = null,
  hasWeatherOpeningPriority = false,
  hasEducationEventOpeningPriority = false,
  openingLeadExamples = []
} = {}) {
  const longformPackSharedConfig = readLongformPackSharedConfig(packKind);
  const themeLabels = readThemeLabels(scenarioLabelText);
  const isMultiTheme = themeLabels.length > 1;
  const sectionLabelRequired = outputContract?.sectionLabelPolicy?.required === true;
  const prefersNaturalSingleThemeParagraphs = !isMultiTheme && !sectionLabelRequired;
  const maxMajorBlocks = Number.isFinite(Number(maxActionCount))
    ? Number(maxActionCount)
    : null;
  const preferredParagraphRange = readPreferredParagraphRange(packKind);
  const perThemeSentenceRange = readPerThemeSentenceRange(outputContract)
    || (Array.isArray(longformPackSharedConfig?.perThemeSentenceRange)
      ? longformPackSharedConfig.perThemeSentenceRange.slice(0, 2)
      : null);

  return {
    packKind,
    themeLabels,
    isMultiTheme,
    titleExample: normalizeText(outputContract?.titleExample),
    maxMajorBlocks,
    preferredParagraphRange,
    opening: {
      hasWeatherOpeningPriority,
      hasEducationEventOpeningPriority,
      preservePreheatRelation: hasPreheatLead(openingLeadExamples),
      hasOpeningPriority: hasWeatherOpeningPriority || hasEducationEventOpeningPriority
    },
    segmentation: {
      introStandaloneParagraph: true,
      orderedPointBlocks: true,
      transitionBetweenThemes: isMultiTheme,
      oneThemePerBlock: isMultiTheme,
      sectionLabelRequired,
      sectionLabelRecommended: isMultiTheme || sectionLabelRequired,
      prefersNaturalSingleThemeParagraphs,
      singleThemeParagraphBreakRequired: !isMultiTheme,
      singleThemeParagraphBlockRange: !isMultiTheme ? preferredParagraphRange.slice() : null,
      sectionLabelStandalone: true,
      perThemeSentenceRange
    },
    repair: {
      issueScopedPatchOnly: true,
      mustDescribeRepairedDraft: true,
      clearPassMustEmptyIssues: true,
      allowSingleThemeDropLabels: prefersNaturalSingleThemeParagraphs
    }
  };
}

function readWeekly5mSharedContract(options = {}) {
  return readLongformSharedContract({
    packKind: "weekly_5m",
    ...options
  });
}

module.exports = {
  normalizeText,
  uniqueTextList,
  readThemeLabels,
  readLongformSharedContract,
  readWeekly5mSharedContract
};
