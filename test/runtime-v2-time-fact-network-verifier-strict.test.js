"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");

const {
  GENERIC_NETWORK_VERIFICATION_CONTRACT_SCHEMA_VERSION,
  createDynamicFactVerificationExecutor
} = require("../modules/runtime-v2/dynamic-fact-verification-executor");

function composeTerm(...parts) {
  return parts.join("");
}

test("runtime-v2 动态事实联网核验模块不再保留具体事实类型专名分支", () => {
  const source = fs.readFileSync(
    "/Users/rick/.codex/worktrees/tad-os-runtime/modules/runtime-v2/dynamic-fact-verification-executor.js",
    "utf8"
  );

  assert.doesNotMatch(source, /weather_now/);
  assert.doesNotMatch(source, /holiday_window/);
  assert.doesNotMatch(source, /special_campaign_window/);
  assert.doesNotMatch(source, /warning_status/);
  assert.doesNotMatch(source, /ad_hoc_incident/);
  assert.doesNotMatch(source, /temporary_notice/);
  assert.doesNotMatch(source, /weatherFactProvider/);
  assert.doesNotMatch(source, /analyze[A-Z]/);
  assert.doesNotMatch(source, /fallback/i);
  assert.doesNotMatch(source, new RegExp(composeTerm("lega", "cy"), "i"));
  assert.doesNotMatch(source, new RegExp(composeTerm("sha", "dow"), "i"));
});

test("runtime-v2 动态事实联网核验缺少正式通用合同时显式 unsupported", async () => {
  const verifier = createDynamicFactVerificationExecutor({
    fetchImpl: async () => {
      throw new Error("should_not_fetch");
    }
  });

  const result = await verifier.verifyDynamicFact({
    dynamicFact: {
      factType: "generic_dynamic_fact",
      sourceId: "src_generic_missing"
    },
    sourceRegistryMap: new Map([
      ["src_generic_missing", {
        sourceId: "src_generic_missing",
        url: "https://example.gov.cn/notice"
      }]
    ]),
    requestTime: "2026-05-03T08:00:00.000Z"
  });

  assert.equal(result.sourceMode, "unsupported");
  assert.equal(result.sourceState, "unsupported");
  assert.equal(result.reasonCode, "generic_network_verification_contract_missing");
  assert.equal(result.pageSourceAttempt?.attempted, false);
});

test("runtime-v2 动态事实联网核验在正式通用合同下只执行通用传输探测", async () => {
  const verifier = createDynamicFactVerificationExecutor({
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      text: async () => "<html><body>任意站点正文，与具体事实语义无关。</body></html>"
    }),
    now: () => "2026-05-03T08:00:00.000Z"
  });

  const result = await verifier.verifyDynamicFact({
    dynamicFact: {
      factType: "generic_dynamic_fact",
      sourceId: "src_generic_probe",
      networkVerification: {
        schemaVersion: GENERIC_NETWORK_VERIFICATION_CONTRACT_SCHEMA_VERSION,
        mode: "transport_probe",
        acceptedStatusCodes: [200],
        requireResponseBody: true,
        minNormalizedBodyLength: 4
      }
    },
    sourceRegistryMap: new Map([
      ["src_generic_probe", {
        sourceId: "src_generic_probe",
        url: "https://example.gov.cn/notice",
        trustedHosts: ["example.gov.cn"]
      }]
    ]),
    requestTime: "2026-05-03T08:00:00.000Z"
  });

  assert.equal(result.sourceMode, "generic_transport_probe");
  assert.equal(result.sourceState, "reachable");
  assert.equal(result.matched, true);
  assert.equal(result.reasonCode, "generic_transport_probe_satisfied");
  assert.equal(result.observedStatus, "pending_review");
  assert.equal(result.value.transportStatus, 200);
  assert.ok(result.value.normalizedBodyLength >= 4);
  assert.equal(result.pageSourceAttempt?.selected, true);
});
