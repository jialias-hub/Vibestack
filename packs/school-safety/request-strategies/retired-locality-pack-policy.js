"use strict";

const retiredLocalityPackManifest = require("../manual-rules/retired-locality-pack-manifest.v1.json");

function clone(value) {
  return JSON.parse(JSON.stringify(value || {}));
}

function getSchoolRetiredLocalityPackPolicy() {
  return clone(retiredLocalityPackManifest);
}

module.exports = {
  getSchoolRetiredLocalityPackPolicy
};
