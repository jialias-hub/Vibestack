"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  buildExecutableFirstDraftPromptPayload
} = require("../modules/tr-v2/build-first-draft-prompt-payload");
const {
  buildFirstDraftPromptContract
} = require("../modules/tr-v2/build-first-draft-prompt-contract");
const {
  buildFirstDraftModelMessageContract
} = require("../modules/tr-v2/build-first-draft-model-message-contract");

function buildPromptContract({ payloadPolicy = null } = {}) {
  return {
    selection: {
      packVariantRef: "pack.variant.formal",
      intentTargetRef: "intent.formal",
      audienceTargetRef: "audience.formal"
    },
    promptMaterialPlan: {
      source: "pack_policy",
      schemaVersion: "tad_os_prompt_material_plan_test_v1",
      payloadPolicy
    },
    generationObligations: {
      audienceExecutionContract: {
        speakerRole: "formal_speaker",
        targetAudience: "formal_audience",
        toneRequirement: "formal_tone",
        directAddressSignals: ["signal_a", "signal_b", "signal_c", "signal_d", "signal_e"],
        allowedHelpTargets: ["target_a", "target_b", "target_c", "target_d", "target_e"],
        forbiddenAudienceDrift: [
          { transferType: "transfer_a" },
          { transferType: "transfer_b" },
          { transferType: "transfer_c" },
          { transferType: "transfer_d" }
        ]
      },
      requiredCorePoints: [
        {
          pointId: "point_a",
          semanticLabel: "formal point",
          forbiddenSubstitutions: ["sub_a", "sub_b", "sub_c", "sub_d", "sub_e"]
        }
      ],
      closureRequirement: {
        required: true,
        acceptedSignals: ["close_a", "close_b", "close_c", "close_d", "close_e"]
      }
    }
  };
}

test("tr-v2 first draft prompt payload 在 Pack 未声明预算时保留完整数组", () => {
  const payload = buildExecutableFirstDraftPromptPayload({
    promptContract: buildPromptContract()
  });

  assert.equal(payload.audience_execution_contract.directAddressSignals.length, 5);
  assert.equal(payload.audience_execution_contract.allowedHelpTargets.length, 5);
  assert.equal(payload.audience_execution_contract.forbiddenAudienceDrift.length, 4);
  assert.equal(payload.generation_obligations.required[0].forbiddenSubstitutions.length, 5);
  assert.equal(payload.generation_boundaries.closureExecutionContract.acceptedSignals.length, 5);
});

test("tr-v2 first draft prompt payload 只按 Pack payload policy 声明预算裁剪", () => {
  const payload = buildExecutableFirstDraftPromptPayload({
    promptContract: buildPromptContract({
      payloadPolicy: {
        source: "pack_policy",
        fieldBudgets: {
          directAddressSignals: 2,
          allowedHelpTargets: 3,
          forbiddenAudienceDrift: 1,
          forbiddenSubstitutions: 2,
          closureAcceptedSignals: 4
        }
      }
    })
  });

  assert.deepEqual(payload.audience_execution_contract.directAddressSignals, ["signal_a", "signal_b"]);
  assert.deepEqual(payload.audience_execution_contract.allowedHelpTargets, ["target_a", "target_b", "target_c"]);
  assert.deepEqual(payload.audience_execution_contract.forbiddenAudienceDrift, [{ transferType: "transfer_a" }]);
  assert.deepEqual(payload.generation_obligations.required[0].forbiddenSubstitutions, ["sub_a", "sub_b"]);
  assert.deepEqual(
    payload.generation_boundaries.closureExecutionContract.acceptedSignals,
    ["close_a", "close_b", "close_c", "close_d"]
  );
});

test("tr-v2 first draft prompt contract 不做运行期固定裁剪", () => {
  const promptContract = buildFirstDraftPromptContract({
    firstDraftCard: {
      packSelectionRef: "active_context_v2:budget_prompt_contract",
      generationObligations: {
        source: {
          sourceSetId: "budget_prompt_contract:set"
        },
        openingRequirement: {
          acceptedSignals: ["open_a", "open_b", "open_c", "open_d", "open_e"]
        },
        audienceExecutionContract: {
          speakerRole: "formal_speaker",
          targetAudience: "formal_audience",
          toneRequirement: "formal_tone",
          directAddressSignals: ["signal_a", "signal_b", "signal_c", "signal_d", "signal_e"],
          allowedHelpTargets: ["target_a", "target_b", "target_c", "target_d", "target_e"],
          forbiddenAudienceDrift: [
            { transferType: "transfer_a", summary: "A" },
            { transferType: "transfer_b", summary: "B" },
            { transferType: "transfer_c", summary: "C" },
            { transferType: "transfer_d", summary: "D" }
          ]
        }
      },
      promptMaterialPlan: {
        source: "pack_policy",
        modelMessageContract: {
          source: "pack_policy",
          systemMessage: "follow contract",
          sectionOrder: ["generation_obligations"]
        }
      }
    },
    draftCheckCard: {
      validationObligations: {
        source: {
          sourceSetId: "budget_prompt_contract:set"
        }
      },
      validationPolicy: {
        source: "pack_policy",
        audienceBoundaryPolicy: {
          allowedHelpTargets: ["target_a", "target_b", "target_c", "target_d", "target_e"],
          forbiddenTransfers: [
            { transferType: "transfer_a", summary: "A" },
            { transferType: "transfer_b", summary: "B" },
            { transferType: "transfer_c", summary: "C" },
            { transferType: "transfer_d", summary: "D" }
          ]
        }
      }
    }
  });

  assert.deepEqual(promptContract.generationObligations.audienceExecutionContract.directAddressSignals, [
    "signal_a",
    "signal_b",
    "signal_c",
    "signal_d",
    "signal_e"
  ]);
  assert.deepEqual(promptContract.generationObligations.audienceExecutionContract.allowedHelpTargets, [
    "target_a",
    "target_b",
    "target_c",
    "target_d",
    "target_e"
  ]);
  assert.equal(promptContract.generationObligations.audienceExecutionContract.forbiddenAudienceDrift.length, 4);
});

function buildExecutablePayloadForMessage({ payloadPolicy = null } = {}) {
  return {
    schemaVersion: "tad_os_tr_v2_first_draft_executable_payload_v1",
    locked_contract: {},
    task_objective: {},
    audience_execution_contract: {
      directAddressSignals: ["signal_a", "signal_b", "signal_c", "signal_d", "signal_e"],
      allowedHelpTargets: ["target_a", "target_b", "target_c", "target_d", "target_e"],
      forbiddenAudienceDrift: [
        { transferType: "transfer_a" },
        { transferType: "transfer_b" },
        { transferType: "transfer_c" },
        { transferType: "transfer_d" }
      ]
    },
    generation_obligations: {
      required: [
        {
          obligationId: "required:point_a",
          pointId: "point_a",
          forbiddenSubstitutions: ["sub_a", "sub_b", "sub_c", "sub_d", "sub_e"]
        }
      ]
    },
    admitted_fact_materials: {
      materials: []
    },
    output_contract: {},
    generation_boundaries: {
      closureExecutionContract: {
        acceptedSignals: ["close_a", "close_b", "close_c", "close_d", "close_e"],
        forbiddenClosureDrift: ["drift_a", "drift_b", "drift_c"]
      }
    },
    model_message_contract: {
      source: "pack_policy",
      systemMessage: "follow contract",
      sectionOrder: [
        "audience_execution_contract",
        "generation_obligations",
        "generation_boundaries"
      ],
      rendererPolicy: {
        source: "pack_policy",
        schemaVersion: "tad_os_model_facing_renderer_policy_test_v1",
        policyId: "generic.first_draft.renderer",
        sourceSetId: "generic_source_set",
        rendererMode: "generic_task_brief",
        sectionTitleStyle: "plain",
        sectionSeparator: "\n\n",
        arraySeparator: "、",
        requiredSections: ["generation_obligations"],
        sectionRenderers: [
          {
            sectionId: "generation_obligations",
            title: "generation_obligations",
            itemPath: "generation_obligations.required",
            itemPrefix: "- ",
            itemFields: [
              { path: "pointId" }
            ],
            itemTemplate: "{{pointId}}"
          }
        ]
      },
      payloadPolicy
    }
  };
}

test("tr-v2 first draft prompt payload 为 opening priority 派生去重后的 required 列表", () => {
  const payload = buildExecutableFirstDraftPromptPayload({
    promptContract: {
      generationObligations: {
        requiredCorePoints: [
          {
            pointId: "point_opening",
            coreMeaning: "今天有雨，开头先提醒路面湿滑",
            presentationPriority: 100
          },
          {
            pointId: "point_regular",
            coreMeaning: "上下学路上不追跑打闹"
          }
        ]
      }
    }
  });

  assert.deepEqual(
    payload.generation_obligations.openingPriorityRequired.map((item) => item.pointId),
    ["point_opening"]
  );
  assert.deepEqual(
    payload.generation_obligations.requiredWithoutOpeningPriority.map((item) => item.pointId),
    ["point_regular"]
  );
  assert.equal(payload.generation_obligations.openingPriorityRequired[0].openingLeadExample, undefined);
});

test("tr-v2 first draft model message contract 未声明消息预算时保留完整数组", () => {
  const messageContract = buildFirstDraftModelMessageContract({
    executablePromptPayload: buildExecutablePayloadForMessage()
  });

  assert.equal(messageContract.messageContractStatus, "ready");
  assert.equal(messageContract.modelFacingSections.audience_execution_contract.directAddressSignals.length, 5);
  assert.equal(messageContract.modelFacingSections.audience_execution_contract.allowedHelpTargets.length, 5);
  assert.equal(messageContract.modelFacingSections.audience_execution_contract.forbiddenAudienceDrift.length, 4);
  assert.equal(messageContract.modelFacingSections.generation_obligations.required[0].forbiddenSubstitutions.length, 5);
  assert.equal(
    messageContract.modelFacingSections.generation_boundaries.closureExecutionContract.acceptedSignals.length,
    5
  );
});

test("tr-v2 first draft model message contract 保留去重后的 required 列表供 renderer 使用", () => {
  const messageContract = buildFirstDraftModelMessageContract({
    executablePromptPayload: {
      ...buildExecutablePayloadForMessage(),
      generation_obligations: {
        required: [
          { obligationId: "required:point_opening", pointId: "point_opening", coreMeaning: "今天有雨" },
          { obligationId: "required:point_regular", pointId: "point_regular", coreMeaning: "上下学路上不追跑打闹" }
        ],
        requiredWithoutOpeningPriority: [
          { obligationId: "required:point_regular", pointId: "point_regular", coreMeaning: "上下学路上不追跑打闹" }
        ],
        openingPriorityRequired: [
          { obligationId: "required:point_opening", pointId: "point_opening", openingLeadExample: "同学们，今天有雨。" }
        ]
      }
    }
  });

  assert.deepEqual(
    messageContract.modelFacingSections.generation_obligations.requiredWithoutOpeningPriority.map((item) => item.pointId),
    ["point_regular"]
  );
});

test("tr-v2 renderer 只渲染 Pack 明确声明的 section，不自动注入 opening priority", () => {
  const messageContract = buildFirstDraftModelMessageContract({
    executablePromptPayload: {
      ...buildExecutablePayloadForMessage(),
      generation_obligations: {
        required: [
          { obligationId: "required:point_opening", pointId: "point_opening", coreMeaning: "今天有雨" },
          { obligationId: "required:point_regular", pointId: "point_regular", coreMeaning: "上下学路上不追跑打闹" }
        ],
        requiredWithoutOpeningPriority: [
          { obligationId: "required:point_regular", pointId: "point_regular", coreMeaning: "上下学路上不追跑打闹" }
        ],
        openingPriorityRequired: [
          { obligationId: "required:point_opening", pointId: "point_opening", openingLeadExample: "同学们，今天有雨。" }
        ]
      }
    }
  });

  assert.equal(messageContract.messageContractStatus, "ready");
  assert.deepEqual(messageContract.sectionOrder, ["generation_obligations"]);
  assert.equal(
    messageContract.renderedModelFacingSections.some((section) => section.sectionId === "opening_priority"),
    false
  );
  assert.doesNotMatch(messageContract.userMessage, /开头优先提醒|实时情况|不要逐条照抄/u);
});

test("tr-v2 first draft model message contract 只按 Pack node message policy 声明预算裁剪", () => {
  const messageContract = buildFirstDraftModelMessageContract({
    executablePromptPayload: buildExecutablePayloadForMessage({
      payloadPolicy: {
        source: "pack_policy",
        fieldBudgets: {
          directAddressSignals: 2,
          allowedHelpTargets: 3,
          forbiddenAudienceDrift: 1,
          forbiddenSubstitutions: 2,
          closureAcceptedSignals: 4,
          forbiddenClosureDrift: 2
        }
      }
    })
  });

  assert.deepEqual(messageContract.modelFacingSections.audience_execution_contract.directAddressSignals, [
    "signal_a",
    "signal_b"
  ]);
  assert.deepEqual(messageContract.modelFacingSections.audience_execution_contract.allowedHelpTargets, [
    "target_a",
    "target_b",
    "target_c"
  ]);
  assert.deepEqual(messageContract.modelFacingSections.audience_execution_contract.forbiddenAudienceDrift, [
    { transferType: "transfer_a" }
  ]);
  assert.deepEqual(messageContract.modelFacingSections.generation_obligations.required[0].forbiddenSubstitutions, [
    "sub_a",
    "sub_b"
  ]);
  assert.deepEqual(
    messageContract.modelFacingSections.generation_boundaries.closureExecutionContract.acceptedSignals,
    ["close_a", "close_b", "close_c", "close_d"]
  );
  assert.deepEqual(
    messageContract.modelFacingSections.generation_boundaries.closureExecutionContract.forbiddenClosureDrift,
    ["drift_a", "drift_b"]
  );
});

test("tr-v2 first draft prompt contract 不写死数组截断预算", () => {
  const promptContract = buildFirstDraftPromptContract({
    firstDraftCard: {
      packSelectionRef: "context.formal",
      generationObligations: {
        audienceExecutionContract: {
          directAddressSignals: ["open_a", "open_b", "open_c", "open_d", "open_e"],
          allowedHelpTargets: ["help_a", "help_b", "help_c", "help_d", "help_e", "help_f", "help_g"],
          forbiddenAudienceDrift: [
            { transferType: "transfer_a" },
            { transferType: "transfer_b" },
            { transferType: "transfer_c" },
            { transferType: "transfer_d" },
            { transferType: "transfer_e" }
          ]
        },
        openingRequirement: {
          acceptedSignals: ["open_a", "open_b", "open_c", "open_d", "open_e"]
        }
      }
    },
    draftCheckCard: {
      validationObligations: {
        source: { sourceSetId: "source.formal" }
      },
      validationPolicy: {
        audienceBoundaryPolicy: {
          allowedHelpTargets: ["help_a", "help_b", "help_c", "help_d", "help_e", "help_f", "help_g"],
          forbiddenTransfers: [
            { transferType: "transfer_a" },
            { transferType: "transfer_b" },
            { transferType: "transfer_c" },
            { transferType: "transfer_d" },
            { transferType: "transfer_e" }
          ]
        }
      }
    }
  });

  assert.equal(promptContract.generationObligations.audienceExecutionContract.directAddressSignals.length, 5);
  assert.equal(promptContract.generationObligations.audienceExecutionContract.allowedHelpTargets.length, 7);
  assert.equal(promptContract.generationObligations.audienceExecutionContract.forbiddenAudienceDrift.length, 5);
});

test("tr-v2 first draft model message contract 不二次写死数组截断预算", () => {
  const executablePromptPayload = buildExecutableFirstDraftPromptPayload({
    promptContract: buildPromptContract()
  });
  const modelMessageContract = buildFirstDraftModelMessageContract({
    executablePromptPayload
  });
  const sections = modelMessageContract.modelFacingSections;

  assert.equal(sections.audience_execution_contract.directAddressSignals.length, 5);
  assert.equal(sections.audience_execution_contract.allowedHelpTargets.length, 5);
  assert.equal(sections.audience_execution_contract.forbiddenAudienceDrift.length, 4);
  assert.equal(sections.generation_obligations.required[0].forbiddenSubstitutions.length, 5);
  assert.equal(sections.generation_boundaries.closureExecutionContract.acceptedSignals.length, 5);
});
