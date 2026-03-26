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

const SCENARIO_DEFINITIONS = {
  rag: {
    searchTerms: ['rag', 'retrieval-augmented', 'knowledge-base'],
    keywords: ['rag', '检索增强', '增强检索', '向量检索', '向量搜索', '语义检索', 'embedding', 'embeddings', '向量召回'],
  },
  agent: {
    searchTerms: ['agent', 'ai-agent', 'workflow'],
    keywords: ['agent', '智能体', '代理', '工作流 agent', 'agent workflow', '自动代理'],
  },
  saas: {
    searchTerms: ['saas', 'multi-tenant', 'billing'],
    keywords: ['saas', '多租户', '租户隔离', '订阅制', '多组织', '企业租户'],
  },
  knowledge_base: {
    searchTerms: ['knowledge-base', 'document-qa', 'vector-database'],
    keywords: ['知识库', '企业知识库', '内部知识库', '客服知识库', '文档库', '文档中心', '帮助中心', 'help center', '资料库', '知识管理', 'faq'],
  },
  'ai-customer-service': {
    searchTerms: ['customer-support', 'chatbot', 'helpdesk'],
    keywords: ['客服', '智能客服', '在线客服', '客户支持', '售后', '客服机器人', 'support bot', 'helpdesk', '工单', 'ticket'],
  },
  data_collection: {
    searchTerms: ['web-scraping', 'scraper', 'crawler', 'spider', 'data-extraction'],
    keywords: ['数据抓取', '网页抓取', '内容抓取', '信息抓取', '网页采集', '数据采集', '爬虫', 'scraper', 'crawler', 'spider'],
  },
  data_dashboard: {
    searchTerms: ['dashboard', 'analytics', 'data-visualization'],
    keywords: ['数据仪表盘', '仪表盘', '数据看板', '运营看板', '图表看板', '报表', '数据报表', '可视化', '商业智能', 'bi', 'dashboard', 'analytics', 'chart'],
  },
  admin: {
    searchTerms: ['admin', 'dashboard', 'management-system'],
    keywords: ['后台', '管理后台', '后台管理', '控制台', '管理系统', 'admin', 'dashboard'],
  },
  auth: {
    searchTerms: ['authentication', 'auth', 'oauth', 'sso'],
    keywords: ['认证', '鉴权', '权限', '权限控制', '登录', 'oauth', 'sso', 'rbac', '单点登录'],
  },
  payment: {
    searchTerms: ['payment', 'billing', 'stripe'],
    keywords: ['支付', '计费', '账单', 'billing', 'stripe', '订阅支付'],
  },
  frontend: {
    searchTerms: ['react', 'vue', 'nextjs', 'frontend'],
    keywords: ['前端', 'react', 'vue', 'next', 'nextjs', 'nuxt', '网页端'],
  },
  backend: {
    searchTerms: ['backend', 'api', 'server', 'microservice'],
    keywords: ['后端', '接口服务', 'api 服务', 'server', '微服务', '服务端'],
  },
  database: {
    searchTerms: ['database', 'postgres', 'mysql', 'redis', 'sqlite'],
    keywords: ['数据库', 'postgres', 'mysql', 'redis', 'sqlite', '向量数据库'],
  },
  deployment: {
    searchTerms: ['docker', 'kubernetes', 'deploy', 'devops'],
    keywords: ['部署', 'docker', '容器', 'kubernetes', 'k8s', 'devops', '私有化', 'self-hosted', 'self hosted', '本地部署'],
  },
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

const PAIN_POINT_PATTERNS = {
  cost: ['低成本', '预算有限', '控制成本', '降本', '便宜', '省钱'],
  speed: ['快速上线', '尽快上线', '快速落地', '快速接入', '尽快验证', '马上可用', '快速集成'],
  learning: ['简单', '易用', '低学习成本', '易上手', '接入简单', '配置简单'],
  compliance: ['商用', '合规', '权限控制', '数据安全', '审计', '私有化'],
  scale: ['可扩展', '高并发', '规模化', '长期演进', '稳定支撑'],
};

const DEPLOYMENT_PATTERNS = {
  'self-hosted': ['私有化', '自部署', 'self-hosted', 'self hosted', '本地部署', '离线部署'],
  docker: ['docker', '容器部署', 'docker compose'],
  kubernetes: ['kubernetes', 'k8s'],
  serverless: ['serverless', '无服务器'],
};

const COMPLIANCE_PATTERNS = {
  'commercial-friendly': ['商用友好', '可商用', '商用'],
  privacy: ['数据安全', '隐私', '私有化', '本地部署'],
  'permission-control': ['权限控制', 'rbac', '单点登录', '审计'],
};

const CAPABILITY_PATTERNS = {
  'knowledge-base': ['知识库', '企业知识库', '内部知识库', '帮助中心', 'help center', '知识管理'],
  'document-qa': ['文档问答', '文档检索', '文件问答', 'pdf 问答', 'pdf问答', 'faq', '问答知识库'],
  rag: ['rag', '检索增强', '增强检索', '语义检索', '向量检索', 'embedding', 'embeddings'],
  chatbot: ['聊天机器人', '客服机器人', '智能客服', '对话机器人', '在线客服', '客户支持', '工单', 'ticket', 'helpdesk'],
  search: ['搜索', '检索', '全文检索'],
  api: ['api', '接口', '开放接口'],
  sdk: ['sdk'],
  widget: ['嵌入', '嵌到', '挂件', 'widget', '聊天窗口', 'chat widget', '网页挂件'],
  auth: ['认证', '鉴权', '权限', '权限控制', 'oauth', 'sso', 'rbac', '单点登录'],
  workflow: ['工作流', '流程编排', '审批流'],
  'multi-tenant': ['多租户', '租户隔离'],
  billing: ['支付', '计费', '账单', '订阅'],
  cms: ['cms', '内容管理', '文章管理'],
  crawler: ['抓取', '采集', '爬虫'],
  dashboard: ['数据仪表盘', '仪表盘', '数据看板', '运营看板', 'dashboard', 'analytics dashboard', 'bi'],
  visualization: ['图表', '图表可视化', '数据可视化', '报表', '图形报表', 'chart', 'visualization', 'analytics'],
};

const CAPABILITY_SEARCH_TERMS = {
  'knowledge-base': ['knowledge-base', 'knowledge-management'],
  'document-qa': ['document-qa', 'document-search'],
  rag: ['rag', 'retrieval-augmented'],
  chatbot: ['chatbot', 'customer-support'],
  search: ['search', 'full-text-search'],
  api: ['api'],
  sdk: ['sdk'],
  widget: ['widget', 'embed'],
  auth: ['auth', 'oauth', 'rbac'],
  workflow: ['workflow'],
  'multi-tenant': ['multi-tenant'],
  billing: ['billing'],
  cms: ['cms'],
  crawler: ['crawler'],
  dashboard: ['dashboard', 'analytics-dashboard'],
  visualization: ['data-visualization', 'chart'],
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

function includesAny(text, phrases = []) {
  const source = String(text || '');
  const lower = source.toLowerCase();
  return phrases.some(phrase => {
    const candidate = String(phrase || '').trim();
    if (!candidate) return false;
    return source.includes(candidate) || lower.includes(candidate.toLowerCase());
  });
}

function extractPatternValues(query, patternMap = {}) {
  const result = [];
  for (const [key, patterns] of Object.entries(patternMap)) {
    if (includesAny(query, patterns)) result.push(key);
  }
  return result;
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

function extractRequiredCapabilities(query) {
  return extractPatternValues(query, CAPABILITY_PATTERNS);
}

function extractPainPoints(query) {
  return extractPatternValues(query, PAIN_POINT_PATTERNS);
}

function extractDeploymentPreferences(query) {
  return extractPatternValues(query, DEPLOYMENT_PATTERNS);
}

function isRagExcludedByNegation(rawQuery = '') {
  const q = ` ${String(rawQuery || '').toLowerCase()} `;

  const patterns = [
    // "连RAG都不是"
    /连\s*(?:rag|r\s*\.\s*a\s*\.\s*g|retrieval-augmented)\s*都\s*不\s*是/i,
    // "不是RAG / 非RAG"
    /(?:不是|非)\s*(?:rag|r\s*\.\s*a\s*\.\s*g|retrieval-augmented)/i,
    // "不要/不需要/不用/排除/不想要/拒绝 RAG"
    /(不要|不需要|不用|排除|不想要|拒绝)\s*(?:rag|r\s*\.\s*a\s*\.\s*g|retrieval-augmented)/i,
    // "不要向量检索/不做语义检索/不需要embedding/不做语义搜索"
    /(不要|不需要|不用|排除|不想要|拒绝).{0,18}(?:检索增强|向量检索|语义检索|embedding|embeddings|向量数据库|retrieval-augmented)/i,
  ];

  return patterns.some(re => re.test(q));
}

function extractComplianceNeeds(query, license = {}) {
  const result = extractPatternValues(query, COMPLIANCE_PATTERNS);
  if (license?.isPermissive || license?.preferred) {
    result.push('commercial-friendly');
  }
  return [...new Set(result)];
}

function extractScenarios(query, requiredCapabilities = [], deploymentPreferences = []) {
  const scenarios = [];
  for (const [key, definition] of Object.entries(SCENARIO_DEFINITIONS)) {
    if (includesAny(query, [key, ...(definition.keywords || []), ...(definition.searchTerms || [])])) {
      scenarios.push({ label: key, searchTerms: definition.searchTerms });
    }
  }
  if (requiredCapabilities.includes('knowledge-base') || requiredCapabilities.includes('document-qa')) {
    scenarios.push({ label: 'knowledge_base', searchTerms: SCENARIO_DEFINITIONS.knowledge_base.searchTerms });
  }
  if (requiredCapabilities.includes('rag')) {
    scenarios.push({ label: 'rag', searchTerms: SCENARIO_DEFINITIONS.rag.searchTerms });
  }
  if (requiredCapabilities.includes('chatbot') && includesAny(query, ['客服', '支持', 'support', '聊天', '工单', 'ticket', 'helpdesk'])) {
    scenarios.push({ label: 'ai-customer-service', searchTerms: SCENARIO_DEFINITIONS['ai-customer-service'].searchTerms });
  }
  if (requiredCapabilities.includes('auth')) {
    scenarios.push({ label: 'auth', searchTerms: SCENARIO_DEFINITIONS.auth.searchTerms });
  }
  if (requiredCapabilities.includes('multi-tenant')) {
    scenarios.push({ label: 'saas', searchTerms: SCENARIO_DEFINITIONS.saas.searchTerms });
  }
  if (requiredCapabilities.includes('dashboard') || requiredCapabilities.includes('visualization')) {
    scenarios.push({ label: 'data_dashboard', searchTerms: SCENARIO_DEFINITIONS.data_dashboard.searchTerms });
  }
  if (deploymentPreferences.includes('self-hosted') || deploymentPreferences.includes('docker') || deploymentPreferences.includes('kubernetes')) {
    scenarios.push({ label: 'deployment', searchTerms: SCENARIO_DEFINITIONS.deployment.searchTerms });
  }
  const uniqueScenarios = scenarios.filter((item, index, list) => list.findIndex(candidate => candidate.label === item.label) === index);
  return prioritizeScenarios(uniqueScenarios, query, requiredCapabilities);
}

function scoreScenarioPriority(label, query = '', requiredCapabilities = []) {
  const capabilities = Array.isArray(requiredCapabilities) ? requiredCapabilities.map(item => String(item || '').toLowerCase()) : [];
  const hasDashboard = includesAny(query, ['仪表盘', '数据看板', '运营看板', '报表', '图表', '可视化', 'dashboard', 'analytics', 'bi']);
  const hasSaas = includesAny(query, ['saas', '多租户', '租户', '商家']) || capabilities.includes('multi-tenant');
  const hasHelpCenter = includesAny(query, ['知识库', '帮助中心', 'help center', 'faq', '文档', '搜文档', '文档搜索', '全文检索', '自助']);
  const hasTicket = includesAny(query, ['工单', 'ticket', 'helpdesk']);
  const hasSupportWorkspace = includesAny(query, ['客服', '智能客服', '在线客服', '人工客服', '坐席', '会话', '聊天机器人', 'chatbot', 'chat widget', '公众号', '微信']);
  const helpCenterFallbackTicket = hasHelpCenter && hasTicket && !hasSupportWorkspace;

  switch (label) {
    case 'data_dashboard':
      return (hasDashboard ? 5 : 0)
        + (hasSaas && hasDashboard ? 4 : 0)
        + (capabilities.includes('dashboard') ? 2 : 0)
        + (capabilities.includes('visualization') ? 1 : 0);
    case 'saas':
      return (hasSaas ? 4 : 0)
        + (hasSaas && hasDashboard ? 1 : 0)
        + (capabilities.includes('multi-tenant') ? 2 : 0);
    case 'knowledge_base':
      return (hasHelpCenter ? 5 : 0)
        + (helpCenterFallbackTicket ? 4 : 0)
        + (capabilities.includes('knowledge-base') ? 2 : 0)
        + (capabilities.includes('document-qa') ? 1 : 0)
        + (capabilities.includes('search') ? 1 : 0);
    case 'ai-customer-service':
      return (hasSupportWorkspace ? 6 : 0)
        + (hasTicket ? 1 : 0)
        + (capabilities.includes('chatbot') ? (hasSupportWorkspace ? 2 : 0) : 0)
        - (helpCenterFallbackTicket ? 4 : 0);
    default:
      return 0;
  }
}

function prioritizeScenarios(scenarios = [], query = '', requiredCapabilities = []) {
  return [...scenarios]
    .map((item, index) => ({
      ...item,
      __score: scoreScenarioPriority(item?.label, query, requiredCapabilities),
      __index: index,
    }))
    .sort((a, b) => {
      if (b.__score !== a.__score) return b.__score - a.__score;
      return a.__index - b.__index;
    })
    .map(({ __score, __index, ...item }) => item);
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

function buildCoreSearchTerms(structured = {}) {
  const terms = [];
  const scenarios = structured?.scenarios || [];
  const requiredCapabilities = structured?.requiredCapabilities || [];
  const deploymentPreferences = structured?.deploymentPreferences || [];

  if (scenarios.length > 0) {
    scenarios.forEach(item => {
      (item.searchTerms || []).slice(0, 2).forEach(term => terms.push(term));
    });
  }

  requiredCapabilities.forEach(capability => {
    (CAPABILITY_SEARCH_TERMS[capability] || [capability]).slice(0, 2).forEach(term => terms.push(term));
  });

  if (deploymentPreferences.includes('self-hosted')) {
    terms.push('self-hosted');
  }

  return [...new Set(terms.filter(Boolean))];
}

function buildSearchQuery(structured) {
  const {
    normalized,
    languages = [],
    scenarios = [],
    license = {},
    qualities = [],
    minStars = 0,
    requiredCapabilities = [],
    deploymentPreferences = [],
  } = structured;
  const parts = [];
  const coreTerms = buildCoreSearchTerms({
    scenarios,
    requiredCapabilities,
    deploymentPreferences,
  });

  if (coreTerms.length > 0) {
    parts.push(...coreTerms.slice(0, 4));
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

  const topic = scenarios[0]?.searchTerms?.[0] || coreTerms[0];
  if (topic && /^[a-z0-9-]+$/i.test(topic)) {
    parts.push(`topic:${topic.toLowerCase()}`);
  }

  return [...new Set(parts.filter(Boolean))].join(' ').trim();
}

function buildSearchCandidates(structured, assisted = null) {
  const candidates = [];
  const normalized = String(structured?.normalized || '').trim();
  const scenarios = structured?.scenarios || [];
  const scenarioTerms = buildCoreSearchTerms(structured);
  const primaryTerms = scenarioTerms.slice(0, 4);
  const language = structured?.languages?.[0];
  const permissive = structured?.license?.isPermissive;
  const qualityTerms = (structured?.qualities || []).map(item => String(item.label || item.filter || item).toLowerCase());
  const inferredComponents = assisted?.inferredComponents || [];
  const requiredCapabilities = structured?.requiredCapabilities || assisted?.inferredCapabilities || [];
  const deploymentPreferences = structured?.deploymentPreferences || assisted?.inferredDeployment || [];
  const complianceNeeds = structured?.complianceNeeds || assisted?.inferredCompliance || [];
  const isDashboard =
    scenarios.some(item => item.label === 'data_dashboard') ||
    requiredCapabilities.includes('dashboard') ||
    requiredCapabilities.includes('visualization');
  const isKnowledge =
    scenarios.some(item => item.label === 'knowledge_base') ||
    requiredCapabilities.includes('knowledge-base') ||
    requiredCapabilities.includes('document-qa');
  const isRag = scenarios.some(item => item.label === 'rag') || requiredCapabilities.includes('rag');

  if (buildSearchQuery(structured)) candidates.push(buildSearchQuery(structured));

  if (primaryTerms.length > 0) {
    candidates.push(`${primaryTerms.slice(0, 2).join(' ')} open source`);
    candidates.push(`${primaryTerms.slice(0, 2).join(' ')} github`);
  }

  if (scenarios.some(item => item.label === 'rag') || requiredCapabilities.includes('rag')) {
    candidates.push('open source rag chatbot');
    candidates.push('rag knowledge base chat');
    candidates.push('open source rag knowledge base');
  }

  if (scenarios.some(item => item.label === 'knowledge_base') || requiredCapabilities.includes('knowledge-base') || requiredCapabilities.includes('document-qa')) {
    candidates.push('open source knowledge base');
    candidates.push('open source document qa');
    candidates.push('self hosted knowledge base');
    candidates.push('knowledge base api open source');
  }

  if (scenarios.some(item => item.label === 'data_collection')) {
    candidates.push('open source web scraper');
    candidates.push('web scraping framework');
    candidates.push('crawler scraper github');
    candidates.push('data extraction tool open source');
  }

  if (scenarios.some(item => item.label === 'data_dashboard') || requiredCapabilities.includes('dashboard') || requiredCapabilities.includes('visualization')) {
    candidates.push('open source analytics dashboard');
    candidates.push('open source data dashboard');
    candidates.push('open source business intelligence dashboard');
    candidates.push('open source chart dashboard');
  }

  if (normalized.includes('后台') || normalized.includes('管理') || inferredComponents.includes('admin-dashboard')) {
    candidates.push('open source admin dashboard');
    candidates.push('admin dashboard react');
  }

  if (normalized.includes('仪表盘') || normalized.includes('看板') || normalized.includes('报表') || normalized.includes('可视化') || normalized.includes('analytics') || normalized.includes('dashboard')) {
    candidates.push('analytics dashboard open source');
    candidates.push('embedded analytics dashboard');
    candidates.push('react chart dashboard open source');
  }

  if (normalized.includes('客服') || inferredComponents.includes('chatbot') || requiredCapabilities.includes('chatbot')) {
    candidates.push('open source ai customer service chatbot');
    candidates.push('customer support knowledge base open source');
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
    if (isDashboard) {
      candidates.push('dashboard auth oauth sso');
      candidates.push('dashboard rbac auth open source');
    } else {
      candidates.push('open source auth oauth sso');
    }
  }

  if (requiredCapabilities.some(item => /rag|knowledge|vector/i.test(item))) {
    candidates.push('rag knowledge base open source');
  }

  if (requiredCapabilities.includes('document-qa')) {
    candidates.push('document qa knowledge base');
  }

  if (requiredCapabilities.includes('widget')) {
    if (isDashboard) {
      candidates.push('embeddable dashboard widget');
    } else if (isKnowledge || isRag) {
      candidates.push('chat widget knowledge base');
    } else {
      candidates.push('embeddable widget sdk');
    }
  }

  if (requiredCapabilities.includes('api') || requiredCapabilities.includes('sdk')) {
    if (isDashboard) {
      candidates.push('embedded analytics sdk');
      candidates.push('dashboard api sdk');
    } else if (isKnowledge || isRag) {
      candidates.push('knowledge base api sdk');
    } else {
      candidates.push('open source api sdk');
    }
  }

  if (deploymentPreferences.some(item => /docker|容器|快速部署/i.test(item))) {
    candidates.push('docker deploy open source');
  }

  if (deploymentPreferences.includes('self-hosted')) {
    candidates.push('self hosted open source');
  }

  if (permissive) {
    candidates.push('apache mit open source chatbot');
    candidates.push('apache mit open source knowledge base');
  }

  if (language) {
    candidates.push(`${primaryTerms.slice(0, 2).join(' ') || normalized} language:${String(language).toLowerCase()}`);
  }

  if (qualityTerms.some(item => item.includes('auth'))) {
    candidates.push('open source auth sso dashboard');
  }

  if (complianceNeeds.includes('permission-control')) {
    if (isDashboard) {
      candidates.push('dashboard rbac auth open source');
    } else if (isKnowledge || isRag) {
      candidates.push('knowledge base rbac');
    } else {
      candidates.push('open source auth rbac');
    }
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
  if ((structured.requiredCapabilities || []).length > 0) confidence += 0.1;
  if ((structured.deploymentPreferences || []).length > 0) confidence += 0.05;
  if ((structured.complianceNeeds || []).length > 0) confidence += 0.05;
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
  const requiredCapabilities = extractRequiredCapabilities(preprocessed.normalized);
  const painPoints = extractPainPoints(preprocessed.normalized);
  const deploymentPreferences = extractDeploymentPreferences(preprocessed.normalized);
  const complianceNeeds = extractComplianceNeeds(preprocessed.normalized, license);
  const excludeRag = isRagExcludedByNegation(preprocessed.original || rawQuery || '');
  const cleanedCapabilities = excludeRag
    ? requiredCapabilities.filter(c => c !== 'rag')
    : requiredCapabilities;
  const scenarios = excludeRag
    ? extractScenarios(preprocessed.normalized, cleanedCapabilities, deploymentPreferences).filter(s => s.label !== 'rag')
    : extractScenarios(preprocessed.normalized, requiredCapabilities, deploymentPreferences);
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
    painPoints,
    deploymentPreferences,
    complianceNeeds,
    requiredCapabilities: cleanedCapabilities,
    stage,
    minStars,
    preferredStack,
    constraints: {
      languages,
      license,
      qualities,
      painPoints,
      deploymentPreferences,
      complianceNeeds,
      requiredCapabilities: cleanedCapabilities,
      minStars,
      stage,
    },
    userTags: {
      domain: [
        ...new Set([
          ...scenarios.map(item => item.label),
          ...cleanedCapabilities,
        ]),
      ],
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
  const mergedScenarios = extractScenarios(rawQuery, mergedCapabilities, mergedDeployment);
  const merged = {
    ...base,
    languages: mergedLanguages,
    scenarios: mergedScenarios,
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
    scenarios: mergedScenarios,
    stage: mergedStage,
    qualities: mergedQualities,
    painPoints: mergedPainPoints,
    deploymentPreferences: mergedDeployment,
    complianceNeeds: mergedCompliance,
    requiredCapabilities: mergedCapabilities,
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
          ...mergedScenarios.map(item => item.label),
          ...mergedCapabilities,
          ...((base.userTags?.domain) || []).filter(item =>
            mergedScenarios.some(candidate => candidate.label === item) || mergedCapabilities.includes(item)
          ),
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
