"use strict";

function extractGradeDetailFromUserProvidedFacts(userProvidedFacts) {
  for (const item of userProvidedFacts || []) {
    if (typeof item === "string" && item.startsWith("grade_detail:")) {
      return item.slice("grade_detail:".length) || "unknown";
    }
  }

  return "unknown";
}

function normalizeGradeDetail(value) {
  return typeof value === "string" && value ? value : "unknown";
}

function mapGradeConsumptionBand(schoolStage, gradeDetail) {
  if (schoolStage === "primary" && ["grade_1", "grade_2"].includes(gradeDetail)) {
    return "primary_lower";
  }

  if (schoolStage === "primary" && ["grade_3", "grade_4"].includes(gradeDetail)) {
    return "primary_middle";
  }

  if (schoolStage === "primary" && ["grade_5", "grade_6"].includes(gradeDetail)) {
    return "primary_upper";
  }

  if (schoolStage === "middle" && ["grade_7", "grade_8", "grade_9"].includes(gradeDetail)) {
    return "junior_secondary";
  }

  return "unknown";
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

function normalizeGradeAudience({ schoolStage, gradeDetail, userProvidedFacts }) {
  const normalizedGradeDetail = normalizeGradeDetail(gradeDetail);
  const fallbackGradeDetail = extractGradeDetailFromUserProvidedFacts(userProvidedFacts);
  const resolvedGradeDetail = normalizedGradeDetail !== "unknown" ? normalizedGradeDetail : fallbackGradeDetail;

  return {
    gradeDetail: resolvedGradeDetail,
    gradeConsumptionBand: mapGradeConsumptionBand(schoolStage || "unknown", resolvedGradeDetail),
    audienceDepth: deriveAudienceDepth(schoolStage || "unknown", resolvedGradeDetail)
  };
}

module.exports = {
  extractGradeDetailFromUserProvidedFacts,
  mapGradeConsumptionBand,
  deriveAudienceDepth,
  normalizeGradeAudience
};
