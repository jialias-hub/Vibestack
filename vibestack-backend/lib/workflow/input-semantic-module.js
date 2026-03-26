const algorithmProvider = require('../providers/vibestack-algorithm-provider');
const {
  generateClarificationQuestions,
  hasClarificationAnswers,
  shouldAskClarification,
  mergeRequirementWithClarifications,
} = require('./clarification-engine');
const { runSemanticFillModule } = require('./semantic-fill-engine');

async function runInputSemanticModule({
  requirement,
  enableLLM = true,
  uiFilters = {},
  entrepreneurProfile = {},
  clarificationAnswers = {},
}) {
  const originalRequirement = String(requirement || '').trim();
  if (!originalRequirement) {
    throw new Error('requirement is required');
  }

  const effectiveRequirement = mergeRequirementWithClarifications(originalRequirement, clarificationAnswers);
  const refined = await algorithmProvider.refineRequirement(effectiveRequirement, {
    enableLLM,
    uiFilters,
    entrepreneurProfile,
  });

  const semanticFill = await runSemanticFillModule({
    requirement: effectiveRequirement,
    parsed: refined?.parsed || {},
    enableLLM,
    uiFilters,
    entrepreneurProfile,
    clarificationAnswers,
  });

  const parsedWithSemanticFill = refined?.parsed
    ? {
        ...refined.parsed,
        semanticFill,
      }
    : {
        semanticFill,
      };

  const clarificationQuestions = generateClarificationQuestions({
    requirement: effectiveRequirement,
    parsed: parsedWithSemanticFill,
    semanticFill,
    entrepreneurProfile,
  });

  const answered = hasClarificationAnswers(clarificationAnswers);
  const clarificationNeeded = shouldAskClarification(
    parsedWithSemanticFill,
    clarificationQuestions,
    clarificationAnswers,
    semanticFill,
  );

  return {
    module: 'input_semantic',
    originalRequirement,
    effectiveRequirement,
    refinedQuery: refined?.refinedQuery || effectiveRequirement,
    parsed: parsedWithSemanticFill,
    semanticFill,
    summary: refined?.summary || '',
    suggestions: refined?.suggestions || [],
    source: refined?.source || 'rules',
    clarification: {
      answered,
      needed: clarificationNeeded,
      questions: clarificationQuestions,
      answers: clarificationAnswers || {},
    },
  };
}

module.exports = {
  runInputSemanticModule,
};
