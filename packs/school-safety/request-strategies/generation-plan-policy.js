"use strict";

const SMART_REMINDER_BASELINE = Object.freeze({
  defaultThemeCountByPackKind: {
    dismissal_1m: 3,
    weekly_5m: 5,
    holiday_30m: 7
  },
  defaultContentLengthByPackKind: {
    dismissal_1m: 200,
    weekly_5m: 500,
    holiday_30m: 1000
  },
  contentLengthStepPerExtraTheme: 100
});

const DEFAULT_GENERATION_PLAN_POLICY = {
  ...SMART_REMINDER_BASELINE,
  displayModeByPackKind: {
    dismissal_1m: "compact_sequence",
    weekly_5m: "ordered_blocks",
    holiday_30m: "module_sections"
  },
  perThemeSentenceRangeByPackKind: {
    dismissal_1m: [1, 1],
    weekly_5m: [1, 2],
    holiday_30m: [2, 4]
  },
  endingSummarySentenceCountByPackKind: {
    dismissal_1m: 1,
    weekly_5m: 1,
    holiday_30m: 1
  }
};

function clone(value) {
  return JSON.parse(JSON.stringify(value || {}));
}

function getSchoolGenerationPlanPolicy() {
  return clone(DEFAULT_GENERATION_PLAN_POLICY);
}

module.exports = {
  SMART_REMINDER_BASELINE,
  getSchoolGenerationPlanPolicy
};
