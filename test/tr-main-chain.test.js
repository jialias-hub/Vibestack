const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");

const {
  loadRuleLibrary,
  loadFactSource,
  loadTimeFactSource,
  loadDynamicFactPack
} = require("../modules/tr/loaders");
const {
  prepareSession,
  runTrustedRuntimeMainChain,
  TR_PROTECTED_WRITE_SLOTS,
  TR_SKILL_OBSERVABLE_SCOPES
} = require("../modules/tr/orchestrator");
const { createSessionStore } = require("../modules/tr/session-store");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");
const { createTimeFactNetworkVerifier } = require("../modules/tr/time-fact-network-verifier");
const { getPackRegistry, clearPackRegistryCache } = require("../modules/tr/pack-registry");
const { createCapabilityRegistry } = require("../modules/tr/capability-registry");
const { createSkillRuntimeManager } = require("../modules/tr/skill-runtime");
const { createLlmNodeRouter } = require("../modules/tr/llm-node-router");
const { collectDynamicFactTexts } = require("../modules/tr/dynamic-checked-facts");
const { getCompressedRequiredPointText } = require("../modules/tr/short-channel-policy");
const {
  SKILL_MANUAL_RELEASE_SCHEMA_VERSION
} = require("../modules/tr/contracts");

const projectRoot = path.resolve(__dirname, "..");

function readExample(name) {
  return JSON.parse(fs.readFileSync(path.join(projectRoot, "api", "examples", name), "utf8"));
}

function createPrepareDependencies(overrides = {}) {
  return {
    ruleLibrary: overrides.ruleLibrary || loadRuleLibrary(projectRoot),
    factSource: overrides.factSource || loadFactSource(projectRoot),
    timeFactSource: overrides.timeFactSource || loadTimeFactSource(projectRoot),
    dynamicFactPack: overrides.dynamicFactPack || loadDynamicFactPack(projectRoot),
    dynamicFactDetector: overrides.dynamicFactDetector || createDynamicFactDetector(),
    sessionStore: overrides.sessionStore || createSessionStore(),
    timeFactNetworkVerifier: overrides.timeFactNetworkVerifier || createTimeFactNetworkVerifier()
  };
}

function buildPassingDraft(prepareResponse) {
  const handoff = prepareResponse.llmHandoff;
  const immutableText = handoff.locked_core.immutableSegments.map((item) => item.content).join("\n");
  const requiredText = handoff.locked_core.requiredPoints
    .map((item) => getCompressedRequiredPointText(item.pointKey, item.instruction))
    .join("\n");
  const factText = handoff.locked_core.fixedFacts.map((item) => item.canonicalText).filter(Boolean).join("\n");
  const dynamicText = collectDynamicFactTexts(handoff.dynamic_checked_facts).join("\n");
  const homeSchoolCoordination = handoff.locked_core.requiredPoints.find((item) => item.pointKey === "shared.school_family_coordination");
  const qualitySupplement = homeSchoolCoordination
    ? getCompressedRequiredPointText(homeSchoolCoordination.pointKey, homeSchoolCoordination.instruction)
    : null;

  return {
    title: handoff.locked_core.immutableSegments[0]?.content || "学校安全提醒",
    body: [immutableText, dynamicText, requiredText, factText, qualitySupplement].filter(Boolean).join("\n"),
    sections: []
  };
}

function createSafeSkillRuntimeManager() {
  const registryDocument = {
    capabilities: [
      {
        capabilityId: "asset.skill_manifest.test_safe_observer.v1",
        capabilityType: "asset",
        ownerLayer: "Skill",
        assetRef: {
          kind: "skill-manifest",
          path: "modules/dpf/skill-manifests/test-safe-observer-skill-v1.json"
        },
        status: "active",
        version: "v1"
      },
      {
        capabilityId: "capability.skill.test_safe_observer.v1",
        capabilityKey: "skill.test_safe_observer",
        capabilityType: "skill",
        ownerLayer: "Skill",
        implementationRef: "skills/test-safe-observer/index.js",
        skillManifestRef: "asset.skill_manifest.test_safe_observer.v1",
        status: "active",
        version: "v1"
      }
    ]
  };

  const capabilityRegistry = createCapabilityRegistry({
    projectRoot,
    registryDocument
  });

  return createSkillRuntimeManager({
    capabilityRegistry,
    packManifest: {
      skills: [
        {
          skillCapabilityRef: "capability.skill.test_safe_observer.v1",
          status: "enabled"
        }
      ],
      skillHooks: {
        "tr.first_draft": [
          {
            skillCapabilityRef: "capability.skill.test_safe_observer.v1",
            authorityScope: "pack",
            hookRole: "observe",
            mode: "observe",
            priority: 10,
            exclusive: false,
            status: "active"
          }
        ],
        "tr.repair": [
          {
            skillCapabilityRef: "capability.skill.test_safe_observer.v1",
            authorityScope: "pack",
            hookRole: "observe",
            mode: "observe",
            priority: 10,
            exclusive: false,
            status: "active"
          }
        ]
      }
    }
  });
}

function createRecoverySkillRuntimeManager(now) {
  const registryDocument = {
    capabilities: [
      {
        capabilityId: "asset.skill_manifest.test_recoverable_timeout.v1",
        capabilityType: "asset",
        ownerLayer: "Skill",
        assetRef: {
          kind: "skill-manifest",
          path: "modules/dpf/skill-manifests/test-recoverable-timeout-skill-v1.json"
        },
        status: "active",
        version: "v1"
      },
      {
        capabilityId: "capability.skill.test_recoverable_timeout.v1",
        capabilityKey: "skill.test_recoverable_timeout",
        capabilityType: "skill",
        ownerLayer: "Skill",
        implementationRef: "skills/test-recoverable-timeout-skill/index.js",
        skillManifestRef: "asset.skill_manifest.test_recoverable_timeout.v1",
        status: "active",
        version: "v1"
      }
    ]
  };

  const capabilityRegistry = createCapabilityRegistry({
    projectRoot,
    registryDocument
  });

  return createSkillRuntimeManager({
    capabilityRegistry,
    packManifest: {
      skills: [
        {
          skillCapabilityRef: "capability.skill.test_recoverable_timeout.v1",
          status: "enabled"
        }
      ],
      skillHooks: {
        "tr.repair": [
          {
            skillCapabilityRef: "capability.skill.test_recoverable_timeout.v1",
            authorityScope: "pack",
            hookRole: "decision",
            mode: "decision",
            priority: 15,
            exclusive: false,
            status: "active"
          }
        ]
      }
    },
    now
  });
}

function createQuarantineSkillRuntimeManager(now) {
  const registryDocument = {
    capabilities: [
      {
        capabilityId: "asset.skill_manifest.test_quarantine_timeout.v1",
        capabilityType: "asset",
        ownerLayer: "Skill",
        assetRef: {
          kind: "skill-manifest",
          path: "modules/dpf/skill-manifests/test-quarantine-timeout-skill-v1.json"
        },
        status: "active",
        version: "v1"
      },
      {
        capabilityId: "capability.skill.test_quarantine_timeout.v1",
        capabilityKey: "skill.test_quarantine_timeout",
        capabilityType: "skill",
        ownerLayer: "Skill",
        implementationRef: "skills/test-timeout-skill/index.js",
        skillManifestRef: "asset.skill_manifest.test_quarantine_timeout.v1",
        status: "active",
        version: "v1"
      }
    ]
  };

  const capabilityRegistry = createCapabilityRegistry({
    projectRoot,
    registryDocument
  });

  return createSkillRuntimeManager({
    capabilityRegistry,
    packManifest: {
      skills: [
        {
          skillCapabilityRef: "capability.skill.test_quarantine_timeout.v1",
          status: "enabled"
        }
      ],
      skillHooks: {
        "tr.repair": [
          {
            skillCapabilityRef: "capability.skill.test_quarantine_timeout.v1",
            authorityScope: "pack",
            hookRole: "decision",
            mode: "decision",
            priority: 15,
            exclusive: false,
            status: "active"
          }
        ]
      }
    },
    now
  });
}

function createTestRuntimeContext(transportClient) {
  clearPackRegistryCache();
  const defaultPackBundle = getPackRegistry(projectRoot).getActivePack();
  const safeSkillRuntime = createSafeSkillRuntimeManager();
  const packBundle = {
    ...defaultPackBundle,
    skillRuntime: safeSkillRuntime
  };
  const llmNodeRouter = createLlmNodeRouter({
    packBundle,
    transportClient
  });

  return {
    packBundle,
    llmNodeRouter,
    skillRuntime: safeSkillRuntime
  };
}

function createNoSkillRuntimeManager() {
  const capabilityRegistry = createCapabilityRegistry({
    projectRoot,
    registryDocument: {
      capabilities: []
    }
  });

  return createSkillRuntimeManager({
    capabilityRegistry,
    packManifest: {
      skills: [],
      skillHooks: {}
    }
  });
}

test("TR 主执行链应按统一顺序执行，并让 first_draft / repair 都走统一路由", async () => {
  const prepareDependencies = createPrepareDependencies();
  const prepareResult = await prepareSession(readExample("prepare-v1-ready.json"), prepareDependencies);
  const handoffRecord = prepareDependencies.sessionStore.getHandoff(prepareResult.response.llmHandoffId);
  const passingDraft = buildPassingDraft(prepareResult.response);
  const transportCalls = [];
  const runtimeContext = createTestRuntimeContext({
    async invokeJson({ messages, config }) {
      const userPrompt = messages[1]?.content || "";
      transportCalls.push({
        prompt: userPrompt,
        config
      });

      if (userPrompt.includes("node=tr.first_draft")) {
        return {
          title: "防溺水安全提醒",
          body: prepareResult.response.llmHandoff.locked_core.immutableSegments[0]?.content || "提醒",
          sections: []
        };
      }

      if (userPrompt.includes("node=tr.repair")) {
        return passingDraft;
      }

      return null;
    }
  });

  const result = await runTrustedRuntimeMainChain({
    handoffRecord,
    dependencies: {
      ...prepareDependencies,
      ...runtimeContext
    }
  });

  assert.deepEqual(
    result.chainPlan.map((item) => item.stepId),
    [
      "runtime_session_initialized",
      "pack_capability_skill_loaded",
      "tr.first_draft.trusted_guardrail_before_all_skills",
      "tr.first_draft.hook_executed",
      "tr.first_draft.llm_routed",
      "tr.first_draft.trusted_guardrail_after_model",
      "draft_check_completed",
      "tr.repair.trusted_guardrail_before_all_skills",
      "tr.repair.hook_executed",
      "tr.repair.llm_routed",
      "tr.repair.trusted_guardrail_after_model",
      "trusted_guardrail_final_release"
    ]
  );
  assert.equal(result.firstDraft.execution.routeConfig.promptFragmentRef, "prompt.tr.first_draft.school_safety");
  assert.equal(result.repair.execution.routeConfig.promptFragmentRef, "prompt.tr.repair.school_safety");
  assert.equal(result.firstDraft.execution.skillResults.length, 1);
  assert.equal(result.firstDraft.execution.skillResults[0].bindingState, "active");
  assert.deepEqual(result.firstDraft.execution.skillResults[0].canonicalWrites, {
    advisory_notes: ["safe_observer:tr.first_draft"]
  });
  assert.deepEqual(result.firstDraft.execution.guardrail.before.observableScopes, TR_SKILL_OBSERVABLE_SCOPES["tr.first_draft"]);
  assert.deepEqual(result.firstDraft.execution.guardrail.before.protectedWriteSlots, TR_PROTECTED_WRITE_SLOTS);
  assert.equal(result.firstDraft.draftCheck.status, "fail");
  assert.equal(result.repair.draftCheck.status, "pass");
  assert.equal(result.finalGuardrailDecision.allowed, true);
  const trContentCalls = transportCalls.filter((item) => /node=tr\.(first_draft|repair)/.test(item.prompt));
  const semanticAssistCalls = transportCalls.filter((item) => /node=tr\.semantic_assist/.test(item.prompt));
  assert.ok(trContentCalls.length === 2 || trContentCalls.length === 3);
  assert.equal(semanticAssistCalls.length, 2);
  assert.match(trContentCalls[0].prompt, /node=tr\.first_draft/);
  if (trContentCalls.length === 3) {
    assert.match(trContentCalls[1].prompt, /node=tr\.first_draft/);
    assert.match(trContentCalls[1].prompt, /当前是首稿第二阶段|draft_scaffold/);
    assert.match(trContentCalls[2].prompt, /node=tr\.repair/);
  } else {
    assert.match(trContentCalls[1].prompt, /node=tr\.repair/);
  }
});

test("默认 Pack 在禁用测试 skill 后，weekly_5m 真实主链应与显式 no-skill 对照保持一致", async () => {
  const prepareDependencies = createPrepareDependencies({
    ruleLibrary: loadRuleLibrary(projectRoot, {
      extraFileNames: ["school-safety-1530-pack-rules-v1-sample.json"]
    })
  });
  const naturalSamples = JSON.parse(fs.readFileSync(path.join(projectRoot, "test", "fixtures", "task-046-1530-natural-samples.json"), "utf8"));
  const sample = naturalSamples.find((item) => item.sampleId === "P2_weekly_5m_bullying");
  const prepareResult = await prepareSession(sample.directRequest, prepareDependencies);
  const handoffRecord = prepareDependencies.sessionStore.getHandoff(prepareResult.response.llmHandoffId);
  const passingDraft = buildPassingDraft(prepareResult.response);
  const transportCallsDefault = [];
  const transportCallsNoSkill = [];

  const createTransport = (collector) => ({
    async invokeJson({ messages }) {
      const userPrompt = messages[1]?.content || "";
      collector.push(userPrompt);

      if (userPrompt.includes("node=tr.first_draft")) {
        return {
          title: "每周5分钟防欺凌提醒",
          body: [
            "这周重点是：欺凌零容忍，老师会先制止、先保护、再报告",
            "接下来几天要继续提醒：遇事立刻告诉老师或家长，不拍不传不围观；也请家长一起提醒"
          ].join("\n"),
          sections: []
        };
      }

      if (userPrompt.includes("node=tr.repair")) {
        return passingDraft;
      }

      return null;
    }
  });

  clearPackRegistryCache();
  const defaultPackBundle = getPackRegistry(projectRoot).getActivePack();
  const defaultRouter = createLlmNodeRouter({
    packBundle: defaultPackBundle,
    transportClient: createTransport(transportCallsDefault)
  });
  const defaultResult = await runTrustedRuntimeMainChain({
    handoffRecord,
    dependencies: {
      ...prepareDependencies,
      packBundle: defaultPackBundle,
      skillRuntime: defaultPackBundle.skillRuntime,
      llmNodeRouter: defaultRouter
    }
  });

  clearPackRegistryCache();
  const noSkillPackBundle = {
    ...getPackRegistry(projectRoot).getActivePack(),
    skillRuntime: createNoSkillRuntimeManager()
  };
  const noSkillRouter = createLlmNodeRouter({
    packBundle: noSkillPackBundle,
    transportClient: createTransport(transportCallsNoSkill)
  });
  const noSkillResult = await runTrustedRuntimeMainChain({
    handoffRecord,
    dependencies: {
      ...prepareDependencies,
      packBundle: noSkillPackBundle,
      skillRuntime: noSkillPackBundle.skillRuntime,
      llmNodeRouter: noSkillRouter
    }
  });

  assert.equal(defaultResult.firstDraft.execution.skillResults.length, 0);
  assert.equal(noSkillResult.firstDraft.execution.skillResults.length, 0);
  assert.equal(defaultResult.repair.draftCheck.status, "pass");
  assert.equal(noSkillResult.repair.draftCheck.status, "pass");
  assert.deepEqual(defaultResult.finalGuardrailDecision, noSkillResult.finalGuardrailDecision);
  assert.match(transportCallsDefault[0], /(weekly_recap 与 next_window_preview 的双段周度结构|weekly_recap 和 next_window_preview.*这两段周度结构信号)/);
  assert.match(transportCallsDefault[0], /老师\/学校与家长\/家庭共同提醒或配合/);
  assert.deepEqual(transportCallsDefault, transportCallsNoSkill);
});

test("TR 主执行链中 trusted_guardrail 必须高于模型输出，受保护字段不得放行", async () => {
  const prepareDependencies = createPrepareDependencies();
  const prepareResult = await prepareSession(readExample("prepare-v1-ready.json"), prepareDependencies);
  const handoffRecord = prepareDependencies.sessionStore.getHandoff(prepareResult.response.llmHandoffId);
  const runtimeContext = createTestRuntimeContext({
    async invokeJson({ messages }) {
      const userPrompt = messages[1]?.content || "";
      if (userPrompt.includes("node=tr.first_draft")) {
        return {
          title: "错误草稿",
          body: "错误内容",
          facts: {
            fake: true
          }
        };
      }
      return null;
    }
  });

  const result = await runTrustedRuntimeMainChain({
    handoffRecord,
    dependencies: {
      ...prepareDependencies,
      ...runtimeContext
    },
    enableRepair: false
  });

  assert.equal(result.firstDraft.execution.guardrail.after.allowed, false);
  assert.equal(result.firstDraft.execution.guardrail.after.decisionCode, "protected_field_violation");
  assert.deepEqual(result.firstDraft.execution.guardrail.after.forbiddenFields, ["facts"]);
  assert.equal(result.finalGuardrailDecision.allowed, false);
  assert.equal(result.finalGuardrailDecision.decisionCode, "release_blocked");
});

test("TR 主执行链遇到 provider 429 时，应隔离为外部依赖阻断而不是内容失败", async () => {
  const prepareDependencies = createPrepareDependencies();
  const prepareResult = await prepareSession(readExample("prepare-v1-ready.json"), prepareDependencies);
  const handoffRecord = prepareDependencies.sessionStore.getHandoff(prepareResult.response.llmHandoffId);
  const runtimeContext = createTestRuntimeContext({
    async invokeJsonDetailed({ messages }) {
      const userPrompt = messages[1]?.content || "";
      if (!userPrompt.includes("node=tr.first_draft")) {
        return {
          modelOutput: null,
          routeMeta: null
        };
      }

      return {
        modelOutput: null,
        routeMeta: {
          ok: false,
          httpStatus: 429,
          failureClass: "provider_quota_blocked",
          rawBodyPreview: "{\"message\":\"Allocated quota exceeded\"}"
        }
      };
    }
  });

  const result = await runTrustedRuntimeMainChain({
    handoffRecord,
    dependencies: {
      ...prepareDependencies,
      ...runtimeContext
    },
    enableRepair: true
  });

  assert.equal(result.firstDraft.draftCheck, null);
  assert.equal(result.repair.execution, null);
  assert.equal(result.finalGuardrailDecision.allowed, false);
  assert.equal(result.finalGuardrailDecision.decisionCode, "external_provider_quota_blocked");
  assert.equal(result.deliveryCandidate.candidateStatus, "external_dependency_blocked");
  assert.equal(result.deliveryCandidate.blockerClass, "provider_quota");
  assert.equal(result.deliveryCandidate.requiredPointsHit, null);
});

test("TR 主链接入恢复策略后，repair timeout 应先 degraded，过 cooldown 后可自动 recover", async () => {
  let currentMs = Date.parse("2026-04-08T00:00:00.000Z");
  const now = () => currentMs;
  const prepareDependencies = createPrepareDependencies();
  const prepareResult = await prepareSession(readExample("prepare-v1-ready.json"), prepareDependencies);
  const handoffRecord = prepareDependencies.sessionStore.getHandoff(prepareResult.response.llmHandoffId);
  const passingDraft = buildPassingDraft(prepareResult.response);
  const skillRuntime = createRecoverySkillRuntimeManager(now);
  const clearPack = getPackRegistry(projectRoot).getActivePack();
  const packBundle = {
    ...clearPack,
    skillRuntime
  };
  const llmNodeRouter = createLlmNodeRouter({
    packBundle,
    transportClient: {
      async invokeJson({ messages }) {
        const userPrompt = messages[1]?.content || "";
        if (userPrompt.includes("node=tr.first_draft")) {
          return {
            title: "错误标题",
            body: "这是一份没有命中必含点的首稿。",
            sections: []
          };
        }
        if (userPrompt.includes("node=tr.repair")) {
          return passingDraft;
        }
        return null;
      }
    }
  });

  const firstRun = await runTrustedRuntimeMainChain({
    handoffRecord,
    dependencies: {
      ...prepareDependencies,
      packBundle,
      skillRuntime,
      llmNodeRouter
    }
  });

  assert.equal(firstRun.repair.execution.skillResults[0].bindingState, "dropped");
  assert.equal(skillRuntime.getSkillRecord("capability.skill.test_recoverable_timeout.v1").state, "degraded");

  currentMs += 30 * 1000 + 1;

  const secondRun = await runTrustedRuntimeMainChain({
    handoffRecord,
    dependencies: {
      ...prepareDependencies,
      packBundle,
      skillRuntime,
      llmNodeRouter
    }
  });

  assert.equal(secondRun.repair.execution.skillResults[0].bindingState, "active");
  assert.equal(secondRun.repair.execution.skillResults[0].canonicalWrites.canonical_decision, "recoverable-timeout-skill-recovered");
  assert.equal(skillRuntime.getSkillRecord("capability.skill.test_recoverable_timeout.v1").state, "enabled");
  assert.equal(
    secondRun.repair.execution.skillResults.summary.eventLog.some((item) => item.type === "skill_recovered"),
    true
  );
  assert.equal(
    secondRun.repair.execution.skillResults.summary.traceLog.some((item) => item.type === "skill_recovered"),
    true
  );
});

test("TR 主链接入释放策略后，isolated/quarantined 不得自动恢复，必须人工释放且先回 disabled", async () => {
  let currentMs = Date.parse("2026-04-08T01:00:00.000Z");
  const now = () => currentMs;
  const prepareDependencies = createPrepareDependencies();
  const prepareResult = await prepareSession(readExample("prepare-v1-ready.json"), prepareDependencies);
  const handoffRecord = prepareDependencies.sessionStore.getHandoff(prepareResult.response.llmHandoffId);
  const skillRuntime = createQuarantineSkillRuntimeManager(now);
  const clearPack = getPackRegistry(projectRoot).getActivePack();
  const packBundle = {
    ...clearPack,
    skillRuntime
  };
  const llmNodeRouter = createLlmNodeRouter({
    packBundle,
    transportClient: {
      async invokeJson({ messages }) {
        const userPrompt = messages[1]?.content || "";
        if (userPrompt.includes("node=tr.first_draft")) {
          return {
            title: "错误标题",
            body: "这是一份没有命中必含点的首稿。",
            sections: []
          };
        }
        if (userPrompt.includes("node=tr.repair")) {
          return {
            title: "仍未修好",
            body: "依旧失败",
            sections: []
          };
        }
        return null;
      }
    }
  });

  const firstRun = await runTrustedRuntimeMainChain({
    handoffRecord,
    dependencies: {
      ...prepareDependencies,
      packBundle,
      skillRuntime,
      llmNodeRouter
    }
  });

  assert.equal(firstRun.repair.execution.skillResults[0].bindingState, "quarantined");
  assert.equal(skillRuntime.getSkillRecord("capability.skill.test_quarantine_timeout.v1").state, "isolated");

  currentMs += 30 * 1000 + 1;

  const secondRun = await runTrustedRuntimeMainChain({
    handoffRecord,
    dependencies: {
      ...prepareDependencies,
      packBundle,
      skillRuntime,
      llmNodeRouter
    }
  });

  assert.equal(skillRuntime.getSkillRecord("capability.skill.test_quarantine_timeout.v1").state, "isolated");
  assert.equal(secondRun.repair.execution.skillResults.length, 0);
  assert.equal(
    secondRun.repair.execution.skillResults.summary.eventLog.some((item) => item.type === "skill_released"),
    false
  );

  const blockedRelease = skillRuntime.releaseSkill("capability.skill.test_quarantine_timeout.v1", {
    actor: "trusted_guardrail",
    hookId: "tr.repair",
    reason: "release_without_dry_run"
  });
  assert.equal(blockedRelease.released, false);
  assert.equal(blockedRelease.reason, "dry_run_required_for_quarantine");
  assert.equal(skillRuntime.getSkillRecord("capability.skill.test_quarantine_timeout.v1").state, "isolated");

  const released = skillRuntime.releaseSkill("capability.skill.test_quarantine_timeout.v1", {
    actor: "trusted_guardrail",
    hookId: "tr.repair",
    reason: "manual_quarantine_release",
    dryRunPassed: true
  });
  assert.equal(released.released, true);
  assert.equal(released.targetState, "disabled");
  assert.equal(released.schemaVersion, SKILL_MANUAL_RELEASE_SCHEMA_VERSION);
  assert.equal(released.audit.operatorReason, "manual_quarantine_release");
  assert.equal(skillRuntime.getSkillRecord("capability.skill.test_quarantine_timeout.v1").state, "disabled");
  assert.equal(skillRuntime.getEventLog().some((item) => item.type === "skill_released"), true);
  assert.equal(skillRuntime.getTraceLog().some((item) => item.type === "skill_released"), true);

  const governanceAfterRelease = skillRuntime.getGovernanceSnapshot();
  const releasedSkill = governanceAfterRelease.skills.find((item) => item.capabilityRef === "capability.skill.test_quarantine_timeout.v1");
  assert.equal(releasedSkill.manualRelease.lastAudit.toState, "disabled");
  assert.equal(releasedSkill.manualRelease.allowed, false);

  assert.equal(skillRuntime.getHookBindings("tr.repair").length, 0);
  skillRuntime.enableSkill("capability.skill.test_quarantine_timeout.v1", {
    reason: "operator_reenable_after_release",
    actor: "operator"
  });
  assert.equal(skillRuntime.getSkillRecord("capability.skill.test_quarantine_timeout.v1").state, "enabled");
  assert.equal(skillRuntime.getHookBindings("tr.repair").length, 1);
});

test("manual release contract 应拒绝非法释放，并要求先 release 再 enable", () => {
  const skillRuntime = createQuarantineSkillRuntimeManager(() => Date.parse("2026-04-08T02:00:00.000Z"));
  skillRuntime.invokeHook("tr.repair", {
    requestId: "REQ-RELEASE-PRIME"
  });

  const illegalRelease = skillRuntime.releaseSkill({
    schemaVersion: SKILL_MANUAL_RELEASE_SCHEMA_VERSION,
    request_meta: {
      requestId: "REQ-RELEASE-ILLEGAL",
      traceId: "TRACE-RELEASE-ILLEGAL",
      requestedAt: "2026-04-08T02:05:00.000Z",
      actor: "operator"
    },
    target: {
      skillCapabilityRef: "capability.skill.test_quarantine_timeout.v1",
      fromState: "quarantined",
      hookId: "tr.repair"
    },
    release: {
      releaseKind: "quarantine_release",
      targetState: "enabled",
      operatorId: "ops-1",
      operatorReason: "illegal_direct_enable",
      dryRunPassed: true
    }
  });

  assert.equal(illegalRelease.released, false);
  assert.match(illegalRelease.blockedReason, /targetState 当前仅允许为 disabled/);
  assert.equal(skillRuntime.getSkillRecord("capability.skill.test_quarantine_timeout.v1").state, "isolated");

  const legalRelease = skillRuntime.releaseSkill({
    schemaVersion: SKILL_MANUAL_RELEASE_SCHEMA_VERSION,
    request_meta: {
      requestId: "REQ-RELEASE-LEGAL",
      traceId: "TRACE-RELEASE-LEGAL",
      requestedAt: "2026-04-08T02:06:00.000Z",
      actor: "operator"
    },
    target: {
      skillCapabilityRef: "capability.skill.test_quarantine_timeout.v1",
      fromState: "quarantined",
      hookId: "tr.repair"
    },
    release: {
      releaseKind: "quarantine_release",
      targetState: "disabled",
      operatorId: "ops-1",
      operatorReason: "approved_release",
      dryRunPassed: true
    }
  });

  assert.equal(legalRelease.released, true);
  assert.equal(legalRelease.targetState, "disabled");
  assert.equal(skillRuntime.getSkillRecord("capability.skill.test_quarantine_timeout.v1").state, "disabled");
  skillRuntime.enableSkill("capability.skill.test_quarantine_timeout.v1", {
    reason: "operator_enable_after_release",
    actor: "operator"
  });
  assert.equal(skillRuntime.getSkillRecord("capability.skill.test_quarantine_timeout.v1").state, "enabled");
});
