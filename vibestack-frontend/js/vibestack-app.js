/**
 * VibeStack AI 应用扩展 - 技术栈组合功能
 */

window.VibeStackApp = window.VibeStackApp || (() => {
  // 扩展主应用状态
  const extendedState = {
    startupIdea: '',        // 当前创业想法
    techStack: null,        // 当前技术栈组合
    isComposing: false      // 是否正在生成组合
  };
  const FEEDBACK_KEY = 'vibestack_feedback_profile';

  let mainApp = null;       // 引用主 App

  function init(mainAppInstance) {
    mainApp = mainAppInstance;
    bindComposeEvents();
    addComposeView();
  }

  function bindComposeEvents() {
    const composeBtn = document.getElementById('composeStackBtn');
    if (composeBtn) {
      composeBtn.addEventListener('click', handleComposeStack);
    }
  }

  async function handleComposeStack() {
    if (!mainApp?.state?.currentResults || mainApp.state.currentResults.length === 0) {
      alert('请先进行搜索获取项目结果');
      return;
    }

    const startupIdea = mainApp.state.lastParsed?.original || 
                       document.getElementById('searchInput')?.value || '未指定创业想法';
    
    extendedState.startupIdea = startupIdea;
    extendedState.isComposing = true;

    try {
      const serverComposition = mainApp?.state?.lastRecommendation?.composition;
      const serverPrompts = mainApp?.state?.lastRecommendation?.prompts;
      if (serverComposition && !serverComposition.error) {
        const composition = normalizeServerComposition(serverComposition, startupIdea, serverPrompts);
        if (!composition.vibeCodingPrompt) {
          const variantName = composition.stackVariants?.standard ? 'standard' : Object.keys(composition.stackVariants || {})[0] || 'standard';
          const promptResult = await GitHubAPI.generatePrompt({
            startupIdea,
            variantName,
            stack: composition.stackVariants?.[variantName] || composition.techStack,
            parsedQuery: mainApp.state.lastParsed || {},
            enableLLM: true,
          });
          composition.vibeCodingPrompt = promptResult?.prompt || composition.vibeCodingPrompt;
        }
        extendedState.techStack = composition;
        recordInteraction('compose_stack', { startupIdea, composition });
        showCompositionResult(composition);
        return;
      }

      // 使用 StackComposer 生成技术栈
      const composer = new StackComposer();
      const composition = composer.composeStack(mainApp.state.currentResults, startupIdea);
      
      if (composition.error) {
        alert(composition.error);
        return;
      }

      extendedState.techStack = composition;
      recordInteraction('compose_stack', { startupIdea, composition });
      
      // 显示组合结果
      showCompositionResult(composition);
      
    } catch (error) {
      console.error('生成技术栈组合失败:', error);
      alert('生成技术栈组合失败: ' + error.message);
    } finally {
      extendedState.isComposing = false;
    }
  }

  function normalizeServerComposition(serverComposition, startupIdea, prompts = {}) {
    const stackVariants = serverComposition.stackVariants || {};
    const techStack = stackVariants.standard || Object.values(stackVariants)[0] || {};
    return {
      startupIdea,
      recommendedProjects: serverComposition.recommendedProjects || [],
      techStack,
      stackVariants,
      vibeCodingPrompt: prompts.standard?.prompt || prompts.lean?.prompt || '',
      summary: serverComposition.summary || '',
    };
  }

  function showCompositionResult(composition) {
    const variants = composition.stackVariants || { standard: composition.techStack };
    const defaultVariant = variants.standard ? 'standard' : Object.keys(variants)[0];
    const activeStack = variants[defaultVariant] || composition.techStack;

    // 创建组合结果面板
    const resultPanel = document.createElement('div');
    resultPanel.className = 'composition-result-panel';
    resultPanel.innerHTML = `
      <div class="composition-header">
        <h2>VibeStack AI 技术栈组合方案</h2>
        <button class="btn-ghost close-composition">✕</button>
      </div>
      <div class="composition-content">
        <div class="composition-summary">
          <h3>📋 方案摘要</h3>
          <p>${composition.summary}</p>
        </div>

        <div class="composition-fit">
          <h3>组合判断</h3>
          <div class="composition-fit-grid">
            <div class="composition-fit-item">
              <span class="composition-fit-label">创业想法</span>
              <span class="composition-fit-value">${composition.startupIdea}</span>
            </div>
            <div class="composition-fit-item">
              <span class="composition-fit-label">核心组件数</span>
              <span class="composition-fit-value">${Object.keys(composition.techStack).length}</span>
            </div>
            <div class="composition-fit-item">
              <span class="composition-fit-label">推荐策略</span>
              <span class="composition-fit-value">${getCompositionStrategy(composition)}</span>
            </div>
            <div class="composition-fit-item">
              <span class="composition-fit-label">当前方案</span>
              <span class="composition-fit-value" id="activeVariantLabel">${formatVariantLabel(defaultVariant)}</span>
            </div>
          </div>
        </div>

        <div class="composition-variants">
          <h3>方案选择</h3>
          <div class="composition-variant-tabs">
            ${Object.keys(variants).map(key => `
              <button class="composition-variant-tab ${key === defaultVariant ? 'active' : ''}" data-variant="${key}">
                ${formatVariantLabel(key)}
              </button>
            `).join('')}
          </div>
          <p class="composition-variant-desc" id="variantDescription">${getVariantDescription(defaultVariant)}</p>
        </div>
        
        <div class="composition-stack">
          <h3>推荐技术栈</h3>
          <div class="composition-stack-meta" id="stackMeta">${renderStackMeta(activeStack, composition.startupIdea)}</div>
          <div class="stack-grid" id="stackGrid">${renderStackGrid(activeStack)}</div>
        </div>

        <div class="composition-next-steps">
          <h3>下一步建议</h3>
          <ul id="nextStepsList">
            ${getNextSteps(composition, defaultVariant).map(step => `<li>${step}</li>`).join('')}
          </ul>
        </div>
        
        <div class="composition-prompt">
          <h3>Vibe Coding 提示词</h3>
          <pre class="vibe-prompt">${composition.vibeCodingPrompt}</pre>
          <button class="btn-primary copy-prompt">复制提示词</button>
        </div>
      </div>
    `;

    // 添加到页面
    const mainContent = document.querySelector('.main-content');
    if (mainContent) {
      // 移除之前的组合面板（如果存在）
      const existingPanel = document.querySelector('.composition-result-panel');
      if (existingPanel) existingPanel.remove();
      
      mainContent.appendChild(resultPanel);
      
      // 绑定关闭事件
      resultPanel.querySelector('.close-composition').addEventListener('click', () => {
        resultPanel.remove();
      });
      
      // 绑定复制事件
      resultPanel.querySelector('.copy-prompt').addEventListener('click', () => {
        const promptText = composition.vibeCodingPrompt;
        navigator.clipboard.writeText(promptText).then(() => {
          recordInteraction('copy_prompt', { startupIdea: composition.startupIdea });
          const btn = resultPanel.querySelector('.copy-prompt');
          const originalText = btn.textContent;
          btn.textContent = '已复制！';
          setTimeout(() => btn.textContent = originalText, 2000);
        });
      });

      resultPanel.querySelectorAll('.composition-variant-tab').forEach(tab => {
        tab.addEventListener('click', () => {
          const variant = tab.dataset.variant;
          const stack = variants[variant] || composition.techStack;
          resultPanel.querySelectorAll('.composition-variant-tab').forEach(btn => btn.classList.remove('active'));
          tab.classList.add('active');
          resultPanel.querySelector('#activeVariantLabel').textContent = formatVariantLabel(variant);
          resultPanel.querySelector('#variantDescription').textContent = getVariantDescription(variant);
          resultPanel.querySelector('#stackMeta').innerHTML = renderStackMeta(stack, composition.startupIdea);
          resultPanel.querySelector('#stackGrid').innerHTML = renderStackGrid(stack);
          resultPanel.querySelector('#nextStepsList').innerHTML = getNextSteps(composition, variant).map(step => `<li>${step}</li>`).join('');
          recordInteraction('switch_variant', { variant, startupIdea: composition.startupIdea });
        });
      });
    }
  }

  function addComposeView() {
    // 可以在这里添加专门的组合视图，如果需要的话
  }

  function formatCategory(category) {
    const labels = {
      frontend: '前端层',
      backend: '后端层',
      database: '数据层',
      ai_ml: 'AI 能力层',
      devops: '部署层',
      utilities: '工具层',
    };
    return labels[category] || category;
  }

  function getStackRole(item) {
    const severeRisks = (item.risks || []).filter(r => (r.severityInfo?.priority || 0) >= 3).length;
    if (item.score.total >= 8 && severeRisks === 0) return '适合作为核心组件';
    if (item.score.total >= 6) return '适合作为增强组件';
    return '更适合作为验证样本';
  }

  function getStackReasons(category, item) {
    const dims = item.score?.dimensions || {};
    const reasons = [];

    if ((dims.startupFit || 0) >= 7) reasons.push('和当前创业想法贴合度高');
    if ((dims.updateFrequency || dims.update || 0) >= 7) reasons.push(`维护较活跃，最近更新 ${formatDate(item.repo.pushed_at)}`);
    if ((dims.license || 0) >= 8) reasons.push(`协议友好，当前为 ${item.repo.license?.spdx_id || '未声明'}`);
    if ((item.repo.stargazers_count || 0) >= 1000) reasons.push(`社区体量较大，已有 ${formatNumber(item.repo.stargazers_count)} Stars`);

    if (reasons.length === 0) {
      reasons.push(`当前更像 ${formatCategory(category)} 的候选方案，需要进一步验证`);
    }

    return reasons.slice(0, 3);
  }

  function renderStackGrid(stack) {
    return Object.entries(stack).map(([category, item]) => `
      <div class="stack-item">
        <div class="stack-category">${formatCategory(category)}</div>
        <div class="stack-project">
          <strong>${item.repo.full_name}</strong>
          <span class="stack-score">${item.score.total.toFixed(1)}/10</span>
        </div>
        <div class="stack-language">${item.repo.language || '未知'} · ${item.repo.license?.spdx_id || '未声明许可证'}</div>
        <p class="stack-description">${item.repo.description || '暂无描述'}</p>
        <div class="stack-role-badge">${getStackRole(item)}</div>
        <ul class="stack-reasons">
          ${getStackReasons(category, item).map(reason => `<li>${reason}</li>`).join('')}
        </ul>
      </div>
    `).join('');
  }

  function renderStackMeta(stack, startupIdea) {
    const items = Object.values(stack || {});
    const avg = items.reduce((sum, item) => sum + (item.score?.total || 0), 0) / Math.max(1, items.length);
    const complexity = items.reduce((sum, item) => {
      const text = `${item.repo?.name || ''} ${item.repo?.description || ''}`.toLowerCase();
      let value = 0;
      if (/kubernetes|elasticsearch|service mesh|distributed/.test(text)) value += 3;
      if (/terraform|helm|ansible/.test(text)) value += 2;
      if (/docker|deploy|monitoring|ci\/cd/.test(text)) value += 1;
      return sum + value;
    }, 0);

    return `
      <div class="composition-fit-grid">
        <div class="composition-fit-item">
          <span class="composition-fit-label">平均综合分</span>
          <span class="composition-fit-value">${avg.toFixed(1)}/10</span>
        </div>
        <div class="composition-fit-item">
          <span class="composition-fit-label">复杂度估计</span>
          <span class="composition-fit-value">${complexity.toFixed(1)}</span>
        </div>
        <div class="composition-fit-item">
          <span class="composition-fit-label">适用目标</span>
          <span class="composition-fit-value">${(startupIdea || '').includes('商用') ? '兼顾稳定与落地' : '优先验证与成型'}</span>
        </div>
      </div>
    `;
  }

  function getCompositionStrategy(composition) {
    const scores = Object.values(composition.techStack).map(item => item.score.total);
    const avg = scores.reduce((sum, score) => sum + score, 0) / Math.max(1, scores.length);
    if (avg >= 8) return '可以直接进入 MVP 组合验证';
    if (avg >= 6) return '先做 PoC，再决定哪些模块上生产';
    return '先保留为预研方案，不建议直接重投入';
  }

  function getNextSteps(composition, variant = 'standard') {
    const steps = [
      '先挑 1 个核心组件和 1 个配套组件跑通最小闭环。',
      '优先验证认证、部署、数据存储这些高耦合部分的兼容性。',
      '把高风险许可证或维护节奏慢的组件放在备选位，不要直接当唯一依赖。',
    ];

    if (variant === 'lean') {
      steps.push('轻量版方案优先验证速度，先避免同时引入过多基础设施。');
    } else {
      steps.push('标准版方案更完整，建议先做依赖梳理和部署顺序设计。');
    }

    if (Object.keys(composition.techStack).length >= 4) {
      steps.push('当前组合已经比较完整，建议先收敛范围，不要一开始就全量接入。');
    }

    return steps;
  }

  function formatDate(dateStr) {
    if (!dateStr) return '未知';
    const days = Math.floor((Date.now() - new Date(dateStr)) / 86400000);
    if (days <= 0) return '今天';
    if (days < 30) return `${days} 天前`;
    if (days < 365) return `${Math.floor(days / 30)} 个月前`;
    return `${Math.floor(days / 365)} 年前`;
  }

  function formatNumber(n) {
    if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
    if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
    return String(n || 0);
  }

  function formatVariantLabel(variant) {
    return variant === 'lean' ? '轻量版' : '标准版';
  }

  function getVariantDescription(variant) {
    return variant === 'lean'
      ? '更适合原型验证，优先压低部署和维护复杂度。'
      : '更适合完整方案评估，兼顾扩展性、稳定性和功能覆盖。';
  }

  function getPreferenceProfile() {
    try {
      return JSON.parse(localStorage.getItem(FEEDBACK_KEY) || '{}');
    } catch (err) {
      console.warn('读取反馈画像失败:', err);
      return {};
    }
  }

  function recordInteraction(type, payload = {}) {
    try {
      const profile = getPreferenceProfile();
      profile.actions = profile.actions || {};
      profile.languages = profile.languages || {};
      profile.licenses = profile.licenses || {};
      profile.themes = profile.themes || {};

      profile.actions[type] = (profile.actions[type] || 0) + 1;

      const repo = payload.repo || null;
      if (repo) {
        const language = String(repo.language || '').toLowerCase();
        const license = String(repo.license?.spdx_id || '').toLowerCase();
        const text = `${repo.name || ''} ${repo.description || ''} ${(repo.topics || []).join(' ')}`.toLowerCase();

        if (language) profile.languages[language] = (profile.languages[language] || 0) + 1;
        if (license) profile.licenses[license] = (profile.licenses[license] || 0) + 1;

        ['rag', 'agent', 'saas', 'auth', 'api', 'deployment', 'vector', 'database'].forEach(theme => {
          if (text.includes(theme)) {
            profile.themes[theme] = (profile.themes[theme] || 0) + 1;
          }
        });
      }

      localStorage.setItem(FEEDBACK_KEY, JSON.stringify(profile));
    } catch (err) {
      console.warn('记录反馈失败:', err);
    }
  }

  return {
    init: init,
    getState: () => extendedState,
    recordInteraction,
    getPreferenceProfile
  };
})();
