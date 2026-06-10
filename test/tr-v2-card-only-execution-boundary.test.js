"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { runFirstDraftNode } = require("../modules/tr-v2/run-first-draft-node");
const { buildRuntimeDiagnostics } = require("../modules/tr-v2/runtime-diagnostics");

function buildModelMessageContract() {
  return {
    source: "pack_policy",
    schemaVersion: "tad_os_model_message_contract_test_v1",
    contractId: "tr_v2_card_only.first_draft.message",
    sourceSetId: "source-set:card",
    systemMessage: "execute formal contract",
    formalObligationConsumption: {
      sectionKeys: ["generation_obligations", "output_contract"]
    },
    sectionOrder: ["generation_obligations", "output_contract"],
    rendererPolicy: {
      source: "pack_policy",
      schemaVersion: "tad_os_model_facing_renderer_policy_test_v1",
      policyId: "tr_v2_card_only.first_draft.renderer",
      sourceSetId: "source-set:card",
      rendererMode: "generic_task_brief",
      sectionTitleStyle: "plain",
      sectionSeparator: "\n\n",
      arraySeparator: "、",
      requiredSections: ["generation_obligations", "output_contract"],
      sectionRenderers: [
        {
          sectionId: "generation_obligations",
          title: "generation_obligations",
          itemPath: "generation_obligations.required",
          itemPrefix: "- ",
          itemFields: [
            { path: "coreMeaning" }
          ],
          itemTemplate: "{{coreMeaning}}"
        },
        {
          sectionId: "output_contract",
          title: "output_contract",
          path: "output_contract.titleInstruction"
        }
      ]
    }
  };
}

function buildStructuredOutputContract() {
  return {
    source: "pack_policy",
    schemaVersion: "tad_os_structured_output_contract_test_v1",
    policyId: "tr_v2_card_only.first_draft.output",
    sourceSetId: "source-set:card",
    outputMode: "structured_json",
    responseFormat: "json_schema",
    responseSchema: {
      type: "object",
      required: ["title", "body", "sections"],
      properties: {
        title: { type: "string" },
        body: { type: "string" },
        sections: {
          type: "array",
          items: { type: "object" }
        },
        metadata: {
          type: "object"
        }
      },
      additionalProperties: true
    }
  };
}

function buildCardOnlyBundle() {
  return {
    schemaVersion: "tad_os_runtime_execution_bundle_v2",
    activeContextRef: "active_context_v2:card-only",
    firstDraftCard: {
      schemaVersion: "tad_os_first_draft_card_v2",
      nodeId: "tr-v2.first_draft",
      packSelectionRef: "active_context_v2:card-only",
      requestAdaptationRef: "active_context_v2:card-only",
      generationObligations: {
        source: {
          sourceSetId: "source-set:card",
          sourceRef: "card.generation"
        },
        requiredCorePoints: [
          {
            pointId: "card_required_point",
            semanticLabel: "card required point"
          }
        ],
        optionalSupportPoints: [],
        outputContract: {
          targetLengthRange: [20, 40],
          maxActionPointCount: 1
        }
      },
      promptMaterialPlan: {
        source: "pack_policy",
        schemaVersion: "tad_os_prompt_material_plan_v2",
        modelMessageContract: buildModelMessageContract()
      },
      runtimeStrategyPack: {
        source: "pack_policy",
        schemaVersion: "tad_os_runtime_strategy_pack_test_v1",
        policyId: "tr_v2_card_only.runtime_strategy",
        sourceSetId: "source-set:card"
      },
      factRequirements: {
        source: "card.fact_requirements",
        requiredFactIds: ["fact:card"]
      },
      admittedFacts: {
        source: "card.admitted_facts",
        admittedFacts: [
          {
            factId: "fact:card",
            factType: "generic_fact",
            generationAllowed: true
          }
        ]
      },
      outputContract: {
        titleInstruction: "标题直接点明主题",
        targetLengthRange: [20, 40],
        maxActionPointCount: 1
      },
      structuredOutputContract: buildStructuredOutputContract()
    },
    draftCheckCard: {
      schemaVersion: "tad_os_draft_check_card_v2",
      nodeId: "tr-v2.draft_check",
      validationObligations: {
        source: {
          sourceSetId: "source-set:card",
          sourceRef: "card.validation"
        },
        requiredPointIds: ["card_required_point"]
      },
      validationPolicy: {
        source: "pack_policy",
        version: "validation-card"
      }
    },
    repairCard: {
      schemaVersion: "tad_os_repair_card_v2",
      nodeId: "tr-v2.repair",
      repairPolicy: {
        source: "pack_policy",
        version: "repair-card"
      },
      failurePolicy: {
        source: "pack_policy",
        version: "failure-card"
      },
      latencyProfile: {
        source: "pack_policy",
        schemaVersion: "latency-card"
      },
      syncRepairPolicy: {
        source: "pack_policy",
        schemaVersion: "sync-repair-card"
      }
    },
    finisherCard: {
      schemaVersion: "tad_os_finisher_card_v2",
      nodeId: "tr-v2.finisher",
      deliveryDecision: {
        source: "pack_policy",
        schemaVersion: "delivery-card"
      },
      failurePolicy: {
        source: "pack_policy",
        version: "failure-card"
      }
    },
    activeContextV2: {
      runtimePlan: {
        generationObligations: {
          source: {
            sourceSetId: "source-set:wrong"
          },
          requiredCorePoints: [
            {
              pointId: "wrong_required_point",
              semanticLabel: "wrong required point"
            }
          ]
        },
        factRequirements: {
          requiredFactIds: ["fact:wrong"]
        }
      },
      packSelection: {
        packId: "pack:wrong"
      }
    },
    bundleSummary: {
      bundlePresent: true,
      cardNames: ["firstDraftCard", "draftCheckCard", "repairCard", "finisherCard"],
      serializedSize: 1,
      profileMode: "runtime_execution_bundle_v2_strict"
    }
  };
}

test("tr-v2 首稿节点只从 RNC 卡片读取生成合同，不读取 bundle 夹带上下文", () => {
  const bundle = buildCardOnlyBundle();
  const result = runFirstDraftNode({ runtimeExecutionBundleV2: bundle });

  assert.equal(result.status, "execution_not_configured");
  assert.equal(result.promptContract.generationObligations.source.sourceSetId, "source-set:card");
  assert.equal(result.promptContract.generationObligations.requiredCorePoints[0].pointId, "card_required_point");
  assert.equal(result.promptContract.factMaterialPlan.requiredFactIds[0], "fact:card");
  assert.equal(result.promptContractSummary.factRequirementSource, "card.fact_requirements");
  assert.equal(result.promptContract.selection.contextRef, "active_context_v2:card-only");
  assert.equal(
    JSON.stringify(result.promptContract).includes("wrong_required_point"),
    false
  );
});

test("tr-v2 运行诊断只从卡片和 activeContextRef 汇总来源", () => {
  const bundle = buildCardOnlyBundle();
  const firstDraft = runFirstDraftNode({ runtimeExecutionBundleV2: bundle });
  const diagnostics = buildRuntimeDiagnostics({
    runtimeExecutionBundleV2: bundle,
    nodeResults: {
      firstDraft
    }
  });

  assert.equal(diagnostics.formalMainline.compareSummary.selectedPackRefs.activeContextRef, "active_context_v2:card-only");
  assert.equal(diagnostics.formalMainline.compareSummary.selectedPackRefs.packSelectionRef, "active_context_v2:card-only");
  assert.equal(diagnostics.formalMainline.compareSummary.factAdmissionSummary.requiredFactCount, 1);
  assert.equal(diagnostics.formalMainline.packRuntimePolicyDiagnostics.policySource, "pack_policy");
  assert.equal(
    diagnostics.formalMainline.packRuntimePolicyDiagnostics.authorityReadPathSummary.includes(
      "runtimeExecutionBundleV2.firstDraftCard.runtimeStrategyPack"
    ),
    true
  );
  assert.equal(JSON.stringify(diagnostics).includes("pack:wrong"), false);
});
