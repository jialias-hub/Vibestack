"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const {
  loadSchoolRequestStrategySources,
  getSchoolRulePackReceptionLayerPolicy,
  getSchoolRuntimeThemeNormalizationPolicy,
  getSchoolReceptionLayerSummary
} = require("../packs/school-safety/request-strategies");
const {
  compileSchoolPackRequestArtifacts
} = require("../modules/dpf/school-pack-request-artifacts");

test("task307 接收层只应读取规范化材料，不应包含显型属地固定字段", () => {
  const receptionLayer = getSchoolRulePackReceptionLayerPolicy();
  const sanitized = {
    ...receptionLayer,
    forbiddenRuntimeAssumptions: [],
    conflictNotes: []
  };
  const serialized = JSON.stringify(sanitized);

  assert.equal(receptionLayer.trustedForRuntime, false);
  assert.equal(
    receptionLayer.uniqueReferenceEntry,
    "/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/source-materials/1530/README.md"
  );
  assert.ok(Array.isArray(receptionLayer.sourcePaths));
  assert.ok(receptionLayer.sourcePaths.length > 0);
  assert.ok(receptionLayer.sourcePaths.every((item) => item.includes("normalized")));
  assert.ok(Array.isArray(receptionLayer.sourceMaterialRefs));
  assert.ok(receptionLayer.sourceMaterialRefs.every((item) => item.includes("v1.1-normalized") || item.includes("v1.2-normalized")));
  assert.ok(receptionLayer.sourceMaterialRefs.every((item) => !item.includes("/Users/rick/Desktop/")));
  assert.ok(Array.isArray(receptionLayer.traceOnlySourcePaths));
  assert.ok(receptionLayer.traceOnlySourcePaths.some((item) => item.endsWith("/v1.1/")));
  assert.ok(receptionLayer.traceOnlySourcePaths.some((item) => item.endsWith("/v1.2-raw/")));
  assert.ok(receptionLayer.forbiddenRuntimeAssumptions.some((item) => item.includes("杭州") && item.includes("固定运行时字段")));
  assert.ok(receptionLayer.referenceOnlyFields.includes("referenceExample"));
  assert.ok(receptionLayer.referenceOnlyFields.includes("teacherLeadPoints"));
  assert.ok(receptionLayer.referenceOnlyFields.includes("sourceEvidenceRefs"));
  assert.equal(Object.prototype.hasOwnProperty.call(receptionLayer, "example"), false);
  assert.equal(serialized.includes("杭州"), false);
  assert.equal(serialized.includes("浙江"), false);
  assert.equal(serialized.includes("钱塘江"), false);
  assert.equal(serialized.includes("苕溪"), false);
});

test("task307 接收层必须显式标注豆包字段语义边界", () => {
  const receptionLayer = getSchoolRulePackReceptionLayerPolicy();
  const annotations = new Map(
    (receptionLayer.fieldSemanticAnnotations || []).map((item) => [item.fieldName, item])
  );

  assert.equal(annotations.get("packKinds").forbiddenRuntimeUsage, "must_not_auto_rewrite_frontend_packkind");
  assert.equal(annotations.get("deliveryModes").forbiddenRuntimeUsage, "must_not_allow_request_time_free_switch");
  assert.equal(annotations.get("gradeBands").forbiddenRuntimeUsage, "must_not_override_frontend_grade_mapping");
  assert.equal(
    annotations.get("applicableDateRoles").forbiddenRuntimeUsage,
    "must_not_auto_rewrite_packkind_or_themeCategory"
  );
  assert.equal(annotations.get("applicableWeatherRoles").forbiddenRuntimeUsage, "must_not_switch_theme_directly");
  assert.equal(annotations.get("applicableLocalityRoles").forbiddenRuntimeUsage, "must_not_bind_fixed_city_names");
  assert.equal(annotations.get("actionPoints").forbiddenRuntimeUsage, "must_not_become_fixed_generation_copy");
  assert.equal(
    annotations.get("parentResponsibilityPoints").forbiddenRuntimeUsage,
    "must_not_become_fixed_parent_copy"
  );
  assert.equal(
    annotations.get("teacherLeadPoints").forbiddenRuntimeUsage,
    "must_not_become_fixed_teacher_copy"
  );
  assert.equal(
    annotations.get("sourceEvidenceRefs").forbiddenRuntimeUsage,
    "must_not_become_runtime_fact_source"
  );
});

test("task307 主题映射应显式标出 pending 与冲突项", () => {
  const themeMap = getSchoolRuntimeThemeNormalizationPolicy();
  const byCode = new Map(themeMap.themeMappings.map((item) => [item.themeCode, item]));

  assert.equal(themeMap.mappingStatus, "normalized_reception_only");
  assert.equal(byCode.get("T01").runtimeThemeId, "traffic_safety");
  assert.equal(byCode.get("T02").runtimeThemeId, "fire_emergency_safety");
  assert.equal(byCode.get("T03").runtimeThemeId, "anti_drowning");
  assert.equal(byCode.get("T04").runtimeThemeId, "anti_bullying");
  assert.equal(byCode.get("T05").runtimeThemeId, "food_safety");
  assert.equal(byCode.get("T06").runtimeThemeId, null);
  assert.equal(byCode.get("T07").runtimeThemeId, null);
  assert.equal(byCode.get("T08").runtimeThemeId, null);
  assert.equal(byCode.get("T09").runtimeThemeId, null);
  assert.ok(byCode.get("T06").status.startsWith("pending"));
  assert.ok(byCode.get("T07").status.startsWith("pending"));
  assert.ok(byCode.get("T08").status.startsWith("pending"));
  assert.ok(byCode.get("T09").status.startsWith("pending"));
  assert.ok(themeMap.summary.pendingThemeCodes.includes("T06"));
  assert.ok(themeMap.summary.pendingThemeCodes.includes("T07"));
  assert.ok(themeMap.summary.pendingThemeCodes.includes("T08"));
  assert.ok(themeMap.summary.pendingThemeCodes.includes("T09"));
  assert.deepEqual(byCode.get("T06").candidateRuntimeThemeIds, ["network_security", "network_safety"]);
  assert.deepEqual(byCode.get("T07").candidateRuntimeThemeIds, ["extreme_weather_general_safety"]);
  assert.equal(byCode.get("T02").runtimeAuthoritySource, "school-safety-scenario-registry-v1");
  assert.equal(byCode.get("T03").runtimeAuthoritySource, "school-safety-scenario-registry-v1");
  assert.equal(byCode.get("T04").runtimeAuthoritySource, "school-safety-scenario-registry-v1");
});

test("task307 request-strategies 应暴露接收层，但不改变 task306 单一编译工件路径", () => {
  const strategies = loadSchoolRequestStrategySources();
  const artifacts = compileSchoolPackRequestArtifacts();

  assert.ok(strategies.receptionLayer);
  assert.ok(strategies.runtimeThemeNormalization);
  assert.ok(strategies.receptionLayerSummary);
  assert.equal(strategies.receptionLayer.trustedForRuntime, false);
  assert.equal(artifacts.compiledSceneBundlePolicy.authority.runtimeAuthority, "compiledSceneBundlePolicy");
  assert.equal(artifacts.compiledSceneBundlePolicy.fieldAuthorities.draftCheckTargets, "compiledDraftCheckPolicyMatrix");
  assert.equal(strategies.receptionLayerSummary.trustedForRuntime, false);
});
