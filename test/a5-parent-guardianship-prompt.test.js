const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");

const { recommendAndPrepare } = require("../modules/pma/recommend-and-prepare");
const { createSessionStore } = require("../modules/tr/session-store");
const { loadRuleLibrary, loadFactSource, loadTimeFactSource, loadDynamicFactPack } = require("../modules/tr/loaders");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");
const { buildGenerationPrompt } = require("../scripts/run-task-138-assistant-llm-eval");

const projectRoot = path.resolve(__dirname, "..");
const samplePath = path.join(projectRoot, "test", "fixtures", "task-138-assistant-llm-eval-samples.json");

function readA5Sample() {
  const samples = JSON.parse(fs.readFileSync(samplePath, "utf8"));
  return samples.find((item) => item.sampleId === "A5_quality_gate_audience_depth_pass");
}

function buildDependencies() {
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

test("A5 首稿 handoff 与 prompt 应把 parent_guardianship 提升为带主体的不可省略约束", async () => {
  const sample = readA5Sample();
  const result = await recommendAndPrepare(sample.recommendInput, buildDependencies());
  const handoff = result.prepare_response.llmHandoff;
  const generationPrompt = buildGenerationPrompt(handoff, sample.recommendInput.naturalRequest);
  const parentGuardianship = handoff.expression_preferences.requiredPointChecklist.find(
    (item) => item.pointId === "anti_drowning.parent_guardianship"
  );
  const seasonalOverlay = handoff.expression_preferences.requiredPointChecklist.find(
    (item) => item.pointId === "anti_drowning.seasonal_high_risk_overlay"
  );

  assert.ok(parentGuardianship);
  assert.equal(parentGuardianship.compressedText, "家长假期看护不离人");
  assert.ok(seasonalOverlay);
  assert.equal(seasonalOverlay.compressedText, "假期涉水风险高");
  assert.ok(
    handoff.expression_preferences.draftingChecklist.some(
      (item) => item.includes("不得只写“看护不离人”")
    )
  );
  assert.ok(
    handoff.expression_preferences.draftingChecklist.some(
      (item) => item.includes("优先直接使用“家长假期看护不离人”")
    )
  );
  assert.ok(generationPrompt.userPrompt.includes("家长/监护人 + 假期/周末/放学后等高风险时段 + 加强看护/落实监护/看护不离人"));
  assert.ok(generationPrompt.userPrompt.includes("不得只写“看护不离人”"));
  assert.ok(generationPrompt.userPrompt.includes("假期涉水风险高"));
  const requiredPointKeys = handoff.locked_core.requiredPoints.map((item) => item.pointKey);
  assert.ok(requiredPointKeys.includes("anti_drowning.no_private_water"));
  assert.ok(requiredPointKeys.includes("anti_drowning.leave_dangerous_edge"));
  assert.ok(requiredPointKeys.includes("anti_drowning.seek_help_first"));
  assert.ok(requiredPointKeys.includes("anti_drowning.parent_guardianship"));
  assert.ok(requiredPointKeys.includes("anti_drowning.seasonal_high_risk_overlay"));
});
