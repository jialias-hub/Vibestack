import { parseNaturalLanguageQueryWithLLM } from './nlp-service.js';
import { assistQueryRefinement } from './llm-service.js';
import { assessContentSafety } from './content-safety.js';

export async function refineSearchQuery(rawQuery, options = {}) {
  const query = String(rawQuery || '').trim();
  if (!query) {
    throw new Error('query is required');
  }

  const safety = assessContentSafety(query);
  if (safety.contentSafetyViolation) {
    return {
      ...safety,
      query,
      refinedQuery: null,
      summary: safety.violationReason,
      suggestions: null,
      parsed: null,
      source: 'blocked',
    };
  }

  const enableLLM = options.enableLLM !== false;
  const uiFilters = options.uiFilters || {};
  const entrepreneurProfile = options.entrepreneurProfile || {};
  const contextualQuery = buildContextualQuery(query, uiFilters, entrepreneurProfile);
  const parsed = await parseNaturalLanguageQueryWithLLM(contextualQuery, { enableLLM });
  parsed.original = query;
  parsed.uiFilters = uiFilters;
  parsed.entrepreneurProfile = entrepreneurProfile;

  const assisted = enableLLM
    ? await assistQueryRefinement({
        rawQuery: query,
        contextualQuery,
        parsedQuery: parsed,
        uiFilters,
        entrepreneurProfile,
      })
    : null;

  const fallbackRefinedQuery = buildFallbackRefinedQuery(query, parsed, uiFilters, entrepreneurProfile);
  const refinedQuery = String(assisted?.refinedQuery || fallbackRefinedQuery || query).trim();

  return {
    ...safety,
    query,
    refinedQuery,
    summary: assisted?.summary || '已将你的自然语言需求整理为更适合搜索和推荐的表达。',
    suggestions: assisted?.suggestions || buildSuggestions(parsed, uiFilters),
    parsed,
    source: assisted?.refinedQuery ? 'llm' : 'rules',
  };
}

function buildContextualQuery(rawQuery, uiFilters = {}, entrepreneurProfile = {}) {
  const phrases = [];

  if (uiFilters.language) phrases.push(`希望优先使用 ${uiFilters.language}`);
  if (uiFilters.stage === 'prototype') phrases.push('目标是尽快做出 MVP');
  if (uiFilters.stage === 'growth') phrases.push('目标是生产可用和长期扩展');
  if (uiFilters.license === 'permissive') phrases.push('需要商用友好协议');
  if (uiFilters.license === 'mit') phrases.push('倾向 MIT 协议');
  if (uiFilters.license === 'apache') phrases.push('倾向 Apache 2.0 协议');

  const qualityMap = {
    active: '活跃维护',
    docs: '文档完善',
    simple: '简单易用',
    performance: '高性能',
  };

  for (const value of uiFilters.quality || []) {
    if (qualityMap[value]) phrases.push(`要求 ${qualityMap[value]}`);
  }

  if (entrepreneurProfile.teamStack && entrepreneurProfile.teamStack !== 'Mixed') {
    phrases.push(`团队主要使用 ${entrepreneurProfile.teamStack}`);
  }
  if (entrepreneurProfile.painPoint === 'cost') phrases.push('优先降低成本');
  if (entrepreneurProfile.painPoint === 'speed') phrases.push('优先快速上线');
  if (entrepreneurProfile.painPoint === 'learning') phrases.push('优先低学习成本');
  if (entrepreneurProfile.painPoint === 'compliance') phrases.push('优先商用合规');
  if (entrepreneurProfile.opsLevel === 'none') phrases.push('避免复杂运维');

  return phrases.length > 0 ? `${rawQuery}。补充约束：${phrases.join('，')}` : rawQuery;
}

function buildFallbackRefinedQuery(rawQuery, parsed = {}, uiFilters = {}, entrepreneurProfile = {}) {
  const parts = [rawQuery];
  const details = [];

  if ((parsed.userTags?.domain || []).length > 0) {
    details.push(`场景聚焦 ${parsed.userTags.domain.slice(0, 3).join(' / ')}`);
  }
  if ((parsed.languages || []).length > 0) {
    details.push(`技术偏好 ${parsed.languages.join(' / ')}`);
  } else if (uiFilters.language) {
    details.push(`技术偏好 ${uiFilters.language}`);
  }
  if (parsed.stage === 'prototype') {
    details.push('优先快速验证 MVP');
  }
  if (parsed.stage === 'growth') {
    details.push('要求生产可用与可扩展');
  }
  if (uiFilters.license === 'permissive') {
    details.push('协议要求 商用友好');
  } else if (uiFilters.license === 'mit') {
    details.push('协议要求 MIT');
  } else if (uiFilters.license === 'apache') {
    details.push('协议要求 Apache 2.0');
  }

  const qualityLabels = (parsed.qualities || [])
    .map(item => item?.label || item?.filter || item)
    .filter(Boolean);
  if (qualityLabels.length > 0) {
    details.push(`质量要求 ${qualityLabels.slice(0, 3).join(' / ')}`);
  }
  if (entrepreneurProfile.teamStack && entrepreneurProfile.teamStack !== 'Mixed') {
    details.push(`团队主技术栈 ${entrepreneurProfile.teamStack}`);
  }
  if (entrepreneurProfile.painPoint === 'cost') details.push('优先控制成本');
  if (entrepreneurProfile.painPoint === 'speed') details.push('优先快速上线');
  if (entrepreneurProfile.painPoint === 'learning') details.push('优先低学习成本');
  if (entrepreneurProfile.painPoint === 'compliance') details.push('优先商用合规');
  if (entrepreneurProfile.opsLevel === 'none') details.push('避免复杂运维');

  if (details.length === 0) return rawQuery;
  parts.push(`请按以下约束推荐开源技术栈：${details.join('，')}`);
  return parts.join('；');
}

function buildSuggestions(parsed = {}, uiFilters = {}) {
  const suggestions = [];
  const domains = parsed.userTags?.domain || [];
  const capabilities = parsed.requiredCapabilities || [];
  const isDashboard =
    domains.includes('data_dashboard') ||
    capabilities.includes('dashboard') ||
    capabilities.includes('visualization');
  const isKnowledge =
    domains.includes('knowledge_base') ||
    capabilities.includes('knowledge-base') ||
    capabilities.includes('document-qa');
  const isRag = domains.includes('rag') || capabilities.includes('rag');

  if (!capabilities.some(item => ['api', 'sdk', 'widget'].includes(item))) {
    if (isDashboard) {
      suggestions.push('可补充仪表盘形态，例如嵌入现有产品、内部运营看板或对外客户报表。');
    } else if (isKnowledge || isRag) {
      suggestions.push('可补充知识库接入方式，例如 API、SDK、网页组件或独立帮助中心。');
    }
  }
  if (isDashboard && !capabilities.includes('visualization')) {
    suggestions.push('可补充核心重点，例如报表分析、实时监控或可嵌入图表组件。');
  }
  if ((isKnowledge || isRag) && !capabilities.includes('search') && !capabilities.includes('document-qa')) {
    suggestions.push('可补充核心能力，例如文档管理、全文检索或 AI 问答。');
  }

  if (!(parsed.languages || []).length && !uiFilters.language) {
    suggestions.push('可补充偏好的语言或运行时，例如 Python、TypeScript、Go。');
  }
  if (parsed.stage === 'unknown' && !uiFilters.stage) {
    suggestions.push('可补充当前阶段，例如 MVP 验证或生产上线。');
  }
  if (!uiFilters.license) {
    suggestions.push('如果要商用，建议明确协议要求，例如 MIT 或 Apache 2.0。');
  }

  return suggestions.slice(0, 3);
}
