const algorithmProvider = require('../providers/vibestack-algorithm-provider');

function normalizeSemanticValue(value) {
  const normalized = String(value || '').trim().toLowerCase().replace(/\s+/g, '_');
  if (!normalized) return '';
  if (normalized === 'self_hosted') return 'self-hosted';
  if (normalized === 'production') return 'growth';
  return normalized;
}

function extractSemanticFillIntent(semanticFill = {}) {
  const overallIntent = semanticFill?.overallIntent || {};
  const slotMap = {};
  const slots = [
    ...(Array.isArray(semanticFill?.explicitSlots) ? semanticFill.explicitSlots : []),
    ...(Array.isArray(semanticFill?.inferredSlots) ? semanticFill.inferredSlots : []),
  ];

  for (const slot of slots) {
    const field = normalizeSemanticValue(slot?.field);
    const value = normalizeSemanticValue(slot?.value);
    if (!field || !value || slotMap[field]) continue;
    slotMap[field] = value;
  }

  const intent = {
    solutionShape: normalizeSemanticValue(overallIntent.solutionShape || slotMap.solutionShape),
    integrationMode: normalizeSemanticValue(overallIntent.integrationMode || slotMap.integrationMode),
    userSkillLevel: normalizeSemanticValue(overallIntent.userSkillLevel || slotMap.userSkillLevel),
    deliveryStage: normalizeSemanticValue(slotMap.deliveryStage),
    deploymentPreference: normalizeSemanticValue(slotMap.deploymentPreference),
    builderPreference: normalizeSemanticValue(slotMap.builderPreference),
    governancePriority: normalizeSemanticValue(slotMap.governancePriority),
    confidence: Number(semanticFill?.confidence || 0),
    source: String(semanticFill?.source || '').trim() || 'none',
  };

  const enabled = Object.entries(intent)
    .filter(([key]) => !['confidence', 'source'].includes(key))
    .some(([, value]) => Boolean(value));

  return {
    enabled,
    ...intent,
  };
}

async function runFilterRankingModule({
  requirement,
  enableLLM = true,
  uiFilters = {},
  entrepreneurProfile = {},
  semanticFill = null,
  limit = 12,
  searchMode = 'stack',
}) {
  const recommendation = await algorithmProvider.recommendProjects(requirement, {
    limit,
    enableLLM,
    uiFilters,
    entrepreneurProfile,
    searchMode,
    semanticFill,
  });

  const normalizedRecommendation = recommendation
    ? {
        ...recommendation,
        parsed: {
          ...(recommendation.parsed || {}),
          semanticFill: recommendation?.parsed?.semanticFill || semanticFill || null,
        },
      }
    : null;

  const rankedCandidates = Array.isArray(normalizedRecommendation?.repos)
    ? normalizedRecommendation.repos.slice(0, 12).map((item, index) => ({
        rank: index + 1,
        fullName: item?.repo?.full_name || item?.repo?.name || '未知项目',
        description: item?.repo?.description || '',
        language: item?.repo?.language || 'Unknown',
        stars: Number(item?.repo?.stargazers_count || 0),
        score: Number(item?.score?.total || 0),
        tags: item?.tags || {},
        risks: item?.risks || [],
        semanticBoost: Number(item?.score?.semanticBoost || 0),
        semanticReasons: item?.score?.semanticReasons || [],
      }))
    : [];

  const semanticFillIntent = extractSemanticFillIntent(
    normalizedRecommendation?.parsed?.semanticFill || semanticFill || {}
  );

  return {
    module: 'filter_ranking',
    search: normalizedRecommendation?.search || { candidates: [], totalRepos: 0 },
    rankedCandidates,
    semanticFillIntent,
    rawRecommendation: normalizedRecommendation,
  };
}

module.exports = {
  runFilterRankingModule,
};
