/**
 * 标签系统模块
 * 5 大分类自动打标
 */

const Tags = (() => {

  // 场景关键词映射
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
    '安全':      ['security', 'auth', 'authentication', 'authorization', 'oauth', 'jwt', 'encryption'],
    '爬虫':      ['crawler', 'scraper', 'spider', 'scraping', 'puppeteer', 'selenium'],
    '可视化':    ['visualization', 'chart', 'graph', 'dashboard', 'd3', 'echarts', 'plotly'],
  };

  // 语言标准化映射
  const LANGUAGE_MAP = {
    'JavaScript': 'JavaScript',
    'TypeScript': 'TypeScript',
    'Python':     'Python',
    'Go':         'Go',
    'Java':       'Java',
    'Rust':       'Rust',
    'C#':         'C#',
    'C++':        'C++',
    'PHP':        'PHP',
    'Ruby':       'Ruby',
    'Swift':      'Swift',
    'Kotlin':     'Kotlin',
    'Dart':       'Dart',
    'Shell':      'Shell',
  };

  /**
   * 提取语言标签
   */
  function getLanguageTags(repo) {
    const tags = [];
    if (repo.language && LANGUAGE_MAP[repo.language]) {
      tags.push(repo.language);
    }
    return tags;
  }

  /**
   * 提取场景标签
   */
  function getScenarioTags(repo) {
    const tags = new Set();
    const searchText = [
      repo.name,
      repo.description || '',
      (repo.topics || []).join(' '),
    ].join(' ').toLowerCase();

    for (const [scenario, keywords] of Object.entries(SCENARIO_KEYWORDS)) {
      for (const kw of keywords) {
        if (searchText.includes(kw)) {
          tags.add(scenario);
          break;
        }
      }
    }

    return [...tags];
  }

  /**
   * 提取用途标签（基于评分结果）
   */
  function getUsageTags(repo, scoreResult) {
    const tags = [];
    const score = scoreResult?.total || 0;

    if (score >= 7) {
      tags.push('生产可用');
    } else if (score >= 4) {
      tags.push('可尝试');
    } else {
      tags.push('Demo项目');
    }

    // 新手友好判断
    if (repo.stargazers_count > 500 && scoreResult?.dimensions?.documentation >= 7) {
      tags.push('新手友好');
    }

    // 企业级判断
    if (repo.stargazers_count > 10000 &&
        scoreResult?.dimensions?.license >= 8 &&
        scoreResult?.dimensions?.update >= 7) {
      tags.push('企业级');
    }

    return tags;
  }

  /**
   * 提取质量标签
   */
  function getQualityTags(repo, scoreResult) {
    const tags = [];

    if (scoreResult?.dimensions?.update >= 8) tags.push('活跃项目');
    if (scoreResult?.dimensions?.update >= 6 &&
        scoreResult?.dimensions?.releases >= 6) tags.push('长期维护');
    if (scoreResult?.dimensions?.documentation >= 7) tags.push('高质量文档');
    if (scoreResult?.dimensions?.issueActivity >= 7) tags.push('社区活跃');
    if (scoreResult?.dimensions?.contributors >= 7) tags.push('团队开发');

    return tags;
  }

  /**
   * 获取所有标签
   */
  function getAllTags(repo, scoreResult) {
    return {
      language: getLanguageTags(repo),
      scenario: getScenarioTags(repo),
      usage:    getUsageTags(repo, scoreResult),
      quality:  getQualityTags(repo, scoreResult),
    };
  }

  /**
   * 标签颜色映射
   */
  const TAG_COLORS = {
    // 语言标签
    'JavaScript': '#f7df1e',
    'TypeScript': '#3178c6',
    'Python':     '#3776ab',
    'Go':         '#00add8',
    'Java':       '#ed8b00',
    'Rust':       '#dea584',
    'C#':         '#512bd4',
    'C++':        '#00599c',
    // 用途标签
    '生产可用':   '#10b981',
    '可尝试':     '#f59e0b',
    'Demo项目':   '#94a3b8',
    '新手友好':   '#8b5cf6',
    '企业级':     '#3b82f6',
    // 质量标签
    '活跃项目':   '#10b981',
    '长期维护':   '#06b6d4',
    '高质量文档': '#8b5cf6',
    '社区活跃':   '#f97316',
    '团队开发':   '#6366f1',
  };

  function getTagColor(tag) {
    return TAG_COLORS[tag] || '#64748b';
  }

  return {
    getLanguageTags,
    getScenarioTags,
    getUsageTags,
    getQualityTags,
    getAllTags,
    getTagColor,
    SCENARIO_KEYWORDS,
  };
})();
