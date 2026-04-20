const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { loadRuleLibrary, loadFactSource, loadTimeFactSource, loadDynamicFactPack } = require("../modules/tr/loaders");
const { prepareSession } = require("../modules/tr/orchestrator");
const { runDraftCheck } = require("../modules/tr/draft-checker");
const { createSessionStore } = require("../modules/tr/session-store");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");
const { createTimeFactNetworkVerifier } = require("../modules/tr/time-fact-network-verifier");
const { buildDynamicFactRefs, collectDynamicFactTexts } = require("../modules/tr/dynamic-checked-facts");

const projectRoot = path.resolve(__dirname, "..");
const fixtureRoot = path.join(projectRoot, "test", "fixtures");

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

function readExample(name) {
  return JSON.parse(fs.readFileSync(path.join(projectRoot, "api", "examples", name), "utf8"));
}

function readFixture(name) {
  return JSON.parse(fs.readFileSync(path.join(fixtureRoot, name), "utf8"));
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

function buildDraftCheckPayload(prepareResponse, submittedDraft) {
  const handoff = prepareResponse.llmHandoff;
  return {
    schemaVersion: "school_safety_draft_check_contract_v0",
    request_meta: {
      requestId: handoff.request_meta.requestId,
      sessionId: handoff.request_meta.sessionId,
      traceId: handoff.request_meta.traceId,
      draftId: "draft_test_001",
      handoffId: prepareResponse.llmHandoffId,
      draftProducer: "business_llm"
    },
    locked_core_snapshot: {
      requiredPointIds: handoff.locked_core.requiredPoints.map((item) => item.pointId),
      fixedFactIds: handoff.locked_core.fixedFacts.map((item) => item.factId),
      prohibitedClaimIds: handoff.locked_core.prohibitedClaims.map((item) => item.claimId),
      immutableSegmentIds: handoff.locked_core.immutableSegments.map((item) => item.segmentId),
      renderFrameId: handoff.locked_core.renderFrame.frameId
    },
    dynamic_fact_refs: buildDynamicFactRefs(handoff.dynamic_checked_facts),
    submitted_draft: submittedDraft,
    check_options: {
      checkRequiredPoints: true,
      checkFixedFacts: true,
      checkProhibitedClaims: true,
      checkImmutableSegments: true,
      checkDynamicFacts: true,
      checkWordLimit: true
    }
  };
}

function buildPassingDraft(prepareResponse) {
  const handoff = prepareResponse.llmHandoff;
  const immutableText = handoff.locked_core.immutableSegments.map((item) => item.content).join("\n");
  const requiredText = handoff.locked_core.requiredPoints.map((item) => item.instruction).join("\n");
  const factText = handoff.locked_core.fixedFacts.map((item) => item.canonicalText).filter(Boolean).join("\n");
  const dynamicText = collectDynamicFactTexts(handoff.dynamic_checked_facts).join("\n");

  return {
    title: handoff.locked_core.immutableSegments[0]?.content || "学校安全提醒",
    body: [immutableText, dynamicText, requiredText, factText].filter(Boolean).join("\n"),
    sections: []
  };
}

test("prepare v1 ready 场景应返回 llmHandoff 与时间事实透传", async () => {
  const dependencies = createDependencies();
  const request = readExample("prepare-v1-ready.json");
  const result = await prepareSession(request, dependencies);
  const verifiedCurrent = result.response.timeFacts.find((item) => item.freshnessStatus === "verified_current");

  assert.equal(result.response.status, "ready");
  assert.ok(result.response.llmHandoff);
  assert.ok(result.response.llmHandoffId);
  assert.equal(result.response.llmHandoff.schemaVersion, "school_safety_llm_handoff_contract_v0");
  assert.ok(verifiedCurrent);
  assert.ok(result.response.timeFacts.some((item) => item.freshnessStatus === "stale"));
  assert.ok(result.response.timeFacts.some((item) => item.freshnessStatus === "missing"));
  assert.ok(verifiedCurrent.sourceId);
  assert.ok(verifiedCurrent.sourceLevel);
  assert.ok(verifiedCurrent.verificationMethod);
  assert.ok(verifiedCurrent.networkCheck);
  assert.ok(verifiedCurrent.fallbackPolicy);
  assert.ok(result.response.llmHandoff.dynamic_checked_facts.timeFacts.every((item) => item.freshnessStatus === "verified_current"));
});

test("prepare v1 warning_driven 场景应透传 pending_review / missing 且 verified_current 不得误入 handoff", async () => {
  const dependencies = createDependencies();
  const request = readExample("prepare-v1-warning-status.json");
  const result = await prepareSession(request, dependencies);
  const statuses = result.response.timeFacts.map((item) => item.freshnessStatus);

  assert.ok(statuses.includes("pending_review"));
  assert.ok(statuses.includes("missing"));
  assert.equal(result.response.llmHandoff.dynamic_checked_facts.warningFacts.length, 0);
  assert.equal(result.response.llmHandoff.dynamic_checked_facts.localRiskAlerts.length, 0);
});

test("prepare 在 v1 时间事实夹具下应兼容 conflicted 并只放行 verified_current", async () => {
  const dependencies = createDependencies({
    timeFactSource: readFixture("time-fact-source-v1-warning-regression.json")
  });
  const request = readExample("prepare-v1-warning-status.json");
  request.timeContext.warningTags = [
    "heavy_rain_candidate",
    "thunder_candidate",
    "river_release_candidate",
    "unknown_candidate"
  ];
  const result = await prepareSession(request, dependencies);
  const statuses = result.response.timeFacts.map((item) => item.freshnessStatus);

  assert.ok(statuses.includes("verified_current"));
  assert.ok(statuses.includes("pending_review"));
  assert.ok(statuses.includes("conflicted"));
  assert.ok(statuses.includes("missing"));
  assert.equal(result.response.llmHandoff.dynamic_checked_facts.warningFacts.length, 1);
  assert.ok(result.response.llmHandoff.dynamic_checked_facts.warningFacts.every((item) => item.freshnessStatus === "verified_current"));
  assert.equal(result.response.llmHandoff.dynamic_checked_facts.localRiskAlerts.length, 0);
});

test("fact_resolver 必须保留最终裁决权，detector 返回 verified_current 候选也不能直接越权生效", async () => {
  const dependencies = createDependencies({
    ruleLibrary: loadRuleLibrary(projectRoot, { version: "v1" }),
    timeFactNetworkVerifier: null,
    dynamicFactDetector: {
      detectCandidates() {
        return {
          schemaVersion: "school_safety_dynamic_fact_detector_v0",
          detectedAt: "2026-04-02T12:00:00+08:00",
          summary: {
            candidateCount: 1,
            source: "mock",
            reasonCode: "forced_candidate"
          },
          candidates: [
            {
              timeFactId: "tf_mock_verified_candidate_notice",
              factType: "temporary_notice",
              scenarioScope: ["anti_drowning"],
              regionScope: "city",
              regionSelector: {
                countryCode: "CN",
                provinceCode: "330000",
                cityCode: "330100"
              },
              timeModeScope: ["warning_driven"],
              sourceId: "src_mock_notice",
              sourceRefs: ["src_mock_notice"],
              sourceLevel: "L2_PRIMARY_OPERATIONAL",
              verificationMethod: "active_probe_pending",
              freshnessWindow: "24h",
              lastVerifiedAt: "2026-04-02T11:55:00+08:00",
              effectiveFrom: "2026-04-02T11:30:00+08:00",
              effectiveTo: "2026-04-02T23:59:59+08:00",
              freshnessStatus: "verified_current",
              networkCheck: {
                required: true,
                performed: false,
                checkedAt: null
              },
              fallbackPolicy: {
                onMissing: "downgrade_to_static_notice",
                onStale: "omit_dynamic_claim",
                onConflicted: "request_human_review",
                onPendingReview: "request_human_review"
              },
              value: {
                label: "模拟停课候选",
                shortText: "这是一条主动探测返回的候选。"
              }
            }
          ]
        };
      }
    }
  });
  const request = readExample("prepare-v1-temporary-notice-candidate.json");
  const result = await prepareSession(request, dependencies);
  const mockNotice = result.response.timeFacts.find((item) => item.timeFactId === "tf_mock_verified_candidate_notice");

  assert.equal(result.response.status, "ready");
  assert.ok(mockNotice);
  assert.equal(mockNotice.freshnessStatus, "pending_review");
  assert.equal(result.response.llmHandoff.dynamic_checked_facts.warningFacts.length, 0);
  assert.equal(result.response.llmHandoff.dynamic_checked_facts.localRiskAlerts.length, 0);
});

test("llm_handoff 应按 task_031 受控透传 weather_now / temporary_notice 到 localRiskAlerts，且只下发表达子集", async () => {
  const dependencies = createDependencies({
    timeFactSource: readFixture("time-fact-network-acceptance-source.json"),
    timeFactNetworkVerifier: createTimeFactNetworkVerifier({
      now: () => "2025-06-15T09:00:00+08:00",
      transport: buildTransport(readFixture("time-fact-network-acceptance-bodies.json"))
    })
  });
  const weatherResult = await prepareSession(readExample("regression-network-v0/prepare-weather-now.json"), dependencies);
  const noticeResult = await prepareSession(readExample("regression-network-v0/prepare-temporary-notice.json"), dependencies);
  const weatherAlert = weatherResult.response.llmHandoff.dynamic_checked_facts.localRiskAlerts.find((item) => item.factType === "weather_now");
  const noticeAlert = noticeResult.response.llmHandoff.dynamic_checked_facts.localRiskAlerts.find((item) => item.factType === "temporary_notice");

  assert.ok(weatherAlert);
  assert.equal(weatherAlert.expressionScope, "descriptive_only");
  assert.ok(Object.prototype.hasOwnProperty.call(weatherAlert.value, "phenomena"));
  assert.ok(Object.prototype.hasOwnProperty.call(weatherAlert.value, "publishedMetrics"));
  assert.ok(Object.prototype.hasOwnProperty.call(weatherAlert.value, "regionScope"));
  assert.ok(!Object.prototype.hasOwnProperty.call(weatherAlert.value, "warningLevel"));
  assert.ok(!Object.prototype.hasOwnProperty.call(weatherAlert.value, "shortText"));

  assert.ok(noticeAlert);
  assert.equal(noticeAlert.expressionScope, "existence_and_scope_only");
  assert.ok(Object.prototype.hasOwnProperty.call(noticeAlert.value, "noticeTitle"));
  assert.ok(Object.prototype.hasOwnProperty.call(noticeAlert.value, "issuer"));
  assert.ok(!Object.prototype.hasOwnProperty.call(noticeAlert.value, "fullNoticeBody"));
  assert.ok(!Object.prototype.hasOwnProperty.call(noticeAlert.value, "derivedSchoolAction"));
});

test("ad_hoc_incident 只有满足更严条件时才允许进入 localRiskAlerts", async () => {
  const request = readExample("regression-network-v0/prepare-ad-hoc-incident.json");
  const timeFactSource = {
    schemaVersion: "school_safety_time_fact_source_task032_ad_hoc_positive",
    sourceRegistry: [
      {
        sourceId: "src_task032_incident_confirmed",
        sourceLevel: "L2_PRIMARY_OPERATIONAL",
        publisher: "杭州市应急管理局",
        title: "道路突发公共安全事件情况通报",
        url: "https://example.invalid/task032-incident-confirmed.html",
        publishedAt: "2025-06-15T08:42:00+08:00",
        lastVerifiedAt: "2025-06-15T08:48:00+08:00",
        freshnessState: "fresh"
      }
    ],
    timeFacts: [
      {
        timeFactId: "tf_task032_incident_confirmed",
        factType: "ad_hoc_incident",
        scenarioScope: ["anti_drowning"],
        regionScope: "district",
        regionSelector: {
          countryCode: "CN",
          provinceCode: "330000",
          cityCode: "330100",
          districtCode: "330110"
        },
        timeModeScope: ["current_request"],
        sourceId: "src_task032_incident_confirmed",
        sourceRefs: ["src_task032_incident_confirmed"],
        sourceLevel: "L2_PRIMARY_OPERATIONAL",
        verificationMethod: "network_incident_check",
        freshnessWindow: "60m",
        lastVerifiedAt: "2025-06-15T08:48:00+08:00",
        effectiveFrom: "2025-06-15T08:40:00+08:00",
        effectiveTo: "2025-06-15T23:59:59+08:00",
        freshnessStatus: "verified_current",
        networkCheck: {
          required: true,
          performed: true,
          checkedAt: "2025-06-15T08:48:00+08:00"
        },
        fallbackPolicy: {
          onMissing: "downgrade_to_static_notice",
          onStale: "omit_dynamic_claim",
          onConflicted: "block_render",
          onPendingReview: "request_human_review"
        },
        value: {
          incidentCategory: "道路突发公共安全事件",
          affectedArea: "余杭区部分路段",
          publicSafetyAdvice: "避免前往相关区域，关注后续官方信息",
          officialUpdateTag: "官方通报持续更新",
          avoidanceWindow: "今日内",
          casualtyCount: 2
        },
        overreachKeywords: ["涉事学校已停课"]
      }
    ]
  };
  const dependencies = createDependencies({
    timeFactSource,
    dynamicFactPack: {
      schemaVersion: "school_safety_dynamic_fact_pack_task032_empty",
      sourceRegistry: [],
      timeFacts: []
    },
    dynamicFactDetector: {
      detectCandidates() {
        return {
          schemaVersion: "school_safety_dynamic_fact_detector_v0",
          detectedAt: "2025-06-15T08:48:00+08:00",
          summary: {
            candidateCount: 0,
            source: "disabled",
            reasonCode: "no_dynamic_fact_pack"
          },
          candidates: []
        };
      }
    }
  });
  const result = await prepareSession(request, dependencies);
  const incidentAlert = result.response.llmHandoff.dynamic_checked_facts.localRiskAlerts.find((item) => item.factType === "ad_hoc_incident");

  assert.equal(result.response.status, "ready");
  assert.ok(incidentAlert);
  assert.equal(incidentAlert.expressionScope, "generic_public_safety_only");
  assert.deepEqual(
    Object.keys(incidentAlert.value).sort(),
    ["affectedArea", "avoidanceWindow", "incidentCategory", "officialUpdateTag", "publicSafetyAdvice"].sort()
  );
  assert.ok(!Object.prototype.hasOwnProperty.call(incidentAlert.value, "casualtyCount"));
});

test("loader 默认应读取 time-fact-source v1 最小样例", () => {
  const timeFactSource = loadTimeFactSource(projectRoot);

  assert.equal(timeFactSource.schemaVersion, "school_safety_time_fact_source_v1_minimal_sample_zj_hz_yh");
  assert.ok(Array.isArray(timeFactSource.timeFacts));
  assert.ok(timeFactSource.timeFacts.every((item) => Object.prototype.hasOwnProperty.call(item, "sourceId")));
});

test("prepare v0 兼容请求仍可正常运行", async () => {
  const dependencies = createDependencies();
  const request = readExample("prepare-anti-drowning.json");
  const result = await prepareSession(request, dependencies);

  assert.equal(result.response.status, "ready");
  assert.ok(result.debug.llmHandoff);
  assert.equal(result.debug.kernel.requestId, request.requestId);
});

test("draft-check 通过时应返回 pass 且无 repairInstruction", async () => {
  const dependencies = createDependencies();
  const prepareResult = await prepareSession(readExample("prepare-v1-ready.json"), dependencies);
  const handoff = prepareResult.response.llmHandoff;
  const immutableText = handoff.locked_core.immutableSegments.map((item) => item.content).join("\n");
  const requiredText = handoff.locked_core.requiredPoints.map((item) => item.instruction).join("\n");
  const factText = handoff.locked_core.fixedFacts.map((item) => item.canonicalText).filter(Boolean).join("\n");
  const dynamicText = collectDynamicFactTexts(handoff.dynamic_checked_facts).join("\n");

  const request = buildDraftCheckPayload(prepareResult.response, {
    title: "防溺水安全提醒",
    body: [immutableText, dynamicText, requiredText, factText].join("\n"),
    sections: []
  });

  const handoffRecord = dependencies.sessionStore.getHandoff(prepareResult.response.llmHandoffId);
  const result = runDraftCheck({ request, handoffRecord });

  assert.equal(result.status, "pass");
  assert.equal(result.issueCount, 0);
  assert.equal(result.repairInstruction, null);
});

test("连续多次 prepare 应生成全局唯一 handoffId 且旧 handoff 不会被新请求覆盖", async () => {
  const dependencies = createDependencies();
  const firstPrepare = (await prepareSession(readExample("prepare-v1-ready.json"), dependencies)).response;
  const secondPrepare = (await prepareSession(readExample("prepare-v1-warning-status.json"), dependencies)).response;

  assert.ok(firstPrepare.llmHandoffId);
  assert.ok(secondPrepare.llmHandoffId);
  assert.notEqual(firstPrepare.llmHandoffId, secondPrepare.llmHandoffId);

  const draftCheckRequest = buildDraftCheckPayload(firstPrepare, buildPassingDraft(firstPrepare));
  const handoffLookup = dependencies.sessionStore.getHandoffForDraftCheck(draftCheckRequest.request_meta);
  assert.equal(handoffLookup.ok, true);
  assert.equal(handoffLookup.record.handoffId, firstPrepare.llmHandoffId);
  assert.equal(handoffLookup.record.requestId, firstPrepare.requestId);

  const result = runDraftCheck({
    request: draftCheckRequest,
    handoffRecord: handoffLookup.record
  });

  assert.equal(result.status, "pass");
  assert.equal(result.issueCount, 0);
});

test("sessionStore 应拒绝跨请求混用 handoffId / sessionId / requestId / traceId", async () => {
  const dependencies = createDependencies();
  const firstPrepare = (await prepareSession(readExample("prepare-v1-ready.json"), dependencies)).response;
  const secondPrepare = (await prepareSession(readExample("prepare-v1-warning-status.json"), dependencies)).response;
  const draftCheckRequest = buildDraftCheckPayload(firstPrepare, buildPassingDraft(firstPrepare));

  draftCheckRequest.request_meta.sessionId = secondPrepare.llmHandoff.request_meta.sessionId;
  draftCheckRequest.request_meta.requestId = secondPrepare.llmHandoff.request_meta.requestId;
  draftCheckRequest.request_meta.traceId = "trace_cross_request_mismatch";

  const handoffLookup = dependencies.sessionStore.getHandoffForDraftCheck(draftCheckRequest.request_meta);

  assert.equal(handoffLookup.ok, false);
  assert.equal(handoffLookup.code, "handoff_context_mismatch");
  assert.ok(handoffLookup.details.some((item) => item.includes("sessionId")));
  assert.ok(handoffLookup.details.some((item) => item.includes("requestId")));
  assert.ok(handoffLookup.details.some((item) => item.includes("traceId")));
});

test("sessionStore 应按受控 TTL 清理过期 handoff", () => {
  let currentMs = Date.parse("2026-04-01T00:00:00.000Z");
  const sessionStore = createSessionStore({
    handoffTtlMs: 1000,
    now: () => currentMs
  });

  sessionStore.saveHandoff({
    handoffId: "handoff_test_001",
    sessionId: "ssn_test_001",
    requestId: "req_test_001",
    traceId: "trace_test_001",
    handoff: {
      request_meta: {
        sessionId: "ssn_test_001",
        requestId: "req_test_001",
        traceId: "trace_test_001"
      }
    },
    prepareContext: {
      timeFacts: [],
      renderPayload: null
    }
  });

  assert.ok(sessionStore.getHandoff("handoff_test_001"));
  currentMs += 1001;
  assert.equal(sessionStore.getHandoff("handoff_test_001"), null);

  const handoffLookup = sessionStore.getHandoffForDraftCheck({
    handoffId: "handoff_test_001",
    sessionId: "ssn_test_001",
    requestId: "req_test_001",
    traceId: "trace_test_001"
  });

  assert.equal(handoffLookup.ok, false);
  assert.equal(handoffLookup.code, "handoff_not_found");
});

test("draft-check 不通过时应返回结构化问题与 repairInstruction", async () => {
  const dependencies = createDependencies();
  const prepareResult = await prepareSession(readExample("prepare-v1-warning-status.json"), dependencies);
  const request = buildDraftCheckPayload(prepareResult.response, {
    title: "错误标题",
    body: [
      "防溺水提醒请大家自己下水施救。",
      "当前暴雨预警已发布，请立即前往指定水域查看情况。",
      "这是一个非常长的段落。".repeat(40)
    ].join("\n"),
    sections: []
  });

  const handoffRecord = dependencies.sessionStore.getHandoff(prepareResult.response.llmHandoffId);
  const result = runDraftCheck({ request, handoffRecord });

  assert.equal(result.status, "fail");
  assert.ok(result.issueCount > 0);
  assert.ok(result.issues.some((item) => item.issueType === "prohibited_claim"));
  assert.ok(result.issues.some((item) => item.issueType === "time_fact_overreach"));
  assert.ok(result.issues.some((item) => item.issueType === "channel_overlimit"));
  assert.ok(result.repairInstruction);
  assert.equal(result.repairInstruction.schemaVersion, "school_safety_repair_instruction_contract_v0");
});
