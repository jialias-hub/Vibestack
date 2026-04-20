"use strict";

function createSkill() {
  return {
    runHook() {
      return "invalid-shape";
    }
  };
}

module.exports = {
  createSkill
};
