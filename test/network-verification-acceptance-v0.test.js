const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { loadRuleLibrary, loadFactSource } = require("../modules/tr/loaders");
const { prepareSession } = require("../modules/tr/orchestrator");
const { createSessionStore } = require("../modules/tr/session-store");
const { createTimeFactNetworkVerifier } = require("../modules/tr/time-fact-network-verifier");

const projectRoot = path.resolve(__dirname, "..");
const fixtureRoot = path.join(projectRoot, "test", "fixtures");
const exampleRoot = path.join(projectRoot, "api", "examples", "regression-network-v0");

function readFixture(name) {
  return JSON.parse(fs.readFileSync(path.join(fixtureRoot, name), "utf8"));
}

function readExample(name) {
  return JSON.parse(fs.readFileSync(path.join(exampleRoot, name), "utf8"));
}

function createDependencies(overrides = {}) {
  return {
    ruleLibrary: loadRuleLibrary(projectRoot),
    factSource: loadFactSource(projectRoot),
    timeFactSource: overrides.timeFactSource || readFixture("time-fact-network-acceptance-source.json"),
    sessionStore: overrides.sessionStore || createSessionStore(),
    timeFactNetworkVerifier: overrides.timeFactNetworkVerifier || null
  };
}

function buildTransport(bodyMap, errorByUrl = {}) {
  return async function transport({ url }) {
    if (Object.prototype.hasOwnProperty.call(errorByUrl, url)) {
      throw errorByUrl[url];
    }

    return {
      ok: true,
      status: 200,
      body: bodyMap[url] || ""
    };
  };
}

function findTimeFact(response, timeFactId) {
  const timeFact = response.timeFacts.find((item) => item.timeFactId === timeFactId);
  assert.ok(timeFact, `未找到时间事实 ${timeFactId}`);
  return timeFact;
}

function collectDynamicFacts(handoff) {
  if (!handoff) {
    return [];
  }

  return [
    ...(handoff.dynamic_checked_facts.timeFacts || []),
    ...(handoff.dynamic_checked_facts.warningFacts || []),
    ...(handoff.dynamic_checked_facts.localRiskAlerts || []),
    ...(handoff.dynamic_checked_facts.holidayFacts || [])
  ];
}

function assertTraceForTimeFacts(response, timeFactId) {
  assert.ok(
    response.traceSummary.sourceTraceRefs.some(
      (item) => item.traceType === "fact"
        && item.targetPath === "extension.factContext.timeFacts"
        && item.sourceId === timeFactId
    ),
    `traceSummary 中缺少 ${timeFactId} 的时间事实 trace`
  );
}

test("联网专项：holiday_window 命中白名单来源并成功匹配后，允许进入 handoff.dynamic_checked_facts", async () => {
  const verifier = createTimeFactNetworkVerifier({
    now: () => "2026-04-02T10:30:00+08:00",
    transport: buildTransport(readFixture("time-fact-network-acceptance-bodies.json"))
  });
  const response = (await prepareSession(
    readExample("prepare-holiday-window.json"),
    createDependencies({ timeFactNetworkVerifier: verifier })
  )).response;
  const timeFact = findTimeFact(response, "tf_accept_holiday_qingming_2026");
  const dynamicFacts = collectDynamicFacts(response.llmHandoff);

  assert.equal(timeFact.networkCheck.performed, true);
  assert.equal(timeFact.networkCheck.reasonCode, "matched_official_holiday_notice");
  assert.equal(timeFact.networkCheck.observedStatus, "active");
  assert.equal(timeFact.freshnessStatus, "verified_current");
  assert.ok(dynamicFacts.some((item) => item.factId === "tf_accept_holiday_qingming_2026"));
  assertTraceForTimeFacts(response, "tf_accept_holiday_qingming_2026");
});

test("联网专项：special_campaign_window 命中来源但时间窗口不匹配时，fact_resolver 必须裁成 stale", async () => {
  const verifier = createTimeFactNetworkVerifier({
    now: () => "2026-04-02T10:35:00+08:00",
    transport: buildTransport(readFixture("time-fact-network-acceptance-bodies.json"))
  });
  const response = (await prepareSession(
    readExample("prepare-special-campaign-window.json"),
    createDependencies({ timeFactNetworkVerifier: verifier })
  )).response;
  const timeFact = findTimeFact(response, "tf_accept_campaign_safety_day_2025");
  const dynamicFacts = collectDynamicFacts(response.llmHandoff);

  assert.equal(timeFact.networkCheck.performed, true);
  assert.equal(timeFact.networkCheck.reasonCode, "matched_official_campaign_notice");
  assert.equal(timeFact.networkCheck.observedStatus, "expired");
  assert.equal(timeFact.freshnessStatus, "stale");
  assert.ok(!dynamicFacts.some((item) => item.factId === "tf_accept_campaign_safety_day_2025"));
  assertTraceForTimeFacts(response, "tf_accept_campaign_safety_day_2025");
});

test("联网专项：warning_status 命中来源但状态冲突时，必须保留 conflicted 且不得下发", async () => {
  const verifier = createTimeFactNetworkVerifier({
    now: () => "2026-04-05T08:10:00+08:00",
    transport: buildTransport(readFixture("time-fact-network-acceptance-bodies.json"))
  });
  const response = (await prepareSession(
    readExample("prepare-warning-conflict.json"),
    createDependencies({ timeFactNetworkVerifier: verifier })
  )).response;
  const timeFact = findTimeFact(response, "tf_accept_warning_conflict_20260405");
  const dynamicFacts = collectDynamicFacts(response.llmHandoff);

  assert.equal(timeFact.networkCheck.performed, true);
  assert.equal(timeFact.networkCheck.reasonCode, "source_conflicted");
  assert.equal(timeFact.networkCheck.observedStatus, "conflicted");
  assert.equal(timeFact.freshnessStatus, "conflicted");
  assert.ok(!dynamicFacts.some((item) => item.factId === "tf_accept_warning_conflict_20260405"));
  assertTraceForTimeFacts(response, "tf_accept_warning_conflict_20260405");
});

test("联网专项：白名单外来源必须拒绝使用，并保守维持 pending_review", async () => {
  const verifier = createTimeFactNetworkVerifier({
    now: () => "2026-04-05T08:15:00+08:00",
    transport: buildTransport(readFixture("time-fact-network-acceptance-bodies.json"))
  });
  const response = (await prepareSession(
    readExample("prepare-warning-non-whitelist.json"),
    createDependencies({ timeFactNetworkVerifier: verifier })
  )).response;
  const timeFact = findTimeFact(response, "tf_accept_warning_non_whitelist_20260405");
  const dynamicFacts = collectDynamicFacts(response.llmHandoff);

  assert.equal(timeFact.networkCheck.performed, false);
  assert.equal(timeFact.networkCheck.reasonCode, "source_not_whitelisted");
  assert.equal(timeFact.networkCheck.observedStatus, "pending_review");
  assert.equal(timeFact.freshnessStatus, "pending_review");
  assert.ok(!dynamicFacts.some((item) => item.factId === "tf_accept_warning_non_whitelist_20260405"));
  assertTraceForTimeFacts(response, "tf_accept_warning_non_whitelist_20260405");
});

test("联网专项：抓取失败后必须保守降级，verified_current 之外的动态事实不得误入 handoff", async () => {
  const bodies = readFixture("time-fact-network-acceptance-bodies.json");
  const timeFactSource = readFixture("time-fact-network-acceptance-source.json");
  const verifier = createTimeFactNetworkVerifier({
    now: () => "2026-04-05T08:20:00+08:00",
    transport: buildTransport(bodies, {
      "https://www.12379.cn/mock/warning-fetch-fail.html": new Error("fetch failed")
    })
  });
  const sourceRegistryMap = new Map((timeFactSource.sourceRegistry || []).map((item) => [item.sourceId, item]));
  const rawTimeFact = timeFactSource.timeFacts.find((item) => item.timeFactId === "tf_accept_warning_fetch_fail_20260405");
  const verificationResult = await verifier.verifyTimeFact({
    timeFact: rawTimeFact,
    sourceRegistryMap,
    requestTime: "2026-04-05T09:00:00+08:00"
  });
  const response = (await prepareSession(
    readExample("prepare-warning-fetch-fail.json"),
    createDependencies({ timeFactSource, timeFactNetworkVerifier: verifier })
  )).response;
  const timeFact = findTimeFact(response, "tf_accept_warning_fetch_fail_20260405");
  const dynamicFacts = collectDynamicFacts(response.llmHandoff);

  assert.equal(verificationResult.reasonCode, "verification_skipped");
  assert.ok(Array.isArray(verificationResult.candidates));
  assert.equal(verificationResult.candidates[0].reasonCode, "network_fetch_failed");
  assert.equal(timeFact.networkCheck.performed, false);
  assert.equal(timeFact.networkCheck.reasonCode, "verification_skipped");
  assert.equal(timeFact.networkCheck.observedStatus, "pending_review");
  assert.equal(timeFact.freshnessStatus, "pending_review");
  assert.ok(!dynamicFacts.some((item) => item.factId === "tf_accept_warning_fetch_fail_20260405"));
  assertTraceForTimeFacts(response, "tf_accept_warning_fetch_fail_20260405");
});

test("联网专项：超时后必须保守降级，最终状态仍由 fact_resolver 裁决", async () => {
  const bodies = readFixture("time-fact-network-acceptance-bodies.json");
  const timeFactSource = readFixture("time-fact-network-acceptance-source.json");
  const verifier = createTimeFactNetworkVerifier({
    now: () => "2026-04-05T08:25:00+08:00",
    transport: buildTransport(bodies, {
      "https://www.12379.cn/mock/warning-timeout.html": new Error("timeout")
    })
  });
  const sourceRegistryMap = new Map((timeFactSource.sourceRegistry || []).map((item) => [item.sourceId, item]));
  const rawTimeFact = timeFactSource.timeFacts.find((item) => item.timeFactId === "tf_accept_warning_timeout_20260405");
  const verificationResult = await verifier.verifyTimeFact({
    timeFact: rawTimeFact,
    sourceRegistryMap,
    requestTime: "2026-04-05T09:00:00+08:00"
  });
  const response = (await prepareSession(
    readExample("prepare-warning-timeout.json"),
    createDependencies({ timeFactSource, timeFactNetworkVerifier: verifier })
  )).response;
  const timeFact = findTimeFact(response, "tf_accept_warning_timeout_20260405");
  const dynamicFacts = collectDynamicFacts(response.llmHandoff);

  assert.equal(verificationResult.reasonCode, "verification_skipped");
  assert.ok(Array.isArray(verificationResult.candidates));
  assert.equal(verificationResult.candidates[0].reasonCode, "network_fetch_failed");
  assert.equal(timeFact.networkCheck.performed, false);
  assert.equal(timeFact.networkCheck.reasonCode, "verification_skipped");
  assert.equal(timeFact.networkCheck.observedStatus, "pending_review");
  assert.equal(timeFact.freshnessStatus, "pending_review");
  assert.ok(!dynamicFacts.some((item) => item.factId === "tf_accept_warning_timeout_20260405"));
  assertTraceForTimeFacts(response, "tf_accept_warning_timeout_20260405");
});

test("联网专项：pending_review 只能在官方核验命中后受控推进到 verified_current", async () => {
  const verifier = {
    verifyTimeFact: async ({ timeFact }) => ({
      performed: true,
      checkedAt: "2026-04-05T08:30:00+08:00",
      sourceUrl: "https://www.12379.cn/mock/warning-promote.html",
      matched: true,
      reasonCode: "matched_official_warning_status",
      observedEffectiveFrom: "2026-04-05T08:00:00+08:00",
      observedEffectiveTo: "2026-04-05T23:59:59+08:00",
      observedStatus: timeFact.timeFactId === "tf_accept_warning_promote_20260405" ? "active" : "pending_review"
    })
  };
  const response = (await prepareSession(
    readExample("prepare-warning-promote.json"),
    createDependencies({ timeFactNetworkVerifier: verifier })
  )).response;
  const timeFact = findTimeFact(response, "tf_accept_warning_promote_20260405");
  const dynamicFacts = collectDynamicFacts(response.llmHandoff);

  assert.equal(timeFact.networkCheck.performed, true);
  assert.equal(timeFact.networkCheck.reasonCode, "matched_official_warning_status");
  assert.equal(timeFact.networkCheck.observedStatus, "active");
  assert.equal(timeFact.freshnessStatus, "verified_current");
  assert.ok(dynamicFacts.some((item) => item.factId === "tf_accept_warning_promote_20260405"));
  assertTraceForTimeFacts(response, "tf_accept_warning_promote_20260405");
});

test("联网专项：即使 verifier 给出 active，verified_current 也必须在过窗后自动降级为 stale", async () => {
  const verifier = {
    verifyTimeFact: async () => ({
      performed: true,
      checkedAt: "2026-04-05T08:35:00+08:00",
      sourceUrl: "https://www.gov.cn/mock/holiday-old.html",
      matched: true,
      reasonCode: "matched_official_holiday_notice",
      observedEffectiveFrom: "2025-04-01T00:00:00+08:00",
      observedEffectiveTo: "2025-04-03T23:59:59+08:00",
      observedStatus: "active"
    })
  };
  const response = (await prepareSession(
    readExample("prepare-holiday-auto-stale.json"),
    createDependencies({ timeFactNetworkVerifier: verifier })
  )).response;
  const timeFact = findTimeFact(response, "tf_accept_holiday_old_2025");
  const dynamicFacts = collectDynamicFacts(response.llmHandoff);

  assert.equal(timeFact.networkCheck.performed, true);
  assert.equal(timeFact.networkCheck.reasonCode, "matched_official_holiday_notice");
  assert.equal(timeFact.networkCheck.observedStatus, "active");
  assert.equal(timeFact.freshnessStatus, "stale");
  assert.ok(!dynamicFacts.some((item) => item.factId === "tf_accept_holiday_old_2025"));
  assertTraceForTimeFacts(response, "tf_accept_holiday_old_2025");
});

test("联网专项：weather_now 命中官方天气页后可被核验，但不得混写成 warning_status 或强行塞进 warningFacts", async () => {
  const verifier = createTimeFactNetworkVerifier({
    now: () => "2025-06-15T08:55:00+08:00",
    transport: buildTransport(readFixture("time-fact-network-acceptance-bodies.json"))
  });
  const response = (await prepareSession(
    readExample("prepare-weather-now.json"),
    createDependencies({ timeFactNetworkVerifier: verifier })
  )).response;
  const timeFact = findTimeFact(response, "tf_accept_weather_now_20250615");
  const dynamicFacts = collectDynamicFacts(response.llmHandoff);

  assert.equal(timeFact.networkCheck.performed, true);
  assert.equal(timeFact.networkCheck.reasonCode, "matched_official_weather_now");
  assert.equal(timeFact.networkCheck.observedStatus, "active");
  assert.equal(timeFact.freshnessStatus, "verified_current");
  assert.equal(response.llmHandoff.dynamic_checked_facts.warningFacts.length, 0);
  const weatherAlert = response.llmHandoff.dynamic_checked_facts.localRiskAlerts.find((item) => item.factId === "tf_accept_weather_now_20250615");
  assert.ok(dynamicFacts.some((item) => item.factId === "tf_accept_weather_now_20250615"));
  assert.ok(weatherAlert);
  assert.equal(weatherAlert.factType, "weather_now");
  assert.equal(weatherAlert.expressionScope, "descriptive_only");
  assert.ok(!Object.prototype.hasOwnProperty.call(weatherAlert.value, "warningLevel"));
  assert.ok(!Object.prototype.hasOwnProperty.call(weatherAlert.value, "shortText"));
  assertTraceForTimeFacts(response, "tf_accept_weather_now_20250615");
});

test("联网专项：temporary_notice 命中正式通知后可被核验，但不得自动推导成“学校已停课”", async () => {
  const verifier = createTimeFactNetworkVerifier({
    now: () => "2025-06-15T08:55:00+08:00",
    transport: buildTransport(readFixture("time-fact-network-acceptance-bodies.json"))
  });
  const response = (await prepareSession(
    readExample("prepare-temporary-notice.json"),
    createDependencies({ timeFactNetworkVerifier: verifier })
  )).response;
  const timeFact = findTimeFact(response, "tf_accept_temporary_notice_20250401");

  assert.equal(timeFact.networkCheck.performed, true);
  assert.equal(timeFact.networkCheck.reasonCode, "matched_official_temporary_notice");
  assert.equal(timeFact.networkCheck.observedStatus, "active");
  assert.equal(timeFact.freshnessStatus, "verified_current");
  const noticeAlert = response.llmHandoff.dynamic_checked_facts.localRiskAlerts.find((item) => item.factId === "tf_accept_temporary_notice_20250401");
  assert.ok(noticeAlert);
  assert.equal(noticeAlert.factType, "temporary_notice");
  assert.equal(noticeAlert.expressionScope, "existence_and_scope_only");
  assert.ok(!Object.prototype.hasOwnProperty.call(noticeAlert.value, "derivedSchoolAction"));
  assert.ok(!Object.prototype.hasOwnProperty.call(noticeAlert.value, "fullNoticeBody"));
  assert.equal(response.llmHandoff.locked_core.renderFrame.ruleRuntimeMeta.activatedFactBoundOverlays.length, 0);
  assert.ok(
    response.renderPayload.sections.some((item) => item.content.includes("不能直接写成“今天已停课”"))
  );
  assert.ok(!response.renderPayload.sections.some((item) => item.content.includes("已发布停课措施指令")));
  assert.ok(!response.renderPayload.sections.some((item) => item.content.includes("学校已停课")));
  assertTraceForTimeFacts(response, "tf_accept_temporary_notice_20250401");
});

test("联网专项：ad_hoc_incident 在关键细节未核实时必须维持 pending_review，且不得进入 handoff 强结论", async () => {
  const verifier = createTimeFactNetworkVerifier({
    now: () => "2025-06-15T08:55:00+08:00",
    transport: buildTransport(readFixture("time-fact-network-acceptance-bodies.json"))
  });
  const response = (await prepareSession(
    readExample("prepare-ad-hoc-incident.json"),
    createDependencies({ timeFactNetworkVerifier: verifier })
  )).response;
  const timeFact = findTimeFact(response, "tf_accept_ad_hoc_incident_pending_20250615");
  const dynamicFacts = collectDynamicFacts(response.llmHandoff);

  assert.equal(timeFact.networkCheck.performed, true);
  assert.equal(timeFact.networkCheck.reasonCode, "incident_sensitive_detail_unconfirmed");
  assert.equal(timeFact.networkCheck.observedStatus, "pending_review");
  assert.equal(timeFact.freshnessStatus, "pending_review");
  assert.ok(!dynamicFacts.some((item) => item.factId === "tf_accept_ad_hoc_incident_pending_20250615"));
  assert.ok(
    !response.llmHandoff.dynamic_checked_facts.localRiskAlerts.some(
      (item) => item.factId === "tf_accept_ad_hoc_incident_pending_20250615"
    )
  );
  assert.equal(response.llmHandoff.locked_core.renderFrame.ruleRuntimeMeta.activatedFactBoundOverlays.length, 0);
  assertTraceForTimeFacts(response, "tf_accept_ad_hoc_incident_pending_20250615");
});
