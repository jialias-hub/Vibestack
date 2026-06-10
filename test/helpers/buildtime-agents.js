"use strict";

const { createKeplerDkbAgent } = require("../../modules/dkb");
const { createFrontchainBuildtimeAgent } = require("../../api/frontchain-buildtime-agent");

function createBuildtimeAgents(options = {}) {
  const dkbAgent = createKeplerDkbAgent(options);
  const frontchainAgent = createFrontchainBuildtimeAgent({ dkbAgent });
  return {
    dkbAgent,
    frontchainAgent
  };
}

module.exports = {
  createBuildtimeAgents
};
