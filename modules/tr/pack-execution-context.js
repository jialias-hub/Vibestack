let activePackContext = {
  manifest: null,
  registry: null,
  packProfile: {},
  scenarioRegistry: {},
  expressionContract: {},
  qualityProfile: {},
  packPolicyProfile: {},
  llmRoutingProfile: {},
  tracewatchEvalProfile: {},
  templateProvider: null,
  runtimeExtensions: [],
  skillRuntime: null
};

function setActivePackContext(context) {
  activePackContext = {
    manifest: context?.manifest || null,
    registry: context?.registry || null,
    packProfile: context?.packProfile || {},
    scenarioRegistry: context?.scenarioRegistry || {},
    expressionContract: context?.expressionContract || {},
    qualityProfile: context?.qualityProfile || {},
    packPolicyProfile: context?.packPolicyProfile || {},
    llmRoutingProfile: context?.llmRoutingProfile || {},
    tracewatchEvalProfile: context?.tracewatchEvalProfile || {},
    templateProvider: context?.templateProvider || null,
    runtimeExtensions: Array.isArray(context?.runtimeExtensions) ? context.runtimeExtensions : [],
    skillRuntime: context?.skillRuntime || null
  };
}

function getActivePackContext() {
  return activePackContext;
}

function getActivePackProfile() {
  return activePackContext.packProfile || {};
}

function getActiveQualityProfile() {
  return activePackContext.qualityProfile || {};
}

function getActiveScenarioRegistry() {
  return activePackContext.scenarioRegistry || {};
}

function getActiveExpressionContract() {
  return activePackContext.expressionContract || {};
}

function getActiveTemplateProvider() {
  return activePackContext.templateProvider || null;
}

function getActivePackPolicyProfile() {
  return activePackContext.packPolicyProfile || {};
}

function getActiveLlmRoutingProfile() {
  return activePackContext.llmRoutingProfile || {};
}

function getActiveTracewatchEvalProfile() {
  return activePackContext.tracewatchEvalProfile || {};
}

function getActiveRuntimeExtensions() {
  return activePackContext.runtimeExtensions || [];
}

function getActiveSkillRuntime() {
  return activePackContext.skillRuntime || null;
}

function getSupportedScenariosSet() {
  return new Set(getActivePackProfile().supportedScenarios || []);
}

function getSupportedIntentGoalsSet() {
  return new Set(getActivePackProfile().supportedIntentGoals || []);
}

function getRequiredPointVariants() {
  return getActivePackProfile().requiredPointVariants || {};
}

module.exports = {
  setActivePackContext,
  getActivePackContext,
  getActivePackProfile,
  getActiveScenarioRegistry,
  getActiveExpressionContract,
  getActiveQualityProfile,
  getActivePackPolicyProfile,
  getActiveLlmRoutingProfile,
  getActiveTracewatchEvalProfile,
  getActiveTemplateProvider,
  getActiveRuntimeExtensions,
  getActiveSkillRuntime,
  getSupportedScenariosSet,
  getSupportedIntentGoalsSet,
  getRequiredPointVariants
};
