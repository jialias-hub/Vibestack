"use strict";

const fs = require("node:fs");
const path = require("node:path");
const {
  getDismissalValidationContract,
  getDismissalRepairContract,
  getDismissalAudienceExecutionProfile,
  getDismissalAudienceProfile,
  getDismissalForbiddenSceneFrameSummary
} = require("./request-strategies/dismissal-1m-schema-policy");
const {
  getSchoolPackKindRuntimeProfile,
  getSchoolPackKindStudentAudienceProfile
} = require("./request-strategies/packkind-runtime-profile");
const {
  getSchoolPackKindSharedConfig
} = require("./request-strategies/packkind-shared-config");
const {
  formatQuotedList,
  formatOpeningSentenceWindow,
  listOpeningPolicyPromptExamples,
  buildOpeningPolicyLeadInstruction,
  buildOpeningPolicyAcceptanceNote
} = require("./request-strategies/opening-policy-utils");
const {
  buildWeeklyTaskGoalText,
  buildWeeklyBoundaryText,
  buildWeeklyOutputText,
  buildWeeklyFirstDraftJsonContractText,
  buildWeeklyDraftCheckNotes,
  buildWeeklyRepairPlanOutputText,
  buildLongformRepairPlanTemplates,
  buildWeeklyRepairGoalText,
  buildWeeklyRepairPlanExecutionText,
  buildWeeklyRepairJsonContractText
} = require("./request-strategies/weekly-5m-prompt-strategy");
const {
  readWeekly5mSharedContract
} = require("./request-strategies/weekly-5m-shared-contract");
const {
  buildLongformStudentAudienceBoundaryLines,
  readLongformPackPromptProfile
} = require("./request-strategies/longform-node-contract");
const {
  buildLongformPromptFriendlyForbiddenSceneFrames,
  buildLongformFamilyHandoffDriftForbiddenPhrases,
  buildLongformFamilyHandoffDriftRepairLine
} = require("./request-strategies/longform-pack-family-policy");
const {
  buildWeekly5mRequiredPointCandidates,
  buildHoliday30mRequiredPointCandidates
} = require("./request-strategies/weekly-5m-action-policy");
const {
  readSchoolRuntimeExpressionPolicy,
  readSchoolPackKindThemeStylePolicy,
  containsSchoolForbiddenSceneSignal,
  filterSchoolForbiddenSceneSignals,
  buildSchoolOpeningPriorityLeadExample
} = require("./request-strategies/lightweight-structure-policy");

const PACK_ID = "pack.school_safety.v2";
const PACK_VERSION = "school_safety_v2_seed_001";
const SCENARIO_REF_PREFIX = "school_safety.scenario.";
const RECIPIENT_REF_PREFIX = "school_safety.recipient.";
const TRANSPORT_REF_PREFIX = "school_safety.transport.";
const DELIVERY_REF_PREFIX = "school_safety.delivery.";
const GRADE_REF_PREFIX = "school_safety.grade.";

const ASSET_ROOT = __dirname;
const ASSET_REFS = {
  scenarioRegistry: "profiles/school-safety-scenario-registry-v1.json",
  packProfile: "profiles/school-safety-pack-profile-v1.json",
  coreRulePack: "manual-rules/school-safety-1530-core-rule-pack.v2.json",
  sourceCandidatePool: "source-materials/1530/extracted/1530-all-theme-grade-action-candidate-pool.v1.json",
  educationEventCalendar: "knowledge/fact-source/school-safety-education-event-calendar.v1.json"
};

const DEFAULT_PACK_TIMEZONE = "Asia/Shanghai";

const RECIPIENT_PROFILES = {
  student_oral: {
    recipientProfileRef: `${RECIPIENT_REF_PREFIX}student_oral`,
    transportProfileRef: `${TRANSPORT_REF_PREFIX}spoken_reminder`,
    audienceTargetRef: "school_safety.audience.students",
    speakerRole: "teacher",
    targetAudience: "students",
    toneRequirement: "short_direct_actionable"
  },
  parent_group: {
    recipientProfileRef: `${RECIPIENT_REF_PREFIX}parent_group`,
    transportProfileRef: `${TRANSPORT_REF_PREFIX}group_message`,
    audienceTargetRef: "school_safety.audience.guardians",
    speakerRole: "school_staff",
    targetAudience: "guardians",
    toneRequirement: "clear_actionable_family_sync"
  }
};

const GRADE_REF_TO_BAND = {
  [`${GRADE_REF_PREFIX}lower_primary`]: "lower_primary",
  [`${GRADE_REF_PREFIX}upper_primary`]: "upper_primary",
  [`${GRADE_REF_PREFIX}middle_school`]: "middle_school",
  [`${GRADE_REF_PREFIX}high_school`]: "high_school"
};

const CHINESE_GRADE_NUMBER_TO_INT = {
  一: 1,
  二: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9,
  十: 10,
  十一: 11,
  十二: 12
};

const CHINESE_LUNAR_MONTH_TO_INT = {
  正月: 1,
  一月: 1,
  二月: 2,
  三月: 3,
  四月: 4,
  五月: 5,
  六月: 6,
  七月: 7,
  八月: 8,
  九月: 9,
  十月: 10,
  冬月: 11,
  十一月: 11,
  腊月: 12,
  十二月: 12
};

const CHINESE_LUNAR_DATE_FORMATTER = new Intl.DateTimeFormat("zh-CN-u-ca-chinese", {
  timeZone: "UTC",
  year: "numeric",
  month: "long",
  day: "numeric"
});

const SCHOOL_SAFETY_V2_CONTEXT_FACT_TYPES = {
  weatherCurrentCondition: "school_safety.weather.current_condition",
  cityContextProfile: "school_safety.place_context.city_profile",
  educationCalendarEvent: "school_safety.calendar.education_event"
};

const GRADE_BAND_TO_SCENARIO_AUDIENCE_BAND = {
  lower_primary: "primary_lower",
  upper_primary: "primary_upper",
  middle_school: "junior_secondary",
  high_school: "senior_secondary"
};

const SCHOOL_SAFETY_V2_CONTEXT_FACT_SIGNALS = {
  abnormalWeather: [
    "rain",
    "heavy_rain",
    "thunderstorm",
    "snow",
    "ice",
    "icy",
    "freezing_rain",
    "fog",
    "low_visibility",
    "waterlogging",
    "slippery",
    "high_temperature",
    "strong_wind"
  ],
  cityLevelRouteContext: [
    "city_peak_traffic_congestion",
    "high_e_bike_density",
    "waterfront_route_sections",
    "city_roadwork_or_temporary_control"
  ]
};

const SCHOOL_SAFETY_V2_SCENARIO_TITLE_POLICIES = {
  traffic_safety: {
    shortLabel: "交通安全",
    titleCueTokens: ["路上", "过路", "出行", "交通"],
    titleExample: "{路上多看一眼，平安更稳一点}",
    titleExamples: [
      "{路上多看一眼，平安更稳一点}",
      "{过路先停一步，把平安带在身上}",
      "{出门先把路上的风险看清}",
      "{一路慢一点，安全就多一点}"
    ]
  },
  anti_drowning: {
    shortLabel: "防溺水",
    titleCueTokens: ["水边", "下水", "溺水", "远离危险水域"],
    titleExample: "{靠近水边前，先把安全想在前面}",
    titleExamples: [
      "{靠近水边前，先把安全想在前面}",
      "{离水远一点，平安就近一点}",
      "{别拿下水当勇敢，先把危险看清}",
      "{看到水边，先把安全放前面}"
    ]
  },
  food_safety: {
    shortLabel: "饮食安全",
    titleCueTokens: ["入口", "吃东西", "饮食", "入口前"],
    titleExample: "{入口先问安全，身体才更安心}",
    titleExamples: [
      "{入口先问安全，身体才更安心}",
      "{吃东西前先想一想，再决定要不要入口}",
      "{把入口前的风险看清，才更放心}",
      "{入口前多看一步，吃得才更安心}"
    ]
  },
  fire_emergency_safety: {
    shortLabel: "消防安全",
    titleCueTokens: ["火", "用电", "插座", "烟火"],
    titleExample: "{火和电都别逞强，平安先一步}",
    titleExamples: [
      "{火和电都别逞强，平安先一步}",
      "{见到烟火先离开，别和危险硬碰硬}",
      "{火和电先让一让，安全才站得稳}",
      "{把火和电的风险看清，再往前走}"
    ]
  },
  anti_drug_safety: {
    shortLabel: "禁毒安全",
    titleCueTokens: ["可疑东西", "拒绝", "陌生人给的东西", "不碰"],
    titleExample: "{陌生递来的东西，再新奇也别伸手}",
    titleExamples: [
      "{陌生递来的东西，再新奇也别伸手}",
      "{看不清来路的东西，先拒绝再说}",
      "{可疑的诱惑先停手，别让自己碰上险}",
      "{先把可疑诱惑看清，再决定要不要伸手}"
    ]
  },
  anti_bullying: {
    shortLabel: "防欺凌",
    titleCueTokens: ["不欺负", "旁观", "相处", "欺凌"],
    titleExample: "{不欺负，也不旁观，守住相处的分寸}",
    titleExamples: [
      "{不欺负，也不旁观，守住相处的分寸}",
      "{同伴相处有分寸，欺凌就少一点}",
      "{一句起哄一句推搡，都别让它变成欺凌}",
      "{遇到欺凌别沉默，先把求助动作做出来}"
    ]
  },
  home_safety: {
    shortLabel: "居家安全",
    titleCueTokens: ["在家", "居家", "家里", "不开门"],
    titleExample: "{独自在家时，把门窗和分寸守住}",
    titleExamples: [
      "{独自在家时，把门窗和分寸守住}",
      "{在家也要先把危险看清，别让它钻空子}",
      "{家里看着安静，也要先把风险看清}",
      "{平安在家，从不开门和不乱碰开始}"
    ]
  },
  network_safety: {
    shortLabel: "网络安全",
    titleCueTokens: ["上网", "信息", "链接", "网络"],
    titleExample: "{屏幕那头再热闹，也先把风险看清}",
    titleExamples: [
      "{屏幕那头再热闹，也先把风险看清}",
      "{上网先把风险看清，安全才不掉线}",
      "{陌生信息再像真的，也先别急着点开}",
      "{把链接和信息看清楚，再往前走}"
    ]
  },
  national_security: {
    shortLabel: "国家安全",
    titleCueTokens: ["信息", "异常", "保密", "不乱说"],
    titleExample: "{不该说的信息，一句也别随口带出}",
    titleExamples: [
      "{不该说的信息，一句也别随口带出}",
      "{看到异常先报告，别自己往前冲}",
      "{该看的异常先看清，别被一时好奇带走}",
      "{多留个心眼，安全就多一层}"
    ]
  },
  mental_health: {
    shortLabel: "心理健康",
    titleCueTokens: ["情绪", "开口说", "求助", "别一个人扛"],
    titleExample: "{心里起风时，记得开口求助}",
    titleExamples: [
      "{心里起风时，记得开口求助}",
      "{不开心的时候，也要给自己一个出口}",
      "{把情绪说出来，才更容易稳住自己}",
      "{别一个人硬扛，求助不是示弱}"
    ]
  },
  extreme_weather_general_safety: {
    shortLabel: "天气安全",
    titleCueTokens: ["天气", "风雨", "坏天气", "护好自己"],
    titleExample: "{风雨来得急，先把自己放到安全处}",
    titleExamples: [
      "{风雨来得急，先把自己放到安全处}",
      "{天气一变脸，先把最容易出事的地方看清}",
      "{坏天气来了，先顾好自己再说别的}",
      "{风雨再急，也要先站稳安全这一步}"
    ]
  },
  holiday_travel_safety: {
    shortLabel: "假期出行安全",
    titleCueTokens: ["假期出门", "出门", "路上", "同行"],
    titleExample: "{假期上路，先把平安带在身边}",
    titleExamples: [
      "{假期上路，先把平安带在身边}",
      "{出门在外，先把路上的风险看清再出发}",
      "{假期路上，稳一点，平安就多一点}",
      "{一路平安，从守规矩开始}"
    ]
  },
  activity_sports_safety: {
    shortLabel: "活动安全",
    titleCueTokens: ["活动", "运动", "课间", "规则"],
    titleExample: "{活动再热闹，规则也要先站稳}",
    titleExamples: [
      "{活动再热闹，规则也要先站稳}",
      "{玩得开心，也要把安全顾好}",
      "{活动先把风险看清，热闹才更安心}",
      "{课间一动起来，先记住规则}"
    ]
  }
};

function readJsonAsset(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(ASSET_ROOT, relativePath), "utf8"));
}

function loadSchoolSafetyV2SourceAssets() {
  return {
    scenarioRegistry: readJsonAsset(ASSET_REFS.scenarioRegistry),
    packProfile: readJsonAsset(ASSET_REFS.packProfile),
    coreRulePack: readJsonAsset(ASSET_REFS.coreRulePack),
    sourceCandidatePool: readJsonAsset(ASSET_REFS.sourceCandidatePool),
    educationEventCalendar: readJsonAsset(ASSET_REFS.educationEventCalendar)
  };
}

function scenarioRefFor(scenarioId) {
  return `${SCENARIO_REF_PREFIX}${scenarioId}`;
}

function deliveryRefFor(packKind) {
  return `${DELIVERY_REF_PREFIX}${packKind}`;
}

function parsePrefixedRef(value, prefix) {
  return typeof value === "string" && value.startsWith(prefix)
    ? value.slice(prefix.length)
    : null;
}

function compactObject(value = {}) {
  return Object.fromEntries(
    Object.entries(value).filter(([, item]) => {
      if (item === null || item === undefined) {
        return false;
      }
      if (Array.isArray(item)) {
        return item.length > 0;
      }
      if (typeof item === "object") {
        return Object.keys(item).length > 0;
      }
      return true;
    })
  );
}

function normalizeIsoDatePart(value = "") {
  const text = normalizePointText(value);
  return /^\d{4}-\d{2}-\d{2}$/u.test(text) ? text : null;
}

function normalizePackTimezone(value = "") {
  return normalizePointText(value) || DEFAULT_PACK_TIMEZONE;
}

function readPayloadTimeContext(payload = {}) {
  const candidate = payload.timeContext
    || payload.normalizedInput?.timeContext
    || payload.normalizedInput?.inputSlots?.timeContext
    || payload.inputSlots?.timeContext
    || {};

  if (!isPlainObject(candidate)) {
    return {
      requestTime: null,
      timezone: DEFAULT_PACK_TIMEZONE,
      currentTimeTag: null
    };
  }

  return {
    requestTime: normalizePointText(
      candidate.requestTime
      || candidate.currentTime
      || candidate.referenceTime
      || candidate.now
    ) || null,
    timezone: normalizePackTimezone(candidate.timezone),
    currentTimeTag: normalizePointText(candidate.currentTimeTag) || null
  };
}

function buildDatePartsFromInstant(instant = new Date(), timezone = DEFAULT_PACK_TIMEZONE) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });
  const partMap = Object.fromEntries(formatter.formatToParts(instant).map((part) => [part.type, part.value]));
  const year = Number(partMap.year);
  const month = Number(partMap.month);
  const day = Number(partMap.day);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null;
  }

  return {
    year,
    month,
    day,
    isoDate: `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
  };
}

function resolveRequestDateParts(payload = {}) {
  const timeContext = readPayloadTimeContext(payload);
  const timezone = normalizePackTimezone(timeContext.timezone);
  const instant = timeContext.requestTime ? new Date(timeContext.requestTime) : new Date();
  if (Number.isNaN(instant.getTime())) {
    return null;
  }

  const dateParts = buildDatePartsFromInstant(instant, timezone);
  return dateParts
    ? {
        ...dateParts,
        timezone,
        requestTime: timeContext.requestTime || instant.toISOString(),
        currentTimeTag: timeContext.currentTimeTag || null
      }
    : null;
}

function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function isoWeekdayOfDate(year, month, day) {
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return weekday === 0 ? 7 : weekday;
}

function resolveDateRuleIsoDate(dateRule = {}, year) {
  if (!isPlainObject(dateRule) || !Number.isInteger(year)) {
    return null;
  }

  const ruleType = normalizePointText(dateRule.ruleType || dateRule.type);

  if (ruleType === "fixed_month_day") {
    const month = Number(dateRule.month);
    if (!Number.isInteger(month) || month < 1 || month > 12) {
      return null;
    }
    const day = Number(dateRule.day);
    if (!Number.isInteger(day) || day < 1 || day > daysInMonth(year, month)) {
      return null;
    }
    return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }

  if (ruleType === "last_weekday_of_month") {
    const month = Number(dateRule.month);
    if (!Number.isInteger(month) || month < 1 || month > 12) {
      return null;
    }
    const isoWeekday = Number(dateRule.isoWeekday);
    if (!Number.isInteger(isoWeekday) || isoWeekday < 1 || isoWeekday > 7) {
      return null;
    }
    for (let day = daysInMonth(year, month); day >= 1; day -= 1) {
      if (isoWeekdayOfDate(year, month, day) === isoWeekday) {
        return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      }
    }
  }

  if (ruleType === "chinese_lunar_month_day") {
    const lunarMonth = Number(dateRule.lunarMonth || dateRule.month);
    const lunarDay = Number(dateRule.lunarDay || dateRule.day);
    if (!Number.isInteger(lunarMonth) || lunarMonth < 1 || lunarMonth > 12) {
      return null;
    }
    if (!Number.isInteger(lunarDay) || lunarDay < 1 || lunarDay > 30) {
      return null;
    }
    for (let month = 1; month <= 12; month += 1) {
      for (let day = 1; day <= daysInMonth(year, month); day += 1) {
        const utcDate = new Date(Date.UTC(year, month - 1, day));
        const parts = CHINESE_LUNAR_DATE_FORMATTER.formatToParts(utcDate);
        const monthText = normalizePointText(parts.find((part) => part.type === "month")?.value);
        const dayText = normalizePointText(parts.find((part) => part.type === "day")?.value);
        if (!monthText || monthText.includes("闰")) {
          continue;
        }
        const resolvedLunarMonth = CHINESE_LUNAR_MONTH_TO_INT[monthText] || null;
        const resolvedLunarDay = Number(dayText);
        if (resolvedLunarMonth === lunarMonth && resolvedLunarDay === lunarDay) {
          return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        }
      }
    }
    return null;
  }

  if (ruleType === "solar_term_qingming") {
    const yearOfCentury = year % 100;
    const qingmingDay = Math.floor(yearOfCentury * 0.2422 + 4.81) - Math.floor((yearOfCentury - 1) / 4);
    return `${String(year).padStart(4, "0")}-04-${String(qingmingDay).padStart(2, "0")}`;
  }

  return null;
}

function isoDateToEpochDay(isoDate = "") {
  const normalized = normalizeIsoDatePart(isoDate);
  if (!normalized) {
    return null;
  }
  const [yearText, monthText, dayText] = normalized.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  return Math.floor(Date.UTC(year, month - 1, day) / 86400000);
}

function resolveCalendarEntryIsoDate(entry = {}, year) {
  if (!isPlainObject(entry)) {
    return null;
  }
  const monthDay = normalizePointText(entry.monthDay);
  if (/^\d{2}-\d{2}$/u.test(monthDay)) {
    return `${String(year).padStart(4, "0")}-${monthDay}`;
  }
  return resolveDateRuleIsoDate(entry.dateRule, year);
}

function readCalendarWindowDays(entry = {}, fieldName = "activationWindowDays") {
  const window = isPlainObject(entry?.[fieldName]) ? entry[fieldName] : {};
  return {
    before: Number.isFinite(Number(window.before)) ? Number(window.before) : 0,
    after: Number.isFinite(Number(window.after)) ? Number(window.after) : 0
  };
}

function isCalendarEntryActiveForDate(entry = {}, requestDateParts = null) {
  if (!requestDateParts) {
    return false;
  }

  const entryIsoDate = resolveCalendarEntryIsoDate(entry, requestDateParts.year);
  const requestEpochDay = isoDateToEpochDay(requestDateParts.isoDate);
  const entryEpochDay = isoDateToEpochDay(entryIsoDate);
  if (requestEpochDay === null || entryEpochDay === null) {
    return false;
  }

  const activationWindow = readCalendarWindowDays(entry, "activationWindowDays");
  const before = activationWindow.before;
  const after = activationWindow.after;
  const diff = requestEpochDay - entryEpochDay;
  return diff >= -before && diff <= after;
}

function resolveCalendarEntryDayDiff(entry = {}, requestDateParts = null) {
  if (!requestDateParts) {
    return null;
  }
  const entryIsoDate = resolveCalendarEntryIsoDate(entry, requestDateParts.year);
  const requestEpochDay = isoDateToEpochDay(requestDateParts.isoDate);
  const entryEpochDay = isoDateToEpochDay(entryIsoDate);
  if (requestEpochDay === null || entryEpochDay === null) {
    return null;
  }
  return requestEpochDay - entryEpochDay;
}

function cloneJson(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function uniqueTextList(items = []) {
  const list = Array.isArray(items) ? items : [];
  return Array.from(new Set(list.map(normalizePointText).filter(Boolean)));
}

function compactOverlappingTitleParts(items = []) {
  const normalizedItems = uniqueTextList(items);
  if (normalizedItems.length <= 1) {
    return normalizedItems;
  }

  const compactItems = [];
  for (const item of normalizedItems) {
    const lastItem = compactItems[compactItems.length - 1] || "";
    if (!lastItem) {
      compactItems.push(item);
      continue;
    }
    if (lastItem === item) {
      continue;
    }
    if (lastItem.length >= item.length && lastItem.includes(item)) {
      continue;
    }
    if (item.length > lastItem.length && item.includes(lastItem)) {
      compactItems[compactItems.length - 1] = item;
      continue;
    }
    compactItems.push(item);
  }

  return compactItems;
}

function readContextFactMode(options = {}) {
  const rawMode = normalizePointText(
    options.contextFactMode
    || options.dynamicFactMode
    || options.factRequirementMode
  );

  if (["none", "off", "disabled"].includes(rawMode)) {
    return "none";
  }
  if (["required", "required_weather", "block_missing_weather"].includes(rawMode)) {
    return "required";
  }
  return "optional";
}

function normalizeFactArray(value) {
  return Array.isArray(value)
    ? value.filter(isPlainObject).map(cloneJson)
    : [];
}

function normalizeProvidedFactAdmissionSnapshot(value = null) {
  if (!isPlainObject(value)) {
    return null;
  }

  const admittedFacts = normalizeFactArray(value.admittedFacts);
  const blockedFacts = normalizeFactArray(value.blockedFacts);
  const factSources = Array.isArray(value.factSources)
    ? value.factSources.map(normalizePointText).filter(Boolean)
    : [];
  const preferredFactSource = normalizePointText(value.preferredFactSource);
  const hasFacts = admittedFacts.length > 0
    || blockedFacts.length > 0
    || factSources.length > 0
    || Boolean(preferredFactSource);

  if (!hasFacts) {
    return null;
  }

  return compactObject({
    schemaVersion: value.schemaVersion || "tad_os_fact_admission_snapshot_v2",
    admittedFacts,
    blockedFacts,
    factSources,
    preferredFactSource: preferredFactSource || null,
    decisionSource: value.decisionSource || "pack.school_safety_v2.fact_provider_input"
  });
}

function readPayloadFactAdmissionSnapshot(payload = {}) {
  return normalizeProvidedFactAdmissionSnapshot(
    payload.normalizedInput?.inputSlots?.contextFactAdmission
    || payload.normalizedInput?.readyInputSlots?.contextFactAdmission
    || payload.inputSlots?.contextFactAdmission
    || payload.contextFactAdmission
  );
}

function readProvidedFactAdmissionSnapshot({ payload = {}, options = {}, selection = {} } = {}) {
  const payloadSnapshot = readPayloadFactAdmissionSnapshot(payload);
  const provider = options.factAdmissionSnapshotProvider || null;
  const optionSnapshot = normalizeProvidedFactAdmissionSnapshot(options.factAdmissionSnapshot);
  if (payloadSnapshot && (provider || optionSnapshot)) {
    throw new Error("school_safety_v2_context_fact_admission_source_conflict");
  }
  if (payloadSnapshot) {
    return payloadSnapshot;
  }
  if (typeof provider === "function") {
    return normalizeProvidedFactAdmissionSnapshot(provider({
      payload,
      selection: cloneJson(selection)
    }));
  }
  return optionSnapshot;
}

function buildEducationEventFactFromCatalogEntry(entry = {}, requestDateParts = null, options = {}) {
  if (!isPlainObject(entry) || !requestDateParts) {
    return null;
  }

  const eventKey = sanitizeEventKey(entry.eventKey || entry.id);
  const eventName = normalizePointText(entry.eventName);
  const triggerMode = normalizePointText(options.triggerMode) || "auto_date";
  const openingLeadExample = normalizePointText(options.openingLeadExample)
    || normalizePointText(entry.openingLeadExample)
    || (eventName ? `今天是${eventName}。` : null);
  if (!eventKey || !eventName || !openingLeadExample) {
    return null;
  }
  const eventIsoDate = resolveCalendarEntryIsoDate(entry, requestDateParts.year);
  const selectionThemeId = normalizePointText(options.selectionThemeId) || null;

  return compactObject({
    factId: `school_safety.calendar.education_event.${eventKey}`,
    factType: SCHOOL_SAFETY_V2_CONTEXT_FACT_TYPES.educationCalendarEvent,
    admissionState: "ready",
    generationAllowed: true,
    attributes: compactObject({
      eventKey,
      eventName,
      themeScenarioId: normalizePointText(entry.themeScenarioId) || null,
      openingLeadExample,
      overlayRequiredCorePoints: Array.isArray(entry.overlayRequiredCorePoints)
        ? cloneJson(entry.overlayRequiredCorePoints)
        : [],
      packKindScopes: normalizeFactScopeList(entry.packKindScopes),
      gradeBandScopes: normalizeFactScopeList(entry.gradeBandScopes),
      priority: Number.isFinite(Number(entry.priority)) ? Number(entry.priority) : 0,
      runtimeSupportStatus: normalizePointText(entry.runtimeSupportStatus) || null,
      matchedOnDate: requestDateParts.isoDate,
      timezone: requestDateParts.timezone,
      eventIsoDate: eventIsoDate || null,
      triggerMode,
      selectionThemeId
    }),
    modelFacingSummary: normalizePointText(entry.modelFacingSummary) || `${eventName}当天应优先提醒对应节点。`,
    factAdmissionEnvelope: {
      admissionState: "ready",
      canEnterGeneration: true
    }
  });
}

function resolveAutoEducationEventFacts({
  assets,
  payload = {},
  packKind = "",
  gradeBand = ""
}) {
  const requestDateParts = resolveRequestDateParts(payload);
  if (!requestDateParts) {
    return [];
  }

  const catalogEntries = Array.isArray(assets?.educationEventCalendar?.events)
    ? assets.educationEventCalendar.events
    : [];

  return catalogEntries
    .filter((entry) => isCalendarEntryActiveForDate(entry, requestDateParts))
    .filter((entry) => matchesFactScope(entry.packKindScopes, packKind))
    .filter((entry) => matchesFactScope(entry.gradeBandScopes, gradeBand))
    .map((entry) => {
      const diff = resolveCalendarEntryDayDiff(entry, requestDateParts);
      const triggerMode = diff < 0 ? "auto_date_preheat" : "auto_date";
      const openingLeadExample = diff < 0
        ? normalizePointText(entry.preheatOpeningLeadExample)
          || `马上就是${normalizePointText(entry.eventName)}，我们先把最该记住的风险点讲清楚。`
        : normalizePointText(entry.openingLeadExample)
          || `今天是${normalizePointText(entry.eventName)}。`;
      return buildEducationEventFactFromCatalogEntry(entry, requestDateParts, {
        triggerMode,
        openingLeadExample
      });
    })
    .filter(Boolean)
    .sort((left, right) => Number(right?.attributes?.priority || 0) - Number(left?.attributes?.priority || 0));
}

function listEducationEventSelectionThemeIds(entry = {}) {
  return uniqueTextList([
    ...(Array.isArray(entry.selectionThemeIds) ? entry.selectionThemeIds : []),
    normalizePointText(entry.eventKey)
  ]);
}

function resolveEducationEventSelectionScenarioId(entry = {}) {
  return normalizePointText(entry.selectionThemeScenarioId || entry.themeScenarioId) || null;
}

function matchesEducationEventSelectionThemeId(entry = {}, themeId = "") {
  const normalizedThemeId = normalizePointText(themeId);
  if (!normalizedThemeId) {
    return false;
  }
  return listEducationEventSelectionThemeIds(entry).includes(normalizedThemeId);
}

function resolveEducationEventSelectionTriggerMode(entry = {}, requestDateParts = null) {
  const diff = resolveCalendarEntryDayDiff(entry, requestDateParts);
  if (diff === null) {
    return null;
  }
  if (diff === 0) {
    return "selected_theme_same_day";
  }
  const preheatWindow = readCalendarWindowDays(entry, "selectionPreheatWindowDays");
  if (diff < 0 && Math.abs(diff) <= preheatWindow.before) {
    return "selected_theme_preheat";
  }
  return null;
}

function resolveSelectedEducationEventThemes({
  assets,
  requestedThemeTokens = [],
  packKind = "",
  gradeBand = ""
}) {
  const catalogEntries = Array.isArray(assets?.educationEventCalendar?.events)
    ? assets.educationEventCalendar.events
    : [];

  return normalizeScenarioIdList(requestedThemeTokens)
    .map((themeToken) => {
      const entry = catalogEntries.find((item) => (
        matchesEducationEventSelectionThemeId(item, themeToken)
        && matchesFactScope(item.packKindScopes, packKind)
        && matchesFactScope(item.gradeBandScopes, gradeBand)
      ));
      if (!entry) {
        return null;
      }
      const runtimeScenarioId = resolveEducationEventSelectionScenarioId(entry);
      const runtimeScenarioSupported = runtimeScenarioId
        ? scenarioSupportsPackSelection({
          assets,
          scenarioId: runtimeScenarioId,
          packKind,
          gradeBand
        })
        : false;
      return compactObject({
        themeToken: normalizePointText(themeToken),
        eventKey: sanitizeEventKey(entry.eventKey || entry.id),
        eventName: normalizePointText(entry.eventName),
        runtimeScenarioId: runtimeScenarioSupported ? runtimeScenarioId : null,
        entry: cloneJson(entry)
      });
    })
    .filter(Boolean);
}

function resolveRequestedScenarioSelection({
  assets,
  requestedThemeTokens = [],
  packKind = "",
  gradeBand = ""
}) {
  const selectedEducationEventThemes = resolveSelectedEducationEventThemes({
    assets,
    requestedThemeTokens,
    packKind,
    gradeBand
  });
  const selectedThemeMap = new Map(
    selectedEducationEventThemes.map((item) => [item.themeToken, item])
  );

  const scenarioIds = normalizeScenarioIdList(requestedThemeTokens)
    .map((themeToken) => {
      const selectedEventTheme = selectedThemeMap.get(normalizePointText(themeToken));
      return selectedEventTheme?.runtimeScenarioId || normalizePointText(themeToken);
    })
    .filter(Boolean);

  return {
    scenarioIds: normalizeScenarioIdList(scenarioIds),
    selectedEducationEventThemes
  };
}

function resolveSelectedEducationEventFacts({
  assets,
  selectedEducationEventThemes = [],
  requestDateParts = null
}) {
  return (Array.isArray(selectedEducationEventThemes) ? selectedEducationEventThemes : [])
    .map((item) => {
      const entry = isPlainObject(item?.entry) ? item.entry : null;
      if (!entry) {
        return null;
      }
      const triggerMode = resolveEducationEventSelectionTriggerMode(entry, requestDateParts);
      if (!triggerMode) {
        return null;
      }
      const openingLeadExample = triggerMode === "selected_theme_preheat"
        ? normalizePointText(entry.preheatOpeningLeadExample)
          || `再过几天就是${normalizePointText(entry.eventName)}，我们先把最该记住的风险点讲清楚。`
        : normalizePointText(entry.openingLeadExample)
          || `今天是${normalizePointText(entry.eventName)}。`;
      return buildEducationEventFactFromCatalogEntry(entry, requestDateParts, {
        triggerMode,
        openingLeadExample,
        selectionThemeId: item.themeToken
      });
    })
    .filter(Boolean)
    .sort((left, right) => Number(right?.attributes?.priority || 0) - Number(left?.attributes?.priority || 0));
}

function mergeAutoEducationEventFacts(factAdmissionSnapshot = null, autoFacts = []) {
  const normalizedAutoFacts = normalizeFactArray(autoFacts);
  if (normalizedAutoFacts.length === 0) {
    return factAdmissionSnapshot;
  }

  const existingSnapshot = normalizeProvidedFactAdmissionSnapshot(factAdmissionSnapshot);
  const existingAdmittedFacts = normalizeFactArray(existingSnapshot?.admittedFacts);
  const hasExplicitEducationEvent = existingAdmittedFacts.some((fact) => (
    normalizePointText(fact.factType) === SCHOOL_SAFETY_V2_CONTEXT_FACT_TYPES.educationCalendarEvent
    && isFactActiveForGeneration(fact) === true
  ));
  if (hasExplicitEducationEvent) {
    return existingSnapshot;
  }

  const existingIds = new Set(existingAdmittedFacts.map((fact) => normalizePointText(fact.factId)).filter(Boolean));
  const mergedAdmittedFacts = [
    ...existingAdmittedFacts,
    ...normalizedAutoFacts.filter((fact) => !existingIds.has(normalizePointText(fact.factId)))
  ];

  return compactObject({
    schemaVersion: existingSnapshot?.schemaVersion || "tad_os_fact_admission_snapshot_v2",
    admittedFacts: mergedAdmittedFacts,
    blockedFacts: normalizeFactArray(existingSnapshot?.blockedFacts),
    factSources: uniqueTextList([
      ...(Array.isArray(existingSnapshot?.factSources) ? existingSnapshot.factSources : []),
      "pack:school_safety_v2.education_event_calendar"
    ]),
    preferredFactSource: normalizePointText(existingSnapshot?.preferredFactSource) || "pack.school_safety_v2.education_event_calendar",
    decisionSource: normalizePointText(existingSnapshot?.decisionSource) || "pack.school_safety_v2.education_event_calendar"
  });
}

function isFactActiveForGeneration(fact = {}) {
  const normalizedFact = isPlainObject(fact) ? fact : {};
  const admissionState = normalizePointText(
    normalizedFact.admissionState
    || normalizedFact.factAdmissionEnvelope?.admissionState
  );
  return normalizedFact.generationAllowed === true
    || normalizedFact.canEnterGeneration === true
    || normalizedFact.factAdmissionEnvelope?.canEnterGeneration === true
    || admissionState === "ready";
}

function normalizeFactScopeList(value) {
  return Array.isArray(value)
    ? value.map(normalizePointText).filter(Boolean)
    : [];
}

function matchesFactScope(scopeValues = [], currentValue = "") {
  const normalizedScopeValues = normalizeFactScopeList(scopeValues);
  if (normalizedScopeValues.length === 0) {
    return true;
  }
  const normalizedCurrentValue = normalizePointText(currentValue);
  return normalizedScopeValues.includes("all") || normalizedScopeValues.includes(normalizedCurrentValue);
}

function gradeBandToScenarioAudienceBand(gradeBand = "") {
  return GRADE_BAND_TO_SCENARIO_AUDIENCE_BAND[normalizePointText(gradeBand)] || null;
}

function scenarioSupportsPackSelection({
  assets,
  scenarioId,
  packKind,
  gradeBand
}) {
  const scenario = findScenario(assets, scenarioId);
  if (!scenario || scenario.runtimeSupported !== true) {
    return false;
  }
  if (!Array.isArray(scenario.supportedPackKinds) || !scenario.supportedPackKinds.includes(packKind)) {
    return false;
  }

  const audienceBand = gradeBandToScenarioAudienceBand(gradeBand);
  if (audienceBand && Array.isArray(scenario.audienceBands) && scenario.audienceBands.length > 0) {
    const allowedAudienceBands = scenario.audienceBands.map(normalizePointText).filter(Boolean);
    if (!allowedAudienceBands.includes("all") && !allowedAudienceBands.includes(audienceBand)) {
      return false;
    }
  }

  const { requiredCorePoints, candidateCorePoints } = selectCorePointSets({
    assets,
    scenarioId,
    scenarioIds: [scenarioId],
    gradeBand,
    packKind
  });

  return requiredCorePoints.length > 0 || candidateCorePoints.length > 0;
}

function sanitizeEventKey(value = "") {
  return normalizePointText(value)
    .replace(/[^\p{L}\p{N}]+/gu, "_")
    .replace(/^_+|_+$/gu, "")
    || "current";
}

function buildEducationEventOpeningLeadExample(eventFact = {}) {
  const attributes = isPlainObject(eventFact.attributes) ? eventFact.attributes : {};
  const explicitLeadExample = normalizePointText(
    attributes.openingLeadExample
    || eventFact.openingLeadExample
  );
  if (explicitLeadExample) {
    return explicitLeadExample;
  }

  const eventName = normalizePointText(
    attributes.eventName
    || attributes.label
    || attributes.campaignName
  );
  if (eventName) {
    return `今天是${eventName}。`;
  }

  return null;
}

function resolveEducationEventOverlay({
  assets,
  factAdmissionSnapshot = null,
  packKind,
  gradeBand
}) {
  const admittedFacts = normalizeFactArray(factAdmissionSnapshot?.admittedFacts)
    .filter((fact) => isFactActiveForGeneration(fact) === true);
  const overlays = admittedFacts
    .filter((fact) => normalizePointText(fact.factType) === SCHOOL_SAFETY_V2_CONTEXT_FACT_TYPES.educationCalendarEvent)
    .map((fact) => {
      const attributes = isPlainObject(fact.attributes) ? fact.attributes : {};
      const themeScenarioId = normalizePointText(
        attributes.themeScenarioId
        || attributes.themeId
        || attributes.runtimeThemeId
        || attributes.scenarioId
      );
      const openingLeadExample = buildEducationEventOpeningLeadExample(fact);
      if (!openingLeadExample) {
        return null;
      }
      if (!matchesFactScope(attributes.packKindScopes || attributes.packKinds, packKind)) {
        return null;
      }
      if (!matchesFactScope(attributes.gradeBandScopes || attributes.gradeBands, gradeBand)) {
        return null;
      }
      const themeScenarioSupported = themeScenarioId
        ? scenarioSupportsPackSelection({
          assets,
          scenarioId: themeScenarioId,
          packKind,
          gradeBand
        })
        : false;

      return compactObject({
        eventFactId: normalizePointText(fact.factId),
        eventKey: sanitizeEventKey(attributes.eventKey || fact.factId),
        eventName: normalizePointText(attributes.eventName),
        themeScenarioId: themeScenarioSupported ? themeScenarioId : null,
        openingLeadExample,
        triggerMode: normalizePointText(attributes.triggerMode) || "auto_date",
        selectionThemeId: normalizePointText(attributes.selectionThemeId) || null,
        overlayRequiredCorePoints: Array.isArray(attributes.overlayRequiredCorePoints)
          ? cloneJson(attributes.overlayRequiredCorePoints)
          : [],
        priority: Number.isFinite(Number(attributes.priority)) ? Number(attributes.priority) : 0,
        runtimeSupportStatus: normalizePointText(attributes.runtimeSupportStatus) || null,
        packKind
      });
    })
    .filter(Boolean)
    .sort((left, right) => Number(right.priority || 0) - Number(left.priority || 0));

  return overlays[0] || null;
}

function applyPriorityThemeScenarioOrder(requestedScenarioIds = [], priorityThemeScenarioId = "") {
  const normalizedPriorityThemeScenarioId = normalizePointText(priorityThemeScenarioId);
  const normalizedRequestedScenarioIds = normalizeScenarioIdList(requestedScenarioIds);
  if (!normalizedPriorityThemeScenarioId) {
    return normalizedRequestedScenarioIds;
  }
  return normalizeScenarioIdList([
    normalizedPriorityThemeScenarioId,
    ...normalizedRequestedScenarioIds
  ]);
}

function buildEducationEventOpeningAnchorPoint(overlay = {}) {
  const pointId = [
    normalizePointText(overlay.themeScenarioId) || "school_safety",
    "context",
    "education_event",
    sanitizeEventKey(overlay.eventKey),
    "opening_anchor"
  ].join(".");
  const openingLeadExample = normalizePointText(overlay.openingLeadExample);

  return compactObject({
    pointId,
    semanticLabel: openingLeadExample,
    coreMeaning: openingLeadExample,
    expressionHint: openingLeadExample,
    requiredEvidenceSlots: [openingLeadExample].filter(Boolean),
    openingLeadExample,
    presentationPriority: 120,
    sourceAuthority: "pack_policy.education_event_opening_anchor",
    authorityLevel: "pack_policy",
    obligationStrength: "education_event_opening_anchor",
    blockingEligible: true,
    requiresHumanReview: false,
    canAffectPack: true
  });
}

function buildEducationEventOverlayRequiredPoint(point = {}, overlay = {}, index = 0) {
  if (!isPlainObject(point)) {
    return null;
  }

  const coreMeaning = normalizePointText(point.coreMeaning || point.semanticLabel || point.expressionHint);
  if (!coreMeaning) {
    return null;
  }

  const pointId = normalizePointText(point.pointId) || [
    normalizePointText(overlay.themeScenarioId) || "school_safety",
    "context",
    "education_event",
    sanitizeEventKey(overlay.eventKey),
    `required_${index + 1}`
  ].join(".");
  const expressionHint = normalizePointText(point.expressionHint) || coreMeaning;

  return compactObject({
    ...cloneJson(point),
    pointId,
    semanticLabel: coreMeaning,
    coreMeaning,
    expressionHint,
    requiredEvidenceSlots: buildRequiredEvidenceSlotsFromTexts([
      ...(Array.isArray(point.requiredEvidenceSlots) ? point.requiredEvidenceSlots : []),
      coreMeaning,
      expressionHint
    ]),
    presentationPriority: Number.isFinite(Number(point.presentationPriority))
      ? Number(point.presentationPriority)
      : Math.max(100, 115 - index),
    sourceAuthority: "pack_policy.education_event_overlay_required_point",
    authorityLevel: "pack_policy",
    obligationStrength: "education_event_overlay_required_point",
    blockingEligible: point.blockingEligible !== false,
    requiresHumanReview: false,
    canAffectPack: true
  });
}

function listEducationEventOverlayRequiredPoints(overlay = {}) {
  return (Array.isArray(overlay.overlayRequiredCorePoints) ? overlay.overlayRequiredCorePoints : [])
    .map((point, index) => buildEducationEventOverlayRequiredPoint(point, overlay, index))
    .filter(Boolean);
}

function applyEducationEventOverlay(generationObligations = null, overlay = null) {
  if (!generationObligations || !overlay) {
    return generationObligations;
  }

  const openingAnchorPoint = buildEducationEventOpeningAnchorPoint(overlay);
  const overlayRequiredPoints = listEducationEventOverlayRequiredPoints(overlay);
  const seenPointIds = new Set();
  const requiredCorePoints = [
    openingAnchorPoint,
    ...overlayRequiredPoints,
    ...(Array.isArray(generationObligations.requiredCorePoints)
      ? generationObligations.requiredCorePoints
      : [])
  ].filter((point) => {
    const pointId = normalizePointText(point?.pointId);
    if (!pointId || seenPointIds.has(pointId)) {
      return false;
    }
    seenPointIds.add(pointId);
    return true;
  });

  return {
    ...generationObligations,
    requiredCorePoints,
    openingPriorityRequired: requiredCorePoints
      .filter((point) => Number.isFinite(Number(point?.presentationPriority)) && Number(point.presentationPriority) > 0),
    themePriorityTrace: compactObject({
      mode: `education_event_priority_for_${normalizePointText(overlay.packKind) || "current_pack"}`,
      eventFactId: overlay.eventFactId || null,
      eventKey: overlay.eventKey || null,
      eventName: overlay.eventName || null,
      eventTriggerMode: overlay.triggerMode || null,
      selectionThemeId: overlay.selectionThemeId || null,
      priorityThemeScenarioId: overlay.themeScenarioId || null,
      overlayRequiredPointCount: overlayRequiredPoints.length,
      runtimeSupportStatus: overlay.runtimeSupportStatus || null
    })
  };
}

function containsForbiddenForcedSceneSignal(text) {
  return containsSchoolForbiddenSceneSignal(text);
}

function filterForbiddenForcedSceneSignals(items = []) {
  return filterSchoolForbiddenSceneSignals(items);
}

function buildDraftSchemaTitleExample(packKind = null) {
  if (packKind === "holiday_30m") {
    return "{假期前，先把最容易出险的地方看清}";
  }
  if (packKind === "weekly_5m") {
    return "{这周先把最容易出险的地方看清}";
  }
  return "{把安全放在前面}";
}

function buildDraftSchemaBodyDescription(packKind = null) {
  if (packKind === "holiday_30m") {
    return "必填。只写专题正文，不要把标题、JSON 对象、字段名或解释文字写进 body；单主题写成开场、若干重点段和收束，多主题按主题分段展开。";
  }
  if (packKind === "weekly_5m") {
    return "必填。只写正文，不要把标题、JSON 对象、字段名或解释文字写进 body；正文按自然分段展开即可。";
  }
  return "必填。只写正文，不要把标题、JSON 对象、字段名或解释文字写进 body。";
}

function buildDraftSchema({ wrapperField = null, packKind = null } = {}) {
  const titleExample = buildDraftSchemaTitleExample(packKind);
  const draftSchema = {
    type: "object",
    required: ["title", "body"],
    properties: {
      title: {
        type: "string",
        minLength: 1,
        description: `必填。只写带中文花括号的标题，例如 ${titleExample}。不要把正文、JSON 片段或字段名写进 title。`
      },
      body: {
        type: "string",
        minLength: 1,
        pattern: "^(?!\\s*\\{)[\\s\\S]+$",
        description: `${buildDraftSchemaBodyDescription(packKind)}不要让正文以花括号开头，也不要把标题壳或对象包装写进 body。`
      },
      sections: {
        type: "array",
        items: { type: "object" }
      },
      metadata: { type: "object" }
    },
    additionalProperties: true
  };

  if (!wrapperField) {
    return draftSchema;
  }

  return {
    type: "object",
    required: [wrapperField],
    properties: {
      [wrapperField]: draftSchema
    },
    additionalProperties: true
  };
}

function buildDraftCheckSchema() {
  return {
    type: "object",
    required: ["status", "issues"],
    properties: {
      status: {
        type: "string",
        enum: ["pass", "fail"]
      },
      issues: {
        type: "array",
        items: {
          type: "object",
          required: ["issueType", "severity", "blocksDirectPass", "repairHint"],
          properties: {
            issueType: { type: "string" },
            severity: { type: "string" },
            blocksDirectPass: { type: "boolean" },
            targetPath: { type: "string" },
            linkedPointId: { type: "string" },
            repairHint: { type: "string" }
          },
          additionalProperties: true
        }
      },
      issueCount: { type: "number" },
      blockingIssueCount: { type: "number" },
      repairInstruction: { type: "string" },
      repairInstructionPresent: { type: "boolean" },
      repairPlan: {
        type: "object",
        required: ["mode", "actions"],
        properties: {
          mode: { type: "string" },
          preserveUntouchedContent: { type: "boolean" },
          actions: {
            type: "array",
            items: {
              type: "object",
              required: ["issueType", "targetPath", "instruction"],
              properties: {
                issueType: { type: "string" },
                targetPath: { type: "string" },
                actionType: { type: "string" },
                linkedPointId: { type: "string" },
                instruction: { type: "string" },
                constraints: {
                  type: "array",
                  items: { type: "string" }
                }
              },
              additionalProperties: true
            }
          }
        },
        additionalProperties: true
      }
    },
    additionalProperties: true
  };
}

function buildRepairClearCheckSchema() {
  return {
    type: "object",
    required: ["checkResult"],
    properties: {
      checkResult: buildDraftCheckSchema()
    },
    additionalProperties: true
  };
}

function buildRepairStructuredOutputSchema({ packKind = null } = {}) {
  return {
    type: "object",
    required: ["repairedDraft", "repairDraftCheck"],
    properties: {
      repairedDraft: buildDraftSchema({ packKind }),
      repairDraftCheck: buildRepairClearCheckSchema()
    },
    additionalProperties: true
  };
}

function buildStructuredOutputContract({
  policyId,
  sourceSetId,
  nodeName,
  responseSchema,
  outputMode = "structured_json",
  responseFormat = "json_schema",
  strict = true,
  providerOptions = null
}) {
  return compactObject({
    source: "pack_policy",
    schemaVersion: "tad_os_structured_output_contract_v1",
    policyId: `${policyId}.structured_output.${nodeName}`,
    sourceSetId,
    version: PACK_VERSION,
    outputMode,
    responseFormat,
    responseSchema,
    strict,
    providerOptions
  });
}

function listRuntimeScenarios(assets) {
  return (Array.isArray(assets.scenarioRegistry.scenarios)
    ? assets.scenarioRegistry.scenarios
    : [])
    .filter((scenario) => scenario && scenario.runtimeSupported === true)
    .filter((scenario) => typeof scenario.scenarioId === "string" && scenario.scenarioId.length > 0)
    .filter((scenario) => Array.isArray(scenario.supportedPackKinds) && scenario.supportedPackKinds.length > 0);
}

function listAllowedRecipientModesForPackKind(assets, packKind) {
  const configuredModes = assets?.coreRulePack?.packKinds?.[packKind]?.audienceModeContract?.allowedAudienceModes;
  const allowedModes = Array.isArray(configuredModes)
    ? configuredModes.map(normalizePointText).filter((mode) => RECIPIENT_PROFILES[mode])
    : [];
  return allowedModes.length > 0 ? allowedModes : Object.keys(RECIPIENT_PROFILES);
}

function createSchoolSafetyV2SelectionIndex(options = {}) {
  const assets = options.assets || loadSchoolSafetyV2SourceAssets();
  const recipientModes = Array.isArray(options.recipientModes) && options.recipientModes.length > 0
    ? options.recipientModes
    : Object.keys(RECIPIENT_PROFILES);
  const candidates = [];

  for (const scenario of listRuntimeScenarios(assets)) {
    for (const packKind of scenario.supportedPackKinds) {
      const allowedRecipientModes = listAllowedRecipientModesForPackKind(assets, packKind);
      for (const recipientMode of recipientModes.filter((mode) => allowedRecipientModes.includes(mode))) {
        const recipientProfile = RECIPIENT_PROFILES[recipientMode];
        if (!recipientProfile) {
          continue;
        }
        candidates.push({
          candidateId: [
            "school_safety_v2",
            scenario.scenarioId,
            packKind,
            recipientMode
          ].join("."),
          packId: PACK_ID,
          scenarioRef: scenarioRefFor(scenario.scenarioId),
          recipientProfileRef: recipientProfile.recipientProfileRef,
          transportProfileRef: recipientProfile.transportProfileRef,
          deliveryProfileRef: deliveryRefFor(packKind),
          confidence: 1
        });
      }
    }
  }

  const educationEventEntries = Array.isArray(assets.educationEventCalendar?.events)
    ? assets.educationEventCalendar.events
    : [];
  for (const entry of educationEventEntries) {
    const runtimeScenarioId = resolveEducationEventSelectionScenarioId(entry);
    const runtimeScenario = runtimeScenarioId ? findScenario(assets, runtimeScenarioId) : null;
    if (!runtimeScenario) {
      continue;
    }
    const supportedPackKinds = Array.isArray(entry.packKindScopes)
      ? entry.packKindScopes.filter((packKind) => runtimeScenario.supportedPackKinds.includes(packKind))
      : runtimeScenario.supportedPackKinds;
    for (const selectionThemeId of listEducationEventSelectionThemeIds(entry)) {
      for (const packKind of supportedPackKinds) {
        const allowedRecipientModes = listAllowedRecipientModesForPackKind(assets, packKind);
        for (const recipientMode of recipientModes.filter((mode) => allowedRecipientModes.includes(mode))) {
          const recipientProfile = RECIPIENT_PROFILES[recipientMode];
          if (!recipientProfile) {
            continue;
          }
          candidates.push({
            candidateId: [
              "school_safety_v2",
              "event_theme",
              sanitizeEventKey(entry.eventKey),
              sanitizeEventKey(selectionThemeId),
              packKind,
              recipientMode
            ].join("."),
            packId: PACK_ID,
            scenarioRef: scenarioRefFor(selectionThemeId),
            recipientProfileRef: recipientProfile.recipientProfileRef,
            transportProfileRef: recipientProfile.transportProfileRef,
            deliveryProfileRef: deliveryRefFor(packKind),
            confidence: 1
          });
        }
      }
    }
  }

  return candidates;
}

function findScenario(assets, scenarioId) {
  return listRuntimeScenarios(assets).find((scenario) => scenario.scenarioId === scenarioId) || null;
}

function normalizeScenarioIdList(items = []) {
  const list = Array.isArray(items) ? items : [items];
  return Array.from(new Set(list.map(normalizePointText).filter(Boolean)));
}

function isDismissalPackKind(packKind = null) {
  return normalizePointText(packKind) === "dismissal_1m";
}

function isLongformPackKind(packKind = null) {
  const durationMinutes = Number(getSchoolPackKindRuntimeProfile(packKind)?.sharedConfig?.durationMinutes);
  return Number.isFinite(durationMinutes) && durationMinutes >= 5;
}

function supportsPackKindWeatherPolicy(packKind = null) {
  return isDismissalPackKind(packKind) || isLongformPackKind(packKind);
}

function isDismissalStudentOralPack({ packKind = null, recipientMode = null } = {}) {
  return isDismissalPackKind(packKind) && normalizePointText(recipientMode) === "student_oral";
}

function findScenarios(assets, scenarioIds = []) {
  return normalizeScenarioIdList(scenarioIds)
    .map((scenarioId) => findScenario(assets, scenarioId))
    .filter(Boolean);
}

function routePartsFromPayload(payload = {}) {
  return {
    scenarioId: parsePrefixedRef(payload.scenarioRef, SCENARIO_REF_PREFIX),
    packKind: parsePrefixedRef(payload.deliveryProfileRef, DELIVERY_REF_PREFIX),
    recipientMode: parsePrefixedRef(payload.recipientProfileRef, RECIPIENT_REF_PREFIX),
    transportMode: parsePrefixedRef(payload.transportProfileRef, TRANSPORT_REF_PREFIX)
  };
}

function resolveSchoolSafetyV2Pack(payload = {}, options = {}) {
  const assets = options.assets || loadSchoolSafetyV2SourceAssets();
  const parts = routePartsFromPayload(payload);
  const gradeBand = readGradeBand(payload.normalizedInput || payload);
  const primaryScenarioSelection = resolveRequestedScenarioSelection({
    assets,
    requestedThemeTokens: [parts.scenarioId],
    packKind: parts.packKind,
    gradeBand
  });
  const resolvedPrimaryScenarioId = primaryScenarioSelection.scenarioIds[0] || parts.scenarioId;
  const scenario = findScenario(assets, resolvedPrimaryScenarioId);
  const recipientProfile = RECIPIENT_PROFILES[parts.recipientMode] || null;
  const supportedPackKind = scenario && scenario.supportedPackKinds.includes(parts.packKind);
  const recipientModeSupported = listAllowedRecipientModesForPackKind(assets, parts.packKind).includes(parts.recipientMode);
  const transportMatchesRecipient = recipientProfile
    && recipientProfile.transportProfileRef === payload.transportProfileRef;

  if (
    payload.packId !== PACK_ID
    || !scenario
    || !supportedPackKind
    || !recipientModeSupported
    || !recipientProfile
    || !transportMatchesRecipient
  ) {
    return null;
  }

  return {
    packId: PACK_ID,
    packRef: PACK_ID,
    scenarioRef: payload.scenarioRef,
    recipientProfileRef: payload.recipientProfileRef,
    transportProfileRef: payload.transportProfileRef,
    deliveryProfileRef: payload.deliveryProfileRef,
    scenarioId: resolvedPrimaryScenarioId,
    packKind: parts.packKind,
    recipientMode: parts.recipientMode,
    sourceAssets: {
      scenarioRegistry: ASSET_REFS.scenarioRegistry,
      packProfile: ASSET_REFS.packProfile,
      coreRulePack: ASSET_REFS.coreRulePack,
      sourceCandidatePool: ASSET_REFS.sourceCandidatePool
    },
    version: PACK_VERSION
  };
}

function createSchoolSafetyV2PackResolver(options = {}) {
  const assets = options.assets || loadSchoolSafetyV2SourceAssets();
  return {
    resolvePack(payload = {}) {
      return resolveSchoolSafetyV2Pack(payload, { assets });
    }
  };
}

function readGradeBand(normalizedInput = {}) {
  const gradeRef = normalizedInput.inputRefs?.educationStageRef || null;
  if (GRADE_REF_TO_BAND[gradeRef]) {
    return GRADE_REF_TO_BAND[gradeRef];
  }

  const audienceContext = isPlainObject(normalizedInput.inputSlots?.audienceContext)
    ? normalizedInput.inputSlots.audienceContext
    : {};
  const gradeBandHints = [
    audienceContext.gradeBand,
    audienceContext.gradeBandHint,
    audienceContext.educationStage
  ]
    .map(normalizePointText)
    .filter(Boolean);

  for (const hint of gradeBandHints) {
    if (GRADE_REF_TO_BAND[`${GRADE_REF_PREFIX}${hint}`]) {
      return GRADE_REF_TO_BAND[`${GRADE_REF_PREFIX}${hint}`];
    }
  }

  return inferGradeBandFromAudienceContext(audienceContext);
}

function inferGradeBandFromAudienceContext(audienceContext = {}) {
  const inferredGradeNumber = inferGradeNumberFromAudienceContext(audienceContext);
  if (!Number.isInteger(inferredGradeNumber) || inferredGradeNumber <= 0) {
    return null;
  }
  if (inferredGradeNumber >= 1 && inferredGradeNumber <= 3) {
    return "lower_primary";
  }
  if (inferredGradeNumber >= 4 && inferredGradeNumber <= 6) {
    return "upper_primary";
  }
  if (inferredGradeNumber >= 7 && inferredGradeNumber <= 9) {
    return "middle_school";
  }
  if (inferredGradeNumber >= 10 && inferredGradeNumber <= 12) {
    return "high_school";
  }
  return null;
}

function inferGradeNumberFromAudienceContext(audienceContext = {}) {
  const directCandidates = [
    audienceContext.gradeNumber,
    audienceContext.grade,
    audienceContext.gradeLabel,
    audienceContext.gradeDetail
  ];

  for (const candidate of directCandidates) {
    const inferred = inferGradeNumber(candidate);
    if (Number.isInteger(inferred)) {
      return inferred;
    }
  }
  return null;
}

function inferGradeNumber(value) {
  if (Number.isInteger(value) && value > 0) {
    return value;
  }
  const text = normalizePointText(value);
  if (!text) {
    return null;
  }

  const gradeDetailMatch = text.match(/^grade[_\s-]?(\d{1,2})$/iu);
  if (gradeDetailMatch) {
    return Number.parseInt(gradeDetailMatch[1], 10);
  }

  const digitMatch = text.match(/(\d{1,2})/u);
  if (digitMatch) {
    return Number.parseInt(digitMatch[1], 10);
  }

  const chineseMatch = text.match(/(十一|十二|十|[一二三四五六七八九])年级/u);
  if (chineseMatch) {
    return CHINESE_GRADE_NUMBER_TO_INT[chineseMatch[1]] || null;
  }

  if (text === "初一") {
    return 7;
  }
  if (text === "初二") {
    return 8;
  }
  if (text === "初三") {
    return 9;
  }
  if (text === "高一") {
    return 10;
  }
  if (text === "高二") {
    return 11;
  }
  if (text === "高三") {
    return 12;
  }

  return CHINESE_GRADE_NUMBER_TO_INT[text] || null;
}

function readStringField(...values) {
  for (const value of values) {
    const normalized = normalizePointText(value);
    if (normalized) {
      return normalized;
    }
  }
  return null;
}

function normalizeRegionContext(regionContext = {}) {
  if (!isPlainObject(regionContext)) {
    return {};
  }

  const countryCode = readStringField(regionContext.countryCode, "CN");
  const provinceCode = readStringField(regionContext.provinceCode);
  const cityCode = readStringField(regionContext.cityCode);
  const districtCode = readStringField(regionContext.districtCode);
  const provinceName = readStringField(regionContext.provinceName, regionContext.province, regionContext.prv);
  const cityName = readStringField(regionContext.cityName, regionContext.city);
  const districtName = readStringField(regionContext.districtName, regionContext.district, regionContext.area);
  const regionLabel = readStringField(
    regionContext.regionLabel,
    districtName,
    cityName,
    provinceName
  );

  return compactObject({
    countryCode,
    provinceCode,
    cityCode,
    districtCode,
    provinceName,
    cityName,
    districtName,
    regionLabel
  });
}

function findThemeCandidate(assets, scenarioId) {
  const themes = Array.isArray(assets.sourceCandidatePool.themes)
    ? assets.sourceCandidatePool.themes
    : [];
  return themes.find((theme) => theme.themeId === scenarioId) || null;
}

function findGradeCandidate(themeCandidate, gradeBand) {
  const gradeBands = Array.isArray(themeCandidate?.gradeBands)
    ? themeCandidate.gradeBands
    : [];
  return gradeBands.find((item) => item.gradeBand === gradeBand) || null;
}

function normalizePointText(text) {
  return typeof text === "string" ? text.trim() : "";
}

function buildRequiredEvidenceSlotsFromTexts(values = []) {
  const candidates = uniqueTextList(values);
  const derived = [];

  for (const text of candidates) {
    derived.push(text);

    const condensed = normalizePointText(
      text
        .replace(/[“”"'`]/gu, "")
        .replace(/[，,；;：:]/gu, " ")
        .replace(/\s+/gu, " ")
    );
    if (condensed && condensed !== text) {
      derived.push(condensed);
    }

    const clauseFragments = text
      .split(/[，,；;：:、]/gu)
      .map((item) => normalizePointText(item))
      .filter((item) => item.length >= 4 && item.length <= 18);
    if (clauseFragments.length > 0) {
      derived.push(...clauseFragments);
      for (const clause of clauseFragments) {
        const clauseCondensed = normalizePointText(
          clause
            .replace(/[“”"'`]/gu, "")
            .replace(/\s+/gu, " ")
        );
        if (clauseCondensed && clauseCondensed !== clause) {
          derived.push(clauseCondensed);
        }
      }
    }

    const quotedTerms = Array.from(text.matchAll(/“([^”]{1,12})”/gu))
      .map((match) => normalizePointText(match[1]))
      .filter(Boolean);
    if (quotedTerms.length > 0) {
      derived.push(...quotedTerms);
    }
  }

  return uniqueTextList(derived);
}

function readCandidatePointEvidenceVariants(assets, pointId) {
  const variantMap = isPlainObject(assets?.packProfile?.candidatePointEvidenceVariants)
    ? assets.packProfile.candidatePointEvidenceVariants
    : {};
  const variants = variantMap[normalizePointText(pointId)];
  return Array.isArray(variants)
    ? variants.map(normalizePointText).filter(Boolean)
    : [];
}

function buildVariantPoint(pointId, variants) {
  const cleanVariants = Array.isArray(variants)
    ? variants.map(normalizePointText).filter(Boolean)
    : [];
  const allowedVariants = filterForbiddenForcedSceneSignals(cleanVariants);
  if (allowedVariants.length === 0) {
    return null;
  }

  return compactObject({
    pointId,
    semanticLabel: allowedVariants[0],
    coreMeaning: allowedVariants[0],
    expressionHint: allowedVariants[0],
    requiredEvidenceSlots: buildRequiredEvidenceSlotsFromTexts(allowedVariants),
    semanticAliases: allowedVariants.slice(1),
    sourceAuthority: "pack_profile_required_point_variants",
    authorityLevel: "pack_profile",
    obligationStrength: "blocking_required",
    blockingEligible: true,
    requiresHumanReview: false,
    canAffectPack: true
  });
}

function buildCandidatePoint(assets, point, index) {
  const text = normalizePointText(point?.text);
  if (!text || containsForbiddenForcedSceneSignal(text)) {
    return null;
  }
  const pointId = point.pointId || `candidate_point_${index + 1}`;
  const evidenceVariants = readCandidatePointEvidenceVariants(assets, pointId);

  return compactObject({
    pointId,
    semanticLabel: text,
    coreMeaning: text,
    expressionHint: text,
    requiredEvidenceSlots: buildRequiredEvidenceSlotsFromTexts([
      text,
      normalizePointText(point?.expressionHint),
      ...(Array.isArray(point?.semanticAliases) ? point.semanticAliases : []),
      ...evidenceVariants
    ]),
    sourceAuthority: point.authorityLevel
      ? `source_candidate_pool_${point.authorityLevel}`
      : "source_candidate_pool",
    authorityLevel: point.authorityLevel || "C",
    obligationStrength: "candidate_guidance",
    blockingEligible: false,
    requiresHumanReview: true,
    canAffectPack: false
  });
}

function listProfileVariantPoints(assets, scenarioId) {
  const variants = assets.packProfile.requiredPointVariants || {};
  const themeKernelPolicies = assets.packProfile.dismissal1mThemeKernelPolicies || {};
  const priorityOrder = Array.isArray(themeKernelPolicies?.[scenarioId]?.requiredPointOrder)
    ? themeKernelPolicies[scenarioId].requiredPointOrder
    : [];
  const priorityIndex = new Map(priorityOrder.map((pointId, index) => [pointId, index]));

  return Object.entries(variants)
    .filter(([key]) => key.startsWith(`${scenarioId}.`))
    .map(([key, value]) => buildVariantPoint(key, value))
    .filter(Boolean)
    .sort((left, right) => {
      const leftRank = priorityIndex.has(left.pointId) ? priorityIndex.get(left.pointId) : Number.MAX_SAFE_INTEGER;
      const rightRank = priorityIndex.has(right.pointId) ? priorityIndex.get(right.pointId) : Number.MAX_SAFE_INTEGER;
      if (leftRank !== rightRank) {
        return leftRank - rightRank;
      }
      return String(left.pointId).localeCompare(String(right.pointId), "zh-Hans-CN");
    });
}

function listCandidateCorePoints(assets, scenarioId, gradeBand) {
  const themeCandidate = findThemeCandidate(assets, scenarioId);
  const gradeCandidate = findGradeCandidate(themeCandidate, gradeBand);
  return (Array.isArray(gradeCandidate?.coreCandidatePoints)
    ? gradeCandidate.coreCandidatePoints
    : [])
    .map((point, index) => buildCandidatePoint(assets, point, index))
    .filter(Boolean);
}

function dedupePointsById(points = []) {
  const seen = new Set();
  return points.filter((point) => {
    const pointId = normalizePointText(point?.pointId);
    if (!pointId || seen.has(pointId)) {
      return false;
    }
    seen.add(pointId);
    return true;
  });
}

function listCandidateOptionalPoints(assets, scenarioId, gradeBand) {
  const themeCandidate = findThemeCandidate(assets, scenarioId);
  const gradeCandidate = findGradeCandidate(themeCandidate, gradeBand);
  return (Array.isArray(gradeCandidate?.optionalSupportPoints)
    ? gradeCandidate.optionalSupportPoints
    : [])
    .map((point, index) => buildCandidatePoint(assets, point, index))
    .filter(Boolean);
}

function promoteCandidatePointToRequired(point = {}) {
  const text = normalizePointText(point.coreMeaning || point.semanticLabel || point.expressionHint);
  const pointId = normalizePointText(point.pointId);
  if (!text || !pointId) {
    return null;
  }

  return compactObject({
    ...cloneJson(point),
    pointId,
    semanticLabel: text,
    coreMeaning: text,
    expressionHint: normalizePointText(point.expressionHint) || text,
    requiredEvidenceSlots: buildRequiredEvidenceSlotsFromTexts([
      ...(Array.isArray(point.requiredEvidenceSlots) ? point.requiredEvidenceSlots : []),
      text,
      normalizePointText(point.expressionHint),
      ...(Array.isArray(point.semanticAliases) ? point.semanticAliases : [])
    ]),
    sourceAuthority: point.sourceAuthority || "source_candidate_pool_selected_theme_promotion",
    authorityLevel: point.authorityLevel || "source_candidate_pool",
    obligationStrength: "selected_theme_required",
    blockingEligible: true,
    requiresHumanReview: true,
    canAffectPack: false
  });
}

function listPromotedCandidateCorePoints(assets, scenarioId, gradeBand) {
  return listCandidateCorePoints(assets, scenarioId, gradeBand)
    .map((point) => promoteCandidatePointToRequired(point))
    .filter(Boolean);
}

function listDismissalRequiredPointCandidates({ assets, scenarioId, gradeBand }) {
  const profilePoints = listProfileVariantPoints(assets, scenarioId);
  const promotedCandidates = listPromotedCandidateCorePoints(assets, scenarioId, gradeBand);

  if (profilePoints.length === 0) {
    return promotedCandidates;
  }
  if (promotedCandidates.length === 0) {
    return profilePoints;
  }

  return dedupePointsById([
    profilePoints[0],
    ...promotedCandidates,
    ...profilePoints.slice(1)
  ]);
}

function listDismissalMultiThemeRequiredPointCandidates({ assets, scenarioId, gradeBand }) {
  const profilePoints = listProfileVariantPoints(assets, scenarioId);
  const promotedCandidates = listPromotedCandidateCorePoints(assets, scenarioId, gradeBand);

  if (promotedCandidates.length === 0) {
    return profilePoints;
  }
  if (profilePoints.length === 0) {
    return promotedCandidates;
  }

  return dedupePointsById([
    ...promotedCandidates,
    ...profilePoints
  ]);
}

function listWeeklyRequiredPointCandidates({ assets, scenarioId, gradeBand }) {
  return buildWeekly5mRequiredPointCandidates({
    profilePoints: listProfileVariantPoints(assets, scenarioId),
    promotedCandidatePoints: listPromotedCandidateCorePoints(assets, scenarioId, gradeBand)
  });
}

function listHolidayRequiredPointCandidates({
  assets,
  scenarioId,
  gradeBand,
  factAdmissionSnapshot = null
}) {
  return buildHoliday30mRequiredPointCandidates({
    scenarioId,
    profilePoints: listProfileVariantPoints(assets, scenarioId),
    promotedCandidatePoints: listPromotedCandidateCorePoints(assets, scenarioId, gradeBand),
    factAdmissionSnapshot
  });
}

function listRequiredPointCandidates({
  assets,
  scenarioId,
  gradeBand,
  packKind,
  factAdmissionSnapshot = null
}) {
  if (packKind === "dismissal_1m") {
    return listDismissalRequiredPointCandidates({
      assets,
      scenarioId,
      gradeBand
    });
  }
  if (packKind === "weekly_5m") {
    return listWeeklyRequiredPointCandidates({
      assets,
      scenarioId,
      gradeBand
    });
  }
  if (packKind === "holiday_30m") {
    return listHolidayRequiredPointCandidates({
      assets,
      scenarioId,
      gradeBand,
      factAdmissionSnapshot
    });
  }

  const profilePoints = listProfileVariantPoints(assets, scenarioId);
  if (profilePoints.length > 0) {
    return profilePoints;
  }
  return listPromotedCandidateCorePoints(assets, scenarioId, gradeBand);
}

function readThemeSelectionLimit(packKindContract = {}) {
  const overflowSelectionPolicy = normalizePointText(
    packKindContract?.tagCountSemantics?.overflowSelectionPolicy
  );
  if (overflowSelectionPolicy === "follow_selected_theme_count") {
    return Number.MAX_SAFE_INTEGER;
  }

  const semanticMeaning = normalizePointText(packKindContract?.tagCountSemantics?.semanticMeaning);
  if (semanticMeaning === "action_point_count") {
    const hardMax = Number(packKindContract?.tagCountSemantics?.coreActionPointHardMax || 0);
    return Number.isFinite(hardMax) && hardMax > 0 ? hardMax : 3;
  }

  const range = Array.isArray(packKindContract?.tagCountSemantics?.authoritativeThemeRange)
    ? packKindContract.tagCountSemantics.authoritativeThemeRange.map((item) => Number(item)).filter((item) => Number.isFinite(item) && item > 0)
    : [];
  return range.length > 0 ? Math.max(...range) : 3;
}

function readPackPromptStrategy(packKind = "") {
  return getSchoolPackKindRuntimeProfile(packKind)?.promptStrategy || {};
}

function readPackFirstDraftOutputMode(packKind = "") {
  return normalizePointText(
    getSchoolPackKindRuntimeProfile(packKind)?.runtimeStrategy?.firstDraftOutputMode
  ) || "json_schema";
}

function resolveRequiredPointSelectionLimit({ packKind = "", scenarioCount = 1, defaultLimit = 3 } = {}) {
  const normalizedDefaultLimit = Number.isFinite(Number(defaultLimit)) && Number(defaultLimit) > 0
    ? Number(defaultLimit)
    : 3;
  const promptStrategy = readPackPromptStrategy(packKind);
  const normalizedScenarioCount = Number.isFinite(Number(scenarioCount)) && Number(scenarioCount) > 0
    ? Number(scenarioCount)
    : 1;

  if (normalizedScenarioCount <= 1) {
    const singleThemeLimit = Number(promptStrategy.singleThemeRequiredPointMax || 0);
    if (Number.isFinite(singleThemeLimit) && singleThemeLimit > 0) {
      return Math.min(normalizedDefaultLimit, singleThemeLimit);
    }
    return normalizedDefaultLimit;
  }

  if (promptStrategy.multiThemeRequiredPointMode === "one_point_per_theme") {
    return Math.min(normalizedDefaultLimit, normalizedScenarioCount);
  }

  if (promptStrategy.multiThemeRequiredPointMode === "shared_action_budget") {
    return Math.max(normalizedDefaultLimit, normalizedScenarioCount);
  }

  return normalizedDefaultLimit;
}

function readMultiThemeActionPointSelectionLimit({ packKindContract = {}, packKind = "", scenarioCount = 1 } = {}) {
  const sharedConfig = getSchoolPackKindRuntimeProfile(packKind)?.sharedConfig || {};
  const hardMax = Number(
    packKindContract?.tagCountSemantics?.coreActionPointHardMax
    || sharedConfig?.maxCoreActionPoints
    || 0
  );
  if (Number.isFinite(hardMax) && hardMax > 0) {
    return Math.max(hardMax, Number.isFinite(Number(scenarioCount)) ? Number(scenarioCount) : 1);
  }
  return Number.isFinite(Number(scenarioCount)) && Number(scenarioCount) > 0
    ? Number(scenarioCount)
    : 3;
}

function readContextWeatherSignalKey(point = null) {
  const signalValues = Array.isArray(point?.signalValues)
    ? point.signalValues.map((item) => normalizePointText(item)).filter(Boolean)
    : [];
  if (signalValues.length > 0) {
    return signalValues[0];
  }
  const pointId = normalizePointText(point?.pointId);
  if (!pointId || pointId.endsWith(".opening_anchor")) {
    return "";
  }
  const knownSignalKeys = [
    "rain_or_waterlogging",
    "low_visibility",
    "high_temperature",
    "strong_wind",
    "thunderstorm",
    "heavy_rain",
    "waterlogging",
    "freezing_rain",
    "slippery",
    "rain",
    "snow",
    "ice",
    "icy",
    "fog"
  ];
  const matchedSignalKey = knownSignalKeys.find((signalKey) => pointId.includes(`.${signalKey}_`));
  if (matchedSignalKey) {
    return matchedSignalKey;
  }
  const matched = pointId.match(/\.context\.weather\.([a-z_]+?)_/u);
  return matched ? matched[1] : "";
}

function stripRedundantMultiThemeWeatherContextPoints(points = [], scenarioIds = []) {
  const normalizedScenarioIds = normalizeScenarioIdList(scenarioIds);
  if (!normalizedScenarioIds.includes("extreme_weather_general_safety")) {
    return Array.isArray(points) ? points.slice() : [];
  }

  const canonicalSignals = new Set(
    (Array.isArray(points) ? points : [])
      .map((point) => {
        const pointId = normalizePointText(point?.pointId);
        if (!pointId.startsWith("extreme_weather_general_safety.context.weather.")) {
          return "";
        }
        return readContextWeatherSignalKey(point);
      })
      .filter(Boolean)
  );

  if (canonicalSignals.size === 0) {
    return Array.isArray(points) ? points.slice() : [];
  }

  return (Array.isArray(points) ? points : []).filter((point) => {
    const pointId = normalizePointText(point?.pointId);
    const weatherSignalKey = readContextWeatherSignalKey(point);
    if (!weatherSignalKey || !canonicalSignals.has(weatherSignalKey)) {
      return true;
    }
    return pointId.startsWith("extreme_weather_general_safety.context.weather.");
  });
}

function selectMultiThemeRequiredCorePoints({
  assets,
  scenarioIds,
  gradeBand,
  packKind,
  factAdmissionSnapshot = null
}) {
  const packKindContract = assets.coreRulePack.packKinds?.[packKind] || {};
  const normalizedScenarioIds = normalizeScenarioIdList(scenarioIds);
  const selectionLimit = resolveRequiredPointSelectionLimit({
    packKind,
    scenarioCount: normalizedScenarioIds.length,
    defaultLimit: readMultiThemeActionPointSelectionLimit({
      packKindContract,
      packKind,
      scenarioCount: normalizedScenarioIds.length
    })
  });
  const themeBuckets = normalizedScenarioIds.map((scenarioId) => {
    const points = packKind === "dismissal_1m"
      ? listDismissalMultiThemeRequiredPointCandidates({
        assets,
        scenarioId,
        gradeBand
      }).slice()
      : listRequiredPointCandidates({
        assets,
        scenarioId,
        gradeBand,
        packKind,
        factAdmissionSnapshot
      }).slice();
    return {
      scenarioId,
      points
    };
  }).filter((bucket) => bucket.points.length > 0);

  if (themeBuckets.length === 0) {
    return [];
  }

  const selected = [];
  let cursor = 0;
  while (selected.length < selectionLimit) {
    const bucket = themeBuckets[cursor % themeBuckets.length];
    if (bucket.points.length > 0) {
      selected.push(bucket.points.shift());
    }
    cursor += 1;
    if (themeBuckets.every((item) => item.points.length === 0)) {
      break;
    }
  }

  return dedupeValidationWeatherPoints(selected);
}

function selectCorePointSets({
  assets,
  scenarioId,
  scenarioIds = null,
  gradeBand,
  packKind,
  factAdmissionSnapshot = null
}) {
  const normalizedScenarioIds = normalizeScenarioIdList(
    Array.isArray(scenarioIds) && scenarioIds.length > 0 ? scenarioIds : [scenarioId]
  );
  if (normalizedScenarioIds.length > 1) {
    return {
      requiredCorePoints: selectMultiThemeRequiredCorePoints({
        assets,
        scenarioIds: normalizedScenarioIds,
        gradeBand,
        packKind,
        factAdmissionSnapshot
      }),
      candidateCorePoints: []
    };
  }

  const requiredPointCandidates = listRequiredPointCandidates({
    assets,
    scenarioId,
    gradeBand,
    packKind,
    factAdmissionSnapshot
  });
  const candidatePoints = listCandidateCorePoints(assets, scenarioId, gradeBand);
  const packKindContract = assets.coreRulePack.packKinds?.[packKind] || {};
  const hardMax = Number(packKindContract.tagCountSemantics?.coreActionPointHardMax || 0);
  const limit = resolveRequiredPointSelectionLimit({
    packKind,
    scenarioCount: 1,
    defaultLimit: Number.isFinite(hardMax) && hardMax > 0 ? hardMax : 3
  });

  return {
    requiredCorePoints: requiredPointCandidates.slice(0, limit),
    candidateCorePoints: requiredPointCandidates.length > 0 ? [] : candidatePoints.slice(0, limit)
  };
}

function selectValidationBlockingRequiredPoints({ generationObligations, packKind = "" } = {}) {
  const requiredCorePoints = Array.isArray(generationObligations?.requiredCorePoints)
    ? generationObligations.requiredCorePoints.filter(Boolean)
    : [];
  if (requiredCorePoints.length === 0) {
    return [];
  }

  const promptStrategy = readPackPromptStrategy(packKind);
  const blockingMax = Number(promptStrategy.validationBlockingRequiredPointMax || 0);
  const selectedScenarioIds = Array.isArray(generationObligations?.selectedScenarioIds)
    ? generationObligations.selectedScenarioIds
    : [];
  const finalizeBlockingPoints = (points = []) => stripRedundantMultiThemeWeatherContextPoints(
    points,
    selectedScenarioIds
  );
  if (!Number.isFinite(blockingMax) || blockingMax <= 0 || requiredCorePoints.length <= blockingMax) {
    return finalizeBlockingPoints(requiredCorePoints);
  }

  const openingPriorityPointIds = new Set(
    Array.isArray(generationObligations?.openingPriorityRequired)
      ? generationObligations.openingPriorityRequired
        .map((point) => normalizePointText(point?.pointId))
        .filter(Boolean)
      : []
  );
  const themeCount = Array.isArray(generationObligations?.selectedScenarioIds)
    ? generationObligations.selectedScenarioIds.length
    : 0;
  const selectionLimit = Math.min(
    requiredCorePoints.length,
    Math.max(
      blockingMax,
      themeCount > 0 ? themeCount : 1,
      openingPriorityPointIds.size
    )
  );
  const selected = [];
  const selectedPointIds = new Set();

  const pushPoint = (point) => {
    const pointId = normalizePointText(point?.pointId);
    if (!pointId || selectedPointIds.has(pointId)) {
      return;
    }
    selectedPointIds.add(pointId);
    selected.push(point);
  };

  requiredCorePoints.forEach((point) => {
    if (openingPriorityPointIds.has(normalizePointText(point?.pointId))) {
      pushPoint(point);
    }
  });
  if (selected.length < selectionLimit) {
    requiredCorePoints.forEach((point) => {
      if (selected.length >= selectionLimit) {
        return;
      }
      pushPoint(point);
    });
  }

  return finalizeBlockingPoints(selected);
}

function readValidationWeatherSignalKey(point = null) {
  return readContextWeatherSignalKey(point);
}

function collectValidationPointPhrases(point = null) {
  const textItems = [
    normalizePointText(point?.coreMeaning),
    normalizePointText(point?.expressionHint),
    ...(Array.isArray(point?.requiredEvidenceSlots) ? point.requiredEvidenceSlots : []),
    ...(Array.isArray(point?.semanticAliases) ? point.semanticAliases : [])
  ];
  const phrases = new Set();

  textItems.forEach((item) => {
    const normalized = normalizePointText(item);
    if (!normalized) {
      return;
    }
    if (normalized.length >= 2 && normalized.length <= 24) {
      phrases.add(normalized);
    }
    normalized
      .split(/[，,；;：:、。！？\s]+/u)
      .map((part) => normalizePointText(part))
      .filter((part) => part.length >= 2 && part.length <= 12)
      .forEach((part) => phrases.add(part));
  });

  return phrases;
}

function scoreValidationWeatherPoint(point = null) {
  const evidenceCount = Array.isArray(point?.requiredEvidenceSlots)
    ? point.requiredEvidenceSlots.length
    : 0;
  const aliasCount = Array.isArray(point?.semanticAliases)
    ? point.semanticAliases.length
    : 0;
  const fullText = [
    normalizePointText(point?.coreMeaning),
    normalizePointText(point?.expressionHint),
    ...(Array.isArray(point?.requiredEvidenceSlots) ? point.requiredEvidenceSlots : [])
  ].join(" ");
  const specificityBonus = /预警|广告牌|树枝|围挡|临时搭建物|少在户外逗留|不在这些地方停留/u.test(fullText)
    ? 40
    : 0;

  return (
    normalizePointText(point?.coreMeaning).length
    + normalizePointText(point?.expressionHint).length
    + evidenceCount * 8
    + aliasCount * 4
    + specificityBonus
  );
}

function dedupeValidationWeatherPoints(points = []) {
  const result = [];

  for (const point of Array.isArray(points) ? points : []) {
    const weatherSignalKey = readValidationWeatherSignalKey(point);
    if (!weatherSignalKey) {
      result.push(point);
      continue;
    }

    const candidatePhrases = collectValidationPointPhrases(point);
    const existingIndex = result.findIndex((existingPoint) => {
      const existingWeatherSignalKey = readValidationWeatherSignalKey(existingPoint);
      if (!existingWeatherSignalKey || existingWeatherSignalKey !== weatherSignalKey) {
        return false;
      }
      const existingPhrases = collectValidationPointPhrases(existingPoint);
      let overlapCount = 0;
      candidatePhrases.forEach((phrase) => {
        if (existingPhrases.has(phrase)) {
          overlapCount += 1;
        }
      });
      return overlapCount >= 2;
    });

    if (existingIndex < 0) {
      result.push(point);
      continue;
    }

    if (scoreValidationWeatherPoint(point) > scoreValidationWeatherPoint(result[existingIndex])) {
      result[existingIndex] = point;
    }
  }

  return result;
}

function stripRedundantWeatherContextValidationPoints(points = []) {
  const canonicalSignals = new Set(
    (Array.isArray(points) ? points : [])
      .map((point) => {
        const pointId = normalizePointText(point?.pointId);
        if (!pointId.startsWith("extreme_weather_general_safety.context.weather.")) {
          return "";
        }
        return readValidationWeatherSignalKey(point);
      })
      .filter(Boolean)
  );

  if (canonicalSignals.size === 0) {
    return Array.isArray(points) ? points.slice() : [];
  }

  return (Array.isArray(points) ? points : []).filter((point) => {
    const pointId = normalizePointText(point?.pointId);
    const weatherSignalKey = readValidationWeatherSignalKey(point);
    if (!weatherSignalKey || !canonicalSignals.has(weatherSignalKey)) {
      return true;
    }
    return pointId.startsWith("extreme_weather_general_safety.context.weather.");
  });
}

function selectValidationEvidenceSlots(point = null, packKind = "") {
  const promptStrategy = readPackPromptStrategy(packKind);
  const evidenceSlots = Array.isArray(point?.requiredEvidenceSlots)
    ? buildRequiredEvidenceSlotsFromTexts(point.requiredEvidenceSlots)
    : [];
  const evidenceSlotMax = Number(promptStrategy.validationEvidenceSlotMax || 0);
  if (!Number.isFinite(evidenceSlotMax) || evidenceSlotMax <= 0 || evidenceSlots.length <= evidenceSlotMax) {
    return evidenceSlots;
  }
  return evidenceSlots.slice(0, evidenceSlotMax);
}

function selectOptionalSupportPoints({ assets, scenarioId, gradeBand, packKind = null }) {
  const candidatePoints = listCandidateOptionalPoints(assets, scenarioId, gradeBand);
  const runtimeProfile = getSchoolPackKindRuntimeProfile(packKind);
  const optionalPolicy = runtimeProfile?.optionalSupportPointPolicy || {};
  const maxTextLength = Number(optionalPolicy.maxTextLength);
  if (Number.isFinite(maxTextLength) && maxTextLength > 0) {
    const shortPoints = candidatePoints.filter((point) => {
      const text = normalizePointText(point?.coreMeaning || point?.semanticLabel || point?.expressionHint);
      return text && text.length <= maxTextLength;
    });
    const maxPoints = Number(optionalPolicy.maxPoints);
    return shortPoints.slice(0, Number.isFinite(maxPoints) && maxPoints > 0 ? maxPoints : 1);
  }
  const maxPoints = Number(optionalPolicy.maxPoints);
  return candidatePoints.slice(0, Number.isFinite(maxPoints) && maxPoints > 0 ? maxPoints : 2);
}

function buildSourceSetId({ scenarioId, scenarioIds = null, gradeBand, packKind, recipientMode }) {
  const scenarioKey = normalizeScenarioIdList(
    Array.isArray(scenarioIds) && scenarioIds.length > 0 ? scenarioIds : [scenarioId]
  ).join("+");
  return [
    "school_safety_v2",
    scenarioKey,
    gradeBand,
    packKind,
    recipientMode,
    PACK_VERSION
  ].join(":");
}

function buildWeatherFactRequirements({ sourceSetId, contextFactMode, policyScope = "dismissal_1m" }) {
  if (contextFactMode !== "required") {
    return null;
  }

  return {
    source: "pack_policy",
    schemaVersion: "tad_os_fact_requirements_v1",
    policyId: `pack.school_safety.v2.fact_requirements.${policyScope}.weather_current_condition`,
    sourceSetId,
    version: PACK_VERSION,
    requiredFactTypes: [
      SCHOOL_SAFETY_V2_CONTEXT_FACT_TYPES.weatherCurrentCondition
    ],
    factBindingCount: 1,
    missingFactHandling: "block_prepare",
    providerBindingPolicy: {
      source: "pack_policy",
      acceptedProviderRefs: [
        "school_safety.fact_provider.weather_current_condition"
      ]
    }
  };
}

function buildTrafficSafetyFactRequirements({ sourceSetId, contextFactMode }) {
  return buildWeatherFactRequirements({
    sourceSetId,
    contextFactMode,
    policyScope: "traffic_safety"
  });
}

function buildRegionalTodayLead(regionContext = null, trailingText = "") {
  const text = normalizePointText(trailingText);
  const cityName = normalizePointText(regionContext?.cityName || regionContext?.regionLabel);
  if (!text) {
    return cityName ? `今天${cityName}` : "今天";
  }
  return cityName ? `今天${cityName}${text}` : `今天${text}`;
}

function readConditionalDefinitionText(definition = {}, fieldName = "", regionContext = null) {
  const builder = definition?.[`${fieldName}Builder`];
  if (typeof builder === "function") {
    return normalizePointText(builder(regionContext));
  }
  return normalizePointText(definition?.[fieldName]);
}

function readConditionalDefinitionTextList(definition = {}, fieldName = "", regionContext = null) {
  const builder = definition?.[`${fieldName}Builder`];
  if (typeof builder === "function") {
    return uniqueTextList(builder(regionContext));
  }
  return uniqueTextList(definition?.[fieldName]);
}

const WEATHER_CONDITIONAL_RULE_DEFINITIONS = [
  {
    ruleSuffix: "rain_slippery_route",
    signalValues: ["rain", "heavy_rain", "thunderstorm", "waterlogging", "slippery"],
    pointId: "traffic_safety.context.weather.rain_slippery_route",
    openingPointId: "traffic_safety.context.weather.rain_slippery_route.opening_anchor",
    presentationPriority: 100,
    openingLeadExampleBuilder: (regionContext) => `${buildRegionalTodayLead(regionContext, "下雨，路面有些湿滑")}，过路口和上下车都要慢一点。`,
    coreMeaning: "雨天或路面湿滑时，过路口或靠近车辆要更小心，慢一点，别离车太近",
    expressionHint: "让人听出来今天有雨、路面湿滑就够了；正文至少自然带到过路口或经过车辆旁边更小心、慢一点、别离车太近，不必逐项背动作清单。",
    requiredEvidenceSlots: [
      "今天有雨或路面湿滑",
      "过路口或靠近车辆时更小心",
      "慢一点，别离车太近",
      "过路口、靠近车辆的时候，一定要比平时更小心，步子放慢，千万别离行驶的车太近",
      "过路口、靠近车辆的时候，一定要比平时更小心，步子放慢，别离行驶的车太近",
      "雨天路面湿滑，过路口、靠近车辆的时候，一定要比平时更小心，步子放慢，别离行驶的车太近",
      "过路口和上下车都要慢一点，靠近车辆时别贴太近",
      "雨天路面湿滑，过路口和上下车都要慢一点，别离车太近"
    ],
    optionalExpansionHints: [
      "看到积水别踩着跑，鞋底打滑的时候更要慢一点。",
      "打伞或穿雨衣也别挡住视线，先看清路口再走。",
      "台阶、上下车和经过停着的车旁边时，可以顺带提醒再慢一点。"
    ]
  },
  {
    ruleSuffix: "snow_icy_route",
    signalValues: ["snow", "ice", "icy", "freezing_rain"],
    pointId: "traffic_safety.context.weather.snow_icy_route",
    openingPointId: "traffic_safety.context.weather.snow_icy_route.opening_anchor",
    presentationPriority: 100,
    openingLeadExampleBuilder: (regionContext) => `${buildRegionalTodayLead(regionContext, "有雪或地面可能结冰")}，走路和过路口都要更稳一点。`,
    coreMeaning: "下雪、结冰或冻雨时，走路别跑，过路口或上下台阶要更稳一点",
    expressionHint: "让人听出来地面打滑就够了；正文至少自然带到别奔跑、过路口或台阶慢一点、站稳再走，不必把每个位置都说满。",
    requiredEvidenceSlots: [
      "下雪、结冰或冻雨",
      "地面更滑",
      "别奔跑，过路口或台阶更稳一点"
    ],
    optionalExpansionHints: [
      "鞋底打滑时别追跑，脚下先站稳。",
      "桥面、坡道和台阶边更容易滑，可以自然提醒多扶稳一点。",
      "手里拿东西时别分心，先把路看清再走。"
    ]
  },
  {
    ruleSuffix: "fog_low_visibility_route",
    signalValues: ["fog", "low_visibility"],
    pointId: "traffic_safety.context.weather.fog_low_visibility_route",
    openingPointId: "traffic_safety.context.weather.fog_low_visibility_route.opening_anchor",
    presentationPriority: 100,
    openingLeadExampleBuilder: (regionContext) => `${buildRegionalTodayLead(regionContext, "有雾，看不太清路")}，过路口前先把车看清。`,
    coreMeaning: "有雾或看不太清时，过路口先看清再走，别从车辆旁边突然穿过去",
    expressionHint: "让人听出来今天视线不好就够了；正文至少自然带到先看清再走、别突然从车辆旁边穿出，不必把提醒写成很硬的流程。",
    requiredEvidenceSlots: [
      "有雾或能见度低",
      "先看清再走",
      "别从车辆旁边突然穿出"
    ],
    optionalExpansionHints: [
      "看不清的时候先停一停，再确认车和信号。",
      "别一边说话一边往前冲，先把前面的路看明白。",
      "经过停着的车旁边时，可以自然提醒先探头看看再走。"
    ]
  },
  {
    ruleSuffix: "high_temperature_route",
    signalValues: ["high_temperature"],
    pointId: "traffic_safety.context.weather.high_temperature_route",
    openingPointId: "traffic_safety.context.weather.high_temperature_route.opening_anchor",
    presentationPriority: 100,
    openingLeadExampleBuilder: (regionContext) => `${buildRegionalTodayLead(regionContext, "天气很热")}，走路别太急，先把脚步放稳。`,
    coreMeaning: "高温时要注意补水、少在太阳下久站，不舒服就及时求助",
    expressionHint: "让人听出来今天很热就够了；正文至少自然带到补水、少暴晒、不舒服及时告诉老师家长或可信大人，不必展开成完整健康须知。",
    requiredEvidenceSlots: [
      "高温",
      "补水、少暴晒",
      "不舒服及时求助"
    ],
    optionalExpansionHints: [
      "排队或等车的时候别一直晒着，能避一避太阳更好。",
      "头晕、胸闷或很难受时，不要自己硬扛着。",
      "可以自然补到水要及时喝，不要一直忍着不喝。"
    ]
  },
  {
    ruleSuffix: "strong_wind_route",
    signalValues: ["strong_wind"],
    pointId: "traffic_safety.context.weather.strong_wind_route",
    openingPointId: "traffic_safety.context.weather.strong_wind_route.opening_anchor",
    presentationPriority: 100,
    openingLeadExampleBuilder: (regionContext) => `${buildRegionalTodayLead(regionContext, "风大")}，路上有些地方会不太稳当。`,
    coreMeaning: "大风时远离广告牌、树枝和围挡，不在这些地方停留",
    expressionHint: "让人听出来今天风大就够了；正文至少自然带到远离广告牌、树枝和围挡，不在危险位置逗留，不必再扩成完整应急说明。",
    requiredEvidenceSlots: [
      "大风",
      "远离广告牌、树枝和围挡",
      "不在危险位置停留"
    ],
    optionalExpansionHints: [
      "拿着雨伞、帽子或轻的东西时别追着跑去捡。",
      "经过临时搭建物旁边时，可以自然提醒快一点通过、别停下玩。",
      "风大的时候先把脚下走稳，再看周围情况。"
    ]
  }
];

const DISMISSAL_WEATHER_OPENING_RULE_DEFINITIONS = [
  {
    ruleSuffix: "rain_slippery_topic_opening",
    signalValues: ["rain", "heavy_rain", "thunderstorm", "waterlogging", "slippery"],
    pointId: "dismissal_1m.context.weather.rain_slippery_topic_opening",
    openingPointId: "dismissal_1m.context.weather.rain_slippery_topic_opening.opening_anchor",
    presentationPriority: 100,
    openingLeadExampleBuilder: (regionContext) => `${buildRegionalTodayLead(regionContext, "下雨，路面有些湿滑")}，这会儿最容易做急的几步要先记住。`,
    coreMeaningBuilder: (regionContext) => `开头要自然点出${buildRegionalTodayLead(regionContext, "下雨，路面有些湿滑")}，再带出今天讲什么；不要只报天气，也不要只说泛泛的当心。`,
    expressionHintBuilder: (regionContext) => `让人听出来${buildRegionalTodayLead(regionContext, "下雨，路面有些湿滑")}，并且这一句要和今天讲的主题连起来。`,
    requiredEvidenceSlotsBuilder: (regionContext) => [
      buildRegionalTodayLead(regionContext, "下雨，路面有些湿滑"),
      "带出今天讲什么"
    ]
  },
  {
    ruleSuffix: "snow_icy_topic_opening",
    signalValues: ["snow", "ice", "icy", "freezing_rain"],
    pointId: "dismissal_1m.context.weather.snow_icy_topic_opening",
    openingPointId: "dismissal_1m.context.weather.snow_icy_topic_opening.opening_anchor",
    presentationPriority: 100,
    openingLeadExampleBuilder: (regionContext) => `${buildRegionalTodayLead(regionContext, "有雪或地面可能结冰")}，脚下和眼前都要更留神，今天这几步要先记住。`,
    coreMeaningBuilder: (regionContext) => `开头要自然点出${buildRegionalTodayLead(regionContext, "有雪或地面可能结冰")}，再带出今天讲什么；不要把天气丢掉不提。`,
    expressionHintBuilder: (regionContext) => `先让人听出来${buildRegionalTodayLead(regionContext, "有雪或地面可能结冰")}，再转入今天的主题。`,
    requiredEvidenceSlotsBuilder: (regionContext) => [
      buildRegionalTodayLead(regionContext, "有雪或地面可能结冰"),
      "带出今天讲什么"
    ]
  },
  {
    ruleSuffix: "fog_topic_opening",
    signalValues: ["fog", "low_visibility"],
    pointId: "dismissal_1m.context.weather.fog_topic_opening",
    openingPointId: "dismissal_1m.context.weather.fog_topic_opening.opening_anchor",
    presentationPriority: 100,
    openingLeadExampleBuilder: (regionContext) => `${buildRegionalTodayLead(regionContext, "有雾，看不太清路")}，先把看不清时最容易做错的几步讲一下。`,
    coreMeaningBuilder: (regionContext) => `开头要自然点出${buildRegionalTodayLead(regionContext, "有雾，看不太清路")}，再带出今天讲什么；不要只报天气。`,
    expressionHintBuilder: (regionContext) => `先把${buildRegionalTodayLead(regionContext, "有雾，看不太清路")}带出来，再转入今天的主题。`,
    requiredEvidenceSlotsBuilder: (regionContext) => [
      buildRegionalTodayLead(regionContext, "有雾，看不太清路"),
      "带出今天讲什么"
    ]
  },
  {
    ruleSuffix: "high_temperature_topic_opening",
    signalValues: ["high_temperature"],
    pointId: "dismissal_1m.context.weather.high_temperature_topic_opening",
    openingPointId: "dismissal_1m.context.weather.high_temperature_topic_opening.opening_anchor",
    presentationPriority: 100,
    openingLeadExampleBuilder: (regionContext) => `${buildRegionalTodayLead(regionContext, "天气热")}，这种天气下容易忽视的安全动作要先记住。`,
    coreMeaningBuilder: (regionContext) => `开头要自然点出${buildRegionalTodayLead(regionContext, "天气热")}，再带出今天讲什么；不要只留下空泛背景。`,
    expressionHintBuilder: (regionContext) => `让人听出来${buildRegionalTodayLead(regionContext, "天气热")}，并顺势转到今天的主题。`,
    requiredEvidenceSlotsBuilder: (regionContext) => [
      buildRegionalTodayLead(regionContext, "天气热"),
      "带出今天讲什么"
    ]
  },
  {
    ruleSuffix: "strong_wind_topic_opening",
    signalValues: ["strong_wind"],
    pointId: "dismissal_1m.context.weather.strong_wind_topic_opening",
    openingPointId: "dismissal_1m.context.weather.strong_wind_topic_opening.opening_anchor",
    presentationPriority: 100,
    openingLeadExampleBuilder: (regionContext) => `${buildRegionalTodayLead(regionContext, "风大")}，先把这种天气里最容易出问题的地方讲一下。`,
    coreMeaningBuilder: (regionContext) => `开头要自然点出${buildRegionalTodayLead(regionContext, "风大")}，再带出今天讲什么；不要只写一句“注意安全”。`,
    expressionHintBuilder: (regionContext) => `先点出${buildRegionalTodayLead(regionContext, "风大")}，再接今天要讲的主题。`,
    requiredEvidenceSlotsBuilder: (regionContext) => [
      buildRegionalTodayLead(regionContext, "风大"),
      "带出今天讲什么"
    ]
  }
];

const DISMISSAL_THEME_WEATHER_RELEVANCE = {
  traffic_safety: {
    trafficRuleSuffixes: ["rain_slippery_route", "snow_icy_route", "fog_low_visibility_route", "strong_wind_route"],
    openingRuleSuffixes: []
  },
  anti_drowning: {
    trafficRuleSuffixes: [],
    openingRuleSuffixes: []
  },
  food_safety: {
    trafficRuleSuffixes: [],
    openingRuleSuffixes: ["high_temperature_topic_opening"]
  },
  fire_emergency_safety: {
    trafficRuleSuffixes: [],
    openingRuleSuffixes: []
  },
  anti_bullying: {
    trafficRuleSuffixes: [],
    openingRuleSuffixes: []
  },
  home_safety: {
    trafficRuleSuffixes: [],
    openingRuleSuffixes: ["strong_wind_topic_opening"]
  },
  network_safety: {
    trafficRuleSuffixes: [],
    openingRuleSuffixes: []
  },
  national_security: {
    trafficRuleSuffixes: [],
    openingRuleSuffixes: []
  },
  mental_health: {
    trafficRuleSuffixes: [],
    openingRuleSuffixes: []
  },
  extreme_weather_general_safety: {
    trafficRuleSuffixes: [],
    openingRuleSuffixes: [
      "rain_slippery_topic_opening",
      "snow_icy_topic_opening",
      "fog_topic_opening",
      "high_temperature_topic_opening",
      "strong_wind_topic_opening"
    ]
  },
  holiday_travel_safety: {
    trafficRuleSuffixes: [],
    openingRuleSuffixes: [
      "rain_slippery_topic_opening",
      "snow_icy_topic_opening",
      "fog_topic_opening",
      "high_temperature_topic_opening",
      "strong_wind_topic_opening"
    ]
  },
  activity_sports_safety: {
    trafficRuleSuffixes: [],
    openingRuleSuffixes: [
      "rain_slippery_topic_opening",
      "snow_icy_topic_opening",
      "fog_topic_opening",
      "high_temperature_topic_opening",
      "strong_wind_topic_opening"
    ]
  }
};

const GENERAL_PACK_THEME_WEATHER_RELEVANCE = {
  traffic_safety: {
    trafficRuleSuffixes: ["rain_slippery_route", "snow_icy_route", "fog_low_visibility_route", "strong_wind_route"],
    openingRuleSuffixes: []
  },
  holiday_travel_safety: {
    trafficRuleSuffixes: [],
    openingRuleSuffixes: [
      "rain_slippery_topic_opening",
      "snow_icy_topic_opening",
      "fog_topic_opening",
      "high_temperature_topic_opening",
      "strong_wind_topic_opening"
    ]
  },
  activity_sports_safety: {
    trafficRuleSuffixes: [],
    openingRuleSuffixes: [
      "rain_slippery_topic_opening",
      "snow_icy_topic_opening",
      "fog_topic_opening",
      "high_temperature_topic_opening",
      "strong_wind_topic_opening"
    ]
  },
  extreme_weather_general_safety: {
    trafficRuleSuffixes: [],
    openingRuleSuffixes: []
  }
};

const DISMISSAL_OPENING_TO_TRAFFIC_RULE_SUFFIX = {
  rain_slippery_topic_opening: "rain_slippery_route",
  snow_icy_topic_opening: "snow_icy_route",
  fog_topic_opening: "fog_low_visibility_route",
  high_temperature_topic_opening: "high_temperature_route",
  strong_wind_topic_opening: "strong_wind_route"
};

const THEME_WEATHER_OVERLAY_RULE_DEFINITIONS = [
  {
    applicableScenarioIds: ["anti_drowning"],
    ruleNamespace: "school_safety.anti_drowning.weather",
    ruleSuffix: "rain_or_fog_dangerous_edge",
    signalValues: ["rain", "heavy_rain", "thunderstorm", "waterlogging", "slippery", "fog", "low_visibility"],
    pointId: "anti_drowning.context.weather.rain_or_fog_dangerous_edge",
    openingPointId: "anti_drowning.context.weather.rain_or_fog_dangerous_edge.opening_anchor",
    presentationPriority: 80,
    openingLeadExampleBuilder: (regionContext) => `${buildRegionalTodayLead(regionContext, "下雨、有雾或者水边湿滑")}，看到水边先把脚步收住，别往前凑。`,
    coreMeaning: "雨天、有雾或岸边湿滑时，看到河边、水坑、池塘边先离远一点，不往边上凑，也不在看不清、站不稳的地方逗留",
    expressionHint: "把雨雾天水边更滑、更看不清说出来，再把先离远一点、不往边上凑说清楚。",
    requiredEvidenceSlots: [
      "雨天、有雾或岸边湿滑",
      "看到河边、水坑、池塘边先离远一点",
      "不在看不清、站不稳的地方逗留"
    ],
    optionalExpansionHints: [
      "岸边台阶、斜坡和泥地更容易打滑，不要往前探着看。",
      "看不清水边情况时，宁可多退一步，也别凑过去。"
    ]
  },
  {
    applicableScenarioIds: ["anti_drowning"],
    ruleNamespace: "school_safety.anti_drowning.weather",
    ruleSuffix: "high_temperature_no_private_water",
    signalValues: ["high_temperature"],
    pointId: "anti_drowning.context.weather.high_temperature_no_private_water",
    openingPointId: "anti_drowning.context.weather.high_temperature_no_private_water.opening_anchor",
    presentationPriority: 80,
    openingLeadExampleBuilder: (regionContext) => `${buildRegionalTodayLead(regionContext, "天气热")}，越想玩水的时候，越要先把危险看清。`,
    coreMeaning: "天气热、想玩水时更要守住不私自下水这条线，看到野外水域先离远一点，不拿降温当理由靠近危险水域",
    expressionHint: "把天热容易想玩水这层风险带出来，再把不私自下水、先离远一点说清楚。",
    requiredEvidenceSlots: [
      "天气热、想玩水",
      "不私自下水",
      "看到野外水域先离远一点"
    ],
    optionalExpansionHints: [
      "越是觉得热，越别临时起意去河边、池塘边玩水。",
      "想凉快也要走安全的办法，不拿野外水域冒险。"
    ]
  },
  {
    applicableScenarioIds: ["food_safety"],
    ruleNamespace: "school_safety.food_safety.weather",
    ruleSuffix: "high_temperature_spoilage_alert",
    signalValues: ["high_temperature"],
    pointId: "food_safety.context.weather.high_temperature_spoilage_alert",
    openingPointId: "food_safety.context.weather.high_temperature_spoilage_alert.opening_anchor",
    presentationPriority: 80,
    openingLeadExampleBuilder: (regionContext) => `${buildRegionalTodayLead(regionContext, "天气热")}，吃进嘴里的东西更要先看清。`,
    coreMeaning: "天气热时食物更容易变味，入口前要看清来源和状态，不买不吃久放、变味、来源不明的食物",
    expressionHint: "让人听出来天热时食物更容易出问题，再把入口前看清、久放变味先别吃说清楚。",
    requiredEvidenceSlots: [
      "天气热时食物更容易变味",
      "入口前看清来源和状态",
      "久放、变味、来源不明的食物先别吃"
    ],
    optionalExpansionHints: [
      "熟食、饮品和拆封太久的零食，天热时更别图省事随手就吃。",
      "吃完有腹痛、呕吐、腹泻这些情况时，要立刻告诉老师和家长。"
    ]
  },
  {
    applicableScenarioIds: ["home_safety"],
    ruleNamespace: "school_safety.home_safety.weather",
    ruleSuffix: "thunderstorm_window_and_power_boundary",
    signalValues: ["thunderstorm", "heavy_rain"],
    pointId: "home_safety.context.weather.thunderstorm_window_and_power_boundary",
    openingPointId: "home_safety.context.weather.thunderstorm_window_and_power_boundary.opening_anchor",
    presentationPriority: 80,
    openingLeadExampleBuilder: (regionContext) => `${buildRegionalTodayLead(regionContext, "有雷雨")}，在家里先把窗边和用电这几处风险看清。`,
    coreMeaning: "雷雨时离窗边、阳台和金属栏杆远一点，不乱碰插座电器，先关好门窗并待在室内",
    expressionHint: "先把雷雨天气这层事实点出来，再把远离窗边阳台、不乱碰插座电器、先待在室内说清楚。",
    requiredEvidenceSlots: [
      "雷雨天气",
      "离窗边、阳台和金属栏杆远一点",
      "不乱碰插座电器，先待在室内"
    ],
    optionalExpansionHints: [
      "不要站在窗边看雷雨，也不要靠着栏杆往外探。",
      "听到雷声时先把手边的电器收住，不自己摆弄插头和开关。"
    ]
  },
  {
    applicableScenarioIds: ["home_safety"],
    ruleNamespace: "school_safety.home_safety.weather",
    ruleSuffix: "strong_wind_window_boundary",
    signalValues: ["strong_wind"],
    pointId: "home_safety.context.weather.strong_wind_window_boundary",
    openingPointId: "home_safety.context.weather.strong_wind_window_boundary.opening_anchor",
    presentationPriority: 80,
    openingLeadExampleBuilder: (regionContext) => `${buildRegionalTodayLead(regionContext, "风大")}，在家里靠窗和阳台的地方更要先收住动作。`,
    coreMeaning: "大风时不靠窗探头、不去阳台边玩，远离松动杂物和玻璃边，门窗异常先找大人",
    expressionHint: "把风大时靠窗和阳台更危险说出来，再把不探头、不靠近玻璃杂物、异常先求助说清楚。",
    requiredEvidenceSlots: [
      "风大",
      "不靠窗探头、不去阳台边玩",
      "门窗异常先找大人"
    ],
    optionalExpansionHints: [
      "看到窗边有晃动的东西先离开，不自己伸手去扶。",
      "风大的时候先把脚步收住，别跑到阳台边看热闹。"
    ]
  },
  {
    applicableScenarioIds: ["extreme_weather_general_safety"],
    ruleNamespace: "school_safety.extreme_weather_general_safety.weather",
    ruleSuffix: "rain_or_waterlogging_adjustment",
    signalValues: ["rain", "heavy_rain", "waterlogging", "slippery"],
    pointId: "extreme_weather_general_safety.context.weather.rain_or_waterlogging_adjustment",
    openingPointId: "extreme_weather_general_safety.context.weather.rain_or_waterlogging_adjustment.opening_anchor",
    presentationPriority: 80,
    openingLeadExampleBuilder: (regionContext) => `${buildRegionalTodayLead(regionContext, "下雨或路面湿滑")}，先把这种天气里该绕开的地方记住。`,
    coreMeaning: "下雨、积水或路面湿滑时先看预警和路线，绕开积水、低洼和湿滑边缘，不在这些地方停留",
    expressionHint: "把雨天和路面湿滑这层事实带出来，再把看预警、绕开积水低洼、不在危险边上停留说清楚。",
    requiredEvidenceSlots: [
      "下雨、积水或路面湿滑",
      "先看预警和路线",
      "绕开积水、低洼和湿滑边缘"
    ],
    optionalExpansionHints: [
      "看不清积水深浅时先别踩进去，宁可绕远一点。",
      "经过湿滑台阶和斜坡时，脚步慢一点，不追跑。"
    ]
  },
  {
    applicableScenarioIds: ["extreme_weather_general_safety"],
    ruleNamespace: "school_safety.extreme_weather_general_safety.weather",
    ruleSuffix: "fog_low_visibility_adjustment",
    signalValues: ["fog", "low_visibility"],
    pointId: "extreme_weather_general_safety.context.weather.fog_low_visibility_adjustment",
    openingPointId: "extreme_weather_general_safety.context.weather.fog_low_visibility_adjustment.opening_anchor",
    presentationPriority: 80,
    openingLeadExampleBuilder: (regionContext) => `${buildRegionalTodayLead(regionContext, "有雾，看不太清路")}，先把这种天气里该慢下来的地方讲清楚。`,
    coreMeaning: "有雾时少在看不清、车多或临水的地方逗留，过路和活动前先停一步看清楚",
    expressionHint: "先点出有雾看不清，再把少逗留、先停一步看清楚讲出来，不要只留一句当心。",
    requiredEvidenceSlots: [
      "有雾、看不太清",
      "少在看不清、车多或临水的地方逗留",
      "先停一步看清楚"
    ],
    optionalExpansionHints: [
      "看不清前面的路时，先把脚步收住，不凭感觉往前冲。",
      "临水和车多的地方更别凑近，先确认安全再动。"
    ]
  },
  {
    applicableScenarioIds: ["extreme_weather_general_safety"],
    ruleNamespace: "school_safety.extreme_weather_general_safety.weather",
    ruleSuffix: "high_temperature_adjustment",
    signalValues: ["high_temperature"],
    pointId: "extreme_weather_general_safety.context.weather.high_temperature_adjustment",
    openingPointId: "extreme_weather_general_safety.context.weather.high_temperature_adjustment.opening_anchor",
    presentationPriority: 80,
    openingLeadExampleBuilder: (regionContext) => `${buildRegionalTodayLead(regionContext, "天气很热")}，先把这种天气里最容易忽视的风险点讲清楚。`,
    coreMeaning: "高温时少暴晒、多补水，不在闷热密闭和烈日下久留，头晕难受立刻求助",
    expressionHint: "把高温先点出来，再把少暴晒、多补水、不舒服立刻求助说清楚，不要泛泛写成注意身体。",
    requiredEvidenceSlots: [
      "高温",
      "少暴晒、多补水",
      "头晕难受立刻求助"
    ],
    optionalExpansionHints: [
      "排队和活动时别硬撑着晒太阳，能避一避就先避一避。",
      "觉得胸闷头晕时别扛着，马上告诉老师或家长。"
    ]
  },
  {
    applicableScenarioIds: ["extreme_weather_general_safety"],
    ruleNamespace: "school_safety.extreme_weather_general_safety.weather",
    ruleSuffix: "strong_wind_falling_object_boundary",
    signalValues: ["strong_wind"],
    pointId: "extreme_weather_general_safety.context.weather.strong_wind_falling_object_boundary",
    openingPointId: "extreme_weather_general_safety.context.weather.strong_wind_falling_object_boundary.opening_anchor",
    presentationPriority: 80,
    openingLeadExampleBuilder: (regionContext) => `${buildRegionalTodayLead(regionContext, "风大")}，先把这种天气里最容易出事的地方躲开。`,
    coreMeaning: "大风时先看预警，远离广告牌、树枝、围挡和临时搭建物，少在户外逗留",
    expressionHint: "先点出风大，再把远离高空坠物风险点、少逗留、先看预警说清楚。",
    requiredEvidenceSlots: [
      "风大",
      "远离广告牌、树枝、围挡和临时搭建物",
      "少在户外逗留"
    ],
    optionalExpansionHints: [
      "轻的东西被风吹跑时不要追着去捡，先看脚下和周围。",
      "经过临时搭建物旁边时先快一点通过，不停下来围看。"
    ]
  },
  {
    applicableScenarioIds: ["extreme_weather_general_safety"],
    ruleNamespace: "school_safety.extreme_weather_general_safety.weather",
    ruleSuffix: "thunderstorm_shelter_boundary",
    signalValues: ["thunderstorm"],
    pointId: "extreme_weather_general_safety.context.weather.thunderstorm_shelter_boundary",
    openingPointId: "extreme_weather_general_safety.context.weather.thunderstorm_shelter_boundary.opening_anchor",
    presentationPriority: 80,
    openingLeadExampleBuilder: (regionContext) => `${buildRegionalTodayLead(regionContext, "有雷雨")}，先把该躲开的地方和该收住的动作讲清楚。`,
    coreMeaning: "雷雨时不在大树下、积水边、窗边和开阔地久留，尽快进室内避雨避雷",
    expressionHint: "先把雷雨天气讲出来，再把别待在大树下和开阔地、尽快进室内说清楚。",
    requiredEvidenceSlots: [
      "雷雨",
      "不在大树下、积水边、窗边和开阔地久留",
      "尽快进室内避雨避雷"
    ],
    optionalExpansionHints: [
      "听到雷声别站在屋檐边看雨，先回到结实的室内。",
      "路上遇到雷雨先停一停找安全地方，不硬往前赶。"
    ]
  }
];

function buildContextualOpeningAnchorPoint(definition, regionContext = null) {
  const openingLeadExample = readConditionalDefinitionText(definition, "openingLeadExample", regionContext);
  return compactObject({
    pointId: definition.openingPointId || `${definition.pointId}.opening_anchor`,
    semanticLabel: openingLeadExample,
    coreMeaning: openingLeadExample,
    expressionHint: openingLeadExample,
    requiredEvidenceSlots: [openingLeadExample].filter(Boolean),
    presentationPriority: definition.presentationPriority || 0,
    openingLeadExample,
    sourceAuthority: "pack_policy.contextual_opening_anchor",
    authorityLevel: "pack_policy",
    obligationStrength: "contextual_opening_anchor",
    blockingEligible: false,
    requiresHumanReview: false,
    canAffectPack: true
  });
}

function buildContextualRequiredPoint(definition, regionContext = null) {
  return compactObject({
    pointId: normalizePointText(definition.pointId),
    semanticLabel: readConditionalDefinitionText(definition, "coreMeaning", regionContext),
    coreMeaning: readConditionalDefinitionText(definition, "coreMeaning", regionContext),
    expressionHint: readConditionalDefinitionText(definition, "expressionHint", regionContext),
    requiredEvidenceSlots: buildRequiredEvidenceSlotsFromTexts([
      ...readConditionalDefinitionTextList(definition, "requiredEvidenceSlots", regionContext),
      readConditionalDefinitionText(definition, "coreMeaning", regionContext),
      readConditionalDefinitionText(definition, "expressionHint", regionContext)
    ]),
    presentationPriority: 0,
    sourceAuthority: "pack_policy.conditional_obligation",
    authorityLevel: "pack_policy",
    obligationStrength: "contextual_required",
    blockingEligible: true,
    requiresHumanReview: false,
    canAffectPack: true
  });
}

function buildContextualOptionalExpansionPoints(definition, regionContext = null) {
  const hints = readConditionalDefinitionTextList(definition, "optionalExpansionHints", regionContext);
  return hints.map((text, index) => compactObject({
    pointId: `${definition.pointId}.optional_expansion_${index + 1}`,
    semanticLabel: text,
    coreMeaning: text,
    expressionHint: text,
    sourceAuthority: "pack_policy.contextual_optional_expansion",
    authorityLevel: "pack_policy",
    obligationStrength: "contextual_optional_expansion",
    blockingEligible: false,
    requiresHumanReview: false,
    canAffectPack: true
  }));
}

function buildWeatherConditionalRule(definition, regionContext = null, ruleNamespace = "school_safety.traffic_safety.weather") {
  return {
    ruleId: `${ruleNamespace}.${definition.ruleSuffix}`,
    condition: {
      factType: SCHOOL_SAFETY_V2_CONTEXT_FACT_TYPES.weatherCurrentCondition,
      path: "attributes.signals",
      operator: "intersects",
      values: definition.signalValues
    },
    appendGenerationObligations: {
      requiredCorePoints: [
        buildContextualOpeningAnchorPoint(definition, regionContext),
        buildContextualRequiredPoint(definition, regionContext)
      ],
      optionalSupportPoints: buildContextualOptionalExpansionPoints(definition, regionContext)
    },
    validationRequired: true
  };
}

function buildContextualScenarioWeatherRule(
  definition,
  regionContext = null,
  { includeOpeningAnchor = false } = {}
) {
  const requiredCorePoints = [];
  const openingLeadExample = readConditionalDefinitionText(definition, "openingLeadExample", regionContext);
  if (includeOpeningAnchor && openingLeadExample) {
    requiredCorePoints.push(buildContextualOpeningAnchorPoint(definition, regionContext));
  }
  requiredCorePoints.push(buildContextualRequiredPoint(definition, regionContext));
  return {
    ruleId: `${normalizePointText(definition.ruleNamespace)}.${normalizePointText(definition.ruleSuffix)}`,
    condition: {
      factType: SCHOOL_SAFETY_V2_CONTEXT_FACT_TYPES.weatherCurrentCondition,
      path: "attributes.signals",
      operator: "intersects",
      values: definition.signalValues
    },
    appendGenerationObligations: {
      requiredCorePoints,
      optionalSupportPoints: buildContextualOptionalExpansionPoints(definition, regionContext)
    },
    validationRequired: true
  };
}

function buildTrafficWeatherConditionalRules(regionContext = null, allowedRuleSuffixes = null) {
  if (Array.isArray(allowedRuleSuffixes) && allowedRuleSuffixes.length === 0) {
    return [];
  }
  const allowedSet = Array.isArray(allowedRuleSuffixes)
    ? new Set(allowedRuleSuffixes.map(normalizePointText).filter(Boolean))
    : null;
  return WEATHER_CONDITIONAL_RULE_DEFINITIONS
    .filter((definition) => !allowedSet || allowedSet.has(normalizePointText(definition.ruleSuffix)))
    .map((definition) => buildWeatherConditionalRule(
      definition,
      regionContext,
      "school_safety.traffic_safety.weather"
    ));
}

function buildDismissalWeatherOpeningRules(regionContext = null, allowedRuleSuffixes = null) {
  if (Array.isArray(allowedRuleSuffixes) && allowedRuleSuffixes.length === 0) {
    return [];
  }
  const allowedSet = Array.isArray(allowedRuleSuffixes)
    ? new Set(allowedRuleSuffixes.map(normalizePointText).filter(Boolean))
    : null;
  return DISMISSAL_WEATHER_OPENING_RULE_DEFINITIONS
    .filter((definition) => !allowedSet || allowedSet.has(normalizePointText(definition.ruleSuffix)))
    .map((definition) => buildWeatherConditionalRule(
      definition,
      regionContext,
      "school_safety.dismissal_1m.weather"
    ));
}

function buildPackKindWeatherOpeningRules({
  packKind = "dismissal_1m",
  regionContext = null,
  allowedRuleSuffixes = null
} = {}) {
  if (Array.isArray(allowedRuleSuffixes) && allowedRuleSuffixes.length === 0) {
    return [];
  }
  const allowedSet = Array.isArray(allowedRuleSuffixes)
    ? new Set(allowedRuleSuffixes.map(normalizePointText).filter(Boolean))
    : null;
  return DISMISSAL_WEATHER_OPENING_RULE_DEFINITIONS
    .filter((definition) => !allowedSet || allowedSet.has(normalizePointText(definition.ruleSuffix)))
    .map((definition) => ({
      ruleId: `school_safety.${normalizePointText(packKind)}.weather.${normalizePointText(definition.ruleSuffix)}`,
      condition: {
        factType: SCHOOL_SAFETY_V2_CONTEXT_FACT_TYPES.weatherCurrentCondition,
        path: "attributes.signals",
        operator: "intersects",
        values: definition.signalValues
      },
      appendGenerationObligations: {
        requiredCorePoints: [
          buildContextualOpeningAnchorPoint(definition, regionContext)
        ],
        optionalSupportPoints: []
      },
      validationRequired: true
    }));
}

function readPackKindThemeWeatherRelevanceMap(packKind = null) {
  if (packKind === "dismissal_1m") {
    return DISMISSAL_THEME_WEATHER_RELEVANCE;
  }
  if (isLongformPackKind(packKind)) {
    return GENERAL_PACK_THEME_WEATHER_RELEVANCE;
  }
  return {};
}

function collectPackKindThemeWeatherRelevance(packKind = null, scenarioIds = []) {
  const selectedScenarioIds = normalizeScenarioIdList(scenarioIds);
  const trafficRuleSuffixes = new Set();
  const openingRuleSuffixes = new Set();
  const overlayScenarioIds = new Set(
    THEME_WEATHER_OVERLAY_RULE_DEFINITIONS.flatMap((definition) => normalizeScenarioIdList(definition.applicableScenarioIds || []))
  );
  const relevanceMap = readPackKindThemeWeatherRelevanceMap(packKind);

  for (const scenarioId of selectedScenarioIds) {
    const profile = relevanceMap[scenarioId] || null;
    for (const ruleSuffix of profile?.trafficRuleSuffixes || []) {
      trafficRuleSuffixes.add(normalizePointText(ruleSuffix));
    }
    for (const ruleSuffix of profile?.openingRuleSuffixes || []) {
      openingRuleSuffixes.add(normalizePointText(ruleSuffix));
    }
  }

  for (const openingRuleSuffix of Array.from(openingRuleSuffixes)) {
    const mappedTrafficRuleSuffix = DISMISSAL_OPENING_TO_TRAFFIC_RULE_SUFFIX[openingRuleSuffix];
    if (mappedTrafficRuleSuffix && trafficRuleSuffixes.has(mappedTrafficRuleSuffix)) {
      openingRuleSuffixes.delete(openingRuleSuffix);
    }
  }

  return {
    trafficRuleSuffixes: Array.from(trafficRuleSuffixes),
    openingRuleSuffixes: Array.from(openingRuleSuffixes),
    hasWeatherRelevance: trafficRuleSuffixes.size > 0
      || openingRuleSuffixes.size > 0
      || selectedScenarioIds.some((scenarioId) => overlayScenarioIds.has(scenarioId))
  };
}

function stripRedundantTrafficWeatherRuleSuffixesForOverlay(ruleSuffixes = [], scenarioIds = []) {
  const normalizedScenarioIds = normalizeScenarioIdList(scenarioIds);
  if (!normalizedScenarioIds.includes("extreme_weather_general_safety")) {
    return Array.isArray(ruleSuffixes) ? ruleSuffixes.slice() : [];
  }

  const canonicalOverlaySignals = new Set(
    THEME_WEATHER_OVERLAY_RULE_DEFINITIONS
      .filter((definition) => {
        const applicableScenarioIds = normalizeScenarioIdList(definition.applicableScenarioIds || []);
        return applicableScenarioIds.includes("extreme_weather_general_safety")
          && applicableScenarioIds.some((scenarioId) => normalizedScenarioIds.includes(scenarioId));
      })
      .flatMap((definition) => Array.isArray(definition.signalValues) ? definition.signalValues : [])
      .map((value) => normalizePointText(value))
      .filter(Boolean)
  );
  if (canonicalOverlaySignals.size === 0) {
    return Array.isArray(ruleSuffixes) ? ruleSuffixes.slice() : [];
  }

  return (Array.isArray(ruleSuffixes) ? ruleSuffixes : []).filter((ruleSuffix) => {
    const normalizedRuleSuffix = normalizePointText(ruleSuffix);
    const trafficDefinition = WEATHER_CONDITIONAL_RULE_DEFINITIONS.find(
      (definition) => normalizePointText(definition.ruleSuffix) === normalizedRuleSuffix
    );
    if (!trafficDefinition) {
      return true;
    }
    const signalValues = Array.isArray(trafficDefinition.signalValues)
      ? trafficDefinition.signalValues.map((value) => normalizePointText(value)).filter(Boolean)
      : [];
    return !signalValues.some((signalValue) => canonicalOverlaySignals.has(signalValue));
  });
}

function buildPackKindThemeWeatherOverlayRules({
  scenarioIds = [],
  regionContext = null,
  includeOpeningAnchor = false
} = {}) {
  const selectedScenarioIds = normalizeScenarioIdList(scenarioIds);
  return THEME_WEATHER_OVERLAY_RULE_DEFINITIONS
    .filter((definition) => {
      const applicableScenarioIds = normalizeScenarioIdList(definition.applicableScenarioIds || []);
      return applicableScenarioIds.some((scenarioId) => selectedScenarioIds.includes(scenarioId));
    })
    .map((definition) => buildContextualScenarioWeatherRule(definition, regionContext, { includeOpeningAnchor }));
}

const CITY_CONTEXT_CONDITIONAL_RULE_DEFINITIONS = [
  {
    ruleSuffix: "peak_traffic_route_attention",
    signalValues: ["city_peak_traffic_congestion"],
    pointId: "traffic_safety.context.city.peak_traffic_route_attention",
    openingPointId: "traffic_safety.context.city.peak_traffic_route_attention.opening_anchor",
    presentationPriority: 80,
    openingLeadExample: "今天本市早高峰车多。",
    coreMeaning: "车多的时候，过路口或经过车辆旁边多观察、慢一点",
    expressionHint: "让人听出来今天车多就够了；正文至少自然带到过路口或经过车辆旁边多观察、慢一点，不必再把每种风险都列成清单。",
    requiredEvidenceSlots: [
      "本市车流较大",
      "过路口或经过车辆旁边",
      "多观察、慢一点"
    ],
    optionalExpansionHints: [
      "人车都多的时候别急着抢前面，先看清再动。",
      "经过拐弯或进出车口的地方，可以自然提醒多留一眼。",
      "跟同伴一起走时别并排挤着往前冲。"
    ]
  },
  {
    ruleSuffix: "e_bike_density_route_attention",
    signalValues: ["high_e_bike_density"],
    pointId: "traffic_safety.context.city.e_bike_density_route_attention",
    openingPointId: "traffic_safety.context.city.e_bike_density_route_attention.opening_anchor",
    presentationPriority: 80,
    openingLeadExample: "今天路上电动车多。",
    coreMeaning: "经过路口或车辆旁边时离电动车远一点，别突然靠近",
    expressionHint: "让人听出来今天路上电动车多就够了；正文至少自然带到离电动车远一点、别突然靠近，不必把位置串成很长的动作列表。",
    requiredEvidenceSlots: [
      "本市电动车通行较多",
      "经过路口或车辆旁边",
      "离电动车远一点，别突然靠近"
    ],
    optionalExpansionHints: [
      "别从停着的车旁边突然钻出去，先看看有没有车过来。",
      "听到车铃或看到车转过来时，先让一让再走。",
      "非机动车道旁边别边走边玩，注意车会突然过来。"
    ]
  },
  {
    ruleSuffix: "waterfront_route_attention",
    signalValues: ["waterfront_route_sections"],
    pointId: "traffic_safety.context.city.waterfront_route_attention",
    openingPointId: "traffic_safety.context.city.waterfront_route_attention.opening_anchor",
    presentationPriority: 70,
    openingLeadExample: "今天有些路段靠近水边。",
    coreMeaning: "经过临水路段时靠内侧走，不在水边追跑",
    expressionHint: "让人听出来今天可能会经过临水路段就够了；正文至少自然带到靠内侧走、不在水边追跑，不必把路段类型铺得很满。",
    requiredEvidenceSlots: [
      "存在临水路段",
      "经过临水路段",
      "靠内侧走，不在水边追跑"
    ],
    optionalExpansionHints: [
      "桥边、河渠边和水边护栏旁边别停下来玩。",
      "路窄的时候先把队伍走整齐，别互相推挤。",
      "看到湿滑地面时可以自然补一句脚下慢一点。"
    ]
  },
  {
    ruleSuffix: "roadwork_or_control_route_attention",
    signalValues: ["city_roadwork_or_temporary_control"],
    pointId: "traffic_safety.context.city.roadwork_or_control_route_attention",
    openingPointId: "traffic_safety.context.city.roadwork_or_control_route_attention.opening_anchor",
    presentationPriority: 70,
    openingLeadExample: "今天有些路段在施工或临时管控。",
    coreMeaning: "经过施工或管控路段时跟着引导走，别往围挡和车多的地方挤",
    expressionHint: "让人听出来今天有施工或管控路段就够了；正文至少自然带到跟着引导走、别往围挡和车多的地方挤，不必展开成正式通知。",
    requiredEvidenceSlots: [
      "道路施工、围挡或临时管控",
      "经过相关路段",
      "跟着引导走，别往围挡和车多的地方挤"
    ],
    optionalExpansionHints: [
      "看到临时指示牌时先按指引走，不自己抄近路。",
      "围挡边和车流挤在一起的地方别停下来张望。",
      "人多的时候先跟住队伍，别自己乱穿。"
    ]
  }
];

function buildCityContextConditionalRule(definition) {
  return {
    ruleId: `school_safety.traffic_safety.city.${definition.ruleSuffix}`,
    condition: {
      factType: SCHOOL_SAFETY_V2_CONTEXT_FACT_TYPES.cityContextProfile,
      path: "attributes.signals",
      operator: "intersects",
      values: definition.signalValues
    },
    appendGenerationObligations: {
      requiredCorePoints: [
        buildContextualOpeningAnchorPoint(definition),
        {
          pointId: definition.pointId,
          semanticLabel: definition.coreMeaning,
          coreMeaning: definition.coreMeaning,
          expressionHint: definition.expressionHint,
          requiredEvidenceSlots: buildRequiredEvidenceSlotsFromTexts([
            ...(Array.isArray(definition.requiredEvidenceSlots) ? definition.requiredEvidenceSlots : []),
            definition.coreMeaning,
            definition.expressionHint
          ]),
          presentationPriority: 0,
          sourceAuthority: "pack_policy.conditional_obligation",
          authorityLevel: "pack_policy",
          obligationStrength: "contextual_required",
          blockingEligible: true,
          requiresHumanReview: false,
          canAffectPack: true
        }
      ],
      optionalSupportPoints: buildContextualOptionalExpansionPoints(definition)
    },
    validationRequired: true
  };
}

function buildCityContextConditionalRules() {
  return CITY_CONTEXT_CONDITIONAL_RULE_DEFINITIONS.map(buildCityContextConditionalRule);
}

function buildTrafficSafetyConditionalObligationPolicy({ sourceSetId, contextFactMode, regionContext = null }) {
  if (contextFactMode === "none") {
    return null;
  }

  const rules = [
    ...buildTrafficWeatherConditionalRules(regionContext)
  ];

  return {
    source: "pack_policy",
    schemaVersion: "tad_os_conditional_obligation_policy_v1",
    policyId: "pack.school_safety.v2.conditional_obligations.traffic_safety.context_facts",
    sourceSetId,
    version: PACK_VERSION,
    missingFactFailureMode: contextFactMode === "required"
      ? "block_prepare"
      : "ignore_missing_fact",
    rules
  };
}

function buildPackKindConditionalObligationPolicy({
  sourceSetId,
  packKind = null,
  scenarioIds = [],
  contextFactMode,
  regionContext = null
}) {
  if (contextFactMode === "none") {
    return null;
  }

  const normalizedScenarioIds = normalizeScenarioIdList(scenarioIds);
  const weatherRelevance = collectPackKindThemeWeatherRelevance(packKind, normalizedScenarioIds);
  const filteredTrafficRuleSuffixes = stripRedundantTrafficWeatherRuleSuffixesForOverlay(
    weatherRelevance.trafficRuleSuffixes,
    normalizedScenarioIds
  );
  const rules = [
    ...buildTrafficWeatherConditionalRules(regionContext, filteredTrafficRuleSuffixes),
    ...(weatherRelevance.openingRuleSuffixes.length > 0
      ? buildPackKindWeatherOpeningRules({
        packKind,
        regionContext,
        allowedRuleSuffixes: weatherRelevance.openingRuleSuffixes
      })
      : []),
    ...buildPackKindThemeWeatherOverlayRules({
      scenarioIds: normalizedScenarioIds,
      regionContext,
      includeOpeningAnchor: !isDismissalPackKind(packKind)
    })
  ];

  if (rules.length === 0) {
    return null;
  }

  return {
    source: "pack_policy",
    schemaVersion: "tad_os_conditional_obligation_policy_v1",
    policyId: `pack.school_safety.v2.conditional_obligations.${normalizePointText(packKind)}.context_facts`,
    sourceSetId,
    version: PACK_VERSION,
    missingFactFailureMode: contextFactMode === "required"
      ? "block_prepare"
      : "ignore_missing_fact",
    rules
  };
}

function buildContextFactContracts({
  scenarioId,
  scenarioIds = null,
  sourceSetId,
  contextFactMode,
  packKind = null,
  regionContext = null
}) {
  const normalizedScenarioIds = normalizeScenarioIdList(
    Array.isArray(scenarioIds) && scenarioIds.length > 0 ? scenarioIds : [scenarioId]
  );
  const supportsPackWeatherPolicy = supportsPackKindWeatherPolicy(packKind);
  const packWeatherRelevance = supportsPackWeatherPolicy
    ? collectPackKindThemeWeatherRelevance(packKind, normalizedScenarioIds)
    : { hasWeatherRelevance: false };
  const usesPackWeatherPolicy = supportsPackWeatherPolicy && packWeatherRelevance.hasWeatherRelevance;
  const usesTrafficWeatherPolicy = !supportsPackWeatherPolicy && normalizedScenarioIds.includes("traffic_safety");

  if (!usesPackWeatherPolicy && !usesTrafficWeatherPolicy) {
    return {
      factRequirements: null,
      conditionalObligationPolicy: null
    };
  }

  if (usesPackWeatherPolicy) {
    return {
      factRequirements: buildWeatherFactRequirements({
        sourceSetId,
        contextFactMode,
        policyScope: packKind
      }),
      conditionalObligationPolicy: buildPackKindConditionalObligationPolicy({
        sourceSetId,
        packKind,
        scenarioIds: normalizedScenarioIds,
        contextFactMode,
        regionContext
      })
    };
  }

  return {
    factRequirements: buildTrafficSafetyFactRequirements({
      sourceSetId,
      contextFactMode
    }),
    conditionalObligationPolicy: buildTrafficSafetyConditionalObligationPolicy({
      sourceSetId,
      contextFactMode,
      regionContext
    })
  };
}

function readValueAtPath(source = null, path = "") {
  if (!isPlainObject(source) || !normalizePointText(path)) {
    return undefined;
  }
  return normalizePointText(path)
    .split(".")
    .reduce((current, key) => (current == null ? undefined : current[key]), source);
}

function matchesConditionalRuleFact(rule = {}, fact = {}) {
  const condition = isPlainObject(rule.condition) ? rule.condition : {};
  const factType = normalizePointText(condition.factType);
  if (!factType || normalizePointText(fact.factType) !== factType) {
    return false;
  }

  const actualValue = readValueAtPath(fact, normalizePointText(condition.path));
  const expectedValues = Array.isArray(condition.values)
    ? condition.values.map(normalizePointText).filter(Boolean)
    : [];
  const operator = normalizePointText(condition.operator);

  if (operator === "intersects") {
    const actualValues = Array.isArray(actualValue)
      ? actualValue.map(normalizePointText).filter(Boolean)
      : [];
    return actualValues.some((value) => expectedValues.includes(value));
  }
  if (operator === "equals") {
    return normalizePointText(actualValue) === normalizePointText(expectedValues[0]);
  }
  if (operator === "contains") {
    return Array.isArray(actualValue)
      ? actualValue.map(normalizePointText).includes(normalizePointText(expectedValues[0]))
      : normalizePointText(actualValue).includes(normalizePointText(expectedValues[0]));
  }

  return false;
}

function collectMatchedConditionalOpeningPriorityPoints({
  factAdmissionSnapshot = null,
  conditionalObligationPolicy = null
} = {}) {
  const admittedFacts = normalizeFactArray(factAdmissionSnapshot?.admittedFacts)
    .filter((fact) => isFactActiveForGeneration(fact) === true);
  const rules = Array.isArray(conditionalObligationPolicy?.rules)
    ? conditionalObligationPolicy.rules
    : [];

  const matchedPoints = [];
  for (const rule of rules) {
    const matched = admittedFacts.some((fact) => matchesConditionalRuleFact(rule, fact));
    if (!matched) {
      continue;
    }

    const requiredPoints = Array.isArray(rule.appendGenerationObligations?.requiredCorePoints)
      ? rule.appendGenerationObligations.requiredCorePoints
      : [];
    for (const point of requiredPoints) {
      const presentationPriority = Number(point?.presentationPriority || 0);
      if (!Number.isFinite(presentationPriority) || presentationPriority <= 0) {
        continue;
      }
      matchedPoints.push(compactObject({
        ...cloneJson(point),
        openingLeadExample: normalizePointText(point?.openingLeadExample) || buildOpeningPriorityLeadExample(point)
      }));
    }
  }

  return dedupePointsById(matchedPoints);
}

function applyOpeningPriorityHints(generationObligations = null, openingPriorityPoints = []) {
  if (!generationObligations) {
    return generationObligations;
  }

  const mergedOpeningPriority = dedupePointsById([
    ...(Array.isArray(generationObligations.openingPriorityRequired)
      ? generationObligations.openingPriorityRequired
      : []),
    ...(Array.isArray(openingPriorityPoints) ? openingPriorityPoints : [])
  ]);

  if (mergedOpeningPriority.length === 0) {
    return generationObligations;
  }

  return {
    ...generationObligations,
    openingPriorityRequired: mergedOpeningPriority
  };
}

function stripBraceText(value) {
  const text = normalizePointText(value);
  return text.startsWith("{") && text.endsWith("}") ? text.slice(1, -1) : text;
}

function buildDiscouragedRepeatedTitleReference(titleLabels = []) {
  const cleanLabels = uniqueTextList(titleLabels);
  if (cleanLabels.length === 0) {
    return "安全提醒";
  }
  if (cleanLabels.length > 2) {
    return "本周重点安全提醒";
  }
  const joined = cleanLabels.join("与");
  return cleanLabels.every((label) => label.includes("安全"))
    ? `${joined}提醒`
    : `${joined}安全提醒`;
}

function resolveScenarioTitlePolicy(scenarioId, scenario = null) {
  const titlePolicy = SCHOOL_SAFETY_V2_SCENARIO_TITLE_POLICIES[scenarioId] || {};
  const fallbackLabel = normalizePointText(scenario?.label || scenario?.displayName || scenarioId);
  const shortLabel = normalizePointText(titlePolicy.shortLabel) || fallbackLabel || "安全";
  const titleExample = normalizePointText(titlePolicy.titleExample) || `{把${shortLabel}先记住}`;
  const titleExamples = Array.isArray(titlePolicy.titleExamples)
    ? titlePolicy.titleExamples.map(normalizePointText).filter(Boolean)
    : [];
  const titleCueTokens = Array.isArray(titlePolicy.titleCueTokens)
    ? titlePolicy.titleCueTokens.map(normalizePointText).filter(Boolean)
    : [];
  return {
    shortLabel,
    titleExample,
    titleExamples,
    titleCueTokens
  };
}

function resolveScenarioPromptLabel(scenario = null, packKind = null) {
  const fallbackLabel = normalizePointText(scenario?.label || scenario?.displayName || scenario?.scenarioId);
  if (isLongformPackKind(packKind)) {
    return normalizePointText(
      resolveScenarioTitlePolicy(normalizePointText(scenario?.scenarioId), scenario)?.shortLabel
    ) || fallbackLabel;
  }
  return fallbackLabel;
}

function pickTitleCueLeadToken(titlePolicy = {}) {
  const cueTokens = uniqueTextList(
    Array.isArray(titlePolicy?.titleCueTokens)
      ? titlePolicy.titleCueTokens
      : []
  );
  return cueTokens.find((token) => token.length >= 2) || cueTokens[0] || "";
}

function normalizeCombinedTitleCueTokens(cueTokens = [], packKind = null) {
  return compactOverlappingTitleParts(
    cueTokens.map((token) => {
      const normalized = normalizePointText(token);
      if (!normalized) {
        return "";
      }
      if (packKind === "holiday_30m") {
        return normalized.replace(/^假期/u, "").trim() || normalized;
      }
      return normalized;
    })
  );
}

function buildCombinedTitleLeadPhrase(titlePolicy = {}, packKind = null) {
  const shortLabel = normalizePointText(titlePolicy?.shortLabel);
  const leadCue = pickTitleCueLeadToken(titlePolicy);
  if (packKind === "holiday_30m") {
    if (shortLabel.includes("假期出行")) {
      return "出门路上";
    }
    if (shortLabel.includes("防溺水")) {
      return "水边活动";
    }
    if (shortLabel.includes("消防")) {
      return "用火用电";
    }
    if (shortLabel.includes("居家")) {
      return "独自在家";
    }
  }
  if (packKind === "weekly_5m") {
    if (shortLabel.includes("居家")) {
      return "在家时";
    }
    if (shortLabel.includes("交通")) {
      return "路上";
    }
    if (shortLabel.includes("防溺水")) {
      return "水边";
    }
    if (shortLabel.includes("消防")) {
      return "火和电";
    }
  }
  return leadCue || shortLabel;
}

function buildCombinedTitleExamples({
  titleLabels = [],
  cueTokens = [],
  packKind = null,
  titlePolicies = []
} = {}) {
  const cleanLabels = uniqueTextList(titleLabels);
  const cleanCueTokens = normalizeCombinedTitleCueTokens(cueTokens, packKind);
  const leadPhrases = compactOverlappingTitleParts(
    (Array.isArray(titlePolicies) ? titlePolicies : [])
      .map((policy) => buildCombinedTitleLeadPhrase(policy, packKind))
      .filter(Boolean)
  );
  const cueText = cleanCueTokens.slice(0, 3).join("、");
  const joinedCueText = cleanCueTokens.slice(0, 2).join("和");
  const leadText = leadPhrases.slice(0, 3).join("、");
  const joinedLeadText = leadPhrases.slice(0, 2).join("和");
  if (cleanLabels.length <= 1) {
    return [];
  }
  if (packKind === "holiday_30m") {
    if (cleanLabels.length > 2) {
      return uniqueTextList([
        leadText ? `{假期前，先把${leadText}这些风险看清}` : null,
        cueText ? `{假期里，${cueText}这些风险一个都别放松}` : null,
        "{假期一近，先把高风险点看清}",
        "{平安过假期，先把最容易出事的地方看清}"
      ]);
    }
    return uniqueTextList([
      joinedLeadText ? `{假期里，先把${joinedLeadText}这两类风险看清}` : null,
      leadText ? `{先把${leadText}这几类风险看清}` : null,
      joinedCueText ? `{假期里，${joinedCueText}都别大意}` : null,
      cueText ? `{把${cueText}这几类风险先看清}` : null,
      "{平安过假期，先把最容易出事的地方看清}",
      "{假期一近，这几类风险都别松手}"
    ]);
  }
  if (cleanLabels.length > 2) {
    return uniqueTextList([
      cueText ? `{这周先把${cueText}这几类风险看清}` : null,
      leadText ? `{这周先把${leadText}这些风险看清}` : null,
      "{本周先把高频风险看清}",
      "{这周先把最容易出事的地方看清}"
    ]);
  }
  return uniqueTextList([
    joinedCueText ? `{这周里，${joinedCueText}都别大意}` : null,
    cueText ? `{把${cueText}这几类风险先看清}` : null,
    leadText ? `{先把${leadText}这两类风险讲清楚}` : null,
    "{本周重点，先把最容易出事的地方看清}"
  ]);
}

function buildTitleQualityPolicy({
  packKind = null,
  titleExamples = [],
  combinedShortLabels = [],
  resolvedTitleExample = "",
  titleCueTokens = []
} = {}) {
  const preferredExamples = uniqueTextList(
    [resolvedTitleExample, ...titleExamples]
      .map(normalizePointText)
      .filter(Boolean)
  ).slice(0, 5);
  const normalizedLabels = uniqueTextList(combinedShortLabels.map(normalizePointText).filter(Boolean));
  const disallowedInnerExactPhrases = uniqueTextList([
    "安全提醒",
    "安全重点",
    packKind === "holiday_30m" ? "假前安全提醒" : null,
    packKind === "holiday_30m" ? "假期安全提醒" : null,
    packKind === "holiday_30m" ? "假前专题提醒" : null,
    packKind === "holiday_30m" ? "假前几个提醒" : null,
    packKind === "weekly_5m" ? "本周安全重点" : null,
    packKind === "weekly_5m" ? "这周安全重点" : null,
    packKind === "weekly_5m" ? "本周安全提醒" : null,
    packKind === "weekly_5m" ? "周五安全提醒" : null,
    packKind === "weekly_5m" ? "这几条安全提醒" : null,
    ...normalizedLabels.flatMap((label) => {
      const variants = [`${label}提醒`];
      if (!label.includes("安全")) {
        variants.push(`${label}安全提醒`);
      }
      return variants;
    })
  ]);

  return compactObject({
    required: true,
    minInnerLength: packKind === "holiday_30m" ? 6 : 5,
    requireCueToken: packKind === "weekly_5m" || packKind === "holiday_30m",
    minCueTokenMatches: packKind === "weekly_5m" || packKind === "holiday_30m"
      ? (normalizedLabels.length > 1 ? 2 : 1)
      : null,
    cueTokens: uniqueTextList(titleCueTokens.map(normalizePointText).filter(Boolean)).slice(0, 10),
    disallowedTitles: disallowedInnerExactPhrases.map((item) => `{${item}}`),
    disallowedInnerExactPhrases,
    disallowedInnerSuffixes: packKind === "holiday_30m"
      ? [
          "提醒",
          "提示",
          "安全提醒",
          "安全提示",
          "要点提醒",
          "重点提醒",
          "专题提醒",
          "动作要求提醒"
        ]
      : [
          "提醒",
          "提示",
          "安全提醒",
          "专题提醒",
          "重点提醒",
          "小提醒"
        ],
    repairTrimSuffixes: [
      "动作要求提醒",
      "专题提醒",
      "安全提醒",
      "安全提示",
      "要点提醒",
      "重点提醒",
      "小提醒",
      "提醒",
      "提示"
    ],
    disallowedInnerKeywordSets: packKind === "holiday_30m"
      ? [
          ["安全事项", "范围"],
          ["安全要点", "范围"],
          ["安全重点", "范围"],
          ["休闲时间", "安全"]
        ]
      : null,
    disallowedInnerPatterns: packKind === "holiday_30m"
      ? [
          "^假前安全提醒([，,:：、].+)?$",
          "^假期前.*安全提醒$",
          "^假期前[^，,。；;：:·、]{0,3}安全专题提醒$",
          "^假期[^，,。；;：:·、]{0,3}安全专题提醒$",
          "^.*守好.*安全底线.*$",
          "^.*筑牢.*防线.*$",
          "^.*(风险范围|安全范围|防线).*$",
          "^.*几(处|道)安全范围.*$",
          "^.*(动作要求|安全要求)提醒$",
          "^.*(几处|几道|三处|三道|两处|两道|几个).*(风险|关|安全).*$",
          "^.*(核心)?安全风险.*$",
          "^.*风险关.*$",
          "^.*(三条|四条|几条|几个|几道)(线|步骤|要求|提醒).*$",
          "^(各类|这些|几类|几个|几条)[^，,。；;：:·、]{0,8}(安全)?(事项|要点|重点|要求).*$",
          "^(安全事项|安全要点|安全重点).*$"
        ]
      : [
          "^周五安全提醒([，,:：、].+)?$",
          "^本周安全提醒([，,:：、].+)?$",
          "^本周安全重点([，,:：、].+)?$",
          "^.*守好.*安全底线.*$",
          "^.*筑牢.*防线.*$",
          "^.*(风险范围|安全范围|防线).*$",
          "^.*几(处|道)安全范围.*$",
          "^.*(动作要求|安全要求)提醒$",
          "^.*(几处|几道|三处|三道|两处|两道|几个).*(风险|关|安全).*$",
          "^.*(核心)?安全风险.*$",
          "^.*风险关.*$",
          "^(周五|本周|这周)[^，,。；;：:·、]{0,8}安全提醒.*$",
          "^(周五|本周|这周)[^，,。；;：:·、]{0,10}(安全|[^，,。；;：:·、]{0,8}安全)$",
          "^这几条安全提醒.*$",
          "^(周五|本周|这周)[^，,。；;：:·、]{0,12}(小)?提醒$",
          "^.+小提醒$"
        ],
    preferredExamples,
    repairHint: packKind === "holiday_30m"
      ? "标题要改成更具体、有专题感的一句，不要只写“假前安全提醒”这类空标题，也不要写成“几处风险”“风险关”“守好安全底线”“筑牢防线”这种口号题。"
      : "标题要改成更具体、带重点的一句，不要只写“本周安全重点”“安全提醒”这类空标题，也不要写成“几处风险”“风险关”“守好安全底线”“筑牢防线”这种口号题。"
  });
}

function readProjectedMultiThemePolicy(assets, packKind) {
  const projection = assets?.coreRulePack?.derivedRuntimePolicyProjections?.generationPlanPolicy;
  const policy = projection?.multiThemeEntryPolicyByPackKind?.[packKind];
  return policy && typeof policy === "object" && !Array.isArray(policy)
    ? cloneJson(policy)
    : null;
}

function readProjectedDefaultThemeCount(assets, packKind) {
  const projection = assets?.coreRulePack?.derivedRuntimePolicyProjections?.generationPlanPolicy;
  const rawValue = Number(projection?.defaultThemeCountByPackKind?.[packKind]);
  return Number.isFinite(rawValue) && rawValue > 0 ? rawValue : 1;
}

function readProjectedContentLengthStepPerExtraTheme(assets) {
  const projection = assets?.coreRulePack?.derivedRuntimePolicyProjections?.generationPlanPolicy;
  const rawValue = Number(projection?.contentLengthStepPerExtraTheme);
  return Number.isFinite(rawValue) && rawValue > 0 ? rawValue : 0;
}

function buildPackSectionLabelPolicy({
  packKind,
  resolvedScenarios = [],
  defaultThemeCount = 1
} = {}) {
  const segmentationPolicy = getSchoolPackKindRuntimeProfile(packKind)?.promptSkeleton?.segmentation || {};
  if (segmentationPolicy.bracketLineStandalone !== true) {
    return null;
  }

  const scenarioCount = Array.isArray(resolvedScenarios) ? resolvedScenarios.length : 0;
  if (!isDismissalPackKind(packKind) && scenarioCount <= 1) {
    return null;
  }
  const isMultiTheme = isDismissalPackKind(packKind)
    ? scenarioCount > Number(defaultThemeCount || 1)
    : scenarioCount > 1;

  return compactObject({
    required: true,
    labelWrapper: {
      left: "【",
      right: "】",
      maxInnerLength: 24
    },
    mode: isDismissalPackKind(packKind) && !isMultiTheme
      ? "action_bracket_line"
      : "theme_bracket_line",
    minLabelCount: isMultiTheme ? scenarioCount : 1,
    lineStandaloneRequired: true,
    expectedLabels: resolvedScenarios
      .map((scenario) => resolveScenarioTitlePolicy(scenario.scenarioId, scenario).shortLabel)
      .filter(Boolean),
    inlineLabelRepairHint: "如果使用【】提示，每个【】要单独起一行，下一行再接说明。",
    repairHint: isMultiTheme
      ? "多主题内容必须给每个主题单独起一个【主题】段首提示，一个主题讲完再讲下一个。"
      : "正文必须至少有一个单独起行的【】小提醒，并在下一行接这段说明。"
  });
}

function buildOutputContract(assets, packKind, scenarios = [], options = {}) {
  const packKindContract = assets.coreRulePack.packKinds?.[packKind] || {};
  const budget = packKindContract.lengthBudget?.authoritativeBudget || {};
  const resolvedScenarios = Array.isArray(scenarios) ? scenarios.filter(Boolean) : [];
  const multiThemePolicy = readProjectedMultiThemePolicy(assets, packKind);
  const defaultThemeCount = readProjectedDefaultThemeCount(assets, packKind);
  const resolvedActionPointCount = Number(options?.resolvedActionPointCount || 0);
  const hasResolvedActionPointCount = Number.isFinite(resolvedActionPointCount) && resolvedActionPointCount > 0;
  const holidayUsesActionPointBudget = packKind === "holiday_30m" && hasResolvedActionPointCount;
  const extraThemeCount = Math.max(0, resolvedScenarios.length - defaultThemeCount);
  const extraBudgetUnitCount = holidayUsesActionPointBudget
    ? Math.max(0, resolvedActionPointCount - defaultThemeCount)
    : extraThemeCount;
  const isDismissalMultiTheme = isDismissalPackKind(packKind) && resolvedScenarios.length > defaultThemeCount;
  const projectedContentLengthStep = readProjectedContentLengthStepPerExtraTheme(assets);
  const targetWordCount = Number(budget.targetWordCount);
  const tolerancePercent = Number(budget.tolerancePercent || 0);
  const hardCeiling = Number(budget.hardCeiling || 0);
  const adjustedTargetWordCount = Number.isFinite(targetWordCount)
    ? targetWordCount + (
      isDismissalMultiTheme
        ? extraThemeCount * 20
        : extraBudgetUnitCount * projectedContentLengthStep
    )
    : null;
  const adjustedHardCeiling = hardCeiling > 0
    ? hardCeiling + (
      isDismissalMultiTheme
        ? extraThemeCount * 60
        : extraBudgetUnitCount * projectedContentLengthStep
    )
    : 0;
  const rangeMin = Number.isFinite(adjustedTargetWordCount)
    ? Math.max(1, Math.round(adjustedTargetWordCount * (1 - tolerancePercent / 100)))
    : null;
  const rangeMax = adjustedHardCeiling > 0
    ? adjustedHardCeiling
    : (Number.isFinite(adjustedTargetWordCount)
      ? Math.round(adjustedTargetWordCount * (1 + tolerancePercent / 100))
      : null);

  const scenarioTitlePolicies = resolvedScenarios.map((scenario) => resolveScenarioTitlePolicy(
    scenario.scenarioId,
    scenario
  ));
  const baseTitleExample = normalizePointText(scenarioTitlePolicies[0]?.titleExample) || "{把安全放在前面}";
  const combinedShortLabels = scenarioTitlePolicies.map((policy) => policy.shortLabel).filter(Boolean);
  const titleCueTokens = combinedShortLabels.length > 1
    ? normalizeCombinedTitleCueTokens(
      scenarioTitlePolicies.map((policy) => pickTitleCueLeadToken(policy)).filter(Boolean),
      packKind
    )
    : uniqueTextList(
      scenarioTitlePolicies.flatMap((policy) => policy.titleCueTokens || [])
    );
  const titleExamples = uniqueTextList(
    combinedShortLabels.length > 1
      ? buildCombinedTitleExamples({
        titleLabels: combinedShortLabels,
        cueTokens: titleCueTokens,
        packKind,
        titlePolicies: scenarioTitlePolicies
      })
      : scenarioTitlePolicies.flatMap((policy) => policy.titleExamples || [])
  );
  const resolvedTitleExample = titleExamples[0]
    || (combinedShortLabels.length > 1
      ? `{${combinedShortLabels.join("和")}都要注意}`
      : baseTitleExample);
  const titleFieldExample = normalizePointText(resolvedTitleExample) || "{把安全放在前面}";
  const titleInstructionTail = packKind === "holiday_30m"
    ? "标题自己重写成一句题眼；只把例句当语气参考，不要直接套用现成句子，也不要写成栏目名、清单名或提醒名。"
    : "标题自己重写成一句点题的话；只把例句当语气参考，不要直接套用现成句子，也不要写成栏目名或提醒名。";
  const multiThemeTitleInstruction = combinedShortLabels.length > 1
    ? (
      isDismissalMultiTheme
        ? "这次是多主题提醒，每个主题单独起一段，段与段之间空一行。"
        : "这次是多主题提醒，标题要概括整组主题，不要缩成单一主题标题。"
    )
    : null;
  const multiThemeTitleBoundaryInstruction = combinedShortLabels.length > 1
    ? `标题只能概括已选主题：${combinedShortLabels.join("、")}；不要额外带入未选主题词，也不要自己补“居家”“在家”“网络”“心理”这类没被选中的主题或空间词。`
    : null;

  return compactObject({
    titleWrapperPolicy: {
      required: true,
      left: "{",
      right: "}",
      label: "school_safety_brace_title",
      repairHint: "标题必须单独一行并使用半角 { 和 } 包住。"
    },
    titleExample: resolvedTitleExample,
    titleExamples,
    titleQualityPolicy: buildTitleQualityPolicy({
      packKind,
      titleExamples,
      combinedShortLabels,
      resolvedTitleExample,
      titleCueTokens
    }),
    titleInstruction: [
      "标题直接写在 title 字段里，格式必须是 {标题}；只接受半角 { 和 } 这两个字符。",
      `body 只放正文，不要把花括号标题继续留在正文第一行，也不要把整个 JSON 对象或字段名塞进 body；例如 title 可以直接写成 \"${titleFieldExample}\"。`,
      "标题要直接点出这次主题，不要出现“安全安全提醒”这类重复字样。",
      packKind === "holiday_30m"
        ? "标题要像专题题眼，直接扣住这次最该先讲清的风险或动作；多主题时优先带出 1 到 2 个具体场景词，比如独自在家、用火用电、路上、天气，不写成总括栏目名，也不要缩成“几处风险”“风险关”“安全风险”这类抽象概括。"
        : (packKind === "weekly_5m"
          ? "标题要像老师先点本周重点；多主题时优先带出 2 个具体场景词，比如路上、相处、用电、活动、在家、水边，不写成“周五小提醒”“本周小提醒”“几处风险”“安全风险”这类栏目名或空概括。"
          : null),
      packKind === "holiday_30m"
        ? "假前专题标题不要写成“七条提醒”“几个要点”“专题活动通知”这类清单题或说明题口气。"
        : null,
      multiThemeTitleInstruction,
      multiThemeTitleBoundaryInstruction,
      titleInstructionTail
    ].filter(Boolean).join(" "),
    targetLengthRange: rangeMin && rangeMax ? [rangeMin, rangeMax] : null,
    paragraphPolicy: (() => {
      const minParagraphs = rangeMax >= 800 ? 3 : (rangeMax >= 400 ? 2 : null);
      return minParagraphs
        ? {
            minParagraphs,
            singleThemeMinParagraphs: minParagraphs,
            repairHint: minParagraphs >= 3
              ? "单主题长文至少拆出开场、重点、收束这些自然段，不要把整篇压成一整段。"
              : "单主题内容至少拆成两个自然段，不要把整篇压成一整段。"
          }
        : null;
    })(),
    maxActionPointCount: (() => {
      if (holidayUsesActionPointBudget) {
        return Math.max(defaultThemeCount, resolvedActionPointCount);
      }
      const hardMax = Number(packKindContract.tagCountSemantics?.coreActionPointHardMax || 0);
      if (Number.isFinite(hardMax) && hardMax > 0) {
        if (isDismissalPackKind(packKind)) {
          return isDismissalMultiTheme ? resolvedScenarios.length : hardMax;
        }
        return Math.max(hardMax, resolvedScenarios.length || 0);
      }
      return resolvedScenarios.length > 0 ? Math.max(defaultThemeCount, resolvedScenarios.length) : null;
    })(),
    sectionLabelPolicy: buildPackSectionLabelPolicy({
      packKind,
      resolvedScenarios,
      defaultThemeCount
    }),
    structureModules: packKindContract.structureContract?.requiredModules || null,
    multiThemePolicy: resolvedScenarios.length > 1
      ? compactObject({
          mode: multiThemePolicy?.multiThemeDisplayMode
            || getSchoolPackKindSharedConfig(packKind)?.displayMode
            || "ordered_theme_blocks",
          perThemeSentenceRange: Array.isArray(multiThemePolicy?.perThemeSentenceRange)
            ? multiThemePolicy.perThemeSentenceRange.slice(0, 2)
            : (Array.isArray(getSchoolPackKindSharedConfig(packKind)?.perThemeSentenceRange)
              ? getSchoolPackKindSharedConfig(packKind).perThemeSentenceRange.slice(0, 2)
              : null),
          requireParagraphSplit: multiThemePolicy?.requireParagraphSplit === true
            || getSchoolPackKindRuntimeProfile(packKind)?.promptSkeleton?.segmentation?.orderedPointBlocks === true,
          requireThemeTransition: multiThemePolicy?.requireThemeTransition === true
            || getSchoolPackKindRuntimeProfile(packKind)?.promptSkeleton?.segmentation?.transitionBetweenThemes === true
        })
      : null
  });
}

function mergePlainObjects(...items) {
  return items.reduce((result, item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return result;
    }
    return {
      ...result,
      ...item
    };
  }, {});
}

function readPackStudentAudienceExecutionProfile({
  packKind,
  recipientMode,
  gradeBand
} = {}) {
  if (normalizePointText(recipientMode) !== "student_oral") {
    return null;
  }
  if (isDismissalPackKind(packKind)) {
    return getDismissalAudienceExecutionProfile(gradeBand);
  }
  return getSchoolPackKindStudentAudienceProfile(packKind, gradeBand);
}

function readPackForbiddenSceneFrameSummary({
  packKind,
  recipientMode,
  selectedScenarioIds = []
} = {}) {
  if (isDismissalStudentOralPack({ packKind, recipientMode })) {
    return getDismissalForbiddenSceneFrameSummary();
  }

  if (normalizePointText(recipientMode) === "student_oral") {
    return buildStudentOralForbiddenSceneFrameSummary({
      packKind,
      selectedScenarioIds
    });
  }

  return "不要把内容写成放学、离校或回家场景。";
}

function selectionExpressionKey({ scenarioId, gradeBand, packKind, recipientMode }) {
  return [
    scenarioId,
    gradeBand,
    packKind,
    recipientMode
  ].join(":");
}

function buildGenerationObligations({
  assets,
  scenario,
  scenarios = null,
  scenarioId,
  scenarioIds = null,
  gradeBand,
  packKind,
  recipientMode,
  factAdmissionSnapshot = null
}) {
  const normalizedScenarioIds = normalizeScenarioIdList(
    Array.isArray(scenarioIds) && scenarioIds.length > 0 ? scenarioIds : [scenarioId]
  );
  const resolvedScenarios = Array.isArray(scenarios) && scenarios.length > 0
    ? scenarios
    : [scenario].filter(Boolean);
  const sourceSetId = buildSourceSetId({
    scenarioId,
    scenarioIds: normalizedScenarioIds,
    gradeBand,
    packKind,
    recipientMode
  });
  const expressionPolicy = readSchoolRuntimeExpressionPolicy({
    packProfile: assets.packProfile,
    selection: {
      scenarioId,
      gradeBand,
      packKind,
      recipientMode,
      selectionKey: selectionExpressionKey({
        scenarioId,
        gradeBand,
        packKind,
        recipientMode
      })
    }
  });
  const themeStylePolicy = readSchoolPackKindThemeStylePolicy({
    scenarioIds: normalizedScenarioIds,
    packKind,
    recipientMode
  }) || {};
  const mergedExpressionPolicy = mergePlainObjects(
    expressionPolicy,
    themeStylePolicy
  );
  const packStudentAudienceExecutionProfile = readPackStudentAudienceExecutionProfile({
    packKind,
    recipientMode,
    gradeBand
  });
  const mergedToneGuidance = uniqueTextList(
    packKind === "weekly_5m"
      ? [
        normalizePointText(packStudentAudienceExecutionProfile?.toneGuidance),
        normalizePointText(themeStylePolicy?.toneBoundaryHint)
      ]
      : [
        normalizePointText(packStudentAudienceExecutionProfile?.toneGuidance),
        normalizePointText(expressionPolicy?.toneGuidance),
        normalizePointText(themeStylePolicy?.toneBoundaryHint)
      ]
  ).join(" ");
  const {
    requiredCorePoints,
    candidateCorePoints
  } = selectCorePointSets({
    assets,
    scenarioId,
    scenarioIds: normalizedScenarioIds,
    gradeBand,
    packKind,
    factAdmissionSnapshot
  });
  const optionalSupportPoints = normalizedScenarioIds.length > 1
    ? []
    : selectOptionalSupportPoints({
      assets,
      scenarioId,
      gradeBand,
      packKind
    });

  if (requiredCorePoints.length === 0 && candidateCorePoints.length === 0) {
    return null;
  }

  const outputContract = buildOutputContract(assets, packKind, resolvedScenarios, {
    resolvedActionPointCount: requiredCorePoints.length
  });

  return {
    schemaVersion: "tad_os_generation_obligations_v1",
    source: {
      sourceRef: `pack.school_safety_v2.generation.${normalizedScenarioIds.join("+")}`,
      sourceSetId,
      version: PACK_VERSION
    },
    scenarioLabel: resolvedScenarios
      .map((item) => resolveScenarioPromptLabel(item, packKind))
      .filter(Boolean)
      .join("、"),
    selectedScenarioIds: normalizedScenarioIds,
    requiredCorePoints,
    candidateCorePoints,
    optionalSupportPoints,
    openingPriorityRequired: requiredCorePoints
      .filter((point) => Number.isFinite(Number(point?.presentationPriority)) && Number(point.presentationPriority) > 0),
    authoritySummary: {
      requiredCorePointCount: requiredCorePoints.length,
      candidateCorePointCount: candidateCorePoints.length,
      candidateGuidanceRequiresHumanReview: candidateCorePoints.length > 0,
      candidateGuidanceCanBlockValidation: false
    },
    openingRequirement: {
      required: true,
      acceptedSignals: packStudentAudienceExecutionProfile
        ? (Array.isArray(packStudentAudienceExecutionProfile?.openingSignals)
          ? packStudentAudienceExecutionProfile.openingSignals.slice()
          : [])
        : (Array.isArray(mergedExpressionPolicy.openingSignals)
          ? mergedExpressionPolicy.openingSignals.slice()
          : [])
    },
    closureRequirement: {
      required: true,
      acceptedSignals: buildClosureAcceptedSignals({
        recipientMode,
        gradeBand,
        packKind
      })
    },
    audienceExecutionContract: {
      ...RECIPIENT_PROFILES[recipientMode],
      toneRequirement: packStudentAudienceExecutionProfile
        ? (normalizePointText(packStudentAudienceExecutionProfile?.toneRequirement) || null)
        : (normalizePointText(mergedExpressionPolicy.toneRequirement)
          || RECIPIENT_PROFILES[recipientMode]?.toneRequirement),
      directAddressSignals: packStudentAudienceExecutionProfile
        ? (Array.isArray(packStudentAudienceExecutionProfile?.directAddressSignals)
          ? packStudentAudienceExecutionProfile.directAddressSignals.slice()
          : [])
        : (Array.isArray(mergedExpressionPolicy.directAddressSignals)
          ? mergedExpressionPolicy.directAddressSignals.slice()
          : []),
      allowedHelpTargets: ["teacher", "guardian", "trusted_adult"],
      forbiddenAudienceDrift: buildForbiddenAudienceDrift({
        recipientMode,
        packKind
      })
    },
    expressionPolicy: compactObject({
      taskSceneLabel: mergedExpressionPolicy.taskSceneLabel || null,
      toneGuidance: mergedToneGuidance || null,
      structureGuidance: mergedExpressionPolicy.structureGuidance || null,
      bracketLabelGuidance: mergedExpressionPolicy.bracketLabelGuidance || null,
      forbiddenOpeningPhrases: buildPackKindOpeningForbiddenPromptExamples(packKind),
      forbiddenSceneFrameSummary: readPackForbiddenSceneFrameSummary({
        packKind,
        recipientMode,
        selectedScenarioIds: normalizedScenarioIds
      }),
      forbiddenPhrases: uniqueTextList([
        ...(Array.isArray(mergedExpressionPolicy.forbiddenPhrases)
          ? mergedExpressionPolicy.forbiddenPhrases
          : []),
        ...buildLongformFamilyHandoffDriftForbiddenPhrases(),
        ...(Array.isArray(themeStylePolicy?.forbiddenPhrases)
          ? themeStylePolicy.forbiddenPhrases
          : [])
      ]),
      forbiddenSceneFrames: buildLongformPromptFriendlyForbiddenSceneFrames({
        packKind,
        isLongformPack: isLongformPackKind(packKind),
        mergedExpressionPolicy,
        selectedScenarioIds: normalizedScenarioIds
      })
    }),
    themeStyleDetails: compactObject({
      toneBoundaryHint: normalizePointText(themeStylePolicy?.toneBoundaryHint) || null,
      forbiddenPhrases: Array.isArray(themeStylePolicy?.forbiddenPhrases)
        ? themeStylePolicy.forbiddenPhrases.slice()
        : []
    }),
    maxActionClusters: outputContract.maxActionPointCount || null,
    outputContract,
    sourceTrace: {
      coreRulePack: ASSET_REFS.coreRulePack,
      sourceCandidatePool: ASSET_REFS.sourceCandidatePool,
      packProfile: ASSET_REFS.packProfile
    }
  };
}

function buildValidationObligations(generationObligations, packKind = null) {
  let blockingRequiredPoints = stripRedundantWeatherContextValidationPoints(
    dedupeValidationWeatherPoints(selectValidationBlockingRequiredPoints({
      generationObligations,
      packKind
    }))
  )
    .filter((point) => point.blockingEligible !== false)
    .map((point) => compactObject({
      pointId: point.pointId,
      coreMeaning: normalizePointText(point.coreMeaning),
      expressionHint: normalizePointText(point.expressionHint) || normalizePointText(point.coreMeaning),
      requiredEvidenceSlots: selectValidationEvidenceSlots(point, packKind),
      validationMode: normalizePointText(point.validationMode)
    }));
  const canonicalWeatherSignals = new Set(
    blockingRequiredPoints
      .map((point) => {
        const pointId = normalizePointText(point?.pointId);
        if (!pointId.startsWith("extreme_weather_general_safety.context.weather.")) {
          return "";
        }
        return readValidationWeatherSignalKey(point);
      })
      .filter(Boolean)
  );
  if (canonicalWeatherSignals.size > 0) {
    blockingRequiredPoints = blockingRequiredPoints.filter((point) => {
      const pointId = normalizePointText(point?.pointId);
      const weatherSignalKey = readValidationWeatherSignalKey(point);
      if (!weatherSignalKey || !canonicalWeatherSignals.has(weatherSignalKey)) {
        return true;
      }
      return pointId.startsWith("extreme_weather_general_safety.context.weather.");
    });
  }
  const inlineCanonicalWeatherSignals = new Set(
    blockingRequiredPoints
      .map((point) => {
        const matched = normalizePointText(point?.pointId)
          .match(/^extreme_weather_general_safety\.context\.weather\.([a-z_]+?)_/u);
        return matched ? matched[1] : "";
      })
      .filter(Boolean)
  );
  if (inlineCanonicalWeatherSignals.size > 0) {
    blockingRequiredPoints = blockingRequiredPoints.filter((point) => {
      const pointId = normalizePointText(point?.pointId);
      const matched = pointId.match(/\.context\.weather\.([a-z_]+?)_/u);
      if (!matched || !inlineCanonicalWeatherSignals.has(matched[1])) {
        return true;
      }
      return /^extreme_weather_general_safety\.context\.weather\./u.test(pointId);
    });
  }
  const blockingRequiredPointIds = blockingRequiredPoints.map((point) => point.pointId);
  const candidatePointIds = Array.isArray(generationObligations.candidateCorePoints)
    ? generationObligations.candidateCorePoints.map((point) => point.pointId)
    : [];
  const blockingIssueTypes = [
    blockingRequiredPointIds.length > 0 ? "missing_required_point" : null,
    "opening_missing",
    "missing_closure",
    "title_format_invalid",
    "language_mixing",
    "audience_drift",
    "action_points_underdeveloped",
    "grade_expression_weak",
    (packKind === "weekly_5m" || packKind === "holiday_30m") ? "theme_block_mixed" : null,
    (packKind === "weekly_5m" || packKind === "holiday_30m") ? "theme_label_invalid" : null,
    packKind === "holiday_30m" ? "topic_scope_drift" : null,
    packKind === "holiday_30m" ? "weather_scope_drift" : null,
    packKind === "holiday_30m" ? "topic_progression_weak" : null
  ].filter(Boolean);

  return {
    schemaVersion: "tad_os_validation_obligations_v1",
    source: cloneJson(generationObligations.source),
    requiredPointIds: blockingRequiredPointIds,
    requiredPoints: blockingRequiredPoints,
    candidatePointIds,
    optionalPointIds: generationObligations.optionalSupportPoints.map((point) => point.pointId),
    blockingIssueTypes,
    languagePolicy: {
      forbiddenPatterns: [
        {
          pattern: "[A-Za-z]{3,}",
          flags: "u",
          repairHint: "标题和正文只保留目标中文表达，不要夹英文单词、外文提示语或中英混写说明。"
        }
      ]
    },
    candidateGuidancePolicy: {
      source: "pack_policy",
      candidatePointCount: candidatePointIds.length,
      canBlockValidation: false,
      requiresHumanReview: candidatePointIds.length > 0
    },
    formatRequirementCount: 1,
    forbiddenRuleCount: 1
  };
}

function readRequestedScenarioIds(payload = {}, primaryScenarioId = "") {
  const requestPurpose = payload.normalizedInput?.inputSlots?.requestPurpose
    || payload.inputSlots?.requestPurpose
    || {};
  return normalizeScenarioIdList([
    primaryScenarioId,
    ...readRequestedThemeTokens(payload)
  ]);
}

function readRequestedThemeTokens(payload = {}) {
  const requestPurpose = payload.normalizedInput?.inputSlots?.requestPurpose
    || payload.inputSlots?.requestPurpose
    || {};
  return normalizeScenarioIdList([
    ...(Array.isArray(requestPurpose.selectedScenarioIds) ? requestPurpose.selectedScenarioIds : []),
    ...(Array.isArray(requestPurpose.selectedThemeIds) ? requestPurpose.selectedThemeIds : []),
    ...(Array.isArray(requestPurpose.scenarioIds) ? requestPurpose.scenarioIds : []),
    ...(Array.isArray(requestPurpose.themeIds) ? requestPurpose.themeIds : [])
  ]);
}

function buildMessageContract({
  contractId,
  sourceSetId,
  content,
  directMessages = true,
  sectionOrder = ["formal_obligations"],
  rendererPolicy = null
}) {
  const base = {
    source: "pack_policy",
    schemaVersion: "tad_os_pack_model_message_contract_v1",
    contractId,
    sourceSetId,
    version: PACK_VERSION,
    formalObligationConsumption: {
      sectionKeys: sectionOrder
    },
    rendererPolicy
  };

  if (directMessages) {
    return {
      ...base,
      messages: [
        {
          role: "user",
          content: `${content}\nformal_obligations={}`
        }
      ]
    };
  }

  return {
    ...base,
    systemMessage: content,
    sectionOrder
  };
}

function hasContractValue(value) {
  if (value === null || value === undefined) {
    return false;
  }
  if (Array.isArray(value)) {
    return value.length > 0;
  }
  if (typeof value === "string") {
    return value.trim().length > 0;
  }
  return true;
}

function buildOutputRequirementFields({ pathPrefix, generationObligations, includeTitleInstruction = true }) {
  const outputContract = generationObligations?.outputContract || {};
  const fieldSpecs = [
    ["titleWrapperPolicy", "标题包裹规则"],
    includeTitleInstruction ? ["titleInstruction", "标题写法"] : null,
    ["targetLengthRange", "长度范围"],
    ["maxActionPointCount", "核心动作数量上限"]
  ].filter(Boolean);

  return fieldSpecs
    .filter(([fieldName]) => hasContractValue(outputContract[fieldName]))
    .map(([fieldName, label]) => ({
      path: `${pathPrefix}.${fieldName}`,
      label
    }));
}

function buildFinisherOutputRequirementFields({ generationObligations, packKind = null }) {
  if (packKind === "dismissal_1m") {
    const outputContract = generationObligations?.outputContract || {};
    return [
      ["titleWrapperPolicy", "标题包裹规则"],
      ["targetLengthRange", "长度范围"],
      ["maxActionPointCount", "核心动作数量上限"]
    ]
      .filter(([fieldName]) => hasContractValue(outputContract[fieldName]))
      .map(([fieldName, label]) => ({
        path: `formalObligations.generation.outputContract.${fieldName}`,
        label
      }));
  }

  return buildOutputRequirementFields({
    pathPrefix: "formalObligations.generation.outputContract",
    generationObligations,
    includeTitleInstruction: false
  });
}

function buildBoundaryRequirementFields(generationObligations) {
  const fields = [
    { path: "generation_boundaries.openingRequired", label: "需要开场提醒" },
    { path: "generation_boundaries.closureExecutionContract.required", label: "需要结尾提醒" },
    { path: "generation_boundaries.closureExecutionContract.acceptedSignals", label: "结尾表达参考" }
  ];

  if (hasContractValue(generationObligations?.maxActionClusters)) {
    fields.push({ path: "generation_boundaries.maxActionClusters", label: "动作聚合上限" });
  }

  return fields;
}

function formatHumanList(items = [], joiner = "、") {
  const cleanItems = Array.isArray(items)
    ? items.map(normalizePointText).filter(Boolean)
    : [];
  return cleanItems.join(joiner);
}

function buildClosureAcceptedSignals({ recipientMode, gradeBand, packKind }) {
  if (recipientMode === "parent_group") {
    return [
      "今天也请顺手再和孩子把这几点对一对",
      "有空就把今天这几个要点再和孩子确认一遍",
      "请家长把今天这几个动作继续盯一盯",
      "如果孩子拿不准，也请提醒他先停下来问大人"
    ];
  }

  const packStudentAudienceExecutionProfile = readPackStudentAudienceExecutionProfile({
    packKind,
    recipientMode,
    gradeBand
  });
  if (Array.isArray(packStudentAudienceExecutionProfile?.closureAcceptedSignals)) {
    return packStudentAudienceExecutionProfile.closureAcceptedSignals.slice();
  }

  if (isLongformPackKind(packKind)) {
    return [
      "把这些要点记住就行",
      "照着这几步做，会更稳妥",
      "拿不准的时候先求助",
      "有情况马上告诉老师或家长"
    ];
  }

  const dismissalAudienceExecutionProfile = getDismissalAudienceExecutionProfile(gradeBand);
  if (Array.isArray(dismissalAudienceExecutionProfile?.closureAcceptedSignals)) {
    return dismissalAudienceExecutionProfile.closureAcceptedSignals.slice();
  }
  return [];
}

function buildForbiddenAudienceDrift({ recipientMode, packKind }) {
  const transfers = [
    { transferType: "management_notice_only" },
    { transferType: "unrelated_theme_expansion" }
  ];

  if (recipientMode === "student_oral" && isLongformPackKind(packKind)) {
    transfers.push(
      {
        transferType: "guardian_tasking",
        matchers: [
          {
            pattern: "(?:提醒|让|叫|请)家长[^。；！？，,\\n]{0,12}(?:安排|处理|更换|确认|检查|操作)",
            repairHint: "不要把执行责任改成提醒家长继续安排、处理、确认或操作。"
          },
          {
            pattern: "联系家长[^。；！？，,\\n]{0,12}(?:处理|过来|来处理)",
            repairHint: "不要把风险收成“联系家长过来处理”这类家长承接任务。"
          },
          {
            pattern: "由家长处理",
            repairHint: "不要把正文改写成“由家长处理”这类家长承接任务。"
          }
        ],
        normalizationRules: [
          {
            pattern: "联系家长[^。；！？，,\\n]{0,12}(?:处理|过来|来处理|帮忙|求助)",
            replacement: "马上求助"
          },
          {
            pattern: "(?:由家长处理|交给家长处理|让家里大人处理就好|找家里大人处理就好|让家里的大人处理就好|找家里的大人处理就好)",
            replacement: "马上求助"
          }
        ]
      },
      {
        transferType: "family_handoff_drift",
        matchers: [
          {
            pattern: "(?:等|让|叫|请)家长[^。；！？，,\\n]{0,12}(?:回来|回头)?[^。；！？，,\\n]{0,8}(?:再|之后)?(?:处理|来处理|再处理|确认|检查|操作|安排)",
            repairHint: "不要把执行责任转成等家长回来、找家长回来之后再处理这类家庭承接。"
          },
          {
            pattern: "(?:等|让|叫|请)家长[^。；！？，,\\n]{0,12}(?:回家|回来)[^。；！？，,\\n]{0,8}(?:再|之后)?(?:说|处理|来处理|再处理)",
            repairHint: "不要把正文写成等家长回家后再说、回来后再处理这类家庭承接。"
          },
          {
            pattern: "(?:找|等)家长[^。；！？，,\\n]{0,12}(?:回来之后|回来以后|回家后|回家以后)[^。；！？，,\\n]{0,8}(?:处理|来处理|再处理)",
            repairHint: "不要把正文写成找家长回来之后处理、回家以后再处理这类家庭承接。"
          },
          {
            pattern: "(?:回家再说|回家以后再说|回家后再说|到家后再说)",
            repairHint: "不要把内容改成回家后再说这类时点承接。"
          },
          {
            pattern: "(?:家长|大人|家里大人|爸爸妈妈|爸爸|妈妈)[^。；！？，,\\n]{0,12}(?:(?:在|正|还在)?休息|不方便)",
            repairHint: "不要补家长或大人在休息、不方便这类家庭状态设定。"
          },
          {
            pattern: "(?:家里|家中)[^。；！？，,\\n]{0,10}(?:有人|没人|不在|在不在)[^。；！？，,\\n]{0,10}(?:回来|开门|处理|管)",
            repairHint: "不要编造家里谁在不在、什么时候回来这类家庭应对设定。"
          },
          {
            pattern: "(?:由家长处理|交给家长处理)",
            repairHint: "不要把正文改写成由家长处理这类家庭承接任务。"
          },
          {
            pattern: "(?:找家里大人处理就好|让家里大人处理就好)",
            repairHint: "不要把正文改写成让家里大人处理就好这类家庭承接任务。"
          },
          {
            pattern: "(?:交给|让|找|先找)[^。；！？，,\\n]{0,8}(?:老师|家长|大人|家里大人|爸爸妈妈|爸爸|妈妈|可信大人)[^。；！？，,\\n]{0,12}(?:来)?(?:处理|解决|操作|检查)",
            repairHint: "不要把动作写成交给大人处理、找老师或家长来处理这类成人承接。"
          },
          {
            pattern: "隔着门[^。；！？，,\\n]{0,18}(?:说|告诉|回复|解释)[^。；！？，,\\n]{0,18}(?:家长|大人|爸爸妈妈|爸爸|妈妈|家里|转告|回来|休息|不方便|改时间再来)",
            repairHint: "不要给陌生人敲门场景设计隔着门解释、转告家人或改时间再来这类门外应对话术。"
          },
          {
            pattern: "(?:转告家人|转告爸爸妈妈|转告家长)",
            repairHint: "不要写成转告家人这类门外应对话术，只保留不开门和求助动作。"
          }
        ],
        normalizationRules: [
          {
            pattern: "(?:赶紧|马上|先|再|等着|等一等)?(?:去)?(?:交给|让|找|先找|叫|喊|请)(老师)(?:来|过来)?(?:[^。；！？，,\\n]{0,8})?(?:处理|解决|操作|检查|帮忙|帮忙处理|求助)?",
            replacement: "马上求助"
          },
          {
            pattern: "(?:赶紧|马上|先|再|等着|等一等)?(?:去)?(?:交给|让|找|先找|叫|喊|请)(家长|大人|家里大人|家里的大人|爸爸妈妈|爸爸|妈妈|可信大人|可信的大人)(?:来|过来)?(?:[^。；！？，,\\n]{0,8})?(?:处理|解决|操作|检查|帮忙|帮忙处理|求助)?",
            replacement: "马上求助"
          },
          {
            pattern: "(?:等|等着|让|叫|请)家长[^。；！？，,\\n]{0,12}(?:回来|回头)?[^。；！？，,\\n]{0,8}(?:再|之后)?(?:处理|来处理|再处理|确认|检查|操作|安排|求助)",
            replacement: "马上求助"
          },
          {
            pattern: "(?:回家再说|回家以后再说|回家后再说|到家后再说)",
            replacement: "先把情况说清楚，马上求助"
          },
          {
            pattern: "(?:家长|大人|家里大人|爸爸妈妈|爸爸|妈妈)[^。；！？，,\\n]{0,12}(?:(?:在|正|还在)?休息|不方便)",
            replacement: ""
          },
          {
            pattern: "(?:家里|家中)[^。；！？，,\\n]{0,10}(?:有人|没人|不在|在不在)[^。；！？，,\\n]{0,10}(?:回来|开门|处理|管)",
            replacement: ""
          },
          {
            pattern: "隔着门[^。；！？，,\\n]{0,18}(?:说|告诉|回复|解释)[^。；！？，,\\n]{0,18}(?:家长|大人|爸爸妈妈|爸爸|妈妈|家里|转告|回来|休息|不方便|改时间再来)",
            replacement: "隔着门不回应，马上求助"
          },
          {
            pattern: "(?:转告家人|转告爸爸妈妈|转告家长)",
            replacement: "马上求助"
          }
        ]
      },
      {
        transferType: "dismissal_scene_projection",
        matchers: [
          {
            pattern: "(?:放学|离校|出了校门|回家路上)",
            repairHint: "不要把专题提醒投成放学、离校或回家路上的单次承接场景。"
          }
        ]
      }
    );
  }

  return transfers;
}

function buildStudentOralAudienceBoundaryLines({ packKind, selectedScenarioIds = [] }) {
  if (!isLongformPackKind(packKind)) {
    return [];
  }
  return buildLongformStudentAudienceBoundaryLines({
    selectedScenarioIds
  });
}

function buildAudienceDriftRepairLine({ recipientMode, packKind, selectedScenarioIds = [] }) {
  if (recipientMode === "student_oral" && isLongformPackKind(packKind)) {
    return [
      "如果问题是 audience_drift，要把正文执行主体拉回学生。",
      buildLongformFamilyHandoffDriftRepairLine(),
      ...buildStudentOralAudienceBoundaryLines({ packKind, selectedScenarioIds })
    ].join("");
  }

  return "如果问题是 audience_drift，要删掉任务书没给出的装备、身份、应急处置、路线细节、现场见闻、具体数字、米数、秒数、次数、品牌、摊位、车型或游戏化画面，再用任务书里已有动作补齐表达。";
}

function describeUndeclaredSpecificDetailScope() {
  return "现场见闻、临时背景、具体数字、米数、秒数、次数、装备、身份、品牌、摊位、车型、游戏或玩具画面";
}

function describeUndeclaredSpecificDetailExamples() {
  return "例如“多停两秒”“多留三分钟”“抢那几秒钟”这类具体时长，或把后果扩成具体事故画面。";
}

function describeLanguageMixingExamples() {
  return "例如整句英文解释、英文口号、外文提示语，或明显中英夹写的一整段说明。";
}

function describeAllowedGenericExpansionScope() {
  return "与已选主题直接相关的通用场景、泛化风险原因或自然求助过渡";
}

function describeAllowedGenericExpansionGuard() {
  return "前提是不写成医学机制、成人行为管理、当天见闻、具体数字、真实案情、新闻事件或未声明新主题。";
}

function buildStudentOralForbiddenSceneFrameSummary({ packKind, selectedScenarioIds = [] }) {
  if (packKind === "dismissal_1m") {
    return null;
  }

  const normalizedScenarioIds = normalizeScenarioIdList(selectedScenarioIds);
  if (normalizedScenarioIds.includes("home_safety")) {
    return "不要把内容写成放学、离校、出了校门、到家后再承接，或提醒家长继续做什么的家庭任务场景；涉及在家或假期场景时，只讲学生自己要守的要求。";
  }

  return "不要把内容写成放学、离校、出了校门、到家后再承接，或提醒家长继续做什么的家庭任务场景；没有明确命中居家主题时，不要把内容外扩到家里、家中、独自在家这类居家空间。";
}

function formatTargetLengthText(targetLengthRange = []) {
  if (!Array.isArray(targetLengthRange) || targetLengthRange.length === 0) {
    return "按正式输出合同控制长度";
  }
  const [min, max] = targetLengthRange.map((item) => Number(item));
  if (Number.isFinite(min) && Number.isFinite(max) && min === max) {
    return `约 ${min} 字`;
  }
  if (Number.isFinite(min) && Number.isFinite(max)) {
    return `${min}-${max} 字`;
  }
  return "按正式输出合同控制长度";
}

function buildOpeningPriorityLeadExample(point = {}) {
  return buildSchoolOpeningPriorityLeadExample(point);
}

function buildOpeningPriorityLeadExamples(generationObligations = null) {
  const points = collectOpeningPriorityPoints(generationObligations);
  const seenBuckets = new Set();
  const examples = [];
  for (const point of points) {
    const normalizedPointId = normalizePointText(point?.pointId);
    const sourceAuthority = normalizePointText(point?.sourceAuthority);
    const obligationStrength = normalizePointText(point?.obligationStrength);
    const bucket = (
      obligationStrength === "education_event_opening_anchor"
      || sourceAuthority === "pack_policy.education_event_opening_anchor"
    )
      ? "education_event"
      : (
        obligationStrength === "contextual_opening_anchor"
        || sourceAuthority === "pack_policy.contextual_opening_anchor"
        || /\.context\.weather\./u.test(normalizedPointId)
      )
        ? "weather"
        : normalizedPointId || "generic";
    if (seenBuckets.has(bucket)) {
      continue;
    }
    const example = point?.openingLeadExample || buildOpeningPriorityLeadExample(point);
    if (!example) {
      continue;
    }
    seenBuckets.add(bucket);
    examples.push(example);
  }
  return uniqueTextList(examples);
}

function collectOpeningPriorityPoints(generationObligations = null) {
  if (Array.isArray(generationObligations?.openingPriorityRequired)
    && generationObligations.openingPriorityRequired.length > 0) {
    return generationObligations.openingPriorityRequired;
  }

  const requiredCorePoints = Array.isArray(generationObligations?.requiredCorePoints)
    ? generationObligations.requiredCorePoints
    : [];
  return requiredCorePoints
    .filter((point) => Number.isFinite(Number(point?.presentationPriority)) && Number(point.presentationPriority) > 0)
    .map((point) => compactObject({
      ...cloneJson(point),
      openingLeadExample: normalizePointText(point?.openingLeadExample) || buildOpeningPriorityLeadExample(point)
    }));
}

function summarizeOpeningPrioritySignals(generationObligations = null) {
  const points = collectOpeningPriorityPoints(generationObligations);
  return {
    hasOpeningPriority: points.length > 0,
    hasEducationEventOpeningPriority: points.some((point) =>
      normalizePointText(point?.obligationStrength) === "education_event_opening_anchor"
      || normalizePointText(point?.sourceAuthority) === "pack_policy.education_event_opening_anchor"
    ),
    hasWeatherOpeningPriority: points.some((point) =>
      normalizePointText(point?.obligationStrength) === "contextual_opening_anchor"
      || normalizePointText(point?.sourceAuthority) === "pack_policy.contextual_opening_anchor"
      || /\.context\.weather\./u.test(normalizePointText(point?.pointId))
    )
  };
}

function readPackKindOpeningPolicy(packKind = null) {
  return getSchoolPackKindRuntimeProfile(packKind)?.openingPolicy || null;
}

function buildPackKindOpeningForbiddenPromptExamples(packKind = null) {
  return listOpeningPolicyPromptExamples(readPackKindOpeningPolicy(packKind));
}

function buildPackKindOpeningLeadInstruction(packKind = null, options = {}) {
  if (packKind === "weekly_5m" || packKind === "holiday_30m") {
    const openingPolicy = readPackKindOpeningPolicy(packKind) || null;
    const hasOpeningPriority = options.hasOpeningPriority === true;
    const hasWeatherOpeningPriority = options.hasWeatherOpeningPriority === true;
    const hasEducationEventOpeningPriority = options.hasEducationEventOpeningPriority === true;
    const topicLeadRequired = openingPolicy?.topicLeadRequired === true;
    const factTransitionRequired = openingPolicy?.factTransitionRequired === true;
    const educationEventBeforeUserTheme = openingPolicy?.educationEventBeforeUserThemeWhenAdmitted === true;
    const topicWindowText = formatOpeningSentenceWindow(openingPolicy?.topicEntrySentenceLimit);

    if (hasEducationEventOpeningPriority && educationEventBeforeUserTheme) {
      return `开头${topicWindowText}先自然点出当天这个日子或临近的日期主题，并立刻落到本次最该防的风险、要点或动作上；如果还有天气或别的当前事实，只顺带一句，不要再补“今天我们来讲”“今天我们说的，就是”“今天讲的”“今天要说的”“今天提醒大家的，就是”“我们一起来理清”这类解释句，也不要把开头写成说明今天为什么要讲。`;
    }

    if (hasOpeningPriority && factTransitionRequired) {
      return `开头${topicWindowText}先用一句自然点出当天情况，再马上转到当前主题或最该注意的风险，不要只报背景，也不要先解释“今天要讲什么”。`;
    }

    if (topicLeadRequired || hasWeatherOpeningPriority) {
      return `开头${topicWindowText}直接点明当前主题、风险或动作，不要先铺一层“今天我们来讲什么”“今天我们说的，就是”“今天讲的”“今天要说的”“今天提醒大家的，就是”“我们一起来理清”这种说明。`;
    }
  }
  return buildOpeningPolicyLeadInstruction(readPackKindOpeningPolicy(packKind), options);
}

function buildPackKindOpeningAcceptanceNote(packKind = null, options = {}) {
  if (packKind === "weekly_5m" || packKind === "holiday_30m") {
    const openingPolicy = readPackKindOpeningPolicy(packKind) || null;
    const hasOpeningPriority = options.hasOpeningPriority === true;
    const hasEducationEventOpeningPriority = options.hasEducationEventOpeningPriority === true;
    const factTransitionRequired = openingPolicy?.factTransitionRequired === true;
    const educationEventBeforeUserTheme = openingPolicy?.educationEventBeforeUserThemeWhenAdmitted === true;

    if (hasEducationEventOpeningPriority && educationEventBeforeUserTheme) {
      return "只要开头已经做到先点当天这个日子或临近的日期主题，并直接落到本次最该提醒的风险、要点或动作上，就算通过；不要求另铺一层说明“今天为什么来讲”。";
    }

    if (hasOpeningPriority && factTransitionRequired) {
      return "只要开头已经做到先点当天情况、再进入当前主题或风险重点，就算通过；不要求写成“今天我们说的，就是”“今天讲的”“今天要说的”“今天专门提醒大家”这类说明腔。";
    }

    return "只要开头直接进入当前主题、风险或动作，就算通过；不要求额外铺一层“今天我们来讲”“今天我们说的，就是”“今天讲的”“今天要说的”“今天提醒大家的，就是”“我们一起来理清”的说明。";
  }
  return buildOpeningPolicyAcceptanceNote(readPackKindOpeningPolicy(packKind), options);
}

function labelGradeAudience(gradeBand, recipientMode) {
  if (recipientMode === "parent_group") {
    return "家长";
  }
  const dismissalAudienceProfile = getDismissalAudienceProfile(gradeBand);
  if (normalizePointText(dismissalAudienceProfile?.label)) {
    return `${normalizePointText(dismissalAudienceProfile.label)}学生`;
  }
  const labels = {
    lower_primary: "低年级学生",
    upper_primary: "小学高年级学生",
    middle_school: "初中学生",
    high_school: "高中学生"
  };
  return labels[gradeBand] || "学生";
}

function labelDeliveryScene(packKind, recipientMode) {
  const runtimeProfile = getSchoolPackKindRuntimeProfile(packKind);
  const labels = runtimeProfile?.deliverySceneByRecipientMode || {};
  if (recipientMode === "parent_group" && labels.parent_group) {
    return labels.parent_group;
  }
  return labels.default || "安全提醒";
}

function readPackKindPromptSkeleton(packKind = null) {
  return getSchoolPackKindRuntimeProfile(packKind)?.promptSkeleton || null;
}

function isMultiThemeSelection(generationObligations = null) {
  return Array.isArray(generationObligations?.selectedScenarioIds)
    && generationObligations.selectedScenarioIds.length > 1;
}

function buildGeneralPackPromptSkeletonLines({
  generationObligations,
  packKind,
  recipientMode,
  openingPrioritySummary,
  purpose = "task_goal"
}) {
  const promptSkeleton = readPackKindPromptSkeleton(packKind) || {};
  const openingPolicy = promptSkeleton.opening || {};
  const segmentationPolicy = promptSkeleton.segmentation || {};
  const closurePolicy = promptSkeleton.closure || {};
  const isMultiTheme = isMultiThemeSelection(generationObligations);
  const lines = [];

  if (purpose === "task_goal") {
    if (openingPolicy.topicLeadRequired === true && !openingPrioritySummary?.hasOpeningPriority) {
      lines.push("称呼后先自然带出今天讲什么，不要空转一层说明再进入重点。");
    }

    if (openingPolicy.pointLeadRequired === true) {
      if (!openingPrioritySummary?.hasOpeningPriority) {
        lines.push("开头前两句直接点明这次要提醒的重点，不要先铺一层“今天我们来讲什么”的说明。");
      }
    }

    if (openingPolicy.riskAnchorRequired === true && !openingPrioritySummary?.hasOpeningPriority) {
      lines.push(
        recipientMode === "parent_group"
          ? "开头先点出这次最需要家长盯住的风险或情境，再进入主题，不要先写空说明。"
          : "开头先点出这次最需要先记住的风险或情境，再进入主题，不要先写空说明。"
      );
    }

    if (segmentationPolicy.oneThemePerParagraph === true && isMultiTheme) {
      lines.push("这次是多主题提醒，按给出的要点顺序展开：一个主题一段，一个主题讲完整再换下一个。");
      lines.push("开场之后，每个主题都单独空一行起段，不要把几个主题连成一整段。");
    } else if (segmentationPolicy.moduleBlockPreferred === true) {
      lines.push("围绕这次主题往下讲两到三层动作就够了，不要把同一层意思来回重复。");
    }

    if (segmentationPolicy.introStandaloneParagraph === true) {
      lines.push("开场单独成段，只负责称呼和带出今天讲什么，不要把动作点挤进第一段。");
    }

    if (segmentationPolicy.orderedPointBlocks === true) {
      lines.push(
        recipientMode === "parent_group"
          ? "每段先点场景或风险，再接家长现在就能提醒孩子去做的动作。"
          : "每段先点场景或风险，再接学生现在就能做到的动作。"
      );
      if (recipientMode !== "parent_group") {
        lines.push("风险理由只说任务书里已经能直接推出的通用后果，不要自己补具体时长、具体数字或事故画面。");
      }
    }

    if (closurePolicy.allowFamilyCarryLine === true && recipientMode === "parent_group") {
      lines.push("结尾收成一句继续提醒或家校承接的话就够了，不要再重复整段总结。");
    } else if (closurePolicy.requireActionableClosing === true) {
      lines.push("结尾收成一句可执行的收束提醒就够了。");
    }

    if (openingPolicy.avoidFormulaicIntro === true) {
      const forbiddenFormulaicPhrases = Array.isArray(openingPolicy.forbiddenFormulaicPhrases)
        ? openingPolicy.forbiddenFormulaicPhrases.filter(Boolean)
        : [];
      if (forbiddenFormulaicPhrases.length > 0) {
        lines.push(`不要用${formatQuotedList(forbiddenFormulaicPhrases)}这类程式化开场。`);
      }
    }
  }

  if (purpose === "boundary") {
    if (segmentationPolicy.transitionBetweenThemes === true && isMultiTheme) {
      lines.push("主题之间用一句很短的过渡带过去就够了，不要硬切，也不要混讲。");
      lines.push("不同主题不要混在同一段，也不要一句里夹着两个【】提示。");
    }
    if (segmentationPolicy.bracketLineStandalone === true) {
      lines.push("如果用了【】提示，每个【】都要单独起一行，下一行再展开这一段内容。");
    }
  }

  if (purpose === "output") {
    lines.push(
      segmentationPolicy.moduleBlockPreferred === true
        ? "正文优先写成自然分段：开场一段，重点若干段，最后一段收束；不要编号。"
        : "正文优先写成自然分段，不要编号。"
    );
    if (segmentationPolicy.oneThemePerParagraph === true && isMultiTheme) {
      lines.push("开场之后，每个主题都单独起段，主题段之间空一行。");
      lines.push("每个主题块前带一个简短的【】提示，单独起一行；下一行再展开正文。");
    }
    if (segmentationPolicy.bracketLineStandalone === true && !isMultiTheme) {
      lines.push("如果这次用了【】提示，也要单独起一行；不要把【】插在句子中间。");
    }
  }

  return lines;
}

function buildNaturalWritingGoalText({
  generationObligations,
  gradeBand,
  packKind,
  recipientMode,
  firstDraftOutputMode = "json_schema"
}) {
  const audienceLabel = labelGradeAudience(gradeBand, recipientMode);
  const deliveryScene = normalizePointText(generationObligations?.expressionPolicy?.taskSceneLabel)
    || labelDeliveryScene(packKind, recipientMode);
  const lengthText = formatTargetLengthText(generationObligations?.outputContract?.targetLengthRange);
  const toneGuidance = normalizePointText(generationObligations?.expressionPolicy?.toneGuidance);
  const structureGuidance = normalizePointText(generationObligations?.expressionPolicy?.structureGuidance);
  const isGuardianMessage = recipientMode === "parent_group";
  const openingPrioritySummary = summarizeOpeningPrioritySignals(generationObligations);
  if ((packKind === "weekly_5m" || packKind === "holiday_30m") && !isGuardianMessage) {
    return buildWeeklyTaskGoalText({
      packKind,
      audienceLabel,
      deliveryScene,
      lengthText,
      toneGuidance,
      structureGuidance,
      scenarioLabelText: normalizePointText(generationObligations?.scenarioLabel),
      maxActionCount: generationObligations?.outputContract?.maxActionPointCount || null,
      requiredCorePointCount: Array.isArray(generationObligations?.requiredCorePoints)
        ? generationObligations.requiredCorePoints.length
        : null,
      hasWeatherOpeningPriority: openingPrioritySummary.hasWeatherOpeningPriority,
      hasEducationEventOpeningPriority: openingPrioritySummary.hasEducationEventOpeningPriority,
      openingLeadExamples: buildOpeningPriorityLeadExamples(generationObligations)
    });
  }

  const generalOpeningLeadInstruction = buildPackKindOpeningLeadInstruction(packKind, {
    hasOpeningPriority: openingPrioritySummary.hasOpeningPriority,
    hasWeatherOpeningPriority: openingPrioritySummary.hasWeatherOpeningPriority,
    hasEducationEventOpeningPriority: openingPrioritySummary.hasEducationEventOpeningPriority
  });
  const generalSkeletonLines = buildGeneralPackPromptSkeletonLines({
    generationObligations,
    packKind,
    recipientMode,
    openingPrioritySummary,
    purpose: "task_goal"
  });

  if (isGuardianMessage) {
    return [
      `你正在写一段面向${audienceLabel}的${deliveryScene}。`,
      `请写成可以直接发送的文字，${lengthText}。语气要清楚、自然、方便家长执行，不要像检查清单。`,
      openingPrioritySummary.hasOpeningPriority ? generalOpeningLeadInstruction : null,
      ...generalSkeletonLines,
      toneGuidance
    ].filter(Boolean).join("\n");
  }

  return [
    `你正在做一段面向${audienceLabel}的${deliveryScene}。`,
    firstDraftOutputMode === "json_schema"
      ? `请写成老师当场会直接说出来的一段提醒，${lengthText}。正文先用称呼开口，再自然带出今天讲什么。`
      : `请写成老师当场会直接说出来的一段提醒，${lengthText}。标题单独成行；正文先用称呼开口，再自然带出今天讲什么。`,
    openingPrioritySummary.hasOpeningPriority ? generalOpeningLeadInstruction : null,
    ...generalSkeletonLines,
    toneGuidance,
    "语气要像老师当面提醒，短句、清楚、自然，不要像通知或检查清单。"
  ].filter(Boolean).join("\n");
}

function buildNaturalBoundaryText(generationObligations, packKind = null) {
  const closureSignals = formatHumanList(generationObligations?.closureRequirement?.acceptedSignals || [], "或");
  const directAddressSignals = Array.isArray(generationObligations?.audienceExecutionContract?.directAddressSignals)
    ? generationObligations.audienceExecutionContract.directAddressSignals
    : [];
  const themeForbiddenPhrases = uniqueTextList(
    Array.isArray(generationObligations?.themeStyleDetails?.forbiddenPhrases)
      ? generationObligations.themeStyleDetails.forbiddenPhrases
      : []
  );
  const openingPrioritySummary = summarizeOpeningPrioritySignals(generationObligations);
  const openingPriorityExamples = buildOpeningPriorityLeadExamples(generationObligations);
  const themeLabelText = normalizePointText(generationObligations?.scenarioLabel);
  if (
    (packKind === "weekly_5m" || packKind === "holiday_30m")
    && generationObligations?.audienceExecutionContract?.targetAudience === "students"
  ) {
    return buildWeeklyBoundaryText({
      packKind,
      directAddressSignals,
      closureSignals: generationObligations?.closureRequirement?.acceptedSignals || [],
      hasOpeningPriority: openingPrioritySummary.hasOpeningPriority,
      hasWeatherOpeningPriority: openingPrioritySummary.hasWeatherOpeningPriority,
      hasEducationEventOpeningPriority: openingPrioritySummary.hasEducationEventOpeningPriority,
      openingLeadExamples: openingPriorityExamples,
      forbiddenOpeningExamples: buildPackKindOpeningForbiddenPromptExamples(packKind),
      themeForbiddenPhrases,
      themeToneBoundaryHint: normalizePointText(generationObligations?.themeStyleDetails?.toneBoundaryHint),
      forbiddenSceneFrameSummary: normalizePointText(
        generationObligations?.expressionPolicy?.forbiddenSceneFrameSummary
      ),
      isMultiTheme: isMultiThemeSelection(generationObligations),
      selectedScenarioIds: generationObligations?.selectedScenarioIds || []
    });
  }

  const directSignals = formatHumanList(directAddressSignals, "或");
  const generalOpeningAcceptanceNote = buildPackKindOpeningAcceptanceNote(packKind, {
    hasOpeningPriority: openingPrioritySummary.hasOpeningPriority,
    hasWeatherOpeningPriority: openingPrioritySummary.hasWeatherOpeningPriority,
    hasEducationEventOpeningPriority: openingPrioritySummary.hasEducationEventOpeningPriority
  });

  const generalSkeletonLines = buildGeneralPackPromptSkeletonLines({
    generationObligations,
    packKind,
    recipientMode: generationObligations?.audienceExecutionContract?.targetAudience === "guardians"
      ? "parent_group"
      : "student_oral",
    openingPrioritySummary,
    purpose: "boundary"
  });
  const audienceBoundaryLines = generationObligations?.audienceExecutionContract?.targetAudience === "students"
    ? buildStudentOralAudienceBoundaryLines({
      packKind,
      selectedScenarioIds: generationObligations?.selectedScenarioIds
    })
    : [];

  const forbiddenSceneFrames = Array.isArray(generationObligations?.expressionPolicy?.forbiddenSceneFrames)
    ? generationObligations.expressionPolicy.forbiddenSceneFrames.map(normalizePointText).filter(Boolean)
    : [];
  const forbiddenSceneFrameSummary = normalizePointText(
    generationObligations?.expressionPolicy?.forbiddenSceneFrameSummary
  );
  const lines = [
    directAddressSignals.length === 1
      ? `开头称呼必须使用：${directAddressSignals[0]}，后面直接接今天讲什么、当前风险或节点事实，不要把称呼单独断成一句。`
      : (directSignals
        ? `开头要直接提醒目标受众，可以参考：${directSignals}。`
        : "开头要直接提醒目标受众。"),
    generalOpeningAcceptanceNote,
    buildPackKindOpeningForbiddenPromptExamples(packKind).length > 0
      ? `开头不要接${formatQuotedList(buildPackKindOpeningForbiddenPromptExamples(packKind))}这类空过门话。`
      : null,
    !openingPrioritySummary.hasOpeningPriority
      ? "没有明确命中的当天事实时，不要自己补“这几天我们已经看到”“最近很多同学都在”这类观察句、趋势判断或现场见闻。"
      : null,
    `允许少量受控扩写：可以补${describeAllowedGenericExpansionScope()}；${describeAllowedGenericExpansionGuard()}`,
    ...generalSkeletonLines,
    isMultiThemeSelection(generationObligations) && themeLabelText
      ? `多主题时，正文里的主题块标题直接用已选主题名（${themeLabelText}）；不要改成【出行准备】【用火安全】这类动作小标题。`
      : null,
    closureSignals
      ? `结尾要给出可执行收束，例如：${closureSignals}。`
      : "结尾要给出可执行收束。",
    ...audienceBoundaryLines,
    "标题和正文都只用中文表达，不夹英文单词、整句外文或中英混写说明。",
    `不要自己补任务书没有的${describeUndeclaredSpecificDetailScope()}。`,
    "不要扩展到未声明的新主题。"
  ];
  if (forbiddenSceneFrameSummary) {
    lines.push(forbiddenSceneFrameSummary);
  } else if (forbiddenSceneFrames.length > 0) {
    lines.push(`不要使用这些场景或说法：${forbiddenSceneFrames.join("；")}。`);
  }

  return lines.join("\n");
}

function buildNaturalOutputText(generationObligations, packKind = null) {
  const outputContract = generationObligations?.outputContract || {};
  const maxActionCount = generationObligations?.outputContract?.maxActionPointCount || null;
  const bracketLabelGuidance = normalizePointText(generationObligations?.expressionPolicy?.bracketLabelGuidance);
  const themeLabelText = normalizePointText(generationObligations?.scenarioLabel);
  const firstDraftOutputMode = readPackFirstDraftOutputMode(packKind);
  if (packKind === "weekly_5m" || packKind === "holiday_30m") {
    return buildWeeklyOutputText({
      packKind,
      outputContract,
      scenarioLabelText: normalizePointText(generationObligations?.scenarioLabel),
      maxActionCount,
      bracketLabelGuidance,
      firstDraftOutputMode
    });
  }
  const lines = [];
  const selectedScenarioIds = Array.isArray(generationObligations?.selectedScenarioIds)
    ? generationObligations.selectedScenarioIds
    : [];

  lines.push(...buildGeneralPackTitlePromptLines({
    outputContract,
    selectedScenarioIds,
    firstDraftOutputMode
  }));
  lines.push(...buildGeneralPackPromptSkeletonLines({
    generationObligations,
    packKind,
    recipientMode: generationObligations?.audienceExecutionContract?.targetAudience === "guardians"
      ? "parent_group"
      : "student_oral",
    openingPrioritySummary: summarizeOpeningPrioritySignals(generationObligations),
    purpose: "output"
  }));
  if (selectedScenarioIds.length > 1 && bracketLabelGuidance) {
    lines.push(`这次多主题直接按这个结构写：${bracketLabelGuidance}`);
  }
  if (selectedScenarioIds.length > 1 && themeLabelText) {
    lines.push(`多主题时，主题块标题直接用已选主题名（${themeLabelText}）；不要改成【出行准备】【用火安全】这类动作小标题。`);
  }
  if (outputContract?.sectionLabelPolicy?.required === true) {
    lines.push("正文里的【】提示属于正式结构要求，不能省略，也不能和正文写在同一行。");
  }
  if (maxActionCount) {
    lines.push(`正文最多组织成 ${maxActionCount} 个主要行动点。`);
  }
  lines.push("不要使用 Markdown 标题。");

  return lines.join("\n");
}

function buildGeneralPackTitlePromptLines({
  outputContract = null,
  selectedScenarioIds = [],
  firstDraftOutputMode = "json_schema"
} = {}) {
  const titleExample = normalizePointText(outputContract?.titleExample);
  const isMultiTheme = Array.isArray(selectedScenarioIds) && selectedScenarioIds.length > 1;
  return [
    firstDraftOutputMode === "json_schema"
      ? "title 字段直接写成 {标题}，不要写成【】、引号或全角｛｝。"
      : "标题单独写成 {标题}，不要写成【】、引号或全角｛｝。",
    titleExample
      ? `标题要把花括号一起写出来，例如 ${titleExample}；不要只写去掉花括号的裸标题。`
      : "标题要把花括号一起写出来，不要只写去掉花括号的裸标题。",
    titleExample
      ? `标题语气参考：像${titleExample}这样直接点出重点，不要写成“安全提醒”一类空标题。`
      : null,
    isMultiTheme
      ? "这次是多主题提醒，标题要概括整组主题，不要缩成单一主题标题。"
      : "标题要直接点出这次主题，不要写成泛泛的“安全提醒”或“日常提醒”。",
    firstDraftOutputMode === "json_schema"
      ? "body 只放正文，不要在正文第一行重复标题，也不要把 JSON、字段名或包装对象写进 body。"
      : "正文第一行不要再重复标题，也不要把 JSON、字段名或包装对象写进正文。"
  ].filter(Boolean);
}

function buildCandidateReferenceText({ candidateCorePointCount }) {
  return candidateCorePointCount > 0
    ? "下面内容可作为自然表达参考，不要把它写成新的强制规则："
    : "";
}

function buildOptionalReferenceText(optionalSupportPointCount) {
  return optionalSupportPointCount > 0
    ? "如果需要补充，只能从下面内容里选，并且不要让正文超过主要行动点数量限制："
    : "";
}

function getThemeIdFromCorePoint(point = null) {
  const pointId = normalizePointText(point?.pointId);
  if (!pointId) {
    return "";
  }
  return pointId.split(".")[0] || "";
}

function buildGroupedRequiredCoverageText({
  generationObligations = null,
  packKind = null
} = {}) {
  const openingPriorityPointIds = new Set(
    Array.isArray(generationObligations?.openingPriorityRequired)
      ? generationObligations.openingPriorityRequired
        .map((point) => normalizePointText(point?.pointId))
        .filter(Boolean)
      : []
  );
  const requiredCorePoints = Array.isArray(generationObligations?.requiredWithoutOpeningPriority)
    ? generationObligations.requiredWithoutOpeningPriority.filter(Boolean)
    : Array.isArray(generationObligations?.requiredCorePoints)
      ? generationObligations.requiredCorePoints
        .filter(Boolean)
        .filter((point) => !openingPriorityPointIds.has(normalizePointText(point?.pointId)))
      : [];
  const selectedScenarioIds = uniqueTextList(
    Array.isArray(generationObligations?.selectedScenarioIds)
      ? generationObligations.selectedScenarioIds
      : []
  );
  if (requiredCorePoints.length === 0 || selectedScenarioIds.length <= 1) {
    return null;
  }

  const labelByScenarioId = new Map(
    selectedScenarioIds.map((scenarioId) => [
      scenarioId,
      resolveScenarioTitlePolicy(scenarioId)?.shortLabel || normalizePointText(scenarioId)
    ])
  );
  const groupedPoints = new Map(selectedScenarioIds.map((scenarioId) => [scenarioId, []]));
  const fallbackPoints = [];

  for (const point of requiredCorePoints) {
    const themeId = getThemeIdFromCorePoint(point);
    if (groupedPoints.has(themeId)) {
      groupedPoints.get(themeId).push(point);
    } else {
      fallbackPoints.push(point);
    }
  }

  const lines = [
    "【必须覆盖】",
    "下面这些主干动作点按主题分开讲，一个主题讲完整再换下一个："
  ];
  for (const scenarioId of selectedScenarioIds) {
    const points = groupedPoints.get(scenarioId) || [];
    if (points.length === 0) {
      continue;
    }
    lines.push(`【${labelByScenarioId.get(scenarioId) || scenarioId}】`);
    for (const point of points) {
      lines.push(`${normalizePointText(point.coreMeaning || point.semanticLabel || point.expressionHint)}。`);
    }
  }
  if (fallbackPoints.length > 0) {
    lines.push("【其他同主题动作】");
    for (const point of fallbackPoints) {
      lines.push(`${normalizePointText(point.coreMeaning || point.semanticLabel || point.expressionHint)}。`);
    }
  }
  return lines.join("\n");
}

function buildFirstDraftRendererPolicy({ policyId, sourceSetId, generationObligations, gradeBand, packKind, recipientMode }) {
  const requiredCorePointCount = Array.isArray(generationObligations?.requiredCorePoints)
    ? generationObligations.requiredCorePoints.length
    : 0;
  const candidateCorePointCount = Array.isArray(generationObligations?.candidateCorePoints)
    ? generationObligations.candidateCorePoints.length
    : 0;
  const optionalSupportPointCount = Array.isArray(generationObligations?.optionalSupportPoints)
    ? generationObligations.optionalSupportPoints.length
    : 0;
  const openingPriorityRequiredCount = collectOpeningPriorityPoints(generationObligations).length;
  const openingPrioritySummary = summarizeOpeningPrioritySignals(generationObligations);
  const promptStrategy = readPackPromptStrategy(packKind);
  const isGeneralMultiTheme = isLongformPackKind(packKind) && isMultiThemeSelection(generationObligations);
  const firstDraftOutputMode = readPackFirstDraftOutputMode(packKind);
  const requiresFirstDraftJsonContract = (
    packKind === "weekly_5m"
    || packKind === "holiday_30m"
  ) && firstDraftOutputMode === "json_schema";
  const includeCandidateReference = promptStrategy.includeCandidateReference !== false;
  const includeOptionalReference = promptStrategy.includeOptionalReference !== false;
  const coverageSections = [
    requiredCorePointCount > 0 ? "required_coverage" : null,
    includeCandidateReference && candidateCorePointCount > 0 ? "candidate_reference" : null,
    includeOptionalReference && optionalSupportPointCount > 0 ? "optional_reference" : null
  ].filter(Boolean);

  return {
    source: "pack_policy",
    schemaVersion: "tad_os_model_facing_renderer_policy_v1",
    policyId: `${policyId}.first_draft_renderer`,
    sourceSetId,
    rendererMode: "natural_task_brief",
    sectionTitleStyle: "hidden",
    sectionSeparator: "\n\n",
    arraySeparator: "、",
    systemMessage: "你是首稿生成器。请只依据任务书中声明的内容生成草稿，不引入任务书之外的新事实或新主题。",
    requiredSections: [
      "task_goal",
      openingPriorityRequiredCount > 0 ? "opening_priority" : null,
      ...coverageSections,
      "output_requirements",
      requiresFirstDraftJsonContract ? "output_json_contract" : null,
      "boundary_requirements",
      recipientMode === "parent_group" || packKind === "weekly_5m" || packKind === "holiday_30m"
        ? null
        : "audience_requirements"
    ].filter(Boolean),
    forbiddenModelFacingFields: [
      "obligationId",
      "pointId",
      "schemaVersion",
      "sourceSetId"
    ],
    traceFieldPolicy: {
      separated: true,
      traceFields: [
        "obligationId",
        "pointId",
        "schemaVersion",
        "sourceSetId"
      ]
    },
    sectionRenderers: [
      {
        sectionId: "task_goal",
        title: "自然写作目标",
        text: buildNaturalWritingGoalText({
          generationObligations,
          gradeBand,
          packKind,
          recipientMode,
          firstDraftOutputMode
        })
      },
      openingPriorityRequiredCount > 0
        ? {
            sectionId: "opening_priority",
            title: "开头优先提醒",
            text: "【开场前置信号】\n下面是当天事实或节点线索，只取意思带出，先点一下就回主题，不要整句照搬：",
            itemPath: "generation_obligations.openingPriorityRequired",
            itemPrefix: "",
            itemFields: [
              { path: "openingLeadExample" }
            ],
            itemTemplate: "{{openingLeadExample}}"
          }
        : null,
      {
        sectionId: "required_coverage",
        title: "自然覆盖",
        text: isGeneralMultiTheme && packKind === "holiday_30m"
          ? buildGroupedRequiredCoverageText({
            generationObligations,
            packKind
          })
          : "【必须覆盖】\n下面这些主干点都要落进正文，可以自然转述，但动作要点别说虚：",
        itemPath: isGeneralMultiTheme && packKind === "holiday_30m"
          ? null
          : "generation_obligations.requiredWithoutOpeningPriority",
        itemPrefix: isGeneralMultiTheme && packKind === "holiday_30m" ? null : "",
        itemFields: isGeneralMultiTheme && packKind === "holiday_30m"
          ? null
          : [
            { path: "coreMeaning" }
          ],
        itemTemplate: isGeneralMultiTheme && packKind === "holiday_30m"
          ? null
          : "{{coreMeaning}}。"
      },
      {
        sectionId: "candidate_reference",
        title: "候选参考",
        text: buildCandidateReferenceText({ candidateCorePointCount }),
        itemPath: "generation_obligations.candidate",
        itemPrefix: "",
        itemFields: [
          { path: "coreMeaning" }
        ],
        itemTemplate: "{{coreMeaning}}"
      },
      {
        sectionId: "optional_reference",
        title: "可选补充",
        text: buildOptionalReferenceText(optionalSupportPointCount),
        itemPath: "generation_obligations.optional",
        itemPrefix: "",
        itemFields: [
          { path: "coreMeaning" }
        ],
        itemTemplate: "{{coreMeaning}}"
      },
      {
        sectionId: "output_requirements",
        title: "成稿写法",
        text: buildNaturalOutputText(generationObligations, packKind)
      },
      requiresFirstDraftJsonContract
        ? {
            sectionId: "output_json_contract",
            title: "返回 JSON 合同",
            text: buildWeeklyFirstDraftJsonContractText({
              packKind,
              scenarioLabelText: normalizePointText(generationObligations?.scenarioLabel),
              outputContract: generationObligations?.outputContract || {}
            })
          }
        : null,
      {
        sectionId: "boundary_requirements",
        title: "表达要求",
        text: buildNaturalBoundaryText(generationObligations, packKind)
      },
      recipientMode === "parent_group" || packKind === "weekly_5m" || packKind === "holiday_30m"
        ? null
        : {
            sectionId: "audience_requirements",
            title: "受众口吻",
            text: "写给目标受众本人，直接、自然、可执行；不要转成管理通知。"
          }
    ].filter(Boolean)
  };
}

function buildRepairRendererPolicy({ policyId, sourceSetId, generationObligations, packKind = null }) {
  const structureGuidance = normalizePointText(generationObligations?.expressionPolicy?.structureGuidance);
  const bracketLabelGuidance = normalizePointText(generationObligations?.expressionPolicy?.bracketLabelGuidance);
  const selectedScenarioIds = Array.isArray(generationObligations?.selectedScenarioIds)
    ? generationObligations.selectedScenarioIds
    : [];
  const recipientMode = generationObligations?.audienceExecutionContract?.targetAudience === "guardians"
    ? "parent_group"
    : "student_oral";
  const isMultiTheme = selectedScenarioIds.length > 1;
  const requiresSectionLabel = generationObligations?.outputContract?.sectionLabelPolicy?.required === true;
  const themeLabelText = normalizePointText(generationObligations?.scenarioLabel);
  const promptStrategy = readPackPromptStrategy(packKind);
  const useCompactRepairPrompt = promptStrategy.compactRepairPrompt === true;
  const openingPrioritySummary = summarizeOpeningPrioritySignals(generationObligations);
  const dismissalRepairContract = packKind === "dismissal_1m" ? getDismissalRepairContract() : null;
  const dismissalRepairPolicy = dismissalRepairContract?.repairPolicy || {};
  const preferMinimalPatch = dismissalRepairPolicy.preferMinimalPatch === true;
  const forbidStyleHardeningOnSemanticPass = dismissalRepairPolicy.forbidStyleHardeningOnSemanticPass === true;
  const fullRegenerateOnlyWhenCollapsed = dismissalRepairPolicy.fullRegenerateOnlyWhenCollapsed === true;
  const isLongformPack = packKind === "weekly_5m" || packKind === "holiday_30m";
  return {
    source: "pack_policy",
    schemaVersion: "tad_os_model_facing_renderer_policy_v1",
    policyId: `${policyId}.repair_renderer`,
    sourceSetId,
    rendererMode: "structured_task_brief",
    sectionTitleStyle: "plain",
    sectionSeparator: "\n\n",
    arraySeparator: "、",
    systemMessage: "你是草稿修复器。请只修复检查指出的问题，保留已经满足任务书的内容。",
    requiredSections: [
      "repair_goal",
      "current_draft",
      "detected_issues",
      "repair_guidance",
      useCompactRepairPrompt ? null : "repair_scope",
      useCompactRepairPrompt ? null : "output_requirements",
      "output_json_contract"
    ].filter(Boolean),
    forbiddenModelFacingFields: [
      "obligationId",
      "pointId",
      "schemaVersion",
      "sourceSetId"
    ],
    traceFieldPolicy: {
      separated: true,
      traceFields: [
        "obligationId",
        "pointId",
        "schemaVersion",
        "sourceSetId"
      ]
    },
    sectionRenderers: [
      {
        sectionId: "repair_goal",
        title: "修复目标",
        text: isLongformPack
          ? buildWeeklyRepairGoalText({
              packKind,
              themeLabelText,
              selectedScenarioIds,
              hasWeatherOpeningPriority: openingPrioritySummary.hasWeatherOpeningPriority,
              hasEducationEventOpeningPriority: openingPrioritySummary.hasEducationEventOpeningPriority,
              openingLeadExamples: buildOpeningPriorityLeadExamples(generationObligations),
              themeForbiddenPhrases: uniqueTextList(
                Array.isArray(generationObligations?.themeStyleDetails?.forbiddenPhrases)
                  ? generationObligations.themeStyleDetails.forbiddenPhrases
                  : []
              ),
              outputContract: generationObligations?.outputContract || {},
              genericExpansionScopeText: describeAllowedGenericExpansionScope(),
              genericExpansionGuardText: describeAllowedGenericExpansionGuard(),
              includeGradeExpressionRepair: packKind === "holiday_30m",
              planDrivenRepair: true
            })
          : [
              "在不扩展新主题的前提下，修复当前草稿中未满足正式要求的部分。",
              "如果问题是 title_format_invalid，要优先把标题补成单独一行的中文花括号标题；正文里不要再混着留标题。因为这次返回的是 JSON，repairedDraft.title 字段本身就要写成 {标题}，不要只返回裸标题。",
              `如果问题是 opening_missing，要把开头修成自然起法：${buildPackKindOpeningLeadInstruction(packKind, {
                hasOpeningPriority: openingPrioritySummary.hasOpeningPriority,
                hasWeatherOpeningPriority: openingPrioritySummary.hasWeatherOpeningPriority,
                hasEducationEventOpeningPriority: openingPrioritySummary.hasEducationEventOpeningPriority
              })}`,
              openingPrioritySummary.hasEducationEventOpeningPriority
                ? "如果任务书给了当天教育节点，修的时候要把节点相关内容前置，再转回用户选择主题；不要只提一下节点名字就结束。"
                : null,
              packKind === "holiday_30m" && openingPrioritySummary.hasEducationEventOpeningPriority
                ? "如果开头已经点出了日期节点，但后面又接了一句“今天我们来讲”“今天专门提醒”“今天提醒大家的，就是”这类说明腔，就把这句折进后面的风险或动作句里，不要继续保留空解释。"
                : null,
              openingPrioritySummary.hasWeatherOpeningPriority
                ? "如果任务书给了当天天气前置提醒，修的时候要在前两句自然点出天气，并接上当前主题或相关动作；不要只留一句泛泛提醒。"
                : null,
              requiresSectionLabel
                ? "如果问题是 action_points_underdeveloped，要把每个【】段首提示和对应内容真正绑在一起；每个【】都必须单独起一行，不要只留标签，也不要把【】塞进一句话中间。"
                : "如果问题是 action_points_underdeveloped，要把每个【】小提醒和对应内容真正绑在一起；不要只留标签，不要把【】塞进一句话中间。",
              `不要误删正文里已经合规的通用扩写；如果它只是补${describeAllowedGenericExpansionScope()}，而且没有越界，就保留。${describeAllowedGenericExpansionGuard()}`,
              `如果问题是 language_mixing，要把英文单词、整句外文或中英混写说明改成自然中文，不要顺手补进新事实。${describeLanguageMixingExamples()}`,
              isMultiTheme
                ? `如果标题带入了未选主题词、额外空间词或别的场景标签，就把标题改回只概括已选主题${themeLabelText ? `（${themeLabelText}）` : ""}，不要顺手扩题。`
                : null,
              isMultiTheme
                ? `如果【】写成了动作小标题或风险小标题，就改回直接使用已选主题名${themeLabelText ? `（${themeLabelText}）` : ""}；每个主题块内部再承接对应动作点。`
                : null,
              isMultiTheme
                ? `如果本次是多主题提醒${themeLabelText ? `（${themeLabelText}）` : ""}，要把一个主题讲完整再换下一个主题，不要把不同主题揉进同一句。开场说明单独成段；每个主题块按“【具体主题】单独一行 + 下一行正文”重排，主题块之间空一行。`
                : null,
              buildAudienceDriftRepairLine({
                recipientMode,
                packKind,
                selectedScenarioIds
              }),
              `如果问题是 undeclared_specific_detail，要删掉任务书没给出的${describeUndeclaredSpecificDetailScope()}，再用任务书里已有动作补齐表达。${describeUndeclaredSpecificDetailExamples()}`,
              "如果问题是 grade_expression_weak，要把过硬、像条文摘抄的说法改成老师当场提醒式表达，但不能新增任务书之外的事实。"
            ].filter(Boolean).join("\n")
      },
      {
        sectionId: "current_draft",
        title: "当前草稿",
        fields: [
          { path: "currentDraft.title", label: "标题", optional: true },
          { path: "currentDraft.body", label: "正文" }
        ]
      },
      {
        sectionId: "detected_issues",
        title: "需要修复的问题",
        itemPath: "draftCheck.issues",
        itemPrefix: "- ",
        itemFields: [
          { path: "issueType", label: "问题类型" },
          { path: "severity", label: "严重程度", optional: true },
          { path: "linkedPointId", label: "关联点位", optional: true },
          { path: "repairHint", label: "修复提示" }
        ],
        itemTemplate: "{{issueType}}；{{repairHint}}"
      },
      isLongformPack ? {
        sectionId: "repair_plan",
        title: "修复计划",
        text: buildWeeklyRepairPlanExecutionText({
          packKind,
          themeLabelText,
          selectedScenarioIds,
          hasWeatherOpeningPriority: openingPrioritySummary.hasWeatherOpeningPriority,
          hasEducationEventOpeningPriority: openingPrioritySummary.hasEducationEventOpeningPriority,
          openingLeadExamples: buildOpeningPriorityLeadExamples(generationObligations),
          themeForbiddenPhrases: uniqueTextList(
            Array.isArray(generationObligations?.themeStyleDetails?.forbiddenPhrases)
              ? generationObligations.themeStyleDetails.forbiddenPhrases
              : []
          ),
          outputContract: generationObligations?.outputContract || {},
          includeGradeExpressionRepair: packKind === "holiday_30m"
        }),
        itemPath: "draftCheck.repairPlan.actions",
        itemPrefix: "- ",
        itemFields: [
          { path: "issueType", label: "问题类型" },
          { path: "targetPath", label: "修复位置" },
          { path: "instruction", label: "执行要求" }
        ],
        itemTemplate: "{{issueType}}；{{targetPath}}；{{instruction}}"
      } : null,
      {
        sectionId: "repair_guidance",
        title: "修复指引",
        fields: [
          { path: "draftCheck.repairInstruction", label: "检查器修复指引", optional: true }
        ],
        text: [
          preferMinimalPatch
            ? "优先做定点修补，不整篇重写；把已经合格的句子尽量保留。"
            : "按问题影响范围修复，但不要无故整篇重写。",
          forbidStyleHardeningOnSemanticPass
            ? "如果原稿语义已经过关，只是说法不够顺，不要把自然表达修成更硬的合同句。"
            : null,
          fullRegenerateOnlyWhenCollapsed
            ? "只有当前草稿明显塌掉、标题正文失序或无法局部修补时，才允许大段重写；不要为了省事整篇改写。"
            : null,
          !useCompactRepairPrompt && structureGuidance
            ? `这次的表达重心可以继续贴着这层意思修：${structureGuidance}`
            : null,
          !useCompactRepairPrompt && bracketLabelGuidance
            ? (requiresSectionLabel
              ? `这次【】段首提示属于正式结构要求，继续按这个结构整理：${bracketLabelGuidance}`
              : `如果保留【】小提醒，就继续按这次的方式整理：${bracketLabelGuidance}`)
            : null,
          !useCompactRepairPrompt
            ? "正文开头仍要先称呼，再自然带出当前主题或风险；如果任务书给了当天事实，要在前两句里顺带点出，但不要只报背景，不要一上来只堆动作点。"
            : null,
          isMultiTheme && !useCompactRepairPrompt
            ? "多主题时，一个主题一小段；先把上一个主题收住，再用一句过渡切到下一个主题。开场说明单独成段，不要和【主题】或正文挤成一个连续大段。"
            : null,
          !useCompactRepairPrompt && requiresSectionLabel
            ? "【】段首提示属于正式结构要求：每个【】单独起一行，下一行马上接这一段说明；不要把【】插在一句中间。"
            : (!useCompactRepairPrompt
              ? "如果用了【】小提醒，每个【】单独起一行，下一行马上接这一段说明；不要把【】插在一句中间。"
              : null)
        ].filter(Boolean).join("\n")
      },
      useCompactRepairPrompt
        ? null
        : {
            sectionId: "repair_scope",
            title: "修复范围",
            fields: [
              { path: "repairDecision.syncRepairAllowed", label: "允许同步修复" },
              { path: "repairDecision.maxRepairRounds", label: "最多修复轮次" }
            ]
          },
      useCompactRepairPrompt
        ? null
        : {
            sectionId: "output_requirements",
            title: "输出要求",
            fields: buildOutputRequirementFields({
              pathPrefix: "formalObligations.generation.outputContract",
              generationObligations
            })
          },
      {
        sectionId: "output_json_contract",
        title: "输出 JSON 合同",
        text: isLongformPack
          ? buildWeeklyRepairJsonContractText({
              packKind,
              scenarioLabelText: themeLabelText,
              outputContract: generationObligations?.outputContract || {}
            })
          : [
              "只返回一个合法 JSON 对象，不要输出 Markdown、解释文字、代码块或额外说明。",
              "顶层必须同时包含 repairedDraft 和 repairDraftCheck。",
              "repairedDraft 里必须包含 title 和 body；repairDraftCheck 里必须包含 checkResult。",
              "repairedDraft.title 直接写成 {标题}，body 只放正文；不要把整个 JSON 再包成字符串塞进 repairedDraft.body。",
              "如果当前草稿正文第一行已经像标题，但标题字段缺失，要把第一行拆到 repairedDraft.title，剩余内容放到 repairedDraft.body，不要把标题继续留在 body 里。",
              "repairDraftCheck.checkResult 至少给出 status 和 issues；如果阻断点已经清掉，就回 status=\"pass\" 且 issues=[]。",
              `如果当前草稿夹了整句英文、明显外文提示语或中英混写说明，修复后必须全部改回自然中文。${describeLanguageMixingExamples()}`,
              `如果正文里出现任务书没有给出的具体数字、米数、秒数、次数、品牌、摊位、车型、游戏或玩具画面，修复后也必须删掉，不要换一种说法继续保留。${describeUndeclaredSpecificDetailExamples()}`,
              "不要在 JSON 结尾追加多余字符，也不要把包装对象或字段名写进 body。"
            ].join("\n")
      }
    ].filter(Boolean)
  };
}

function buildDraftCheckRendererPolicy({ policyId, sourceSetId, generationObligations = null, gradeBand = null, packKind = null }) {
  const selectedScenarioIds = Array.isArray(generationObligations?.selectedScenarioIds)
    ? generationObligations.selectedScenarioIds
    : [];
  const isLongformPack = packKind === "weekly_5m" || packKind === "holiday_30m";
  const longformPromptProfile = readLongformPackPromptProfile(packKind);
  const useCompactLongformDraftCheck = longformPromptProfile.compactBoundaryContract === true;
  const themeLabelText = normalizePointText(generationObligations?.scenarioLabel);
  const openingPrioritySummary = summarizeOpeningPrioritySignals(generationObligations);
  const requiresSectionLabel = generationObligations?.outputContract?.sectionLabelPolicy?.required === true;
  const structureGuidance = normalizePointText(generationObligations?.expressionPolicy?.structureGuidance);
  const bracketLabelGuidance = normalizePointText(generationObligations?.expressionPolicy?.bracketLabelGuidance);
  const multiThemeNote = selectedScenarioIds.length > 1
    ? `本次已选主题为：${selectedScenarioIds.join("、")}。每个已选主题至少要有一个对应核心点真正落进正文，不能只写其中一个主题就判通过。`
    : null;
  const openingForbiddenExamples = buildPackKindOpeningForbiddenPromptExamples(packKind);
  const audienceBoundaryLines = generationObligations?.audienceExecutionContract?.targetAudience === "students"
    ? buildStudentOralAudienceBoundaryLines({
      packKind,
      selectedScenarioIds
    })
    : [];

  return {
    source: "pack_policy",
    schemaVersion: "tad_os_model_facing_renderer_policy_v1",
    policyId: `${policyId}.draft_check_renderer`,
    sourceSetId,
    rendererMode: "structured_task_brief",
    sectionTitleStyle: "plain",
    sectionSeparator: "\n\n",
    arraySeparator: "、",
    systemMessage: "你是草稿检查器。请只根据任务书检查当前草稿是否满足正式要求。只标记真正影响交付的阻断问题，只返回 JSON 检查结果，必须包含 status 和 issues。",
    requiredSections: [
      "current_draft",
      "required_coverage",
      "acceptance_notes",
      isLongformPack ? "repair_plan_output" : null
    ].filter(Boolean),
    forbiddenModelFacingFields: [
      "obligationId",
      "pointId",
      "schemaVersion",
      "sourceSetId"
    ],
    traceFieldPolicy: {
      separated: true,
      traceFields: [
        "obligationId",
        "pointId",
        "schemaVersion",
        "sourceSetId"
      ]
    },
    sectionRenderers: [
      {
        sectionId: "current_draft",
        title: "当前草稿",
        fields: [
          { path: "currentDraft.title", label: "标题", optional: true },
          { path: "currentDraft.body", label: "正文" }
        ]
      },
      {
        sectionId: "required_coverage",
        title: "最低必须核对",
        text: "只核对下面这些主干点有没有真正落进正文；自然转述可以通过，但动作和风险关系不能说空。",
        itemPath: "formalObligations.validation.requiredPoints",
        itemPrefix: "- ",
        itemFields: [
          { path: "coreMeaning" },
          { path: "expressionHint", label: "表达参考", optional: true }
        ],
        itemTemplate: "{{coreMeaning}}",
        emptyText: "本次没有阻断级核心点，但仍需检查候选参考和表达要求。"
      },
      {
        sectionId: "acceptance_notes",
        title: "验收口径",
        text: (packKind === "weekly_5m" || packKind === "holiday_30m")
          ? buildWeeklyDraftCheckNotes({
              packKind,
              scenarioLabelText: normalizePointText(generationObligations?.scenarioLabel),
              selectedScenarioIds,
              hasOpeningPriority: openingPrioritySummary.hasOpeningPriority,
              hasWeatherOpeningPriority: openingPrioritySummary.hasWeatherOpeningPriority,
              hasEducationEventOpeningPriority: openingPrioritySummary.hasEducationEventOpeningPriority,
              forbiddenOpeningExamples: openingForbiddenExamples,
              openingLeadExamples: buildOpeningPriorityLeadExamples(generationObligations),
              themeForbiddenPhrases: uniqueTextList(
                Array.isArray(generationObligations?.themeStyleDetails?.forbiddenPhrases)
                  ? generationObligations.themeStyleDetails.forbiddenPhrases
                  : []
              ),
              outputContract: generationObligations?.outputContract || {},
              genericExpansionScopeText: describeAllowedGenericExpansionScope(),
              genericExpansionGuardText: describeAllowedGenericExpansionGuard()
            })
          : [
              buildPackKindOpeningAcceptanceNote(packKind, {
                hasOpeningPriority: openingPrioritySummary.hasOpeningPriority,
                hasWeatherOpeningPriority: openingPrioritySummary.hasWeatherOpeningPriority,
                hasEducationEventOpeningPriority: openingPrioritySummary.hasEducationEventOpeningPriority
              }),
              openingForbiddenExamples.length > 0
                ? `不要把${formatQuotedList(openingForbiddenExamples)}这类空过门话当成开场通过条件。`
                : null,
              "结尾只要形成行动提醒、记忆提醒或求助提醒即可。",
              "核心点可以自然表达，但不能把动作和风险关系说空。",
              `如果标题或正文夹了整句英文、明显外文提示语，或整段中英混写说明，直接标记 issueType=language_mixing，并判定为 fail。${describeLanguageMixingExamples()}`,
              `如果正文出现任务书没有给出的${describeUndeclaredSpecificDetailScope()}，直接标记 issueType=undeclared_specific_detail，并判定为 fail。${describeUndeclaredSpecificDetailExamples()}`,
              "不要把更正式、更完整的通知文风当作通过条件。",
              `如果正文只是为了讲清风险，补了${describeAllowedGenericExpansionScope()}，并且没有超出任务范围，不能按 undeclared_specific_detail 误判。${describeAllowedGenericExpansionGuard()}`,
              selectedScenarioIds.length > 1
                ? `多主题时，标题只能概括已选主题${themeLabelText ? `（${themeLabelText}）` : ""}；如果标题冒出未选主题词、未声明场景词或额外空间词，直接判 fail。`
                : null,
              selectedScenarioIds.length > 1
                ? `多主题时，【】里直接写已选主题名${themeLabelText ? `（${themeLabelText}）` : ""}；如果写成【出行准备】【用火安全】这类动作小标题，也直接判 fail。`
                : null,
              selectedScenarioIds.length > 1
                ? (requiresSectionLabel
                  ? "多主题时，每个主题都要单独成段；每个主题块都必须带一个【具体主题】单独一行，并且只带起本主题对应正文。"
                  : "多主题时，每个主题都要单独成段；如果用了【】提示词，每个【】必须单独一行，并且只带起本主题对应正文。")
                : null,
              ...audienceBoundaryLines,
              multiThemeNote
            ].filter(Boolean).join("\n"),
        fields: [
          !useCompactLongformDraftCheck && structureGuidance
            ? { path: "formalObligations.generation.expressionPolicy.structureGuidance", label: "本次主题表达重心" }
            : null,
          !useCompactLongformDraftCheck && bracketLabelGuidance
            ? { path: "formalObligations.generation.expressionPolicy.bracketLabelGuidance", label: "本次结构提示" }
            : null
        ].filter(Boolean)
      },
      isLongformPack ? {
        sectionId: "repair_plan_output",
        title: "repairPlan 输出",
        text: buildWeeklyRepairPlanOutputText({
          packKind,
          scenarioLabelText: normalizePointText(generationObligations?.scenarioLabel),
          selectedScenarioIds,
          hasWeatherOpeningPriority: openingPrioritySummary.hasWeatherOpeningPriority,
          hasEducationEventOpeningPriority: openingPrioritySummary.hasEducationEventOpeningPriority,
          openingLeadExamples: buildOpeningPriorityLeadExamples(generationObligations),
          themeForbiddenPhrases: uniqueTextList(
            Array.isArray(generationObligations?.themeStyleDetails?.forbiddenPhrases)
              ? generationObligations.themeStyleDetails.forbiddenPhrases
              : []
          ),
          outputContract: generationObligations?.outputContract || {},
          includeGradeExpressionRepair: packKind === "holiday_30m"
        })
      }
        : null
    ].filter(Boolean)
  };
}

function buildFinisherRendererPolicy({ policyId, sourceSetId, generationObligations, packKind = null }) {
  const isDismissalPack = packKind === "dismissal_1m";
  const openingPrioritySummary = summarizeOpeningPrioritySignals(generationObligations);
  const structureGuidance = normalizePointText(generationObligations?.expressionPolicy?.structureGuidance);
  const bracketLabelGuidance = normalizePointText(generationObligations?.expressionPolicy?.bracketLabelGuidance);
  const themeToneBoundaryHint = normalizePointText(generationObligations?.themeStyleDetails?.toneBoundaryHint);
  const themeForbiddenPhrases = uniqueTextList(
    Array.isArray(generationObligations?.themeStyleDetails?.forbiddenPhrases)
      ? generationObligations.themeStyleDetails.forbiddenPhrases
      : []
  );
  const selectedScenarioIds = Array.isArray(generationObligations?.selectedScenarioIds)
    ? generationObligations.selectedScenarioIds
    : [];
  const isMultiTheme = selectedScenarioIds.length > 1;
  const themeLabelText = normalizePointText(generationObligations?.scenarioLabel);
  const isWeeklySingleTheme = packKind === "weekly_5m" && !isMultiTheme;
  const weeklySingleThemeContract = isWeeklySingleTheme
    ? readWeekly5mSharedContract({
        scenarioLabelText: themeLabelText,
        outputContract: generationObligations?.outputContract || {}
      })
    : null;
  const weeklySingleThemeRange = Array.isArray(
    weeklySingleThemeContract?.segmentation?.singleThemeParagraphBlockRange
  )
    ? weeklySingleThemeContract.segmentation.singleThemeParagraphBlockRange
    : null;
  const weeklySingleThemeMiddleRange = Array.isArray(weeklySingleThemeRange)
    ? [
        Math.max(1, weeklySingleThemeRange[0] - 2),
        Math.max(Math.max(1, weeklySingleThemeRange[0] - 2), weeklySingleThemeRange[1] - 2)
      ]
    : null;
  const requiresSectionLabel = generationObligations?.outputContract?.sectionLabelPolicy?.required === true;
  const dismissalValidationContract = isDismissalPack ? getDismissalValidationContract() : null;
  const semanticFlexibleRulesMustAcceptNaturalParaphrase = dismissalValidationContract?.passPolicy?.semanticFlexibleRulesMustAcceptNaturalParaphrase === true;
  const openingForbiddenExamples = buildPackKindOpeningForbiddenPromptExamples(packKind);
  const audienceBoundaryLines = generationObligations?.audienceExecutionContract?.targetAudience === "students"
    ? buildStudentOralAudienceBoundaryLines({
      packKind,
      selectedScenarioIds
    })
    : [];
  return {
    source: "pack_policy",
    schemaVersion: "tad_os_model_facing_renderer_policy_v1",
    policyId: `${policyId}.finisher_renderer`,
    sourceSetId,
    rendererMode: "structured_task_brief",
    sectionTitleStyle: "plain",
    sectionSeparator: "\n\n",
    arraySeparator: "、",
    systemMessage: "你是最终整理器。请在不改变正式要求和受众要求的前提下，整理成可交付版本。",
    requiredSections: [
      "finisher_goal",
      "current_draft",
      "delivery_requirement",
      "style_preservation",
      "output_json_contract",
      "output_requirements"
    ],
    forbiddenModelFacingFields: [
      "obligationId",
      "pointId",
      "schemaVersion",
      "sourceSetId"
    ],
    traceFieldPolicy: {
      separated: true,
      traceFields: [
        "obligationId",
        "pointId",
        "schemaVersion",
        "sourceSetId"
      ]
    },
    sectionRenderers: [
      {
        sectionId: "finisher_goal",
        title: "整理目标",
        text: "保留当前草稿的安全提醒主旨，做最终表达整理。"
      },
      {
        sectionId: "current_draft",
        title: "当前草稿",
        fields: [
          { path: "currentDraft.title", label: "标题", optional: true },
          { path: "currentDraft.body", label: "正文" }
        ]
      },
      {
        sectionId: "delivery_requirement",
        title: "交付要求",
        fields: [
          { path: "deliveryDecision.mode", label: "交付模式" }
        ]
      },
      {
        sectionId: "style_preservation",
        title: "表达保持",
        text: [
          "优先保留当前草稿自然、直接、像老师说话的口吻，只做轻量整理，不要改成正式通知腔。",
          structureGuidance ? `这次的表达重心可以继续贴着这层意思整理：${structureGuidance}` : null,
          bracketLabelGuidance
            ? (requiresSectionLabel
              ? `【】段首提示属于正式结构要求，继续按这个结构整理：${bracketLabelGuidance}`
              : `如果保留【】小提醒，就继续按这个结构整理：${bracketLabelGuidance}`)
            : null,
          themeToneBoundaryHint
            ? `这次主题还有一条表达要求要继续守住：${themeToneBoundaryHint}`
            : null,
          themeForbiddenPhrases.length > 0
            ? `不要保留或改写回${formatQuotedList(themeForbiddenPhrases.slice(0, 6))}这类说法。`
            : null,
          `开头整理时继续守住这条：${buildPackKindOpeningLeadInstruction(packKind, {
            hasOpeningPriority: openingPrioritySummary.hasOpeningPriority,
            hasWeatherOpeningPriority: openingPrioritySummary.hasWeatherOpeningPriority,
            hasEducationEventOpeningPriority: openingPrioritySummary.hasEducationEventOpeningPriority
          })}`,
          openingForbiddenExamples.length > 0
            ? `如果开场只有天气、节日、风险词，或者夹着“老师讲几件事”“大家记清楚”或${formatQuotedList(openingForbiddenExamples)}这类空泛过门话，可以把它改得更贴近当前主题、风险或提醒目的，但不要新增任务书之外的事实。`
            : null,
          openingPrioritySummary.hasEducationEventOpeningPriority
            ? "如果当前草稿命中了当天教育节点，整理时要把节点相关内容稳稳放在前面，再转回用户选择主题，不要把节点只剩成一句空开场。"
            : null,
          packKind === "holiday_30m" && openingPrioritySummary.hasEducationEventOpeningPriority
            ? "如果开头已经点了日期节点，整理时下一句直接落到本次最该防的风险、要点或动作上；不要保留“今天我们来讲”“今天专门提醒”这类说明腔。"
            : null,
          openingPrioritySummary.hasWeatherOpeningPriority
            ? "如果当前草稿命中了当天天气前置提醒，整理时要把天气留在开头前两句，并和当前主题或相关动作连起来，不要只留一句泛提醒。"
            : null,
          semanticFlexibleRulesMustAcceptNaturalParaphrase
            ? "如果当前草稿已经把同一层意思自然说清，就不要为了整齐把它整理成更硬的合同句。"
            : null,
          `标题和正文都保持纯中文，不要保留英文单词、整句外文或中英混写说明。${describeLanguageMixingExamples()}`,
          "最终标题必须保留成 {标题}，并继续放在 finalDraft.title 字段里；不要改成全角｛｝、【】、引号、书名号或普通文本。",
          "如果标题只是“安全提醒”“日常提醒”“安全日常提醒”“安全当场提醒”，或写成“XX安全提醒”“XX当场提醒”、出现“安全安全提醒”这类重复标题，整理时要改成能直接点出本次重点的标题。",
          requiresSectionLabel
            ? "【】段首提示属于正式结构要求：每个【】都要真正带起对应内容，并且单独起一行；不要空挂在前面，也不要插在一句话正中间。"
            : "如果用了【】小提醒，每个【】都要真正带起对应内容，并且单独起一行；不要空挂在前面，也不要插在一句话正中间。",
          "如果当前草稿出现“【小提醒】后面直接接整句”的一行连写，整理时要拆成两行，不要保留成一行。",
          isDismissalPack
            ? "结尾只留一句收束，不要把多个候选结尾拼在一起。"
            : null,
          isMultiTheme
            ? `如果本次是多主题提醒${themeLabelText ? `（${themeLabelText}）` : ""}，要按主题分成独立小段；一个主题讲完再切下一个，主题之间加一句很短的过渡，不要混写。主题段首要写成【具体主题】，不要只写【主题】。`
            : null,
          isMultiTheme
            ? "开场段整理完后要先空一行，再进入第一个【具体主题】；不要把开场尾句和第一个主题块连在一起。"
            : null,
          packKind === "holiday_30m" && !isMultiTheme
            ? "同一主题内部如果几段只是换个说法重新报题，整理时把它们拉成递进关系：先讲直接风险，再讲常见变体或诱导，最后讲脱身、求助或总提醒；不要保留讲义式平铺。"
            : null,
          isWeeklySingleTheme
            ? `如果本次是单主题 weekly_5m，最终正文要整理成清楚的自然分段：开场单独一段，重点拆成 ${weeklySingleThemeMiddleRange ? `${weeklySingleThemeMiddleRange[0]} 到 ${weeklySingleThemeMiddleRange[1]}` : "若干"} 个小段，最后再用一句收束单独成段；段与段之间空一行。`
            : null,
          isWeeklySingleTheme
            ? "单主题里如果有多个动作点，可以把相近动作并到同一个重点段，但不要把所有动作点都压成一整段，也不要把开场和动作点挤在同一段。"
            : null,
          "如果当前草稿像规则摘抄、条文复述或口令堆叠，可以把说法整理得更像老师当场提醒，但不要改掉正式动作要求。",
          `如果当前草稿里有合规的通用扩写，可以保留；例如${describeAllowedGenericExpansionScope()}。${describeAllowedGenericExpansionGuard()}`,
          `如果当前草稿保留了任务书没有的装备、身份、应急处置、路线细节、现场见闻、具体数字、米数、秒数、次数、品牌、摊位、车型或游戏化画面，整理时要删掉，不要换一种说法继续保留。${describeUndeclaredSpecificDetailExamples()}`,
          ...audienceBoundaryLines,
          isDismissalPack && !openingPrioritySummary.hasOpeningPriority
            ? "如果任务书没有给当天事实，整理时不要保留或补出“最近天气越来越热了”“今天路上车特别多”“这两天大家都要出去玩”这类当前背景。"
            : null,
          isDismissalPack
            ? "不要保留或补出“放学”“离校”“回家”“到家”“刚放学”“排队往外走”“出了校门”“平平安安到家”“回家以后再注意”这类离校或到家场景。"
            : null,
          "整理后的正文只保留最终提醒内容，不要把 JSON、字段名或包装对象写进正文。"
        ].filter(Boolean).join("\n")
      },
      {
        sectionId: "output_requirements",
        title: "输出要求",
        fields: buildFinisherOutputRequirementFields({
          generationObligations,
          packKind
        })
      },
      {
        sectionId: "output_json_contract",
        title: "输出 JSON 合同",
        text: [
          "只返回一个合法 JSON 对象，不要输出 Markdown、解释文字、代码块或多余标点。",
          "顶层必须包含 finalDraft，finalDraft 里必须包含 title 和 body。",
          "finalDraft.title 直接写成 {标题}，body 只放正文；不要把标题继续塞回正文第一行，也不要把包装对象写进 body。",
          "finalDraft.title 不能只是“安全提醒”“日常提醒”“安全当场提醒”，也不要写成“XX安全提醒”“XX当场提醒”或出现“安全安全提醒”。",
          isDismissalPack
            ? "如果标题或正文出现“放学、离校、回家、到家”这类被禁止的场景词，finalDraft 里必须删掉并改成中性提醒表述。"
            : null,
          ...audienceBoundaryLines.map((line) => `finalDraft 里也要继续守住：${line}`),
          themeForbiddenPhrases.length > 0
            ? `finalDraft 里也不要出现${formatQuotedList(themeForbiddenPhrases.slice(0, 6))}这类说法。`
            : null,
          "如果开头只有背景，没有带出当前主题或风险，要在 finalDraft.body 开头补成完整开场。",
          "如果正文里有“【小提醒】后面直接接整句”的一行连写，finalDraft.body 里必须拆成两行：先【小提醒】，下一行再写说明。",
          `finalDraft.title 和 finalDraft.body 只保留中文表达，不要夹英文单词、整句外文或中英混写说明。${describeLanguageMixingExamples()}`,
          isMultiTheme
            ? "如果本次是多主题提醒，finalDraft.body 里要按主题分小段，先讲完一个主题再讲下一个，不要混在同一句；每个主题都要写成【具体主题】单独一行。"
            : null,
          isMultiTheme
            ? "如果本次是多主题提醒，开场段之后要先空一行，再开始第一个【具体主题】。"
            : null,
          isWeeklySingleTheme
            ? "如果本次是单主题 weekly_5m，finalDraft.body 至少拆成开场段、若干重点段、收束段，段与段之间空一行；不要整篇只剩一大段。"
            : null,
          requiresSectionLabel
            ? "【】段首提示属于正式结构要求：每个【】单独起一行，不要插在一句中间。"
            : (isDismissalPack
              ? "如果用了【】小提醒，每个【】单独起一行，不要插在一句中间。"
              : null),
          isDismissalPack
            ? "结尾只保留一句收束，不要把多个候选结尾拼在一起。"
            : null,
          `允许保留合规的通用扩写；例如${describeAllowedGenericExpansionScope()}。${describeAllowedGenericExpansionGuard()}`,
          "不要把任务书没有的装备、身份、应急处置、路线细节、现场见闻、具体数字、米数、秒数、次数、品牌、摊位、车型或游戏化画面带进 finalDraft.body。",
          "不要在 JSON 结尾额外追加多余字符，也不要把包装对象写进 body。"
        ].filter(Boolean).join("\n")
      }
    ]
  };
}

function buildPackRuntimePolicy({
  generationObligations,
  validationObligations,
  packKind,
  recipientMode,
  gradeBand,
  conditionalObligationPolicy = null
}) {
  const policyId = [
    "school_safety_v2_policy",
    packKind,
    recipientMode,
    PACK_VERSION
  ].join(".");
  const sourceSetId = generationObligations.source.sourceSetId;
  const runtimeProfile = getSchoolPackKindRuntimeProfile(packKind) || {};
  const runtimeStrategy = runtimeProfile.runtimeStrategy || {};
  const firstDraftOutputMode = runtimeStrategy.firstDraftOutputMode || "json_schema";
  const firstDraftStructuredOutputMode = runtimeStrategy.firstDraftStructuredOutputMode || "json_schema";
  const firstDraftUsesTextMode = firstDraftOutputMode === "text";
  const runtimeStrategyPack = {
    source: "pack_policy",
    schemaVersion: "tad_os_runtime_strategy_pack_v1",
    policyId: `${policyId}.runtime_strategy_pack`,
    sourceSetId,
    version: PACK_VERSION,
    strategyWeight: runtimeStrategy.strategyWeight || "standard",
    orchestrationMode: "validated_release_pipeline",
    guardrail: {
      source: "pack_policy",
      schemaVersion: "tad_os_runtime_strategy_guardrail_v1",
      policyId: `${policyId}.runtime_strategy_guardrail`,
      sourceSetId,
      version: PACK_VERSION,
      mode: "strict_block",
      postFinisherCheckMode: runtimeStrategy.postFinisherCheckMode || "always",
      blockOnFailure: true,
      postFinisherCheckRequired: true,
      blockingIssueTypes: validationObligations.blockingIssueTypes,
      structuredOutputRequired: true,
      schemaValidationMode: "hard_fail",
      missingContractHandling: "fail_closed"
    },
    delivery: {
      source: "pack_policy",
      schemaVersion: "tad_os_runtime_strategy_delivery_v1",
      policyId: `${policyId}.runtime_strategy_delivery`,
      sourceSetId,
      version: PACK_VERSION,
      mode: "strict_block",
      finalReleaseMode: "release_after_validation",
      returnDiagnostics: true,
      releaseMode: "release_after_validation",
      releaseRequiresValidationPass: true,
      finisherExecutionMode: "deterministic_finalize",
      draftPassStatuses: ["pass"],
      repairTriggerStatuses: ["fail"]
    },
    latency: {
      source: "pack_policy",
      schemaVersion: "tad_os_runtime_strategy_latency_v1",
      policyId: `${policyId}.runtime_strategy_latency`,
      sourceSetId,
      version: PACK_VERSION,
      profile: runtimeStrategy.latencyProfile || "standard",
      strategyWeight: runtimeStrategy.strategyWeight || "standard",
      targetP95Ms: runtimeStrategy.targetP95Ms || 120000,
      firstDraftBudgetMs: runtimeStrategy.firstDraftBudgetMs || 60000,
      draftCheckBudgetMs: runtimeStrategy.draftCheckBudgetMs || 30000,
      validationBudgetMs: runtimeStrategy.validationBudgetMs || 30000,
      repairBudgetMs: runtimeStrategy.repairBudgetMs || 60000,
      syncRepairBudgetMs: runtimeStrategy.syncRepairBudgetMs || 60000,
      finisherBudgetMs: runtimeStrategy.finisherBudgetMs || 60000,
      maxTotalRuntimeMs: runtimeStrategy.maxTotalRuntimeMs || 220000,
      maxRepairRounds: runtimeStrategy.maxRepairRounds || 2
    },
    outputContract: {
      source: "pack_policy",
      schemaVersion: "tad_os_runtime_strategy_output_contract_v1",
      policyId: `${policyId}.runtime_strategy_output_contract`,
      sourceSetId,
      version: PACK_VERSION,
      mode: "strict_structured_output",
      strictStructuredOutput: true,
      postFinisherValidationRequired: true,
      requireTitle: true,
      requireBody: true,
      schemaValidationMode: "hard_fail",
      firstDraftOutputMode,
      draftCheckOutputMode: "json_schema",
      repairOutputMode: "json_schema",
      finisherOutputMode: "json_schema"
    },
    recovery: {
      source: "pack_policy",
      schemaVersion: "tad_os_runtime_strategy_recovery_v1",
      policyId: `${policyId}.runtime_strategy_recovery`,
      sourceSetId,
      version: PACK_VERSION,
      mode: "repair_before_block",
      onProviderFailure: "fail_closed",
      onTimeout: "fail_closed",
      onSchemaFailure: "retry_repair_once",
      maxRepairRounds: runtimeStrategy.maxRepairRounds || 2,
      repairEnabled: true,
      activationPolicy: {
        statuses: ["fail"],
        issueCountFields: ["blockingIssueCount"],
        requiresRepairInstruction: false
      }
    },
    transitionPolicy: {
      draftPassStatuses: ["pass"],
      repairTriggerStatuses: ["fail"],
      releaseRequiresValidationPass: true,
      finisherExecutionMode: "deterministic_finalize"
    },
    latencyTargets: {
      targetP95Ms: runtimeStrategy.targetP95Ms || 120000,
      firstDraftBudgetMs: runtimeStrategy.firstDraftBudgetMs || 60000,
      validationBudgetMs: runtimeStrategy.draftCheckBudgetMs || 30000,
      syncRepairBudgetMs: runtimeStrategy.syncRepairBudgetMs || 60000,
      maxTotalRuntimeMs: runtimeStrategy.maxTotalRuntimeMs || 220000
    },
    nodeStrategies: {
      firstDraft: {
        provider: "pack_declared_llm",
        modelName: "pack_declared_first_draft_model",
        mode: runtimeStrategy.firstDraftMode || null,
        executionMode: runtimeStrategy.firstDraftMode || null,
        workloadClass: runtimeStrategy.strategyWeight || "standard",
        thinkingType: "disabled",
        reasoningMode: "disabled",
        timeoutMs: runtimeStrategy.firstDraftBudgetMs || 60000,
        maxTokens: runtimeStrategy.firstDraftMaxTokens || 1200,
        outputMode: firstDraftOutputMode,
        structuredOutputMode: firstDraftStructuredOutputMode,
        structuredOutput: buildStructuredOutputContract({
          policyId,
          sourceSetId,
          nodeName: "first_draft",
          responseSchema: firstDraftUsesTextMode ? null : buildDraftSchema({ packKind }),
          outputMode: firstDraftUsesTextMode ? "plain_text" : "structured_json",
          responseFormat: firstDraftUsesTextMode ? "text" : "json_schema",
          providerOptions: firstDraftUsesTextMode
            ? null
            : {
              textCoercion: {
                mode: "brace_title_body_or_json_string"
              }
            },
          strict: true
        })
      },
      draftCheck: {
        provider: "pack_declared_llm",
        modelName: "pack_declared_draft_check_model",
        mode: runtimeStrategy.draftCheckMode || null,
        executionMode: runtimeStrategy.draftCheckMode || null,
        workloadClass: runtimeStrategy.strategyWeight === "lightweight" ? "lightweight" : "standard",
        thinkingType: "disabled",
        reasoningMode: "disabled",
        timeoutMs: runtimeStrategy.draftCheckBudgetMs || 30000,
        maxTokens: runtimeStrategy.draftCheckMaxTokens || 360,
        outputMode: "json_schema",
        structuredOutputMode: "json_schema",
        passThroughStatuses: ["pass"],
        blockStatuses: ["fail"],
        semanticCheck: runtimeStrategy.semanticCheck || null,
        structuredOutput: buildStructuredOutputContract({
          policyId,
          sourceSetId,
          nodeName: "draft_check",
          responseSchema: buildDraftCheckSchema()
        })
      },
      repair: {
        provider: "pack_declared_llm",
        modelName: "pack_declared_repair_model",
        mode: runtimeStrategy.repairMode || null,
        executionMode: runtimeStrategy.repairMode || null,
        workloadClass: runtimeStrategy.strategyWeight || "standard",
        syncRepairAllowed: true,
        thinkingType: "disabled",
        reasoningMode: "disabled",
        timeoutMs: runtimeStrategy.repairBudgetMs || 60000,
        maxTokens: runtimeStrategy.repairMaxTokens || 1200,
        outputMode: "json_schema",
        structuredOutputMode: "json_schema",
        activationPolicy: {
          statuses: ["fail"],
          issueCountFields: ["blockingIssueCount"],
          requiresRepairInstruction: false
        },
        maxRounds: runtimeStrategy.maxRepairRounds || 2,
        structuredOutput: buildStructuredOutputContract({
          policyId,
          sourceSetId,
          nodeName: "repair",
          responseSchema: buildRepairStructuredOutputSchema({ packKind })
        })
      },
      finisher: {
        provider: "pack_declared_llm",
        modelName: "pack_declared_finisher_model",
        mode: runtimeStrategy.finisherMode || null,
        executionMode: runtimeStrategy.finisherMode || null,
        workloadClass: runtimeStrategy.strategyWeight || "standard",
        thinkingType: "disabled",
        reasoningMode: "disabled",
        timeoutMs: runtimeStrategy.finisherBudgetMs || 60000,
        maxTokens: runtimeStrategy.finisherMaxTokens || 900,
        outputMode: "json_schema",
        structuredOutputMode: "json_schema",
        releaseGate: "validation_pass_required",
        structuredOutput: buildStructuredOutputContract({
          policyId,
          sourceSetId,
          nodeName: "finisher",
          responseSchema: buildDraftSchema({ wrapperField: "finalDraft", packKind })
        })
      }
    }
  };

  return {
    policySource: "pack_policy",
    admissionState: "ready",
    ...(conditionalObligationPolicy ? { conditionalObligationPolicy } : {}),
    promptAssemblyPolicy: {
      source: "pack_policy",
      schemaVersion: "tad_os_prompt_assembly_policy_v1",
      policyId: `${policyId}.prompt`,
      sourceSetId,
      version: PACK_VERSION,
      mode: "structured_contract",
      promptSourceMode: "pack_contract",
      promptShape: "node_message_contract",
      modelMessageContract: buildMessageContract({
        contractId: `${policyId}.first_draft_message`,
        sourceSetId,
        directMessages: false,
        sectionOrder: [
          "generation_obligations",
          "output_contract",
          "generation_boundaries",
          "audience_execution_contract"
        ],
        content: "请严格依据 Pack 提供的正式生成义务输出安全提醒，不能扩展到未声明主题。",
        rendererPolicy: buildFirstDraftRendererPolicy({
          policyId,
          sourceSetId,
          generationObligations,
          gradeBand,
          packKind,
          recipientMode
        })
      }),
      payloadPolicy: {
        source: "pack_policy",
        fieldBudgets: {
          directAddressSignals: 4,
          allowedHelpTargets: 3,
          forbiddenAudienceDrift: 3,
          forbiddenSubstitutions: 4,
          closureAcceptedSignals: 4
        }
      }
    },
    validationPolicy: {
      source: "pack_policy",
      schemaVersion: "tad_os_validation_policy_v1",
      policyId: `${policyId}.validation`,
      sourceSetId,
      version: PACK_VERSION,
      strictness: "delivery_ready",
      issuePolicy: {
        blockingIssueTypes: validationObligations.blockingIssueTypes,
        repairableIssueTypes: [
          validationObligations.requiredPointIds.length > 0 ? "missing_required_point" : null,
          "missing_closure",
          "opening_missing",
          "action_points_underdeveloped",
          "title_quality_weak",
          "grade_expression_weak",
          "language_mixing",
          "title_format_invalid",
          "undeclared_specific_detail",
          "audience_drift",
          "theme_block_mixed",
          "theme_label_invalid",
          "topic_scope_drift",
          "weather_scope_drift",
          "topic_progression_weak"
        ].filter(Boolean),
        softIssueTypes: [],
        repairPlanPolicy: (packKind === "weekly_5m" || packKind === "holiday_30m")
          ? {
              source: "pack_policy",
              defaultMode: "targeted_patch",
              preserveUntouchedContent: true,
              templates: buildLongformRepairPlanTemplates({
                packKind,
                scenarioLabelText: normalizePointText(generationObligations?.scenarioLabel),
                selectedScenarioIds: Array.isArray(generationObligations?.selectedScenarioIds)
                  ? generationObligations.selectedScenarioIds
                  : [],
                hasWeatherOpeningPriority: summarizeOpeningPrioritySignals(generationObligations).hasWeatherOpeningPriority,
                hasEducationEventOpeningPriority: summarizeOpeningPrioritySignals(generationObligations).hasEducationEventOpeningPriority,
                openingLeadExamples: buildOpeningPriorityLeadExamples(generationObligations),
                themeForbiddenPhrases: uniqueTextList(
                  Array.isArray(generationObligations?.themeStyleDetails?.forbiddenPhrases)
                    ? generationObligations.themeStyleDetails.forbiddenPhrases
                    : []
                ),
                outputContract: generationObligations?.outputContract || {},
                includeGradeExpressionRepair: packKind === "holiday_30m"
              })
            }
          : null
      },
      audienceBoundaryPolicy: {
        source: "pack_policy",
        allowedHelpTargets: Array.isArray(generationObligations.audienceExecutionContract?.allowedHelpTargets)
          ? generationObligations.audienceExecutionContract.allowedHelpTargets
          : [],
        forbiddenTransfers: Array.isArray(generationObligations.audienceExecutionContract?.forbiddenAudienceDrift)
          ? generationObligations.audienceExecutionContract.forbiddenAudienceDrift
          : []
      },
      modelMessageContract: buildMessageContract({
        contractId: `${policyId}.draft_check_message`,
        sourceSetId,
        content: "检查当前草稿是否满足正式生成义务、受众要求和交付要求。",
        directMessages: false,
        rendererPolicy: buildDraftCheckRendererPolicy({
          policyId,
          sourceSetId,
          generationObligations,
          gradeBand,
          packKind
        })
      })
    },
    repairPolicy: {
      source: "pack_policy",
      schemaVersion: "tad_os_repair_policy_v1",
      policyId: `${policyId}.repair`,
      sourceSetId,
      version: PACK_VERSION,
      llmRepairAllowed: true,
      mode: "targeted_revision",
      maxRounds: 1,
      modelMessageContract: buildMessageContract({
        contractId: `${policyId}.repair_message`,
        sourceSetId,
        content: "只修复检查结果指出的失败点，保留已满足合同的内容。",
        directMessages: false,
        rendererPolicy: buildRepairRendererPolicy({ policyId, sourceSetId, generationObligations, packKind })
      })
    },
    failurePolicy: {
      source: "pack_policy",
      schemaVersion: "tad_os_failure_policy_v1",
      policyId: `${policyId}.failure`,
      sourceSetId,
      version: PACK_VERSION,
      providerFailureSource: "pack_declared_failure_handling",
      emptyOutputSource: "pack_declared_empty_output_handling",
      missingContractSource: "pack_declared_contract_failure_handling"
    },
    runtimeStrategyPack,
    deliveryDecision: {
      source: "pack_policy",
      schemaVersion: "tad_os_delivery_decision_v1",
      decisionId: `${policyId}.delivery`,
      sourceSetId,
      version: PACK_VERSION,
      mode: "release_after_validation",
      modelMessageContract: buildMessageContract({
        contractId: `${policyId}.finisher_message`,
        sourceSetId,
        content: "基于当前草稿做最终整理，保持正式生成义务和受众要求不变。",
        directMessages: false,
        rendererPolicy: buildFinisherRendererPolicy({ policyId, sourceSetId, generationObligations, packKind })
      })
    }
  };
}

function buildFormalRuntimeInputs(payload = {}, options = {}) {
  const assets = options.assets || loadSchoolSafetyV2SourceAssets();
  const contextFactMode = readContextFactMode(options);
  const resolvedPack = payload.resolvedPack || {};
  const normalizedRegionContext = normalizeRegionContext(
    payload.normalizedInput?.inputSlots?.regionContext
    || payload.inputSlots?.regionContext
    || {}
  );
  const scenarioId = resolvedPack.scenarioId || parsePrefixedRef(payload.scenarioRef, SCENARIO_REF_PREFIX);
  const packKind = resolvedPack.packKind || parsePrefixedRef(payload.deliveryProfileRef, DELIVERY_REF_PREFIX);
  const recipientMode = resolvedPack.recipientMode || parsePrefixedRef(payload.recipientProfileRef, RECIPIENT_REF_PREFIX);
  const gradeBand = readGradeBand(payload.normalizedInput || payload);
  const requestedThemeTokens = normalizeScenarioIdList([
    scenarioId,
    ...readRequestedThemeTokens(payload)
  ]);
  const requestedScenarioSelection = resolveRequestedScenarioSelection({
    assets,
    requestedThemeTokens,
    packKind,
    gradeBand
  });
  const requestedScenarioIds = requestedScenarioSelection.scenarioIds;
  const factAdmissionSnapshot = readProvidedFactAdmissionSnapshot({
    payload,
    options,
    selection: {
      scenarioId,
      gradeBand,
      packKind,
      recipientMode,
      contextFactMode
      }
  });
  const requestDateParts = resolveRequestDateParts(payload);
  const selectedEducationEventFacts = resolveSelectedEducationEventFacts({
    assets,
    selectedEducationEventThemes: requestedScenarioSelection.selectedEducationEventThemes,
    requestDateParts
  });
  const themedFactAdmissionSnapshot = mergeAutoEducationEventFacts(
    factAdmissionSnapshot,
    selectedEducationEventFacts
  );
  const effectiveFactAdmissionSnapshot = mergeAutoEducationEventFacts(
    themedFactAdmissionSnapshot,
    resolveAutoEducationEventFacts({
      assets,
      payload,
      packKind,
      gradeBand
    })
  );
  const educationEventOverlay = resolveEducationEventOverlay({
    assets,
    factAdmissionSnapshot: effectiveFactAdmissionSnapshot,
    packKind,
    gradeBand
  });
  const selectedScenarioIds = educationEventOverlay
    ? applyPriorityThemeScenarioOrder(requestedScenarioIds, educationEventOverlay.themeScenarioId)
    : requestedScenarioIds;
  const scenarios = findScenarios(assets, selectedScenarioIds);
  const scenario = scenarios[0] || null;
  const recipientProfile = RECIPIENT_PROFILES[recipientMode] || null;
  const packKindContract = assets.coreRulePack.packKinds?.[packKind] || null;
  const selectedThemeCountAllowed = packKindContract
    ? selectedScenarioIds.length <= readThemeSelectionLimit(packKindContract)
    : false;
  const transportProfileRef = resolvedPack.transportProfileRef || payload.transportProfileRef || null;
  const deliveryProfileRef = resolvedPack.deliveryProfileRef || payload.deliveryProfileRef || null;
  const recipientModeAllowedForPack = listAllowedRecipientModesForPackKind(assets, packKind).includes(recipientMode);
  const routeSupported = Boolean(
    scenario
    && scenarios.length === selectedScenarioIds.length
    && selectedThemeCountAllowed
    && scenarios.every((item) => Array.isArray(item.supportedPackKinds) && item.supportedPackKinds.includes(packKind))
    && recipientModeAllowedForPack
    && recipientProfile
    && recipientProfile.transportProfileRef === transportProfileRef
    && deliveryProfileRef === deliveryRefFor(packKind)
    && packKindContract
  );

  if (!routeSupported || !gradeBand) {
    return null;
  }

  const generationObligations = buildGenerationObligations({
    assets,
    scenario,
    scenarios,
    scenarioId,
    scenarioIds: selectedScenarioIds,
    gradeBand,
    packKind,
    recipientMode,
    factAdmissionSnapshot: effectiveFactAdmissionSnapshot
  });
  if (!generationObligations) {
    return null;
  }
  const effectiveGenerationObligations = educationEventOverlay
    ? applyEducationEventOverlay(generationObligations, educationEventOverlay)
    : generationObligations;
  const contextFactContracts = buildContextFactContracts({
    scenarioId,
    scenarioIds: selectedScenarioIds,
    sourceSetId: effectiveGenerationObligations.source.sourceSetId,
    contextFactMode,
    packKind,
    regionContext: normalizedRegionContext
  });
  const promptReadyGenerationObligations = applyOpeningPriorityHints(
    effectiveGenerationObligations,
    collectMatchedConditionalOpeningPriorityPoints({
      factAdmissionSnapshot: effectiveFactAdmissionSnapshot,
      conditionalObligationPolicy: contextFactContracts.conditionalObligationPolicy
    })
  );
  const validationObligations = buildValidationObligations(promptReadyGenerationObligations, packKind);
  const packRuntimePolicy = buildPackRuntimePolicy({
    generationObligations: promptReadyGenerationObligations,
    validationObligations,
    packKind,
    recipientMode,
    gradeBand,
    conditionalObligationPolicy: contextFactContracts.conditionalObligationPolicy
  });

  return compactObject({
    generationObligations: promptReadyGenerationObligations,
    validationObligations,
    factRequirements: contextFactContracts.factRequirements,
    factAdmissionSnapshot: effectiveFactAdmissionSnapshot,
    packRuntimePolicy,
    packRuntimePolicyDiagnostics: {
      source: "pack_policy",
      schemaVersion: "tad_os_pack_runtime_policy_diagnostics_v1",
      policyConsumers: [
        "pma-v2",
        "active-context-v2",
        "rnc-v2",
        "tr-v2"
      ],
      authorityReadPathSummary: {
        sourceAssets: cloneJson(resolvedPack.sourceAssets || {})
      }
    },
    expressionBoundaryContract: {
      schemaVersion: "tad_os_expression_boundary_contract_v1",
      source: "pack_policy",
      sourceSetId: generationObligations.source.sourceSetId,
      audienceMode: recipientMode
    },
    repairRestrictionContract: {
      schemaVersion: "tad_os_repair_restriction_contract_v1",
      source: "pack_policy",
      sourceSetId: generationObligations.source.sourceSetId,
      allowedRepairScope: "failed_points_only"
    },
    executionProfile: {
      schemaVersion: "tad_os_execution_profile_v1",
      source: "pack_policy",
      sourceSetId: generationObligations.source.sourceSetId,
      packKind
    }
  });
}

function createSchoolSafetyV2PackCompiler(options = {}) {
  const assets = options.assets || loadSchoolSafetyV2SourceAssets();
  const compilerOptions = {
    ...options,
    assets
  };
  return {
    compileFormalRuntimeInputs(payload = {}) {
      const formalRuntimeInputs = buildFormalRuntimeInputs(payload, compilerOptions);
      return formalRuntimeInputs ? { formalRuntimeInputs } : null;
    }
  };
}

function createSchoolSafetyV2RuntimeSupport(options = {}) {
  const assets = options.assets || loadSchoolSafetyV2SourceAssets();
  const supportOptions = {
    ...options,
    assets
  };
  return {
    selectionIndex: createSchoolSafetyV2SelectionIndex({ assets }),
    packResolver: createSchoolSafetyV2PackResolver({ assets }),
    packCompiler: createSchoolSafetyV2PackCompiler(supportOptions)
  };
}

function buildSchoolSafetyV2RequestInputContract() {
  return {
    schemaVersion: "tad_os_school_safety_v2_request_input_contract_v1",
    contractSource: "pack.school_safety_v2.request_input_contract",
    inputSlots: {
      requestPurpose: {
        required: true,
        semanticKey: "school_safety_request_purpose",
        valueType: "structured_object"
      },
      timeContext: {
        required: false,
        semanticKey: "generic_time_context",
        sourceType: "request_time_context",
        valueType: "structured_object"
      },
      audienceContext: {
        required: false,
        semanticKey: "generic_audience_context",
        sourceType: "request_audience_context",
        valueType: "structured_object"
      },
      regionContext: {
        required: false,
        semanticKey: "generic_region_context",
        sourceType: "request_region_context",
        valueType: "structured_object"
      },
      contextFactAdmission: {
        required: false,
        semanticKey: "admitted_context_fact_snapshot",
        sourceType: "external_fact_provider",
        valueType: "structured_object"
      }
    },
    inputRefs: {
      educationStageRef: {
        required: false,
        semanticKey: "education_stage"
      },
      outputTargetRef: {
        required: true,
        semanticKey: "output_target"
      }
    }
  };
}

function buildSchoolSafetyV2FormalRequest({
  requestId = "school_safety_v2_request",
  scenarioId = "traffic_safety",
  selectedScenarioIds = null,
  selectedThemeIds = null,
  packKind = "dismissal_1m",
  recipientMode = "student_oral",
  gradeBand = null,
  grade = null,
  gradeLabel = null,
  gradeNumber = null,
  regionContext = null,
  province = null,
  prv = null,
  city = null,
  district = null,
  provinceCode = null,
  cityCode = null,
  districtCode = null,
  countryCode = "CN",
  regionLabel = null,
  contextFactAdmission = null,
  timeContext = null,
  audienceContext = null
} = {}) {
  const recipientProfile = RECIPIENT_PROFILES[recipientMode];
  if (!recipientProfile) {
    throw new Error(`unsupported_recipient_mode:${recipientMode}`);
  }
  const normalizedSelectedScenarioIds = normalizeScenarioIdList(selectedScenarioIds || []);
  const normalizedSelectedThemeIds = normalizeScenarioIdList(selectedThemeIds || []);
  const normalizedCombinedSelectionIds = normalizeScenarioIdList(
    normalizedSelectedScenarioIds.length > 0
      ? normalizedSelectedScenarioIds
      : (normalizedSelectedThemeIds.length > 0 ? normalizedSelectedThemeIds : [scenarioId])
  );
  const normalizedAudienceContext = compactObject({
    ...(isPlainObject(audienceContext) ? cloneJson(audienceContext) : {}),
    ...(grade != null ? { grade } : {}),
    ...(gradeLabel != null ? { gradeLabel } : {}),
    ...(gradeNumber != null ? { gradeNumber } : {})
  });
  const normalizedRegionContext = normalizeRegionContext({
    ...(isPlainObject(regionContext) ? cloneJson(regionContext) : {}),
    ...(province != null ? { province } : {}),
    ...(prv != null ? { prv } : {}),
    ...(city != null ? { city } : {}),
    ...(district != null ? { district } : {}),
    ...(provinceCode != null ? { provinceCode } : {}),
    ...(cityCode != null ? { cityCode } : {}),
    ...(districtCode != null ? { districtCode } : {}),
    ...(countryCode != null ? { countryCode } : {}),
    ...(regionLabel != null ? { regionLabel } : {})
  });
  const resolvedGradeBand = normalizePointText(gradeBand)
    || inferGradeBandFromAudienceContext(normalizedAudienceContext)
    || null;

  return {
    requestId,
    packId: PACK_ID,
    scenarioRef: scenarioRefFor(scenarioId),
    recipientProfileRef: recipientProfile.recipientProfileRef,
    transportProfileRef: recipientProfile.transportProfileRef,
    deliveryProfileRef: deliveryRefFor(packKind),
    packVariantRef: `school_safety.variant.${packKind}`,
    intentTargetRef: `school_safety.intent.${scenarioId}`,
    requestInputContract: buildSchoolSafetyV2RequestInputContract(),
    inputSlots: {
      requestPurpose: {
        packKind,
        scenarioId,
        recipientMode,
        ...(normalizedCombinedSelectionIds.length > 1
          ? { selectedScenarioIds: normalizedCombinedSelectionIds }
          : {}),
        ...(normalizedSelectedThemeIds.length > 0
          ? { selectedThemeIds: normalizedSelectedThemeIds }
          : {})
      },
      ...(Object.keys(normalizedAudienceContext).length > 0
        ? { audienceContext: normalizedAudienceContext }
        : {}),
      ...(Object.keys(normalizedRegionContext).length > 0
        ? { regionContext: normalizedRegionContext }
        : {}),
      ...(isPlainObject(timeContext) ? { timeContext: cloneJson(timeContext) } : {}),
      ...(isPlainObject(contextFactAdmission) ? { contextFactAdmission: cloneJson(contextFactAdmission) } : {})
    },
    inputRefs: {
      ...(resolvedGradeBand ? { educationStageRef: `${GRADE_REF_PREFIX}${resolvedGradeBand}` } : {}),
      outputTargetRef: `school_safety.output.${packKind}`
    }
  };
}

module.exports = {
  PACK_ID,
  PACK_VERSION,
  createSchoolSafetyV2RuntimeSupport,
  createSchoolSafetyV2SelectionIndex,
  createSchoolSafetyV2PackResolver,
  createSchoolSafetyV2PackCompiler,
  buildSchoolSafetyV2FormalRequest,
  loadSchoolSafetyV2SourceAssets
};
