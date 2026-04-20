"use strict";

const TERM_WEEK_PATTERN = /第([0-9一二三四五六七八九十百]+)周/;

const MEMORIAL_DAY_KEYWORDS = [
  ["清明", "qingming"],
  ["安全教育日", "national_safety_education_day"],
  ["劳动节", "labor_day"],
  ["五一", "labor_day"],
  ["端午", "dragon_boat_festival"],
  ["暑假", "summer_vacation"],
  ["寒假", "winter_vacation"],
  ["开学", "semester_opening"],
  ["毕业", "graduation_period"]
];

function normalizeText(value) {
  return String(value || "").trim();
}

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function parseIsoDateParts(value) {
  const text = normalizeText(value);
  if (!text) {
    return { month: null, day: null };
  }

  const isoMatch = text.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return {
      month: Number(isoMatch[2]),
      day: Number(isoMatch[3])
    };
  }

  const cnMatch = text.match(/(\d{1,2})月(\d{1,2})日/);
  if (cnMatch) {
    return {
      month: Number(cnMatch[1]),
      day: Number(cnMatch[2])
    };
  }

  return { month: null, day: null };
}

function inferSeason(text, datetime) {
  const normalized = normalizeText(text);
  if (normalized.includes("春")) {
    return "spring";
  }
  if (normalized.includes("夏")) {
    return "summer";
  }
  if (normalized.includes("秋")) {
    return "autumn";
  }
  if (normalized.includes("冬")) {
    return "winter";
  }

  const { month } = parseIsoDateParts(datetime);
  if (!month) {
    return null;
  }
  if (month >= 3 && month <= 5) {
    return "spring";
  }
  if (month >= 6 && month <= 8) {
    return "summer";
  }
  if (month >= 9 && month <= 11) {
    return "autumn";
  }
  return "winter";
}

function inferMemorialDay(text, datetime) {
  const normalized = normalizeText(text);
  for (const [keyword, memorialDay] of MEMORIAL_DAY_KEYWORDS) {
    if (normalized.includes(keyword)) {
      return memorialDay;
    }
  }

  const { month, day } = parseIsoDateParts(datetime);
  if (month === 4 && day >= 4 && day <= 6) {
    return "qingming";
  }
  if ((month === 3 && day >= 25) || (month === 4 && day <= 2)) {
    return "national_safety_education_day";
  }
  if (month === 5 && day >= 1 && day <= 5) {
    return "labor_day";
  }
  return null;
}

function inferTermWeek(text) {
  const normalized = normalizeText(text);
  const match = normalized.match(TERM_WEEK_PATTERN);
  if (match) {
    return `week_${match[1]}`;
  }
  if (normalized.includes("本周")) {
    return "current_week";
  }
  if (normalized.includes("下周")) {
    return "next_week";
  }
  if (normalized.includes("周一")) {
    return "weekday_monday";
  }
  if (normalized.includes("周五")) {
    return "weekday_friday";
  }
  return null;
}

function inferTimeSlot(text, durationMinutes, scene) {
  const normalized = normalizeText(text);
  const sceneText = normalizeText(scene);

  if (
    normalized.includes("每周")
    || normalized.includes("周度")
    || normalized.includes("复盘")
    || normalized.includes("前瞻")
    || normalized.includes("周末")
    || durationMinutes === 5
  ) {
    return "weekly_window";
  }
  if (
    normalized.includes("假前")
    || normalized.includes("放假前")
    || normalized.includes("假期")
    || normalized.includes("专题课")
    || normalized.includes("课堂")
    || durationMinutes === 30
  ) {
    return "holiday_anchor_window";
  }
  if (normalized.includes("放学") || normalized.includes("离校") || sceneText.includes("放学")) {
    return "dismissal_window";
  }
  if (durationMinutes === 1) {
    return "daily_brief_window";
  }
  return null;
}

function inferTimeAwareness({ text, datetime, durationMinutes, scene }) {
  return {
    termWeek: inferTermWeek(text),
    season: inferSeason(text, datetime),
    memorialDay: inferMemorialDay(text, datetime),
    timeSlot: inferTimeSlot(text, durationMinutes, scene)
  };
}

function deriveAudienceDepth(schoolStage, gradeDetail) {
  if (schoolStage === "primary") {
    if (gradeDetail === "grade_1") {
      return "primary_lower_entry";
    }
    if (gradeDetail === "grade_2") {
      return "primary_lower_stable";
    }
    if (gradeDetail === "grade_3") {
      return "primary_middle_entry";
    }
    if (gradeDetail === "grade_4") {
      return "primary_middle_stable";
    }
    if (gradeDetail === "grade_5") {
      return "primary_upper_entry";
    }
    if (gradeDetail === "grade_6") {
      return "primary_upper_exit";
    }
  }

  if (schoolStage === "middle") {
    if (gradeDetail === "grade_7") {
      return "junior_secondary_entry";
    }
    if (gradeDetail === "grade_8") {
      return "junior_secondary_core";
    }
    if (gradeDetail === "grade_9") {
      return "junior_secondary_exit";
    }
  }

  return "unknown";
}

function normalizeHistoryItem(item) {
  if (!item || typeof item !== "object") {
    return null;
  }

  return {
    scenario: item.scenario || null,
    packKind: item.packKind || null,
    title: normalizeText(item.title || item.heading || ""),
    body: normalizeText(item.body || item.content || ""),
    keywords: Array.isArray(item.keywords) ? unique(item.keywords.map((value) => normalizeText(value))) : []
  };
}

function buildHistoryDigest(historyContext, scenario) {
  const recentDrafts = Array.isArray(historyContext?.recentDrafts)
    ? historyContext.recentDrafts.map(normalizeHistoryItem).filter(Boolean)
    : [];
  const scopedDrafts = scenario
    ? recentDrafts.filter((item) => !item.scenario || item.scenario === scenario)
    : recentDrafts;

  return {
    recentDraftCount: recentDrafts.length,
    scenarioRecentCount: scopedDrafts.length,
    recentBodies: unique(scopedDrafts.map((item) => item.body).filter(Boolean)),
    recentTitles: unique(scopedDrafts.map((item) => item.title).filter(Boolean)),
    recentKeywords: unique(scopedDrafts.flatMap((item) => item.keywords || [])),
    latestPackKind: scopedDrafts[0]?.packKind || null
  };
}

function deriveThemeLadderStage({ scenario, historyDigest, timeAwareness }) {
  const recentCount = historyDigest?.scenarioRecentCount || 0;

  if (scenario === "anti_bullying") {
    if (recentCount <= 0) {
      return "awareness_opening";
    }
    if (recentCount === 1) {
      return "behavior_boundary";
    }
    return "help_and_collaboration";
  }

  if (scenario === "anti_drowning") {
    if (timeAwareness?.memorialDay === "qingming" || timeAwareness?.season === "spring") {
      return "seasonal_risk_wakeup";
    }
    if (recentCount <= 0) {
      return "risk_awareness";
    }
    if (recentCount === 1) {
      return "danger_boundary";
    }
    return "emergency_response";
  }

  return "default";
}

function buildRoutingSignalTags({ timeAwareness, historyDigest, themeLadderStage }) {
  const tags = [];

  if (timeAwareness?.timeSlot) {
    tags.push(`time_slot:${timeAwareness.timeSlot}`);
  }
  if (timeAwareness?.termWeek) {
    tags.push(`term_week:${timeAwareness.termWeek}`);
  }
  if (timeAwareness?.season) {
    tags.push(`season:${timeAwareness.season}`);
  }
  if (timeAwareness?.memorialDay) {
    tags.push(`memorial_day:${timeAwareness.memorialDay}`);
  }
  if (themeLadderStage && themeLadderStage !== "default") {
    tags.push(`theme_ladder:${themeLadderStage}`);
  }
  if ((historyDigest?.scenarioRecentCount || 0) > 0) {
    tags.push("history_dedup:strict");
  }

  return unique(tags);
}

module.exports = {
  normalizeText,
  unique,
  inferTimeAwareness,
  deriveAudienceDepth,
  buildHistoryDigest,
  deriveThemeLadderStage,
  buildRoutingSignalTags
};
