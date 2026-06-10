"use strict";

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeText(value = "") {
  return typeof value === "string" ? value.trim() : "";
}

function escapeRegExp(value = "") {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function readOutputContract(generation = null) {
  if (isPlainObject(generation?.outputContract)) {
    return generation.outputContract;
  }
  return null;
}

function readTitleWrapperPolicy(generation = null) {
  const outputContract = readOutputContract(generation);
  if (!isPlainObject(outputContract?.titleWrapperPolicy)) {
    return null;
  }
  const directPolicy = outputContract.titleWrapperPolicy;
  return {
    required: directPolicy.required === true,
    left: normalizeText(directPolicy.left),
    right: normalizeText(directPolicy.right),
    label: normalizeText(directPolicy.label)
  };
}

function stripConfiguredTitleWrapper(value = "", generation = null) {
  const text = normalizeText(value);
  const policy = readTitleWrapperPolicy(generation);
  if (!policy?.left || !policy?.right) {
    return text;
  }
  const pattern = new RegExp(`^${escapeRegExp(policy.left)}([\\s\\S]*?)${escapeRegExp(policy.right)}$`, "u");
  const matched = text.match(pattern);
  if (matched) {
    const inner = normalizeText(matched[1]);
    return inner.includes(policy.left) || inner.includes(policy.right) ? "" : inner;
  }
  if (text.includes(policy.left) || text.includes(policy.right)) {
    return "";
  }
  return text;
}

function compressAdjacentTitleSegments(innerTitle = "") {
  const normalizedInner = normalizeText(innerTitle);
  if (!/[、／/|｜]/u.test(normalizedInner)) {
    return normalizedInner;
  }

  const segments = normalizedInner
    .split(/[、／/|｜]/u)
    .map((item) => normalizeText(item))
    .filter(Boolean);
  if (segments.length <= 1) {
    return normalizedInner;
  }

  const compactSegments = [];
  for (const segment of segments) {
    const lastSegment = compactSegments[compactSegments.length - 1] || "";
    if (!lastSegment) {
      compactSegments.push(segment);
      continue;
    }
    if (lastSegment === segment) {
      continue;
    }
    if (lastSegment.length >= segment.length && lastSegment.includes(segment)) {
      continue;
    }
    if (segment.length > lastSegment.length && segment.includes(lastSegment)) {
      compactSegments[compactSegments.length - 1] = segment;
      continue;
    }
    compactSegments.push(segment);
  }

  return compactSegments.join("、");
}

function wrapConfiguredTitle(title = "", generation = null, alternateInner = "") {
  const policy = readTitleWrapperPolicy(generation);
  const inner = stripConfiguredTitleWrapper(title, generation)
    || stripConfiguredTitleWrapper(alternateInner, generation);
  if (!inner) {
    return "";
  }
  return policy?.left && policy?.right ? `${policy.left}${inner}${policy.right}` : inner;
}

function requiresConfiguredTitleWrapper(generation = null) {
  const policy = readTitleWrapperPolicy(generation);
  return policy?.required === true && Boolean(policy.left && policy.right);
}

function hasConfiguredWrappedTitle(title = "", generation = null) {
  const text = normalizeText(title);
  const policy = readTitleWrapperPolicy(generation);
  if (!policy?.left || !policy?.right) {
    return false;
  }
  const pattern = new RegExp(`^${escapeRegExp(policy.left)}[^${escapeRegExp(policy.left + policy.right)}]+${escapeRegExp(policy.right)}$`, "u");
  return pattern.test(text);
}

function readTitleQualityPolicy(generation = null) {
  return isPlainObject(generation?.outputContract?.titleQualityPolicy)
    ? generation.outputContract.titleQualityPolicy
    : null;
}

function normalizeTitleCandidate(title = "", generation = null) {
  const normalizedTitle = normalizeText(title);
  if (!normalizedTitle) {
    return "";
  }

  const compactInner = compressAdjacentTitleSegments(stripConfiguredTitleWrapper(normalizedTitle, generation));
  if (!compactInner) {
    return "";
  }

  return requiresConfiguredTitleWrapper(generation)
    ? wrapConfiguredTitle(compactInner, generation)
    : compactInner;
}

function hasWeakTitleQuality(title = "", generation = null) {
  const policy = readTitleQualityPolicy(generation);
  if (!policy || policy.required !== true) {
    return false;
  }

  const normalizedTitle = normalizeText(title);
  const innerTitle = stripConfiguredTitleWrapper(normalizedTitle, generation);
  if (!innerTitle) {
    return false;
  }
  if (compressAdjacentTitleSegments(innerTitle) !== innerTitle) {
    return true;
  }

  const minInnerLength = Number(policy.minInnerLength || 0);
  if (Number.isFinite(minInnerLength) && minInnerLength > 0 && innerTitle.length < minInnerLength) {
    return true;
  }

  const disallowedTitles = Array.isArray(policy.disallowedTitles)
    ? policy.disallowedTitles.map(normalizeText).filter(Boolean)
    : [];
  if (disallowedTitles.includes(normalizedTitle)) {
    return true;
  }

  const disallowedInnerExactPhrases = Array.isArray(policy.disallowedInnerExactPhrases)
    ? policy.disallowedInnerExactPhrases.map(normalizeText).filter(Boolean)
    : [];
  if (disallowedInnerExactPhrases.includes(innerTitle)) {
    return true;
  }

  const disallowedInnerSuffixes = Array.isArray(policy.disallowedInnerSuffixes)
    ? policy.disallowedInnerSuffixes.map(normalizeText).filter(Boolean)
    : [];
  if (disallowedInnerSuffixes.some((suffix) => suffix && innerTitle.endsWith(suffix))) {
    return true;
  }

  const disallowedInnerPatterns = Array.isArray(policy.disallowedInnerPatterns)
    ? policy.disallowedInnerPatterns.map(normalizeText).filter(Boolean)
    : [];
  if (disallowedInnerPatterns.some((pattern) => {
    try {
      return new RegExp(pattern, "u").test(innerTitle);
    } catch {
      return false;
    }
  })) {
    return true;
  }

  const disallowedInnerKeywordSets = Array.isArray(policy.disallowedInnerKeywordSets)
    ? policy.disallowedInnerKeywordSets
      .filter((item) => Array.isArray(item))
      .map((item) => item.map(normalizeText).filter(Boolean))
      .filter((item) => item.length > 0)
    : [];
  if (disallowedInnerKeywordSets.some((keywordSet) => keywordSet.every((token) => innerTitle.includes(token)))) {
    return true;
  }

  const cueTokens = Array.isArray(policy.cueTokens)
    ? policy.cueTokens.map(normalizeText).filter(Boolean)
    : [];
  if (policy.requireCueToken === true && cueTokens.length > 0) {
    const matchedCueTokenCount = cueTokens.filter((token) => innerTitle.includes(token)).length;
    const minCueTokenMatches = Number(policy.minCueTokenMatches || 1);
    if (matchedCueTokenCount < Math.max(1, minCueTokenMatches)) {
      return true;
    }
  }

  return false;
}

function collectPreferredTitleCandidates(generation = null) {
  const policy = readTitleQualityPolicy(generation);
  const preferredExamples = Array.isArray(policy?.preferredExamples)
    ? policy.preferredExamples.map((item) => normalizeTitleCandidate(item, generation)).filter(Boolean)
    : [];
  const directTitleExample = normalizeTitleCandidate(generation?.outputContract?.titleExample, generation);
  return Array.from(new Set([
    ...preferredExamples,
    directTitleExample
  ].filter(Boolean)));
}

function normalizeWeakTitleCandidate(title = "", generation = null) {
  const normalizedTitle = normalizeTitleCandidate(title, generation);
  if (!normalizedTitle || !hasWeakTitleQuality(normalizedTitle, generation)) {
    return normalizedTitle;
  }

  const policy = readTitleQualityPolicy(generation);
  const innerTitle = stripConfiguredTitleWrapper(normalizedTitle, generation);
  const suffixCandidates = Array.isArray(policy?.repairTrimSuffixes)
    ? Array.from(new Set(policy.repairTrimSuffixes.map(normalizeText).filter(Boolean)))
      .sort((left, right) => right.length - left.length)
    : [];
  const matchingSuffixes = suffixCandidates.filter((suffix) => innerTitle.endsWith(suffix));
  const longestMatchingLength = matchingSuffixes.reduce((result, suffix) => Math.max(result, suffix.length), 0);

  for (const suffix of matchingSuffixes.filter((item) => item.length === longestMatchingLength)) {
    const trimmedInner = innerTitle.slice(0, -suffix.length).trim();
    if (!trimmedInner) {
      continue;
    }
    const candidate = requiresConfiguredTitleWrapper(generation)
      ? wrapConfiguredTitle(trimmedInner, generation)
      : trimmedInner;
    if (!hasWeakTitleQuality(candidate, generation)) {
      return candidate;
    }
  }

  return "";
}

function readPreferredTitleCandidate(generation = null, currentTitle = "") {
  const salvagedCurrentTitle = normalizeWeakTitleCandidate(currentTitle, generation);
  if (salvagedCurrentTitle) {
    return salvagedCurrentTitle;
  }

  const candidates = collectPreferredTitleCandidates(generation);
  for (const candidate of candidates) {
    const normalizedCandidate = requiresConfiguredTitleWrapper(generation)
      ? wrapConfiguredTitle(candidate, generation)
      : candidate;
    if (!hasWeakTitleQuality(normalizedCandidate, generation)) {
      return normalizedCandidate;
    }
  }

  if (candidates.length > 0) {
    return requiresConfiguredTitleWrapper(generation)
      ? wrapConfiguredTitle(candidates[0], generation)
      : candidates[0];
  }

  return "";
}

module.exports = {
  hasWeakTitleQuality,
  readPreferredTitleCandidate,
  readTitleQualityPolicy,
  normalizeWeakTitleCandidate,
  requiresConfiguredTitleWrapper,
  hasConfiguredWrappedTitle,
  readTitleWrapperPolicy,
  stripConfiguredTitleWrapper,
  wrapConfiguredTitle
};
