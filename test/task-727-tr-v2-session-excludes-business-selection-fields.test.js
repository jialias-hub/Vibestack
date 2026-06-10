"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const { prepareRuntimeSession } = require("../modules/tr-v2/prepare-runtime-session");

test("task_727 tr-v2 runtime session 不暴露旧业务选择字段", () => {
  const session = prepareRuntimeSession({
    managedRequestV2: {
      requestId: "task727",
      packKind: "legacy_pack",
      requestContext: {
        packKind: "legacy_pack_context"
      }
    },
    activeContextV2: {
      packSelection: {
        packKind: "legacy_pack",
        themeId: "legacy_theme",
        audienceMode: "legacy_audience"
      }
    },
    runtimeExecutionBundleV2: {
      sourceRefs: ["activeContextV2"]
    }
  });

  assert.equal(session.requestId, "task727");
  assert.equal(session.runtimeExecutionBundlePresent, true);
  assert.deepEqual(session.sourceRefs, ["activeContextV2"]);
  assert.equal(session.activeContextPresent, true);
  assert.equal(session.status, "prepared");
  assert.equal(Object.hasOwn(session, "packKind"), false);
  assert.equal(Object.hasOwn(session, "themeId"), false);
  assert.equal(Object.hasOwn(session, "audienceMode"), false);
});
