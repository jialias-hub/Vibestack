"use strict";

const DEFAULT_CHANNEL_TYPES = ["broadcast", "parent_group", "sms", "poster_copy", "notice", "unknown"];

function asObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function resolvePackPolicyProfile(profile = {}) {
  const rootProfile = asObject(profile);
  const nestedPolicyProfile = asObject(rootProfile.pde);
  const source = Object.keys(nestedPolicyProfile).length > 0 ? nestedPolicyProfile : rootProfile;

  return {
    packId: source.packId || rootProfile.packId || null,
    domain: source.domain || rootProfile.domain || "unknown",
    themes: asArray(source.themes),
    packKinds: asArray(source.packKinds),
    channelTypes: asArray(source.channelTypes).length > 0 ? asArray(source.channelTypes) : DEFAULT_CHANNEL_TYPES,
    assistantLlm: asObject(source.assistantLlm),
    expressionPlanner: asObject(source.expressionPlanner),
    routingConfig: asObject(source.routingConfig)
  };
}

function getPackKindConfig(profile, packKind) {
  const resolvedProfile = resolvePackPolicyProfile(profile);
  return resolvedProfile.packKinds.find((item) => item.packKind === packKind) || null;
}

function getThemeConfig(profile, themeKey) {
  const resolvedProfile = resolvePackPolicyProfile(profile);
  return resolvedProfile.themes.find((item) => item.theme === themeKey) || null;
}

module.exports = {
  DEFAULT_CHANNEL_TYPES,
  resolvePackPolicyProfile,
  getPackKindConfig,
  getThemeConfig
};
