const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { loadDynamicFactPack } = require("../modules/tr/loaders");
const { createDynamicFactDetector } = require("../modules/tr/dynamic-fact-detector");

const projectRoot = path.resolve(__dirname, "..");

test("dynamic_fact_detector 只产出候选对象，不直接产出最终已核验结论", () => {
  const detector = createDynamicFactDetector({
    now: () => "2026-04-02T12:00:00+08:00"
  });
  const result = detector.detectCandidates({
    extension: {
      scenario: {
        primary: "anti_drowning"
      },
      region: {
        countryCode: "CN",
        provinceCode: "330000",
        cityCode: "330100",
        districtCode: "330110"
      },
      timeContext: {
        timeMode: "current_request",
        warningTags: ["temporary_notice_candidate"]
      }
    },
    factQueryPlan: {
      requestedFactTypes: ["warning_status", "temporary_notice"],
      queryRequests: [
        {
          queryId: "qry_test_001",
          triggerId: "ss_event_trigger_warning_status",
          requestedFactTypes: ["warning_status", "temporary_notice"]
        }
      ]
    },
    dynamicFactPack: loadDynamicFactPack(projectRoot),
    existingTimeFacts: []
  });
  const temporaryNotice = result.candidates.find((item) => item.factType === "temporary_notice");

  assert.equal(result.summary.candidateCount, 1);
  assert.ok(temporaryNotice);
  assert.equal(temporaryNotice.timeFactId, "tf_hangzhou_temporary_notice_schedule_adjustment_20250401");
  assert.equal(temporaryNotice.freshnessStatus, "pending_review");
  assert.equal(temporaryNotice.detectionMeta.candidateOnly, true);
  assert.deepEqual(temporaryNotice.detectionMeta.matchedTriggerIds, ["ss_event_trigger_warning_status"]);
});
