const { getActiveRuntimeExtensions } = require("./pack-execution-context");

function dedupeStrings(items) {
  return Array.from(new Set((items || []).filter(Boolean)));
}

function mergePackRuntimeStates(left, right) {
  if (!left) {
    return right || null;
  }
  if (!right) {
    return left;
  }

  return {
    packFamily: right.packFamily || left.packFamily || null,
    packKind: right.packKind || left.packKind || null,
    explicitRequested: Boolean(left.explicitRequested || right.explicitRequested),
    matchedRuleIds: dedupeStrings([...(left.matchedRuleIds || []), ...(right.matchedRuleIds || [])]),
    requiredStructure: dedupeStrings([...(left.requiredStructure || []), ...(right.requiredStructure || [])]),
    llmHandoff: {
      renderFrameId: right.llmHandoff?.renderFrameId || left.llmHandoff?.renderFrameId || null,
      wordLimit: right.llmHandoff?.wordLimit || left.llmHandoff?.wordLimit || null,
      paragraphRequirement: right.llmHandoff?.paragraphRequirement || left.llmHandoff?.paragraphRequirement || null,
      emphasisTags: dedupeStrings([...(left.llmHandoff?.emphasisTags || []), ...(right.llmHandoff?.emphasisTags || [])])
    },
    draftCheck: {
      expectedIssueTypes: dedupeStrings([
        ...(left.draftCheck?.expectedIssueTypes || []),
        ...(right.draftCheck?.expectedIssueTypes || [])
      ])
    },
    repairInstruction: {
      preferredOperations: dedupeStrings([
        ...(left.repairInstruction?.preferredOperations || []),
        ...(right.repairInstruction?.preferredOperations || [])
      ])
    }
  };
}

function getPackRuntimeRequest(specialConsiderations) {
  return getActiveRuntimeExtensions().reduce((current, extension) => {
    if (typeof extension.getPackRequest !== "function") {
      return current;
    }
    return mergePackRuntimeStates(current, extension.getPackRequest(specialConsiderations));
  }, null) || {
    packFamily: null,
    packKind: null,
    explicitRequested: false,
    tags: Array.isArray(specialConsiderations) ? specialConsiderations.filter(Boolean) : []
  };
}

function matchesPackRuntime(entry, extension, tags) {
  return getActiveRuntimeExtensions().every((runtimeExtension) => {
    if (typeof runtimeExtension.matchesPackRuntime !== "function") {
      return true;
    }
    return runtimeExtension.matchesPackRuntime(entry, extension, tags, {
      getPackRuntimeRequest,
      mergePackRuntimeStates
    });
  });
}

function mergePackRuntimeMeta(current, entry, extension) {
  return getActiveRuntimeExtensions().reduce((state, runtimeExtension) => {
    if (typeof runtimeExtension.mergePackRuntimeMeta !== "function") {
      return state;
    }
    return runtimeExtension.mergePackRuntimeMeta(state, entry, extension, {
      getPackRuntimeRequest,
      mergePackRuntimeStates
    });
  }, current || null);
}

function convergePackRuntimeRequiredPoints(requiredPoints, packRuntime, scenario) {
  return getActiveRuntimeExtensions().reduce((points, runtimeExtension) => {
    if (typeof runtimeExtension.convergeRequiredPoints !== "function") {
      return points;
    }
    return runtimeExtension.convergeRequiredPoints(points, packRuntime, scenario);
  }, requiredPoints || []);
}

function getActivePackKind(extension) {
  return getPackRuntimeRequest(extension?.audience?.specialConsiderations).packKind || null;
}

module.exports = {
  dedupeStrings,
  getPackRuntimeRequest,
  matchesPackRuntime,
  mergePackRuntimeMeta,
  mergePackRuntimeStates,
  convergePackRuntimeRequiredPoints,
  getActivePackKind
};
