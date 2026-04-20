"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  loadRuleLibrary,
  loadFactSource,
  loadTimeFactSource,
  loadDynamicFactPack
} = require("../../modules/tr/loaders");
const { createSessionStore } = require("../../modules/tr/session-store");
const { createDynamicFactDetector } = require("../../modules/tr/dynamic-fact-detector");

const projectRoot = path.resolve(__dirname, "../..");

function createBaseDependencies(extra = {}) {
  return {
    ruleLibrary: loadRuleLibrary(projectRoot, {
      extraFileNames: ["school-safety-1530-pack-rules-v1-sample.json"]
    }),
    factSource: loadFactSource(projectRoot),
    timeFactSource: loadTimeFactSource(projectRoot),
    dynamicFactPack: loadDynamicFactPack(projectRoot),
    dynamicFactDetector: createDynamicFactDetector(),
    sessionStore: createSessionStore(),
    timeFactNetworkVerifier: null,
    ...extra
  };
}

function readExample(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(projectRoot, relativePath), "utf8"));
}

function joinRenderedContent(response) {
  return (response.renderPayload?.sections || []).map((section) => section.content).join("\n");
}

function assertRetiredLocalityRuntime(result, forbiddenTerms = []) {
  const content = joinRenderedContent(result.response);
  const legacyStatus = result.debug.extension.policyContext.legacyLocalityRuntimeStatus;
  const cityFactContext = result.debug.contracts.factBindingOutput.cityFactContext;
  const districtFactContext = result.debug.contracts.factBindingOutput.districtFactContext;

  assert.equal(result.response.status, "ready");
  assert.equal(result.debug.extension.policyContext.cityContext, null);
  assert.equal(result.debug.extension.policyContext.districtContext, null);
  assert.equal(legacyStatus.trustedForRuntime, false);
  assert.equal(legacyStatus.participatesInGeneration, false);
  assert.equal(cityFactContext.active, false);
  assert.equal(cityFactContext.trustedForRuntime, false);
  assert.equal(cityFactContext.participatesInGeneration, false);
  assert.equal(districtFactContext.active, false);
  assert.equal(districtFactContext.trustedForRuntime, false);
  assert.equal(districtFactContext.participatesInGeneration, false);

  for (const term of forbiddenTerms) {
    assert.equal(content.includes(term), false, `${term} 不应由旧属地包补写进正文`);
  }
}

module.exports = {
  projectRoot,
  createBaseDependencies,
  readExample,
  joinRenderedContent,
  assertRetiredLocalityRuntime
};
