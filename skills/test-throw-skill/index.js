"use strict";

function createSkill() {
  return {
    runHook() {
      throw new Error("boom");
    }
  };
}

module.exports = {
  createSkill
};
