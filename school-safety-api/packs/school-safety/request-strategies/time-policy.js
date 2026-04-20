"use strict";

const DEFAULT_TIME_REQUEST_POLICY = {
  modeDurationMap: {
    dismissal_1m: 1,
    weekly_5m: 5,
    holiday_30m: 30
  },
  modeCurrentTimeTagMap: {
    dismissal_1m: "放学前",
    weekly_5m: "school_day",
    holiday_30m: "假前"
  },
  modeLengthPreferenceMap: {
    dismissal_1m: "short",
    weekly_5m: "medium",
    holiday_30m: "long"
  }
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function getSchoolTimeRequestPolicy() {
  return clone(DEFAULT_TIME_REQUEST_POLICY);
}

module.exports = {
  getSchoolTimeRequestPolicy
};
