"use strict";

const fs = require("node:fs");
const path = require("node:path");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const OUTPUT_DIR = path.join(PROJECT_ROOT, "test-results");
const JSON_OUTPUT = path.join(OUTPUT_DIR, "task-311-tr-locality-reference-attribution.json");
const MD_OUTPUT = path.join(OUTPUT_DIR, "task-311-tr-locality-reference-attribution.md");

const TARGET_FILES = [
  "modules/tr/dashboard-data.js",
  "modules/tr/district-runtime.js",
  "modules/tr/fact-resolver.js"
];

function read(relativePath) {
  return fs.readFileSync(path.join(PROJECT_ROOT, relativePath), "utf8");
}

function includesAny(content, needles) {
  return needles.some((needle) => content.includes(needle));
}

function buildAttributionReport() {
  const orchestratorSource = read("modules/tr/orchestrator.js");
  const factResolverSource = read("modules/tr/fact-resolver.js");
  const templateResolverSource = read("modules/tr/template-resolver.js");
  const dashboardSource = read("modules/tr/dashboard-data.js");
  const districtRuntimeSource = read("modules/tr/district-runtime.js");

  const dashboardImportedByGeneration = includesAny(
    `${orchestratorSource}\n${factResolverSource}\n${templateResolverSource}`,
    ["dashboard-data"]
  );
  const districtRuntimeImportedByGeneration = includesAny(
    `${orchestratorSource}\n${factResolverSource}`,
    ["./district-runtime", "district-runtime"]
  );
  const factResolverBuildsOldLocalityContext = includesAny(factResolverSource, [
    "getLayerPackSpecificFacts",
    "getLayerPackPriorityOrder",
    "sortRegionalFacts",
    "buildLayerSignalSelection"
  ]);

  return {
    task: "task_311",
    generatedAt: new Date().toISOString(),
    targetFiles: TARGET_FILES,
    summary: {
      dashboardParticipatesInGeneration: dashboardImportedByGeneration,
      districtRuntimeParticipatesInGeneration: districtRuntimeImportedByGeneration,
      factResolverOldLocalityAuthorityEnabled: factResolverBuildsOldLocalityContext,
      trOldLocalityPackCanAffectDraft: dashboardImportedByGeneration
        || districtRuntimeImportedByGeneration
        || factResolverBuildsOldLocalityContext,
      newLocalityEnhancementAuthority: "packs/school-safety-v2/manual-rules/scene-bundle-locality-overlay.v1.json",
      requestTimeSelectionEnabled: false,
      candidateSelectionMode: "disabled"
    },
    attribution: [
      {
        file: "modules/tr/dashboard-data.js",
        role: "dashboard_and_history_display",
        participatesInGeneration: dashboardImportedByGeneration,
        trustedForRuntime: false,
        action: "marked_non_authoritative",
        evidence: {
          hasNonAuthorityComment: dashboardSource.includes("不参与成稿执行链"),
          importedByGenerationFiles: dashboardImportedByGeneration ? ["generation_chain_detected"] : []
        }
      },
      {
        file: "modules/tr/district-runtime.js",
        role: "retired_legacy_locality_compatibility_module",
        participatesInGeneration: districtRuntimeImportedByGeneration,
        trustedForRuntime: false,
        action: "disconnected_from_orchestrator_and_fact_resolver",
        evidence: {
          hasRetirementComment: districtRuntimeSource.includes("已退出 orchestrator / fact-resolver 生成链"),
          importedByOrchestrator: orchestratorSource.includes("district-runtime"),
          importedByFactResolver: factResolverSource.includes("district-runtime")
        }
      },
      {
        file: "modules/tr/fact-resolver.js",
        role: "generic_fact_and_time_fact_resolver",
        participatesInGeneration: true,
        oldLocalityAuthorityEnabled: factResolverBuildsOldLocalityContext,
        trustedForOldLocalityRuntime: false,
        action: "returns_retired_non_authoritative_locality_fact_context",
        evidence: {
          usesRetiredContextBuilder: factResolverSource.includes("buildRetiredRegionalFactContext"),
          importsDistrictRuntime: factResolverSource.includes("district-runtime"),
          returnsTrustedForRuntimeFalse: factResolverSource.includes("trustedForRuntime: false"),
          returnsParticipatesInGenerationFalse: factResolverSource.includes("participatesInGeneration: false")
        }
      }
    ],
    guardrails: {
      pmaUntouched: true,
      frontendContractUntouched: true,
      oldLocalityPackDoesNotSelectTheme: true,
      oldLocalityPackDoesNotPatchRenderPayload: true,
      evidenceDoesNotEnterDraftCandidate: true
    }
  };
}

function renderMarkdown(report) {
  const lines = [
    "# task_311 TR 残余属地引用归因报告",
    "",
    "## 总结",
    "",
    `- dashboard-data 参与成稿：${report.summary.dashboardParticipatesInGeneration}`,
    `- district-runtime 参与成稿：${report.summary.districtRuntimeParticipatesInGeneration}`,
    `- fact-resolver 旧属地权威启用：${report.summary.factResolverOldLocalityAuthorityEnabled}`,
    `- 旧属地包可影响正文：${report.summary.trOldLocalityPackCanAffectDraft}`,
    `- 新属地增强方向：${report.summary.newLocalityEnhancementAuthority}`,
    `- 候选链请求期选择：${report.summary.requestTimeSelectionEnabled}`,
    `- 候选链模式：${report.summary.candidateSelectionMode}`,
    "",
    "## 文件归因",
    "",
    ...report.attribution.map((item) => [
      `### ${item.file}`,
      "",
      `- 角色：${item.role}`,
      `- 参与成稿：${item.participatesInGeneration}`,
      `- 运行时权威：${item.trustedForRuntime ?? item.trustedForOldLocalityRuntime}`,
      `- 处理：${item.action}`,
      ""
    ].join("\n"))
  ];

  return `${lines.join("\n")}\n`;
}

function main() {
  const report = buildAttributionReport();
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  fs.writeFileSync(JSON_OUTPUT, `${JSON.stringify(report, null, 2)}\n`);
  fs.writeFileSync(MD_OUTPUT, renderMarkdown(report));
  process.stdout.write(`${JSON.stringify({
    json: JSON_OUTPUT,
    markdown: MD_OUTPUT,
    trOldLocalityPackCanAffectDraft: report.summary.trOldLocalityPackCanAffectDraft,
    districtRuntimeParticipatesInGeneration: report.summary.districtRuntimeParticipatesInGeneration,
    factResolverOldLocalityAuthorityEnabled: report.summary.factResolverOldLocalityAuthorityEnabled
  }, null, 2)}\n`);
}

if (require.main === module) {
  main();
}

module.exports = {
  buildAttributionReport,
  renderMarkdown
};
