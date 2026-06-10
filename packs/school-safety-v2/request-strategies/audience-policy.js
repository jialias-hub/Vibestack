"use strict";

const DEFAULT_AUDIENCE_REQUEST_POLICY = {
  explicitTargetAudiencePaths: ["schoolContext.targetAudience"],
  appellationRules: [
    {
      includesAny: ["家长"],
      targetAudience: "parent"
    },
    {
      includesAny: ["同学", "学生"],
      targetAudience: "student"
    },
    {
      includesAny: ["老师", "教师"],
      targetAudience: "teacher"
    }
  ],
  channelFallbackMap: {
    parent_group: "parent"
  }
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function getSchoolAudienceRequestPolicy() {
  return clone(DEFAULT_AUDIENCE_REQUEST_POLICY);
}

module.exports = {
  getSchoolAudienceRequestPolicy
};
