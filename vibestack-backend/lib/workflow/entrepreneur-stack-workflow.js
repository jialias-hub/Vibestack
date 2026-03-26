const { runInputSemanticModule } = require('./input-semantic-module');
const { runFilterRankingModule } = require('./filter-ranking-module');
const { runScoringEvaluatorModule } = require('./scoring-evaluator-module');
const { runStackComposerModule } = require('./stack-composer-module');
const { runFeedbackRagModule } = require('./feedback-rag-module');

async function runEntrepreneurStackWorkflow({
  requirement,
  enableLLM = true,
  uiFilters = {},
  entrepreneurProfile = {},
  clarificationAnswers = {},
  limit = 12,
  searchMode = 'stack',
  continueWhenClarificationNeeded = false,
}) {
  const inputSemantic = await runInputSemanticModule({
    requirement,
    enableLLM,
    uiFilters,
    entrepreneurProfile,
    clarificationAnswers,
  });

  if (inputSemantic?.clarification?.needed && !continueWhenClarificationNeeded) {
    return {
      ok: true,
      workflowVersion: 'v2',
      phase: 'clarification',
      modules: {
        inputSemantic,
        filterRanking: null,
        scoringEvaluator: null,
        stackComposer: null,
        feedbackRag: null,
      },
    };
  }

  const filterRanking = await runFilterRankingModule({
    requirement: inputSemantic.effectiveRequirement,
    enableLLM,
    uiFilters,
    entrepreneurProfile,
    semanticFill: inputSemantic.semanticFill || null,
    limit,
    searchMode,
  });

  const rawRecommendation = filterRanking?.rawRecommendation
    ? {
        ...filterRanking.rawRecommendation,
        parsed: {
          ...(filterRanking.rawRecommendation.parsed || {}),
          semanticFill: inputSemantic.semanticFill || null,
        },
      }
    : null;

  const scoringEvaluator = runScoringEvaluatorModule({
    recommendation: rawRecommendation,
  });

  const stackComposer = runStackComposerModule({
    recommendation: rawRecommendation,
  });

  const feedbackRag = runFeedbackRagModule({
    inputSemantic,
    scoring: scoringEvaluator,
    stackComposition: stackComposer,
  });

  return {
    ok: true,
    workflowVersion: 'v2',
    phase: 'recommendation',
    modules: {
      inputSemantic,
      filterRanking,
      scoringEvaluator,
      stackComposer,
      feedbackRag,
    },
    parsed: rawRecommendation?.parsed || null,
    rawRecommendation,
  };
}

module.exports = {
  runEntrepreneurStackWorkflow,
};
