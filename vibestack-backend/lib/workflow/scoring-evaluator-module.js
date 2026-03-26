function scoreBand(totalScore) {
  if (totalScore >= 8) return '强烈推荐';
  if (totalScore >= 6.5) return '优先评估';
  if (totalScore >= 5) return '可作为备选';
  return '不建议优先使用';
}

function runScoringEvaluatorModule({ recommendation = {} }) {
  const summaryMap = new Map(
    (recommendation?.recommendationSummary || [])
      .filter(item => item?.fullName)
      .map(item => [item.fullName, item])
  );

  const scoredRepos = (recommendation?.repos || []).slice(0, 10).map(item => {
    const repo = item?.repo || {};
    const score = item?.score || {};
    const summary = summaryMap.get(repo.full_name || repo.name) || {};

    return {
      fullName: repo.full_name || repo.name || '未知项目',
      totalScore: Number(score.total || 0),
      band: scoreBand(Number(score.total || 0)),
      dimensions: score.dimensions || {},
      semanticBoost: Number(score.semanticBoost || 0),
      semanticReasons: score.semanticReasons || [],
      semanticIntent: score.semanticIntent || null,
      reasons: summary.reasons || [],
      cautions: summary.cautions || [],
      projectProfile: summary.projectProfile || null,
      risks: item?.risks || [],
    };
  });

  const overview = {
    totalCandidates: scoredRepos.length,
    excellentCount: scoredRepos.filter(item => item.totalScore >= 8).length,
    usableCount: scoredRepos.filter(item => item.totalScore >= 6).length,
    averageScore: scoredRepos.length > 0
      ? Number((scoredRepos.reduce((sum, item) => sum + item.totalScore, 0) / scoredRepos.length).toFixed(2))
      : 0,
    semanticBoostAverage: scoredRepos.length > 0
      ? Number((scoredRepos.reduce((sum, item) => sum + Number(item.semanticBoost || 0), 0) / scoredRepos.length).toFixed(3))
      : 0,
  };

  return {
    module: 'scoring_evaluator',
    overview,
    scoredRepos,
  };
}

module.exports = {
  runScoringEvaluatorModule,
};
