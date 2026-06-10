"use strict";

const {
  SUPPORTED_PACKKINDS,
  getSchoolPackKindSharedConfigMap
} = require("./packkind-shared-config");

const PACKKIND_SHARED_CONFIG_MAP = getSchoolPackKindSharedConfigMap();

function buildPackKindValueMap(selector, { omitEmptyObjects = false } = {}) {
  return SUPPORTED_PACKKINDS.reduce((result, packKind) => {
    const value = selector(PACKKIND_SHARED_CONFIG_MAP[packKind], packKind);
    const isEmptyObject = value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length === 0;

    if (value == null) {
      return result;
    }

    if (omitEmptyObjects && isEmptyObject) {
      return result;
    }

    result[packKind] = value;
    return result;
  }, {});
}

const DEFAULT_THEME_RECOMMENDATION_POLICY = {
  defaultThemeCountByPackKind: buildPackKindValueMap((config) => config?.defaultThemeCount),
  multiThemeEntryPolicyByPackKind: buildPackKindValueMap(
    (config) => config?.multiThemeEntryPolicy,
    { omitEmptyObjects: true }
  ),
  tagCountThemeCountRules: [
    {
      minTagCount: 7,
      themeCount: 7
    },
    {
      minTagCount: 5,
      themeCount: 5
    }
  ],
  themePoolsByPackKind: {
    dismissal_1m: [
      "traffic_safety",
      "fire_emergency_safety",
      "home_safety",
      "activity_sports_safety",
      "anti_bullying",
      "food_safety",
      "anti_drowning",
      "holiday_travel_safety"
    ],
    weekly_5m: [
      "anti_bullying",
      "traffic_safety",
      "fire_emergency_safety",
      "home_safety",
      "food_safety",
      "activity_sports_safety",
      "anti_drowning",
      "extreme_weather_general_safety",
      "holiday_travel_safety"
    ],
    holiday_30m: [
      "holiday_travel_safety",
      "anti_drowning",
      "traffic_safety",
      "extreme_weather_general_safety",
      "fire_emergency_safety",
      "home_safety",
      "food_safety",
      "anti_bullying",
      "activity_sports_safety"
    ]
  },
  gradeGroupBoosts: {
    primary_lower: [
      "home_safety",
      "traffic_safety",
      "fire_emergency_safety"
    ],
    primary_middle: [
      "traffic_safety",
      "anti_bullying",
      "home_safety"
    ],
    primary_upper: [
      "anti_bullying",
      "anti_drowning",
      "activity_sports_safety"
    ],
    middle: [
      "anti_bullying",
      "activity_sports_safety",
      "traffic_safety"
    ]
  },
  timeSlotBoosts: {
    dismissal_window: [
      "traffic_safety",
      "activity_sports_safety",
      "fire_emergency_safety"
    ],
    weekly_window: [
      "anti_bullying",
      "home_safety",
      "food_safety"
    ],
    holiday_anchor_window: [
      "holiday_travel_safety",
      "anti_drowning",
      "traffic_safety",
      "extreme_weather_general_safety"
    ]
  },
  currentTimeTagBoosts: {
    "放学前": [
      "traffic_safety",
      "activity_sports_safety"
    ],
    school_day: [
      "anti_bullying",
      "traffic_safety"
    ],
    "假前": [
      "holiday_travel_safety",
      "anti_drowning",
      "extreme_weather_general_safety"
    ],
    weekend: [
      "holiday_travel_safety",
      "home_safety",
      "anti_drowning"
    ]
  },
  regionPresenceBoostsByPackKind: {
    dismissal_1m: [
      "traffic_safety"
    ],
    weekly_5m: [
      "traffic_safety",
      "home_safety"
    ],
    holiday_30m: [
      "holiday_travel_safety",
      "traffic_safety",
      "extreme_weather_general_safety"
    ],
    default: [
      "traffic_safety"
    ]
  },
  sceneKeywordBoostRules: [
    {
      includesAny: ["消防", "火源", "插线板", "电器", "烟味", "逃生", "灭火", "燃气"],
      themes: ["fire_emergency_safety"]
    },
    {
      includesAny: ["居家", "阳台", "窗边", "陌生人", "刀具", "药品", "清洁剂", "独处"],
      themes: ["home_safety"]
    },
    {
      includesAny: ["防溺水", "河道", "积水", "池塘", "水边", "落水"],
      themes: ["anti_drowning"]
    },
    {
      includesAny: ["过马路", "接送", "路口", "出行", "车辆", "盲区"],
      themes: ["traffic_safety", "holiday_travel_safety"]
    },
    {
      includesAny: ["体育", "课间", "活动", "器材", "推挤", "打闹", "运动"],
      themes: ["activity_sports_safety"]
    },
    {
      includesAny: ["欺凌", "排挤", "起哄", "冲突", "同伴"],
      themes: ["anti_bullying"]
    },
    {
      includesAny: ["食品", "变质", "饮食", "零食", "卫生", "不适"],
      themes: ["food_safety"]
    },
    {
      includesAny: ["暴雨", "高温", "大风", "雷电", "寒潮", "天气", "预警"],
      themes: ["extreme_weather_general_safety"]
    },
    {
      includesAny: ["假期", "周末", "返校前", "景区", "出游", "旅途"],
      themes: ["holiday_travel_safety"]
    }
  ]
};

function clone(value) {
  return JSON.parse(JSON.stringify(value || {}));
}

function getSchoolThemeRecommendationPolicy() {
  return clone(DEFAULT_THEME_RECOMMENDATION_POLICY);
}

module.exports = {
  getSchoolThemeRecommendationPolicy
};
