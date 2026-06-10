"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  buildRuntimeV2FormalChainInvokers,
  evaluateRuntimeV2FinalReleaseGate,
  runRuntimeV2FormalMainChain
} = require("../modules/tr-v2/orchestrator");
const { runDraftCheckNode } = require("../modules/tr-v2/run-draft-check-node");

function braceTitleWrapperPolicy() {
  return {
    required: true,
    left: "{",
    right: "}",
    label: "test_brace_title"
  };
}

function latinWordLanguagePolicy() {
  return {
    forbiddenPatterns: [
      {
        pattern: "[A-Za-z]{3,}",
        flags: "u",
        repairHint: "language_mixing"
      }
    ]
  };
}

function rendererPolicy({
  policyId = "generic.renderer",
  requiredSections = ["current_draft"],
  generationItemPath = "formalObligations.generation.requiredCorePoints"
} = {}) {
  return {
    source: "pack_policy",
    schemaVersion: "tad_os_model_facing_renderer_policy_test_v1",
    policyId,
    sourceSetId: "generic_source_set",
    rendererMode: "generic_task_brief",
    sectionTitleStyle: "plain",
    sectionSeparator: "\n\n",
    arraySeparator: "、",
    requiredSections,
    sectionRenderers: [
      {
        sectionId: "current_draft",
        title: "current_draft",
        fields: [
          { path: "currentDraft.body", label: "body" }
        ]
      },
      {
        sectionId: "generation_obligations",
        title: "generation_obligations",
        itemPath: generationItemPath,
        itemPrefix: "- ",
        itemFields: [
          { path: "coreMeaning" }
        ],
        itemTemplate: "{{coreMeaning}}"
      },
      {
        sectionId: "draft_check",
        title: "draft_check",
        fields: [
          { path: "draftCheck.status", label: "status" },
          { path: "draftCheck.blockingIssueCount", label: "blockingIssueCount" }
        ]
      },
      {
        sectionId: "repair_result",
        title: "repair_result",
        fields: [
          { path: "repair.repairedDraft.body", label: "body" }
        ]
      }
    ]
  };
}

function modelMessageContract(content, options = {}) {
  return {
    source: "pack_policy",
    schemaVersion: "tad_os_model_message_contract_test_v1",
    contractId: options.contractId || "generic.message.contract",
    sourceSetId: "generic_source_set",
    systemMessage: content,
    formalObligationConsumption: {
      sectionKeys: options.requiredSections || ["current_draft"]
    },
    sectionOrder: options.requiredSections || ["current_draft"],
    rendererPolicy: rendererPolicy({
      policyId: options.rendererPolicyId || "generic.renderer",
      requiredSections: options.requiredSections || ["current_draft"],
      generationItemPath: options.generationItemPath || "formalObligations.generation.requiredCorePoints"
    })
  };
}

function issueAwareRepairMessageContract(content) {
  return {
    source: "pack_policy",
    schemaVersion: "tad_os_model_message_contract_test_v1",
    contractId: "generic.repair.issue_aware.message",
    sourceSetId: "generic_source_set",
    systemMessage: content,
    formalObligationConsumption: {
      sectionKeys: ["draft_check"]
    },
    sectionOrder: ["draft_check"],
    rendererPolicy: {
      source: "pack_policy",
      schemaVersion: "tad_os_model_facing_renderer_policy_test_v1",
      policyId: "generic.repair.issue_aware.renderer",
      sourceSetId: "generic_source_set",
      rendererMode: "generic_task_brief",
      sectionTitleStyle: "plain",
      sectionSeparator: "\n\n",
      arraySeparator: "、",
      requiredSections: ["draft_check"],
      sectionRenderers: [
        {
          sectionId: "draft_check",
          title: "draft_check",
          itemPath: "draftCheck.issues",
          itemPrefix: "- ",
          itemFields: [
            { path: "issueType", label: "issueType" },
            { path: "repairHint", label: "repairHint" }
          ],
          itemTemplate: "{{issueType}} / {{repairHint}}"
        }
      ]
    }
  };
}

function channelAwareCheckerMessageContract(content) {
  return {
    source: "pack_policy",
    schemaVersion: "tad_os_model_message_contract_test_v1",
    contractId: "generic.check.channel_aware.message",
    sourceSetId: "generic_source_set",
    systemMessage: content,
    formalObligationConsumption: {
      sectionKeys: ["current_draft"]
    },
    sectionOrder: ["current_draft"],
    rendererPolicy: {
      source: "pack_policy",
      schemaVersion: "tad_os_model_facing_renderer_policy_test_v1",
      policyId: "generic.check.channel_aware.renderer",
      sourceSetId: "generic_source_set",
      rendererMode: "generic_task_brief",
      sectionTitleStyle: "plain",
      sectionSeparator: "\n\n",
      arraySeparator: "、",
      requiredSections: ["current_draft"],
      sectionRenderers: [
        {
          sectionId: "current_draft",
          title: "current_draft",
          itemPath: "currentDraft.channels",
          itemPrefix: "- ",
          itemFields: [
            { path: "channelType", label: "channelType" },
            { path: "audience", label: "audience" }
          ],
          itemTemplate: "{{channelType}} / {{audience}}"
        }
      ]
    }
  };
}

function detailAwareMessageContract(content, { contractId = "generic.detail_aware.message", includeRepairResult = false } = {}) {
  const requiredSections = includeRepairResult
    ? ["current_draft", "draft_check", "repair_result"]
    : ["current_draft", "draft_check"];
  const sectionRenderers = [
    {
      sectionId: "current_draft",
      title: "current_draft",
      fields: [
        { path: "currentDraft.body", label: "body" }
      ],
      itemPath: "currentDraft.channels",
      itemPrefix: "- ",
      itemFields: [
        { path: "channelType", label: "channelType" },
        { path: "audience", label: "audience" }
      ],
      itemTemplate: "{{channelType}} / {{audience}}"
    },
    {
      sectionId: "draft_check",
      title: "draft_check",
      fields: [
        { path: "draftCheck.repairInstruction.mode", label: "repairMode" }
      ],
      itemPath: "draftCheck.issues",
      itemPrefix: "- ",
      itemFields: [
        { path: "issueType", label: "issueType" },
        { path: "repairHint", label: "repairHint" }
      ],
      itemTemplate: "{{issueType}} / {{repairHint}}"
    }
  ];

  if (includeRepairResult) {
    sectionRenderers.push({
      sectionId: "repair_result",
      title: "repair_result",
      itemPath: "repair.repairedDraft.channels",
      itemPrefix: "- ",
      itemFields: [
        { path: "channelType", label: "channelType" },
        { path: "audience", label: "audience" }
      ],
      itemTemplate: "{{channelType}} / {{audience}}"
    });
  }

  return {
    source: "pack_policy",
    schemaVersion: "tad_os_model_message_contract_test_v1",
    contractId,
    sourceSetId: "generic_source_set",
    systemMessage: content,
    formalObligationConsumption: {
      sectionKeys: requiredSections
    },
    sectionOrder: requiredSections,
    rendererPolicy: {
      source: "pack_policy",
      schemaVersion: "tad_os_model_facing_renderer_policy_test_v1",
      policyId: `${contractId}.renderer`,
      sourceSetId: "generic_source_set",
      rendererMode: "generic_task_brief",
      sectionTitleStyle: "plain",
      sectionSeparator: "\n\n",
      arraySeparator: "、",
      requiredSections,
      sectionRenderers
    }
  };
}

function structuredOutputContract() {
  return {
    source: "pack_policy",
    schemaVersion: "tad_os_structured_output_contract_test_v1",
    policyId: "generic.draft_check.structured_output",
    sourceSetId: "generic_source_set",
    outputMode: "structured_json",
    responseFormat: "json_schema",
    responseSchema: {
      type: "object",
      required: ["status", "issues"],
      properties: {
        status: { type: "string", enum: ["pass", "fail"] },
        issues: { type: "array", items: { type: "object" } }
      }
    },
    strict: true
  };
}

function draftStructuredOutputContract(nodeName, wrapperField) {
  return {
    source: "pack_policy",
    schemaVersion: "tad_os_structured_output_contract_test_v1",
    policyId: `generic.${nodeName}.structured_output`,
    sourceSetId: "generic_source_set",
    outputMode: "structured_json",
    responseFormat: "json_schema",
    responseSchema: {
      type: "object",
      required: [wrapperField],
      properties: {
        [wrapperField]: {
          type: "object",
          required: ["title", "body"],
          properties: {
            title: { type: "string" },
            body: { type: "string" },
            sections: { type: "array", items: { type: "object" } }
          },
          additionalProperties: true
        }
      },
      additionalProperties: true
    },
    strict: true
  };
}

function repairStructuredOutputContractWithClearCheck() {
  const contract = draftStructuredOutputContract("repair", "repairedDraft");
  contract.responseSchema.properties.repairDraftCheck = {
    type: "object",
    required: ["checkResult"],
    properties: {
      checkResult: {
        type: "object",
        required: ["status", "issues"],
        properties: {
          status: { type: "string", enum: ["pass", "fail"] },
          issues: { type: "array", items: { type: "object" } },
          blockingIssueCount: { type: "number" }
        },
        additionalProperties: true
      }
    },
    additionalProperties: true
  };
  return contract;
}

function firstDraftStructuredOutputContract() {
  return {
    source: "pack_policy",
    schemaVersion: "tad_os_structured_output_contract_test_v1",
    policyId: "generic.first_draft.structured_output",
    sourceSetId: "generic_source_set",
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
        }
      },
      additionalProperties: true
    },
    strict: true
  };
}

function readRuntimePayload(messages) {
  assert.equal(messages.length, 2);
  assert.equal(messages[1].role, "user");
  return messages[1].content;
}

function createCapturingAssistantClient() {
  const calls = [];

  return {
    calls,
    async invokeJsonDetailed({ messages, config }) {
      calls.push({
        nodeId: config?.nodeId || null,
        messages
      });

      const routeMeta = {
        ok: true,
        httpStatus: 200,
        elapsedMs: 1,
        contentLength: 1,
        providerInvoked: true,
        transportInvoked: true
      };

      if (config?.nodeId === "tr-v2.draft_check") {
        return {
          routeMeta,
          modelOutput: {
            status: "pass",
            issues: []
          }
        };
      }

      if (config?.nodeId === "tr-v2.repair") {
        return {
          routeMeta,
          modelOutput: {
            repairedDraft: {
              body: "repaired body"
            }
          }
        };
      }

      if (config?.nodeId === "tr-v2.finisher") {
        return {
          routeMeta,
          modelOutput: {
            finalDraft: {
              body: "final body"
            }
          }
        };
      }

      return {
        routeMeta,
        modelOutput: {
          body: "first body"
        }
      };
    }
  };
}

function buildRuntimeExecutionBundle() {
  const source = {
    sourceRef: "pack.obligations",
    sourceSetId: "generic_source_set"
  };

  return {
    schemaVersion: "tad_os_runtime_execution_bundle_v2",
    activeContextRef: "active_context_v2:runtime-payload-test",
    sourceRefs: ["pack.generic"],
    firstDraftCard: {
      schemaVersion: "tad_os_first_draft_card_v2",
      nodeId: "tr-v2.first_draft",
      packSelectionRef: "active_context_v2:runtime-payload-test",
      requestAdaptationRef: "active_context_v2:runtime-payload-test",
      generationObligations: {
        schemaVersion: "tad_os_generation_obligations_test_v1",
        source,
        requiredCorePoints: [
          {
            pointId: "generic_point",
            coreMeaning: "generic required meaning"
          }
        ],
        optionalSupportPoints: [],
        outputContract: {
          targetLengthRange: [1, 80],
          maxActionPointCount: 1
        }
      },
      promptMaterialPlan: {
        source: "pack_policy",
        modelMessageContract: modelMessageContract("Pack first draft contract.", {
          contractId: "generic.first_draft.message",
          rendererPolicyId: "generic.first_draft.renderer",
          requiredSections: ["generation_obligations"],
          generationItemPath: "generation_obligations.required"
        })
      },
      factRequirements: {
        source: "pack.fact_requirements",
        requiredFactIds: ["fact.generic"],
        requiredFactTypes: ["generic_fact"]
      },
      admittedFacts: {
        source: "pack.admitted_facts",
        admittedFacts: [
          {
            factId: "fact.generic",
            factType: "generic_fact",
            admissionState: "admitted",
            generationAllowed: true
          }
        ]
      },
      outputContract: {
        targetLengthRange: [1, 80],
        maxActionPointCount: 1
      },
      structuredOutputContract: firstDraftStructuredOutputContract()
    },
    draftCheckCard: {
      schemaVersion: "tad_os_draft_check_card_v2",
      nodeId: "tr-v2.draft_check",
      generationObligations: {
        schemaVersion: "tad_os_generation_obligations_test_v1",
        source,
        requiredCorePoints: [
          {
            pointId: "generic_point",
            coreMeaning: "generic required meaning"
          }
        ],
        optionalSupportPoints: [],
        outputContract: {
          targetLengthRange: [1, 80],
          maxActionPointCount: 1
        }
      },
      validationObligations: {
        schemaVersion: "tad_os_validation_obligations_test_v1",
        source,
        requiredPointIds: ["generic_point"],
        blockingIssueTypes: ["generic_issue"]
      },
      validationPolicy: {
        source: "pack_policy",
        modelMessageContract: modelMessageContract("check contract")
      },
      modelMessageContract: modelMessageContract("check contract"),
      nodeRuntimeConfig: {
        mode: "llm_check",
        executionMode: "llm_check",
        structuredOutput: structuredOutputContract()
      }
    },
    repairCard: {
      schemaVersion: "tad_os_repair_card_v2",
      nodeId: "tr-v2.repair",
      repairPolicy: {
        source: "pack_policy",
        modelMessageContract: modelMessageContract("repair contract", {
          contractId: "generic.repair.message",
          rendererPolicyId: "generic.repair.renderer",
          requiredSections: ["current_draft", "draft_check"]
        })
      },
      repairContract: {
        source: "pack_policy",
        modelMessageContract: modelMessageContract("repair contract", {
          contractId: "generic.repair.message",
          rendererPolicyId: "generic.repair.renderer",
          requiredSections: ["current_draft", "draft_check"]
        })
      },
      failurePolicy: {
        source: "pack_policy"
      },
      runtimeStrategyPack: {
        source: "pack_policy",
        schemaVersion: "tad_os_runtime_strategy_pack_v1",
        policyId: "generic.runtime_strategy_pack.repair",
        sourceSetId: "generic_source_set",
        nodeStrategies: {
          repair: {
            source: "pack_policy",
            mode: "targeted_revision",
            maxRounds: 1,
            activationPolicy: {
              statuses: ["fail"],
              issueCountFields: ["blockingIssueCount"]
            }
          }
        },
        transitionPolicy: {
          repairTriggerStatuses: ["fail"]
        },
        recovery: {
          repairEnabled: true,
          maxRepairRounds: 1
        },
        latencyTargets: {
          syncRepairBudgetMs: 6000
        }
      },
      nodeRuntimeConfig: {
        mode: "targeted_revision",
        executionMode: "targeted_revision",
        syncRepairAllowed: true,
        maxRounds: 1,
        activationPolicy: {
          statuses: ["fail"],
          issueCountFields: ["blockingIssueCount"]
        },
        repairEnabled: true,
        timeoutMs: 6000,
        structuredOutput: draftStructuredOutputContract("repair", "repairedDraft")
      }
    },
    finisherCard: {
      schemaVersion: "tad_os_finisher_card_v2",
      nodeId: "tr-v2.finisher",
      modelMessageContract: modelMessageContract("finish contract", {
        contractId: "generic.finisher.message",
        rendererPolicyId: "generic.finisher.renderer",
        requiredSections: ["current_draft", "draft_check"]
      }),
      deliveryDecision: {
        source: "pack_policy"
      },
      runtimeStrategyPack: {
        source: "pack_policy",
        schemaVersion: "tad_os_runtime_strategy_pack_v1",
        policyId: "generic.runtime_strategy_pack.finisher",
        sourceSetId: "generic_source_set",
        nodeStrategies: {
          finisher: {
            source: "pack_policy",
            mode: "llm_finalize"
          }
        },
        delivery: {
          source: "pack_policy",
          mode: "strict_block"
        },
        guardrail: {
          source: "pack_policy",
          mode: "strict_post_finisher_check"
        }
      },
      failurePolicy: {
        source: "pack_policy"
      },
      nodeRuntimeConfig: {
        mode: "llm_finalize",
        executionMode: "llm_finalize",
        structuredOutput: draftStructuredOutputContract("finisher", "finalDraft")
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

function buildSessionRecord(runtimeExecutionBundleV2) {
  return {
    requestId: "tr_v2_runtime_payload_test",
    responseContextId: "response_context:test",
    prepareContext: {
      runtimeV2FormalPrepare: {
        formalStatus: "prepared",
        formalBundlePresent: true,
        formalMainlineStatus: "prepared",
        managedRequestV2: {
          requestId: "tr_v2_runtime_payload_test"
        },
        activeContextV2: {
          activeContextRef: "active_context_v2:runtime-payload-test"
        },
        runtimeExecutionBundleV2
      }
    }
  };
}

function buildCheckerInvokerArgs(bundle, overrides = {}) {
  return {
    nodeRuntimeConfig: bundle?.draftCheckCard?.nodeRuntimeConfig || null,
    generationContract: bundle?.draftCheckCard?.generationObligations || null,
    validationContract: bundle?.draftCheckCard?.validationObligations || null,
    checkContract: bundle?.draftCheckCard?.modelMessageContract || null,
    ...overrides
  };
}

function buildRepairInvokerArgs(bundle, overrides = {}) {
  return {
    nodeRuntimeConfig: bundle?.repairCard?.nodeRuntimeConfig || null,
    generationContract: bundle?.repairCard?.generationObligations || null,
    validationContract: bundle?.repairCard?.validationObligations || null,
    repairContract: bundle?.repairCard?.repairContract || null,
    ...overrides
  };
}

function buildFinisherInvokerArgs(bundle, overrides = {}) {
  return {
    nodeRuntimeConfig: bundle?.finisherCard?.nodeRuntimeConfig || null,
    generationContract: bundle?.finisherCard?.generationObligations || null,
    validationContract: bundle?.finisherCard?.validationObligations || null,
    finisherContract: {
      modelMessageContract: bundle?.finisherCard?.modelMessageContract || null
    },
    deliveryDecision: bundle?.finisherCard?.deliveryDecision || null,
    ...overrides
  };
}

function createBlockingMainChainAssistantClient() {
  const calls = [];

  return {
    calls,
    async invokeJsonDetailed({ messages, config }) {
      calls.push({
        nodeId: config?.nodeId || null,
        messages
      });

      const routeMeta = {
        ok: true,
        httpStatus: 200,
        elapsedMs: 1,
        contentLength: 1
      };

      if (config?.nodeId === "tr-v2.first_draft") {
        return {
          routeMeta,
          modelOutput: {
            title: "first",
            body: "first body",
            sections: []
          }
        };
      }

      if (config?.nodeId === "tr-v2.draft_check") {
        return {
          routeMeta,
          modelOutput: {
            status: "fail",
            blockingIssueCount: 1,
            issues: [
              {
                issueType: "generic_issue",
                blocksDirectPass: true
              }
            ]
          }
        };
      }

      if (config?.nodeId === "tr-v2.repair") {
        return {
          routeMeta,
          modelOutput: {
            repairedDraft: {
              title: "repaired",
              body: "repaired body",
              sections: []
            }
          }
        };
      }

      if (config?.nodeId === "tr-v2.finisher") {
        return {
          routeMeta,
          modelOutput: {
            finalDraft: {
              title: "final",
              body: "final body",
              sections: []
            }
          }
        };
      }

      return {
        routeMeta,
        modelOutput: {}
      };
    }
  };
}

function createPostFinisherBlockingAssistantClient() {
  const calls = [];
  let draftCheckCount = 0;

  return {
    calls,
    async invokeJsonDetailed({ messages, config }) {
      calls.push({
        nodeId: config?.nodeId || null,
        messages
      });

      const routeMeta = {
        ok: true,
        httpStatus: 200,
        elapsedMs: 1,
        contentLength: 1
      };

      if (config?.nodeId === "tr-v2.first_draft") {
        return {
          routeMeta,
          modelOutput: {
            title: "first",
            body: "first body",
            sections: []
          }
        };
      }

      if (config?.nodeId === "tr-v2.draft_check") {
        draftCheckCount += 1;
        return {
          routeMeta,
          modelOutput: draftCheckCount === 1
            ? {
                status: "pass",
                issues: [],
                blockingIssueCount: 0
              }
            : {
                status: "fail",
                blockingIssueCount: 1,
                issues: [
                  {
                    issueType: "generic_issue",
                    blocksDirectPass: true
                  }
                ]
              }
        };
      }

      if (config?.nodeId === "tr-v2.finisher") {
        return {
          routeMeta,
          modelOutput: {
            finalDraft: {
              title: "final",
              body: "finisher changed body",
              sections: []
            }
          }
        };
      }

      return {
        routeMeta,
        modelOutput: {
          repairedDraft: {
            title: "repaired",
            body: "repaired body",
            sections: []
          }
        }
      };
    }
  };
}

function createRepairClearanceAssistantClient() {
  const calls = [];
  let draftCheckCount = 0;

  return {
    calls,
    async invokeJsonDetailed({ messages, config }) {
      calls.push({
        nodeId: config?.nodeId || null,
        messages
      });

      const routeMeta = {
        ok: true,
        httpStatus: 200,
        elapsedMs: 1,
        contentLength: 1
      };

      if (config?.nodeId === "tr-v2.first_draft") {
        return {
          routeMeta,
          modelOutput: {
            title: "first",
            body: "first body",
            sections: []
          }
        };
      }

      if (config?.nodeId === "tr-v2.draft_check") {
        draftCheckCount += 1;
        return {
          routeMeta,
          modelOutput: draftCheckCount === 1
            ? {
                status: "fail",
                blockingIssueCount: 1,
                issues: [
                  {
                    issueType: "generic_issue",
                    blocksDirectPass: true
                  }
                ],
                repairInstruction: {
                  summary: "修补阻断点"
                }
              }
            : {
                status: "pass",
                blockingIssueCount: 0,
                issues: []
              }
        };
      }

      if (config?.nodeId === "tr-v2.repair") {
        return {
          routeMeta,
          modelOutput: {
            repairedDraft: {
              title: "repaired",
              body: "repaired body",
              sections: []
            },
            repairDraftCheck: {
              checkResult: {
                status: "pass",
                blockingIssueCount: 0,
                issues: []
              }
            }
          }
        };
      }

      if (config?.nodeId === "tr-v2.finisher") {
        return {
          routeMeta,
          modelOutput: {
            finalDraft: {
              title: "final",
              body: "final body",
              sections: []
            }
          }
        };
      }

      return {
        routeMeta,
        modelOutput: {}
      };
    }
  };
}

function createLegacyRepairClearanceAssistantClient() {
  const calls = [];

  return {
    calls,
    async invokeJsonDetailed({ messages, config }) {
      calls.push({
        nodeId: config?.nodeId || null,
        messages
      });

      const routeMeta = {
        ok: true,
        httpStatus: 200,
        elapsedMs: 1,
        contentLength: 1
      };

      if (config?.nodeId === "tr-v2.first_draft") {
        return {
          routeMeta,
          modelOutput: {
            title: "first",
            body: "first body",
            sections: []
          }
        };
      }

      if (config?.nodeId === "tr-v2.draft_check") {
        return {
          routeMeta,
          modelOutput: {
            status: "fail",
            blockingIssueCount: 1,
            issues: [
              {
                issueType: "generic_issue",
                blocksDirectPass: true
              }
            ],
            repairInstruction: {
              summary: "修补阻断点"
            }
          }
        };
      }

      if (config?.nodeId === "tr-v2.repair") {
        return {
          routeMeta,
          modelOutput: {
            repairedDraft: {
              title: "repaired",
              body: "repaired body",
              sections: []
            },
            checkResult: {
              status: "pass",
              blockingIssueCount: 0,
              issues: []
            }
          }
        };
      }

      throw new Error(`unexpected node: ${config?.nodeId || "unknown"}`);
    }
  };
}

function createPostFinisherPassingAssistantClient() {
  const calls = [];
  let draftCheckCount = 0;

  return {
    calls,
    async invokeJsonDetailed({ messages, config }) {
      calls.push({
        nodeId: config?.nodeId || null,
        messages
      });

      const routeMeta = {
        ok: true,
        httpStatus: 200,
        elapsedMs: 1,
        contentLength: 1
      };

      if (config?.nodeId === "tr-v2.first_draft") {
        return {
          routeMeta,
          modelOutput: {
            title: "first",
            body: "first body",
            sections: []
          }
        };
      }

      if (config?.nodeId === "tr-v2.draft_check") {
        draftCheckCount += 1;
        return {
          routeMeta,
          modelOutput: {
            status: "pass",
            blockingIssueCount: 0,
            issues: []
          }
        };
      }

      if (config?.nodeId === "tr-v2.finisher") {
        return {
          routeMeta,
          modelOutput: {
            finalDraft: {
              title: "final",
              body: "final body",
              sections: []
            }
          }
        };
      }

      return {
        routeMeta,
        modelOutput: {
          repairedDraft: {
            title: "repaired",
            body: "repaired body",
            sections: []
          }
        }
      };
    }
  };
}

function createDeterministicFinisherAssistantClient() {
  const calls = [];

  return {
    calls,
    async invokeJsonDetailed({ messages, config }) {
      calls.push({
        nodeId: config?.nodeId || null,
        messages
      });

      const routeMeta = {
        ok: true,
        httpStatus: 200,
        elapsedMs: 1,
        contentLength: 1
      };

      if (config?.nodeId === "tr-v2.first_draft") {
        return {
          routeMeta,
          modelOutput: {
            title: "  first title  ",
            body: "first body\r\n\r\n\r\nkeep calm  ",
            sections: []
          }
        };
      }

      if (config?.nodeId === "tr-v2.draft_check") {
        return {
          routeMeta,
          modelOutput: {
            status: "pass",
            blockingIssueCount: 0,
            issues: []
          }
        };
      }

      throw new Error(`unexpected node: ${config?.nodeId || "unknown"}`);
    }
  };
}

test("tr-v2 节点消息追加当前运行期 payload，不被 Pack 静态消息吞掉", async () => {
  const assistantClient = createCapturingAssistantClient();
  const invokers = buildRuntimeV2FormalChainInvokers({
    dependencies: {
      assistantLlmClient: assistantClient
    }
  });
  const bundle = buildRuntimeExecutionBundle();
  const currentDraft = {
    title: "draft title",
    body: "draft body",
    sections: []
  };
  const firstDraftExecutionResult = {
    status: "executed",
    source: "tr-v2.run-first-draft-node",
    generatedDraft: currentDraft,
    inputSourceTrace: {
      promptContractSource: "pack_policy"
    }
  };
  const draftCheckExecutionResult = {
    status: "executed",
    source: "tr-v2.run-draft-check-node",
    checkResult: {
      status: "needs_repair",
      blockingIssueCount: 1,
      issues: [
        {
          issueType: "generic_issue",
          blocksDirectPass: true
        }
      ]
    }
  };
  const repairDecision = {
    syncRepairAllowed: true,
    maxRepairRounds: 1
  };
  const repairExecutionResult = {
    status: "executed",
    source: "tr-v2.run-repair-node",
    repairedDraft: {
      body: "repaired body"
    },
    repairRequest: {
      source: "invoker"
    },
    repairResponse: {
      ok: true
    }
  };

  await invokers.checkerInvoker({
    runtimeExecutionBundleV2: bundle,
    currentDraft,
    firstDraftExecutionResult,
    inputSourceTrace: {
      validationPolicySource: "pack_policy"
    },
    generationContract: bundle.draftCheckCard.generationObligations,
    validationContract: bundle.draftCheckCard.validationObligations,
    checkContract: bundle.draftCheckCard.modelMessageContract
  });

  await invokers.repairInvoker({
    runtimeExecutionBundleV2: bundle,
    currentDraft,
    firstDraftExecutionResult,
    draftCheckExecutionResult,
    repairDecision,
    inputSourceTrace: {
      repairPolicySource: "pack_policy"
    },
    repairContract: bundle.repairCard.repairContract
  });

  await invokers.finisherInvoker({
    runtimeExecutionBundleV2: bundle,
    currentDraft: repairExecutionResult.repairedDraft,
    firstDraftExecutionResult,
    draftCheckExecutionResult,
    repairExecutionResult,
    inputSourceTrace: {
      deliveryDecisionSource: "pack_policy"
    },
    finisherContract: {
      modelMessageContract: modelMessageContract("finish contract", {
        contractId: "generic.finisher.message",
        rendererPolicyId: "generic.finisher.renderer",
        requiredSections: ["current_draft", "draft_check", "repair_result"]
      })
    }
  });

  const draftCheckCall = assistantClient.calls.find((call) => call.nodeId === "tr-v2.draft_check");
  assert.equal(draftCheckCall.messages[0].content, "check contract");
  const draftCheckPayload = readRuntimePayload(draftCheckCall.messages);
  assert.match(draftCheckPayload, /current_draft/u);
  assert.match(draftCheckPayload, /draft body/u);

  const repairCall = assistantClient.calls.find((call) => call.nodeId === "tr-v2.repair");
  assert.equal(repairCall.messages[0].content, "repair contract");
  const repairPayload = readRuntimePayload(repairCall.messages);
  assert.match(repairPayload, /current_draft/u);
  assert.match(repairPayload, /draft body/u);
  assert.match(repairPayload, /draft_check/u);
  assert.match(repairPayload, /needs_repair/u);

  const finisherCall = assistantClient.calls.find((call) => call.nodeId === "tr-v2.finisher");
  assert.equal(finisherCall.messages[0].content, "finish contract");
  const finisherPayload = readRuntimePayload(finisherCall.messages);
  assert.match(finisherPayload, /current_draft/u);
  assert.match(finisherPayload, /repaired body/u);
  assert.match(finisherPayload, /draft_check/u);
  assert.match(finisherPayload, /repair_result/u);
});

test("tr-v2 draftCheck 规范化后保留 issue 的修复字段与额外字段", async () => {
  const bundle = buildRuntimeExecutionBundle();
  bundle.draftCheckCard.nodeRuntimeConfig.structuredOutput.responseSchema.properties.issues.items = {
    type: "object",
    required: ["issueType", "blocksDirectPass", "repairHint"],
    properties: {
      issueType: { type: "string" },
      blocksDirectPass: { type: "boolean" },
      repairHint: { type: "string" },
      traceTag: { type: "string" }
    },
    additionalProperties: true
  };

  const result = await runDraftCheckNode({
    runtimeExecutionBundleV2: bundle,
    currentDraft: {
      body: "draft body"
    },
    firstDraftExecutionResult: {
      status: "executed",
      generatedDraft: {
        body: "draft body"
      }
    },
    checkerInvoker: async () => ({
      routeMeta: {
        ok: true,
        elapsedMs: 1
      },
      checkResult: {
        status: "fail",
        issues: [
          {
            issueType: "generic_issue",
            blocksDirectPass: true,
            repairHint: "rewrite ending",
            traceTag: "trace.repair.1"
          }
        ]
      }
    })
  });

  assert.equal(result.status, "executed");
  assert.equal(result.checkResult.issues[0].repairHint, "rewrite ending");
  assert.equal(result.checkResult.issues[0].traceTag, "trace.repair.1");
});

test("tr-v2 repair 运行期 payload 保留 checker issue 的 repairHint", async () => {
  const assistantClient = createCapturingAssistantClient();
  const invokers = buildRuntimeV2FormalChainInvokers({
    dependencies: {
      assistantLlmClient: assistantClient
    }
  });

  await invokers.repairInvoker({
    currentDraft: {
      body: "draft body"
    },
    firstDraftExecutionResult: {
      status: "executed",
      generatedDraft: {
        body: "draft body"
      }
    },
    draftCheckExecutionResult: {
      status: "executed",
      checkResult: {
        status: "fail",
        blockingIssueCount: 1,
        issues: [
          {
            issueType: "generic_issue",
            blocksDirectPass: true,
            repairHint: "rewrite ending"
          }
        ]
      }
    },
    repairDecision: {
      syncRepairAllowed: true,
      maxRepairRounds: 1
    },
    runtimeExecutionBundleV2: buildRuntimeExecutionBundle(),
    repairContract: issueAwareRepairMessageContract("repair contract")
  });

  const repairCall = assistantClient.calls.find((call) => call.nodeId === "tr-v2.repair");
  const repairPayload = readRuntimePayload(repairCall.messages);
  assert.match(repairPayload, /rewrite ending/u);
});

test("tr-v2 repair 与 finisher 运行期 payload 保留 channels 与结构化 repairInstruction", async () => {
  const assistantClient = createCapturingAssistantClient();
  const invokers = buildRuntimeV2FormalChainInvokers({
    dependencies: {
      assistantLlmClient: assistantClient
    }
  });
  const currentDraft = {
    body: "draft body",
    channels: [
      {
        channelType: "broadcast",
        audience: "student"
      }
    ]
  };
  const draftCheckExecutionResult = {
    status: "executed",
    checkResult: {
      status: "fail",
      blockingIssueCount: 1,
      issues: [
        {
          issueType: "generic_issue",
          blocksDirectPass: true,
          repairHint: "rewrite ending"
        }
      ],
      repairInstruction: {
        mode: "issue_scoped_patch"
      }
    }
  };
  const repairExecutionResult = {
    status: "executed",
    repairedDraft: {
      body: "repaired body",
      channels: [
        {
          channelType: "broadcast",
          audience: "student"
        }
      ]
    }
  };

  await invokers.repairInvoker({
    currentDraft,
    firstDraftExecutionResult: {
      status: "executed",
      generatedDraft: currentDraft
    },
    draftCheckExecutionResult,
    repairDecision: {
      syncRepairAllowed: true,
      maxRepairRounds: 1
    },
    runtimeExecutionBundleV2: buildRuntimeExecutionBundle(),
    repairContract: detailAwareMessageContract("repair detail contract")
  });

  await invokers.finisherInvoker({
    currentDraft: repairExecutionResult.repairedDraft,
    firstDraftExecutionResult: {
      status: "executed",
      generatedDraft: currentDraft
    },
    draftCheckExecutionResult,
    repairExecutionResult,
    runtimeExecutionBundleV2: buildRuntimeExecutionBundle(),
    finisherContract: {
      modelMessageContract: detailAwareMessageContract("finisher detail contract", {
        contractId: "generic.finisher.detail_aware.message",
        includeRepairResult: true
      })
    }
  });

  const repairPayload = readRuntimePayload(
    assistantClient.calls.find((call) => call.nodeId === "tr-v2.repair").messages
  );
  const finisherPayload = readRuntimePayload(
    assistantClient.calls.find((call) => call.nodeId === "tr-v2.finisher").messages
  );

  assert.match(repairPayload, /broadcast \/ student/u);
  assert.match(repairPayload, /generic_issue \/ rewrite ending/u);
  assert.match(repairPayload, /repairMode：issue_scoped_patch/u);
  assert.match(finisherPayload, /broadcast \/ student/u);
  assert.match(finisherPayload, /generic_issue \/ rewrite ending/u);
  assert.match(finisherPayload, /repair_result/u);
});

test("tr-v2 hybrid draftCheck 本地已明确通过时不再调用 LLM", async () => {
  const assistantClient = createCapturingAssistantClient();
  const invokers = buildRuntimeV2FormalChainInvokers({
    dependencies: {
      assistantLlmClient: assistantClient
    }
  });
  const bundle = buildRuntimeExecutionBundle();

  bundle.firstDraftCard.generationObligations.outputContract.titleWrapperPolicy = braceTitleWrapperPolicy();
  bundle.firstDraftCard.generationObligations.openingRequirement = {
    required: true,
    acceptedSignals: ["同学们"]
  };
  bundle.firstDraftCard.generationObligations.requiredCorePoints = [
    {
      pointId: "generic_point",
      coreMeaning: "过路口先看清再走",
      expressionHint: "过路口先看清再走"
    }
  ];
  bundle.draftCheckCard.validationObligations.requiredPoints = [
    {
      pointId: "generic_point",
      coreMeaning: "过路口先看清再走",
      expressionHint: "过路口先看清再走"
    }
  ];
  bundle.draftCheckCard.nodeRuntimeConfig.mode = "hybrid_check";
  bundle.draftCheckCard.nodeRuntimeConfig.executionMode = "hybrid_check";

  const result = await invokers.checkerInvoker(buildCheckerInvokerArgs(bundle, {
    currentDraft: {
      title: "{路上安全记心上}",
      body: "同学们，过路口先看清再走。"
    }
  }));

  assert.equal(result.checkResult.status, "pass");
  assert.equal(result.routeMeta.providerInvoked, false);
  assert.equal(result.checkerRequest.promptProfile, "hybrid_fast_audit_short_circuit");
  assert.equal(result.checkerResponse.semanticResolution, "pass_short_circuit");
  assert.equal(result.checkerResponse.localStructuralIssueCount, 0);
  assert.equal(assistantClient.calls.length, 0);
});

test("tr-v2 hybrid draftCheck 按 Pack 阻断类型本地拦截外文泄漏", async () => {
  const assistantClient = createCapturingAssistantClient();
  const invokers = buildRuntimeV2FormalChainInvokers({
    dependencies: {
      assistantLlmClient: assistantClient
    }
  });
  const bundle = buildRuntimeExecutionBundle();

  bundle.firstDraftCard.generationObligations.outputContract.titleWrapperPolicy = braceTitleWrapperPolicy();
  bundle.firstDraftCard.generationObligations.openingRequirement = {
    required: true,
    acceptedSignals: ["同学们"]
  };
  bundle.firstDraftCard.generationObligations.requiredCorePoints = [
    {
      pointId: "generic_point",
      coreMeaning: "遇到冲突及时告诉老师",
      expressionHint: "遇到冲突及时告诉老师"
    }
  ];
  bundle.draftCheckCard.validationObligations.requiredPoints = [
    {
      pointId: "generic_point",
      coreMeaning: "遇到冲突及时告诉老师",
      expressionHint: "遇到冲突及时告诉老师"
    }
  ];
  bundle.draftCheckCard.validationObligations.blockingIssueTypes = ["language_mixing"];
  bundle.draftCheckCard.validationObligations.languagePolicy = latinWordLanguagePolicy();
  bundle.draftCheckCard.nodeRuntimeConfig.mode = "hybrid_check";
  bundle.draftCheckCard.nodeRuntimeConfig.executionMode = "hybrid_check";

  const result = await invokers.checkerInvoker(buildCheckerInvokerArgs(bundle, {
    currentDraft: {
      title: "{同伴相处安全提醒}",
      body: "同学们，遇到冲突及时告诉老师，不要自己 retaliate。"
    }
  }));

  assert.equal(result.routeMeta.providerInvoked, false);
  assert.equal(result.checkResult.status, "fail");
  assert.equal(result.checkResult.issues[0].issueType, "language_mixing");
  assert.equal(result.checkerResponse.semanticResolution, "structural_fail_short_circuit");
  assert.equal(assistantClient.calls.length, 0);
});

test("tr-v2 hybrid draftCheck 只把本地没判清的必要点发给 LLM", async () => {
  const calls = [];
  const assistantClient = {
    async invokeJsonDetailed({ messages, config }) {
      calls.push({
        nodeId: config?.nodeId || null,
        messages
      });
      return {
        routeMeta: {
          ok: true,
          httpStatus: 200,
          elapsedMs: 1,
          contentLength: 1,
          providerInvoked: true,
          transportInvoked: true
        },
        modelOutput: {
          status: "fail",
          issues: [
            {
              issueType: "missing_required_point",
              severity: "blocking",
              blocksDirectPass: true,
              linkedPointId: "generic_point_2",
              repairHint: "还没有明确说到：牵紧家长的手，不独自横穿马路。"
            }
          ]
        }
      };
    }
  };
  const invokers = buildRuntimeV2FormalChainInvokers({
    dependencies: {
      assistantLlmClient: assistantClient
    }
  });
  const bundle = buildRuntimeExecutionBundle();

  bundle.firstDraftCard.generationObligations.outputContract.titleWrapperPolicy = braceTitleWrapperPolicy();
  bundle.firstDraftCard.generationObligations.openingRequirement = {
    required: true,
    acceptedSignals: ["同学们"]
  };
  bundle.firstDraftCard.generationObligations.requiredCorePoints = [
    {
      pointId: "generic_point_1",
      coreMeaning: "过路口先看清再走",
      expressionHint: "过路口先看清再走"
    },
    {
      pointId: "generic_point_2",
      coreMeaning: "牵紧家长的手，不独自横穿马路",
      expressionHint: "牵紧家长的手，不独自横穿马路"
    }
  ];
  bundle.draftCheckCard.validationObligations.requiredPoints = [
    {
      pointId: "generic_point_1",
      coreMeaning: "过路口先看清再走",
      expressionHint: "过路口先看清再走"
    },
    {
      pointId: "generic_point_2",
      coreMeaning: "牵紧家长的手，不独自横穿马路",
      expressionHint: "牵紧家长的手，不独自横穿马路"
    }
  ];
  bundle.draftCheckCard.nodeRuntimeConfig.mode = "hybrid_check";
  bundle.draftCheckCard.nodeRuntimeConfig.executionMode = "hybrid_check";

  const result = await invokers.checkerInvoker(buildCheckerInvokerArgs(bundle, {
    currentDraft: {
      title: "{路上安全记心上}",
      body: "同学们，过路口先看清再走。"
    }
  }));

  const prompt = readRuntimePayload(calls[0].messages);
  assert.equal(result.routeMeta.providerInvoked, true);
  assert.equal(result.checkerRequest.promptProfile, "hybrid_fast_audit_plus_micro_llm");
  assert.equal(result.checkerResponse.localRequiredPointReviewCount, 1);
  assert.equal(result.checkerResponse.semanticResolution, "llm_required");
  assert.equal(result.checkResult.status, "fail");
  assert.match(prompt, /牵紧家长的手，不独自横穿马路/u);
  assert.doesNotMatch(prompt, /1\.\s+\[generic_point_1\]\s+过路口先看清再走/u);
});

test("tr-v2 hybrid draftCheck 结构问题明确时直接本地拦截", async () => {
  const assistantClient = createCapturingAssistantClient();
  const invokers = buildRuntimeV2FormalChainInvokers({
    dependencies: {
      assistantLlmClient: assistantClient
    }
  });
  const bundle = buildRuntimeExecutionBundle();

  bundle.firstDraftCard.generationObligations.outputContract.titleWrapperPolicy = braceTitleWrapperPolicy();
  bundle.firstDraftCard.generationObligations.requiredCorePoints = [
    {
      pointId: "generic_point",
      coreMeaning: "过路口先看清再走",
      expressionHint: "过路口先看清再走"
    }
  ];
  bundle.draftCheckCard.validationObligations.requiredPoints = [
    {
      pointId: "generic_point",
      coreMeaning: "过路口先看清再走",
      expressionHint: "过路口先看清再走"
    }
  ];
  bundle.draftCheckCard.generationObligations.outputContract.titleWrapperPolicy = braceTitleWrapperPolicy();
  bundle.draftCheckCard.generationObligations.requiredCorePoints = [
    {
      pointId: "generic_point",
      coreMeaning: "过路口先看清再走",
      expressionHint: "过路口先看清再走"
    }
  ];
  bundle.draftCheckCard.nodeRuntimeConfig.mode = "hybrid_check";
  bundle.draftCheckCard.nodeRuntimeConfig.executionMode = "hybrid_check";

  const result = await invokers.checkerInvoker(buildCheckerInvokerArgs(bundle, {
    currentDraft: {
      title: "路上安全记心上",
      body: "同学们，过路口先看清再走。"
    }
  }));

  assert.equal(result.routeMeta.providerInvoked, false);
  assert.equal(result.checkResult.status, "fail");
  assert.equal(result.checkerResponse.semanticResolution, "structural_fail_short_circuit");
  assert.equal(result.checkResult.issues[0].issueType, "title_format_invalid");
  assert.equal(assistantClient.calls.length, 0);
});

test("tr-v2 deterministic repair 只走显式声明的本地修复路径", async () => {
  const assistantClient = createCapturingAssistantClient();
  const invokers = buildRuntimeV2FormalChainInvokers({
    dependencies: {
      assistantLlmClient: assistantClient
    }
  });
  const bundle = buildRuntimeExecutionBundle();

  bundle.repairCard.generationObligations = JSON.parse(JSON.stringify({
    ...bundle.firstDraftCard.generationObligations,
    requiredCorePoints: [
      {
        pointId: "generic_point",
        coreMeaning: "过路口先看清再走",
        expressionHint: "过路口先看清再走"
      }
    ],
    outputContract: {
      ...bundle.firstDraftCard.generationObligations.outputContract,
      titleWrapperPolicy: braceTitleWrapperPolicy()
    }
  }));
  bundle.repairCard.validationObligations = {
    requiredPoints: [
      {
        pointId: "generic_point",
        coreMeaning: "过路口先看清再走",
        expressionHint: "过路口先看清再走"
      }
    ]
  };
  bundle.repairCard.nodeRuntimeConfig.mode = "deterministic_repair";
  bundle.repairCard.nodeRuntimeConfig.executionMode = "deterministic_repair";

  const result = await invokers.repairInvoker(buildRepairInvokerArgs(bundle, {
    currentDraft: {
      title: "路上安全记心上",
      body: "同学们，过路口先看清再走。"
    },
    draftCheckExecutionResult: {
      checkResult: {
        status: "fail",
        issues: [
          {
            issueType: "title_format_invalid",
            severity: "blocking",
            blocksDirectPass: true,
            repairHint: "标题必须使用中文花括号。"
          }
        ],
        issueCount: 1,
        blockingIssueCount: 1,
        repairInstruction: "把标题改成花括号标题。",
        repairInstructionPresent: true
      }
    }
  }));

  assert.equal(result.repairedDraft.title, "{路上安全记心上}");
  assert.equal(result.modelOutput.repairDraftCheck.checkResult.status, "pass");
  assert.equal(result.routeMeta.providerInvoked, false);
  assert.equal(assistantClient.calls.length, 0);
});

test("tr-v2 deterministic repair 不猜修单边标题包裹", async () => {
  const assistantClient = createCapturingAssistantClient();
  const invokers = buildRuntimeV2FormalChainInvokers({
    dependencies: {
      assistantLlmClient: assistantClient
    }
  });
  const bundle = buildRuntimeExecutionBundle();

  bundle.repairCard.generationObligations = JSON.parse(JSON.stringify({
    ...bundle.firstDraftCard.generationObligations,
    requiredCorePoints: [
      {
        pointId: "generic_point",
        coreMeaning: "过路口先看清再走",
        expressionHint: "过路口先看清再走"
      }
    ],
    outputContract: {
      ...bundle.firstDraftCard.generationObligations.outputContract,
      titleWrapperPolicy: braceTitleWrapperPolicy()
    }
  }));
  bundle.repairCard.validationObligations = {
    requiredPoints: [
      {
        pointId: "generic_point",
        coreMeaning: "过路口先看清再走",
        expressionHint: "过路口先看清再走"
      }
    ]
  };
  bundle.repairCard.nodeRuntimeConfig.mode = "deterministic_repair";
  bundle.repairCard.nodeRuntimeConfig.executionMode = "deterministic_repair";

  const result = await invokers.repairInvoker(buildRepairInvokerArgs(bundle, {
    currentDraft: {
      title: "{路上安全记心上",
      body: "同学们，过路口先看清再走。"
    },
    draftCheckExecutionResult: {
      checkResult: {
        status: "fail",
        issues: [
          {
            issueType: "title_format_invalid",
            severity: "blocking",
            blocksDirectPass: true,
            repairHint: "标题必须使用中文花括号。"
          }
        ],
        issueCount: 1,
        blockingIssueCount: 1,
        repairInstruction: "把标题改成花括号标题。",
        repairInstructionPresent: true
      }
    }
  }));

  assert.equal(result.repairedDraft, null);
  assert.equal(result.modelOutput, null);
  assert.equal(result.failureReason, "invalid_existing_title_for_structural_repair");
  assert.equal(result.routeMeta.providerInvoked, false);
  assert.equal(assistantClient.calls.length, 0);
});

test("tr-v2 micro repair 遇到可判定标题问题时优先走本地快修", async () => {
  const assistantClient = createCapturingAssistantClient();
  const invokers = buildRuntimeV2FormalChainInvokers({
    dependencies: {
      assistantLlmClient: assistantClient
    }
  });
  const bundle = buildRuntimeExecutionBundle();

  bundle.repairCard.generationObligations = JSON.parse(JSON.stringify({
    ...bundle.firstDraftCard.generationObligations,
    requiredCorePoints: [
      {
        pointId: "generic_point",
        coreMeaning: "过路口先看清再走",
        expressionHint: "过路口先看清再走"
      }
    ],
    outputContract: {
      ...bundle.firstDraftCard.generationObligations.outputContract,
      titleWrapperPolicy: braceTitleWrapperPolicy(),
      titleQualityPolicy: {
        required: true,
        minInnerLength: 6,
        disallowedInnerExactPhrases: ["安全提醒"],
        preferredExamples: ["把过路边界记在心里"]
      }
    }
  }));
  bundle.repairCard.validationObligations = {
    requiredPoints: [
      {
        pointId: "generic_point",
        coreMeaning: "过路口先看清再走",
        expressionHint: "过路口先看清再走"
      }
    ]
  };
  bundle.repairCard.nodeRuntimeConfig.mode = "micro_repair";
  bundle.repairCard.nodeRuntimeConfig.executionMode = "micro_repair";

  const result = await invokers.repairInvoker(buildRepairInvokerArgs(bundle, {
    currentDraft: {
      title: "{安全提醒}",
      body: "同学们，过路口先看清再走。"
    },
    draftCheckExecutionResult: {
      checkResult: {
        status: "fail",
        issues: [
          {
            issueType: "title_quality_weak",
            severity: "blocking",
            blocksDirectPass: true,
            repairHint: "标题要更具体，不要只写泛标题。"
          }
        ],
        issueCount: 1,
        blockingIssueCount: 1,
        repairInstruction: "把标题改得更具体。",
        repairInstructionPresent: true
      }
    }
  }));

  assert.equal(result.repairedDraft.title, "{把过路边界记在心里}");
  assert.equal(result.modelOutput.repairDraftCheck.checkResult.status, "pass");
  assert.equal(result.repairRequest.provider, "deterministic");
  assert.equal(result.repairResponse.promptProfile, "deterministic_fast_repair_short_circuit");
  assert.equal(result.routeMeta.providerInvoked, false);
  assert.equal(assistantClient.calls.length, 0);
});

test("tr-v2 micro repair 对纯标题问题不重复推翻 checker 已确认的正文结论", async () => {
  const assistantClient = createCapturingAssistantClient();
  const invokers = buildRuntimeV2FormalChainInvokers({
    dependencies: {
      assistantLlmClient: assistantClient
    }
  });
  const bundle = buildRuntimeExecutionBundle();

  bundle.repairCard.generationObligations = JSON.parse(JSON.stringify({
    ...bundle.firstDraftCard.generationObligations,
    requiredCorePoints: [
      {
        pointId: "generic_point",
        coreMeaning: "必须逐字命中这个不会出现在正文里的动作点",
        expressionHint: "必须逐字命中这个不会出现在正文里的动作点"
      }
    ],
    outputContract: {
      ...bundle.firstDraftCard.generationObligations.outputContract,
      titleWrapperPolicy: braceTitleWrapperPolicy(),
      titleQualityPolicy: {
        required: true,
        minInnerLength: 6,
        disallowedInnerExactPhrases: ["安全提醒"],
        preferredExamples: ["把过路边界记在心里"]
      }
    }
  }));
  bundle.repairCard.validationObligations = {
    requiredPoints: [
      {
        pointId: "generic_point",
        coreMeaning: "必须逐字命中这个不会出现在正文里的动作点",
        expressionHint: "必须逐字命中这个不会出现在正文里的动作点"
      }
    ]
  };
  bundle.repairCard.nodeRuntimeConfig.mode = "micro_repair";
  bundle.repairCard.nodeRuntimeConfig.executionMode = "micro_repair";

  const result = await invokers.repairInvoker(buildRepairInvokerArgs(bundle, {
    currentDraft: {
      title: "{安全提醒}",
      body: "同学们，到路口先把周围车辆看明白，再稳稳地过去。"
    },
    draftCheckExecutionResult: {
      checkResult: {
        status: "fail",
        issues: [
          {
            issueType: "title_quality_weak",
            severity: "blocking",
            blocksDirectPass: true,
            repairHint: "标题要更具体，不要只写泛标题。"
          }
        ],
        issueCount: 1,
        blockingIssueCount: 1,
        repairInstruction: "把标题改得更具体。",
        repairInstructionPresent: true
      }
    }
  }));

  assert.equal(result.repairedDraft.title, "{把过路边界记在心里}");
  assert.equal(result.modelOutput.repairDraftCheck.checkResult.status, "pass");
  assert.equal(result.routeMeta.providerInvoked, false);
  assert.equal(assistantClient.calls.length, 0);
});

test("tr-v2 micro repair 遇到标题弱且伴随标题型 missing_required_point 时仍走本地确定性修复", async () => {
  const assistantClient = createCapturingAssistantClient();
  const invokers = buildRuntimeV2FormalChainInvokers({
    dependencies: {
      assistantLlmClient: assistantClient
    }
  });
  const bundle = buildRuntimeExecutionBundle();

  bundle.repairCard.generationObligations = JSON.parse(JSON.stringify({
    ...bundle.firstDraftCard.generationObligations,
    requiredCorePoints: [
      {
        pointId: "generic_point",
        coreMeaning: "人多的时候慢一点，不推不挤不猛冲"
      }
    ],
    outputContract: {
      ...bundle.firstDraftCard.generationObligations.outputContract,
      titleWrapperPolicy: braceTitleWrapperPolicy(),
      titleQualityPolicy: {
        required: true,
        minInnerLength: 6,
        disallowedInnerExactPhrases: ["安全提醒", "本周安全重点"],
        preferredExamples: ["把校园和出行边界记牢"]
      }
    }
  }));
  bundle.repairCard.validationObligations = {
    requiredPoints: [
      {
        pointId: "generic_point",
        coreMeaning: "人多的时候慢一点，不推不挤不猛冲"
      }
    ]
  };
  bundle.repairCard.nodeRuntimeConfig.mode = "micro_repair";
  bundle.repairCard.nodeRuntimeConfig.executionMode = "micro_repair";

  const result = await invokers.repairInvoker(buildRepairInvokerArgs(bundle, {
    currentDraft: {
      title: "{本周安全重点}",
      body: "同学们，人多的时候慢一点，不推不挤不猛冲。"
    },
    draftCheckExecutionResult: {
      checkResult: {
        status: "fail",
        issues: [
          {
            issueType: "title_quality_weak",
            severity: "blocking",
            blocksDirectPass: true,
            repairHint: "标题要更具体，不要只写空标题。"
          },
          {
            issueType: "missing_required_point",
            severity: "minor",
            blocksDirectPass: false,
            repairHint: "当前标题为空泛，需要修改为更具体、带本次安全重点内容的标题"
          }
        ],
        issueCount: 2,
        blockingIssueCount: 1,
        repairInstruction: "把标题改得更具体。",
        repairInstructionPresent: true
      }
    }
  }));

  assert.equal(result.repairedDraft.title, "{把校园和出行边界记牢}");
  assert.equal(result.modelOutput.repairDraftCheck.checkResult.status, "pass");
  assert.equal(result.routeMeta.providerInvoked, false);
  assert.equal(assistantClient.calls.length, 0);
});

test("tr-v2 micro repair payload 只保留问题和最小修复范围，不再注入 generation/validation 语义", async () => {
  const calls = [];
  const assistantClient = {
    calls,
    async invokeJsonDetailed({ messages, config }) {
      calls.push({
        nodeId: config?.nodeId || null,
        messages
      });
      return {
        routeMeta: {
          ok: true,
          httpStatus: 200,
          elapsedMs: 1,
          contentLength: 1,
          providerInvoked: true,
          transportInvoked: true
        },
        modelOutput: {
          repairedDraft: {
            title: "{把水边边界记牢}",
            body: "同学们，看到河边、水坑、池塘边，先离远一点。"
          },
          repairDraftCheck: {
            checkResult: {
              status: "pass",
              issues: []
            }
          }
        }
      };
    }
  };
  const invokers = buildRuntimeV2FormalChainInvokers({
    dependencies: {
      assistantLlmClient: assistantClient
    }
  });
  const bundle = buildRuntimeExecutionBundle();
  bundle.repairCard.nodeRuntimeConfig.mode = "micro_repair";
  bundle.repairCard.nodeRuntimeConfig.executionMode = "micro_repair";
  bundle.repairCard.generationObligations = JSON.parse(JSON.stringify({
    ...bundle.firstDraftCard.generationObligations,
    requiredCorePoints: [
      {
        pointId: "anti_drowning.leave_edge",
        coreMeaning: "这条 generation 业务义务不该进入 repair prompt"
      }
    ],
    outputContract: {
      ...bundle.firstDraftCard.generationObligations.outputContract,
      titleWrapperPolicy: braceTitleWrapperPolicy()
    },
    expressionPolicy: {
      forbiddenSceneFrameSummary: "这条场景边界说明不该进入 repair prompt"
    }
  }));
  bundle.repairCard.validationObligations = {
    requiredPoints: [
      {
        pointId: "anti_drowning.leave_edge",
        coreMeaning: "这条 validation 业务义务不该进入 repair prompt",
        expressionHint: "这个表达提示也不该进入 repair prompt"
      }
    ]
  };

  await invokers.repairInvoker(buildRepairInvokerArgs(bundle, {
    currentDraft: {
      title: "{预防溺水}",
      body: "同学们，去水边的时候要小心。"
    },
    draftCheckExecutionResult: {
      checkResult: {
        status: "fail",
        issues: [
          {
            issueType: "missing_required_point",
            severity: "blocking",
            blocksDirectPass: true,
            repairHint: "在正文里补上看到河边、水坑、池塘边先离远一点。"
          }
        ],
        issueCount: 1,
        blockingIssueCount: 1,
        repairInstruction: "补上缺失动作点。",
        repairInstructionPresent: true
      }
    }
  }));

  const repairPayload = readRuntimePayload(
    assistantClient.calls.find((call) => call.nodeId === "tr-v2.repair").messages
  );
  assert.match(repairPayload, /必须修复的问题/u);
  assert.match(repairPayload, /只依据上面的 issues 做最小改动，不要重写整稿/u);
  assert.match(repairPayload, /只在最相关位置补最小一句或一小段/u);
  assert.match(repairPayload, /最小输出合同/u);
  assert.doesNotMatch(repairPayload, /正式边界/u);
  assert.doesNotMatch(repairPayload, /必要动作点/u);
  assert.doesNotMatch(repairPayload, /这条 generation 业务义务不该进入 repair prompt/u);
  assert.doesNotMatch(repairPayload, /这条 validation 业务义务不该进入 repair prompt/u);
  assert.doesNotMatch(repairPayload, /这个表达提示也不该进入 repair prompt/u);
  assert.doesNotMatch(repairPayload, /这条场景边界说明不该进入 repair prompt/u);
});

test("tr-v2 micro repair 在混合问题下会先剥离可确定快修点，只把剩余问题发给 LLM", async () => {
  const calls = [];
  const assistantClient = {
    calls,
    async invokeJsonDetailed({ messages, config }) {
      calls.push({
        nodeId: config?.nodeId || null,
        messages
      });
      return {
        routeMeta: {
          ok: true,
          httpStatus: 200,
          elapsedMs: 1,
          contentLength: 1,
          providerInvoked: true,
          transportInvoked: true
        },
        modelOutput: {
          repairedDraft: {
            title: "{把过路边界记在心里}",
            body: "同学们，过路口别抢，先看清再走。"
          },
          repairDraftCheck: {
            checkResult: {
              status: "pass",
              issues: []
            }
          }
        }
      };
    }
  };
  const invokers = buildRuntimeV2FormalChainInvokers({
    dependencies: {
      assistantLlmClient: assistantClient
    }
  });
  const bundle = buildRuntimeExecutionBundle();
  bundle.repairCard.nodeRuntimeConfig.mode = "micro_repair";
  bundle.repairCard.nodeRuntimeConfig.executionMode = "micro_repair";
  bundle.repairCard.generationObligations = JSON.parse(JSON.stringify({
    ...bundle.firstDraftCard.generationObligations,
    outputContract: {
      ...bundle.firstDraftCard.generationObligations.outputContract,
      titleWrapperPolicy: braceTitleWrapperPolicy(),
      titleQualityPolicy: {
        required: true,
        minInnerLength: 6,
        disallowedInnerExactPhrases: ["安全提醒"],
        preferredExamples: ["把过路边界记在心里"]
      }
    }
  }));

  await invokers.repairInvoker(buildRepairInvokerArgs(bundle, {
    currentDraft: {
      title: "{安全提醒}",
      body: "同学们，不管上学放学，都不要抢着过路口。"
    },
    draftCheckExecutionResult: {
      checkResult: {
        status: "fail",
        issues: [
          {
            issueType: "title_quality_weak",
            severity: "blocking",
            blocksDirectPass: true,
            repairHint: "标题要更具体，不要只写泛标题。"
          },
          {
            issueType: "audience_drift",
            severity: "blocking",
            blocksDirectPass: true,
            repairHint: "不要把专题提醒投成放学、离校或回家路上的单次承接场景。"
          }
        ],
        issueCount: 2,
        blockingIssueCount: 2,
        repairInstruction: "先改标题，再删掉错位场景。",
        repairInstructionPresent: true,
        repairPlan: {
          mode: "targeted_patch",
          preserveUntouchedContent: true,
          actions: [
            {
              issueType: "title_quality_weak",
              targetPath: "title",
              instruction: "把标题改得更具体。"
            },
            {
              issueType: "audience_drift",
              targetPath: "body.audience",
              instruction: "删掉放学承接场景。"
            }
          ]
        }
      }
    }
  }));

  const repairPayload = readRuntimePayload(
    assistantClient.calls.find((call) => call.nodeId === "tr-v2.repair").messages
  );
  assert.match(repairPayload, /title: \{把过路边界记在心里\}/u);
  assert.match(repairPayload, /修复动作：/u);
  assert.match(repairPayload, /audience_drift/u);
  assert.match(repairPayload, /target=body\.audience/u);
  assert.doesNotMatch(repairPayload, /title_quality_weak/u);
  assert.doesNotMatch(repairPayload, /target=title/u);
  assert.doesNotMatch(repairPayload, /把标题改得更具体/u);
});

test("tr-v2 micro repair 会把 draftCheck 的 repairPlan.actions 直接投进修复 payload", async () => {
  const calls = [];
  const assistantClient = {
    calls,
    async invokeJsonDetailed({ messages, config }) {
      calls.push({
        nodeId: config?.nodeId || null,
        messages
      });
      return {
        routeMeta: {
          ok: true,
          httpStatus: 200,
          elapsedMs: 1,
          contentLength: 1,
          providerInvoked: true,
          transportInvoked: true
        },
        modelOutput: {
          repairedDraft: {
            title: "{把水边边界记牢}",
            body: "同学们，只要看到水边先离远一点。"
          },
          repairDraftCheck: {
            checkResult: {
              status: "pass",
              issues: []
            }
          }
        }
      };
    }
  };
  const invokers = buildRuntimeV2FormalChainInvokers({
    dependencies: {
      assistantLlmClient: assistantClient
    }
  });
  const bundle = buildRuntimeExecutionBundle();
  bundle.repairCard.nodeRuntimeConfig.mode = "micro_repair";
  bundle.repairCard.nodeRuntimeConfig.executionMode = "micro_repair";
  bundle.repairCard.generationObligations = JSON.parse(JSON.stringify({
    ...bundle.firstDraftCard.generationObligations,
    requiredCorePoints: [
      {
        pointId: "anti_drowning.leave_edge",
        coreMeaning: "看到河边、水坑、池塘边，先离远一点"
      }
    ],
    outputContract: {
      ...bundle.firstDraftCard.generationObligations.outputContract,
      titleWrapperPolicy: braceTitleWrapperPolicy()
    },
    expressionPolicy: {
      forbiddenSceneFrameSummary: "repairPlan 模式下这条场景边界也不该进入 payload"
    }
  }));
  bundle.repairCard.validationObligations = {
    requiredPoints: [
      {
        pointId: "anti_drowning.leave_edge",
        coreMeaning: "看到河边、水坑、池塘边，先离远一点",
        expressionHint: "repairPlan 模式下这个表达提示不该进入 payload"
      }
    ]
  };

  await invokers.repairInvoker(buildRepairInvokerArgs(bundle, {
    currentDraft: {
      title: "{预防溺水}",
      body: "同学们，和家人去水边玩的时候也要小心。"
    },
    draftCheckExecutionResult: {
      checkResult: {
        status: "fail",
        issues: [
          {
            issueType: "audience_drift",
            severity: "blocking",
            blocksDirectPass: true,
            repairHint: "不要把内容外扩成家庭承接场景。"
          }
        ],
        issueCount: 1,
        blockingIssueCount: 1,
        repairInstruction: "把正文拉回学生自己的动作边界。",
        repairInstructionPresent: true,
        repairPlan: {
          mode: "targeted_patch",
          preserveUntouchedContent: true,
          actions: [
            {
              issueType: "audience_drift",
              targetPath: "body.audience",
              actionType: "rewrite_segment",
              instruction: "删掉家庭承接场景，改回学生当下动作，不要保留和家人去水边玩这类空间扩展。"
            }
          ]
        }
      }
    }
  }));

  const repairPayload = readRuntimePayload(
    assistantClient.calls.find((call) => call.nodeId === "tr-v2.repair").messages
  );
  assert.match(repairPayload, /repairPlan\.actions/u);
  assert.match(repairPayload, /若提供 repairPlan\.actions，只按 actions 执行/u);
  assert.match(repairPayload, /只改 action 指向的片段，未指向内容保持不动，不要重写整稿/u);
  assert.match(repairPayload, /target=body\.audience/u);
  assert.match(repairPayload, /action=rewrite_segment/u);
  assert.match(repairPayload, /删掉家庭承接场景/u);
  assert.match(repairPayload, /- 不要改标题。/u);
  assert.doesNotMatch(repairPayload, /正式边界/u);
  assert.doesNotMatch(repairPayload, /必须保留的必要动作点/u);
  assert.doesNotMatch(repairPayload, /repairPlan 模式下这条场景边界也不该进入 payload/u);
  assert.doesNotMatch(repairPayload, /repairPlan 模式下这个表达提示不该进入 payload/u);
});

test("tr-v2 finisher 后再次验收时 checker payload 保留 finalDraft channels", async () => {
  const assistantClient = createCapturingAssistantClient();
  const invokers = buildRuntimeV2FormalChainInvokers({
    dependencies: {
      assistantLlmClient: assistantClient
    }
  });
  const bundle = buildRuntimeExecutionBundle();

  await invokers.checkerInvoker(buildCheckerInvokerArgs(bundle, {
    currentDraft: {
      body: "final body",
      channels: [
        {
          channelType: "broadcast",
          audience: "student"
        }
      ]
    },
    firstDraftExecutionResult: {
      status: "executed",
      generatedDraft: {
        body: "first body"
      }
    },
    checkContract: channelAwareCheckerMessageContract("post finisher check contract")
  }));

  const checkerPayload = readRuntimePayload(
    assistantClient.calls.find((call) => call.nodeId === "tr-v2.draft_check").messages
  );
  assert.match(checkerPayload, /broadcast \/ student/u);
});

test("tr-v2 hybrid draftCheck 的微型 LLM payload 不重复塞快检证据信号和重复表达提示", async () => {
  const assistantClient = createCapturingAssistantClient();
  const invokers = buildRuntimeV2FormalChainInvokers({
    dependencies: {
      assistantLlmClient: assistantClient
    }
  });
  const bundle = buildRuntimeExecutionBundle();
  bundle.draftCheckCard.nodeRuntimeConfig.mode = "hybrid_check";
  bundle.draftCheckCard.nodeRuntimeConfig.executionMode = "hybrid_check";
  bundle.draftCheckCard.validationObligations.requiredPoints = [
    {
      pointId: "traffic.wait_then_cross",
      coreMeaning: "过路口先停一下，看清再走",
      expressionHint: "过路口先停一下，看清再走",
      validationMode: "semantic_equivalence",
      requiredEvidenceSlots: [
        "过路口先停一下，看清再走",
        "先停一下",
        "看清再走"
      ]
    }
  ];

  await invokers.checkerInvoker(buildCheckerInvokerArgs(bundle, {
    currentDraft: {
      title: "{过路先看清}",
      body: "同学们，今天把路上安全记在心里。"
    },
    generationContract: bundle.draftCheckCard.generationObligations,
    validationContract: bundle.draftCheckCard.validationObligations
  }));

  const checkerPayload = readRuntimePayload(
    assistantClient.calls.find((call) => call.nodeId === "tr-v2.draft_check").messages
  );
  assert.match(checkerPayload, /必要动作点与事实义务/u);
  assert.doesNotMatch(checkerPayload, /证据信号/u);
  assert.doesNotMatch(checkerPayload, /判定强度/u);
  assert.doesNotMatch(checkerPayload, /可接受表达/u);
});

test("tr-v2 final release 不允许阻断问题在未清理时放行", () => {
  const finalDraft = {
    body: "final body"
  };
  const blockedDraftCheck = {
    status: "executed",
    checkResult: {
      status: "needs_repair",
      blockingIssueCount: 0,
      issues: [
        {
          issueType: "generic_issue",
          blocksDirectPass: true
        }
      ]
    }
  };

  const blockedGate = evaluateRuntimeV2FinalReleaseGate({
    chainCompleted: true,
    finalDraft,
    draftCheckExecution: blockedDraftCheck,
    repairExecution: {
      status: "execution_not_configured"
    }
  });

  assert.equal(blockedGate.allowed, false);
  assert.equal(blockedGate.decisionCode, "draft_check_failure_not_cleared");

  const clearedGate = evaluateRuntimeV2FinalReleaseGate({
    chainCompleted: true,
    finalDraft,
    draftCheckExecution: blockedDraftCheck,
    repairExecution: {
      status: "executed",
      repairedDraft: {
        body: "repaired body"
      },
      repairDraftCheck: {
        checkResult: {
          status: "pass",
          blockingIssueCount: 0,
          issues: []
        }
      }
    },
    postFinisherCheckExecution: {
      status: "executed",
      checkResult: {
        status: "pass",
        blockingIssueCount: 0,
        issues: []
      }
    }
  });

  assert.equal(clearedGate.allowed, true);
  assert.equal(clearedGate.decisionCode, "runtime_v2_completed");

  const missingPostFinisherGate = evaluateRuntimeV2FinalReleaseGate({
    chainCompleted: true,
    finalDraft,
    draftCheckExecution: {
      status: "executed",
      checkResult: {
        status: "pass",
        blockingIssueCount: 0,
        issues: []
      }
    },
    repairExecution: {
      status: "execution_not_configured"
    }
  });

  assert.equal(missingPostFinisherGate.allowed, false);
  assert.equal(missingPostFinisherGate.decisionCode, "post_finisher_check_not_executed");
});

test("tr-v2 final release gate 读取 delivery 与 guardrail 策略时仍保持保守放行", () => {
  const gate = evaluateRuntimeV2FinalReleaseGate({
    chainCompleted: true,
    finalDraft: {
      title: "{通用提醒}",
      body: "请记住这几条。"
    },
    draftCheckExecution: {
      status: "executed",
      checkResult: {
        status: "pass",
        blockingIssueCount: 0,
        issues: []
      }
    },
    repairExecution: {
      status: "execution_not_configured"
    },
    runtimeStrategyPack: {
      delivery: {
        mode: "return_usable_with_diagnostics"
      },
      guardrail: {
        mode: "skip_post_finisher_check"
      },
      nodeStrategies: {
        finisher: {
          mode: "deterministic"
        }
      }
    },
    nodeRuntimeConfig: {
      mode: "deterministic"
    }
  });

  assert.equal(gate.allowed, false);
  assert.equal(gate.decisionCode, "post_finisher_check_not_executed");
  assert.equal(gate.deliveryPolicyMode, "return_usable_with_diagnostics");
  assert.equal(gate.guardrailMode, "skip_post_finisher_check");
  assert.equal(gate.finisherMode, "deterministic");
});

test("tr-v2 final release gate 忽略策略包里的旧别名模式，只认正式 runtimeStrategyPack 字段", () => {
  const gate = evaluateRuntimeV2FinalReleaseGate({
    chainCompleted: true,
    finalDraft: {
      title: "{通用提醒}",
      body: "请记住这几条。"
    },
    draftCheckExecution: {
      status: "executed",
      checkResult: {
        status: "pass",
        blockingIssueCount: 0,
        issues: []
      }
    },
    repairExecution: {
      status: "execution_not_configured"
    },
    runtimeStrategyPack: {
      finisherPolicy: {
        mode: "llm_finalize"
      },
      deliveryPolicy: {
        mode: "return_usable_with_diagnostics"
      },
      guardrailPolicy: {
        mode: "skip_post_finisher_check"
      },
      nodeStrategies: {
        finisher: {
          mode: "deterministic"
        }
      }
    },
    nodeRuntimeConfig: {
      mode: "deterministic"
    }
  });

  assert.equal(gate.allowed, false);
  assert.equal(gate.decisionCode, "post_finisher_check_not_executed");
  assert.equal(gate.deliveryPolicyMode, null);
  assert.equal(gate.guardrailMode, null);
  assert.equal(gate.finisherMode, "deterministic");
});

test("tr-v2 缺少 Pack 节点消息合同时不使用运行期 payload 单独请求模型", async () => {
  const assistantClient = createCapturingAssistantClient();
  const invokers = buildRuntimeV2FormalChainInvokers({
    dependencies: {
      assistantLlmClient: assistantClient
    }
  });
  const bundle = buildRuntimeExecutionBundle();

  const result = await invokers.checkerInvoker({
    runtimeExecutionBundleV2: bundle,
    currentDraft: {
      body: "draft body"
    },
    firstDraftExecutionResult: {
      status: "executed",
      generatedDraft: {
        body: "draft body"
      }
    },
    generationContract: bundle.draftCheckCard.generationObligations,
    validationContract: bundle.draftCheckCard.validationObligations
  });

  assert.equal(result.routeMeta.ok, false);
  assert.equal(result.routeMeta.failureClass, "missing_node_message_contract");
  assert.equal(assistantClient.calls.length, 0);
});

test("tr-v2 主链遇到 checker 阻断结果时不能只凭 finalDraft 放行", async () => {
  const assistantClient = createBlockingMainChainAssistantClient();
  const result = await runRuntimeV2FormalMainChain({
    sessionRecord: buildSessionRecord(buildRuntimeExecutionBundle()),
    dependencies: {
      assistantLlmClient: assistantClient
    }
  });

  assert.equal(result.runtimeV2Formal.chain.formalStatus, "failed");
  assert.equal(result.runtimeV2Formal.chain.formalMainline.failureStage, "repair_round_limit_exhausted");
  assert.equal(result.runtimeV2Formal.chain.formalMainline.nodeResults.repair.status, "executed");
  assert.equal(result.runtimeV2Formal.chain.formalMainline.nodeResults.finisher, null);
  assert.equal(result.finalDraft.draft, null);
  assert.equal(result.finalGuardrailDecision.allowed, false);
  assert.equal(result.finalGuardrailDecision.decisionCode, "runtime_v2_not_completed");
  assert.equal(result.deliveryCandidate.deliveryReadiness, "blocked");

  const repairCall = assistantClient.calls.find((call) => call.nodeId === "tr-v2.repair");
  const repairPayload = readRuntimePayload(repairCall.messages);
  assert.match(repairPayload, /first body/u);
  assert.match(repairPayload, /fail/u);
  assert.match(repairPayload, /blockingIssueCount：1/u);

  const finisherCall = assistantClient.calls.find((call) => call.nodeId === "tr-v2.finisher");
  assert.equal(finisherCall, undefined);
});

test("tr-v2 repair 返回清检通过结果后，主链会继续进入 finisher 与 post-finisher check", async () => {
  const assistantClient = createRepairClearanceAssistantClient();
  const runtimeExecutionBundleV2 = buildRuntimeExecutionBundle();
  runtimeExecutionBundleV2.repairCard.nodeRuntimeConfig.structuredOutput = repairStructuredOutputContractWithClearCheck();

  const result = await runRuntimeV2FormalMainChain({
    sessionRecord: buildSessionRecord(runtimeExecutionBundleV2),
    dependencies: {
      assistantLlmClient: assistantClient
    }
  });

  assert.equal(result.runtimeV2Formal.chain.formalStatus, "completed");
  assert.equal(result.runtimeV2Formal.chain.formalMainline.nodeResults.repair.status, "executed");
  assert.equal(
    result.runtimeV2Formal.chain.formalMainline.nodeResults.repair.repairDraftCheck.checkResult.status,
    "pass"
  );
  assert.equal(result.runtimeV2Formal.chain.formalMainline.nodeResults.finisher.status, "executed");
  assert.equal(result.runtimeV2Formal.chain.formalMainline.nodeResults.postFinisherCheck.status, "executed");
  assert.equal(result.finalGuardrailDecision.allowed, true);
  assert.deepEqual(
    assistantClient.calls.map((call) => call.nodeId),
    ["tr-v2.first_draft", "tr-v2.draft_check", "tr-v2.repair", "tr-v2.finisher", "tr-v2.draft_check"]
  );
});

test("tr-v2 finisher 改写后必须再次验收最终稿", async () => {
  const assistantClient = createPostFinisherBlockingAssistantClient();
  const result = await runRuntimeV2FormalMainChain({
    sessionRecord: buildSessionRecord(buildRuntimeExecutionBundle()),
    dependencies: {
      assistantLlmClient: assistantClient
    }
  });

  assert.equal(result.runtimeV2Formal.chain.formalStatus, "failed");
  assert.equal(result.runtimeV2Formal.chain.formalMainline.failureStage, "repair_round_limit_exhausted");
  assert.equal(result.runtimeV2Formal.chain.formalMainline.nodeResults.finisher.status, "executed");
  assert.equal(result.runtimeV2Formal.chain.formalMainline.nodeResults.postFinisherCheck, null);
  assert.equal(result.finalGuardrailDecision.allowed, false);
  assert.equal(result.deliveryCandidate.deliveryReadiness, "blocked");
  assert.equal(
    assistantClient.calls.filter((call) => call.nodeId === "tr-v2.draft_check").length,
    2
  );
});

test("tr-v2 只有 post-finisher check 通过时才允许最终放行", async () => {
  const assistantClient = createPostFinisherPassingAssistantClient();
  const result = await runRuntimeV2FormalMainChain({
    sessionRecord: buildSessionRecord(buildRuntimeExecutionBundle()),
    dependencies: {
      assistantLlmClient: assistantClient
    }
  });

  assert.equal(result.runtimeV2Formal.chain.formalStatus, "completed");
  assert.equal(result.runtimeV2Formal.chain.formalMainline.nodeResults.postFinisherCheck.status, "executed");
  assert.equal(result.finalGuardrailDecision.allowed, true);
  assert.equal(result.finalGuardrailDecision.decisionCode, "runtime_v2_completed");
  assert.equal(
    assistantClient.calls.filter((call) => call.nodeId === "tr-v2.draft_check").length,
    2
  );
});

test("tr-v2 repair 返回非法结构时会计入正式修复轮次并继续修到通过", async () => {
  const calls = [];
  let draftCheckCount = 0;
  let repairCount = 0;
  const assistantClient = {
    calls,
    async invokeJsonDetailed({ config }) {
      calls.push({ nodeId: config?.nodeId || null });
      if (config?.nodeId === "tr-v2.first_draft") {
        return {
          routeMeta: { ok: true, httpStatus: 200, elapsedMs: 1, contentLength: 1 },
          modelOutput: {
            title: "first",
            body: "first body",
            sections: []
          }
        };
      }
      if (config?.nodeId === "tr-v2.draft_check") {
        draftCheckCount += 1;
        return {
          routeMeta: { ok: true, httpStatus: 200, elapsedMs: 1, contentLength: 1 },
          modelOutput: draftCheckCount === 1
            ? {
                status: "fail",
                blockingIssueCount: 1,
                issues: [
                  {
                    issueType: "generic_issue",
                    blocksDirectPass: true
                  }
                ],
                repairInstruction: "修补阻断点"
              }
            : {
                status: "pass",
                blockingIssueCount: 0,
                issues: []
              }
        };
      }
      if (config?.nodeId === "tr-v2.repair") {
        repairCount += 1;
        return {
          routeMeta: { ok: true, httpStatus: 200, elapsedMs: 1, contentLength: 1 },
          modelOutput: repairCount === 1
            ? {
                repairedDraft: {
                  body: "{\"repairedDraft\":{\"body\":\"bad only\"}}"
                },
                repairDraftCheck: {
                  checkResult: {
                    status: "pass",
                    blockingIssueCount: 0,
                    issues: []
                  }
                }
              }
            : {
                repairedDraft: {
                  title: "fixed",
                  body: "fixed body"
                },
                repairDraftCheck: {
                  checkResult: {
                    status: "pass",
                    blockingIssueCount: 0,
                    issues: []
                  }
                }
              }
        };
      }
      if (config?.nodeId === "tr-v2.finisher") {
        return {
          routeMeta: { ok: true, httpStatus: 200, elapsedMs: 1, contentLength: 1 },
          modelOutput: {
            finalDraft: {
              title: "{fixed}",
              body: "fixed body"
            }
          }
        };
      }
      return {
        routeMeta: { ok: true, httpStatus: 200, elapsedMs: 1, contentLength: 1 },
        modelOutput: {}
      };
    }
  };

  const runtimeExecutionBundleV2 = buildRuntimeExecutionBundle();
  runtimeExecutionBundleV2.repairCard.nodeRuntimeConfig.structuredOutput = repairStructuredOutputContractWithClearCheck();
  runtimeExecutionBundleV2.repairCard.nodeRuntimeConfig.maxRounds = 2;
  const result = await runRuntimeV2FormalMainChain({
    sessionRecord: buildSessionRecord(runtimeExecutionBundleV2),
    dependencies: {
      assistantLlmClient: assistantClient
    }
  });

  assert.equal(result.runtimeV2Formal.chain.formalStatus, "completed");
  assert.equal(result.runtimeV2Formal.chain.formalMainline.failureStage, null);
  assert.equal(result.runtimeV2Formal.chain.formalMainline.failureReason, null);
  assert.equal(result.runtimeV2Formal.chain.formalMainline.nodeResults.repair.status, "executed");
  assert.equal(result.runtimeV2Formal.chain.formalMainline.nodeResults.repair.repairRoundCount, 2);
  assert.equal(result.runtimeV2Formal.chain.formalMainline.nodeResults.repair.repairDraftCheck.checkResult.status, "pass");
  assert.equal(
    assistantClient.calls.filter((call) => call.nodeId === "tr-v2.repair").length,
    2
  );
  assert.equal(result.finalGuardrailDecision.allowed, true);
});

test("tr-v2 deterministic finisher 通过策略包消费且不调用 finisher LLM", async () => {
  const assistantClient = createDeterministicFinisherAssistantClient();
  const runtimeExecutionBundleV2 = buildRuntimeExecutionBundle();
  runtimeExecutionBundleV2.finisherCard.runtimeStrategyPack = {
    source: "pack_policy",
    schemaVersion: "tad_os_runtime_strategy_pack_v1",
    policyId: "test.runtime_strategy_pack.det_finisher",
    sourceSetId: "test.source_set_id",
    nodeStrategies: {
      finisher: {
        source: "pack_policy",
        mode: "deterministic"
      }
    },
    delivery: {
      source: "pack_policy",
      mode: "strict_block"
    },
    guardrail: {
      source: "pack_policy",
      mode: "strict_post_finisher_check"
    }
  };
  runtimeExecutionBundleV2.finisherCard.nodeRuntimeConfig.mode = "deterministic";
  runtimeExecutionBundleV2.finisherCard.nodeRuntimeConfig.executionMode = "deterministic";

  const result = await runRuntimeV2FormalMainChain({
    sessionRecord: buildSessionRecord(runtimeExecutionBundleV2),
    dependencies: {
      assistantLlmClient: assistantClient
    }
  });

  assert.equal(result.runtimeV2Formal.chain.formalStatus, "completed");
  assert.equal(result.runtimeV2Formal.chain.formalMainline.nodeResults.finisher.status, "executed");
  assert.equal(result.runtimeV2Formal.chain.formalMainline.nodeResults.finisher.finisherRequest.finisherMode, "deterministic");
  assert.equal(result.finalGuardrailDecision.allowed, true);
  assert.equal(result.finalGuardrailDecision.finisherMode, "deterministic");
  assert.equal(result.finalGuardrailDecision.deliveryPolicyMode, "strict_block");
  assert.equal(result.finalGuardrailDecision.guardrailMode, "strict_post_finisher_check");
  assert.equal(result.finalDraft.draft.title, "first title");
  assert.equal(result.finalDraft.draft.body, "first body\n\nkeep calm");
  assert.equal(
    assistantClient.calls.some((call) => call.nodeId === "tr-v2.finisher"),
    false
  );
});

test("tr-v2 deterministic finisher 在声明 reuse 时优先复用本地 deterministic post-finisher check", async () => {
  const assistantClient = createDeterministicFinisherAssistantClient();
  const runtimeExecutionBundleV2 = buildRuntimeExecutionBundle();
  runtimeExecutionBundleV2.finisherCard.runtimeStrategyPack = {
    source: "pack_policy",
    schemaVersion: "tad_os_runtime_strategy_pack_v1",
    policyId: "test.runtime_strategy_pack.det_finisher_reuse",
    sourceSetId: "test.source_set_id",
    nodeStrategies: {
      finisher: {
        source: "pack_policy",
        mode: "deterministic"
      }
    },
    delivery: {
      source: "pack_policy",
      mode: "strict_block"
    },
    guardrail: {
      source: "pack_policy",
      mode: "strict_block",
      postFinisherCheckMode: "reuse_pre_finisher_pass_when_deterministic"
    }
  };
  runtimeExecutionBundleV2.finisherCard.nodeRuntimeConfig.mode = "deterministic";
  runtimeExecutionBundleV2.finisherCard.nodeRuntimeConfig.executionMode = "deterministic";

  const result = await runRuntimeV2FormalMainChain({
    sessionRecord: buildSessionRecord(runtimeExecutionBundleV2),
    dependencies: {
      assistantLlmClient: assistantClient
    }
  });

  assert.equal(result.runtimeV2Formal.chain.formalStatus, "completed");
  assert.equal(result.runtimeV2Formal.chain.formalMainline.nodeResults.finisher.status, "executed");
  assert.equal(result.runtimeV2Formal.chain.formalMainline.nodeResults.postFinisherCheck.status, "executed");
  assert.equal(
    result.runtimeV2Formal.chain.formalMainline.nodeResults.postFinisherCheck.source,
    "tr-v2.post-finisher-check.deterministic-reuse"
  );
  assert.equal(
    result.runtimeV2Formal.chain.formalMainline.nodeResults.postFinisherCheck.checkerRequest.checkMode,
    "deterministic_check"
  );
  assert.equal(
    result.runtimeV2Formal.chain.formalMainline.nodeResults.postFinisherCheck.checkerRequest.provider,
    "deterministic"
  );
  assert.equal(result.finalGuardrailDecision.allowed, true);
  assert.equal(
    assistantClient.calls.filter((call) => call.nodeId === "tr-v2.draft_check").length,
    1
  );
  assert.equal(
    assistantClient.calls.some((call) => call.nodeId === "tr-v2.finisher"),
    false
  );
});

test("tr-v2 deterministic finisher 不再仅凭正文首行认出标题并复用前置通过结果", async () => {
  const assistantClient = {
    calls: [],
    async invokeJsonDetailed({ messages, config }) {
      this.calls.push({
        nodeId: config?.nodeId || null,
        messages
      });

      const routeMeta = {
        ok: true,
        httpStatus: 200,
        elapsedMs: 1,
        contentLength: 1
      };

      if (config?.nodeId === "tr-v2.first_draft") {
        return {
          routeMeta,
          modelOutput: "{教室里的安全边界}\n\n同学们，先把最容易出问题的两类东西记住。"
        };
      }

      if (config?.nodeId === "tr-v2.draft_check") {
        return {
          routeMeta,
          modelOutput: {
            status: "pass",
            blockingIssueCount: 0,
            issues: []
          }
        };
      }

      throw new Error(`unexpected node: ${config?.nodeId || "unknown"}`);
    }
  };

  const runtimeExecutionBundleV2 = buildRuntimeExecutionBundle();
  runtimeExecutionBundleV2.firstDraftCard.structuredOutputContract = {
    source: "pack_policy",
    schemaVersion: "tad_os_structured_output_contract_test_v1",
    policyId: "generic.first_draft.text.structured_output",
    sourceSetId: "generic_source_set",
    outputMode: "plain_text",
    responseFormat: "text"
  };
  runtimeExecutionBundleV2.firstDraftCard.nodeRuntimeConfig = {
    mode: "structured_generation",
    outputMode: "plain_text",
    structuredOutput: runtimeExecutionBundleV2.firstDraftCard.structuredOutputContract
  };
  runtimeExecutionBundleV2.finisherCard.runtimeStrategyPack = {
    source: "pack_policy",
    schemaVersion: "tad_os_runtime_strategy_pack_v1",
    policyId: "test.runtime_strategy_pack.det_finisher_reuse_title_split",
    sourceSetId: "test.source_set_id",
    nodeStrategies: {
      finisher: {
        source: "pack_policy",
        mode: "deterministic"
      }
    },
    delivery: {
      source: "pack_policy",
      mode: "strict_block"
    },
    guardrail: {
      source: "pack_policy",
      mode: "strict_block",
      postFinisherCheckMode: "reuse_pre_finisher_pass_when_deterministic"
    }
  };

  const result = await runRuntimeV2FormalMainChain({
    sessionRecord: buildSessionRecord(runtimeExecutionBundleV2),
    dependencies: {
      assistantLlmClient: assistantClient
    }
  });

  assert.equal(result.runtimeV2Formal.chain.formalStatus, "failed");
  assert.equal(result.finalGuardrailDecision.allowed, false);
  assert.equal(
    assistantClient.calls.filter((call) => call.nodeId === "tr-v2.draft_check").length,
    1
  );
  assert.equal(
    result.runtimeV2Formal.chain.formalMainline.nodeResults.postFinisherCheck?.source || null,
    null
  );
});

test("tr-v2 repair 只认 repairDraftCheck 作为修复清检结果", async () => {
  const assistantClient = createLegacyRepairClearanceAssistantClient();
  const runtimeExecutionBundleV2 = buildRuntimeExecutionBundle();
  runtimeExecutionBundleV2.repairCard.nodeRuntimeConfig.structuredOutput = repairStructuredOutputContractWithClearCheck();

  const result = await runRuntimeV2FormalMainChain({
    sessionRecord: buildSessionRecord(runtimeExecutionBundleV2),
    dependencies: {
      assistantLlmClient: assistantClient
    }
  });

  assert.equal(result.runtimeV2Formal.chain.formalStatus, "failed");
  assert.equal(result.runtimeV2Formal.chain.formalMainline.failureStage, "repair_round_limit_exhausted");
  assert.equal(result.runtimeV2Formal.chain.formalMainline.nodeResults.repair.status, "executed");
  assert.equal(result.runtimeV2Formal.chain.formalMainline.nodeResults.repair.repairDraftCheck ?? null, null);
  assert.equal(result.runtimeV2Formal.chain.formalMainline.nodeResults.finisher, null);
  assert.equal(
    assistantClient.calls.some((call) => call.nodeId === "tr-v2.finisher"),
    false
  );
});
