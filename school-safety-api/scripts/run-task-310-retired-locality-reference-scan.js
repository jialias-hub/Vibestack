"use strict";

const fs = require("node:fs");
const path = require("node:path");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const OUTPUT_DIR = path.join(PROJECT_ROOT, "test-results");
const JSON_OUTPUT = path.join(OUTPUT_DIR, "task-310-retired-locality-reference-scan.json");
const MD_OUTPUT = path.join(OUTPUT_DIR, "task-310-retired-locality-reference-scan.md");
const SCAN_ROOTS = [
  "packs/school-safety",
  "modules/dpf",
  "modules/pma",
  "modules/tr",
  "test",
  "scripts",
  "docs"
];
const TERMS = [
  "locality",
  "regional",
  "region",
  "district",
  "cityProfile",
  "district_priority_profile",
  "district_template_delta",
  "districtPriorityProfile",
  "districtTemplateDelta",
  "cityPriorityProfile",
  "cityTemplateDelta",
  "forbiddenDistrictDownscope",
  "杭州",
  "浙江",
  "钱塘江",
  "region-pack",
  "regionBindings",
  "bounded_district_fact_bundle"
];
const LEGACY_TERMS = [
  "district_priority_profile",
  "district_template_delta",
  "districtPriorityProfile",
  "districtTemplateDelta",
  "cityPriorityProfile",
  "cityTemplateDelta",
  "forbiddenDistrictDownscope",
  "bounded_district_fact_bundle",
  "cityProfile",
  "region-pack"
];
const SKIP_DIRS = new Set([".git", "node_modules", ".next", "coverage"]);
const TEXT_EXTENSIONS = new Set([
  ".js",
  ".json",
  ".md",
  ".txt",
  ".cjs",
  ".mjs",
  ".ts"
]);

function toRelative(filePath) {
  return path.relative(PROJECT_ROOT, filePath).split(path.sep).join("/");
}

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function shouldRead(filePath) {
  return TEXT_EXTENSIONS.has(path.extname(filePath));
}

function walk(relativeRoot) {
  const absoluteRoot = path.join(PROJECT_ROOT, relativeRoot);
  if (!fs.existsSync(absoluteRoot)) {
    return [];
  }
  const results = [];
  const entries = fs.readdirSync(absoluteRoot, { withFileTypes: true });
  for (const entry of entries) {
    if (SKIP_DIRS.has(entry.name)) {
      continue;
    }
    const absolutePath = path.join(absoluteRoot, entry.name);
    if (entry.isDirectory()) {
      results.push(...walk(toRelative(absolutePath)));
      continue;
    }
    if (entry.isFile() && shouldRead(absolutePath)) {
      results.push(absolutePath);
    }
  }
  return results;
}

function classifyFile(relativePath, matchedTerms) {
  const legacyHit = matchedTerms.some((term) => LEGACY_TERMS.includes(term))
    || /packs\/school-safety\/knowledge\/(rule-library|fact-source)\/.*(city|district|province).*(pack-assets|delta|fact-bundle).*\.json$/.test(relativePath)
    || relativePath.includes("generated-region-packs-v1");

  if (relativePath === "modules/tr/dashboard-data.js") {
    return legacyHit ? "dashboard_or_history_reference" : "current_or_generic_reference";
  }
  if (relativePath === "modules/tr/district-runtime.js") {
    return legacyHit ? "retired_tr_legacy_module" : "current_or_generic_reference";
  }
  if (relativePath === "modules/tr/fact-resolver.js") {
    return legacyHit ? "retired_tr_non_authoritative_reference" : "current_or_generic_reference";
  }
  if (relativePath.startsWith("modules/dpf/factory/")) {
    return legacyHit ? "factory_or_generated_reference" : "current_or_generic_reference";
  }
  if (
    relativePath.startsWith("modules/pma/")
    || relativePath.startsWith("modules/tr/")
    || (relativePath.startsWith("modules/dpf/") && !relativePath.startsWith("modules/dpf/factory/"))
  ) {
    return legacyHit ? "runtime_still_referenced" : "current_or_generic_reference";
  }
  if (relativePath.startsWith("test/")) {
    return legacyHit ? "test_only_reference" : "current_or_generic_reference";
  }
  if (relativePath.startsWith("docs/")) {
    return legacyHit ? "docs_only_reference" : "current_or_generic_reference";
  }
  if (relativePath.startsWith("scripts/")) {
    return legacyHit ? "script_or_report_reference" : "current_or_generic_reference";
  }
  if (relativePath.startsWith("packs/school-safety/knowledge/")) {
    return legacyHit ? "retained_legacy_material" : "current_or_generic_reference";
  }
  if (relativePath.startsWith("packs/school-safety/manual-rules/retired-locality-pack-manifest.v1.json")) {
    return "retirement_manifest";
  }
  if (relativePath.startsWith("packs/school-safety/manual-rules/scene-bundle-locality-overlay.v1.json")) {
    return "new_locality_overlay_authority";
  }
  return legacyHit ? "pack_reference" : "current_or_generic_reference";
}

function scanFile(filePath) {
  const content = fs.readFileSync(filePath, "utf8");
  const relativePath = toRelative(filePath);
  const lines = content.split(/\r?\n/);
  const hits = [];

  lines.forEach((line, index) => {
    const matchedTerms = TERMS.filter((term) => line.includes(term));
    if (matchedTerms.length === 0) {
      return;
    }
    hits.push({
      file: relativePath,
      line: index + 1,
      terms: unique(matchedTerms),
      category: classifyFile(relativePath, matchedTerms),
      excerpt: line.trim().slice(0, 220)
    });
  });

  return hits;
}

function buildScanReport() {
  const allFiles = unique(SCAN_ROOTS.flatMap(walk));
  const hits = allFiles.flatMap(scanFile);
  const byCategory = hits.reduce((result, hit) => {
    result[hit.category] = (result[hit.category] || 0) + 1;
    return result;
  }, {});
  const filesByCategory = hits.reduce((result, hit) => {
    if (!result[hit.category]) {
      result[hit.category] = new Set();
    }
    result[hit.category].add(hit.file);
    return result;
  }, {});
  const runtimeStillReferencedFiles = Array.from(filesByCategory.runtime_still_referenced || []).sort();
  const retainedLegacyFiles = Array.from(filesByCategory.retained_legacy_material || []).sort();
  const testOnlyFiles = Array.from(filesByCategory.test_only_reference || []).sort();
  const docsOnlyFiles = Array.from(filesByCategory.docs_only_reference || []).sort();

  return {
    task: "task_310",
    generatedAt: new Date().toISOString(),
    scanRoots: SCAN_ROOTS,
    terms: TERMS,
    summary: {
      scannedFileCount: allFiles.length,
      hitCount: hits.length,
      byCategory,
      runtimeStillReferencedFileCount: runtimeStillReferencedFiles.length,
      retainedLegacyFileCount: retainedLegacyFiles.length,
      testOnlyFileCount: testOnlyFiles.length,
      docsOnlyFileCount: docsOnlyFiles.length,
      deletionSafeNow: false,
      deletionDecision: "do_not_delete_legacy_locality_pack_files_in_task_310",
      retirementDecision: "retain_with_trustedForRuntime_false_and_supersededBy_scene_bundle_locality_overlay"
    },
    categories: {
      runtimeStillReferencedFiles,
      retainedLegacyFiles,
      testOnlyFiles,
      docsOnlyFiles,
      dashboardOrHistoryFiles: Array.from(filesByCategory.dashboard_or_history_reference || []).sort(),
      retiredTrLegacyFiles: Array.from(filesByCategory.retired_tr_legacy_module || []).sort(),
      retiredTrNonAuthoritativeFiles: Array.from(filesByCategory.retired_tr_non_authoritative_reference || []).sort(),
      factoryOrGeneratedFiles: Array.from(filesByCategory.factory_or_generated_reference || []).sort(),
      scriptOrReportFiles: Array.from(filesByCategory.script_or_report_reference || []).sort()
    },
    authorityCheck: {
      oldLocalityPackRuntimeAuthorityEnabled: false,
      newLocalityEnhancementAuthority: "packs/school-safety/manual-rules/scene-bundle-locality-overlay.v1.json",
      candidateChainMustRemainDisabled: true
    },
    deletionGate: {
      noRuntimeReferences: runtimeStillReferencedFiles.length === 0,
      noTestDependencies: testOnlyFiles.length === 0,
      supersededByNewOverlay: true,
      testsRequiredBeforeDeletion: true,
      result: "blocked_for_deletion_but_retired_from_dpf_runtime_authority"
    },
    hits: hits.slice(0, 1000)
  };
}

function renderMarkdown(report) {
  const lines = [
    "# task_310 旧属地包引用扫描报告",
    "",
    "## 结论",
    "",
    `- 扫描文件数：${report.summary.scannedFileCount}`,
    `- 命中行数：${report.summary.hitCount}`,
    `- 运行时仍有旧属地引用文件数：${report.summary.runtimeStillReferencedFileCount}`,
    `- 保留旧属地资料文件数：${report.summary.retainedLegacyFileCount}`,
    `- 删除判断：${report.summary.deletionDecision}`,
    `- 退役判断：${report.summary.retirementDecision}`,
    "",
    "## 权威来源",
    "",
    `- 旧属地包运行时权威：${report.authorityCheck.oldLocalityPackRuntimeAuthorityEnabled}`,
    `- 新属地增强方向：${report.authorityCheck.newLocalityEnhancementAuthority}`,
    `- 候选链保持关闭：${report.authorityCheck.candidateChainMustRemainDisabled}`,
    "",
    "## 删除闸门",
    "",
    `- 无运行时引用：${report.deletionGate.noRuntimeReferences}`,
    `- 无测试依赖：${report.deletionGate.noTestDependencies}`,
    `- 已由新 overlay 承接：${report.deletionGate.supersededByNewOverlay}`,
    `- 结果：${report.deletionGate.result}`,
    "",
    "## 分类统计",
    "",
    ...Object.entries(report.summary.byCategory)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([category, count]) => `- ${category}: ${count}`),
    "",
    "## TR 非权威残余引用",
    "",
    ...(report.categories.dashboardOrHistoryFiles.length > 0
      ? report.categories.dashboardOrHistoryFiles.map((file) => `- 看板/历史展示：${file}`)
      : []),
    ...(report.categories.retiredTrLegacyFiles.length > 0
      ? report.categories.retiredTrLegacyFiles.map((file) => `- 退役兼容模块：${file}`)
      : []),
    ...(report.categories.retiredTrNonAuthoritativeFiles.length > 0
      ? report.categories.retiredTrNonAuthoritativeFiles.map((file) => `- 非权威诊断引用：${file}`)
      : []),
    ...(report.categories.dashboardOrHistoryFiles.length === 0
      && report.categories.retiredTrLegacyFiles.length === 0
      && report.categories.retiredTrNonAuthoritativeFiles.length === 0
      ? ["- 无"]
      : []),
    "",
    "## 运行时仍引用文件",
    "",
    ...(report.categories.runtimeStillReferencedFiles.length > 0
      ? report.categories.runtimeStillReferencedFiles.map((file) => `- ${file}`)
      : ["- 无"]),
    "",
    "## 保留旧资料文件",
    "",
    ...(report.categories.retainedLegacyFiles.length > 0
      ? report.categories.retainedLegacyFiles.slice(0, 80).map((file) => `- ${file}`)
      : ["- 无"])
  ];

  return `${lines.join("\n")}\n`;
}

function main() {
  const report = buildScanReport();
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  fs.writeFileSync(JSON_OUTPUT, `${JSON.stringify(report, null, 2)}\n`);
  fs.writeFileSync(MD_OUTPUT, renderMarkdown(report));
  process.stdout.write(`${JSON.stringify({
    json: JSON_OUTPUT,
    markdown: MD_OUTPUT,
    runtimeStillReferencedFileCount: report.summary.runtimeStillReferencedFileCount,
    retainedLegacyFileCount: report.summary.retainedLegacyFileCount,
    deletionDecision: report.summary.deletionDecision,
    retirementDecision: report.summary.retirementDecision
  }, null, 2)}\n`);
}

if (require.main === module) {
  main();
}

module.exports = {
  buildScanReport,
  renderMarkdown
};
