"use strict";

const { normalizeDraftText } = require("./local-utils");
const {
  hasWeakTitleQuality,
  readPreferredTitleCandidate,
  readTitleQualityPolicy,
  readTitleWrapperPolicy,
  hasConfiguredWrappedTitle,
  requiresConfiguredTitleWrapper,
  stripConfiguredTitleWrapper,
  wrapConfiguredTitle
} = require("./title-quality-utils");

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function cloneJson(value) {
  if (value === null || value === undefined) {
    return value;
  }
  return JSON.parse(JSON.stringify(value));
}

function compactObject(value = {}) {
  return Object.fromEntries(
    Object.entries(value || {}).filter(([, item]) => {
      if (item === null || item === undefined) {
        return false;
      }
      if (Array.isArray(item)) {
        return item.length > 0;
      }
      if (typeof item === "string") {
        return item.trim().length > 0;
      }
      if (typeof item === "object") {
        return Object.keys(item).length > 0;
      }
      return true;
    })
  );
}

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function escapeRegExp(value = "") {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function splitNonEmptyLines(value) {
  return normalizeDraftText(value)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

function splitParagraphs(value) {
  return normalizeDraftText(value)
    .split(/\n{2,}/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function splitSentenceUnits(value = "") {
  const text = normalizeDraftText(value);
  if (!text) {
    return [];
  }
  return (text.match(/[^。！？!?]+[。！？!?]?/gu) || [])
    .map((item) => item.trim())
    .filter(Boolean);
}

function splitClauseUnits(value = "") {
  const text = normalizeDraftText(value);
  if (!text) {
    return [];
  }
  return (text.match(/[^，；：,;:]+[，；：,;:]?/gu) || [])
    .map((item) => item.trim())
    .filter(Boolean);
}

function expandParagraphUnits(units = [], targetCount = 0) {
  const expanded = Array.isArray(units) ? units.slice() : [];
  while (expanded.length < targetCount) {
    let splitIndex = -1;
    let replacement = null;
    for (let index = 0; index < expanded.length; index += 1) {
      const item = expanded[index];
      const clauses = splitClauseUnits(item);
      if (clauses.length >= 2) {
        splitIndex = index;
        const midpoint = Math.ceil(clauses.length / 2);
        replacement = [
          clauses.slice(0, midpoint).join(""),
          clauses.slice(midpoint).join("")
        ].map((part) => normalizeDraftText(part)).filter(Boolean);
        break;
      }
    }
    if (splitIndex < 0 || !replacement || replacement.length < 2) {
      break;
    }
    expanded.splice(splitIndex, 1, ...replacement);
  }
  return expanded;
}

function normalizeSingleThemeParagraphs(body = "", paragraphFloor = 0) {
  const normalizedBody = normalizeDraftText(body);
  if (!normalizedBody || !Number.isFinite(paragraphFloor) || paragraphFloor <= 1) {
    return normalizedBody;
  }
  if (splitParagraphs(normalizedBody).length >= paragraphFloor) {
    return normalizedBody;
  }

  let units = splitSentenceUnits(normalizedBody);
  if (units.length < paragraphFloor) {
    units = expandParagraphUnits(units, paragraphFloor);
  }
  if (units.length < paragraphFloor) {
    return normalizedBody;
  }

  if (paragraphFloor === 2) {
    const first = normalizeDraftText(units[0]);
    const rest = normalizeDraftText(units.slice(1).join(""));
    return [first, rest].filter(Boolean).join("\n\n");
  }

  const first = normalizeDraftText(units[0]);
  const last = normalizeDraftText(units[units.length - 1]);
  const middle = normalizeDraftText(units.slice(1, -1).join(""));
  return [first, middle, last].filter(Boolean).join("\n\n");
}

function collapseBodyWhitespace(body = "") {
  return normalizeDraftText(body)
    .replace(/\n{3,}/gu, "\n\n")
    .replace(/[ \t]+\n/gu, "\n")
    .trim();
}

function stripLeadingTitleFromBody(body = "", title = "") {
  const normalizedBody = normalizeDraftText(body);
  const normalizedTitle = normalizeDraftText(title);
  if (!normalizedBody || !normalizedTitle) {
    return normalizedBody;
  }

  const lines = normalizedBody.split("\n");
  const firstNonEmptyIndex = lines.findIndex((line) => line.trim().length > 0);
  if (firstNonEmptyIndex < 0) {
    return normalizedBody;
  }
  if (lines[firstNonEmptyIndex].trim() !== normalizedTitle) {
    return normalizedBody;
  }
  return normalizeDraftText(lines.slice(firstNonEmptyIndex + 1).join("\n"));
}

function readDraft(value = null) {
  if (typeof value === "string") {
    return compactObject({
      body: normalizeDraftText(value)
    });
  }
  if (!isPlainObject(value)) {
    return null;
  }

  const normalized = compactObject({
    title: normalizeText(value.title) || null,
    body: normalizeDraftText(value.body) || null
  });

  return Object.keys(normalized).length > 0 ? normalized : null;
}

function requiresConfiguredWrappedTitle(generation = null) {
  return requiresConfiguredTitleWrapper(generation);
}

function hasRequiredWrappedTitle(title = "", generation = null) {
  return hasConfiguredWrappedTitle(title, generation);
}

function wrapRequiredTitle(title = "", generation = null) {
  const inner = stripConfiguredTitleWrapper(title, generation);
  return inner ? wrapConfiguredTitle(inner, generation) : "";
}

function readThemeLabelList(generation = null) {
  const sectionLabelPolicy = readSectionLabelPolicy(generation);
  const explicitLabels = [
    generation?.outputContract?.themeLabels,
    generation?.outputContract?.expectedThemeLabels,
    sectionLabelPolicy?.expectedLabels,
    sectionLabelPolicy?.themeLabels,
    generation?.selectedThemeLabels
  ].find((item) => Array.isArray(item) && item.length > 0);
  if (explicitLabels) {
    return explicitLabels.map((item) => normalizeText(item)).filter(Boolean);
  }
  return [];
}

function readSingleThemeParagraphFloor(generation = null) {
  const policy = generation?.outputContract?.paragraphPolicy || null;
  const minParagraphs = Number(policy?.minParagraphs || policy?.singleThemeMinParagraphs || 0);
  return Number.isFinite(minParagraphs) && minParagraphs > 1 ? minParagraphs : null;
}

function readAcceptedOpenings(generation = null) {
  const directAddressSignals = Array.isArray(generation?.audienceExecutionContract?.directAddressSignals)
    ? generation.audienceExecutionContract.directAddressSignals
    : [];
  const openingSignals = Array.isArray(generation?.openingRequirement?.acceptedSignals)
    ? generation.openingRequirement.acceptedSignals
    : [];
  return Array.from(new Set([
    ...directAddressSignals.map(normalizeText).filter(Boolean),
    ...openingSignals.map(normalizeText).filter(Boolean)
  ]));
}

function readAcceptedClosings(generation = null) {
  return Array.isArray(generation?.closureRequirement?.acceptedSignals)
    ? generation.closureRequirement.acceptedSignals.map(normalizeText).filter(Boolean)
    : [];
}

function readForbiddenSceneSignals(generation = null) {
  return Array.isArray(generation?.expressionPolicy?.forbiddenSceneFrames)
    ? generation.expressionPolicy.forbiddenSceneFrames.map(normalizeText).filter(Boolean)
    : [];
}

function readForbiddenOpeningPhrases(generation = null) {
  return Array.isArray(generation?.expressionPolicy?.forbiddenOpeningPhrases)
    ? generation.expressionPolicy.forbiddenOpeningPhrases.map(normalizeText).filter(Boolean)
    : [];
}

function readForbiddenPhrases(generation = null) {
  return Array.from(new Set([
    ...(Array.isArray(generation?.expressionPolicy?.forbiddenPhrases)
      ? generation.expressionPolicy.forbiddenPhrases
      : []),
    ...(Array.isArray(generation?.themeStyleDetails?.forbiddenPhrases)
      ? generation.themeStyleDetails.forbiddenPhrases
      : [])
  ].map(normalizeText).filter(Boolean)));
}

function escapeRegex(text = "") {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildRuntimePattern(patternText = "", flags = "u") {
  const pattern = normalizeText(patternText);
  if (!pattern) {
    return null;
  }
  try {
    return new RegExp(pattern, normalizeText(flags) || "u");
  } catch {
    return null;
  }
}

function containsForbiddenSceneSignal(bodyText = "", forbiddenScene = "") {
  const scene = normalizeText(forbiddenScene);
  if (!scene) {
    return false;
  }

  if (scene.length >= 3) {
    return bodyText.includes(scene);
  }

  const escaped = escapeRegex(scene);
  const boundaryPattern = new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, "u");
  return boundaryPattern.test(bodyText);
}

function tokenizeEvidence(value = "") {
  const normalized = normalizeText(value)
    .replace(/[“”"'`]/g, "")
    .replace(/[，。！？；：、,.!?;:()（）【】\[\]{}]/g, " ");
  return Array.from(new Set(
    normalized
      .split(/\s+/)
      .map((item) => item.trim())
      .filter((item) => item.length >= 2)
      .filter((item) => ![
        "大家",
        "一定",
        "记得",
        "不要",
        "不能",
        "先",
        "再",
        "时候",
        "今天",
        "我们",
        "你们"
      ].includes(item))
  ));
}

function scoreEvidenceCandidate(bodyText = "", candidate = "") {
  const candidateText = normalizeText(candidate);
  if (!candidateText) {
    return {
      matched: false,
      ambiguous: true
    };
  }
  if (bodyText.includes(candidateText)) {
    return {
      matched: true,
      ambiguous: false
    };
  }

  const tokens = tokenizeEvidence(candidateText);
  if (tokens.length === 0) {
    return {
      matched: false,
      ambiguous: true
    };
  }

  const hitCount = tokens.filter((token) => bodyText.includes(token)).length;
  const ratio = hitCount / tokens.length;
  if (hitCount >= Math.min(2, tokens.length) && ratio >= 0.75) {
    return {
      matched: true,
      ambiguous: false
    };
  }
  if (hitCount === 0 || ratio <= 0.25) {
    return {
      matched: false,
      ambiguous: false
    };
  }
  return {
    matched: false,
    ambiguous: true
  };
}

function evaluateRequiredPointCoverage(point = {}, bodyText = "") {
  const candidates = Array.isArray(point?.requiredEvidenceSlots) && point.requiredEvidenceSlots.length > 0
    ? point.requiredEvidenceSlots
    : [
      point?.coreMeaning,
      point?.expressionHint
    ];
  let hasAmbiguous = false;
  for (const candidate of candidates) {
    const scored = scoreEvidenceCandidate(bodyText, candidate);
    if (scored.matched) {
      return {
        covered: true,
        ambiguous: false
      };
    }
    if (scored.ambiguous) {
      hasAmbiguous = true;
    }
  }
  return {
    covered: false,
    ambiguous: hasAmbiguous
  };
}

function buildIssue({
  issueType,
  repairHint,
  linkedPointId = null,
  severity = "blocking"
}) {
  return compactObject({
    issueType,
    severity,
    blocksDirectPass: severity === "blocking",
    linkedPointId,
    repairHint
  });
}

function buildRepairInstruction(issues = []) {
  if (!Array.isArray(issues) || issues.length === 0) {
    return null;
  }
  return issues
    .map((item, index) => `${index + 1}. ${normalizeText(item.repairHint)}`)
    .filter(Boolean)
    .join("\n");
}

function mergeDeterministicIssues(issues = []) {
  const grouped = new Map();

  for (const issue of Array.isArray(issues) ? issues : []) {
    const issueType = normalizeText(issue?.issueType);
    const linkedPointId = normalizeText(issue?.linkedPointId);
    if (!issueType) {
      continue;
    }
    const groupKey = linkedPointId ? `${issueType}::${linkedPointId}` : issueType;
    const repairHint = normalizeText(issue?.repairHint);
    const current = grouped.get(groupKey);
    if (!current) {
      grouped.set(groupKey, {
        issueType,
        linkedPointId: linkedPointId || null,
        severity: normalizeText(issue?.severity) || "blocking",
        blocksDirectPass: issue?.blocksDirectPass === true,
        repairHints: repairHint ? [repairHint] : []
      });
      continue;
    }
    if (issue?.blocksDirectPass === true) {
      current.blocksDirectPass = true;
      current.severity = "blocking";
    }
    if (repairHint && !current.repairHints.includes(repairHint)) {
      current.repairHints.push(repairHint);
    }
  }

  return Array.from(grouped.values()).map((item) => compactObject({
    issueType: item.issueType,
    severity: item.blocksDirectPass ? "blocking" : (item.severity || "warning"),
    blocksDirectPass: item.blocksDirectPass === true,
    linkedPointId: item.linkedPointId,
    repairHint: item.repairHints.join("；")
  }));
}

function listBlockingIssueTypes(validation = null) {
  const candidates = [
    validation?.blockingIssueTypes,
    validation?.issuePolicy?.blockingIssueTypes,
    validation?.validationPolicy?.issuePolicy?.blockingIssueTypes
  ];
  return Array.from(new Set(
    candidates
      .flatMap((items) => Array.isArray(items) ? items : [])
      .map(normalizeText)
      .filter(Boolean)
  ));
}

function readForbiddenAudienceTransfers(generation = null) {
  return Array.isArray(generation?.audienceExecutionContract?.forbiddenAudienceDrift)
    ? generation.audienceExecutionContract.forbiddenAudienceDrift.filter(isPlainObject)
    : [];
}

function matchForbiddenAudienceDrift(bodyText = "", generation = null) {
  const transfers = readForbiddenAudienceTransfers(generation);
  for (const transfer of transfers) {
    const matchers = Array.isArray(transfer.matchers) ? transfer.matchers : [];
    for (const matcher of matchers) {
      const pattern = buildRuntimePattern(matcher?.pattern, matcher?.flags || "u");
      if (pattern && pattern.test(bodyText)) {
        return {
          transferType: normalizeText(transfer.transferType) || null,
          repairHint: normalizeText(matcher?.repairHint) || normalizeText(transfer?.repairHint) || null
        };
      }
    }
  }
  return null;
}

function shouldBlockLanguageMixing(validation = null) {
  return listBlockingIssueTypes(validation).includes("language_mixing");
}

function listLanguageMixingRules(validation = null, generation = null) {
  const policies = [
    validation?.languagePolicy,
    validation?.languageMixingPolicy,
    validation?.issuePolicy?.languagePolicy,
    validation?.validationPolicy?.languagePolicy,
    generation?.outputContract?.languagePolicy
  ].filter(isPlainObject);
  return policies.flatMap((policy) => {
    if (Array.isArray(policy.forbiddenPatterns)) {
      return policy.forbiddenPatterns.filter(isPlainObject);
    }
    return [];
  });
}

function matchLanguageMixingRule(text = "", validation = null, generation = null) {
  const normalizedText = normalizeText(text);
  for (const rule of listLanguageMixingRules(validation, generation)) {
    const pattern = buildRuntimePattern(rule.pattern, rule.flags || "u");
    if (pattern && pattern.test(normalizedText)) {
      return rule;
    }
  }
  return null;
}

function readSectionLabelPolicy(generation = null) {
  return isPlainObject(generation?.outputContract?.sectionLabelPolicy)
    ? generation.outputContract.sectionLabelPolicy
    : null;
}

function readSectionLabelWrapperPolicy(generation = null) {
  const policy = readSectionLabelPolicy(generation);
  if (!policy) {
    return null;
  }
  const wrapper = isPlainObject(policy.labelWrapper) ? policy.labelWrapper : null;
  if (wrapper) {
    return {
      left: normalizeText(wrapper.left),
      right: normalizeText(wrapper.right),
      maxInnerLength: Number.isFinite(Number(wrapper.maxInnerLength)) ? Number(wrapper.maxInnerLength) : null
    };
  }
  return null;
}

function buildSectionLabelPattern(generation = null, { standaloneOnly = false } = {}) {
  const wrapper = readSectionLabelWrapperPolicy(generation);
  if (!wrapper?.left || !wrapper?.right) {
    return null;
  }
  const maxInnerLength = Number(wrapper.maxInnerLength);
  if (!Number.isFinite(maxInnerLength) || maxInnerLength <= 0) {
    return null;
  }
  const label = `${escapeRegExp(wrapper.left)}[^\\n${escapeRegExp(wrapper.left + wrapper.right)}]{1,${maxInnerLength}}${escapeRegExp(wrapper.right)}`;
  return new RegExp(standaloneOnly ? `^${label}$` : `^${label}`, "u");
}

function detectLineInlineBracketIssues(body = "", generation = null) {
  const labelPattern = buildSectionLabelPattern(generation);
  const wrapper = readSectionLabelWrapperPolicy(generation);
  if (!labelPattern || !wrapper?.right) {
    return false;
  }
  const lines = normalizeDraftText(body).split("\n");
  return lines.some((line) => {
    const trimmed = line.trim();
    if (!labelPattern.test(trimmed)) {
      return false;
    }
    return trimmed.slice(trimmed.indexOf(wrapper.right) + wrapper.right.length).trim().length > 0;
  });
}

function listStandaloneBracketLabelIndices(body = "", generation = null) {
  const standalonePattern = buildSectionLabelPattern(generation, { standaloneOnly: true });
  if (!standalonePattern) {
    return [];
  }
  const lines = splitNonEmptyLines(body);
  return lines.reduce((result, line, index) => {
    if (standalonePattern.test(line)) {
      result.push(index);
    }
    return result;
  }, []);
}

function countValidBracketBlocks(body = "", generation = null) {
  const lines = splitNonEmptyLines(body);
  const standalonePattern = buildSectionLabelPattern(generation, { standaloneOnly: true });
  return listStandaloneBracketLabelIndices(body, generation)
    .filter((index) => {
      const nextLine = lines[index + 1] || "";
      return Boolean(nextLine) && !(standalonePattern && standalonePattern.test(nextLine));
    })
    .length;
}

function hasMissingRequiredBracketBlocks(body = "", generation = null) {
  const policy = readSectionLabelPolicy(generation);
  if (!policy || policy.required !== true) {
    return false;
  }

  const requiredCount = Number.isFinite(Number(policy.minLabelCount)) && Number(policy.minLabelCount) > 0
    ? Number(policy.minLabelCount)
    : null;
  if (requiredCount === null) {
    return false;
  }
  return countValidBracketBlocks(body, generation) < requiredCount;
}

function evaluateDeterministicDraftCheck({
  currentDraft = null,
  generation = null,
  validation = null
} = {}) {
  const draft = readDraft(currentDraft);
  if (!draft || !normalizeDraftText(draft.body)) {
    return {
      resolved: true,
      checkResult: {
        status: "fail",
        issues: [
          buildIssue({
            issueType: "missing_required_point",
            repairHint: normalizeText(validation?.emptyDraftRepairHint)
              || normalizeText(generation?.emptyDraftRepairHint)
              || "draft_body_empty"
          })
        ],
        issueCount: 1,
        blockingIssueCount: 1,
        repairInstruction: normalizeText(validation?.emptyDraftRepairHint)
          || normalizeText(generation?.emptyDraftRepairHint)
          || "1. draft_body_empty"
      }
    };
  }

  const bodyText = normalizeDraftText(draft.body);
  const issues = [];
  let ambiguous = false;
  let closureAmbiguous = false;
  const requiredPointEvaluations = [];
  const titleRequired = requiresConfiguredWrappedTitle(generation);
  if (titleRequired && !hasRequiredWrappedTitle(draft.title, generation)) {
    const wrapperPolicy = readTitleWrapperPolicy(generation);
    issues.push(buildIssue({
      issueType: "title_format_invalid",
      repairHint: normalizeText(generation?.outputContract?.titleWrapperPolicy?.repairHint)
        || normalizeText(generation?.outputContract?.titleInstruction)
        || `title_wrapper_required:${wrapperPolicy?.left || ""}title${wrapperPolicy?.right || ""}`
    }));
  } else if (hasWeakTitleQuality(draft.title, generation)) {
    const titleQualityPolicy = readTitleQualityPolicy(generation);
    issues.push(buildIssue({
      issueType: "title_quality_weak",
      repairHint: normalizeText(titleQualityPolicy?.repairHint) || "title_quality_policy_failed"
    }));
  }

  const languageMixingRule = shouldBlockLanguageMixing(validation)
    ? matchLanguageMixingRule(`${draft.title || ""}\n${bodyText}`, validation, generation)
    : null;
  if (languageMixingRule) {
    issues.push(buildIssue({
      issueType: "language_mixing",
      repairHint: normalizeText(languageMixingRule.repairHint)
        || "language_policy_failed"
    }));
  }

  if (generation?.openingRequirement?.required === true) {
    const openingSignals = readAcceptedOpenings(generation);
    const openingWindow = bodyText.slice(0, 60);
    if (!openingSignals.some((signal) => openingWindow.includes(signal))) {
      issues.push(buildIssue({
        issueType: "opening_missing",
        repairHint: normalizeText(generation?.openingRequirement?.repairHint)
          || "opening_policy_failed"
      }));
    }
  }

  const forbiddenOpeningPhrase = readForbiddenOpeningPhrases(generation)
    .find((phrase) => phrase && bodyText.slice(0, 80).includes(phrase));
  if (forbiddenOpeningPhrase) {
    issues.push(buildIssue({
      issueType: "opening_missing",
      repairHint: normalizeText(generation?.expressionPolicy?.forbiddenOpeningPhraseRepairHint)
        || `forbidden_opening_phrase:${forbiddenOpeningPhrase}`
    }));
  }

  if (generation?.closureRequirement?.required === true) {
    const closingSignals = readAcceptedClosings(generation);
    if (closingSignals.length > 0) {
      const trailingWindow = bodyText.slice(Math.max(0, bodyText.length - 80));
      const hasClosingSignal = closingSignals.some((signal) => trailingWindow.includes(signal));
      if (!hasClosingSignal) {
        ambiguous = true;
        closureAmbiguous = true;
      }
    }
  }

  for (const forbiddenScene of readForbiddenSceneSignals(generation)) {
    if (containsForbiddenSceneSignal(bodyText, forbiddenScene)) {
      issues.push(buildIssue({
        issueType: "audience_drift",
        repairHint: normalizeText(generation?.expressionPolicy?.forbiddenSceneFrameRepairHint)
          || `forbidden_scene_frame:${forbiddenScene}`
      }));
    }
  }

  const forbiddenPhrase = readForbiddenPhrases(generation)
    .find((phrase) => phrase && bodyText.includes(phrase));
  if (forbiddenPhrase) {
    issues.push(buildIssue({
      issueType: "audience_drift",
      repairHint: normalizeText(generation?.expressionPolicy?.forbiddenPhraseRepairHint)
        || `forbidden_phrase:${forbiddenPhrase}`
    }));
  }

  const forbiddenAudienceDriftRule = matchForbiddenAudienceDrift(bodyText, generation);
  if (forbiddenAudienceDriftRule) {
    issues.push(buildIssue({
      issueType: "audience_drift",
      repairHint: forbiddenAudienceDriftRule.repairHint || "audience_drift_policy_failed"
    }));
  }

  if (detectLineInlineBracketIssues(bodyText, generation)) {
    issues.push(buildIssue({
      issueType: "action_points_underdeveloped",
      repairHint: normalizeText(readSectionLabelPolicy(generation)?.inlineLabelRepairHint)
        || "section_label_inline"
    }));
  }

  if (hasMissingRequiredBracketBlocks(bodyText, generation)) {
    const sectionLabelPolicy = readSectionLabelPolicy(generation);
    const repairHint = normalizeText(sectionLabelPolicy?.repairHint) || "section_label_missing";
    issues.push(buildIssue({
      issueType: "action_points_underdeveloped",
      repairHint
    }));
  }

  const requiredPoints = Array.isArray(validation?.requiredPoints)
    ? validation.requiredPoints
    : [];
  for (const point of requiredPoints) {
    const coverage = evaluateRequiredPointCoverage(point, bodyText);
    requiredPointEvaluations.push({
      pointId: normalizeText(point?.pointId) || null,
      coreMeaning: normalizeText(point?.coreMeaning) || null,
      status: coverage.covered ? "covered" : (coverage.ambiguous ? "ambiguous" : "missing")
    });
    if (coverage.covered) {
      continue;
    }
    if (coverage.ambiguous) {
      ambiguous = true;
      continue;
    }
    issues.push(buildIssue({
      issueType: "missing_required_point",
      linkedPointId: normalizeText(point?.pointId) || null,
      repairHint: normalizeText(point?.repairHint)
        || (normalizeText(point?.coreMeaning)
          ? `missing_required_point:${normalizeText(point.coreMeaning)}`
          : "missing_required_point")
    }));
  }

  const themeLabels = readThemeLabelList(generation);
  const paragraphs = splitParagraphs(bodyText);
  const singleThemeParagraphFloor = readSingleThemeParagraphFloor(generation);
  if (themeLabels.length <= 1
    && Number.isFinite(singleThemeParagraphFloor)
    && singleThemeParagraphFloor > 1
    && paragraphs.length < singleThemeParagraphFloor) {
    issues.push(buildIssue({
      issueType: "action_points_underdeveloped",
      repairHint: normalizeText(generation?.outputContract?.paragraphPolicy?.repairHint)
        || `paragraph_min_not_met:${singleThemeParagraphFloor}`
    }));
  }
  if (themeLabels.length > 1) {
    if (paragraphs.length < themeLabels.length) {
      issues.push(buildIssue({
        issueType: "action_points_underdeveloped",
        repairHint: normalizeText(generation?.outputContract?.multiThemePolicy?.repairHint)
          || `theme_paragraph_min_not_met:${themeLabels.length}`
      }));
    }
  }

  if (issues.length > 0) {
    const mergedIssues = mergeDeterministicIssues(issues);
    return {
      resolved: true,
      checkResult: {
        status: "fail",
        issues: mergedIssues,
        issueCount: mergedIssues.length,
        blockingIssueCount: mergedIssues.filter((item) => item.blocksDirectPass === true).length,
        repairInstruction: buildRepairInstruction(mergedIssues)
      },
      diagnostics: {
        requiredPointEvaluations,
        closureAmbiguous
      }
    };
  }

  if (ambiguous) {
    return {
      resolved: false,
      reason: "coverage_or_closure_ambiguous",
      diagnostics: {
        requiredPointEvaluations,
        closureAmbiguous
      }
    };
  }

  return {
    resolved: true,
    checkResult: {
      status: "pass",
      issues: [],
      issueCount: 0,
      blockingIssueCount: 0,
      repairInstruction: ""
    },
    diagnostics: {
      requiredPointEvaluations,
      closureAmbiguous
    }
  };
}

function normalizeBracketLines(body = "", generation = null) {
  const wrapper = readSectionLabelWrapperPolicy(generation);
  if (!wrapper?.left || !wrapper?.right) {
    return normalizeDraftText(body);
  }
  const maxInnerLength = Number(wrapper.maxInnerLength);
  if (!Number.isFinite(maxInnerLength) || maxInnerLength <= 0) {
    return normalizeDraftText(body);
  }
  const label = `${escapeRegExp(wrapper.left)}[^\\n${escapeRegExp(wrapper.left + wrapper.right)}]{1,${maxInnerLength}}${escapeRegExp(wrapper.right)}`;
  return normalizeDraftText(body)
    .replace(new RegExp(`([^\\n])\\s*(${label})`, "gu"), "$1\n\n$2")
    .split("\n")
    .map((line) => {
      const trimmed = line.trim();
      return trimmed.replace(new RegExp(`^(${label})(\\S.*)$`, "u"), "$1\n$2");
    })
    .join("\n")
    .replace(/\n{3,}/gu, "\n\n");
}

const DETERMINISTIC_REPAIR_ISSUE_TYPES = [
  "title_format_invalid",
  "title_quality_weak",
  "title_quality_weak_aux",
  "action_points_underdeveloped",
  "audience_drift"
];

const TITLE_ONLY_REPAIR_ISSUE_TYPES = [
  "title_format_invalid",
  "title_quality_weak",
  "title_quality_weak_aux"
];

function supportsDeterministicRepair(issueTypes = []) {
  return issueTypes.length > 0
    && issueTypes.every((issueType) => DETERMINISTIC_REPAIR_ISSUE_TYPES.includes(issueType));
}

function listAudienceDriftNormalizationRules(generation = null) {
  return readForbiddenAudienceTransfers(generation)
    .flatMap((transfer) => Array.isArray(transfer.normalizationRules) ? transfer.normalizationRules : [])
    .filter(isPlainObject);
}

function normalizeAudienceDriftBody(body = "", generation = null) {
  let normalizedBody = normalizeDraftText(body);
  for (const rule of listAudienceDriftNormalizationRules(generation)) {
    const pattern = buildRuntimePattern(rule.pattern, rule.flags || "gu");
    if (!pattern) {
      continue;
    }
    normalizedBody = normalizedBody.replace(pattern, normalizeText(rule.replacement));
  }
  return collapseBodyWhitespace(
    normalizedBody
      .replace(/，(?=，)/gu, "")
      .replace(/。(?=。)/gu, "")
      .replace(/([。！？])([】])/gu, "$1$2")
  );
}

function isTitleOnlyMissingRequiredPointIssue(issue = {}) {
  const issueType = normalizeText(issue?.issueType);
  if (issueType !== "missing_required_point") {
    return false;
  }
  const repairHint = normalizeText(issue?.repairHint);
  const linkedPointId = normalizeText(issue?.linkedPointId || issue?.pointId);
  return /标题/u.test(repairHint) || /title/u.test(linkedPointId);
}

function normalizeDeterministicRepairIssueType(issue = {}) {
  return isTitleOnlyMissingRequiredPointIssue(issue)
    ? "title_quality_weak_aux"
    : normalizeText(issue?.issueType);
}

function isDeterministicRepairIssue(issue = {}) {
  const normalizedIssueType = normalizeDeterministicRepairIssueType(issue);
  return Boolean(normalizedIssueType)
    && DETERMINISTIC_REPAIR_ISSUE_TYPES.includes(normalizedIssueType);
}

function isTitleOnlyRepairIssueSet(issues = []) {
  const normalizedIssueTypes = (Array.isArray(issues) ? issues : [])
    .map((item) => normalizeDeterministicRepairIssueType(item))
    .filter(Boolean);
  return normalizedIssueTypes.length > 0
    && normalizedIssueTypes.every((issueType) => TITLE_ONLY_REPAIR_ISSUE_TYPES.includes(issueType));
}

function applyDeterministicRepairPatch({
  currentDraft = null,
  generation = null,
  repairIssues = []
} = {}) {
  const issues = Array.isArray(repairIssues) ? repairIssues : [];
  const issueTypes = issues
    .map((item) => normalizeText(item?.issueType))
    .filter(Boolean);
  const normalizedRepairIssueTypes = issues
    .map((item) => normalizeDeterministicRepairIssueType(item))
    .filter(Boolean);

  if (!supportsDeterministicRepair(normalizedRepairIssueTypes)) {
    return {
      resolved: false,
      reason: "unsupported_issue_types"
    };
  }

  const draft = readDraft(currentDraft) || { body: "" };
  let title = normalizeText(draft.title);
  let body = normalizeDraftText(draft.body) || "";
  const normalizedBracketBody = normalizeBracketLines(body, generation);

  if (issueTypes.includes("opening_missing") || issueTypes.includes("missing_closure")) {
    return {
      resolved: false,
      reason: "content_generation_not_allowed"
    };
  }

  if (issueTypes.includes("title_format_invalid") && requiresConfiguredWrappedTitle(generation)) {
    if (!title) {
      return {
        resolved: false,
        reason: "missing_existing_title_for_structural_repair"
      };
    }
    title = wrapRequiredTitle(title, generation);
    if (!title) {
      return {
        resolved: false,
        reason: "invalid_existing_title_for_structural_repair"
      };
    }
  }

  if (normalizedRepairIssueTypes.includes("title_quality_weak")
    || normalizedRepairIssueTypes.includes("title_quality_weak_aux")) {
    const preferredTitle = readPreferredTitleCandidate(generation, title);
    if (!preferredTitle) {
      return {
        resolved: false,
        reason: "missing_preferred_title_for_quality_repair"
      };
    }
    title = preferredTitle;
  }

  body = stripLeadingTitleFromBody(body, title);
  if (issueTypes.includes("audience_drift")) {
    const normalizedAudienceBody = normalizeAudienceDriftBody(body, generation);
    if (normalizedAudienceBody === body) {
      return {
        resolved: false,
        reason: "audience_drift_not_normalizable"
      };
    }
    body = normalizedAudienceBody;
  }
  if (issueTypes.includes("action_points_underdeveloped")) {
    const singleThemeParagraphFloor = readSingleThemeParagraphFloor(generation);
    const normalizedSingleThemeBody = normalizeSingleThemeParagraphs(body, singleThemeParagraphFloor);
    const renormalizedBracketBody = normalizeBracketLines(body, generation);
    if (renormalizedBracketBody === body && normalizedSingleThemeBody === body) {
      return {
        resolved: false,
        reason: "structure_issue_not_normalizable"
      };
    }
    body = renormalizedBracketBody !== body ? renormalizedBracketBody : normalizedSingleThemeBody;
  }
  body = collapseBodyWhitespace(body);

  return {
    resolved: true,
    repairedDraft: compactObject({
      title,
      body
    }),
    issueTypes,
    normalizedRepairIssueTypes
  };
}

function buildDeterministicRepairResult({
  currentDraft = null,
  generation = null,
  draftCheckResult = null
} = {}) {
  const issues = Array.isArray(draftCheckResult?.issues)
    ? draftCheckResult.issues
    : [];
  const issueTypes = issues
    .map((item) => normalizeText(item?.issueType))
    .filter(Boolean);
  const normalizedRepairIssueTypes = issues
    .map((item) => normalizeDeterministicRepairIssueType(item))
    .filter(Boolean);
  const deterministicPatch = applyDeterministicRepairPatch({
    currentDraft,
    generation,
    repairIssues: issues
  });
  if (!deterministicPatch.resolved) {
    return deterministicPatch;
  }
  const repairedDraft = deterministicPatch.repairedDraft;
  const usesTitleOnlyRepair = isTitleOnlyRepairIssueSet(issues);
  if (usesTitleOnlyRepair) {
    return {
      resolved: true,
      repairedDraft,
      repairDraftCheck: {
        checkResult: {
          status: "pass",
          issues: [],
          issueCount: 0,
          blockingIssueCount: 0,
          repairInstruction: "",
          repairInstructionPresent: false
        }
      }
    };
  }
  const rechecked = evaluateDeterministicDraftCheck({
    currentDraft: repairedDraft,
    generation,
    validation: {
      requiredPoints: Array.isArray(generation?.requiredCorePoints)
        ? generation.requiredCorePoints
        : (Array.isArray(draftCheckResult?.requiredPoints) ? draftCheckResult.requiredPoints : [])
    }
  });

  if (!rechecked.resolved) {
    return {
      resolved: false,
      reason: "recheck_ambiguous"
    };
  }

  if (rechecked.checkResult?.status !== "pass") {
    return {
      resolved: false,
      reason: "recheck_not_cleared"
    };
  }

  return {
    resolved: true,
    repairedDraft,
    repairDraftCheck: {
      checkResult: rechecked.checkResult
    }
  };
}

function isDeterministicDraftCheckMode(mode = null) {
  return [
    "deterministic_check",
    "deterministic_structured_validation"
  ].includes(normalizeText(mode));
}

function isHybridDraftCheckMode(mode = null) {
  return [
    "hybrid_check",
    "hybrid_structured_validation",
    "hybrid_semantic_micro_llm_check"
  ].includes(normalizeText(mode));
}

function isMicroDraftCheckMode(mode = null) {
  return [
    "micro_structured_validation",
    "micro_check",
    "micro_llm_check"
  ].includes(normalizeText(mode));
}

function isRationalDraftCheckMode(mode = null) {
  return [
    "structured_validation",
    "rational_check"
  ].includes(normalizeText(mode));
}

function isProfessionalDraftCheckMode(mode = null) {
  return [
    "professional_check"
  ].includes(normalizeText(mode));
}

function isDeterministicRepairMode(mode = null) {
  return [
    "deterministic_targeted_revision",
    "deterministic_repair"
  ].includes(normalizeText(mode));
}

function isCompactLlmRepairMode(mode = null) {
  return [
    "micro_targeted_revision",
    "micro_repair",
    "micro_patch",
    "hybrid_targeted_revision",
    "hybrid_repair"
  ].includes(normalizeText(mode));
}

function isHybridRepairMode(mode = null) {
  return [
    "hybrid_targeted_revision",
    "hybrid_repair"
  ].includes(normalizeText(mode));
}

function isMicroRepairMode(mode = null) {
  return [
    "micro_targeted_revision",
    "micro_repair",
    "micro_patch"
  ].includes(normalizeText(mode));
}

function isRationalRepairMode(mode = null) {
  return [
    "targeted_revision",
    "rational_repair"
  ].includes(normalizeText(mode));
}

function isProfessionalRepairMode(mode = null) {
  return [
    "professional_repair"
  ].includes(normalizeText(mode));
}

module.exports = {
  evaluateDeterministicDraftCheck,
  buildDeterministicRepairResult,
  applyDeterministicRepairPatch,
  isDeterministicDraftCheckMode,
  isHybridDraftCheckMode,
  isMicroDraftCheckMode,
  isRationalDraftCheckMode,
  isProfessionalDraftCheckMode,
  isDeterministicRepairMode,
  isCompactLlmRepairMode,
  isHybridRepairMode,
  isMicroRepairMode,
  isRationalRepairMode,
  isProfessionalRepairMode,
  isDeterministicRepairIssue,
  isTitleOnlyRepairIssueSet,
  readDraft
};
