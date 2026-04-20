"use strict";

const fs = require("node:fs");
const path = require("node:path");

const {
  compileSchoolPackRequestArtifacts
} = require("../modules/dpf/school-pack-request-artifacts");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const OUTPUT_DIR = path.join(PROJECT_ROOT, "test-results");
const JSON_OUTPUT = path.join(OUTPUT_DIR, "task-309-scene-bundle-candidate-report.json");
const MD_OUTPUT = path.join(OUTPUT_DIR, "task-309-scene-bundle-candidate-report.md");
const FORBIDDEN_LOCALITY_TERMS = ["杭州", "浙江", "钱塘江", "苕溪"];

function hasForbiddenLocalityTerms(value) {
  const text = JSON.stringify(value || {});
  return FORBIDDEN_LOCALITY_TERMS.filter((term) => text.includes(term));
}

function unique(values) {
  return Array.from(new Set((values || []).filter(Boolean)));
}

function buildReport() {
  const artifacts = compileSchoolPackRequestArtifacts();
  const oldPolicy = artifacts.compiledSceneBundlePolicy || {};
  const candidateLayers = artifacts.compiledSceneBundleCandidateLayers || {};
  const oldRuntimeThemeIds = Object.keys(oldPolicy.themeActionCatalog || {});
  const candidateRuntimeThemeIds = unique(
    (candidateLayers.candidateBundles || []).map((bundle) => bundle.runtimeThemeId)
  );
  const candidateThemeCodes = unique(
    (candidateLayers.candidateBundles || []).map((bundle) => bundle.themeCode)
  );
  const fixedLocalityLeaks = hasForbiddenLocalityTerms(candidateLayers.candidateBundles || []);
  const evidenceBodyLeakDetected = (candidateLayers.candidateBundles || []).some((bundle) => {
    const contentCandidates = bundle.contentCandidates || {};
    return Object.prototype.hasOwnProperty.call(contentCandidates, "sourceEvidenceRefs")
      || Object.prototype.hasOwnProperty.call(contentCandidates, "evidenceRefs");
  });
  const pendingThemeSelected = (candidateLayers.candidateBundles || []).some((bundle) => (
    (candidateLayers.pendingThemeCodes || []).includes(bundle.themeCode)
  ));

  return {
    task: "task_309",
    generatedAt: new Date().toISOString(),
    requestTimeSelectionEnabled: candidateLayers.requestTimeSelectionEnabled,
    candidateSelectionMode: candidateLayers.candidateSelectionMode,
    readyThemeCodes: candidateLayers.readyThemeCodes || [],
    pendingThemeCodes: candidateLayers.pendingThemeCodes || [],
    readyBundleCount: candidateLayers.readyBundleCount || 0,
    pendingBundleCount: candidateLayers.pendingBundleCount || 0,
    oldRuntimeThemeIds,
    candidateRuntimeThemeIds,
    themesWithNewCandidate: candidateRuntimeThemeIds.filter((themeId) => oldRuntimeThemeIds.includes(themeId)),
    themesOnlyInOldPolicy: oldRuntimeThemeIds.filter((themeId) => !candidateRuntimeThemeIds.includes(themeId)),
    candidateThemeCodes,
    guardrails: candidateLayers.guardrails || [],
    compileWarnings: candidateLayers.compileWarnings || [],
    fixedLocalityLeakDetected: fixedLocalityLeaks.length > 0,
    fixedLocalityLeaks,
    evidenceBodyLeakDetected,
    pendingThemeSelected,
    oldPolicyStillPresent: oldPolicy.authority?.runtimeAuthority === "compiledSceneBundlePolicy",
    candidateRuntimeGate: candidateLayers.candidateRuntimeGate || null
  };
}

function renderMarkdown(report) {
  return [
    "# task_309 Scene Bundle Candidate Report",
    "",
    "## Summary",
    "",
    `- requestTimeSelectionEnabled: ${report.requestTimeSelectionEnabled}`,
    `- candidateSelectionMode: ${report.candidateSelectionMode}`,
    `- readyBundleCount: ${report.readyBundleCount}`,
    `- pendingBundleCount: ${report.pendingBundleCount}`,
    `- oldPolicyStillPresent: ${report.oldPolicyStillPresent}`,
    "",
    "## Ready Themes",
    "",
    report.readyThemeCodes.map((themeCode) => `- ${themeCode}`).join("\n") || "- none",
    "",
    "## Pending Themes",
    "",
    report.pendingThemeCodes.map((themeCode) => `- ${themeCode}`).join("\n") || "- none",
    "",
    "## Runtime Theme Comparison",
    "",
    `- themesWithNewCandidate: ${report.themesWithNewCandidate.join(", ") || "none"}`,
    `- themesOnlyInOldPolicy: ${report.themesOnlyInOldPolicy.join(", ") || "none"}`,
    "",
    "## Guardrail Checks",
    "",
    `- fixedLocalityLeakDetected: ${report.fixedLocalityLeakDetected}`,
    `- evidenceBodyLeakDetected: ${report.evidenceBodyLeakDetected}`,
    `- pendingThemeSelected: ${report.pendingThemeSelected}`,
    "",
    "## Compile Warnings",
    "",
    report.compileWarnings.map((item) => `- ${item}`).join("\n") || "- none",
    ""
  ].join("\n");
}

function main() {
  const report = buildReport();
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  fs.writeFileSync(JSON_OUTPUT, `${JSON.stringify(report, null, 2)}\n`);
  fs.writeFileSync(MD_OUTPUT, renderMarkdown(report));
  process.stdout.write(`${JSON.stringify({
    json: JSON_OUTPUT,
    markdown: MD_OUTPUT,
    requestTimeSelectionEnabled: report.requestTimeSelectionEnabled,
    candidateSelectionMode: report.candidateSelectionMode,
    readyBundleCount: report.readyBundleCount,
    pendingBundleCount: report.pendingBundleCount,
    fixedLocalityLeakDetected: report.fixedLocalityLeakDetected,
    evidenceBodyLeakDetected: report.evidenceBodyLeakDetected,
    pendingThemeSelected: report.pendingThemeSelected
  }, null, 2)}\n`);
}

if (require.main === module) {
  main();
}

module.exports = {
  buildReport,
  renderMarkdown
};
