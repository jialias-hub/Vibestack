const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { loadRuleLibrary, loadFactSource, loadTimeFactSource, loadDynamicFactPack } = require("../modules/tr/loaders");
const { prepareSession } = require("../modules/tr/orchestrator");
const { createSessionStore } = require("../modules/tr/session-store");
const { createTimeFactNetworkVerifier } = require("../modules/tr/time-fact-network-verifier");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");

const projectRoot = path.resolve(__dirname, "..");
const fixtureRoot = path.join(projectRoot, "test", "fixtures");

function readFixture(name) {
  return JSON.parse(fs.readFileSync(path.join(fixtureRoot, name), "utf8"));
}

function createDependencies(overrides = {}) {
  return {
    ruleLibrary: loadRuleLibrary(projectRoot),
    factSource: loadFactSource(projectRoot),
    timeFactSource: overrides.timeFactSource || loadTimeFactSource(projectRoot),
    dynamicFactPack: overrides.dynamicFactPack || loadDynamicFactPack(projectRoot),
    dynamicFactDetector: overrides.dynamicFactDetector || createDynamicFactDetector(),
    sessionStore: overrides.sessionStore || createSessionStore(),
    timeFactNetworkVerifier: overrides.timeFactNetworkVerifier
  };
}

test("time_fact_network_verifier_v0 应对白名单 holiday_window 返回结构化命中结果", async () => {
  const timeFactSource = loadTimeFactSource(projectRoot);
  const timeFact = timeFactSource.timeFacts.find((item) => item.factType === "holiday_window");
  const bodyFixtures = readFixture("time-fact-network-verifier-bodies.json");
  const verifier = createTimeFactNetworkVerifier({
    now: () => "2026-04-02T10:30:00+08:00",
    transport: async ({ url }) => ({
      ok: true,
      status: 200,
      body: bodyFixtures[url]
    })
  });
  const sourceRegistryMap = new Map((timeFactSource.sourceRegistry || []).map((item) => [item.sourceId, item]));

  const result = await verifier.verifyTimeFact({
    timeFact,
    sourceRegistryMap,
    requestTime: "2026-04-05T09:00:00+08:00"
  });

  assert.equal(result.performed, true);
  assert.equal(result.matched, true);
  assert.equal(result.reasonCode, "matched_official_holiday_notice");
  assert.equal(result.observedStatus, "active");
  assert.equal(result.sourceUrl, "https://www.gov.cn/gongbao/2025/issue_12406/202511/content_7048922.html");
  assert.equal(result.observedEffectiveFrom, timeFact.effectiveFrom);
  assert.equal(result.observedEffectiveTo, timeFact.effectiveTo);
});

test("time_fact_network_verifier_v0 应对白名单 special_campaign_window 在缺边界时返回 pending_review", async () => {
  const timeFactSource = loadTimeFactSource(projectRoot);
  const timeFact = timeFactSource.timeFacts.find((item) => item.timeFactId === "tf_hangzhou_safety_day_window_2025");
  const bodyFixtures = readFixture("time-fact-network-verifier-bodies.json");
  const verifier = createTimeFactNetworkVerifier({
    now: () => "2026-04-02T10:35:00+08:00",
    transport: async ({ url }) => ({
      ok: true,
      status: 200,
      body: bodyFixtures[url]
    })
  });
  const sourceRegistryMap = new Map((timeFactSource.sourceRegistry || []).map((item) => [item.sourceId, item]));

  const result = await verifier.verifyTimeFact({
    timeFact,
    sourceRegistryMap,
    requestTime: "2026-04-05T09:00:00+08:00"
  });

  assert.equal(result.performed, true);
  assert.equal(result.matched, true);
  assert.equal(result.reasonCode, "official_page_missing_window_detail");
  assert.equal(result.observedStatus, "pending_review");
});

test("time_fact_network_verifier_v0 应对白名单 warning_status 返回当前有效状态", async () => {
  const timeFactSource = loadTimeFactSource(projectRoot);
  const timeFact = timeFactSource.timeFacts.find((item) => item.timeFactId === "tf_zj_hz_yh_heavy_rain_candidate_20260405");
  const bodyFixtures = readFixture("time-fact-network-verifier-bodies.json");
  const verifier = createTimeFactNetworkVerifier({
    now: () => "2026-04-05T08:10:00+08:00",
    transport: async ({ url }) => ({
      ok: true,
      status: 200,
      body: bodyFixtures[url]
    })
  });
  const sourceRegistryMap = new Map((timeFactSource.sourceRegistry || []).map((item) => [item.sourceId, item]));

  const result = await verifier.verifyTimeFact({
    timeFact,
    sourceRegistryMap,
    requestTime: "2026-04-05T09:00:00+08:00"
  });

  assert.equal(result.performed, true);
  assert.equal(result.matched, true);
  assert.equal(result.reasonCode, "matched_official_warning_status");
  assert.equal(result.observedStatus, "active");
});

test("time_fact_network_verifier_v0 应对白名单 weather_now 返回当前有效状态，且不混写成 warning_status", async () => {
  const dynamicFactPack = loadDynamicFactPack(projectRoot);
  const timeFact = dynamicFactPack.timeFacts.find((item) => item.timeFactId === "tf_yuhang_weather_now_20250615");
  const bodyFixtures = readFixture("time-fact-network-verifier-bodies.json");
  const verifier = createTimeFactNetworkVerifier({
    now: () => "2025-06-15T08:55:00+08:00",
    transport: async ({ url }) => ({
      ok: true,
      status: 200,
      body: bodyFixtures[url]
    })
  });
  const sourceRegistryMap = new Map((dynamicFactPack.sourceRegistry || []).map((item) => [item.sourceId, item]));

  const result = await verifier.verifyTimeFact({
    timeFact,
    sourceRegistryMap,
    requestTime: "2025-06-15T09:00:00+08:00"
  });

  assert.equal(result.performed, true);
  assert.equal(result.matched, true);
  assert.equal(result.reasonCode, "matched_official_weather_now");
  assert.equal(result.observedStatus, "active");
  assert.equal(result.sourceUrl, "https://www.yuhang.gov.cn/art/2025/6/15/art_1532135_59126877.html");
});

test("time_fact_network_verifier_v0 应对白名单 temporary_notice 返回正式通知命中结果，而不是把指导意见当成已停课结论", async () => {
  const dynamicFactPack = loadDynamicFactPack(projectRoot);
  const timeFact = dynamicFactPack.timeFacts.find((item) => item.timeFactId === "tf_hangzhou_temporary_notice_schedule_adjustment_20250401");
  const bodyFixtures = readFixture("time-fact-network-verifier-bodies.json");
  const verifier = createTimeFactNetworkVerifier({
    now: () => "2025-06-15T08:55:00+08:00",
    transport: async ({ url }) => ({
      ok: true,
      status: 200,
      body: bodyFixtures[url]
    })
  });
  const sourceRegistryMap = new Map((dynamicFactPack.sourceRegistry || []).map((item) => [item.sourceId, item]));

  const result = await verifier.verifyTimeFact({
    timeFact,
    sourceRegistryMap,
    requestTime: "2025-06-15T09:00:00+08:00"
  });

  assert.equal(result.performed, true);
  assert.equal(result.matched, true);
  assert.equal(result.reasonCode, "matched_official_temporary_notice");
  assert.equal(result.observedStatus, "active");
  assert.equal(result.sourceUrl, "https://edu.hangzhou.gov.cn/art/2025/4/1/art_1228921851_58945436.html");
  assert.ok(result.candidates.some((item) => item.reasonCode === "guidance_only_not_executable_notice"));
});

test("time_fact_network_verifier_v0 应对白名单 ad_hoc_incident 返回结构化通报结果", async () => {
  const bodyFixtures = readFixture("time-fact-network-verifier-bodies.json");
  const verifier = createTimeFactNetworkVerifier({
    now: () => "2025-06-15T08:55:00+08:00",
    transport: async ({ url }) => ({
      ok: true,
      status: 200,
      body: bodyFixtures[url]
    })
  });
  const sourceRegistryMap = new Map([[
    "src_mem_incident_confirmed",
    {
      sourceId: "src_mem_incident_confirmed",
      sourceLevel: "L2_PRIMARY_OPERATIONAL",
      publisher: "中华人民共和国应急管理部",
      title: "涉水道路情况通报",
      url: "https://www.mem.gov.cn/mock/incident-waterlogging-confirmed.html"
    }
  ]]);
  const timeFact = {
    timeFactId: "tf_mem_incident_confirmed",
    factType: "ad_hoc_incident",
    sourceId: "src_mem_incident_confirmed",
    sourceRefs: ["src_mem_incident_confirmed"],
    value: {
      label: "余杭涉水道路情况通报",
      incidentType: "road_waterlogging",
      shortText: "已出现官方通报的涉水道路中断事件。"
    },
    candidateKeywords: ["情况通报", "道路积水", "余杭"],
    effectiveFrom: "2025-06-15T08:40:00+08:00",
    effectiveTo: null
  };

  const result = await verifier.verifyTimeFact({
    timeFact,
    sourceRegistryMap,
    requestTime: "2025-06-15T09:00:00+08:00"
  });

  assert.equal(result.performed, true);
  assert.equal(result.matched, true);
  assert.equal(result.reasonCode, "matched_official_ad_hoc_incident");
  assert.equal(result.observedStatus, "active");
  assert.equal(result.sourceUrl, "https://www.mem.gov.cn/mock/incident-waterlogging-confirmed.html");
});

test("fact_resolver 在联网核验命中时应推进 pending_review 到 verified_current，但仍由自身裁决", async () => {
  const timeFactSource = readFixture("time-fact-source-v1-warning-regression.json");
  const verifier = {
    verifyTimeFact: async ({ timeFact }) => ({
      performed: true,
      checkedAt: "2026-04-05T08:30:00+08:00",
      sourceUrl: "https://example.invalid/verified",
      matched: true,
      reasonCode: "matched_official_warning_status",
      observedEffectiveFrom: timeFact.effectiveFrom,
      observedEffectiveTo: timeFact.effectiveTo,
      observedStatus: timeFact.timeFactId === "tf_fixture_thunder_pending_20260405" ? "active" : timeFact.freshnessStatus
    })
  };
  const dependencies = createDependencies({
    timeFactSource,
    timeFactNetworkVerifier: verifier
  });
  const request = JSON.parse(fs.readFileSync(path.join(projectRoot, "api", "examples", "prepare-v1-warning-status.json"), "utf8"));
  request.timeContext.warningTags = ["thunder_candidate"];

  const result = await prepareSession(request, dependencies);
  const thunderFact = result.response.timeFacts.find((item) => item.timeFactId === "tf_fixture_thunder_pending_20260405");

  assert.ok(thunderFact);
  assert.equal(thunderFact.networkCheck.performed, true);
  assert.equal(thunderFact.networkCheck.reasonCode, "matched_official_warning_status");
  assert.equal(thunderFact.freshnessStatus, "verified_current");
  assert.equal(result.response.llmHandoff.dynamic_checked_facts.warningFacts.length, 1);
});

test("fact_resolver 在联网抓取失败时必须保守降级，不能伪造已核验", async () => {
  const timeFactSource = readFixture("time-fact-source-v1-warning-regression.json");
  const verifier = {
    verifyTimeFact: async ({ timeFact }) => ({
      performed: false,
      checkedAt: "2026-04-05T08:40:00+08:00",
      sourceUrl: "https://example.invalid/verified",
      matched: false,
      reasonCode: "network_fetch_failed",
      observedEffectiveFrom: null,
      observedEffectiveTo: null,
      observedStatus: "pending_review"
    })
  };
  const dependencies = createDependencies({
    timeFactSource,
    timeFactNetworkVerifier: verifier
  });
  const request = JSON.parse(fs.readFileSync(path.join(projectRoot, "api", "examples", "prepare-v1-warning-status.json"), "utf8"));
  request.timeContext.warningTags = ["heavy_rain_candidate"];

  const result = await prepareSession(request, dependencies);
  const heavyRainFact = result.response.timeFacts.find((item) => item.timeFactId === "tf_fixture_heavy_rain_verified_20260405");

  assert.ok(heavyRainFact);
  assert.equal(heavyRainFact.networkCheck.performed, false);
  assert.equal(heavyRainFact.networkCheck.reasonCode, "network_fetch_failed");
  assert.equal(heavyRainFact.freshnessStatus, "pending_review");
  assert.equal(result.response.llmHandoff.dynamic_checked_facts.warningFacts.length, 0);
});
