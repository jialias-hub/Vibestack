/**
 * VibeStack AI NLP Service
 * 目标：把自然语言需求转成后续可直接消费的结构化数据
 */

import { assistQueryParsing } from './llm-service.js';
import { assessContentSafety } from './content-safety.js';
import { analyzeAmbiguity } from './ambiguity-service.js';

const NOISE_WORDS = [
  '帮我', '请', '推荐', '找一个', '找个', '做个', '做一个', '麻烦', '求推荐',
  '一下', '看看', '最好', '适合', '我想', '我需要',
];

const TYPO_FIXES = {
  '知只库': '知识库',
  '只能客服': '智能客服',
  '后段': '后端',
  '布署': '部署',
};

const LANGUAGE_ALIASES = {
  python: 'Python',
  py: 'Python',
  javascript: 'JavaScript',
  js: 'JavaScript',
  typescript: 'TypeScript',
  ts: 'TypeScript',
  java: 'Java',
  go: 'Go',
  golang: 'Go',
  rust: 'Rust',
  php: 'PHP',
  ruby: 'Ruby',
  kotlin: 'Kotlin',
  swift: 'Swift',
  react: 'JavaScript',
  vue: 'Vue',
  node: 'JavaScript',
};

const LICENSE_ALIASES = {
  mit: 'MIT',
  apache: 'Apache-2.0',
  'apache-2.0': 'Apache-2.0',
  bsd: 'BSD-3-Clause',
  gpl: 'GPL-3.0',
  agpl: 'AGPL-3.0',
  lgpl: 'LGPL-3.0',
  isc: 'ISC',
  unlicense: 'Unlicense',
  '商用友好': '_permissive',
  '可商用': '_permissive',
};

const SCENARIO_MAP = {
  rag: ['rag', 'retrieval-augmented', 'knowledge-base'],
  agent: ['agent', 'ai-agent', 'workflow'],
  saas: ['saas', 'multi-tenant', 'billing'],
  knowledge_base: ['knowledge-base', 'vector-database', 'document-qa'],
  data_collection: ['web-scraping', 'scraper', 'crawler', 'spider', 'data-extraction'],
  admin: ['admin', 'dashboard', 'management-system'],
  auth: ['authentication', 'auth', 'oauth', 'sso'],
  payment: ['payment', 'billing', 'stripe'],
  frontend: ['react', 'vue', 'nextjs', 'frontend'],
  backend: ['backend', 'api', 'server', 'microservice'],
  database: ['database', 'postgres', 'mysql', 'redis', 'sqlite'],
  deployment: ['docker', 'kubernetes', 'deploy', 'devops'],
};

const QUALITY_PATTERNS = {
  '活跃维护': { filter: 'activelyMaintained', label: '活跃维护' },
  '长期维护': { filter: 'activelyMaintained', label: '长期维护' },
  '稳定': { filter: 'stable', label: '稳定可靠' },
  '企业级': { filter: 'enterprise', label: '企业级' },
  '生产级': { filter: 'production', label: '生产级' },
  '轻量': { filter: 'lightweight', label: '轻量级' },
  '简单': { filter: 'simple', label: '简单易用' },
  '高性能': { filter: 'performance', label: '高性能' },
  '文档好': { filter: 'documented', label: '文档完善' },
  '社区活跃': { filter: 'activeCommunity', label: '社区活跃' },
};

const STAGE_PATTERNS = {
  prototype: ['原型', 'mvp', '验证', '快速上线', '尽快上线', 'demo', '试水'],
  growth: ['商用', '企业级', '规模化', '生产', '高可用', '合规', '长期维护'],
};

function preprocessQuery(rawQuery = '') {
  let normalized = String(rawQuery || '').trim();
  for (const [typo, fixed] of Object.entries(TYPO_FIXES)) {
    normalized = normalized.replaceAll(typo, fixed);
  }
  for (const word of NOISE_WORDS) {
    normalized = normalized.replaceAll(word, ' ');
  }
  normalized = normalized.replace(/\s+/g, ' ').trim();
  return {
    original: String(rawQuery || '').trim(),
    normalized,
    correctionsApplied: normalized !== String(rawQuery || '').trim(),
  };
}

function extractLanguages(query) {
  const lower = String(query || '').toLowerCase();
  const result = [];
  for (const [alias, language] of Object.entries(LANGUAGE_ALIASES)) {
    if (lower.includes(alias) && !result.includes(language)) {
      result.push(language);
    }
  }
  return result;
}

function extractLicense(query) {
  const lower = String(query || '').toLowerCase();
  const result = { preferred: null, excluded: [], isPermissive: false };

  for (const [alias, license] of Object.entries(LICENSE_ALIASES)) {
    if (!lower.includes(alias)) continue;
    if (license === '_permissive') {
      result.isPermissive = true;
      continue;
    }
    if (/不要|排除|不想要/.test(lower)) {
      result.excluded.push(license);
    } else {
      result.preferred = license;
    }
  }

  return result;
}

function extractScenarios(query) {
  const lower = String(query || '').toLowerCase();
  const scenarios = [];
  for (const [key, searchTerms] of Object.entries(SCENARIO_MAP)) {
    if (lower.includes(key) || searchTerms.some(term => lower.includes(term.toLowerCase()))) {
      scenarios.push({ label: key, searchTerms });
    }
  }
  if ((/数据抓取|网页抓取|内容抓取|信息抓取|网页采集|数据采集|爬虫/.test(String(query || ''))) && !scenarios.some(item => item.label === 'data_collection')) {
    scenarios.push({ label: 'data_collection', searchTerms: SCENARIO_MAP.data_collection });
  }
  return scenarios;
}

function extractQualities(query) {
  const result = [];
  const seen = new Set();
  for (const [keyword, info] of Object.entries(QUALITY_PATTERNS)) {
    if (String(query || '').includes(keyword) && !seen.has(info.filter)) {
      result.push(info);
      seen.add(info.filter);
    }
  }
  return result;
}

function detectStage(query) {
  const lower = String(query || '').toLowerCase();
  for (const pattern of STAGE_PATTERNS.prototype) {
    if (lower.includes(pattern.toLowerCase())) return 'prototype';
  }
  for (const pattern of STAGE_PATTERNS.growth) {
    if (lower.includes(pattern.toLowerCase())) return 'growth';
  }
  return 'unknown';
}

function extractStarsThreshold(query) {
  const lower = String(query || '').toLowerCase();
  let match = lower.match(/(\d+)\s*k?\s*stars?/);
  if (!match) return 0;
  return lower.includes('k') ? parseInt(match[1], 10) * 1000 : parseInt(match[1], 10);
}

function buildPreferredStack(languages, query) {
  const lower = String(query || '').toLowerCase();
  const preferredStack = { runtime: '', frontend: '', backend: '' };
  if (languages[0]) preferredStack.runtime = String(languages[0]).toLowerCase();
  if (lower.includes('react') || lower.includes('next')) preferredStack.frontend = 'react';
  if (lower.includes('vue') || lower.includes('nuxt')) preferredStack.frontend = 'vue';
  if (lower.includes('node') || lower.includes('express') || lower.includes('nestjs')) preferredStack.backend = 'node';
  if (lower.includes('python') || lower.includes('fastapi') || lower.includes('django')) preferredStack.backend = 'python';
  if (lower.includes('go')) preferredStack.backend = 'go';
  return preferredStack;
}

function buildSearchQuery(structured) {
  const {
    normalized,
    languages = [],
    scenarios = [],
    license = {},
    qualities = [],
    minStars = 0,
  } = structured;
  const parts = [];

  if (scenarios.length > 0) {
    parts.push(...scenarios.flatMap(item => item.searchTerms.slice(0, 2)));
  } else {
    parts.push(normalized);
  }

  if (languages[0]) parts.push(`language:${String(languages[0]).toLowerCase()}`);
  if (license.preferred && license.preferred !== '_permissive') {
    parts.push(`license:${String(license.preferred).toLowerCase()}`);
  }

  parts.push('archived:false');

  if (qualities.some(item => item.filter === 'activelyMaintained')) {
    const activeDate = new Date();
    activeDate.setDate(activeDate.getDate() - 180);
    parts.push(`pushed:>${activeDate.toISOString().slice(0, 10)}`);
  }

  if (minStars > 0) {
    parts.push(`stars:>=${Math.max(20, Math.floor(minStars * 0.5))}`);
  }

  const topic = scenarios[0]?.searchTerms?.[0];
  if (topic && /^[a-z0-9-]+$/i.test(topic)) {
    parts.push(`topic:${topic.toLowerCase()}`);
  }

  return [...new Set(parts.filter(Boolean))].join(' ').trim();
}

function buildSearchCandidates(structured, assisted = null) {
  const candidates = [];
  const normalized = String(structured?.normalized || '').trim();
  const scenarios = structured?.scenarios || [];
  const scenarioTerms = scenarios.flatMap(item => item.searchTerms || []).filter(Boolean);
  const primaryTerms = scenarioTerms.slice(0, 4);
  const language = structured?.languages?.[0];
  const permissive = structured?.license?.isPermissive;
  const qualityTerms = (structured?.qualities || []).map(item => String(item.label || item.filter || item).toLowerCase());
  const inferredComponents = assisted?.inferredComponents || [];
  const requiredCapabilities = structured?.requiredCapabilities || assisted?.inferredCapabilities || [];
  const deploymentPreferences = structured?.deploymentPreferences || assisted?.inferredDeployment || [];

  if (buildSearchQuery(structured)) candidates.push(buildSearchQuery(structured));

  if (primaryTerms.length > 0) {
    candidates.push(`${primaryTerms.slice(0, 2).join(' ')} open source`);
    candidates.push(`${primaryTerms.slice(0, 2).join(' ')} github`);
  }

  if (scenarios.some(item => item.label === 'rag')) {
    candidates.push('open source rag chatbot');
    candidates.push('rag knowledge base chat');
  }

  if (scenarios.some(item => item.label === 'data_collection')) {
    candidates.push('open source web scraper');
    candidates.push('web scraping framework');
    candidates.push('crawler scraper github');
    candidates.push('data extraction tool open source');
  }

  if (normalized.includes('后台') || normalized.includes('管理') || inferredComponents.includes('admin-dashboard')) {
    candidates.push('open source admin dashboard');
    candidates.push('admin dashboard react');
  }

  if (normalized.includes('客服') || inferredComponents.includes('chatbot')) {
    candidates.push('open source ai customer service chatbot');
  }

  if (normalized.includes('抓取') || normalized.includes('采集') || normalized.includes('爬虫')) {
    candidates.push('web scraper');
    candidates.push('crawler framework');
  }

  if (scenarios.some(item => item.label === 'saas') || inferredComponents.includes('multi-tenant')) {
    candidates.push('open source saas boilerplate');
    candidates.push('multi tenant admin dashboard');
  }

  if (requiredCapabilities.some(item => /auth|oauth|sso/i.test(item))) {
    candidates.push('open source auth oauth sso');
  }

  if (requiredCapabilities.some(item => /rag|knowledge|vector/i.test(item))) {
    candidates.push('rag knowledge base open source');
  }

  if (deploymentPreferences.some(item => /docker|容器|快速部署/i.test(item))) {
    candidates.push('docker deploy open source');
  }

  if (permissive) {
    candidates.push('apache mit open source chatbot');
  }

  if (language) {
    candidates.push(`${primaryTerms.slice(0, 2).join(' ') || normalized} language:${String(language).toLowerCase()}`);
  }

  if (qualityTerms.some(item => item.includes('auth'))) {
    candidates.push('open source auth sso dashboard');
  }

  if (normalized) candidates.push(normalized);
  if (assisted?.searchQueries?.length) candidates.push(...assisted.searchQueries);

  return candidates
    .map(item => String(item || '').trim())
    .filter(Boolean)
    .filter((item, index, list) => list.indexOf(item) === index)
    .slice(0, 8);
}

function estimateConfidence(structured) {
  let confidence = 0.35;
  if (structured.languages.length > 0) confidence += 0.15;
  if (structured.scenarios.length > 0) confidence += 0.2;
  if (structured.qualities.length > 0) confidence += 0.1;
  if (structured.stage !== 'unknown') confidence += 0.1;
  if (structured.license.preferred || structured.license.isPermissive) confidence += 0.1;
  return Math.min(0.95, Number(confidence.toFixed(2)));
}

export function parseNaturalLanguageQuery(rawQuery = '') {
  const safety = assessContentSafety(rawQuery);
  if (safety.contentSafetyViolation) {
    return {
      original: String(rawQuery || '').trim(),
      normalized: String(rawQuery || '').trim(),
      languages: [],
      license: { preferred: null, excluded: [], isPermissive: false },
      scenarios: [],
      qualities: [],
      painPoints: [],
      deploymentPreferences: [],
      complianceNeeds: [],
      requiredCapabilities: [],
      stage: 'unknown',
      minStars: 0,
      preferredStack: { runtime: '', frontend: '', backend: '' },
      constraints: {
        languages: [],
        license: { preferred: null, excluded: [], isPermissive: false },
        qualities: [],
        painPoints: [],
        deploymentPreferences: [],
        complianceNeeds: [],
        requiredCapabilities: [],
        minStars: 0,
        stage: 'unknown',
      },
      userTags: { domain: [], scenario: [] },
      searchQuery: '',
      searchCandidates: [],
      confidence: 0,
      semanticParse: null,
      ambiguityAnalysis: null,
      ...safety,
    };
  }

  const preprocessed = preprocessQuery(rawQuery);
  const languages = extractLanguages(preprocessed.normalized);
  const license = extractLicense(preprocessed.normalized);
  const scenarios = extractScenarios(preprocessed.normalized);
  const qualities = extractQualities(preprocessed.normalized);
  const stage = detectStage(preprocessed.normalized);
  const minStars = extractStarsThreshold(preprocessed.normalized);
  const preferredStack = buildPreferredStack(languages, preprocessed.normalized);

  const structured = {
    original: preprocessed.original,
    normalized: preprocessed.normalized,
    languages,
    license,
    scenarios,
    qualities,
    painPoints: [],
    deploymentPreferences: [],
    complianceNeeds: [],
    requiredCapabilities: [],
    stage,
    minStars,
    preferredStack,
    constraints: {
      languages,
      license,
      qualities,
      painPoints: [],
      deploymentPreferences: [],
      complianceNeeds: [],
      requiredCapabilities: [],
      minStars,
      stage,
    },
    userTags: {
      domain: scenarios.map(item => item.label),
      scenario: stage === 'unknown' ? [] : [stage],
    },
  };

  const parsed = {
    ...structured,
    searchQuery: buildSearchQuery(structured),
    searchCandidates: buildSearchCandidates(structured),
    confidence: estimateConfidence(structured),
  };

  return {
    ...parsed,
    ...buildSemanticParse(parsed),
    ...analyzeAmbiguity(rawQuery, parsed),
    ...safety,
  };
}

export async function parseNaturalLanguageQueryWithLLM(rawQuery = '', options = {}) {
  const base = parseNaturalLanguageQuery(rawQuery);
  if (base?.contentSafetyViolation) {
    return {
      ...base,
      llm: { used: false, reason: 'blocked_by_safety' },
    };
  }
  const enableLLM = options.enableLLM !== false;

  if (!enableLLM) {
    return {
      ...base,
      llm: { used: false, reason: 'disabled' },
    };
  }

  const assisted = await assistQueryParsing(rawQuery, base);
  if (!assisted) {
    return {
      ...base,
      llm: { used: false, reason: 'unavailable' },
    };
  }

  const mergedLanguages = base.languages.length > 0 ? base.languages : assisted.inferredLanguages;
  const mergedStage = base.stage !== 'unknown' ? base.stage : assisted.inferredStage;
  const mergedQualities = base.qualities.length > 0
    ? base.qualities
    : assisted.inferredQualities.map(label => ({ filter: label, label }));
  const mergedPainPoints = base.painPoints?.length > 0 ? base.painPoints : assisted.inferredPainPoints;
  const mergedDeployment = base.deploymentPreferences?.length > 0 ? base.deploymentPreferences : assisted.inferredDeployment;
  const mergedCompliance = base.complianceNeeds?.length > 0 ? base.complianceNeeds : assisted.inferredCompliance;
  const mergedCapabilities = base.requiredCapabilities?.length > 0 ? base.requiredCapabilities : assisted.inferredCapabilities;
  const merged = {
    ...base,
    languages: mergedLanguages,
    stage: mergedStage,
    qualities: mergedQualities,
    painPoints: mergedPainPoints,
    deploymentPreferences: mergedDeployment,
    complianceNeeds: mergedCompliance,
    requiredCapabilities: mergedCapabilities,
  };
  const searchCandidates = buildSearchCandidates(merged, assisted);

  const mergedResult = {
    ...base,
    languages: mergedLanguages,
    stage: mergedStage,
    qualities: mergedQualities,
    constraints: {
      ...base.constraints,
      languages: mergedLanguages,
      qualities: mergedQualities,
      painPoints: mergedPainPoints,
      deploymentPreferences: mergedDeployment,
      complianceNeeds: mergedCompliance,
      requiredCapabilities: mergedCapabilities,
      stage: mergedStage,
    },
    userTags: {
      ...(base.userTags || {}),
      domain: [
        ...new Set([
          ...((base.userTags?.domain) || []),
          ...(assisted.inferredDomains || []),
          ...(assisted.inferredComponents || []),
          ...(assisted.inferredCapabilities || []),
        ]),
      ],
      scenario: mergedStage === 'unknown' ? [] : [mergedStage],
    },
    searchCandidates,
    llm: {
      used: true,
      confidence: assisted.confidence,
      notes: assisted.notes,
    },
  };

  return {
    ...mergedResult,
    ...buildSemanticParse(mergedResult),
    ...analyzeAmbiguity(rawQuery, mergedResult),
  };
}

function buildSemanticParse(parsed = {}) {
  const domainValue = parsed?.scenarios?.[0]?.label || parsed?.userTags?.domain?.[0] || null;
  const qualityLabels = (parsed?.qualities || []).map(item => item?.label || item?.filter || item).filter(Boolean);
  const languageValue = (parsed?.languages || []).join('；') || null;
  const additional = [];
  if (parsed?.minStars > 0) additional.push(`Stars ≥ ${parsed.minStars}`);
  if (parsed?.license?.isPermissive) additional.push('商用友好协议');
  if (parsed?.license?.preferred) additional.push(parsed.license.preferred);
  if ((parsed?.painPoints || []).length > 0) additional.push(`核心痛点：${parsed.painPoints.join('、')}`);
  if ((parsed?.deploymentPreferences || []).length > 0) additional.push(`部署偏好：${parsed.deploymentPreferences.join('、')}`);
  if ((parsed?.complianceNeeds || []).length > 0) additional.push(`合规诉求：${parsed.complianceNeeds.join('、')}`);
  if ((parsed?.requiredCapabilities || []).length > 0) additional.push(`能力模块：${parsed.requiredCapabilities.join('、')}`);

  return {
    semanticParse: {
      coreScenario: {
        value: domainValue,
        confidence: domainValue ? parsed.confidence || 0.7 : 0.3,
        tagMapping: {
          domain: parsed?.userTags?.domain || [],
          scenario: parsed?.userTags?.scenario || [],
        },
      },
      startupStage: {
        value: parsed?.stage || 'unknown',
        confidence: parsed?.stage && parsed.stage !== 'unknown' ? 0.9 : 0.4,
        tagMapping: { stage: parsed?.userTags?.scenario || [] },
      },
      techConstraint: {
        value: languageValue
          ? `团队技术栈：${languageValue}${parsed?.license?.isPermissive ? '；商用友好协议' : ''}`
          : null,
        confidence: (parsed?.languages || []).length > 0 ? 0.88 : 0.45,
        filterMapping: {
          languages: parsed?.languages || [],
          license: parsed?.license || null,
        },
      },
      coreDemand: {
        value: [
          qualityLabels.length > 0 ? qualityLabels.join('、') : null,
          (parsed?.painPoints || []).length > 0 ? parsed.painPoints.join('、') : null,
        ].filter(Boolean).join('；') || null,
        confidence: (qualityLabels.length > 0 || (parsed?.painPoints || []).length > 0) ? 0.82 : 0.4,
        scoreMapping: {
          weight_lightweight: qualityLabels.some(item => /轻量/.test(item)) ? 0.8 : null,
          weight_deploySpeed: parsed?.stage === 'prototype' ? 0.75 : null,
        },
      },
      additionalDemand: {
        value: additional.length > 0 ? additional.join('；') : null,
        confidence: additional.length > 0 ? 0.78 : 0.35,
        stackMapping: {
          requireMinimalConfig: parsed?.stage === 'prototype' ? true : null,
          localDeployment: qualityLabels.some(item => /轻量/.test(item)) ? true : null,
        },
      },
      ambiguity: null,
    },
  };
}
