"use strict";

const { buildActiveContextV2 } = require("../../modules/active-context-v2");

function buildPreparedActiveContextV2({
  prepared
} = {}) {
  return buildActiveContextV2({
    managedRequestV2: prepared?.managedRequestV2 || null,
    normalizedRequest: prepared?.normalizedRequest || null,
    packSelection: prepared?.packSelection || null,
    requestAdaptation: prepared?.requestAdaptation || null
  });
}

module.exports = {
  buildPreparedActiveContextV2
};
