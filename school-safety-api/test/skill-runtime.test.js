const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { getPackRegistry, clearPackRegistryCache } = require("../modules/tr/pack-registry");
const { createCapabilityRegistry } = require("../modules/tr/capability-registry");
const {
  SUPPORTED_SKILL_HOOKS,
  SKILL_RUNTIME_STATES,
  createSkillRuntimeManager
} = require("../modules/tr/skill-runtime");
const {
  SKILL_HEALTH_PROBE_SCHEMA_VERSION,
  SKILL_MANUAL_RELEASE_SCHEMA_VERSION
} = require("../modules/tr/contracts");

const projectRoot = path.resolve(__dirname, "..");

function createCustomSkillRuntimeManager() {
  const registryDocument = {
    capabilities: [
      {
        capabilityId: "asset.skill_manifest.test_global_guardrail.v1",
        capabilityType: "asset",
        ownerLayer: "Skill",
        assetRef: {
          kind: "skill-manifest",
          path: "modules/dpf/skill-manifests/test-global-guardrail-skill-v1.json"
        },
        status: "active",
        version: "v1"
      },
      {
        capabilityId: "asset.skill_manifest.test_pack_expression.v1",
        capabilityType: "asset",
        ownerLayer: "Skill",
        assetRef: {
          kind: "skill-manifest",
          path: "modules/dpf/skill-manifests/test-pack-expression-skill-v1.json"
        },
        status: "active",
        version: "v1"
      },
      {
        capabilityId: "asset.skill_manifest.test_timeout.v1",
        capabilityType: "asset",
        ownerLayer: "Skill",
        assetRef: {
          kind: "skill-manifest",
          path: "modules/dpf/skill-manifests/test-timeout-skill-v1.json"
        },
        status: "active",
        version: "v1"
      },
      {
        capabilityId: "asset.skill_manifest.test_throw.v1",
        capabilityType: "asset",
        ownerLayer: "Skill",
        assetRef: {
          kind: "skill-manifest",
          path: "modules/dpf/skill-manifests/test-throw-skill-v1.json"
        },
        status: "active",
        version: "v1"
      },
      {
        capabilityId: "asset.skill_manifest.test_invalid_shape.v1",
        capabilityType: "asset",
        ownerLayer: "Skill",
        assetRef: {
          kind: "skill-manifest",
          path: "modules/dpf/skill-manifests/test-invalid-shape-skill-v1.json"
        },
        status: "active",
        version: "v1"
      },
      {
        capabilityId: "capability.skill.test_global_guardrail.v1",
        capabilityKey: "skill.test_global_guardrail",
        capabilityType: "skill",
        ownerLayer: "Skill",
        implementationRef: "skills/test-global-guardrail/index.js",
        skillManifestRef: "asset.skill_manifest.test_global_guardrail.v1",
        status: "active",
        version: "v1"
      },
      {
        capabilityId: "capability.skill.test_pack_expression.v1",
        capabilityKey: "skill.test_pack_expression",
        capabilityType: "skill",
        ownerLayer: "Skill",
        implementationRef: "skills/test-pack-expression/index.js",
        skillManifestRef: "asset.skill_manifest.test_pack_expression.v1",
        status: "active",
        version: "v1"
      },
      {
        capabilityId: "capability.skill.test_timeout.v1",
        capabilityKey: "skill.test_timeout",
        capabilityType: "skill",
        ownerLayer: "Skill",
        implementationRef: "skills/test-timeout-skill/index.js",
        skillManifestRef: "asset.skill_manifest.test_timeout.v1",
        status: "active",
        version: "v1"
      },
      {
        capabilityId: "capability.skill.test_throw.v1",
        capabilityKey: "skill.test_throw",
        capabilityType: "skill",
        ownerLayer: "Skill",
        implementationRef: "skills/test-throw-skill/index.js",
        skillManifestRef: "asset.skill_manifest.test_throw.v1",
        status: "active",
        version: "v1"
      },
      {
        capabilityId: "capability.skill.test_invalid_shape.v1",
        capabilityKey: "skill.test_invalid_shape",
        capabilityType: "skill",
        ownerLayer: "Skill",
        implementationRef: "skills/test-invalid-shape-skill/index.js",
        skillManifestRef: "asset.skill_manifest.test_invalid_shape.v1",
        status: "active",
        version: "v1"
      }
    ]
  };

  const capabilityRegistry = createCapabilityRegistry({
    projectRoot,
    registryDocument
  });

  const packManifest = {
    skills: [
      {
        skillCapabilityRef: "capability.skill.test_global_guardrail.v1",
        status: "enabled"
      },
      {
        skillCapabilityRef: "capability.skill.test_pack_expression.v1",
        status: "enabled"
      },
      {
        skillCapabilityRef: "capability.skill.test_timeout.v1",
        status: "enabled"
      },
      {
        skillCapabilityRef: "capability.skill.test_throw.v1",
        status: "enabled"
      },
      {
        skillCapabilityRef: "capability.skill.test_invalid_shape.v1",
        status: "enabled"
      }
    ],
    skillHooks: {
      "tr.repair": [
        {
          skillCapabilityRef: "capability.skill.test_global_guardrail.v1",
          authorityScope: "global",
          hookRole: "guardrail",
          mode: "guardrail",
          priority: 5,
          exclusive: true,
          status: "active"
        },
        {
          skillCapabilityRef: "capability.skill.test_pack_expression.v1",
          authorityScope: "pack",
          hookRole: "expression",
          mode: "expression",
          priority: 20,
          exclusive: false,
          status: "active"
        },
        {
          skillCapabilityRef: "capability.skill.test_timeout.v1",
          authorityScope: "pack",
          hookRole: "decision",
          mode: "decision",
          priority: 15,
          exclusive: false,
          status: "active"
        },
        {
          skillCapabilityRef: "capability.skill.test_throw.v1",
          authorityScope: "pack",
          hookRole: "decision",
          mode: "decision",
          priority: 30,
          exclusive: false,
          status: "active"
        },
        {
          skillCapabilityRef: "capability.skill.test_invalid_shape.v1",
          authorityScope: "pack",
          hookRole: "expression",
          mode: "expression",
          priority: 40,
          exclusive: false,
          status: "active"
        }
      ]
    }
  };

  return createSkillRuntimeManager({
    capabilityRegistry,
    packManifest
  });
}

test("skill runtime 应具备完整状态机，并让默认 pack 的 skill 可见状态快照", () => {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const skillRuntime = packBundle.skillRuntime;
  const record = skillRuntime.getSkillRecord("capability.skill.mock_context_probe.v1");

  assert.ok(record);
  assert.equal(record.state, "disabled");
  assert.deepEqual(SKILL_RUNTIME_STATES, [
    "registered",
    "loaded",
    "enabled",
    "disabled",
    "degraded",
    "isolated",
    "unloaded"
  ]);
  assert.deepEqual(SUPPORTED_SKILL_HOOKS, [
    "pde.intent_normalizer",
    "pde.theme_arbiter",
    "pde.expression_planner",
    "tr.first_draft",
    "tr.repair",
    "tracewatch.eval"
  ]);
  assert.equal(packBundle.getSkillStateSnapshot().length >= 1, true);
  assert.equal(packBundle.skillRuntime.getHookBindings("tr.repair").length, 0);
  assert.equal(packBundle.getSkillCapabilityEntries().some((entry) => entry.capabilityId === "capability.skill.mock_context_probe.v1"), true);
});

test("skill runtime 应对越权写保护槽位直接隔离，并在 isolated 后不再参与执行", () => {
  clearPackRegistryCache();
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const skillRuntime = packBundle.skillRuntime;
  skillRuntime.enableSkill("capability.skill.mock_context_probe.v1", {
    reason: "test_enable_default_mock_skill"
  });
  const results = skillRuntime.invokeHook("tr.repair", {
    requestId: "REQ-SKILL-OVERREACH"
  });

  assert.equal(results.length, 1);
  assert.equal(results[0].bindingState, "quarantined");
  assert.equal(skillRuntime.getSkillRecord("capability.skill.mock_context_probe.v1").state, "isolated");
  assert.equal(skillRuntime.getHookBindings("tr.repair").length, 0);
});

test("同 hook 多 skill 应按 global > pack、guardrail > decision > expression 排序，并保留 trusted_guardrail 最高优先级", () => {
  const skillRuntime = createCustomSkillRuntimeManager();
  const plan = skillRuntime.getHookExecutionPlan("tr.repair");

  assert.equal(plan.trustedGuardrail.phase, "before_all_skills");
  assert.deepEqual(
    plan.bindings.map((item) => item.skillCapabilityRef),
    [
      "capability.skill.test_global_guardrail.v1",
      "capability.skill.test_timeout.v1",
      "capability.skill.test_throw.v1",
      "capability.skill.test_pack_expression.v1",
      "capability.skill.test_invalid_shape.v1"
    ]
  );
});

test("同 hook 冲突与 exclusive guardrail 应把后续 skill 标记为 blocked，并保留冲突/阻断可见信息", () => {
  const skillRuntime = createCustomSkillRuntimeManager();
  const results = skillRuntime.invokeHook("tr.repair", {
    requestId: "REQ-SKILL-CONFLICT"
  });

  assert.equal(results.summary.trustedGuardrail.winsOverSkill, true);
  assert.equal(results[0].bindingState, "active");
  assert.deepEqual(results[0].canonicalWrites, {
    canonical_decision: "global-guardrail:tr.repair",
    advisory_notes: ["global_guardrail_applied"]
  });
  assert.equal(results[1].bindingState, "blocked");
  assert.equal(results[2].bindingState, "blocked");
  assert.equal(results[3].bindingState, "blocked");
  assert.equal(results[4].bindingState, "blocked");
});

test("timeout 应先进入 degraded，再因连续 timeout 进入 isolated", () => {
  const skillRuntime = createCustomSkillRuntimeManager();
  skillRuntime.disableSkill("capability.skill.test_global_guardrail.v1", { reason: "test_disable_guardrail" });

  const firstResults = skillRuntime.invokeHook("tr.repair", {
    requestId: "REQ-SKILL-TIMEOUT-1"
  });
  const timeoutRecordAfterFirst = skillRuntime.getSkillRecord("capability.skill.test_timeout.v1");

  assert.equal(firstResults[0].skillCapabilityRef, "capability.skill.test_timeout.v1");
  assert.equal(firstResults[0].bindingState, "dropped");
  assert.equal(timeoutRecordAfterFirst.state, "degraded");

  skillRuntime.enableSkill("capability.skill.test_timeout.v1", { reason: "manual_recover_for_retry" });
  const secondResults = skillRuntime.invokeHook("tr.repair", {
    requestId: "REQ-SKILL-TIMEOUT-2"
  });
  const timeoutRecordAfterSecond = skillRuntime.getSkillRecord("capability.skill.test_timeout.v1");

  assert.equal(secondResults[0].bindingState, "quarantined");
  assert.equal(timeoutRecordAfterSecond.state, "isolated");
});

test("throw error 应直接进入 isolated，invalid output shape 首次 degraded、再次 isolated", () => {
  const skillRuntime = createCustomSkillRuntimeManager();
  skillRuntime.disableSkill("capability.skill.test_global_guardrail.v1", { reason: "test_disable_guardrail" });
  skillRuntime.disableSkill("capability.skill.test_timeout.v1", { reason: "test_disable_timeout" });

  const firstRun = skillRuntime.invokeHook("tr.repair", {
    requestId: "REQ-SKILL-FAILURE-1"
  });

  const throwResult = firstRun.find((item) => item.skillCapabilityRef === "capability.skill.test_throw.v1");
  const invalidShapeResult = firstRun.find((item) => item.skillCapabilityRef === "capability.skill.test_invalid_shape.v1");

  assert.equal(throwResult.bindingState, "quarantined");
  assert.equal(skillRuntime.getSkillRecord("capability.skill.test_throw.v1").state, "isolated");
  assert.equal(invalidShapeResult.bindingState, "dropped");
  assert.equal(skillRuntime.getSkillRecord("capability.skill.test_invalid_shape.v1").state, "degraded");

  skillRuntime.enableSkill("capability.skill.test_invalid_shape.v1", { reason: "manual_recover_invalid_shape" });
  const secondRun = skillRuntime.invokeHook("tr.repair", {
    requestId: "REQ-SKILL-FAILURE-2"
  });
  const invalidShapeResultAgain = secondRun.find((item) => item.skillCapabilityRef === "capability.skill.test_invalid_shape.v1");

  assert.equal(invalidShapeResultAgain.bindingState, "quarantined");
  assert.equal(skillRuntime.getSkillRecord("capability.skill.test_invalid_shape.v1").state, "isolated");
});

test("health probe contract 应把非法 probe 输出结构判为失败，并进入标准响应", () => {
  const skillRuntime = createCustomSkillRuntimeManager();
  const record = skillRuntime.getSkillRecord("capability.skill.test_timeout.v1");
  record.instance.healthCheck = () => "invalid_probe_payload";

  const probeResult = skillRuntime.runHealthProbe({
    schemaVersion: SKILL_HEALTH_PROBE_SCHEMA_VERSION,
    request_meta: {
      requestId: "REQ-PROBE-INVALID",
      traceId: "TRACE-PROBE-INVALID",
      requestedAt: "2026-04-08T10:00:00.000Z"
    },
    target: {
      skillCapabilityRef: "capability.skill.test_timeout.v1",
      hookId: "tr.repair",
      currentState: record.state
    },
    probe: {
      mode: "manual_release_probe",
      timeoutMs: 50
    }
  });

  assert.equal(probeResult.schemaVersion, SKILL_HEALTH_PROBE_SCHEMA_VERSION);
  assert.equal(probeResult.ok, false);
  assert.equal(probeResult.failureType, "invalid_probe_output_shape");
  assert.equal(probeResult.reason, "invalid_probe_output_shape");
});
