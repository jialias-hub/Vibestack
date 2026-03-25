/**
 * 查询理解模块 — NLP 自然语言处理
 * 将用户的自然语言需求拆解为结构化搜索条件
 *
 * 输入示例：
 *   "找一个 Python 写的 AI 对话框架，MIT 协议，活跃维护，不要 GPL"
 *
 * 输出结构：
 *   { searchQuery: "chatbot ai framework language:python",
 *     filters: { languages: ["Python"], license: "MIT", ... } }
 */

const Query = (() => {

  // ══════════════════════════════════════════════
  // 语言识别词典
  // ══════════════════════════════════════════════

  const LANGUAGE_ALIASES = {
    // 编程语言 → GitHub 语言标准名
    'python':     'Python',
    'py':         'Python',
    'javascript': 'JavaScript',
    'js':         'JavaScript',
    'typescript': 'TypeScript',
    'ts':         'TypeScript',
    'java':       'Java',
    'go':         'Go',
    'golang':     'Go',
    'rust':       'Rust',
    'c++':        'C++',
    'cpp':        'C++',
    'c#':         'C#',
    'csharp':     'C#',
    'php':        'PHP',
    'ruby':       'Ruby',
    'swift':      'Swift',
    'kotlin':     'Kotlin',
    'dart':       'Dart',
    'lua':        'Lua',
    'shell':      'Shell',
    'bash':       'Shell',
    'r':          'R',
    'scala':      'Scala',
    'elixir':     'Elixir',
    'vue':        'Vue',
    'react':      'JavaScript',  // React 项目主要用 JS/TS
  };

  // ══════════════════════════════════════════════
  // 许可证识别
  // ══════════════════════════════════════════════

  const LICENSE_ALIASES = {
    'mit':         'MIT',
    'apache':      'Apache-2.0',
    'apache2':     'Apache-2.0',
    'apache-2.0':  'Apache-2.0',
    'bsd':         'BSD-3-Clause',
    'gpl':         'GPL-3.0',
    'gpl3':        'GPL-3.0',
    'lgpl':        'LGPL-3.0',
    'agpl':        'AGPL-3.0',
    'unlicense':   'Unlicense',
    'isc':         'ISC',
    'mpl':         'MPL-2.0',
    '宽松':        '_permissive',  // 特殊标记：宽松许可证
    '宽松协议':    '_permissive',
    '商用友好':    '_permissive',
    '可商用':      '_permissive',
  };

  const PERMISSIVE_LICENSES = ['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', 'Unlicense'];

  // ══════════════════════════════════════════════
  // 场景 / 领域关键词映射
  // ══════════════════════════════════════════════

  const SCENARIO_MAP = {
    // 中文 → 英文搜索词
    'AI聊天':       ['chatbot', 'chat', 'conversational-ai'],
    'AI对话':       ['chatbot', 'dialog', 'conversational'],
    'RAG':          ['rag', 'retrieval-augmented', 'knowledge-base'],
    '知识库':       ['knowledge-base', 'knowledge-graph', 'vector-database'],
    '文档问答':     ['document-qa', 'rag', 'question-answering'],
    '后台管理':     ['admin', 'dashboard', 'management-system'],
    '管理系统':     ['admin', 'management', 'erp', 'crm'],
    '博客':         ['blog', 'cms', 'static-site'],
    '电商':         ['ecommerce', 'e-commerce', 'shopping'],
    '低代码':       ['low-code', 'no-code', 'visual-builder'],
    '表单':         ['form', 'form-builder', 'survey'],
    '任务调度':     ['scheduler', 'cron', 'task-queue'],
    '消息队列':     ['message-queue', 'mq', 'pubsub'],
    '微服务':       ['microservice', 'service-mesh', 'api-gateway'],
    '容器':         ['docker', 'container', 'kubernetes'],
    '监控':         ['monitoring', 'observability', 'metrics'],
    '日志':         ['logging', 'log-management'],
    '认证':         ['authentication', 'auth', 'sso', 'oauth'],
    '支付':         ['payment', 'billing', 'stripe'],
    '爬虫':         ['web-scraping', 'crawler', 'spider'],
    '图表':         ['chart', 'visualization', 'dashboard'],
    '组件库':       ['component-library', 'ui-kit', 'design-system'],
    '脚手架':       ['scaffold', 'boilerplate', 'starter'],
    '测试':         ['testing', 'test-framework', 'e2e'],
    '数据库':       ['database', 'orm', 'sql'],
    'AI框架':       ['ai-framework', 'machine-learning', 'deep-learning'],
    'LLM':          ['large-language-model', 'llm', 'gpt'],
    'Agent':        ['ai-agent', 'autonomous-agent', 'agent-framework'],
    '向量数据库':   ['vector-database', 'vector-store', 'embedding'],
    'Web框架':      ['web-framework', 'http-framework', 'web-server'],
    '即时通讯':     ['im', 'instant-messaging', 'chat', 'websocket'],
    '文件存储':     ['file-storage', 'object-storage', 's3'],
    '工作流':       ['workflow', 'pipeline', 'orchestration'],
    '网关':         ['gateway', 'api-gateway', 'reverse-proxy'],
    '定时任务':     ['cron', 'scheduler', 'periodic-task'],
    'OCR':          ['ocr', 'text-recognition', 'document-recognition'],
    '音视频':       ['video', 'audio', 'streaming', 'webrtc'],
    '地图':         ['map', 'geolocation', 'gis'],
    '邮件':         ['email', 'smtp', 'mail'],
    '通知':         ['notification', 'push', 'alert'],
  };

  // ══════════════════════════════════════════════
  // 质量偏好关键词
  // ══════════════════════════════════════════════

  const QUALITY_PATTERNS = {
    '活跃维护': { filter: 'activelyMaintained', label: '活跃维护', icon: '🔄' },
    '活跃更新': { filter: 'activelyMaintained', label: '活跃维护', icon: '🔄' },
    '持续维护': { filter: 'activelyMaintained', label: '活跃维护', icon: '🔄' },
    '长期维护': { filter: 'activelyMaintained', label: '活跃维护', icon: '🔄' },
    '稳定':     { filter: 'stable',             label: '稳定可靠', icon: '🏗️' },
    '成熟':     { filter: 'stable',             label: '成熟稳定', icon: '🏗️' },
    '可靠':     { filter: 'stable',             label: '稳定可靠', icon: '🏗️' },
    '生产级':   { filter: 'production',         label: '生产级',   icon: '🏭' },
    '生产可用': { filter: 'production',         label: '生产可用', icon: '🏭' },
    '企业级':   { filter: 'enterprise',         label: '企业级',   icon: '🏢' },
    '轻量':     { filter: 'lightweight',        label: '轻量级',   icon: '🪶' },
    '轻量级':   { filter: 'lightweight',        label: '轻量级',   icon: '🪶' },
    '简单':     { filter: 'simple',             label: '简单易用', icon: '✨' },
    '易用':     { filter: 'simple',             label: '简单易用', icon: '✨' },
    '好用':     { filter: 'simple',             label: '简单易用', icon: '✨' },
    '高性能':   { filter: 'performance',        label: '高性能',   icon: '⚡' },
    '性能好':   { filter: 'performance',        label: '高性能',   icon: '⚡' },
    '快':       { filter: 'performance',        label: '高性能',   icon: '⚡' },
    '文档好':   { filter: 'documented',         label: '文档完善', icon: '📖' },
    '文档齐全': { filter: 'documented',         label: '文档完善', icon: '📖' },
    '社区活跃': { filter: 'activeCommunity',    label: '社区活跃', icon: '👥' },
    '社区好':   { filter: 'activeCommunity',    label: '社区活跃', icon: '👥' },
    '开源':     { filter: 'openSource',         label: '开源',     icon: '🔓' },
    '免费':     { filter: 'free',               label: '免费',     icon: '🆓' },
  };

  // ══════════════════════════════════════════════
  // 意图模式
  // ══════════════════════════════════════════════

  const INTENT_PATTERNS = {
    search:     ['找', '推荐', '有什么', '哪个好', '搜索', '需要', '想要', '求', '最好的', 'best', '哪些'],
    evaluate:   ['能不能用', '可以用吗', '怎么样', '好不好', '靠谱吗', '稳定吗', '生产', 'production'],
    commercial: ['商用', '商业', '能卖吗', 'commercial', 'license', '许可', '版权'],
    compare:    ['对比', '比较', 'vs', '还是', 'compare'],
  };

  const STAGE_PATTERNS = {
    prototype: ['原型', 'mvp', '验证', '快速上线', '快速发布', '尽快上线', '试水', 'demo', '最小可行', 'starter'],
    growth: ['商用', '企业级', '规模化', '生产', '稳定', '高可用', '合规', '长期维护', 'enterprise', 'production'],
  };

  const NORMALIZATION_RULES = [
    [/ai客服|智能客服|客服机器人|对话机器人/gi, 'AI对话'],
    [/rag知识库|知识检索|文档检索/gi, 'RAG 知识库'],
    [/后台\b|管理后台|中后台/gi, '后台管理'],
    [/商用友好协议|商用协议|可商用协议/gi, '商用友好'],
    [/向量库/gi, '向量数据库'],
    [/工作台/gi, 'dashboard'],
    [/全栈/gi, 'frontend backend'],
    [/node\.?js/gi, 'node'],
    [/ts\b/gi, 'typescript'],
    [/js\b/gi, 'javascript'],
  ];

  // 要从最终搜索词中移除的修饰词
  const NOISE_WORDS = [
    '找', '推荐', '有什么', '哪个好', '我要', '我想要', '求', '最好的',
    '有没有', '能不能', '帮我', '我需要', '我想', '请', '给我',
    '一个', '的', '用', '写的', '做的', '开发的', '写', '做', '开发',
    '框架', '工具', '库', '项目', '方案', '系统',
    '不要', '排除', '不想要', '不需要',
  ];

  // ══════════════════════════════════════════════
  // 核心 NLP 解析
  // ══════════════════════════════════════════════

  /**
   * 解析自然语言查询
   * @param {string} rawQuery - 用户输入的原始文本
   * @returns {Object} 结构化的解析结果
   */
  function parseQuery(rawQuery) {
    const query = rawQuery.trim();
    if (!query) {
      return {
        original: '',
        normalized: '',
        searchQuery: '',
        search: {
          query: '',
          strategy: 'raw',
          topicTerms: [],
          candidates: [],
          usedQuery: '',
          usedStrategy: 'raw',
        },
        intent: 'search',
        confidence: 0,
        filters: {},
        filterConfig: {},
        extractedEntities: [],
        entities: [],
        userTags: {
          domains: [],
          stages: [],
          qualities: [],
          constraints: [],
        },
        isNLP: false,
      };
    }

    const lowerQ = query.toLowerCase();
    const normalized = normalizeQuery(query);

    // 1. 识别意图
    const intent = detectIntent(lowerQ);

    // 2. 提取语言
    const languages = extractLanguages(lowerQ);

    // 3. 提取许可证
    const licenseInfo = extractLicense(lowerQ);

    // 4. 提取场景关键词
    const scenarios = extractScenarios(query);

    // 5. 提取质量偏好
    const qualities = extractQualities(query);

    // 6. 提取否定条件
    const exclusions = extractExclusions(query);

    // 7. 提取 Stars 阈值
    const minStars = extractStarsThreshold(lowerQ);

    // 8. 识别创业阶段
    const stage = detectStage(query);

    // 9. 构建增强的 GitHub 搜索查询
    const search = buildSearchQuery(normalized, { languages, scenarios, licenseInfo, minStars, qualities });
    const searchQuery = search.query;

    // 10. 收集所有提取的实体（用于 UI 展示）
    const extractedEntities = [];

    if (intent !== 'search') {
      const intentLabels = { evaluate: '评估项目', commercial: '商用评估', compare: '对比项目' };
      extractedEntities.push({ type: '意图', value: intentLabels[intent] || intent, icon: '🎯' });
    }

    if (languages.length > 0) {
      extractedEntities.push({ type: '语言', value: languages.join(', '), icon: '💻' });
    }

    if (scenarios.length > 0) {
      extractedEntities.push({ type: '领域', value: scenarios.map(s => s.label).join(', '), icon: '🏷️' });
    }

    if (licenseInfo.preferred) {
      extractedEntities.push({ type: '许可证', value: licenseInfo.preferred, icon: '📜' });
    }

    if (qualities.length > 0) {
      extractedEntities.push({ type: '质量要求', value: qualities.map(q => q.label).join(', '), icon: '✅' });
    }

    if (exclusions.length > 0) {
      extractedEntities.push({ type: '排除', value: exclusions.join(', '), icon: '🚫' });
    }

    if (minStars > 0) {
      extractedEntities.push({ type: 'Stars', value: `≥ ${minStars}`, icon: '⭐' });
    }

    if (stage !== 'unknown') {
      extractedEntities.push({
        type: '阶段',
        value: stage === 'prototype' ? '原型期 / 快速验证' : '商用期 / 稳定扩张',
        icon: '🚦',
      });
    }

    // 判断是否为有意义的 NLP 解析（提取到了实体）
    const isNLP = extractedEntities.length > 0;
    const filterConfig = {
      languages,
      license: licenseInfo,
      qualities,
      exclusions,
      minStars,
      stage,
    };
    const userTags = buildUserTags({ scenarios, stage, qualities, languages, licenseInfo, exclusions });
    const confidence = estimateConfidence({
      intent,
      languages,
      scenarios,
      qualities,
      exclusions,
      minStars,
      stage,
      isNLP,
    });

    return {
      original: query,
      normalized,
      searchQuery,
      search,
      intent,
      confidence,
      isNLP,
      filters: filterConfig,
      filterConfig,
      extractedEntities,
      entities: extractedEntities,
      scenarios,
      stage,
      preferredStack: buildPreferredStack(languages, query),
      userTags,
    };
  }

  // ── 语言提取 ──

  function extractLanguages(lowerQ) {
    const found = [];
    // 匹配 "python写的"、"用python"、"python 项目" 等模式
    for (const [alias, lang] of Object.entries(LANGUAGE_ALIASES)) {
      // 避免误匹配（例如 "r" 太短），只匹配 2+ 字符或有词边界的
      if (alias.length < 2) continue;
      const regex = new RegExp(`(?:^|[\\s,，、/])${escapeRegex(alias)}(?:[\\s,，、/写做的语言]|$)`, 'i');
      if (regex.test(lowerQ) || lowerQ === alias) {
        if (!found.includes(lang)) found.push(lang);
      }
    }
    return found;
  }

  // ── 许可证提取 ──

  function extractLicense(lowerQ) {
    const result = { preferred: null, excluded: [], isPermissive: false };

    // 检查否定许可证（"不要 GPL"）
    const negPatterns = [/不要\s*(\w+)\s*协议/g, /排除\s*(\w+)/g, /不想要\s*(\w+)/g, /非\s*(\w+)/g];
    for (const pat of negPatterns) {
      let m;
      while ((m = pat.exec(lowerQ)) !== null) {
        const key = m[1].toLowerCase();
        if (LICENSE_ALIASES[key]) {
          const val = LICENSE_ALIASES[key];
          if (val === '_permissive') continue;
          result.excluded.push(val);
        }
      }
    }

    // 检查正面许可证偏好
    for (const [alias, license] of Object.entries(LICENSE_ALIASES)) {
      if (result.excluded.length > 0 && alias.length < 3) continue;
      if (lowerQ.includes(alias)) {
        if (license === '_permissive') {
          result.isPermissive = true;
        } else if (!result.excluded.includes(license)) {
          result.preferred = license;
        }
      }
    }

    return result;
  }

  // ── 场景提取 ──

  function extractScenarios(query) {
    const found = [];
    const lowerQ = query.toLowerCase();

    for (const [cnKey, enKeys] of Object.entries(SCENARIO_MAP)) {
      if (query.includes(cnKey) || lowerQ.includes(cnKey.toLowerCase())) {
        found.push({ label: cnKey, searchTerms: enKeys });
      }
    }

    // 英文关键词直接匹配
    const engWords = query.match(/[a-zA-Z][a-zA-Z0-9-]+/g) || [];
    for (const word of engWords) {
      const lower = word.toLowerCase();
      // 检查是否是场景关键词
      for (const [cnKey, enKeys] of Object.entries(SCENARIO_MAP)) {
        if (enKeys.some(k => k === lower) && !found.some(f => f.label === cnKey)) {
          found.push({ label: cnKey, searchTerms: enKeys });
          break;
        }
      }
      // 如果不是已知场景词，保留为搜索关键词
    }

    return found;
  }

  // ── 质量偏好提取 ──

  function extractQualities(query) {
    const found = [];
    const seen = new Set();

    for (const [keyword, info] of Object.entries(QUALITY_PATTERNS)) {
      if (query.includes(keyword) && !seen.has(info.filter)) {
        found.push(info);
        seen.add(info.filter);
      }
    }

    return found;
  }

  // ── 否定条件提取 ──

  function extractExclusions(query) {
    const exclusions = [];
    const patterns = [
      /不要\s*(.+?)(?:\s|，|,|$)/g,
      /排除\s*(.+?)(?:\s|，|,|$)/g,
      /不想要\s*(.+?)(?:\s|，|,|$)/g,
      /不需要\s*(.+?)(?:\s|，|,|$)/g,
    ];

    for (const pat of patterns) {
      let m;
      while ((m = pat.exec(query)) !== null) {
        const val = m[1].trim();
        if (val && val.length < 20) exclusions.push(val);
      }
    }

    return [...new Set(exclusions)];
  }

  // ── Stars 阈值提取 ──

  function extractStarsThreshold(lowerQ) {
    // "1000 stars 以上", "stars > 500", "至少 1k stars"
    let m;
    if ((m = lowerQ.match(/(\d+)\s*k?\s*stars?\s*以上/))) {
      return lowerQ.includes('k') ? parseInt(m[1]) * 1000 : parseInt(m[1]);
    }
    if ((m = lowerQ.match(/stars?\s*[>≥]\s*(\d+)/))) {
      return parseInt(m[1]);
    }
    if ((m = lowerQ.match(/至少\s*(\d+)\s*k?\s*stars?/))) {
      return lowerQ.includes('k') ? parseInt(m[1]) * 1000 : parseInt(m[1]);
    }
    return 0;
  }

  // ══════════════════════════════════════════════
  // 构建 GitHub 搜索查询
  // ══════════════════════════════════════════════

  function buildSearchQuery(originalQuery, { languages = [], scenarios = [], licenseInfo = {}, minStars = 0, qualities = [] }) {
    try {
      const parts = [];
      const topicTerms = [];
      let strategy = 'raw';
      const candidates = [];

      // 核心：先使用场景映射词，降低自然语言噪音
      if (Array.isArray(scenarios) && scenarios.length > 0) {
        const mappedTerms = scenarios.flatMap(s => Array.isArray(s.searchTerms) ? s.searchTerms.slice(0, 2) : []);
        if (mappedTerms.length > 0) {
          parts.push([...new Set(mappedTerms)].join(' '));
          strategy = 'scenario_mapped';
        }

        scenarios.forEach(s => {
          (s.searchTerms || []).forEach(term => {
            if (/^[a-z0-9-]+$/i.test(term) && term.length >= 3) {
              topicTerms.push(term.toLowerCase());
            }
          });
        });
      }

      // 保留用户输入中的有效英文词
      const engWords = originalQuery.match(/[a-zA-Z][a-zA-Z0-9.-]+/g) || [];
      const skipWords = new Set(
        Object.keys(LANGUAGE_ALIASES).concat(
          Object.keys(LICENSE_ALIASES),
          ['or', 'and', 'the', 'for', 'with', 'best']
        )
      );

      for (const word of engWords) {
        const lower = word.toLowerCase();
        if (!skipWords.has(lower)) {
          parts.push(word);
        }
      }

      // 回退：场景词没提取出来时，使用清洗后的原文
      if (parts.length === 0) {
        const cleaned = buildLooseTextQuery(originalQuery);
        if (cleaned) parts.push(cleaned);
        strategy = 'normalized_fallback';
      }

      const baseTerms = [...new Set(parts.filter(Boolean))];
      const constraintTerms = buildConstraintTerms({ languages, licenseInfo, minStars, qualities });
      const topicConstraints = [...new Set(topicTerms)].slice(0, 2).map(topic => `topic:${topic}`);
      const archivedConstraint = ['archived:false'];

      const strictQuery = [
        ...baseTerms,
        ...constraintTerms,
        ...topicConstraints,
        ...archivedConstraint,
      ].join(' ').trim();

      const balancedQuery = [
        ...baseTerms,
        ...constraintTerms.filter(term => !term.startsWith('pushed:') && !term.startsWith('stars:')),
        ...archivedConstraint,
      ].join(' ').trim();

      const relaxedQuery = [
        ...baseTerms,
        ...archivedConstraint,
      ].join(' ').trim();

      const textFallbackQuery = buildLooseTextQuery(originalQuery);

      pushCandidate(candidates, strictQuery, strategy);
      pushCandidate(candidates, balancedQuery, 'balanced_fallback');
      pushCandidate(candidates, relaxedQuery, 'relaxed_fallback');
      pushCandidate(candidates, textFallbackQuery, 'text_fallback');

      const query = candidates[0]?.query || originalQuery;
      return {
        query,
        strategy,
        topicTerms: [...new Set(topicTerms)],
        candidates,
        usedQuery: query,
        usedStrategy: strategy,
      };
    } catch (err) {
      console.warn('buildSearchQuery failed, fallback to original query:', err);
      return {
        query: originalQuery || '',
        strategy: 'raw_fallback',
        topicTerms: [],
        candidates: originalQuery ? [{ query: originalQuery, strategy: 'raw_fallback' }] : [],
        usedQuery: originalQuery || '',
        usedStrategy: 'raw_fallback',
      };
    }
  }

  // ══════════════════════════════════════════════
  // 结果后过滤
  // ══════════════════════════════════════════════

  /**
   * 根据 NLP 解析出的条件过滤搜索结果
   */
  function applyFilters(results, filters) {
    if (!Array.isArray(results)) return [];

    return results
      .map(item => {
        const repo = item?.repo || {};
        const reasons = [];
        let penalty = 0;
        let excluded = false;

        try {
          const repoLicense = String(repo.license?.spdx_id || '').toLowerCase();
          const pushedAt = repo.pushed_at ? new Date(repo.pushed_at) : null;
          const hasValidDate = pushedAt instanceof Date && !Number.isNaN(pushedAt.getTime());
          const daysSinceUpdate = hasValidDate ? (Date.now() - pushedAt.getTime()) / 86400000 : 9999;

          // 强约束：归档项目直接剔除
          if (repo.archived) {
            excluded = true;
            reasons.push('archived');
          }

          // 强约束：明确排除的许可证直接剔除
          if (!excluded && filters?.license?.excluded?.length > 0) {
            const hitExcluded = filters.license.excluded.some(l =>
              repoLicense.includes(String(l).toLowerCase())
            );
            if (hitExcluded) {
              excluded = true;
              reasons.push('excluded_license');
            }
          }

          if (!excluded) {
            if ((filters?.minStars || 0) > 0 && (repo.stargazers_count || 0) < filters.minStars) {
              penalty += 1.2;
              reasons.push('min_stars_not_met');
            }

            if (filters?.license?.isPermissive) {
              const license = repo.license?.spdx_id || '';
              if (!license || !PERMISSIVE_LICENSES.includes(license)) {
                penalty += 1.5;
                reasons.push('not_permissive_license');
              }
            }

            for (const q of (filters?.qualities || [])) {
              if (!q?.filter) continue;

              if (q.filter === 'activelyMaintained') {
                if (daysSinceUpdate > 180) {
                  penalty += 2.0;
                  reasons.push('inactive_maintenance');
                } else if (daysSinceUpdate > 90) {
                  penalty += 1.0;
                  reasons.push('maintenance_slipping');
                }
              }

              if (q.filter === 'stable' || q.filter === 'production' || q.filter === 'enterprise') {
                const stars = repo.stargazers_count || 0;
                const forks = repo.forks_count || 0;
                if (stars < 500 && forks < 50) {
                  penalty += 1.5;
                  reasons.push('not_stable_enough');
                }
              }

              if (q.filter === 'lightweight') {
                if ((repo.size || 0) > 50000) {
                  penalty += 1.0;
                  reasons.push('too_heavy');
                }
              }

              if (q.filter === 'documented') {
                if (((repo.description || '').length) < 40) {
                  penalty += 0.8;
                  reasons.push('weak_doc_signal');
                }
              }

              if (q.filter === 'activeCommunity') {
                const stars = repo.stargazers_count || 0;
                const forks = repo.forks_count || 0;
                if (stars < 200 && forks < 20) {
                  penalty += 1.0;
                  reasons.push('weak_community_signal');
                }
              }
            }
          }
        } catch (err) {
          console.warn('applyFilters item evaluation failed:', repo?.full_name, err);
        }

        return {
          ...item,
          filterDecision: {
            excluded,
            penalty: excluded ? 0 : Math.min(4, Math.round(penalty * 10) / 10),
            reasons,
          },
        };
      })
      .filter(item => !item.filterDecision?.excluded);
  }

  // ══════════════════════════════════════════════
  // 意图识别
  // ══════════════════════════════════════════════

  function detectIntent(lowerQ) {
    for (const [intent, patterns] of Object.entries(INTENT_PATTERNS)) {
      for (const p of patterns) if (lowerQ.includes(p)) return intent;
    }
    return 'search';
  }

  function detectStage(query) {
    const lowerQ = String(query || '').toLowerCase();
    for (const pattern of STAGE_PATTERNS.prototype) {
      if (lowerQ.includes(pattern.toLowerCase())) return 'prototype';
    }
    for (const pattern of STAGE_PATTERNS.growth) {
      if (lowerQ.includes(pattern.toLowerCase())) return 'growth';
    }
    return 'unknown';
  }

  function buildPreferredStack(languages, query) {
    const lowerQ = String(query || '').toLowerCase();
    const preferred = {
      runtime: '',
      frontend: '',
      backend: '',
    };

    if (Array.isArray(languages) && languages.length > 0) {
      preferred.runtime = String(languages[0]).toLowerCase();
    }

    if (lowerQ.includes('react') || lowerQ.includes('next')) preferred.frontend = 'react';
    else if (lowerQ.includes('vue') || lowerQ.includes('nuxt')) preferred.frontend = 'vue';

    if (lowerQ.includes('node') || lowerQ.includes('express') || lowerQ.includes('nestjs')) preferred.backend = 'node';
    else if (lowerQ.includes('python') || lowerQ.includes('fastapi') || lowerQ.includes('django')) preferred.backend = 'python';
    else if (lowerQ.includes('go')) preferred.backend = 'go';

    return preferred;
  }

  function normalizeQuery(query) {
    let normalized = String(query || '');
    NORMALIZATION_RULES.forEach(([pattern, replacement]) => {
      normalized = normalized.replace(pattern, replacement);
    });
    return normalized
      .replace(/[，、]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function buildConstraintTerms({ languages = [], licenseInfo = {}, minStars = 0, qualities = [] }) {
    const terms = [];

    if (languages.length > 0) {
      terms.push(`language:${String(languages[0]).toLowerCase()}`);
    }

    if (licenseInfo.preferred && licenseInfo.preferred !== '_permissive') {
      terms.push(`license:${String(licenseInfo.preferred).toLowerCase()}`);
    }

    const wantsActive = (qualities || []).some(q => q?.filter === 'activelyMaintained');
    if (wantsActive) {
      const activeDate = new Date();
      activeDate.setDate(activeDate.getDate() - 180);
      terms.push(`pushed:>${activeDate.toISOString().slice(0, 10)}`);
    }

    if (minStars > 0) {
      const bufferedStars = Math.max(20, Math.floor(minStars * 0.5));
      terms.push(`stars:>=${bufferedStars}`);
    }

    return terms;
  }

  function buildLooseTextQuery(query) {
    let cleaned = String(query || '');
    for (const noise of NOISE_WORDS) {
      cleaned = cleaned.replaceAll(noise, ' ');
    }
    for (const alias of Object.keys(LANGUAGE_ALIASES)) {
      if (alias.length >= 2) {
        cleaned = cleaned.replace(new RegExp(escapeRegex(alias), 'gi'), ' ');
      }
    }
    cleaned = cleaned
      .replace(/\b(商用友好|活跃维护|企业级|生产级|轻量级|轻量|简单|高性能|文档好)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return cleaned;
  }

  function pushCandidate(candidates, query, strategy) {
    const value = String(query || '').trim();
    if (!value) return;
    if (candidates.some(item => item.query === value)) return;
    candidates.push({ query: value, strategy });
  }

  function estimateConfidence({ intent, languages = [], scenarios = [], qualities = [], exclusions = [], minStars = 0, stage = 'unknown', isNLP = false }) {
    let confidence = isNLP ? 0.45 : 0.2;
    if (intent !== 'search') confidence += 0.08;
    if (languages.length > 0) confidence += 0.15;
    if (scenarios.length > 0) confidence += 0.18;
    if (qualities.length > 0) confidence += 0.1;
    if (exclusions.length > 0) confidence += 0.06;
    if (minStars > 0) confidence += 0.06;
    if (stage !== 'unknown') confidence += 0.1;
    return Math.min(0.95, Math.round(confidence * 100) / 100);
  }

  function buildUserTags({ scenarios = [], stage = 'unknown', qualities = [], languages = [], licenseInfo = {}, exclusions = [] }) {
    const domains = scenarios.map(item => String(item.label || '').toLowerCase()).filter(Boolean);
    const stages = stage === 'unknown' ? [] : [stage];
    const qualityTags = qualities.map(item => item.filter).filter(Boolean);
    const constraints = [];

    languages.forEach(language => constraints.push(`language:${String(language).toLowerCase()}`));
    if (licenseInfo?.preferred) constraints.push(`license:${String(licenseInfo.preferred).toLowerCase()}`);
    if (licenseInfo?.isPermissive) constraints.push('license:permissive');
    if (exclusions.length > 0) {
      exclusions.forEach(item => constraints.push(`exclude:${String(item).toLowerCase()}`));
    }

    return {
      domains: [...new Set(domains)],
      stages,
      qualities: [...new Set(qualityTags)],
      constraints: [...new Set(constraints)],
    };
  }

  // ══════════════════════════════════════════════
  // 热门分类
  // ══════════════════════════════════════════════

  function getHotCategories() {
    return [
      { label: 'AI 客服',     query: 'AI客服 RAG 知识库 商用友好 活跃维护', icon: '' },
      { label: '内容工作台',   query: '内容管理 CMS 后台管理 TypeScript MIT', icon: '' },
      { label: 'Agent 产品',  query: 'AI Agent 工作流 Python 活跃维护', icon: '' },
      { label: 'SaaS 后台',   query: '后台管理 SaaS 认证 支付 管理系统', icon: '' },
      { label: '数据仪表盘',   query: '数据可视化 图表 dashboard React', icon: '' },
      { label: '开发者工具',   query: '开发者工具 CLI SDK 文档好', icon: '' },
      { label: '低代码搭建',   query: '低代码 可视化搭建 表单 工作流', icon: '' },
      { label: '部署基础设施', query: '容器 Kubernetes DevOps 部署', icon: '' },
      { label: '认证会员',    query: '认证 auth sso oauth 商用友好', icon: '' },
      { label: '支付订阅',    query: '支付 billing stripe 订阅 SaaS', icon: '' },
    ];
  }

  // ══════════════════════════════════════════════
  // 工具函数
  // ══════════════════════════════════════════════

  function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  return {
    parseQuery,
    applyFilters,
    detectIntent,
    getHotCategories,
    SCENARIO_MAP,
    QUALITY_PATTERNS,
    detectStage,
  };
})();
