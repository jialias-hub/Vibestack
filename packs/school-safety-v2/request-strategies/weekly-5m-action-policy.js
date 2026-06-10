"use strict";

function normalizeText(value) {
  return String(value || "").trim();
}

const HOLIDAY_EXTREME_WEATHER_SIGNAL_FAMILY_ALIASES = Object.freeze({
  rain: "rain_or_waterlogging",
  heavy_rain: "rain_or_waterlogging",
  waterlogging: "rain_or_waterlogging",
  slippery: "rain_or_waterlogging",
  fog: "fog_low_visibility",
  low_visibility: "fog_low_visibility",
  high_temperature: "high_temperature",
  strong_wind: "strong_wind",
  thunderstorm: "thunderstorm"
});

const HOLIDAY_EXTREME_WEATHER_SIGNAL_FAMILY_PATTERNS = Object.freeze({
  rain_or_waterlogging: /雨|积水|低洼|湿滑|井盖|漫水|河道|泄洪渠|涉水/u,
  fog_low_visibility: /雾|看不清|低能见度/u,
  high_temperature: /高温|天气热|很热|暴晒|补水|头晕|中暑|闷热|烈日/u,
  strong_wind: /大风|风大|广告牌|树枝|围挡|临时搭建物|高空坠物/u,
  thunderstorm: /雷雨|雷电|雷声|避雷|大树|电线杆|开阔地|窗边/u
});

const HOLIDAY_EXTREME_WEATHER_NON_WEATHER_PATTERN = /地震|桌子底下|墙角|跳楼|电梯|震动/u;
const HOLIDAY_EXTREME_WEATHER_SCHOOL_TIME_ANCHOR_PATTERN = /接送|上下学|放学/u;

const HOLIDAY_STUDENT_TASK_HANDOFF_PATTERN = /家长先确认|家长按约定地点接送|家长到点再接|家长假期看护|家长在假期要加强看护|老师家长一起提醒|也请家长一起提醒|回家后|到家后|请家长|由家长处理|等家长|等大人来处理|等大人处理|等大人来|找家里大人处理|找家里的大人|找大人处理|先找大人|喊老师家长|喊老师或者家长|喊老师或家长|找老师家长|找老师或者家长|找老师或家长/u;

function uniqueTextList(items = []) {
  return Array.from(new Set(
    (Array.isArray(items) ? items : [])
      .map((item) => normalizeText(item))
      .filter(Boolean)
  ));
}

function dedupePointsByIdentity(points = []) {
  const seenPointIds = new Set();
  const seenMeanings = new Set();

  return (Array.isArray(points) ? points : []).filter((point) => {
    const pointId = normalizeText(point?.pointId);
    const meaning = normalizeText(point?.coreMeaning || point?.semanticLabel || point?.expressionHint);
    const meaningKey = meaning
      ? meaning.replace(/[，,；;：:、\s]+/gu, "")
      : "";
    if (!pointId && !meaningKey) {
      return false;
    }
    if ((pointId && seenPointIds.has(pointId)) || (meaningKey && seenMeanings.has(meaningKey))) {
      return false;
    }
    if (pointId) {
      seenPointIds.add(pointId);
    }
    if (meaningKey) {
      seenMeanings.add(meaningKey);
    }
    return true;
  });
}

function compactRequiredEvidenceSlots(point = {}, maxSlots = 8) {
  const evidenceSlots = Array.isArray(point?.requiredEvidenceSlots)
    ? point.requiredEvidenceSlots
    : [];
  const semanticAliases = Array.isArray(point?.semanticAliases)
    ? point.semanticAliases
    : [];
  const compactSlots = uniqueTextList([
    normalizeText(point?.coreMeaning),
    normalizeText(point?.expressionHint),
    ...semanticAliases.slice(0, 3),
    ...evidenceSlots.filter((item) => {
      const text = normalizeText(item);
      return text.length >= 4 && text.length <= 18;
    }).slice(0, 4)
  ]).slice(0, maxSlots);

  return {
    ...point,
    requiredEvidenceSlots: compactSlots,
    semanticAliases: uniqueTextList(semanticAliases).slice(0, 4)
  };
}

function listPointTexts(point = {}, { includeEvidenceSlots = true } = {}) {
  return uniqueTextList([
    normalizeText(point?.coreMeaning),
    normalizeText(point?.expressionHint),
    ...(Array.isArray(point?.semanticAliases) ? point.semanticAliases : []),
    ...(includeEvidenceSlots && Array.isArray(point?.requiredEvidenceSlots) ? point.requiredEvidenceSlots : [])
  ]);
}

function isHolidayStudentTaskHandoffText(text = "") {
  return HOLIDAY_STUDENT_TASK_HANDOFF_PATTERN.test(normalizeText(text));
}

function rewriteHolidayStudentExecutionText(text = "") {
  let normalized = normalizeText(text);
  if (!normalized) {
    return "";
  }

  const waterRescueLike = /落水|下水|溺水|水边/u.test(normalized);
  const stopAndSeekHelpReplacement = waterRescueLike
    ? "，先别下水，再马上求助"
    : "，先停手，再马上求助";

  const adultHandoffReplacements = [
    {
      pattern: /(，|、)?\s*(先找大人|找大人处理|找家里大人处理|找家里的大人[^，。；;！？!?]*|找可信的大人过来处理)/gu,
      replacement: stopAndSeekHelpReplacement
    },
    {
      pattern: /(，|、)?\s*(再喊老师家长|再喊老师或者家长|再喊老师或家长|喊老师家长|喊老师或者家长|喊老师或家长|找老师家长|找老师或者家长|找老师或家长|请家长|由家长处理|等家长|等大人来处理|等大人处理|等大人来|家长回来)/gu,
      replacement: "，马上求助"
    }
  ];

  for (const { pattern, replacement } of adultHandoffReplacements) {
    normalized = normalized.replace(pattern, replacement);
  }

  return normalized
    .replace(/[，、]{2,}/gu, "，")
    .replace(/，(，)+/gu, "，")
    .replace(/^，/u, "")
    .replace(/\s+/gu, " ")
    .trim();
}

function normalizeHolidayStudentExecutionPoint(point = {}) {
  const pointTexts = listPointTexts(point, {
    includeEvidenceSlots: false
  })
    .map((text) => rewriteHolidayStudentExecutionText(text))
    .filter((text) => !isHolidayStudentTaskHandoffText(text));
  if (pointTexts.length === 0) {
    return null;
  }

  const primaryText = pointTexts[0];
  return {
    ...point,
    semanticLabel: primaryText,
    coreMeaning: primaryText,
    expressionHint: primaryText,
    semanticAliases: pointTexts.slice(1),
    requiredEvidenceSlots: pointTexts.slice()
  };
}

function listActiveHolidayWeatherSignalFamilies(factAdmissionSnapshot = null) {
  const admittedFacts = Array.isArray(factAdmissionSnapshot?.admittedFacts)
    ? factAdmissionSnapshot.admittedFacts
    : [];
  const activeSignals = admittedFacts.flatMap((fact) => {
    const signals = Array.isArray(fact?.attributes?.signals)
      ? fact.attributes.signals
      : [];
    return signals.map((item) => normalizeText(item)).filter(Boolean);
  });

  return uniqueTextList(activeSignals.map((signal) => HOLIDAY_EXTREME_WEATHER_SIGNAL_FAMILY_ALIASES[signal] || ""));
}

function scoreExtremeWeatherTextAgainstFamilies(text = "", activeFamilies = []) {
  const normalizedText = normalizeText(text);
  if (!normalizedText) {
    return {
      text: "",
      score: Number.NEGATIVE_INFINITY,
      matchedActiveFamilyCount: 0,
      matchedInactiveFamilyCount: 0,
      familySpecific: false
    };
  }

  if (HOLIDAY_EXTREME_WEATHER_NON_WEATHER_PATTERN.test(normalizedText)) {
    return {
      text: normalizedText,
      score: -100,
      matchedActiveFamilyCount: 0,
      matchedInactiveFamilyCount: 0,
      familySpecific: true
    };
  }

  const activeFamilySet = new Set(activeFamilies);
  let matchedActiveFamilyCount = 0;
  let matchedInactiveFamilyCount = 0;
  let familySpecific = false;

  for (const [familyKey, pattern] of Object.entries(HOLIDAY_EXTREME_WEATHER_SIGNAL_FAMILY_PATTERNS)) {
    if (!pattern.test(normalizedText)) {
      continue;
    }
    familySpecific = true;
    if (activeFamilySet.has(familyKey)) {
      matchedActiveFamilyCount += 1;
    } else {
      matchedInactiveFamilyCount += 1;
    }
  }

  return {
    text: normalizedText,
    score: matchedActiveFamilyCount * 20 - matchedInactiveFamilyCount * 30,
    matchedActiveFamilyCount,
    matchedInactiveFamilyCount,
    familySpecific
  };
}

function narrowHolidayExtremeWeatherPoint(point = {}, activeFamilies = []) {
  const pointTexts = listPointTexts(point, {
    includeEvidenceSlots: false
  });
  if (pointTexts.length === 0) {
    return null;
  }

  const scoredTexts = pointTexts
    .map((text) => scoreExtremeWeatherTextAgainstFamilies(text, activeFamilies))
    .filter((item) => item.text);
  const familySpecificTexts = scoredTexts.filter((item) => item.familySpecific);
  const viableTexts = scoredTexts.filter((item) => item.score > -100);

  if (viableTexts.length === 0) {
    return null;
  }

  const bestText = viableTexts
    .slice()
    .sort((left, right) => {
      if (left.score !== right.score) {
        return right.score - left.score;
      }
      if (left.matchedInactiveFamilyCount !== right.matchedInactiveFamilyCount) {
        return left.matchedInactiveFamilyCount - right.matchedInactiveFamilyCount;
      }
      return left.text.length - right.text.length;
    })[0];

  if (familySpecificTexts.length > 0 && bestText.score < 0) {
    return null;
  }
  if (bestText.score <= 0 && HOLIDAY_EXTREME_WEATHER_SCHOOL_TIME_ANCHOR_PATTERN.test(bestText.text)) {
    return null;
  }

  const keptTexts = uniqueTextList(
    viableTexts
      .filter((item) => {
        if (!item.familySpecific) {
          return bestText.score <= 0 || familySpecificTexts.length === 0;
        }
        if (item.matchedInactiveFamilyCount > 0 && item.matchedActiveFamilyCount === 0) {
          return false;
        }
        return item.score >= bestText.score - 4;
      })
      .map((item) => item.text)
  );
  const primaryText = bestText.text;
  const normalizedKeptTexts = uniqueTextList([primaryText, ...keptTexts]);

  return {
    ...point,
    semanticLabel: primaryText,
    coreMeaning: primaryText,
    expressionHint: primaryText,
    semanticAliases: normalizedKeptTexts.filter((text) => text !== primaryText),
    requiredEvidenceSlots: normalizedKeptTexts.slice()
  };
}

function buildWeatherContextFamilyKey(point = {}) {
  const pointId = normalizeText(point?.pointId);
  if (!pointId.includes(".context.weather.")) {
    return "";
  }
  const matched = pointId.match(/^([a-z_]+)\.context\.weather\.([a-z_]+?)_/u);
  if (!matched) {
    return "";
  }
  const openingSuffix = pointId.endsWith(".opening_anchor") ? ".opening_anchor" : "";
  return `${matched[1]}.context.weather.${matched[2]}${openingSuffix}`;
}

function scoreWeatherContextPoint(point = {}) {
  const pointId = normalizeText(point?.pointId);
  const coreMeaning = normalizeText(point?.coreMeaning);
  const expressionHint = normalizeText(point?.expressionHint);
  const evidenceSlots = Array.isArray(point?.requiredEvidenceSlots)
    ? point.requiredEvidenceSlots
    : [];
  const semanticAliases = Array.isArray(point?.semanticAliases)
    ? point.semanticAliases
    : [];
  const specificityBonus = /预警|广告牌|树枝|围挡|临时搭建物|少在户外逗留/u.test(
    `${coreMeaning} ${expressionHint} ${evidenceSlots.join(" ")}`
  )
    ? 40
    : 0;
  return (
    coreMeaning.length
    + expressionHint.length
    + evidenceSlots.length * 8
    + semanticAliases.length * 4
    + specificityBonus
    + (pointId.endsWith(".opening_anchor") ? 1000 : 0)
  );
}

function dedupeWeatherContextPoints(points = []) {
  const result = [];
  const indexByFamilyKey = new Map();

  for (const point of Array.isArray(points) ? points : []) {
    const familyKey = buildWeatherContextFamilyKey(point);
    if (!familyKey) {
      result.push(point);
      continue;
    }

    if (!indexByFamilyKey.has(familyKey)) {
      indexByFamilyKey.set(familyKey, result.length);
      result.push(point);
      continue;
    }

    const existingIndex = indexByFamilyKey.get(familyKey);
    const existingPoint = result[existingIndex];
    if (scoreWeatherContextPoint(point) > scoreWeatherContextPoint(existingPoint)) {
      result[existingIndex] = point;
    }
  }

  return result;
}

function isHolidayStudentExecutionCompatiblePoint(point = {}) {
  const pointId = normalizeText(point?.pointId);
  const pointText = uniqueTextList([
    normalizeText(point?.coreMeaning),
    normalizeText(point?.expressionHint),
    ...(Array.isArray(point?.semanticAliases) ? point.semanticAliases : []),
    ...(Array.isArray(point?.requiredEvidenceSlots) ? point.requiredEvidenceSlots : [])
  ]).join(" ");

  if (
    pointId === "shared.holiday_pre_leave_education"
    || pointId === "shared.school_family_coordination"
    || pointId === "extreme_weather_general_safety.home_weather_safety"
    || pointId.endsWith(".parent_guardianship")
  ) {
    return false;
  }

  return !(
    /家长假期看护|加强看护|监护人在假期|家长.*再提醒|老师家长一起提醒/u.test(pointText)
    || /放假前讲安全|假前集中提醒|集中开展安全教育/u.test(pointText)
  );
}

function buildWeekly5mRequiredPointCandidates({
  profilePoints = [],
  promotedCandidatePoints = []
} = {}) {
  const normalizedProfilePoints = dedupeWeatherContextPoints(dedupePointsByIdentity(profilePoints));
  const normalizedPromotedPoints = dedupeWeatherContextPoints(dedupePointsByIdentity(promotedCandidatePoints));

  if (normalizedProfilePoints.length === 0) {
    return normalizedPromotedPoints.map((point) => compactRequiredEvidenceSlots(point));
  }
  if (normalizedPromotedPoints.length === 0) {
    return normalizedProfilePoints.map((point) => compactRequiredEvidenceSlots(point));
  }

  const anchorCount = Math.min(normalizedProfilePoints.length, 3);
  return dedupePointsByIdentity([
    ...normalizedProfilePoints.slice(0, anchorCount),
    ...normalizedPromotedPoints,
    ...normalizedProfilePoints.slice(anchorCount)
  ]).map((point) => compactRequiredEvidenceSlots(point));
}

function buildHoliday30mRequiredPointCandidates({
  scenarioId = "",
  profilePoints = [],
  promotedCandidatePoints = [],
  factAdmissionSnapshot = null
} = {}) {
  const normalizedScenarioId = normalizeText(scenarioId);
  const activeWeatherFamilies = normalizedScenarioId === "extreme_weather_general_safety"
    ? listActiveHolidayWeatherSignalFamilies(factAdmissionSnapshot)
    : [];
  const allProfilePoints = dedupePointsByIdentity(profilePoints);
  const normalizedProfilePoints = dedupeWeatherContextPoints(
    allProfilePoints
      .filter((point) => isHolidayStudentExecutionCompatiblePoint(point))
      .map((point) => normalizeHolidayStudentExecutionPoint(point))
      .filter(Boolean)
      .map((point) => (
        normalizedScenarioId === "extreme_weather_general_safety"
          ? narrowHolidayExtremeWeatherPoint(point, activeWeatherFamilies)
          : point
      ))
      .filter(Boolean)
  );
  const normalizedPromotedPoints = dedupeWeatherContextPoints(
    dedupePointsByIdentity(promotedCandidatePoints)
      .map((point) => normalizeHolidayStudentExecutionPoint(point))
      .filter(Boolean)
      .map((point) => (
        normalizedScenarioId === "extreme_weather_general_safety"
          ? narrowHolidayExtremeWeatherPoint(point, activeWeatherFamilies)
          : point
      ))
      .filter(Boolean)
  );
  const removedIncompatibleCount = allProfilePoints.length - normalizedProfilePoints.length;

  if (normalizedProfilePoints.length === 0) {
    return normalizedPromotedPoints.map((point) => compactRequiredEvidenceSlots(point));
  }

  if (normalizedPromotedPoints.length === 0) {
    return normalizedProfilePoints.map((point) => compactRequiredEvidenceSlots(point));
  }

  if (removedIncompatibleCount <= 0) {
    return normalizedProfilePoints.map((point) => compactRequiredEvidenceSlots(point));
  }

  const anchorCount = Math.min(normalizedProfilePoints.length, 4);
  return dedupePointsByIdentity([
    ...normalizedProfilePoints.slice(0, anchorCount),
    ...normalizedPromotedPoints,
    ...normalizedProfilePoints.slice(anchorCount)
  ]).map((point) => compactRequiredEvidenceSlots(point));
}

module.exports = {
  buildWeekly5mRequiredPointCandidates,
  buildHoliday30mRequiredPointCandidates,
  compactRequiredEvidenceSlots
};
