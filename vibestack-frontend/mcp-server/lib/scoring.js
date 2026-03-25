/**
 * VibeStack 统一评分算法 — Node.js 版
 * 与前端保持同一套 11 维评分与 breakdown 结构。
 */

export const DIMENSIONS = {
  stars: { weight: 0.10, label: 'Stars', icon: '★' },
  updateFrequency: { weight: 0.15, label: '更新频率', icon: '' },
  issueActivity: { weight: 0.10, label: 'Issue 活跃度', icon: '' },
  license: { weight: 0.15, label: '许可证', icon: '' },
  documentation: { weight: 0.08, label: '文档质量', icon: '' },
  maintainers: { weight: 0.05, label: '维护者', icon: '' },
  releaseFrequency: { weight: 0.08, label: 'Release 频率', icon: '' },
  security: { weight: 0.08, label: '安全性', icon: '' },
  startupFit: { weight: 0.08, label: '创业适配度', icon: '' },
  vibeFriendly: { weight: 0.08, label: 'Vibe 友好度', icon: '' },
  compatibility: { weight: 0.05, label: '兼容性', icon: '' },
};

const IDEA_STOPWORDS = new Set([
  '做', '一个', '项目', '产品', '需要', '想做', '用于', '系统', '平台', '方案',
  'saas', 'app', 'web', 'tool', 'tools', 'with', 'for', 'the', 'and', 'or',
]);

export function calculateScore(repo, startupIdea = '', preferredStack = {}, context = {}) {
  const normalized = normalizeRepoInput(repo);
  const details = normalized.details;
  const extras = normalized.extras;
  const scores = {};
  const stage = context?.stage || 'unknown';
  const weights = getDynamicWeights(stage);

  scores.stars = calculateStarsScore(details);
  scores.updateFrequency = calculateUpdateFrequencyScore(details);
  scores.issueActivity = calculateIssueActivityScore(details, extras);
  scores.license = calculateLicenseScore(details);
  scores.documentation = calculateDocumentation(details, extras);
  scores.maintainers = calculateMaintainersScore(details, extras);
  scores.releaseFrequency = calculateReleaseFrequencyScore(details, extras);
  scores.security = calculateSecurity(details, extras);
  scores.startupFit = calculateStartupFit(details, startupIdea, context?.entrepreneurProfile || {});
  scores.vibeFriendly = calculateVibeFriendlyScore(details);
  scores.compatibility = calculateCompatibility(details, extras, preferredStack);

  let weightedScore = 0;
  Object.keys(DIMENSIONS).forEach(key => {
    weightedScore += (scores[key] || 0) * (weights[key]?.weight || 0);
  });

  const synergyBonus = calculateSynergyBonus(scores, stage);
  const rawTotal = weightedScore + synergyBonus;
  const baseTotal = roundScore(Math.min(10, Math.max(0, rawTotal)), 1);

  const dimensions = {
    ...scores,
    update: scores.updateFrequency,
    contributors: scores.maintainers,
    releases: scores.releaseFrequency,
  };

  return {
    total: baseTotal,
    baseTotal,
    finalTotal: baseTotal,
    dimensions,
    weights: Object.fromEntries(Object.entries(weights).map(([key, value]) => [key, roundScore(value.weight, 4)])),
    breakdown: {
      weightedScore: roundScore(weightedScore),
      synergyBonus: roundScore(synergyBonus),
      preferenceBonus: 0,
      penalty: 0,
      baseTotal,
      finalTotal: baseTotal,
    },
    bonuses: {
      synergy: roundScore(synergyBonus),
      preference: 0,
    },
    stage,
    level: getScoreLevel(baseTotal),
  };
}

export function quickScore(repo, startupIdea = '', preferredStack = {}, context = {}) {
  return {
    ...calculateScore(repo, startupIdea, preferredStack, context),
    isQuick: true,
  };
}

export function getScoreLevel(score) {
  if (score >= 8) return { level: '强烈推荐', color: '#10b981', class: 'excellent' };
  if (score >= 6) return { level: '推荐', color: '#3b82f6', class: 'good' };
  if (score >= 4) return { level: '谨慎考虑', color: '#f59e0b', class: 'average' };
  return { level: '不推荐', color: '#ef4444', class: 'poor' };
}

function normalizeRepoInput(repo) {
  if (repo && repo.details) {
    return {
      details: repo.details,
      extras: {
        contributors: Array.isArray(repo.contributors) ? repo.contributors : [],
        releases: Array.isArray(repo.releases) ? repo.releases : [],
        issues: Array.isArray(repo.issues) ? repo.issues : [],
        readme: repo.readme || null,
      },
    };
  }

  return {
    details: repo || {},
    extras: {
      contributors: [],
      releases: [],
      issues: [],
      readme: null,
    },
  };
}

function getDynamicWeights(stage = 'unknown') {
  const weights = JSON.parse(JSON.stringify(DIMENSIONS));
  if (stage === 'prototype') {
    weights.compatibility.weight = 0.08;
    weights.vibeFriendly.weight = 0.10;
    weights.documentation.weight = 0.10;
    weights.stars.weight = 0.07;
    weights.maintainers.weight = 0.03;
  } else if (stage === 'growth') {
    weights.security.weight = 0.11;
    weights.releaseFrequency.weight = 0.10;
    weights.license.weight = 0.16;
    weights.maintainers.weight = 0.07;
    weights.vibeFriendly.weight = 0.06;
  }
  const total = Object.values(weights).reduce((sum, item) => sum + item.weight, 0);
  Object.values(weights).forEach(item => { item.weight = item.weight / total; });
  return weights;
}

function calculateStarsScore(repo) {
  const stars = repo.stargazers_count || 0;
  if (stars <= 0) return 1;
  return Math.min(10, Math.round(Math.log10(stars + 1) * 3));
}

function calculateUpdateFrequencyScore(repo) {
  if (!repo.pushed_at) return 2;
  const daysAgo = (Date.now() - new Date(repo.pushed_at)) / 86400000;
  if (daysAgo <= 7) return 10;
  if (daysAgo <= 30) return 9;
  if (daysAgo <= 90) return 7;
  if (daysAgo <= 180) return 5;
  if (daysAgo <= 365) return 3;
  return 1;
}

function calculateIssueActivityScore(repo, extras) {
  const issues = Array.isArray(extras.issues) ? extras.issues.filter(issue => !issue.pull_request) : [];
  if (issues.length === 0) return (repo.open_issues_count || 0) > 0 ? 5 : 6;
  const withComments = issues.filter(issue => (issue.comments || 0) > 0).length;
  return Math.max(2, Math.min(10, Math.round((withComments / issues.length) * 10)));
}

function calculateLicenseScore(repo) {
  const compatible = ['mit', 'apache-2.0', 'bsd-3-clause', 'isc', 'unlicense'];
  const licenseName = (repo.license?.spdx_id || '').toLowerCase();
  if (!licenseName) return 2;
  if (compatible.includes(licenseName)) return 10;
  if (licenseName.includes('gpl') || licenseName.includes('agpl')) return 2;
  if (licenseName.includes('lgpl')) return 4;
  return 6;
}

function calculateDocumentation(repo, extras) {
  const readme = String(extras?.readme?.decoded_content || '');
  const description = String(repo?.description || '');
  const content = `${readme}\n${description}`.toLowerCase();
  let score = 1.5;
  if (readme.length > 5000) score += 2.0;
  else if (readme.length > 2000) score += 1.5;
  else if (readme.length > 800) score += 1.0;
  else if (readme.length > 200) score += 0.5;

  const features = [
    /getting started|quick start|快速开始/i,
    /install|installation|安装/i,
    /api|reference|接口说明|openapi|swagger/i,
    /deploy|deployment|部署/i,
    /example|examples|usage|示例|用法/i,
  ];
  score += features.reduce((sum, regex) => sum + (regex.test(content) ? 1.2 : 0), 0);
  const headings = (readme.match(/^#{1,3}\s+/gm) || []).length;
  const codeBlocks = Math.floor((readme.match(/```/g) || []).length / 2);
  if (headings >= 4) score += 0.8;
  if (codeBlocks >= 2) score += 0.7;
  return Math.max(1, Math.min(10, roundScore(score, 1)));
}

function calculateMaintainersScore(repo, extras) {
  const contributorCount = Array.isArray(extras.contributors) ? extras.contributors.length : 0;
  if (contributorCount >= 20) return 10;
  if (contributorCount >= 10) return 8;
  if (contributorCount >= 5) return 6;
  if (contributorCount >= 2) return 4;
  const forks = repo.forks_count || 0;
  if (forks >= 100) return 6;
  if (forks >= 10) return 4;
  return 2;
}

function calculateReleaseFrequencyScore(repo, extras) {
  const releases = Array.isArray(extras.releases) ? extras.releases : [];
  if (releases.length > 0) {
    const oneYearAgo = new Date();
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
    const recentCount = releases.filter(release => new Date(release.published_at || release.created_at) > oneYearAgo).length;
    if (recentCount >= 12) return 10;
    if (recentCount >= 6) return 8;
    if (recentCount >= 3) return 6;
    if (recentCount >= 1) return 4;
    return 2;
  }

  const daysSinceUpdate = (Date.now() - new Date(repo.pushed_at)) / 86400000;
  if (daysSinceUpdate <= 90) return 7;
  if (daysSinceUpdate <= 180) return 5;
  return 3;
}

function calculateSecurity(repo, extras = {}) {
  const readme = String(extras?.readme?.decoded_content || '').toLowerCase();
  const issues = Array.isArray(extras?.issues) ? extras.issues.filter(issue => !issue.pull_request) : [];
  const releases = Array.isArray(extras?.releases) ? extras.releases : [];
  const text = [repo.name || '', repo.description || '', readme].join(' ').toLowerCase();
  let score = 4.5;

  if (/security policy|responsible disclosure|vulnerability/i.test(text)) score += 2.0;
  if (repo.security_and_analysis) score += 1.0;

  const oneYearAgo = new Date();
  oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
  const recentReleases = releases.filter(release => {
    const dt = new Date(release.published_at || release.created_at);
    return !Number.isNaN(dt.getTime()) && dt > oneYearAgo;
  }).length;
  if (recentReleases >= 4) score += 1.0;
  else if (recentReleases === 0) score -= 0.5;

  const securityIssues = issues.filter(issue =>
    /(security|cve|vulnerability|xss|csrf|injection|auth bypass)/i.test(`${issue.title || ''} ${issue.body || ''}`)
  );
  if (securityIssues.length > 0) {
    const ratio = securityIssues.filter(issue => (issue.comments || 0) > 0).length / securityIssues.length;
    if (ratio >= 0.7) score += 0.8;
    else if (ratio < 0.3) score -= 0.8;
  }

  if (repo.archived) score -= 3.0;
  if (repo.disabled) score -= 3.5;
  return Math.max(1, Math.min(10, roundScore(score, 1)));
}

function extractRepoTags(repo, startupIdea = '') {
  const text = [
    repo?.name || '',
    repo?.description || '',
    Array.isArray(repo?.topics) ? repo.topics.join(' ') : '',
    startupIdea || '',
  ].join(' ').toLowerCase();

  const tags = { domains: new Set(), functions: new Set(), scenarios: new Set() };
  if (/(rag|retrieval|knowledge-base|knowledge graph|document-qa|vector-store)/i.test(text)) tags.domains.add('rag');
  if (/(agent|autonomous-agent|workflow-agent|multi-agent)/i.test(text)) tags.domains.add('agent');
  if (/(saas|billing|subscription|multi-tenant|admin|dashboard)/i.test(text)) tags.domains.add('saas');
  if (/(ai|llm|machine-learning|deep-learning|model|embedding)/i.test(text)) tags.domains.add('ai_ml');

  if (/(vector|embedding|chroma|milvus|pinecone|weaviate|faiss)/i.test(text)) tags.functions.add('vector_db');
  if (/(api|rest|graphql|sdk|gateway|endpoint)/i.test(text)) tags.functions.add('api');
  if (/(auth|oauth|sso|jwt|authentication|authorization)/i.test(text)) tags.functions.add('auth');
  if (/(deploy|docker|kubernetes|helm|terraform|ci\/cd|vercel|netlify)/i.test(text)) tags.functions.add('deployment');

  if (/(mvp|startup|boilerplate|starter|template|quick start)/i.test(text)) tags.scenarios.add('startup');
  if (/(production|enterprise|scalable|reliable|high availability|observability)/i.test(text)) tags.scenarios.add('production');

  return {
    domains: [...tags.domains],
    functions: [...tags.functions],
    scenarios: [...tags.scenarios],
  };
}

function calculateStartupFit(repo, startupIdea, entrepreneurProfile = {}) {
  if (!startupIdea || !String(startupIdea).trim()) return 5;
  const repoText = [
    repo?.name || '',
    repo?.description || '',
    Array.isArray(repo?.topics) ? repo.topics.join(' ') : '',
  ].join(' ').toLowerCase();
  const repoTags = extractRepoTags(repo);
  const ideaTags = extractRepoTags({}, startupIdea);
  const idea = String(startupIdea || '').toLowerCase();
  let score = 2.5;

  const domainMatches = repoTags.domains.filter(tag => ideaTags.domains.includes(tag)).length;
  const functionMatches = repoTags.functions.filter(tag => ideaTags.functions.includes(tag)).length;
  const scenarioMatches = repoTags.scenarios.filter(tag => ideaTags.scenarios.includes(tag)).length;
  const keywordHits = extractIdeaKeywords(startupIdea).filter(token => repoText.includes(token)).length;

  score += Math.min(3.5, domainMatches * 2.2);
  score += Math.min(2.0, functionMatches * 0.9);
  score += Math.min(1.0, scenarioMatches * 0.8);
  score += Math.min(2.0, keywordHits * 0.4);

  if (/python|typescript|javascript|go|rust/.test(idea) && repoText.includes(String(repo?.language || '').toLowerCase())) {
    score += 0.6;
  }
  if (entrepreneurProfile.teamStack && entrepreneurProfile.teamStack !== 'Mixed') {
    const languageMatched = String(repo?.language || '').toLowerCase() === entrepreneurProfile.teamStack.toLowerCase();
    score += languageMatched ? 1.1 : -0.6;
  }
  if (/轻量|简单|快速|mvp|原型|种子期/.test(startupIdea) && /(starter|template|boilerplate|fastapi|next|vercel|netlify|sqlite|single binary|standalone)/i.test(repoText)) {
    score += 1.2;
  }
  if (/商用|企业|生产/.test(startupIdea) && /(enterprise|production|scalable|reliable|multi-tenant|auth|billing|monitoring)/i.test(repoText)) {
    score += 1.0;
  }
  if (/轻量|简单|快速|mvp|原型|种子期/.test(startupIdea) && /(kubernetes|terraform|service mesh|cluster|distributed|cassandra)/i.test(repoText)) {
    score -= 1.2;
  }
  if (entrepreneurProfile.painPoint === 'cost' && ['MIT', 'Apache-2.0', 'BSD-3-Clause', 'ISC', 'Unlicense'].includes(repo?.license?.spdx_id || '')) {
    score += 0.8;
  }
  if (entrepreneurProfile.painPoint === 'speed' && /(docker|vercel|netlify|starter|template|boilerplate|fastapi|next)/i.test(repoText)) {
    score += 0.9;
  }
  if (entrepreneurProfile.painPoint === 'learning' && /(simple|easy|quick start|starter|template|boilerplate)/i.test(repoText)) {
    score += 0.8;
  }
  if (entrepreneurProfile.painPoint === 'compliance' && ['MIT', 'Apache-2.0', 'BSD-3-Clause', 'ISC'].includes(repo?.license?.spdx_id || '')) {
    score += 0.9;
  }
  if (entrepreneurProfile.opsLevel === 'none' && /(kubernetes|terraform|helm|service mesh|cluster|distributed)/i.test(repoText)) {
    score -= 1.3;
  }
  if (entrepreneurProfile.opsLevel === 'none' && /(docker|vercel|netlify|standalone|single binary)/i.test(repoText)) {
    score += 0.8;
  }
  if (entrepreneurProfile.teamSize === 'solo' && /(kubernetes|terraform|helm|microservice|distributed)/i.test(repoText)) {
    score -= 0.8;
  }
  if (Array.isArray(repo?.topics) && repo.topics.length > 0 && domainMatches > 0) score += 0.4;

  return Math.max(1, Math.min(10, roundScore(score, 1)));
}

function calculateVibeFriendlyScore(repo) {
  const modern = ['typescript', 'python', 'rust', 'go', 'javascript', 'kotlin', 'swift'];
  let score = modern.includes((repo.language || '').toLowerCase()) ? 7 : 4;
  if ((repo.stargazers_count || 0) >= 1000) score += 1;
  if ((repo.forks_count || 0) >= 100) score += 1;
  if ((repo.license?.spdx_id || '').toLowerCase() === 'mit') score += 1;
  return Math.min(10, score);
}

function calculateCompatibility(repo, extras = {}, preferredStack = {}) {
  const language = String(repo.language || '').toLowerCase();
  const text = [
    repo.name || '',
    repo.description || '',
    Array.isArray(repo.topics) ? repo.topics.join(' ') : '',
    extras?.readme?.decoded_content || '',
  ].join(' ').toLowerCase();
  let score = 3;

  const preferredRuntime = String(preferredStack?.runtime || '').toLowerCase();
  const preferredFrontend = String(preferredStack?.frontend || '').toLowerCase();
  const preferredBackend = String(preferredStack?.backend || '').toLowerCase();

  if (
    (preferredRuntime && language.includes(preferredRuntime)) ||
    (preferredFrontend && text.includes(preferredFrontend)) ||
    (preferredBackend && text.includes(preferredBackend))
  ) score += 2.5;
  else if (!preferredRuntime && ['typescript', 'javascript', 'python', 'go'].includes(language)) score += 1.5;

  if (/(docker|docker-compose|helm|kubernetes|terraform|ansible)/i.test(text)) score += 1.0;
  if (/(single binary|standalone|one-click deploy|vercel|netlify)/i.test(text)) score += 1.0;
  if (/(requires .* cluster|distributed setup|manual infra)/i.test(text)) score -= 1.0;

  const dependencySignals = (text.match(/dependency|dependencies|peerdependencies|requires/gi) || []).length;
  if (dependencySignals <= 3) score += 1.0;
  if (dependencySignals >= 12) score -= 1.0;

  if (/(rest api|graphql|sdk|webhook|endpoint|openapi|swagger)/i.test(text)) score += 2.0;
  else if (/(cli|plugin|library)/i.test(text)) score += 1.0;

  if (repo.archived || repo.disabled) score -= 2.0;
  return Math.max(1, Math.min(10, roundScore(score, 1)));
}

function calculateSynergyBonus(scores, stage = 'unknown') {
  let bonus = 0;
  if (((scores.updateFrequency || 0) * (scores.issueActivity || 0)) / 100 >= 0.5) bonus += 0.2;
  if (((scores.releaseFrequency || 0) * (scores.security || 0)) / 100 >= 0.45) bonus += 0.2;
  if (((scores.startupFit || 0) * (scores.compatibility || 0)) / 100 >= 0.45) bonus += 0.25;
  if (((scores.documentation || 0) * (scores.vibeFriendly || 0)) / 100 >= 0.45) bonus += 0.15;
  if (stage === 'prototype' && (scores.compatibility || 0) >= 7 && (scores.documentation || 0) >= 7) bonus += 0.1;
  if (stage === 'growth' && (scores.security || 0) >= 7 && (scores.releaseFrequency || 0) >= 7) bonus += 0.1;
  return Math.min(0.8, roundScore(bonus));
}

function roundScore(value, digits = 2) {
  const factor = Math.pow(10, digits);
  return Math.round((Number(value) || 0) * factor) / factor;
}

function extractIdeaKeywords(idea) {
  return String(idea || '')
    .toLowerCase()
    .split(/[\s,，、/|:+-]+/)
    .map(token => token.trim())
    .filter(token => token.length >= 2 && !IDEA_STOPWORDS.has(token));
}
