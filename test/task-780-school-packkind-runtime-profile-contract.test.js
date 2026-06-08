"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  getSchoolPackKindRuntimeProfile
} = require("../packs/school-safety-v2/request-strategies/packkind-runtime-profile");

test("task_780 packkind runtime profile 统一承载三档运行策略差异", () => {
  const dismissal = getSchoolPackKindRuntimeProfile("dismissal_1m");
  const weekly = getSchoolPackKindRuntimeProfile("weekly_5m");
  const holiday = getSchoolPackKindRuntimeProfile("holiday_30m");

  assert.equal(dismissal.promptVariant, "general");
  assert.equal(dismissal.sharedConfig.durationMinutes, 1);
  assert.equal(dismissal.runtimeStrategy.strategyWeight, "lightweight");
  assert.equal(dismissal.runtimeStrategy.firstDraftOutputMode, "json_schema");
  assert.equal(dismissal.optionalSupportPointPolicy.maxPoints, 1);
  assert.equal(dismissal.optionalSupportPointPolicy.maxTextLength, 30);
  assert.equal(dismissal.openingPolicy.topicLeadRequired, true);
  assert.equal(dismissal.openingPolicy.topicEntrySentenceLimit, 2);
  assert.equal(dismissal.openingPolicy.factualLeadSentenceLimit, 1);
  assert.equal(dismissal.promptSkeleton.opening.topicLeadRequired, true);
  assert.equal(dismissal.promptSkeleton.opening.avoidFormulaicIntro, true);
  assert.ok(
    dismissal.promptSkeleton.opening.forbiddenFormulaicPhrases.includes("现在开始讲解")
  );

  assert.equal(weekly.promptVariant, "general");
  assert.equal(weekly.sharedConfig.durationMinutes, 5);
  assert.equal(weekly.runtimeStrategy.strategyWeight, "lightweight");
  assert.equal(weekly.runtimeStrategy.firstDraftOutputMode, "json_schema");
  assert.equal(weekly.runtimeStrategy.firstDraftStructuredOutputMode, "json_schema");
  assert.equal(weekly.runtimeStrategy.draftCheckMode, "hybrid_check");
  assert.equal(weekly.runtimeStrategy.repairMode, "micro_repair");
  assert.equal(weekly.runtimeStrategy.latencyProfile, "fast");
  assert.equal(weekly.runtimeStrategy.firstDraftBudgetMs, 20000);
  assert.equal(weekly.runtimeStrategy.draftCheckBudgetMs, 14000);
  assert.equal(weekly.runtimeStrategy.repairBudgetMs, 16000);
  assert.equal(weekly.runtimeStrategy.firstDraftMaxTokens, 1100);
  assert.equal(weekly.runtimeStrategy.repairMaxTokens, 1100);
  assert.equal(weekly.runtimeStrategy.maxRepairRounds, 2);
  assert.equal(weekly.runtimeStrategy.postFinisherCheckMode, "reuse_pre_finisher_pass_when_deterministic");
  assert.equal(weekly.deliverySceneByRecipientMode.default, "周五对学生讲的安全提醒");
  assert.equal(weekly.promptSkeleton.opening.reviewThenFocus, false);
  assert.equal(weekly.promptSkeleton.opening.pointLeadRequired, true);
  assert.equal(weekly.promptSkeleton.segmentation.introStandaloneParagraph, true);
  assert.equal(weekly.promptSkeleton.segmentation.orderedPointBlocks, true);
  assert.equal(weekly.promptSkeleton.segmentation.transitionBetweenThemes, true);
  assert.equal(weekly.promptSkeleton.segmentation.bracketLineStandalone, true);
  assert.equal(weekly.promptStrategy.singleThemeRequiredPointMax, 3);
  assert.equal(weekly.promptStrategy.multiThemeRequiredPointMode, "shared_action_budget");
  assert.equal(weekly.promptStrategy.compactRepairPrompt, true);
  assert.equal(weekly.optionalSupportPointPolicy.maxPoints, 2);
  assert.equal(weekly.optionalSupportPointPolicy.maxTextLength, 40);

  assert.equal(holiday.promptVariant, "general");
  assert.equal(holiday.sharedConfig.durationMinutes, 30);
  assert.equal(holiday.runtimeStrategy.strategyWeight, "standard");
  assert.equal(holiday.runtimeStrategy.draftCheckMode, "hybrid_check");
  assert.equal(holiday.runtimeStrategy.repairMode, "micro_repair");
  assert.equal(holiday.runtimeStrategy.latencyProfile, "fast");
  assert.equal(holiday.runtimeStrategy.targetP95Ms, 120000);
  assert.equal(holiday.runtimeStrategy.firstDraftBudgetMs, 45000);
  assert.equal(holiday.runtimeStrategy.draftCheckBudgetMs, 18000);
  assert.equal(holiday.runtimeStrategy.validationBudgetMs, 24000);
  assert.equal(holiday.runtimeStrategy.repairBudgetMs, 24000);
  assert.equal(holiday.runtimeStrategy.syncRepairBudgetMs, 24000);
  assert.equal(holiday.runtimeStrategy.finisherBudgetMs, 15000);
  assert.equal(holiday.runtimeStrategy.maxTotalRuntimeMs, 150000);
  assert.equal(holiday.runtimeStrategy.firstDraftMaxTokens, 1800);
  assert.equal(holiday.runtimeStrategy.repairMaxTokens, 1800);
  assert.equal(holiday.runtimeStrategy.finisherMaxTokens, 260);
  assert.equal(holiday.runtimeStrategy.maxRepairRounds, 2);
  assert.equal(holiday.runtimeStrategy.postFinisherCheckMode, "reuse_pre_finisher_pass_when_deterministic");
  assert.equal(holiday.deliverySceneByRecipientMode.default, "安全专题提醒");
  assert.equal(holiday.optionalSupportPointPolicy.maxPoints, 2);
  assert.equal(holiday.promptSkeleton.opening.riskAnchorRequired, true);
  assert.equal(holiday.promptSkeleton.segmentation.bracketLineStandalone, true);
  assert.equal(holiday.promptStrategy.singleThemeRequiredPointMax, 7);
  assert.equal(holiday.promptStrategy.validationEvidenceSlotMax, 1);
  assert.equal(holiday.promptStrategy.multiThemeRequiredPointMode, "shared_action_budget");
  assert.deepEqual(
    holiday.openingPolicy.disallowedEmptyBridgePhrases,
    [
      "趁着这个节点",
      "借这个机会",
      "借这个时间",
      "借这个日子",
      "借这次机会",
      "趁这个日子",
      "借着这个状况",
      "借着这个情况",
      "借着这个天气",
      "趁着这个状况",
      "趁着这个情况",
      "趁着这个天气"
    ]
  );
  assert.deepEqual(
    holiday.openingPolicy.disallowedSelfReferentialLeadPhrases,
    weekly.openingPolicy.disallowedSelfReferentialLeadPhrases
  );
});
