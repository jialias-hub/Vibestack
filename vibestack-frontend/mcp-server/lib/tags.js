/**
 * 标签系统 — Node.js 版
 */

const SCENARIO_KEYWORDS = {
  'AI':       ['ai', 'artificial-intelligence', 'machine-learning', 'ml', 'deep-learning', 'neural', 'llm', 'gpt', 'transformer'],
  'RAG':      ['rag', 'retrieval', 'knowledge-base', 'vector', 'embedding', 'langchain', 'llamaindex'],
  'CMS':      ['cms', 'content-management', 'blog', 'headless-cms', 'strapi', 'ghost'],
  'SaaS':     ['saas', 'multi-tenant', 'subscription', 'billing'],
  'Backend':  ['backend', 'api', 'server', 'rest', 'graphql', 'microservice', 'grpc'],
  'Frontend': ['frontend', 'ui', 'component', 'react', 'vue', 'angular', 'svelte', 'nextjs'],
  'DevOps':   ['devops', 'ci', 'cd', 'docker', 'kubernetes', 'k8s', 'terraform', 'ansible'],
  '数据库':    ['database', 'db', 'sql', 'nosql', 'orm', 'migration'],
  '工具库':    ['util', 'utility', 'tool', 'cli', 'library', 'sdk', 'helper'],
  '安全':      ['security', 'auth', 'authentication', 'authorization', 'oauth', 'jwt'],
  '爬虫':      ['crawler', 'scraper', 'spider', 'scraping', 'puppeteer', 'selenium'],
  '可视化':    ['visualization', 'chart', 'graph', 'dashboard', 'd3', 'echarts'],
};

export function getScenarioTags(repo) {
  const tags = new Set();
  const text = [repo.name, repo.description || '', (repo.topics || []).join(' ')].join(' ').toLowerCase();
  for (const [scenario, keywords] of Object.entries(SCENARIO_KEYWORDS)) {
    for (const kw of keywords) {
      if (text.includes(kw)) { tags.add(scenario); break; }
    }
  }
  return [...tags];
}

export function getUsageTags(repo, scoreResult) {
  const tags = [];
  const s = scoreResult?.total || 0;
  if (s >= 7) tags.push('生产可用');
  else if (s >= 4) tags.push('可尝试');
  else tags.push('Demo项目');
  if (repo.stargazers_count > 500 && scoreResult?.dimensions?.documentation >= 7) tags.push('新手友好');
  if (repo.stargazers_count > 10000 && scoreResult?.dimensions?.license >= 8 && scoreResult?.dimensions?.update >= 7) tags.push('企业级');
  return tags;
}

export function getQualityTags(scoreResult) {
  const tags = [];
  const d = scoreResult?.dimensions;
  if (!d) return tags;
  if (d.update >= 8) tags.push('活跃项目');
  if (d.update >= 6 && d.releases >= 6) tags.push('长期维护');
  if (d.documentation >= 7) tags.push('高质量文档');
  if (d.issueActivity >= 7) tags.push('社区活跃');
  if (d.contributors >= 7) tags.push('团队开发');
  return tags;
}

export function getAllTags(repo, scoreResult) {
  return {
    language: repo.language ? [repo.language] : [],
    scenario: getScenarioTags(repo),
    usage:    getUsageTags(repo, scoreResult),
    quality:  getQualityTags(scoreResult),
  };
}
