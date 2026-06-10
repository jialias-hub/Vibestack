"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");

const {
  buildFormalPackDescriptorBundle,
  buildFormalPackRegistryIndex
} = require("../modules/dpa");
const { createKeplerDkbAgent } = require("../modules/dkb");
const { createApp } = require("../api/server");
const {
  assertFormalPackDescriptorBundleContract,
  assertFormalPackRegistryIndexContract
} = require("../modules/dpa/validation/contract-validator");

function buildGenericDescriptorInput() {
  return {
    packId: "ops_runtime_pack",
    formalPackDescriptor: {
      packId: "ops_runtime_pack",
      packLabel: "运营运行 Pack",
      domainKey: "ops_runtime",
      version: "1.0.0",
      status: "ready",
      assetRefs: {
        packProfile: "asset.pack_profile.v1",
        qualityProfile: "asset.quality_profile.v1",
        policyProfile: "asset.policy_profile.v1",
        scenarioRegistry: "asset.scenario_registry.v1",
        expressionContract: "asset.expression_contract.v1",
        llmRoutingProfile: "asset.llm_routing_profile.v1",
        evalProfile: "asset.eval_profile.v1"
      },
      nodeBindings: {
        "planner.primary": {
          routingProfileRef: "asset.llm_routing_profile.v1"
        }
      },
      packExtensions: {
        finalSynthesisReadiness: {
          status: "candidate_ready_for_final_synthesis_loop",
          canEnterFinalSynthesisLoop: true,
          unresolvedEvidenceCount: 0,
          partiallyVerifiedCount: 0,
          confirmedConflictCount: 0,
          boundaryConflictCount: 0,
          humanDecisionCount: 0,
          pendingGovernanceGateCount: 0,
          unboundBindingCount: 0,
          blockingReasons: []
        },
        deliveryContracts: {
          workflow: "workflow_execution",
          externalApi: "external_api_delivery"
        }
      }
    },
    capabilities: [
      {
        capabilityId: "asset.pack_profile.v1",
        capabilityType: "asset",
        assetRef: {
          kind: "profile",
          path: "packs/ops-runtime/profiles/pack-profile-v1.json"
        }
      },
      {
        capabilityId: "asset.quality_profile.v1",
        capabilityType: "asset",
        assetRef: {
          kind: "profile",
          path: "packs/ops-runtime/profiles/quality-profile-v1.json"
        }
      },
      {
        capabilityId: "asset.policy_profile.v1",
        capabilityType: "asset",
        assetRef: {
          kind: "profile",
          path: "packs/ops-runtime/profiles/policy-profile-v1.json"
        }
      },
      {
        capabilityId: "asset.scenario_registry.v1",
        capabilityType: "asset",
        assetRef: {
          kind: "registry",
          path: "packs/ops-runtime/profiles/scenario-registry-v1.json"
        }
      },
      {
        capabilityId: "asset.expression_contract.v1",
        capabilityType: "asset",
        assetRef: {
          kind: "contract",
          path: "packs/ops-runtime/profiles/expression-contract-v1.json"
        }
      },
      {
        capabilityId: "asset.llm_routing_profile.v1",
        capabilityType: "asset",
        assetRef: {
          kind: "profile",
          path: "packs/ops-runtime/profiles/llm-routing-profile-v1.json"
        }
      },
      {
        capabilityId: "asset.eval_profile.v1",
        capabilityType: "asset",
        assetRef: {
          kind: "profile",
          path: "packs/ops-runtime/profiles/eval-profile-v1.json"
        }
      }
    ]
  };
}

	function buildGenericAssetBundleCandidate({
	  gateStatus = "satisfied",
	  sourceBlueprintCompilationStatus = "ready_for_blueprint_compilation",
	  sourceBlueprintCompilationReady = true,
	  policyContextSummary = {
	    contextCount: 2,
    contextIds: ["policy_context_a", "policy_context_b"],
    coverageByIntendedOutput: {
      task_dispatch: 2
    },
    sourceRefCount: 2,
    evidenceRefCount: 2
  },
  governanceReadiness = {
    unresolvedEvidenceCount: 0,
    partiallyVerifiedCount: 0,
    confirmedConflictCount: 0,
    boundaryConflictCount: 0,
    humanDecisionCount: 0,
    openReviewReasons: []
  },
  openBindings = [],
  humanActionChecklist = ["确认候选是否满足人工审查要求。"],
  finalSynthesisReadiness = {
    status: "candidate_ready_for_final_synthesis_loop",
    canEnterFinalSynthesisLoop: true,
    unresolvedEvidenceCount: 0,
    partiallyVerifiedCount: 0,
    confirmedConflictCount: 0,
    boundaryConflictCount: 0,
    humanDecisionCount: 0,
    pendingGovernanceGateCount: 0,
    unboundBindingCount: 0,
    blockingReasons: []
  }
} = {}) {
  return {
    schemaVersion: "dpa_pack_asset_bundle_candidate_v1",
    generatedBy: "Kepler",
    generatedAt: new Date().toISOString(),
    sourceMode: "asset_graph_candidate",
    bundleIdentity: {
      bundleId: "bundle_ops_runtime_pack",
      packLabel: "运营运行 Pack",
      packId: "ops_runtime_pack",
      bundleLabel: "运营运行 Pack 资产 Bundle",
      blueprintId: "blueprint_ops_runtime_pack",
      domainKey: "ops_runtime"
    },
    sourceArtifacts: {
      blueprintId: "blueprint_ops_runtime_pack",
      blueprintSchemaVersion: "dpa_pack_blueprint_candidate_v1",
      assetGraphSchemaVersion: "dpa_pack_asset_graph_candidate_v1"
    },
    manifest: {
      assetEntries: [{ entryId: "asset_entry_1", familyType: "business_rules" }],
      deliveryEntries: [{ entryId: "delivery_entry_1", mode: "workflow_execution" }],
      bindingEntries: [{ entryId: "binding_entry_1", slotId: "binding_1", bindingType: "workflow_runner", status: openBindings.length > 0 ? "unbound" : "bound" }]
    },
    reviewChecklist: {
      governanceGates: [
        {
          gateId: "gate_boundary_review",
          gateType: "boundary_review",
          label: "边界复核",
          status: gateStatus,
          policyContextSummary
        }
      ],
      governanceReadiness,
      openBindings,
      humanActionChecklist
    },
	    bundleSummary: {
	      assetEntryCount: 1,
	      deliveryEntryCount: 1,
	      bindingEntryCount: 1,
	      unboundBindingCount: openBindings.length,
	      governanceGateCount: 1,
	      pendingGovernanceGateCount: gateStatus === "satisfied" ? 0 : 1,
	      candidateChangeCount: 1,
	      governanceReadiness,
	      sourceBlueprintCompilationStatus,
	      sourceBlueprintCompilationReady,
	      humanReviewItemCount: humanActionChecklist.length,
	      runtimeTouched: false,
	      finalSynthesisReadiness
	    },
    trustLayerSummary: {
      sourceLayer: null,
      knowledgeLayer: null,
      semanticLayer: null,
      governanceLayer: null,
      compilationLayer: null,
      deliveryLayer: {
        assetEntryCount: 1,
        deliveryEntryCount: 1,
        bindingEntryCount: 1,
        pendingGovernanceGateCount: gateStatus === "satisfied" ? 0 : 1,
        unboundBindingCount: openBindings.length,
        finalSynthesisStatus: finalSynthesisReadiness.status,
        canEnterFinalSynthesisLoop: finalSynthesisReadiness.canEnterFinalSynthesisLoop === true
      }
    },
    trustSnapshot: {
      trustState: "candidate_only",
      trustedSignals: [],
      openRisks: [],
      humanReviewRequired: true,
      canProceed: false,
      nextStage: "human_bundle_review",
      proceedCondition: "需要人工确认"
    },
    safetyBoundary: {
      canPublish: false,
      canCompileRuntime: false,
      canAffectPack: false,
      requiresHumanApproval: true,
      runtimeTouched: false
    },
	    diagnostics: {
	      sourceMode: "asset_graph_candidate",
	      sourceBlueprintCompilationStatus,
	      runtimeTouched: false
	    }
	  };
	}

function invokeJson(server, method, targetPath, payload) {
  return new Promise((resolve, reject) => {
    const body = payload ? JSON.stringify(payload) : "";
    const request = new PassThrough();
    request.method = method;
    request.url = targetPath;
    request.headers = {
      "content-type": "application/json",
      "content-length": Buffer.byteLength(body)
    };

    const response = new EventEmitter();
    response.writeHead = (statusCode, headers) => {
      response.statusCode = statusCode;
      response.headers = headers;
    };
    response.end = (chunk) => {
      const text = chunk ? chunk.toString("utf8") : "";
      resolve({
        statusCode: response.statusCode,
        body: text ? JSON.parse(text) : null
      });
    };

    const handler = server.listeners("request")[0];
    Promise.resolve(handler(request, response)).catch(reject);
    process.nextTick(() => request.end(body));
  });
}

test("task802 DPF 可编译通用 formal pack descriptor bundle", () => {
  const result = buildFormalPackDescriptorBundle(buildGenericDescriptorInput());
  assertFormalPackDescriptorBundleContract(result.descriptorBundle);

  assert.equal(result.descriptorBundle.packId, "ops_runtime_pack");
  assert.equal(result.descriptorBundle.formalPackDescriptor.domainKey, "ops_runtime");
  assert.equal(
    result.descriptorBundle.formalPackDescriptor.nodeBindings["planner.primary"].routingProfileRef,
    "asset.llm_routing_profile.v1"
  );
  assert.equal(
    result.runtimeBindingSummary.requiredAssetRefs.policyProfile,
    "asset.policy_profile.v1"
  );
  assert.equal(result.runtimeBindingSummary.nodeBindingCount, 1);
  assert.equal(
    result.descriptorBundle.formalPackDescriptor.packExtensions.deliveryContracts.workflow,
    "workflow_execution"
  );
  assert.equal(
    Object.prototype.hasOwnProperty.call(result.descriptorBundle.formalPackDescriptor.packExtensions, "sourcePolicyContextSummary"),
    false
  );
  assert.equal(result.descriptorBundle.formalAdmissionSummary.canEnterRegistryIndex, true);
  assert.equal(result.descriptorBundle.formalAdmissionSummary.status, "ready_for_registry_admission");
  assert.equal(result.descriptorBundle.formalAdmissionSummary.nextStage, "dpa_formal_pack_registry_index");
});

test("task802 DPF formal descriptor bundle 不得接受不一致的 packId", () => {
  assert.throws(() => buildFormalPackDescriptorBundle({
    ...buildGenericDescriptorInput(),
    packId: "another_pack_id"
  }), /packId 必须一致/);
});

test("task802 DPF formal descriptor bundle 要求 assetRefs 全部在 capabilityRegistry 中声明", () => {
  const input = buildGenericDescriptorInput();
  input.capabilities = input.capabilities.filter((item) => item.capabilityId !== "asset.llm_routing_profile.v1");

  assert.throws(() => buildFormalPackDescriptorBundle(input), /assetRefs\.llmRoutingProfile.*capabilityRegistry/);
});

test("task802 DPF formal descriptor bundle 要求 node binding 资产引用必须先在 assetRefs 中声明", () => {
  const input = buildGenericDescriptorInput();
  input.formalPackDescriptor.nodeBindings["planner.primary"].routingProfileRef = "asset.unknown_profile.v1";

  assert.throws(() => buildFormalPackDescriptorBundle(input), /nodeBindings\.planner\.primary\.routingProfileRef.*assetRefs/);
});

test("task802 DPF formal descriptor bundle 要求 node binding capabilityRef 必须在 capabilityRegistry 中声明", () => {
  const input = buildGenericDescriptorInput();
  input.formalPackDescriptor.nodeBindings["planner.primary"].capabilityRef = "capability.planner.primary.v1";

  assert.throws(() => buildFormalPackDescriptorBundle(input), /nodeBindings\.planner\.primary\.capabilityRef.*capabilityRegistry/);
});

test("task802 DPF formal descriptor bundle 可接受已声明 capabilityRef 的 node binding", () => {
  const input = buildGenericDescriptorInput();
  input.formalPackDescriptor.nodeBindings["planner.primary"].capabilityRef = "capability.planner.primary.v1";
  input.capabilities.push({
    capabilityId: "capability.planner.primary.v1",
    capabilityType: "node_capability"
  });

  const result = buildFormalPackDescriptorBundle(input);
  assert.equal(
    result.descriptorBundle.formalPackDescriptor.nodeBindings["planner.primary"].capabilityRef,
    "capability.planner.primary.v1"
  );
});

test("task802 DPF formal descriptor bundle 不得无视显式 final synthesis 阻断状态", () => {
  const input = buildGenericDescriptorInput();
  input.formalPackDescriptor.packExtensions.finalSynthesisReadiness = {
    status: "candidate_blocked_before_final_synthesis_loop",
    canEnterFinalSynthesisLoop: false,
    unresolvedEvidenceCount: 0,
    partiallyVerifiedCount: 0,
    confirmedConflictCount: 0,
    boundaryConflictCount: 0,
    humanDecisionCount: 0,
    pendingGovernanceGateCount: 1,
    unboundBindingCount: 0,
    blockingReasons: ["仍有 1 个治理 gate 未完成。"]
  };

  const result = buildFormalPackDescriptorBundle(input);
  assert.equal(result.descriptorBundle.formalAdmissionSummary.canEnterRegistryIndex, false);
  assert.equal(result.descriptorBundle.formalAdmissionSummary.status, "blocked_for_registry_admission");
  assert.equal(result.descriptorBundle.formalAdmissionSummary.nextStage, "human_bundle_review");
  assert.match(result.descriptorBundle.formalAdmissionSummary.proceedCondition, /治理 gate 未完成/);
});

test("task802 DPF formal descriptor bundle 不得接受空阻断理由的 final synthesis 状态", () => {
  const input = buildGenericDescriptorInput();
  input.formalPackDescriptor.packExtensions.finalSynthesisReadiness = {
    status: "candidate_blocked_before_final_synthesis_loop",
    canEnterFinalSynthesisLoop: false,
    unresolvedEvidenceCount: 0,
    partiallyVerifiedCount: 0,
    confirmedConflictCount: 0,
    boundaryConflictCount: 0,
    humanDecisionCount: 0,
    pendingGovernanceGateCount: 0,
    unboundBindingCount: 0,
    blockingReasons: []
  };

  assert.throws(() => buildFormalPackDescriptorBundle(input), /blockingReasons|阻断/);
});

test("task802 DPF 可编译通用 formal pack registry index", () => {
  const result = buildFormalPackRegistryIndex({
    descriptors: [
      {
        packId: "ops_runtime_pack",
        descriptorBundleFile: "ops-runtime-formal-pack-descriptor-bundle-v1.json",
        descriptorBundle: buildFormalPackDescriptorBundle(buildGenericDescriptorInput()).descriptorBundle
      }
    ]
  });

  assertFormalPackRegistryIndexContract(result.registryIndex);
  assert.equal(result.registryIndex.descriptors[0].descriptorBundleFile, "ops-runtime-formal-pack-descriptor-bundle-v1.json");
  assert.equal(Object.prototype.hasOwnProperty.call(result.registryIndex, "defaultPackId"), false);
  assert.equal(result.registryIndex.descriptors[0].policyContextSummary, null);
  assert.equal(result.registryIndex.formalAdmissionSummary.canPublishRegistry, true);
  assert.equal(result.registryIndex.formalAdmissionSummary.nextStage, "dpa_registry_publish_review");
  assert.equal(result.registryIndex.descriptors[0].formalAdmissionSummary.canEnterRegistryIndex, true);
});

test("task802 DPF formal registry index 不得接受空 descriptor 列表", () => {
  assert.throws(() => buildFormalPackRegistryIndex({
    descriptors: []
  }), /至少包含 1 个可登记的 formal descriptor/);
});

test("task802 DPF direct formal descriptor 输入缺少准入证明时必须阻断", () => {
  const input = buildGenericDescriptorInput();
  delete input.formalPackDescriptor.packExtensions.finalSynthesisReadiness;

  const result = buildFormalPackDescriptorBundle(input);
  assert.equal(result.descriptorBundle.formalAdmissionSummary.canEnterRegistryIndex, false);
  assert.equal(result.descriptorBundle.formalAdmissionSummary.status, "blocked_for_registry_admission");
  assert.equal(result.descriptorBundle.formalAdmissionSummary.nextStage, "dpa_formal_descriptor_review");
  assert.match(result.descriptorBundle.formalAdmissionSummary.proceedCondition, /补充 final synthesis readiness/);
});

test("task802 DPF 可从 asset bundle candidate 继续编译 formal descriptor bundle", () => {
  const result = buildFormalPackDescriptorBundle({
    assetBundleCandidate: buildGenericAssetBundleCandidate(),
    runtimeAssetRefs: {
      packProfile: "asset.pack_profile.v1",
      qualityProfile: "asset.quality_profile.v1",
      policyProfile: "asset.policy_profile.v1"
    },
    capabilities: buildGenericDescriptorInput().capabilities
  });

  assertFormalPackDescriptorBundleContract(result.descriptorBundle);
  assert.equal(result.descriptorBundle.formalPackDescriptor.packId, "ops_runtime_pack");
  assert.equal(result.descriptorBundle.formalPackDescriptor.packLabel, "运营运行 Pack");
  assert.equal(
    result.descriptorBundle.formalPackDescriptor.packExtensions.sourceBundleIdentity.packId,
    "ops_runtime_pack"
  );
  assert.equal(result.descriptorBundle.formalAdmissionSummary.nextStage, "dpa_formal_pack_registry_index");
  assert.equal(
    result.descriptorBundle.formalPackDescriptor.packExtensions.sourcePolicyContextSummary.contextCount,
    2
  );
  assert.equal(
    result.descriptorBundle.formalPackDescriptor.packExtensions.finalSynthesisReadiness.canEnterFinalSynthesisLoop,
    true
  );
});

test("task802 DPF 不得把未满足准入条件的 bundle 继续编译成 formal descriptor", () => {
  assert.throws(() => buildFormalPackDescriptorBundle({
    assetBundleCandidate: buildGenericAssetBundleCandidate({
      gateStatus: "pending",
      policyContextSummary: null,
      governanceReadiness: {
        unresolvedEvidenceCount: 0,
        partiallyVerifiedCount: 0,
        confirmedConflictCount: 0,
        boundaryConflictCount: 1,
        humanDecisionCount: 1,
        openReviewReasons: [
          "仍有 1 条候选存在边界冲突。",
          "仍有 1 条候选需要人工裁决。"
        ]
      },
      openBindings: [{ slotId: "binding_1", bindingType: "workflow_runner", status: "unbound" }],
      finalSynthesisReadiness: {
        status: "candidate_blocked_before_final_synthesis_loop",
        canEnterFinalSynthesisLoop: false,
        unresolvedEvidenceCount: 0,
        partiallyVerifiedCount: 0,
        confirmedConflictCount: 0,
        boundaryConflictCount: 1,
        humanDecisionCount: 1,
        pendingGovernanceGateCount: 1,
        unboundBindingCount: 1,
        blockingReasons: [
          "仍有 1 条候选存在边界冲突。",
          "仍有 1 条候选需要人工裁决。",
          "仍有 1 个治理 gate 未完成。",
          "仍有 1 个绑定位未确认。"
        ]
      }
    }),
    runtimeAssetRefs: {
      packProfile: "asset.pack_profile.v1",
      qualityProfile: "asset.quality_profile.v1",
      policyProfile: "asset.policy_profile.v1"
    },
    capabilities: buildGenericDescriptorInput().capabilities
  }), /formal descriptor 准入条件|bundleSummary\.finalSynthesisReadiness/);
});

test("task802 DPF formal registry index 可登记策略上下文摘要，但不定义默认 Pack", () => {
  const descriptorBundle = buildFormalPackDescriptorBundle(buildGenericDescriptorInput()).descriptorBundle;
  const result = buildFormalPackRegistryIndex({
    descriptors: [
      {
        packId: "ops_runtime_pack",
        descriptorBundleFile: "ops-runtime-formal-pack-descriptor-bundle-v1.json",
        descriptorBundle,
        policyContextSummary: {
          contextCount: 2,
          contextIds: ["policy_context_a", "policy_context_b"],
          coverageByIntendedOutput: {
            task_dispatch: 2
          },
          sourceRefCount: 2,
          evidenceRefCount: 2
        }
      }
    ]
  });

  assertFormalPackRegistryIndexContract(result.registryIndex);
  assert.equal(result.registryIndex.descriptors[0].policyContextSummary.contextCount, 2);
  assert.equal(Object.prototype.hasOwnProperty.call(result.registryIndex, "defaultPackId"), false);
});

test("task802 DPF formal registry index 可直接消费 descriptor bundle 并校验 admission 一致性", () => {
  const descriptorBundle = buildFormalPackDescriptorBundle({
    ...buildGenericDescriptorInput()
  }).descriptorBundle;

  const result = buildFormalPackRegistryIndex({
    descriptors: [
      {
        packId: "ops_runtime_pack",
        descriptorBundleFile: "ops-runtime-formal-pack-descriptor-bundle-v1.json",
        descriptorBundle
      }
    ]
  });

  assertFormalPackRegistryIndexContract(result.registryIndex);
  assert.equal(result.registryIndex.descriptors[0].formalAdmissionSummary.canEnterRegistryIndex, true);
  assert.equal(result.registryIndex.descriptors[0].formalAdmissionSummary.packStatus, "ready");
  assert.equal(result.registryIndex.formalAdmissionSummary.readyDescriptorCount, 1);
});

test("task802 DPF formal registry index 不得接受和 descriptor bundle 冲突的 admission 摘要", () => {
  const descriptorBundle = buildFormalPackDescriptorBundle({
    ...buildGenericDescriptorInput()
  }).descriptorBundle;

  assert.throws(() => buildFormalPackRegistryIndex({
    descriptors: [
      {
        packId: "ops_runtime_pack",
        descriptorBundleFile: "ops-runtime-formal-pack-descriptor-bundle-v1.json",
        descriptorBundle,
        formalAdmissionSummary: {
          status: "ready_for_registry_admission",
          sourceType: "descriptor_entry",
          packStatus: "ready",
          hasRequiredAssetRefs: true,
          nodeBindingCount: 0,
          policyContextAttached: false,
          finalSynthesisReadiness: null,
          canEnterRegistryIndex: true,
          nextStage: "dpa_formal_pack_registry_index",
          proceedCondition: "当前 formal descriptor 已满足 registry 准入条件，可以继续生成 formal registry index。"
        }
      }
    ]
  }), /nodeBindingCount 与 descriptorBundle 不一致/);
});

test("task802 DPF formal registry index 不得接收显式 final synthesis 仍阻断的 descriptor bundle", () => {
  const input = buildGenericDescriptorInput();
  input.formalPackDescriptor.packExtensions.finalSynthesisReadiness = {
    status: "candidate_blocked_before_final_synthesis_loop",
    canEnterFinalSynthesisLoop: false,
    unresolvedEvidenceCount: 0,
    partiallyVerifiedCount: 0,
    confirmedConflictCount: 0,
    boundaryConflictCount: 0,
    humanDecisionCount: 0,
    pendingGovernanceGateCount: 1,
    unboundBindingCount: 0,
    blockingReasons: ["仍有 1 个治理 gate 未完成。"]
  };
  const descriptorBundle = buildFormalPackDescriptorBundle(input).descriptorBundle;

  assert.throws(() => buildFormalPackRegistryIndex({
    descriptors: [
      {
        packId: "ops_runtime_pack",
        descriptorBundleFile: "ops-runtime-formal-pack-descriptor-bundle-v1.json",
        descriptorBundle
      }
    ]
  }), /ready_for_registry_admission|registry 准入条件/);
});

test("task802 DPF formal registry index 不得接受 status 与 admission 冲突的 descriptor", () => {
  assert.throws(() => buildFormalPackRegistryIndex({
    descriptors: [
      {
        packId: "ops_runtime_pack",
        descriptorBundleFile: "ops-runtime-formal-pack-descriptor-bundle-v1.json",
        status: "blocked",
        formalAdmissionSummary: {
          status: "ready_for_registry_admission",
          sourceType: "descriptor_entry",
          packStatus: "ready",
          hasRequiredAssetRefs: true,
          nodeBindingCount: 0,
          policyContextAttached: false,
          finalSynthesisReadiness: null,
          canEnterRegistryIndex: true,
          nextStage: "dpa_formal_pack_registry_index",
          proceedCondition: "当前 formal descriptor 已满足 registry 准入条件，可以继续生成 formal registry index。"
        }
      }
    ]
  }), /packStatus 与 status 不一致|status 必须为 ready/);
});

test("task802 DPF formal registry index 不得接收未满足 admission 的 descriptor", () => {
  assert.throws(() => buildFormalPackRegistryIndex({
    descriptors: [
      {
        packId: "ops_runtime_pack",
        descriptorBundleFile: "ops-runtime-formal-pack-descriptor-bundle-v1.json",
        status: "ready",
        formalAdmissionSummary: {
          status: "blocked_for_registry_admission",
          sourceType: "descriptor_entry",
          packStatus: "ready",
          hasRequiredAssetRefs: true,
          nodeBindingCount: 0,
          policyContextAttached: false,
          finalSynthesisReadiness: null,
          canEnterRegistryIndex: false,
          nextStage: "dpa_formal_descriptor_review",
          proceedCondition: "必须先把 formal descriptor 状态修正为 ready，当前状态为 blocked。"
        }
      }
    ]
  }), /ready_for_registry_admission|registry 准入条件/);
});

test("task802 DPF formal registry index 不得重复登记同一个 packId", () => {
  const descriptorBundle = buildFormalPackDescriptorBundle(buildGenericDescriptorInput()).descriptorBundle;
  assert.throws(() => buildFormalPackRegistryIndex({
    descriptors: [
      {
        packId: "ops_runtime_pack",
        descriptorBundleFile: "ops-runtime-formal-pack-descriptor-bundle-v1.json",
        descriptorBundle
      },
      {
        packId: "ops_runtime_pack",
        descriptorBundleFile: "ops-runtime-formal-pack-descriptor-bundle-v2.json",
        descriptorBundle
      }
    ]
  }), /重复登记/);
});

test("task802 DPF formal descriptor 编译可写出工件文件", () => {
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "dpf-formal-descriptor-"));
  const bundleResult = buildFormalPackDescriptorBundle({
    ...buildGenericDescriptorInput(),
    outputDir
  });
  const indexResult = buildFormalPackRegistryIndex({
    descriptors: [
      {
        packId: "ops_runtime_pack",
        descriptorBundleFile: path.basename(bundleResult.descriptorBundle.output.filePath),
        descriptorBundle: bundleResult.descriptorBundle
      }
    ],
    outputDir
  });

  assert.equal(fs.existsSync(bundleResult.descriptorBundle.output.filePath), true);
  assert.equal(fs.existsSync(indexResult.registryIndex.output.filePath), true);
});

test("task802 DPF formal contract validator 会拒绝篡改后的 descriptor bundle 摘要", () => {
  const descriptorBundle = buildFormalPackDescriptorBundle(buildGenericDescriptorInput()).descriptorBundle;
  descriptorBundle.runtimeBindingSummary.nodeBindingCount = 99;

  assert.throws(() => assertFormalPackDescriptorBundleContract(descriptorBundle), /runtimeBindingSummary\.nodeBindingCount/);
});

test("task802 DPF formal contract validator 会拒绝篡改后的 registry admission 汇总", () => {
  const registryIndex = buildFormalPackRegistryIndex({
    descriptors: [
      {
        packId: "ops_runtime_pack",
        descriptorBundleFile: "ops-runtime-formal-pack-descriptor-bundle-v1.json",
        descriptorBundle: buildFormalPackDescriptorBundle(buildGenericDescriptorInput()).descriptorBundle
      }
    ]
  }).registryIndex;
  registryIndex.formalAdmissionSummary.readyDescriptorCount = 0;

  assert.throws(() => assertFormalPackRegistryIndexContract(registryIndex), /readyDescriptorCount/);
});

test("task802 DPF API 可返回 formal descriptor bundle 与 registry index", async (t) => {
  const server = createApp({
    dkbAgent: createKeplerDkbAgent(),
    timeFactNetworkVerifier: null
  });
  t.after(() => server.close());

  const descriptorResponse = await invokeJson(server, "POST", "/api/v0/dpa/formal-pack-descriptor-bundle", buildGenericDescriptorInput());
  assert.equal(descriptorResponse.statusCode, 200);
  assertFormalPackDescriptorBundleContract(descriptorResponse.body.descriptorBundle);

  const indexResponse = await invokeJson(server, "POST", "/api/v0/dpa/formal-pack-registry-index", {
    descriptors: [
      {
        packId: "ops_runtime_pack",
        descriptorBundleFile: "ops-runtime-formal-pack-descriptor-bundle-v1.json",
        descriptorBundle: buildFormalPackDescriptorBundle(buildGenericDescriptorInput()).descriptorBundle
      }
    ]
  });
  assert.equal(indexResponse.statusCode, 200);
  assertFormalPackRegistryIndexContract(indexResponse.body.registryIndex);
});
