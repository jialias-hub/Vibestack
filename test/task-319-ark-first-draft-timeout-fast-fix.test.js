"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");

const { createLlmNodeRouter } = require("../modules/tr/llm-node-router");
const { prepareSession } = require("../modules/tr/orchestrator");
const {
  loadRuleLibrary,
  loadFactSource,
  loadTimeFactSource,
  loadDynamicFactPack
} = require("../modules/tr/loaders");
const { createSessionStore } = require("../modules/tr/session-store");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");
const { getPackRegistry, clearPackRegistryCache } = require("../modules/tr/pack-registry");
const {
  compileSchoolPackRequestArtifacts
} = require("../modules/dpf/school-pack-request-artifacts");

const projectRoot = path.resolve(__dirname, "..");

function readFixture(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(projectRoot, "test", "fixtures", relativePath), "utf8"));
}

function createPrepareDependencies() {
  clearPackRegistryCache();
  return {
    ruleLibrary: loadRuleLibrary(projectRoot, {
      extraFileNames: ["school-safety-1530-pack-rules-v1-sample.json"]
    }),
    factSource: loadFactSource(projectRoot),
    timeFactSource: loadTimeFactSource(projectRoot),
    dynamicFactPack: loadDynamicFactPack(projectRoot),
    sessionStore: createSessionStore(),
    timeFactNetworkVerifier: null,
    dynamicFactDetector: createDynamicFactDetector()
  };
}

function buildFirstDraftPayload(prepareResponse, draftProducer = "internal_llm") {
  const handoff = prepareResponse.llmHandoff;
  return {
    request_meta: {
      requestId: handoff.request_meta.requestId,
      sessionId: handoff.request_meta.sessionId,
      traceId: handoff.request_meta.traceId,
      handoffId: prepareResponse.llmHandoffId,
      draftProducer
    },
    locked_core: handoff.locked_core,
    context_brief: handoff.context_brief,
    pack_authoring_prompt: handoff.pack_authoring_prompt,
    dynamic_checked_facts: handoff.dynamic_checked_facts,
    expression_preferences: handoff.expression_preferences,
    render_payload: prepareResponse.renderPayload || null
  };
}

function createSuccessRouteMeta(contentLength = 64, elapsedMs = 1200) {
  return {
    ok: true,
    httpStatus: 200,
    elapsedMs,
    contentLength,
    nonEmptyContent: true,
    providerInvoked: true,
    transportInvoked: true,
    failureClass: null,
    mappedFailureClass: null,
    rawFailureClass: null,
    responseStructureSummary: {
      topLevelKeys: ["choices"],
      responsePattern: "chat_completions"
    }
  };
}

function createTimeoutRouteMeta(elapsedMs) {
  return {
    ok: false,
    httpStatus: null,
    elapsedMs,
    contentLength: 0,
    nonEmptyContent: false,
    providerInvoked: true,
    transportInvoked: true,
    failureClass: "timeout",
    mappedFailureClass: "timeout",
    rawFailureClass: "timeout",
    errorName: "AbortError",
    responseStructureSummary: null
  };
}

function extractTaskBrief(userPrompt) {
  const marker = "生成任务书：\n";
  const index = String(userPrompt || "").lastIndexOf(marker);
  assert.ok(index >= 0, "首稿 prompt 应包含生成任务书");
  return JSON.parse(userPrompt.slice(index + marker.length));
}

function buildAudienceLockPayload() {
  return {
    request_meta: {
      requestId: "req_319_audience",
      sessionId: "sess_319_audience",
      traceId: "trace_319_audience",
      handoffId: "handoff_319_audience",
      draftProducer: "internal_llm"
    },
    locked_core: {
      requiredPoints: [],
      immutableSegments: [],
      fixedFacts: [],
      renderFrame: {
        sectionKinds: [],
        ruleRuntimeMeta: {
          packRuntime: {
            packKind: "dismissal_1m"
          }
        }
      }
    },
    context_brief: {
      audience: {
        audienceMode: "student_action_parent_followup",
        audienceLabel: "家长群同步",
        gradeLabel: "小学二年级",
        salutation: "家长们"
      },
      topic: {
        primaryTheme: "traffic_safety",
        primaryThemeLabel: "交通安全提醒"
      },
      voice: {
        audienceMode: "student_action_parent_followup",
        audienceFacingLabel: "家长群同步",
        targetWordLimit: 120
      }
    },
    pack_authoring_prompt: {
      packKind: "dismissal_1m",
      selectedTemplate: {
        templateId: "dismissal_1m_prompt",
        promptLines: ["请输出家长群可直接发布的提醒。"]
      },
      resolvedContextSlots: {
        appellation: "家长们",
        audienceLabel: "家长群同步",
        grade: "小学二年级",
        contentLength: 120
      },
      outputFormatRules: {
        titleRequired: true,
        bodyRequired: true
      }
    },
    expression_preferences: {
      targetWordLimit: 120,
      packExpressionContract: {
        packKind: "dismissal_1m",
        targetAudience: "给家长群同步"
      },
      contractRuntimeSnapshot: {
        sceneBundle: {
          audienceMode: "student_action_parent_followup",
          audienceLabel: "家长群同步",
          runtimeThemeId: "traffic_safety",
          primaryRiskScene: "放学路口接送秩序",
          contentCandidates: {
            actionPoints: [
              "过路口先停下观察。",
              "不追跑不横穿。",
              "到家先报平安。"
            ]
          }
        }
      },
      runtimeExecutionPlan: {
        executionTier: "short",
        generationPlan: {
          packKind: "dismissal_1m",
          deliveryMode: "realtime_frontend",
          audienceMode: "student_action_parent_followup",
          effectiveContentLength: 180,
          primaryTheme: "traffic_safety",
          primaryThemeLabel: "交通安全提醒",
          primaryRiskScene: "放学路口接送秩序",
          requestedActionPointCount: 3
        },
        nodeExecutionPlans: {
          firstDraft: {
            executionTier: "short",
            strategy: "single_pass",
            fallbackMode: "retry_compact",
            stages: [
              {
                stageId: "compose_direct",
                mode: "short_direct",
                timeoutMs: 4000,
                maxTokens: 360
              }
            ]
          }
        }
      }
    },
    dynamic_checked_facts: {}
  };
}

test("task_319 parent_group 不应再被 student_action_parent_followup 归并成 student_oral", async () => {
  const captured = [];
  const router = createLlmNodeRouter({
    transportClient: {
      async invokeJsonDetailed({ messages, config }) {
        captured.push({ messages, config });
        return {
          modelOutput: {
            title: "{交通安全提醒}",
            body: "家长们，放学接孩子时请和孩子约好地点，过路口先停一停，不追跑不横穿，到家记得报平安。",
            sections: []
          },
          routeMeta: createSuccessRouteMeta()
        };
      }
    }
  });

  const result = await router.runNodeDetailed({
    nodeId: "tr.first_draft",
    payload: buildAudienceLockPayload()
  });

  const prompt = captured[0].messages[1].content;
  const taskBrief = extractTaskBrief(prompt);

  assert.equal(taskBrief.audience.mode, "parent_group");
  assert.equal(taskBrief.audience.modeSource, "scene_bundle.audienceMode");
  assert.doesNotMatch(prompt, /课堂口述|给同学们|学生口头/);
  assert.equal(result.routeMeta.promptStats.audienceMode, "parent_group");
  assert.equal(result.routeMeta.promptStats.audienceSource, "scene_bundle.audienceMode");
  assert.equal(result.routeMeta.stageSummaries[0].audienceMode, "parent_group");
  assert.equal(result.routeMeta.stageSummaries[0].audienceSource, "scene_bundle.audienceMode");
});

test("task_319 dismissal_1m 首稿优先走更宽的 compose_direct 止血预算", async () => {
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const sample = readFixture("task-046-1530-natural-samples.json").find((item) => item.sampleId === "P1_dismissal_1m_bullying");
  const dependencies = createPrepareDependencies();
  const captured = [];
  const router = createLlmNodeRouter({
    packBundle,
    transportClient: {
      async invokeJsonDetailed({ config }) {
        captured.push({
          stageId: config.stageId,
          timeoutMs: config.timeoutMs,
          maxTokens: config.maxTokens
        });
        return {
          modelOutput: {
            title: "{防欺凌提醒}",
            body: "家长们，今天放学前请提醒孩子不围观、不起哄，遇到冲突先离开再找老师，回家后也和孩子复盘一下安全边界。",
            sections: []
          },
          routeMeta: createSuccessRouteMeta(72, 1800)
        };
      }
    }
  });

  const prepared = await prepareSession(sample.directRequest, dependencies);
  const result = await router.runNodeDetailed({
    nodeId: "tr.first_draft",
    payload: buildFirstDraftPayload(prepared.response)
  });

  assert.equal(captured.length, 1);
  assert.equal(captured[0].stageId, "compose_direct");
  assert.equal(captured[0].timeoutMs, 10000);
  assert.equal(result.routeMeta.stageSummaries[0].timeoutMs, 10000);
  assert.equal(result.routeMeta.stageSummaries[0].finalDeliveryLevel, "full_draft");
});

test("task_319 weekly_5m 应使用新的阶段预算与 retry 预算，而不是旧 4500/4875 贴线超时", async () => {
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const sample = readFixture("task-046-1530-natural-samples.json").find((item) => item.sampleId === "P2_weekly_5m_bullying");
  const dependencies = createPrepareDependencies();
  let callCount = 0;
  const router = createLlmNodeRouter({
    packBundle,
    transportClient: {
      async invokeJsonDetailed() {
        callCount += 1;
        if (callCount === 1) {
          return {
            modelOutput: {
              title: "每周安全提醒",
              body: "先给出一版可审骨架。",
              sections: [
                { kind: "weekly_recap", content: "先回看本周重点。" }
              ]
            },
            routeMeta: createSuccessRouteMeta(36, 2100)
          };
        }
        return {
          modelOutput: null,
          routeMeta: createTimeoutRouteMeta(callCount === 2 ? 9002 : 7562)
        };
      }
    }
  });

  const prepared = await prepareSession(sample.directRequest, dependencies);
  const result = await router.runNodeDetailed({
    nodeId: "tr.first_draft",
    payload: buildFirstDraftPayload(prepared.response)
  });

  assert.deepEqual(
    result.routeMeta.stageSummaries.map((item) => item.stageId),
    ["outline_scaffold", "body_expand", "timeout_retry"]
  );
  assert.equal(result.routeMeta.stageSummaries[0].timeoutMs, 6800);
  assert.equal(result.routeMeta.stageSummaries[1].timeoutMs, 9000);
  assert.equal(result.routeMeta.stageSummaries[2].timeoutMs, 7560);
  assert.notEqual(result.routeMeta.stageSummaries[0].timeoutMs, 4500);
  assert.notEqual(result.routeMeta.stageSummaries[2].timeoutMs, 4875);
  assert.equal(result.routeMeta.degradedToScaffold, true);
  assert.equal(result.routeMeta.finalDeliveryLevel, "scaffold_draft");
});

test("task_319 holiday_30m 应使用新的阶段预算与 retry 预算，而不是旧 5000/5625 贴线超时", async () => {
  const packBundle = getPackRegistry(projectRoot).getActivePack();
  const sample = readFixture("task-046-1530-natural-samples.json").find((item) => item.sampleId === "P3_holiday_30m_drowning");
  const dependencies = createPrepareDependencies();
  let callCount = 0;
  const router = createLlmNodeRouter({
    packBundle,
    transportClient: {
      async invokeJsonDetailed() {
        callCount += 1;
        if (callCount === 1) {
          return {
            modelOutput: {
              title: "假前安全提醒",
              body: "先给出一版可审骨架。",
              sections: [
                { kind: "risk_warning", content: "先讲清主要风险。" }
              ]
            },
            routeMeta: createSuccessRouteMeta(34, 2400)
          };
        }
        return {
          modelOutput: null,
          routeMeta: createTimeoutRouteMeta(callCount === 2 ? 10202 : 8366)
        };
      }
    }
  });

  const prepared = await prepareSession(sample.directRequest, dependencies);
  const result = await router.runNodeDetailed({
    nodeId: "tr.first_draft",
    payload: buildFirstDraftPayload(prepared.response)
  });

  assert.deepEqual(
    result.routeMeta.stageSummaries.map((item) => item.stageId),
    ["outline_scaffold", "section_expand", "timeout_retry"]
  );
  assert.equal(result.routeMeta.stageSummaries[0].timeoutMs, 7200);
  assert.equal(result.routeMeta.stageSummaries[1].timeoutMs, 10200);
  assert.equal(result.routeMeta.stageSummaries[2].timeoutMs, 8364);
  assert.notEqual(result.routeMeta.stageSummaries[0].timeoutMs, 5000);
  assert.notEqual(result.routeMeta.stageSummaries[2].timeoutMs, 5625);
  assert.equal(result.routeMeta.degradedToScaffold, true);
  assert.equal(result.routeMeta.finalDeliveryLevel, "scaffold_draft");
});

test("task_319 不影响既有边界，scene bundle 候选链仍关闭", () => {
  const artifacts = compileSchoolPackRequestArtifacts();
  assert.equal(artifacts.compiledSceneBundleCandidateLayers.requestTimeSelectionEnabled, false);
  assert.equal(artifacts.compiledSceneBundleCandidateLayers.candidateSelectionMode, "disabled");
});
