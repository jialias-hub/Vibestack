const legacyLLMBridge = require('../../bridges/legacy-llm');

async function getRuntimeInfo() {
  return legacyLLMBridge.getLLMRuntimeInfo();
}

async function refineRequirement(requirement, options = {}) {
  return legacyLLMBridge.refineSearchQuery(requirement, options);
}

async function recommendProjects(requirement, options = {}) {
  return legacyLLMBridge.recommendStack(requirement, options);
}

async function assistSemanticFill(payload = {}) {
  return legacyLLMBridge.assistSemanticFill(payload);
}

async function generatePrompt(payload = {}) {
  return legacyLLMBridge.generateVibePrompt(payload);
}

async function getRepoBundle(payload = {}) {
  return legacyLLMBridge.getRepoBundle(payload);
}

async function analyzeRepoInput(payload = {}) {
  return legacyLLMBridge.analyzeRepoInput(payload);
}

module.exports = {
  getRuntimeInfo,
  refineRequirement,
  recommendProjects,
  assistSemanticFill,
  generatePrompt,
  getRepoBundle,
  analyzeRepoInput,
};
