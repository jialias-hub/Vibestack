"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { buildExecutableFirstDraftPromptPayload } = require("../modules/tr-v2/build-first-draft-prompt-payload");

function buildPromptContract(overrides = {}) {
  const generationObligations = {
    requiredCorePoints: [
      {
        pointId: "traffic_safety.road_crossing_boundary",
        semanticLabel: "不要抢行",
        coreMeaning: "过马路走斑马线，不抢行不横穿",
        expressionHint: "过马路时先停一下，看清再过",
        requiredEvidenceSlots: [
          "road_scene",
          "observe_before_crossing",
          "safe_crossing_action"
        ]
      },
      {
        pointId: "traffic_safety.no_chasing_on_route",
        semanticLabel: "不要追跑",
        coreMeaning: "上下学路上不追跑打闹",
        expressionHint: "上下学路上别追跑打闹"
      }
    ],
    candidateCorePoints: [],
    optionalSupportPoints: [],
    maxActionClusters: 3,
    audienceExecutionContract: {
      speakerRole: "teacher",
      targetAudience: "students",
      toneRequirement: "short_direct_actionable"
    },
    ...overrides.generationObligations
  };

  return {
    generationObligations,
    outputConstraints: {
      outputContract: {
        titleFormat: "brace_theme_plain_text",
        targetLengthRange: [200, 200],
        maxActionPointCount: 3
      }
    },
    ...overrides
  };
}

test("task_560 tr-v2 executable payload 把 obligations 压成最小结构", () => {
  const result = buildExecutableFirstDraftPromptPayload({
    promptContract: buildPromptContract()
  });
  const required = Array.isArray(result.generation_obligations.required)
    ? result.generation_obligations.required
    : [];

  assert.equal(result.generation_obligations.schemaVersion, "tad_os_tr_v2_minimal_generation_obligations_v1");
  assert.equal(Array.isArray(required), true);
  if (required[0]) {
    assert.deepEqual(Object.keys(required[0]), [
      "obligationId",
      "pointId",
      "coreMeaning",
      "obligationLevel",
      "requiredEvidenceSlots"
    ]);
  }
  assert.equal(result.generation_obligations.required[0].requiredEvidenceSlots.length, 3);
  assert.equal(Object.hasOwn(result.generation_obligations.required[1], "requiredEvidenceSlots"), false);
});

test("task_560 tr-v2 executable payload 保留原始 evidence slots，缺失时不再从表达提示派生", () => {
  const payload = buildExecutableFirstDraftPromptPayload({
    promptContract: buildPromptContract()
  });
  const required = payload.generation_obligations.required;

  assert.equal(Array.isArray(required), true);
  assert.deepEqual(required[0].requiredEvidenceSlots, [
    "road_scene",
    "observe_before_crossing",
    "safe_crossing_action"
  ]);
  assert.equal(Object.hasOwn(required[1], "requiredEvidenceSlots"), false);
});

test("task_560 tr-v2 executable payload 保留显式 obligationId 和 coreMeaning", () => {
  const payload = buildExecutableFirstDraftPromptPayload({
    promptContract: buildPromptContract({
      generationObligations: {
        requiredCorePoints: [
          {
            pointId: "traffic_safety.road_crossing_boundary",
            obligationId: "traffic_safety.crossing.v2",
            semanticLabel: "不要抢行",
            coreMeaning: "过马路走斑马线，不抢行不横穿（正式口径）",
            expressionHint: "过马路时先停一下，看清再过",
            requiredEvidenceSlots: ["road_scene", "safe_crossing_action"]
          }
        ],
        candidateCorePoints: [],
        optionalSupportPoints: [],
        maxActionClusters: 3
      }
    })
  });

  const required = payload.generation_obligations.required;

  assert.equal(required.length, 1);
  assert.equal(required[0].obligationId, "traffic_safety.crossing.v2");
  assert.equal(required[0].coreMeaning, "过马路走斑马线，不抢行不横穿（正式口径）");
  assert.deepEqual(required[0].requiredEvidenceSlots, [
    "road_scene",
    "safe_crossing_action"
  ]);
});

test("task_560 tr-v2 executable payload 在显式缺失时不再补表达语义", () => {
  const payload = buildExecutableFirstDraftPromptPayload({
    promptContract: buildPromptContract({
      generationObligations: {
        requiredCorePoints: [
          {
            pointId: "traffic_safety.no_chasing_on_route",
            semanticLabel: "不要追跑",
            expressionHint: "上下学路上别追跑打闹"
          }
        ],
        candidateCorePoints: [],
        optionalSupportPoints: [],
        maxActionClusters: 3
      }
    })
  });

  const required = payload.generation_obligations.required;

  assert.equal(required.length, 1);
  assert.equal(required[0].obligationId, "required_core:traffic_safety.no_chasing_on_route");
  assert.equal(required[0].coreMeaning, "不要追跑");
  assert.equal(Object.hasOwn(required[0], "requiredEvidenceSlots"), false);
});

test("task_560 tr-v2 executable payload 的 task objective 只消费正式 audience 合同", () => {
  const payload = buildExecutableFirstDraftPromptPayload({
    promptContract: buildPromptContract({
      requestAdaptation: {
        audience: {
          targetAudience: "legacy_request_adaptation_target"
        }
      },
      generationObligations: {
        audienceExecutionContract: {
          speakerRole: "teacher",
          targetAudience: "formal_contract_target",
          toneRequirement: "short_direct_actionable"
        }
      }
    })
  });

  assert.equal(payload.task_objective.targetAudience, "formal_contract_target");
});
