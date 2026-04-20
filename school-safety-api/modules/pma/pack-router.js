"use strict";

const { resolvePackPolicyProfile, getPackKindConfig, getThemeConfig } = require("./pack-policy-resolver");

function routePack(input, profile, arbitration, expressionPlan) {
  if (!arbitration.recommendedTheme || !expressionPlan.recommendedPackKind) {
    return null;
  }

  const resolvedProfile = resolvePackPolicyProfile(profile);
  const theme = getThemeConfig(resolvedProfile, arbitration.recommendedTheme);
  const pack = getPackKindConfig(resolvedProfile, expressionPlan.recommendedPackKind);

  return {
    domain: pack?.domain || resolvedProfile.domain || "unknown",
    packFamily: pack?.packFamily || theme?.packFamily || "default",
    theme: arbitration.recommendedTheme,
    packKind: expressionPlan.recommendedPackKind,
    channelType: expressionPlan.recommendedChannelType,
    audiencePosture: expressionPlan.audiencePosture,
    preferredStructure: expressionPlan.preferredStructure,
    managedRequestSeed: {
      requestId: input.requestId,
      scenario: arbitration.recommendedTheme,
      packKind: expressionPlan.recommendedPackKind,
      channelType: expressionPlan.recommendedChannelType,
      packCapabilityId: pack?.capabilityId || null
    }
  };
}

module.exports = {
  routePack
};
