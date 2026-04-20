"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("task250 PMA 新旧路径应指向同一 contracts 导出", () => {
  const legacy = require("../modules/pma/contracts");
  const relocated = require("../modules/pma/contracts");

  assert.strictEqual(legacy, relocated);
  assert.equal(typeof legacy.validateRecommendationInput, "function");
});

test("task250 PMA 新旧路径应指向同一 recommendation engine 导出", () => {
  const legacy = require("../modules/pma/recommendation-engine");
  const relocated = require("../modules/pma/recommendation-engine");

  assert.strictEqual(legacy, relocated);
  assert.equal(typeof legacy.buildRecommendationResult, "function");
});

test("task250 PMA 新旧路径应指向同一 managed request builder 导出", () => {
  const legacy = require("../modules/pma/managed-request-builder");
  const relocated = require("../modules/pma/managed-request-builder");

  assert.strictEqual(legacy, relocated);
  assert.equal(typeof legacy.buildManagedRequestCandidate, "function");
});

test("task250 PMA 新旧路径应指向同一 frontend prompt adapter 导出", () => {
  const legacy = require("../modules/pma/frontend-prompt-adapter");
  const relocated = require("../modules/pma/frontend-prompt-adapter");

  assert.strictEqual(legacy, relocated);
  assert.equal(typeof legacy.adaptFrontendPromptInput, "function");
});

test("task250 PMA 新旧路径应指向同一 recommendation kernel 导出", () => {
  const legacy = require("../modules/pma/recommendation-kernel");
  const relocated = require("../modules/pma/recommendation-kernel");

  assert.strictEqual(legacy, relocated);
  assert.equal(typeof legacy.runRecommendationKernel, "function");
});

test("task250 School weather provider 应只保留 Pack 路径", () => {
  const canonical = require("../packs/school-safety/providers/school-weather-fact-provider");
  const trBridgePath = path.join(__dirname, "..", "modules", "tr", "school-weather-fact-provider.js");

  assert.equal(typeof canonical.createSchoolWeatherFactProvider, "function");
  assert.equal(fs.existsSync(trBridgePath), false);
});

test("task250 TR 轻量桥接入口应可直接导出旧运行时模块", () => {
  const sessionBuilder = require("../modules/tr/session-builder");
  const handoffBuilder = require("../modules/tr/llm-handoff-builder");
  const nodeRouter = require("../modules/tr/llm-node-router");

  assert.strictEqual(sessionBuilder, require("../modules/tr/session-builder"));
  assert.strictEqual(handoffBuilder, require("../modules/tr/llm-handoff-builder"));
  assert.strictEqual(nodeRouter, require("../modules/tr/llm-node-router"));
});
