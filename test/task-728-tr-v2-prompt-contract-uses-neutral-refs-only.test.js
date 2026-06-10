"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { buildFirstDraftPromptContract } = require("../modules/tr-v2/build-first-draft-prompt-contract");

test("task_728 first draft prompt contract selection 只保留中性引用", () => {
  const contract = buildFirstDraftPromptContract({
    firstDraftCard: {
      packSelectionRef: "active_context_v2:pack_selection_ref",
      requestAdaptationRef: "active_context_v2:request_adaptation_ref",
      generationObligations: {},
      promptMaterialPlan: {}
    },
    draftCheckCard: {
      validationObligations: {
        source: {
          sourceSetId: "selection:test"
        }
      }
    }
  });

  assert.deepEqual(contract.selection, {
    contextRef: "active_context_v2:pack_selection_ref",
    packSelectionRef: "active_context_v2:pack_selection_ref",
    requestAdaptationRef: "active_context_v2:request_adaptation_ref"
  });
  assert.deepEqual(contract.requestAdaptation, {
    contextRef: "active_context_v2:request_adaptation_ref"
  });
  assert.deepEqual(
    Object.keys(contract.selection).sort(),
    ["contextRef", "packSelectionRef", "requestAdaptationRef"]
  );
  assert.deepEqual(
    Object.keys(contract.requestAdaptation).sort(),
    ["contextRef"]
  );
});

test("task_728 first draft prompt contract 不再拼装 audience 解释层", () => {
  const contract = buildFirstDraftPromptContract({
    firstDraftCard: {
      packSelectionRef: "active_context_v2:contract_only",
      generationObligations: {
        audienceExecutionContract: {
          speakerRole: "teacher",
          targetAudience: "students",
          toneRequirement: "formal_tone",
          directAddressSignals: ["同学们"],
          allowedHelpTargets: ["teacher"],
          forbiddenAudienceDrift: [{ transferType: "management_notice_only" }]
        },
        openingRequirement: {
          acceptedSignals: ["今天这件事要先提醒一下"]
        }
      }
    },
    draftCheckCard: {
      validationPolicy: {
        audienceBoundaryPolicy: {
          allowedHelpTargets: ["guardian"],
          forbiddenTransfers: [{ transferType: "legacy_transfer" }]
        }
      }
    }
  });

  assert.equal(Object.hasOwn(contract, "audienceExecutionGuidance"), false);
  assert.deepEqual(contract.generationObligations.audienceExecutionContract, {
    speakerRole: "teacher",
    targetAudience: "students",
    toneRequirement: "formal_tone",
    directAddressSignals: ["同学们"],
    allowedHelpTargets: ["teacher"],
    forbiddenAudienceDrift: [{ transferType: "management_notice_only" }]
  });
});
