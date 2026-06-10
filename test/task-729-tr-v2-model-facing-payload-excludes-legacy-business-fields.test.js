"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  buildExecutableFirstDraftPromptPayload,
  summarizeExecutablePromptPayload
} = require("../modules/tr-v2/build-first-draft-prompt-payload");
const { buildFirstDraftModelMessageContract } = require("../modules/tr-v2/build-first-draft-model-message-contract");

test("task_729 model-facing payload 和 message contract 不暴露旧业务字段", () => {
  const executablePromptPayload = buildExecutableFirstDraftPromptPayload({
    promptContract: {
      inputSourceTrace: {
        firstDraftInputPrimarySource: "tr_v2_prompt_contract_primary"
      },
      source: "test",
      selection: {
        packVariantRef: "variant:neutral",
        intentTargetRef: "intent:neutral",
        audienceTargetRef: "audience:neutral",
        packKind: "legacy_pack",
        themeId: "legacy_theme",
        audienceMode: "legacy_audience",
        channelMode: "speech"
      },
      requestAdaptation: {
        audience: {
          targetAudience: "student"
        }
      },
      outputConstraints: {
        outputContract: {
          targetLengthRange: [80, 120]
        }
      },
      generationObligations: {
        targetLengthRange: [80, 120],
        requiredCorePoints: [],
        optionalSupportPoints: []
      },
      factMaterialPlan: {}
    }
  });
  const messageContract = buildFirstDraftModelMessageContract({
    executablePromptPayload
  });
  const summary = summarizeExecutablePromptPayload(executablePromptPayload);

  assert.deepEqual(executablePromptPayload.locked_contract, {
    packVariantRef: "variant:neutral",
    intentTargetRef: "intent:neutral",
    audienceTargetRef: "audience:neutral",
    channelMode: "speech"
  });
  assert.equal(Object.hasOwn(executablePromptPayload.locked_contract, "packKind"), false);
  assert.equal(Object.hasOwn(executablePromptPayload.locked_contract, "themeId"), false);
  assert.equal(Object.hasOwn(executablePromptPayload.locked_contract, "audienceMode"), false);
  assert.equal(Object.hasOwn(executablePromptPayload.task_objective, "themeId"), false);
  assert.equal(Object.hasOwn(executablePromptPayload.task_objective, "audienceMode"), false);
  assert.equal(Object.hasOwn(executablePromptPayload.task_objective, "targetAudience"), false);
  assert.equal(Object.hasOwn(messageContract.modelFacingSections.locked_contract, "packKind"), false);
  assert.equal(Object.hasOwn(messageContract.modelFacingSections.task_objective, "themeId"), false);
  assert.equal(Object.hasOwn(messageContract.modelFacingSections.task_objective, "targetAudience"), false);
  assert.equal(summary.duplicateConstraintCount, 2);
  assert.equal(messageContract.messageLayerDiagnostics.duplicateConstraintCount, 0);
});
