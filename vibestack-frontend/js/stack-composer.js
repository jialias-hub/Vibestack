/**
 * VibeStack 技术栈组合引擎
 * 自动生成技术组合方案和 Vibe Coding 提示词
 */

class StackComposer {
  /**
   * 基于评估结果生成技术栈组合
   * @param {Array} evaluatedProjects - 评估后的项目列表
   * @param {string} startupIdea - 创业想法
   * @returns {Object} 技术栈组合方案
   */
  composeStack(evaluatedProjects, startupIdea) {
    // 过滤推荐项目（评分 >= 4）
    const recommendedProjects = evaluatedProjects
      .filter(project => project.score.total >= 4)
      .sort((a, b) => b.score.total - a.score.total)
      .slice(0, 12); // 取前12个候选，给组合器更多选择空间

    if (recommendedProjects.length === 0) {
      return { error: '未找到合适的项目组合' };
    }

    // 按技术领域分组
    const categorizedProjects = this.categorizeProjects(recommendedProjects);
    
    // 生成技术组合
    const techStack = this.generateTechStack(categorizedProjects, startupIdea);
    const leanStack = this.generateTechStack(categorizedProjects, startupIdea, { mode: 'lean' });
    const standardStack = this.generateTechStack(categorizedProjects, startupIdea, { mode: 'standard' });
    
    // 生成Vibe Coding提示词
    const vibeCodingPrompt = this.generateVibeCodingPrompt(techStack, startupIdea);
    
    return {
      startupIdea: startupIdea,
      recommendedProjects: recommendedProjects,
      techStack: techStack,
      stackVariants: {
        lean: leanStack,
        standard: standardStack,
      },
      vibeCodingPrompt: vibeCodingPrompt,
      summary: this.generateSummary(techStack, startupIdea)
    };
  }

  categorizeProjects(projects) {
    const categories = {
      frontend: [],
      backend: [],
      database: [],
      ai_ml: [],
      devops: [],
      utilities: []
    };

    projects.forEach(item => {
      const project = item.repo;
      const category = this.determineCategory(project);
      categories[category].push(item);
    });

    return categories;
  }

  determineCategory(project) {
    const name = project.name.toLowerCase();
    const description = (project.description || '').toLowerCase();
    const language = (project.language || '').toLowerCase();

    // AI/ML 相关
    if (name.includes('ai') || name.includes('ml') || name.includes('machine') || 
        name.includes('deep') || name.includes('neural') || name.includes('langchain') ||
        name.includes('llm') || name.includes('transformer') ||
        description.includes('artificial intelligence') || 
        description.includes('machine learning') || 
        description.includes('large language model')) {
      return 'ai_ml';
    }

    // 数据库相关
    if (name.includes('db') || name.includes('database') || name.includes('sql') ||
        name.includes('mongo') || name.includes('redis') || name.includes('postgres') ||
        name.includes('mysql') || name.includes('sqlite') || name.includes('cassandra') ||
        name.includes('elasticsearch') || name.includes('chroma') ||
        description.includes('database') || description.includes('storage') || 
        description.includes('vector') || description.includes('embedding')) {
      return 'database';
    }

    // 前端相关
    if (language === 'javascript' || language === 'typescript' ||
        name.includes('react') || name.includes('vue') || name.includes('angular') ||
        name.includes('next') || name.includes('nuxt') || name.includes('svelte') ||
        name.includes('frontend') || name.includes('ui') || name.includes('web') ||
        description.includes('frontend') || description.includes('ui') || 
        description.includes('user interface') || description.includes('web application')) {
      return 'frontend';
    }

    // 后端相关
    if (language === 'python' || language === 'go' || language === 'rust' ||
        language === 'java' || language === 'c#' || language === 'php' ||
        name.includes('api') || name.includes('server') || name.includes('backend') ||
        name.includes('fastapi') || name.includes('express') || name.includes('flask') ||
        name.includes('django') || name.includes('spring') ||
        description.includes('backend') || description.includes('server') || 
        description.includes('api') || description.includes('microservice')) {
      return 'backend';
    }

    // DevOps 相关
    if (name.includes('docker') || name.includes('k8s') || name.includes('kubernetes') ||
        name.includes('deploy') || name.includes('ci') || name.includes('cd') ||
        name.includes('terraform') || name.includes('ansible') || name.includes('jenkins') ||
        description.includes('deployment') || description.includes('container') || 
        description.includes('infrastructure') || description.includes('orchestration')) {
      return 'devops';
    }

    return 'utilities';
  }

  generateTechStack(categories, startupIdea, options = {}) {
    const stack = {};
    const priorities = this.getCategoryPriorities(startupIdea);
    const mode = options.mode || 'standard';
    const maxComponents = mode === 'lean' ? 3 : 5;
    const allowedCategories = mode === 'lean'
      ? priorities.filter(category => category !== 'devops').slice(0, 4)
      : priorities;

    allowedCategories.forEach(category => {
      if (Object.keys(stack).length >= maxComponents) return;
      const candidates = categories[category] || [];
      if (candidates.length === 0) return;
      const ranked = [...candidates].sort((a, b) =>
        this.getCandidateStackScore(b, category, startupIdea, stack, { mode }) -
        this.getCandidateStackScore(a, category, startupIdea, stack, { mode })
      );
      const selected = ranked.find(item =>
        this.isComplexityAllowed({ ...stack, [category]: item }, startupIdea, mode) &&
        this.isCandidateAllowedForMode(item, category, mode)
      ) || ranked[0];
      stack[category] = selected;
    });

    if (mode === 'standard' && !stack.devops && (categories.devops || []).length > 0 && Object.keys(stack).length < maxComponents) {
      const ranked = [...categories.devops].sort((a, b) =>
        this.getCandidateStackScore(b, 'devops', startupIdea, stack, { mode }) -
        this.getCandidateStackScore(a, 'devops', startupIdea, stack, { mode })
      );
      if (ranked[0]) stack.devops = ranked[0];
    }

    Object.keys(categories).forEach(category => {
      if (stack[category] || categories[category].length === 0 || Object.keys(stack).length >= maxComponents) return;
      const ranked = [...categories[category]].sort((a, b) =>
        this.getCandidateStackScore(b, category, startupIdea, stack, { mode }) -
        this.getCandidateStackScore(a, category, startupIdea, stack, { mode })
      );
      const selected = ranked.find(item =>
        this.isComplexityAllowed({ ...stack, [category]: item }, startupIdea, mode) &&
        this.isCandidateAllowedForMode(item, category, mode)
      ) || ranked[0];
      if (selected && Object.keys(stack).length < 5) {
        stack[category] = selected;
      }
    });

    return stack;
  }

  getCategoryPriorities(startupIdea) {
    const idea = (startupIdea || '').toLowerCase();
    const priorities = [];

    if (idea.includes('rag') || idea.includes('知识库') || idea.includes('embedding')) {
      priorities.push('ai_ml', 'database', 'backend', 'frontend');
    } else if (idea.includes('agent') || idea.includes('工作流')) {
      priorities.push('ai_ml', 'backend', 'frontend', 'database');
    } else if (idea.includes('后台') || idea.includes('管理') || idea.includes('saas')) {
      priorities.push('frontend', 'backend', 'database', 'utilities');
    } else {
      priorities.push('frontend', 'backend', 'database');
    }

    priorities.push('devops', 'utilities');
    return [...new Set(priorities)];
  }

  getCandidateStackScore(item, category, startupIdea, currentStack = {}, options = {}) {
    const repo = item.repo;
    const dims = item.score?.dimensions || {};
    const highRiskCount = (item.risks || []).filter(r => (r.severityInfo?.priority || 0) >= 3).length;
    const mode = options.mode || 'standard';
    let total = item.score.total * 10;

    total += (dims.startupFit || 0) * 2;
    total += (dims.compatibility || 0) * 1.5;
    total += (dims.license || 0);

    if (category === 'backend' && ['TypeScript', 'Go', 'Python', 'Rust'].includes(repo.language)) total += 4;
    if (category === 'frontend' && ['TypeScript', 'JavaScript'].includes(repo.language)) total += 4;
    if (category === 'database' && /(postgres|redis|vector|database|chroma|elasticsearch|sql)/i.test(`${repo.name} ${repo.description || ''}`)) total += 4;
    if (category === 'ai_ml' && /(agent|llm|rag|embedding|langchain|model)/i.test(`${repo.name} ${repo.description || ''}`)) total += 4;
    if (category === 'devops' && /(docker|kubernetes|deploy|terraform)/i.test(`${repo.name} ${repo.description || ''}`)) total += 4;

    if ((repo.license?.spdx_id || '').match(/GPL|AGPL/i)) total -= 8;
    total -= highRiskCount * 6;

    if ((startupIdea || '').toLowerCase().includes('商用') && ['MIT', 'Apache-2.0', 'BSD-3-Clause', 'ISC'].includes(repo.license?.spdx_id || '')) {
      total += 4;
    }

    total += this.getCompatibilityMatrixBonus(repo, currentStack, category);
    total -= this.getComplexityPenalty(repo, startupIdea, mode);

    if (mode === 'lean') {
      if (category === 'devops') total -= 12;
      if (/enterprise|observability|distributed|cluster|helm|terraform|kubernetes/i.test(`${repo.name || ''} ${repo.description || ''}`)) total -= 8;
      if ((repo.license?.spdx_id || '').match(/GPL|AGPL/i)) total -= 6;
    } else {
      if (category === 'devops') total += 2;
      if (/production|scalable|enterprise|observability|monitoring/i.test(`${repo.name || ''} ${repo.description || ''}`)) total += 3;
    }

    return total;
  }

  getCompatibilityMatrixBonus(repo, currentStack, category) {
    const language = String(repo?.language || '').toLowerCase();
    const text = `${repo?.name || ''} ${repo?.description || ''}`.toLowerCase();
    let bonus = 0;

    Object.entries(currentStack).forEach(([existingCategory, item]) => {
      const existingRepo = item?.repo || {};
      const existingText = `${existingRepo.name || ''} ${existingRepo.description || ''}`.toLowerCase();
      const existingLang = String(existingRepo.language || '').toLowerCase();

      if (category === 'frontend' && existingCategory === 'backend') {
        if (language.includes('typescript') && existingLang.includes('typescript')) bonus += 2;
        if (/react|next/.test(text) && /node|express|nestjs/.test(existingText)) bonus += 1.5;
      }

      if (category === 'database' && existingCategory === 'backend') {
        if (/postgres|mysql|sqlite|redis/.test(text) && /python|typescript|go/.test(existingLang)) bonus += 1.5;
      }

      if (category === 'devops') {
        if (/docker|kubernetes|terraform/.test(text) && Object.keys(currentStack).length >= 2) bonus += 1.0;
      }

      if (category === 'ai_ml' && /rag|agent|embedding|llm/.test(text) && /postgres|redis|vector|database/.test(existingText)) {
        bonus += 1.5;
      }
    });

    return bonus;
  }

  getComplexityPenalty(repo, startupIdea, mode = 'standard') {
    const text = `${repo?.name || ''} ${repo?.description || ''}`.toLowerCase();
    let complexity = 0;

    if (/kubernetes|service mesh|elasticsearch cluster|redis cluster|cassandra|distributed/.test(text)) complexity += 3;
    if (/terraform|helm|ansible|orchestration/.test(text)) complexity += 2;
    if (/docker|deploy|ci\/cd|monitoring/.test(text)) complexity += 1;

    if ((startupIdea || '').toLowerCase().includes('原型') || (startupIdea || '').toLowerCase().includes('mvp')) {
      complexity += 1;
    }

    const multiplier = mode === 'lean' ? 1.8 : 1.0;
    return complexity * multiplier;
  }

  isComplexityAllowed(stack, startupIdea, mode = 'standard') {
    const threshold = mode === 'lean' ? 7 : 11;
    return this.calculateStackComplexity(stack, startupIdea) <= threshold;
  }

  isCandidateAllowedForMode(item, category, mode = 'standard') {
    if (mode !== 'lean') return true;
    const repo = item?.repo || {};
    const text = `${repo.name || ''} ${repo.description || ''}`.toLowerCase();
    if (category === 'devops') return false;
    if (/kubernetes|terraform|helm|service mesh|cluster|distributed|observability/.test(text)) return false;
    return true;
  }

  calculateStackComplexity(stack, startupIdea) {
    return Object.values(stack).reduce((sum, item) => {
      return sum + this.getComplexityPenalty(item?.repo || {}, startupIdea, 'standard');
    }, 0);
  }

  generateVibeCodingPrompt(techStack, startupIdea) {
    const components = Object.values(techStack).map(item => 
      `${item.repo.name} (${item.repo.language || 'unknown'})`
    ).join(', ');

    return `使用以下技术栈为 "${startupIdea}" 创建一个完整的应用程序：

技术组件：${components}

要求：
1. 遵循现代开发最佳实践和 Vibe Coding 原则
2. 实现完整的端到端功能流程
3. 包含必要的错误处理、输入验证和测试
4. 优化性能、安全性和用户体验
5. 提供清晰的文档、注释和部署说明
6. 确保各组件间的良好集成和兼容性

请生成完整的代码实现，包括所有必要的文件、配置和依赖管理。`;
  }

  generateSummary(techStack, startupIdea) {
    const componentCount = Object.keys(techStack).length;
    const technologies = Object.values(techStack).map(item => item.repo.name).join(', ');
    const complexity = this.calculateStackComplexity(techStack, startupIdea);
    
    if (componentCount === 0) {
      return `基于您的创业想法 "${startupIdea}"，当前暂未找到合适的技术组件。建议调整搜索关键词或扩大筛选范围。`;
    }
    
    return `基于您的创业想法 "${startupIdea}"，我们为您推荐了 ${componentCount} 个核心技术组件：${technologies}。这套组合不只是按单项高分挑选，还额外考虑了场景覆盖、许可证友好度、风险、技术层之间的搭配关系以及整体复杂度（当前复杂度 ${complexity.toFixed(1)}），更适合拿来快速验证 MVP。`;
  }
}

// 导出到全局
window.StackComposer = StackComposer;
