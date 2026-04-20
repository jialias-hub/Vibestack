"use strict";

const { recommendAndPrepareWithPde } = require("./recommendation-adapter");

async function recommendAndPrepare(input, dependencies = {}) {
  return recommendAndPrepareWithPde(input, dependencies);
}

module.exports = {
  recommendAndPrepare
};
