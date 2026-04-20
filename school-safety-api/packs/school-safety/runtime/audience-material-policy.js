"use strict";

const AUDIENCE_MODE_ALIASES = {
  parent_group: "parent_group",
  parent_group_sync: "parent_group",
  guardian_group: "parent_group",
  family_group: "parent_group",
  student_action_parent_followup: "parent_group",
  student_oral: "student_oral",
  student_announcement: "student_oral",
  classroom_oral: "student_oral",
  student_classroom_oral: "student_oral"
};

function resolveAudienceMaterialMode(value) {
  const text = String(value || "").trim().toLowerCase();
  if (!text) {
    return null;
  }

  if (AUDIENCE_MODE_ALIASES[text]) {
    return AUDIENCE_MODE_ALIASES[text];
  }

  if (/parent|guardian|family|group|家长|家庭|监护|群/.test(text)) {
    return "parent_group";
  }
  if (/student|oral|classroom|pupil|学生|同学|课堂|口述/.test(text)) {
    return "student_oral";
  }

  return null;
}

function selectAudienceScopedValue(defaultValue, scopedValues, audienceMode, options = {}) {
  const canonicalMode = resolveAudienceMaterialMode(audienceMode);
  const fallbackMode = options.allowCrossAudienceFallback ? options.fallbackMode : null;
  const source = scopedValues && typeof scopedValues === "object" ? scopedValues : null;

  if (!source) {
    return defaultValue ?? null;
  }

  if (!canonicalMode) {
    return Object.prototype.hasOwnProperty.call(source, "default")
      ? source.default
      : (defaultValue ?? null);
  }

  if (canonicalMode && Object.prototype.hasOwnProperty.call(source, canonicalMode)) {
    return source[canonicalMode];
  }
  if (fallbackMode && Object.prototype.hasOwnProperty.call(source, fallbackMode)) {
    return source[fallbackMode];
  }
  if (Object.prototype.hasOwnProperty.call(source, "default")) {
    return source.default;
  }

  return defaultValue ?? null;
}

function selectAudienceScopedArray(defaultValue, scopedValues, audienceMode, options = {}) {
  const selected = selectAudienceScopedValue(defaultValue, scopedValues, audienceMode, options);
  return Array.isArray(selected) ? selected.filter(Boolean) : [];
}

module.exports = {
  resolveAudienceMaterialMode,
  selectAudienceScopedValue,
  selectAudienceScopedArray
};
