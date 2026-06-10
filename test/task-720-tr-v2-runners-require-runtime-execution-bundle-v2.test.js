"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { runFirstDraftNode } = require("../modules/tr-v2/run-first-draft-node");
const { runDraftCheckNode } = require("../modules/tr-v2/run-draft-check-node");
const { runRepairNode } = require("../modules/tr-v2/run-repair-node");
const { runFinisherNode } = require("../modules/tr-v2/run-finisher-node");

test("task_720 tr-v2 四个运行节点在缺少 runtimeExecutionBundleV2 时显式失败", () => {
  const legacyBundle = {
    firstDraftCard: { x: 1 },
    draftCheckCard: { x: 1 },
    repairCard: { x: 1 },
    finisherCard: { x: 1 }
  };

  const firstDraft = runFirstDraftNode({ runtimeExecutionBundle: legacyBundle });
  const draftCheck = runDraftCheckNode({ runtimeExecutionBundle: legacyBundle });
  const repair = runRepairNode({ runtimeExecutionBundle: legacyBundle });
  const finisher = runFinisherNode({ runtimeExecutionBundle: legacyBundle });

  assert.equal(firstDraft.status, "missing_runtime_execution_bundle_v2");
  assert.equal(firstDraft.cardPresent, false);
  assert.equal(draftCheck.status, "missing_runtime_execution_bundle_v2");
  assert.equal(draftCheck.cardPresent, false);
  assert.equal(repair.status, "missing_runtime_execution_bundle_v2");
  assert.equal(repair.cardPresent, false);
  assert.equal(finisher.status, "missing_runtime_execution_bundle_v2");
  assert.equal(finisher.cardPresent, false);
});
