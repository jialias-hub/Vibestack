"use strict";

function normalizeText(value) {
  return String(value || "").trim();
}

function includesAny(text, keywords) {
  const source = String(text || "");
  return (keywords || []).some((keyword) => keyword && source.includes(keyword));
}

function splitClauses(text) {
  return String(text || "")
    .split(/[。！？!?；;\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function getWordCount(text) {
  return String(text || "").replace(/\s+/g, "").length;
}

function getIssueTypes(checkResult) {
  return new Set((checkResult?.issues || []).map((item) => item.issueType).filter(Boolean));
}

function getContractRuntimeSnapshot(handoffRecord) {
  return handoffRecord?.handoff?.expression_preferences?.contractRuntimeSnapshot || {};
}

function getResolvedPackKind(handoffRecord) {
  return handoffRecord?.handoff?.locked_core?.renderFrame?.ruleRuntimeMeta?.packRuntime?.packKind || null;
}

function getResolvedScenario(handoffRecord) {
  return handoffRecord?.handoff?.request_meta?.scenario || null;
}

function getResolvedGradeBand(handoffRecord) {
  return handoffRecord?.handoff?.context_brief?.audience?.gradeConsumptionBand || null;
}

function getResolvedAudienceMode(handoffRecord) {
  return handoffRecord?.handoff?.context_brief?.audience?.audienceMode
    || handoffRecord?.handoff?.context_brief?.voice?.audienceMode
    || handoffRecord?.handoff?.context_brief?.voice?.audienceFacingLabel
    || null;
}

function normalizeAudienceMode(value) {
  const text = normalizeText(value);
  if (text === "student_oral" || text === "student_announcement" || text === "oral_only" || text === "classroom_oral") {
    return "student_oral";
  }
  if (text === "parent_group" || text === "parent_group_sync" || text === "family_notice") {
    return "parent_group";
  }
  return text || null;
}

function isStudentAudienceMode(value) {
  return normalizeAudienceMode(value) === "student_oral";
}

function isParentFacingText(text) {
  return includesAny(text, [
    "各位家长",
    "家长们",
    "家长群",
    "请家长",
    "家长要",
    "家长请",
    "家长监护",
    "家长看护",
    "家长配合",
    "家长承接",
    "家长马上能做",
    "家长按约定地点接送"
  ]);
}

function getSalutation(handoffRecord) {
  const audienceMode = getResolvedAudienceMode(handoffRecord);
  const fallbackSalutation = isStudentAudienceMode(audienceMode)
    ? "同学们"
    : (normalizeAudienceMode(audienceMode) === "parent_group" ? "各位家长" : "");
  const resolved = normalizeText(
    handoffRecord?.handoff?.context_brief?.audience?.salutation
    || handoffRecord?.handoff?.pack_authoring_prompt?.businessPromptAsset?.slotValues?.appellation
    || fallbackSalutation
  );
  if (isStudentAudienceMode(audienceMode) && isParentFacingText(resolved)) {
    return "同学们";
  }
  return resolved;
}

function renderTemplate(template, slots) {
  return String(template || "").replace(/\{\{(\w+)\}\}/g, (_, key) => {
    const value = slots?.[key];
    return value === null || value === undefined ? "" : String(value);
  });
}

function chooseAudienceToneConfig(audienceTonePolicy = {}) {
  const entries = Object.values(audienceTonePolicy || {}).filter((item) => item && typeof item === "object");
  return entries[0] || null;
}

function chooseAudienceToneConfigForMode(audienceTonePolicy = {}, audienceMode = null) {
  if (audienceMode && audienceTonePolicy?.[audienceMode] && typeof audienceTonePolicy[audienceMode] === "object") {
    return audienceTonePolicy[audienceMode];
  }

  return chooseAudienceToneConfig(audienceTonePolicy);
}

function pickTemplateValue(templateEntry, slots) {
  if (!templateEntry) {
    return "";
  }
  const value = typeof templateEntry === "string"
    ? templateEntry
    : (templateEntry.default || "");
  return normalizeText(renderTemplate(value, slots));
}

function pickTemplateValueForAudience(templateEntry, slots, audienceMode = null) {
  if (!templateEntry || typeof templateEntry !== "object") {
    return pickTemplateValue(templateEntry, slots);
  }

  const audienceValue = audienceMode && templateEntry.byAudienceMode
    ? templateEntry.byAudienceMode[audienceMode]
    : null;
  const resolvedValue = audienceValue !== undefined
    ? audienceValue
    : (templateEntry.default || "");
  return normalizeText(renderTemplate(resolvedValue, slots));
}

function collectAudienceForbiddenPhrases(audienceToneConfig = {}, audienceMode = null) {
  const fromPolicy = Array.isArray(audienceToneConfig?.forbiddenPhrases)
    ? audienceToneConfig.forbiddenPhrases
    : [];
  if (!isStudentAudienceMode(audienceMode)) {
    return fromPolicy.filter(Boolean);
  }
  return Array.from(new Set([
    ...fromPolicy,
    "各位家长",
    "家长们",
    "家长群",
    "请家长",
    "家长要",
    "家长请",
    "家长监护",
    "家长看护",
    "家长配合",
    "家长承接",
    "家长马上能做",
    "家长按约定地点接送"
  ].filter(Boolean)));
}

function removeForbiddenAudienceClauses(text, forbiddenPhrases = []) {
  const source = normalizeText(text);
  if (!source || forbiddenPhrases.length === 0 || !includesAny(source, forbiddenPhrases)) {
    return source;
  }

  const clauses = splitClauses(source);
  const kept = clauses.filter((clause) => !includesAny(clause, forbiddenPhrases));
  if (kept.length > 0 && kept.length < clauses.length) {
    return kept.map((clause) => normalizeSentence(clause)).join("");
  }

  return source;
}

function sanitizeAudienceDriftForFinisher(text, audienceMode, salutation, audienceToneConfig = {}) {
  const normalizedMode = normalizeAudienceMode(audienceMode);
  const forbiddenPhrases = collectAudienceForbiddenPhrases(audienceToneConfig, normalizedMode);
  let nextText = normalizeText(text);
  const forbiddenHitsBefore = forbiddenPhrases.filter((phrase) => phrase && nextText.includes(phrase));

  if (normalizedMode === "student_oral" && nextText) {
    const studentSalutation = normalizeText(salutation) || "同学们";
    nextText = nextText
      .replace(/^(各位家长|家长们)[，,、\s]*(同学们[，,]?)/g, "$2")
      .replace(/^(各位家长|家长们)[，,、\s]*/g, `${studentSalutation}，`);
    nextText = removeForbiddenAudienceClauses(nextText, forbiddenPhrases);
  }

  const forbiddenHitsAfter = forbiddenPhrases.filter((phrase) => phrase && nextText.includes(phrase));
  return {
    text: nextText,
    diagnostics: {
      productionFinisherInputAudienceMode: normalizedMode || audienceMode || null,
      productionFinisherOutputAudienceMode: normalizedMode || audienceMode || null,
      productionFinisherAudienceDriftDetected: forbiddenHitsBefore.length > 0,
      productionFinisherForbiddenHitsBefore: forbiddenHitsBefore,
      productionFinisherForbiddenHitsAfter: forbiddenHitsAfter
    }
  };
}

function normalizeSentence(sentence, ensureComma = false) {
  let text = normalizeText(sentence)
    .replace(/[，,]+$/g, "")
    .replace(/[。！？!?；;]+$/g, "");
  if (!text) {
    return "";
  }
  if (ensureComma) {
    return `${text}，`;
  }
  return `${text}。`;
}

function splitNaturalParagraphs(text) {
  const source = String(text || "");
  if (!source.trim()) {
    return [];
  }

  return source
    .split(/\n\s*\n+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function joinNaturalParagraphs(paragraphs, separator = "double_newline") {
  const filtered = (paragraphs || []).map((item) => normalizeText(item)).filter(Boolean);
  if (filtered.length === 0) {
    return "";
  }

  return separator === "single_newline"
    ? filtered.join("\n")
    : filtered.join("\n\n");
}

function normalizeParagraphLike(text) {
  return normalizeText(text)
    .replace(/[。！？!?；;]+$/g, "");
}

function hasNaturalParagraphBreak(text) {
  return /\n\s*\n/.test(String(text || ""));
}

function hasLiveDismissalSceneSpeech(text, audienceMode, salutation = "") {
  const source = normalizeText(text);
  if (!source) {
    return false;
  }

  const normalizedAudienceMode = normalizeAudienceMode(audienceMode);
  const sceneOpening = includesAny(source.slice(0, 40), [
    salutation,
    normalizedAudienceMode === "student_oral" ? "同学们" : null,
    normalizedAudienceMode === "parent_group" ? "各位家长" : null,
    "今天放学",
    "放学前",
    "一会儿放学",
    "走到路口",
    "出了校门"
  ].filter(Boolean));
  const flowHits = [
    ["走到路口", "到了路口", "过马路", "过街"],
    ["斑马线", "看清", "停一停", "先观察"],
    ["接送点", "约定地点", "约定路线", "校门口"],
    ["放学路上", "路上", "经过车边", "经过水边", "人多的路口"],
    ["遇到雨天", "积水", "视线不清", "低洼处", "慢一点"]
  ].filter((keywords) => includesAny(source, keywords)).length;
  const teacherSpeechLead = includesAny(source, [
    "记住",
    "别急",
    "先停一停",
    "走到",
    "到了",
    "如果放学路上",
    "天气不好时"
  ]);

  return sceneOpening && flowHits >= 2 && teacherSpeechLead;
}

function buildLeadParagraph({ openingText, backgroundText }) {
  const opening = normalizeText(openingText);
  const background = normalizeText(backgroundText);
  if (!opening && !background) {
    return "";
  }
  if (opening && background) {
    return `${normalizeSentence(opening, true)}${background}`.replace(/，$/, "。");
  }
  return normalizeSentence(opening || background);
}

function buildClosingParagraph({ parentText, closureText }) {
  const parent = normalizeText(parentText);
  const closure = normalizeText(closureText);
  if (!parent && !closure) {
    return "";
  }
  if (parent && closure) {
    return `${normalizeSentence(parent, true)}${closure}`.replace(/，$/, "。");
  }
  return normalizeSentence(parent || closure);
}

function buildDensitySupportParagraph({
  backgroundText,
  actionTexts,
  parentText,
  closureText
}) {
  const parts = [];
  if (backgroundText) {
    parts.push(normalizeSentence(backgroundText));
  }
  for (const item of (actionTexts || []).slice(0, 2)) {
    parts.push(normalizeSentence(item));
  }
  if (parentText) {
    parts.push(normalizeSentence(parentText));
  } else if (closureText) {
    parts.push(normalizeSentence(closureText));
  }

  return parts.join("");
}

function appendMissingActionSentences(baseParagraph, actionTexts, matchedActionIds, actionGroups = [], currentAudienceMode = null) {
  const currentText = normalizeText(baseParagraph);
  const missingActionTexts = [];

  for (const group of actionGroups) {
    if (!group?.actionId || matchedActionIds.has(group.actionId)) {
      continue;
    }
    if (Array.isArray(group.forbiddenAudienceModes) && group.forbiddenAudienceModes.includes(currentAudienceMode)) {
      continue;
    }
    const matchedText = actionTexts.find((item) => includesAny(item, [group.displayText]) || normalizeText(item) === normalizeText(group.displayText));
    const text = matchedText || group.displayText || "";
    if (text) {
      missingActionTexts.push(normalizeSentence(text));
    }
  }

  if (missingActionTexts.length === 0) {
    return currentText;
  }

  const base = currentText ? `${normalizeParagraphLike(currentText)}。` : "";
  return `${base}${missingActionTexts.join("")}`;
}

function paragraphContainsAny(paragraph, keywords = []) {
  return includesAny(paragraph, keywords);
}

function detectActionGroupMatches(bodyText, actionGroups = []) {
  const body = normalizeText(bodyText);
  return actionGroups.reduce((result, group) => {
    if (!group?.actionId) {
      return result;
    }
    const matched = (group.keywordGroups || []).every((keywordGroup) => includesAny(body, keywordGroup || []))
      || includesAny(body, [group.displayText]);
    if (matched) {
      result.add(group.actionId);
    }
    return result;
  }, new Set());
}

function buildActionSentenceTexts({
  actionGroups,
  matchedActionIds,
  requestedActionPointCount,
  currentGradeBand,
  currentAudienceMode
}) {
  const selected = [];
  for (const group of actionGroups || []) {
    if (!group?.actionId) {
      continue;
    }
    if (Array.isArray(group.forbiddenAudienceModes) && group.forbiddenAudienceModes.includes(currentAudienceMode)) {
      continue;
    }
    if (matchedActionIds.has(group.actionId) || selected.length < requestedActionPointCount) {
      const candidate = group?.variantsByGradeBand?.[currentGradeBand] || group.displayText || "";
      const normalized = normalizeText(candidate);
      if (normalized && !selected.includes(normalized)) {
        selected.push(normalized);
      }
    }
    if (selected.length >= requestedActionPointCount) {
      break;
    }
  }
  return selected;
}

function buildFinishedBody({
  currentDraft,
  finisherPolicy,
  readinessPolicy,
  handoffRecord,
  currentCheck,
  diagnostics = null
}) {
  const currentGradeBand = getResolvedGradeBand(handoffRecord);
  const currentAudienceMode = getResolvedAudienceMode(handoffRecord);
  const currentBody = normalizeText(currentDraft?.body || "");
  const issueTypes = getIssueTypes(currentCheck);
  const slots = {
    salutation: getSalutation(handoffRecord)
  };

  const contentDensityPolicy = finisherPolicy?.contentDensityPolicy || {};
  const paragraphizationPolicy = finisherPolicy?.paragraphizationPolicy || {};
  const paragraphMergePolicy = finisherPolicy?.paragraphMergePolicy || {};
  const finisherPatchPolicy = finisherPolicy?.finisherPatchPolicy || {};
  const templateConfig = finisherPolicy?.localFinisherTemplates || {};
  const currentGenerationPlan = handoffRecord?.handoff?.expression_preferences?.runtimeExecutionPlan?.generationPlan
    || handoffRecord?.handoff?.context_brief?.topic
    || {};
  const minimumActionPointCount = Number(
    readinessPolicy?.actionPointNormalizationPolicy?.minimumActionPointLimit || 0
  );
  const requestedActionPointCount = Math.max(
    minimumActionPointCount > 0 ? minimumActionPointCount : 1,
    Math.min(
      Number(currentGenerationPlan?.requestedActionPointCount || 3) || 3,
      3
    )
  );
  const openingText = pickTemplateValueForAudience(templateConfig.opening, slots, currentAudienceMode);
  const backgroundText = pickTemplateValueForAudience(templateConfig.scenarioBackground, slots, currentAudienceMode);
  const parentText = pickTemplateValueForAudience(templateConfig.parentCooperation, slots, currentAudienceMode);
  const closureText = pickTemplateValueForAudience(templateConfig.safetyClosure, slots, currentAudienceMode);
  const matchedActionIds = detectActionGroupMatches(currentBody, templateConfig.actionPointGroups);
  const actionTexts = buildActionSentenceTexts({
    actionGroups: templateConfig.actionPointGroups,
    matchedActionIds,
    requestedActionPointCount,
    currentGradeBand,
    currentAudienceMode
  });
  const densitySupportParagraph = buildDensitySupportParagraph({
    backgroundText,
    actionTexts,
    parentText,
    closureText
  });
  const audienceToneConfig = chooseAudienceToneConfigForMode(
    finisherPolicy?.audienceToneAdjustmentPolicy || {},
    currentAudienceMode
  );
  const inputAudienceScan = sanitizeAudienceDriftForFinisher(currentBody, currentAudienceMode, slots.salutation, audienceToneConfig);
  const inputHasSceneSpeech = hasLiveDismissalSceneSpeech(currentBody, currentAudienceMode, slots.salutation);
  const preserveStructuredParagraphs = normalizeAudienceMode(currentAudienceMode) === "parent_group"
    && hasNaturalParagraphBreak(currentBody);
  const shouldRespectExistingSceneSpeech = (inputHasSceneSpeech || preserveStructuredParagraphs)
    && !issueTypes.has("sceneSpeechAbsentDetected")
    && !issueTypes.has("templateFillStyleDetected")
    && !issueTypes.has("mechanicalCanonicalCopyDetected")
    && !issueTypes.has("ruleCompressionSentenceDetected")
    && !issueTypes.has("weatherActionSceneMismatchDetected")
    && !issueTypes.has("localityGuidanceOralizationMissing");
  if (diagnostics) {
    Object.assign(diagnostics, inputAudienceScan.diagnostics);
  }
  const existingParagraphs = splitNaturalParagraphs(currentBody);
  const preserveExistingParagraphs = finisherPatchPolicy.preserveUnflaggedParagraphs !== false;
  const hasBodyIssues = issueTypes.has("dismissal_content_too_thin")
    || issueTypes.has("action_points_underdeveloped")
    || issueTypes.has("action_point_limit_exceeded");
  const leadParagraph = buildLeadParagraph({ openingText, backgroundText });
  const closingParagraph = buildClosingParagraph({ parentText, closureText });
  const shouldParagraphize = paragraphizationPolicy.enabled
    && paragraphizationPolicy.preferNaturalParagraphs
    && (
      issueTypes.has("dismissal_content_too_thin")
      || issueTypes.has("opening_missing")
      || issueTypes.has("scenario_background_missing")
      || issueTypes.has("safety_closure_missing")
      || issueTypes.has("parent_group_tone_weak")
      || issueTypes.has("action_points_underdeveloped")
      || issueTypes.has("sceneSpeechAbsentDetected")
      || issueTypes.has("templateFillStyleDetected")
      || (currentBody && !hasNaturalParagraphBreak(currentBody))
    )
    && (!shouldRespectExistingSceneSpeech);

  let nextParagraphs = preserveExistingParagraphs
    ? existingParagraphs.slice()
    : [];

  if (nextParagraphs.length === 0 && currentBody) {
    nextParagraphs = [currentBody];
  }

  if (nextParagraphs.length === 0) {
    const initialActionParagraph = actionTexts.map((item) => normalizeSentence(item)).join("");
    nextParagraphs = [leadParagraph, initialActionParagraph, closingParagraph].filter(Boolean);
  } else {
    const shouldPatchLead = issueTypes.has("opening_missing")
      || issueTypes.has("scenario_background_missing")
      || (paragraphizationPolicy.separateLeadParagraph && !paragraphContainsAny(nextParagraphs[0], [slots.salutation]));
    if (shouldPatchLead && leadParagraph) {
      if (paragraphContainsAny(nextParagraphs[0], [slots.salutation])) {
        nextParagraphs[0] = normalizeText(nextParagraphs[0]);
      } else {
        nextParagraphs.unshift(leadParagraph);
      }
    }

    const coreParagraphIndex = Math.min(nextParagraphs.length - 1, shouldPatchLead ? 1 : 0);
    const currentCoreParagraph = nextParagraphs[coreParagraphIndex] || "";
    const shouldPatchBody = !shouldRespectExistingSceneSpeech
      && (hasBodyIssues || (!preserveExistingParagraphs && shouldParagraphize && nextParagraphs.length <= 2));
    if (shouldPatchBody) {
      nextParagraphs[coreParagraphIndex] = appendMissingActionSentences(
        currentCoreParagraph,
        actionTexts,
        matchedActionIds,
        templateConfig.actionPointGroups,
        currentAudienceMode
      );
    }

    const shouldPatchClosing = issueTypes.has("safety_closure_missing")
      || issueTypes.has("parent_group_tone_weak")
      || (paragraphizationPolicy.separateClosingParagraph && nextParagraphs.length < 3);
    const allowClosingAppendOnPreservedBody = shouldRespectExistingSceneSpeech
      && normalizeAudienceMode(currentAudienceMode) === "parent_group"
      && issueTypes.has("safety_closure_missing");
    if ((allowClosingAppendOnPreservedBody || !shouldRespectExistingSceneSpeech) && shouldPatchClosing && closingParagraph) {
      const lastParagraph = nextParagraphs[nextParagraphs.length - 1] || "";
      const audienceForbidden = Array.isArray(audienceToneConfig?.forbiddenPhrases)
        ? audienceToneConfig.forbiddenPhrases
        : [];
      if (!lastParagraph || includesAny(lastParagraph, audienceForbidden)) {
        nextParagraphs[nextParagraphs.length - 1] = closingParagraph;
      } else if (!includesAny(lastParagraph, [normalizeParagraphLike(closureText), normalizeParagraphLike(parentText)])) {
        nextParagraphs.push(closingParagraph);
      }
    }
  }

  if (shouldParagraphize
    && leadParagraph
    && paragraphizationPolicy.separateLeadParagraph
    && !nextParagraphs.some((paragraph) => paragraphContainsAny(paragraph, [slots.salutation, normalizeParagraphLike(backgroundText)]))) {
    nextParagraphs.unshift(leadParagraph);
  }

  if (currentAudienceMode === "student_oral" || currentAudienceMode === "student_announcement" || currentAudienceMode === "oral_only") {
    nextParagraphs = nextParagraphs.map((paragraph) => normalizeText(paragraph).replace(/^各位家长[，,]?/g, "同学们，"));
  }
  if (shouldParagraphize
    && issueTypes.has("opening_missing")
    && leadParagraph
    && !nextParagraphs.some((paragraph) => paragraphContainsAny(paragraph, [normalizeParagraphLike(backgroundText)]))) {
    nextParagraphs.unshift(leadParagraph);
  }
  if (shouldParagraphize
    && finisherPolicy?.leadPolicy?.required
    && slots.salutation
    && !nextParagraphs.some((paragraph) => paragraphContainsAny(paragraph, [slots.salutation]))) {
    const firstParagraph = normalizeText(nextParagraphs[0] || "");
    nextParagraphs[0] = `${slots.salutation}，${normalizeParagraphLike(firstParagraph)}。`;
  }

  const preserveExistingParagraphShape = !shouldParagraphize
    && nextParagraphs.length > 1
    && hasNaturalParagraphBreak(currentBody);
  let nextBody = (shouldParagraphize || preserveExistingParagraphShape)
    ? joinNaturalParagraphs(
        nextParagraphs,
        paragraphMergePolicy.paragraphSeparator || paragraphizationPolicy.paragraphSeparator || "double_newline"
      )
    : nextParagraphs.join("");
  const minCount = Number(contentDensityPolicy?.targetRange?.[0] || 0);
  if (!shouldRespectExistingSceneSpeech && minCount > 0 && getWordCount(nextBody) < minCount && currentBody) {
    const compactCurrentBody = normalizeText(currentBody).replace(/[。！？!?；;]+$/g, "");
    if (!nextBody.includes(compactCurrentBody)) {
      const preservedBody = shouldParagraphize
        ? joinNaturalParagraphs([nextBody, `${compactCurrentBody}。`], paragraphMergePolicy.paragraphSeparator || "double_newline")
        : `${nextBody}${compactCurrentBody}。`;
      nextBody = preservedBody;
    }
  }
  if (!shouldRespectExistingSceneSpeech && minCount > 0 && getWordCount(nextBody) < minCount && densitySupportParagraph) {
    const supportKey = normalizeParagraphLike(densitySupportParagraph).slice(0, 16);
    if (supportKey && !nextBody.includes(supportKey)) {
      nextBody = shouldParagraphize
        ? joinNaturalParagraphs([nextBody, densitySupportParagraph], paragraphMergePolicy.paragraphSeparator || "double_newline")
        : `${nextBody}${densitySupportParagraph}`;
    }
  }
  if (!shouldRespectExistingSceneSpeech && minCount > 0 && getWordCount(nextBody) < minCount) {
    const fallbackDensitySentence = normalizeSentence(backgroundText || closureText);
    if (fallbackDensitySentence) {
      nextBody = shouldParagraphize
        ? joinNaturalParagraphs([nextBody, fallbackDensitySentence], paragraphMergePolicy.paragraphSeparator || "double_newline")
        : `${nextBody}${fallbackDensitySentence}`;
    }
  }

  const sanitized = sanitizeAudienceDriftForFinisher(nextBody, currentAudienceMode, slots.salutation, audienceToneConfig);
  const outputHasSceneSpeech = hasLiveDismissalSceneSpeech(sanitized.text, currentAudienceMode, slots.salutation);
  if (diagnostics) {
    const combinedBefore = Array.from(new Set([
      ...(diagnostics.productionFinisherForbiddenHitsBefore || []),
      ...(sanitized.diagnostics.productionFinisherForbiddenHitsBefore || [])
    ].filter(Boolean)));
    Object.assign(diagnostics, {
      ...sanitized.diagnostics,
      productionFinisherAudienceDriftDetected: Boolean(
        diagnostics.productionFinisherAudienceDriftDetected
        || sanitized.diagnostics.productionFinisherAudienceDriftDetected
      ),
      productionFinisherForbiddenHitsBefore: combinedBefore,
      finisherOverNormalizedDetected: Boolean(inputHasSceneSpeech && !outputHasSceneSpeech)
    });
  }

  return sanitized.text;
}

function buildFinishedTitle({ currentDraft, finisherPolicy, handoffRecord }) {
  const titlePolicy = finisherPolicy?.titlePolicy || {};
  const title = normalizeText(currentDraft?.title || "");
  const bareTitle = title.replace(/^\{|\}$/g, "").trim();
  const fallbackTitle = normalizeText(titlePolicy.fallbackTitle || bareTitle || "安全提醒");
  const maxInnerLength = Number(titlePolicy.maxInnerLength || 14);
  const finalBareTitle = fallbackTitle.slice(0, maxInnerLength);
  return `{${finalBareTitle}}`;
}

function shouldApplyProductionFinisher({ handoffRecord, currentCheck, currentDraft }) {
  const snapshot = getContractRuntimeSnapshot(handoffRecord);
  const finisherPolicy = snapshot?.productionFinisherPolicy
    || handoffRecord?.handoff?.expression_preferences?.productionFinisherPolicy
    || null;
  if (!finisherPolicy) {
    return false;
  }

  const handledIssueTypes = new Set(finisherPolicy.handledIssueTypes || []);
  const currentBody = normalizeText(currentDraft?.body || handoffRecord?.handoff?.submitted_draft?.body || "");
  const shouldParagraphize = finisherPolicy?.paragraphizationPolicy?.enabled
    && finisherPolicy?.paragraphizationPolicy?.preferNaturalParagraphs
    && currentBody
    && !hasNaturalParagraphBreak(currentBody);

  return shouldParagraphize
    || (handledIssueTypes.size > 0
      && (currentCheck?.issues || []).some((item) => handledIssueTypes.has(item.issueType)));
}

function tryApplyProductionFinisher({ handoffRecord, currentDraft, currentCheck }) {
  const snapshot = getContractRuntimeSnapshot(handoffRecord);
  const finisherPolicy = snapshot?.productionFinisherPolicy
    || handoffRecord?.handoff?.expression_preferences?.productionFinisherPolicy
    || null;
  const readinessPolicy = snapshot?.productionReadinessPolicy
    || handoffRecord?.handoff?.expression_preferences?.productionReadinessPolicy
    || null;
  if (!finisherPolicy || !currentDraft) {
    return null;
  }

  const issueTypes = getIssueTypes(currentCheck);
  const handledIssueTypes = Array.from(issueTypes).filter((issueType) => (
    Array.isArray(finisherPolicy.handledIssueTypes) && finisherPolicy.handledIssueTypes.includes(issueType)
  ));
  if (handledIssueTypes.length === 0) {
    return null;
  }

  const nextTitle = buildFinishedTitle({
    currentDraft,
    finisherPolicy,
    handoffRecord
  });
  const diagnostics = {};
  const nextBody = buildFinishedBody({
    currentDraft,
    finisherPolicy,
    readinessPolicy,
    handoffRecord,
    currentCheck,
    diagnostics
  });

  if (!nextBody) {
    return null;
  }

  const nextDraft = {
    ...currentDraft,
    title: nextTitle,
    body: nextBody
  };

  if (normalizeText(nextDraft.title) === normalizeText(currentDraft.title)
    && normalizeText(nextDraft.body) === normalizeText(currentDraft.body)) {
    return null;
  }

  return {
    packKind: getResolvedPackKind(handoffRecord),
    scenario: getResolvedScenario(handoffRecord),
    draft: nextDraft,
    appliedIssueTypes: handledIssueTypes,
    diagnostics
  };
}

module.exports = {
  shouldApplyProductionFinisher,
  tryApplyProductionFinisher
};
