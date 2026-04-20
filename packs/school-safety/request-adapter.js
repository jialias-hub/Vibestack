"use strict";

const {
  PDE_RECOMMENDATION_KERNEL_INPUT_SCHEMA_VERSION
} = require("../../modules/pma/kernel-contracts");
const {
  inferTimeAwareness
} = require("../../shared/recommendation-signal-utils");

const GRADE_DETAIL_MAP = {
  "一年级": "grade_1",
  "二年级": "grade_2",
  "三年级": "grade_3",
  "四年级": "grade_4",
  "五年级": "grade_5",
  "六年级": "grade_6",
  "七年级": "grade_7",
  "八年级": "grade_8",
  "九年级": "grade_9"
};

const MODE_DURATION_MAP = {
  dismissal_1m: 1,
  weekly_5m: 5,
  holiday_30m: 30
};

const MODE_CURRENT_TIME_TAG_MAP = {
  dismissal_1m: "放学前",
  weekly_5m: "school_day",
  holiday_30m: "假前"
};

const MODE_LENGTH_PREFERENCE_MAP = {
  dismissal_1m: "short",
  weekly_5m: "medium",
  holiday_30m: "long"
};

const SCHOOL_FRONTEND_FIELD_KEYS = [
  "datetime",
  "prv",
  "city",
  "grade",
  "scene",
  "appellation",
  "tagCount",
  "contentLenth",
  "contentLength",
  "mode",
  "intent",
  "durationMinutes",
  "channelPreference",
  "tonePreference",
  "lengthPreference",
  "historyContext"
];

function isObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function hasOwnValue(value) {
  return value !== undefined && value !== null && value !== "";
}

function inferSchoolStage(gradeText) {
  const text = String(gradeText || "");
  if (text.includes("幼儿")) {
    return "kindergarten";
  }
  if (text.includes("小学")) {
    return "primary";
  }
  if (text.includes("初中")) {
    return "middle";
  }
  if (text.includes("高中")) {
    return "high";
  }
  return "unknown";
}

function inferGradeDetail(gradeText) {
  const text = String(gradeText || "");
  for (const [label, gradeDetail] of Object.entries(GRADE_DETAIL_MAP)) {
    if (text.includes(label)) {
      return gradeDetail;
    }
  }
  return "unknown";
}

function inferTargetAudience(schoolInput, explicitTargetAudience = null) {
  if (explicitTargetAudience && explicitTargetAudience !== "unknown") {
    return explicitTargetAudience;
  }

  const appellation = String(schoolInput?.appellation || "");
  const channelPreference = String(schoolInput?.channelPreference || "");

  if (appellation.includes("家长")) {
    return "parent";
  }
  if (appellation.includes("同学") || appellation.includes("学生")) {
    return "student";
  }
  if (appellation.includes("老师") || appellation.includes("教师")) {
    return "teacher";
  }
  if (channelPreference === "parent_group") {
    return "parent";
  }

  return "unknown";
}

function normalizeFrontendContentLength(input) {
  const schoolInput = getSchoolPackInput(input) || input;
  if (Number.isFinite(schoolInput?.contentLength)) {
    return schoolInput.contentLength;
  }
  if (Number.isFinite(schoolInput?.contentLenth)) {
    return schoolInput.contentLenth;
  }
  return null;
}

function inferPackKindFromScene(scene, datetime) {
  const text = String([scene, datetime].filter(Boolean).join("，"));

  if (text.includes("假前") || text.includes("放假前") || text.includes("假期") || text.includes("返校前")) {
    return "holiday_30m";
  }
  if (text.includes("周末") || text.includes("本周") || text.includes("周提醒") || text.includes("每周")) {
    return "weekly_5m";
  }
  if (text.includes("放学") || text.includes("离校")) {
    return "dismissal_1m";
  }

  return null;
}

function inferStructuredPackKind(input) {
  const schoolInput = getSchoolPackInput(input) || input || {};
  const tagCount = Number.isFinite(schoolInput?.tagCount) ? schoolInput.tagCount : null;
  const contentLength = normalizeFrontendContentLength(schoolInput);
  const scenePackKind = inferPackKindFromScene(schoolInput?.scene, schoolInput?.datetime);

  if (Number.isFinite(tagCount) && Number.isFinite(contentLength)) {
    if (tagCount >= 7 || contentLength >= 900) {
      return "holiday_30m";
    }
    if (tagCount <= 3 && contentLength <= 260) {
      return "dismissal_1m";
    }
    if (tagCount >= 5 || contentLength >= 450) {
      return "weekly_5m";
    }
    if (scenePackKind) {
      return scenePackKind;
    }
    if (tagCount <= 3 || contentLength <= 220) {
      return "dismissal_1m";
    }
    return "weekly_5m";
  }

  if (Number.isFinite(tagCount)) {
    if (tagCount <= 3) {
      return "dismissal_1m";
    }
    if (tagCount >= 7) {
      return "holiday_30m";
    }
    if (tagCount >= 5) {
      return "weekly_5m";
    }
  }

  if (Number.isFinite(contentLength)) {
    if (contentLength <= 260) {
      return "dismissal_1m";
    }
    if (contentLength >= 900) {
      return "holiday_30m";
    }
    return "weekly_5m";
  }

  if (scenePackKind) {
    return scenePackKind;
  }

  if (schoolInput?.mode && MODE_DURATION_MAP[schoolInput.mode]) {
    return schoolInput.mode;
  }

  return null;
}

function inferCurrentTimeTag(input, packKindHint, timeAwareness) {
  const schoolInput = getSchoolPackInput(input) || input || {};
  const sceneText = String(schoolInput?.scene || "");

  if (sceneText.includes("周末")) {
    return "weekend";
  }
  if (sceneText.includes("放学") || sceneText.includes("离校")) {
    return "放学前";
  }
  if (sceneText.includes("假前") || sceneText.includes("放假前") || sceneText.includes("假期") || sceneText.includes("返校前")) {
    return "假前";
  }
  if (sceneText.includes("本周") || sceneText.includes("周提醒") || sceneText.includes("每周")) {
    return "school_day";
  }

  if (timeAwareness?.timeSlot === "weekly_window") {
    return "school_day";
  }
  if (timeAwareness?.timeSlot === "holiday_anchor_window") {
    return "假前";
  }
  if (timeAwareness?.timeSlot === "dismissal_window") {
    return "放学前";
  }

  return MODE_CURRENT_TIME_TAG_MAP[packKindHint] || null;
}

function inferDurationMinutes(input) {
  const schoolInput = getSchoolPackInput(input) || input || {};
  const packKindHint = inferStructuredPackKind(schoolInput);

  if (Number.isFinite(schoolInput.durationMinutes)) {
    return schoolInput.durationMinutes;
  }

  if (packKindHint && Number.isFinite(MODE_DURATION_MAP[packKindHint])) {
    return MODE_DURATION_MAP[packKindHint];
  }

  const contentLength = normalizeFrontendContentLength(schoolInput);

  if (Number.isFinite(contentLength)) {
    if (contentLength <= 260) {
      return 1;
    }
    if (contentLength <= 800) {
      return 5;
    }
    return 30;
  }

  if (schoolInput?.mode && Number.isFinite(MODE_DURATION_MAP[schoolInput.mode])) {
    return MODE_DURATION_MAP[schoolInput.mode];
  }

  return null;
}

function hasLegacySchoolFields(input) {
  return Boolean(
    input
    && (
      input.mode
      || input.prv
      || input.city
      || input.grade
      || input.scene
      || input.appellation
      || Number.isFinite(input.tagCount)
      || Number.isFinite(input.contentLenth)
      || Number.isFinite(input.contentLength)
      || input.datetime
    )
  );
}

function getSchoolPackInput(input) {
  if (isObject(input?.packInput?.school)) {
    return input.packInput.school;
  }
  return null;
}

function extractLegacySchoolPackInput(input) {
  if (!hasLegacySchoolFields(input)) {
    return null;
  }

  return SCHOOL_FRONTEND_FIELD_KEYS.reduce((result, key) => {
    if (hasOwnValue(input?.[key]) || Number.isFinite(input?.[key])) {
      result[key] = input[key];
    }
    return result;
  }, {});
}

function canAdaptSchoolFrontendInput(input) {
  return Boolean(getSchoolPackInput(input) || extractLegacySchoolPackInput(input));
}

function buildSchoolPackInputEnvelope(input) {
  const schoolInput = getSchoolPackInput(input) || extractLegacySchoolPackInput(input);
  if (!schoolInput) {
    return input;
  }

  return {
    ...input,
    packInput: {
      ...(isObject(input?.packInput) ? input.packInput : {}),
      school: {
        ...schoolInput
      }
    }
  };
}

function buildRawRequestFromSchoolInput(schoolInput, fallbackNaturalRequest = null) {
  if (schoolInput.naturalRequest) {
    return schoolInput.naturalRequest;
  }
  if (fallbackNaturalRequest) {
    return fallbackNaturalRequest;
  }

  const parts = [
    schoolInput.datetime ? `今日是${schoolInput.datetime}` : "",
    schoolInput.prv || "",
    schoolInput.city || "",
    schoolInput.grade ? `${schoolInput.grade}` : "",
    schoolInput.scene ? `${schoolInput.scene}` : "",
    schoolInput.durationMinutes ? `${schoolInput.durationMinutes}分钟安全提醒` : "",
    Number.isFinite(schoolInput.tagCount) ? `标签数${schoolInput.tagCount}` : "",
    Number.isFinite(schoolInput.contentLength) ? `内容长度${schoolInput.contentLength}` : "",
    Number.isFinite(schoolInput.contentLenth) ? `内容长度${schoolInput.contentLenth}` : "",
    schoolInput.mode ? `兼容模式${schoolInput.mode}` : "",
    "请做智能推荐"
  ].filter(Boolean);

  return parts.join("，");
}

function adaptSchoolFrontendInput(input) {
  const envelopedInput = buildSchoolPackInputEnvelope(input);
  const schoolInput = getSchoolPackInput(envelopedInput) || {};
  const requestSchoolContext = isObject(envelopedInput?.schoolContext) ? envelopedInput.schoolContext : {};
  const mode = schoolInput.mode || null;
  const packKindHint = inferStructuredPackKind(schoolInput);
  const durationMinutes = inferDurationMinutes(schoolInput);
  const gradeText = String(schoolInput.grade || "");
  const targetAudience = inferTargetAudience(schoolInput, requestSchoolContext.targetAudience || null);
  const rawRequest = buildRawRequestFromSchoolInput(schoolInput, envelopedInput.naturalRequest || null);
  const timeAwareness = inferTimeAwareness({
    text: rawRequest,
    datetime: schoolInput.datetime || null,
    durationMinutes,
    scene: schoolInput.scene || null
  });
  const currentTimeTag = inferCurrentTimeTag(schoolInput, packKindHint, timeAwareness);
  const lengthPreference = MODE_LENGTH_PREFERENCE_MAP[packKindHint] || MODE_LENGTH_PREFERENCE_MAP[mode] || (
    durationMinutes === 1 ? "short" : durationMinutes === 30 ? "long" : "medium"
  );
  const contentLength = normalizeFrontendContentLength(schoolInput);

  return {
    schemaVersion: PDE_RECOMMENDATION_KERNEL_INPUT_SCHEMA_VERSION,
    requestId: envelopedInput.requestId,
    rawRequest,
    regionContext: {
      countryCode: "CN",
      provinceName: schoolInput.prv || null,
      cityName: schoolInput.city || null
    },
    audienceContext: {
      schoolStage: inferSchoolStage(gradeText),
      gradeDetail: inferGradeDetail(gradeText),
      targetAudience,
      gradeText: gradeText || null,
      appellation: schoolInput.appellation || null
    },
    timeContext: {
      datetime: schoolInput.datetime || null,
      currentTimeTag,
      durationMinutes,
      scene: schoolInput.scene || null,
      termWeek: timeAwareness.termWeek,
      season: timeAwareness.season,
      memorialDay: timeAwareness.memorialDay,
      timeSlot: timeAwareness.timeSlot
    },
    frontendPromptFields: {
      datetime: schoolInput.datetime || null,
      prv: schoolInput.prv || null,
      city: schoolInput.city || null,
      grade: schoolInput.grade || null,
      scene: schoolInput.scene || null,
      appellation: schoolInput.appellation || null,
      tagCount: Number.isFinite(schoolInput.tagCount) ? schoolInput.tagCount : null,
      contentLength,
      contentLenth: Number.isFinite(schoolInput.contentLenth) ? schoolInput.contentLenth : null,
      mode,
      intent: schoolInput.intent || null,
      packKindHint,
      durationMinutes,
      currentTimeTag,
      lengthPreference,
      historyContext: schoolInput.historyContext || null
    },
    operatorPreferences: {
      channelPreference: schoolInput.channelPreference || "unknown",
      tonePreference: schoolInput.tonePreference || "unknown",
      lengthPreference: schoolInput.lengthPreference || lengthPreference || "unknown"
    },
    packInput: envelopedInput.packInput
  };
}

function normalizeSchoolRecommendationInput(input) {
  const envelopedInput = buildSchoolPackInputEnvelope(input);
  const schoolInput = getSchoolPackInput(envelopedInput) || {};
  const frontendAdapted = adaptSchoolFrontendInput(envelopedInput);
  const mode = schoolInput.mode || null;
  const packKindHint = frontendAdapted.frontendPromptFields.packKindHint || inferStructuredPackKind(schoolInput);
  const currentTimeTag = frontendAdapted.timeContext.currentTimeTag || MODE_CURRENT_TIME_TAG_MAP[mode] || null;
  const lengthPreference = frontendAdapted.operatorPreferences.lengthPreference || MODE_LENGTH_PREFERENCE_MAP[mode] || "unknown";
  const requestTime = schoolInput.datetime || frontendAdapted.timeContext.datetime || new Date().toISOString();
  const contentLength = normalizeFrontendContentLength(schoolInput);
  const originalScene = schoolInput.scene || frontendAdapted.timeContext.scene || null;
  const schoolContext = isObject(envelopedInput?.schoolContext) ? envelopedInput.schoolContext : {};

  return {
    schemaVersion: PDE_RECOMMENDATION_KERNEL_INPUT_SCHEMA_VERSION,
    requestId: envelopedInput.requestId,
    naturalRequest: frontendAdapted.rawRequest,
    regionContext: {
      countryCode: "CN",
      provinceCode: null,
      cityCode: null,
      districtCode: null,
      streetCode: null,
      campusCode: null,
      regionPrecision: schoolInput.city || schoolInput.prv ? "city" : "unknown",
      provinceName: schoolInput.prv || null,
      cityName: schoolInput.city || null
    },
    schoolContext: {
      role: schoolContext.role || "teacher",
      schoolStage: frontendAdapted.audienceContext.schoolStage,
      gradeDetail: frontendAdapted.audienceContext.gradeDetail,
      targetAudience: schoolContext.targetAudience || frontendAdapted.audienceContext.targetAudience || null,
      campusLocale: schoolContext.campusLocale || envelopedInput.campusLocale || "urban"
    },
    timeContext: {
      datetime: requestTime,
      currentTimeTag,
      scene: originalScene,
      durationMinutes: frontendAdapted.timeContext.durationMinutes,
      termWeek: frontendAdapted.timeContext.termWeek,
      season: frontendAdapted.timeContext.season,
      memorialDay: frontendAdapted.timeContext.memorialDay,
      timeSlot: frontendAdapted.timeContext.timeSlot
    },
    verifiedDynamicFactDigest: envelopedInput.verifiedDynamicFactDigest || [],
    operatorPreferences: {
      channelPreference: envelopedInput.operatorPreferences?.channelPreference
        || envelopedInput.channelPreference
        || frontendAdapted.operatorPreferences.channelPreference
        || "parent_group",
      tonePreference: envelopedInput.operatorPreferences?.tonePreference
        || envelopedInput.tonePreference
        || frontendAdapted.operatorPreferences.tonePreference
        || "warm",
      lengthPreference: envelopedInput.operatorPreferences?.lengthPreference
        || envelopedInput.lengthPreference
        || lengthPreference,
      mustAvoid: Array.isArray(envelopedInput.operatorPreferences?.mustAvoid) ? envelopedInput.operatorPreferences.mustAvoid : [],
      preferredThemes: Array.isArray(envelopedInput.operatorPreferences?.preferredThemes) ? envelopedInput.operatorPreferences.preferredThemes : []
    },
    frontendPromptFields: {
      ...(envelopedInput.frontendPromptFields || {}),
      datetime: schoolInput.datetime || null,
      prv: schoolInput.prv || null,
      city: schoolInput.city || null,
      grade: schoolInput.grade || null,
      scene: originalScene,
      appellation: schoolInput.appellation || null,
      tagCount: Number.isFinite(schoolInput.tagCount) ? schoolInput.tagCount : null,
      contentLenth: Number.isFinite(schoolInput.contentLenth) ? schoolInput.contentLenth : null,
      contentLength,
      mode,
      intent: schoolInput.intent || null,
      packKindHint,
      durationMinutes: frontendAdapted.timeContext.durationMinutes,
      currentTimeTag,
      timeSlot: frontendAdapted.timeContext.timeSlot,
      lengthPreference,
      historyContext: schoolInput.historyContext || null
    },
    packInput: envelopedInput.packInput
  };
}

module.exports = {
  SCHOOL_FRONTEND_FIELD_KEYS,
  adaptSchoolFrontendInput,
  buildSchoolPackInputEnvelope,
  canAdaptSchoolFrontendInput,
  getSchoolPackInput,
  inferStructuredPackKind,
  normalizeFrontendContentLength,
  normalizeSchoolRecommendationInput
};
