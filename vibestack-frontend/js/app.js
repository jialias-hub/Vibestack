/**
 * GitHub Insight - 主应用入口
 * 技术选型决策工具
 */

const App = (() => {
  const INITIAL_ENRICH_CONCURRENCY = 4;

  // 应用状态
  const state = {
    currentResults: [],   // 当前搜索结果
    candidateList: [],    // 候选列表
    compareList: [],      // 对比列表
    currentView: 'home',  // home | results | candidates | compare | settings
    isLoading: false,
    isRefining: false,
    lastParsed: null,     // 最近一次 NLP 解析结果
    lastRecommendation: null,
    previousView: 'home',
    searchMode: 'stack',
    uiFilters: {
      stage: null,
      license: null,
      language: null,
      quality: [],
      output: [],
    },
    entrepreneurProfile: {
      startupStage: '',
      painPoint: '',
      teamStack: '',
      teamSize: '',
      opsLevel: '',
    },
    activeComposerMenu: null,
  };

  // DOM 元素缓存
  let els = {};

  /**
   * 初始化应用
   */
  function init() {
    cacheElements();
    bindEvents();
    renderInitialState();
    checkRateLimit();
  }

  /**
   * 缓存常用 DOM 元素
   */
  function cacheElements() {
    els = {
      searchInput:    document.getElementById('searchInput'),
      resultsSearchInput: document.getElementById('resultsSearchInput'),
      searchBtn:      document.getElementById('searchBtn'),
      refineQueryBtn: document.getElementById('refineQueryBtn'),
      resultsSearchBtn: document.getElementById('resultsSearchBtn'),
      resultsContainer: document.getElementById('resultsContainer'),
      resultsSearchMeta: document.getElementById('resultsSearchMeta'),
      composeStackBtn: document.getElementById('composeStackBtn'),
      detailPanel:    document.getElementById('detailPanel'),
      comparePanel:   document.getElementById('comparePanel'),
      candidatesPanel: document.getElementById('candidatesPanel'),
      settingsPanel:  document.getElementById('settingsPanel'),
      categoriesGrid: document.getElementById('categoriesGrid'),
      historyContainer: document.getElementById('historyContainer'),
      composerTools: document.getElementById('composerTools'),
      composerMenuLayer: document.getElementById('composerMenuLayer'),
      homeView:       document.getElementById('homeView'),
      resultsView:    document.getElementById('resultsView'),
      resultCount:    document.getElementById('resultCount'),
      compareCount:   document.getElementById('compareCount'),
      candidateCount: document.getElementById('candidateCount'),
      tokenInput:     document.getElementById('tokenInput'),
      tokenStatus:    document.getElementById('tokenStatus'),
      apiBaseInput:   document.getElementById('apiBaseInput'),
      queryAnalysis:  document.getElementById('queryAnalysis'),
      heroGuide:      document.getElementById('heroGuide'),
      profileStartupStage: document.getElementById('profileStartupStage'),
      profilePainPoint: document.getElementById('profilePainPoint'),
      profileTeamStack: document.getElementById('profileTeamStack'),
      profileTeamSize: document.getElementById('profileTeamSize'),
      profileOpsLevel: document.getElementById('profileOpsLevel'),
      profileDrawer: document.getElementById('profileDrawer'),
      profileSummaryText: document.getElementById('profileSummaryText'),
      searchModeSwitch: document.getElementById('searchModeSwitch'),
      searchModeHint: document.getElementById('searchModeHint'),
      candidatesContainer: document.getElementById('candidatesContainer'),
      candidatesSummary: document.getElementById('candidatesSummary'),
    };
  }

  /**
   * 绑定事件
   */
  function bindEvents() {
    // 搜索
    els.searchBtn.addEventListener('click', handleSearch);
    els.refineQueryBtn?.addEventListener('click', handleRefineQuery);
    els.searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSearch();
      }
    });
    els.resultsSearchBtn?.addEventListener('click', handleSearchFromResults);
    els.resultsSearchInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleSearchFromResults();
    });
    els.searchInput?.addEventListener('input', syncSearchInputs);
    els.resultsSearchInput?.addEventListener('input', syncSearchInputs);
    bindEntrepreneurProfileEvents();

    // 热门分类点击
    els.categoriesGrid?.addEventListener('click', (e) => {
      const btn = e.target.closest('.category-btn');
      if (btn) {
        els.searchInput.value = btn.dataset.query;
        handleSearch();
      }
    });

    // 历史记录点击
    els.historyContainer?.addEventListener('click', (e) => {
      const clearBtn = e.target.closest('[data-action="clear-history"]');
      if (clearBtn) {
        UI.clearSearchHistory();
        UI.renderSearchHistory(els.historyContainer);
        return;
      }
      const btn = e.target.closest('.history-tag');
      if (btn) {
        els.searchInput.value = btn.dataset.query;
        handleSearch();
      }
    });

    els.composerTools?.addEventListener('click', (e) => {
      const btn = e.target.closest('.composer-menu-trigger');
      if (!btn || !els.searchInput) return;
      toggleComposerMenu(btn.dataset.menu);
    });

    els.composerMenuLayer?.addEventListener('click', (e) => {
      const option = e.target.closest('.composer-menu-option');
      if (!option) return;
      toggleUiFilter(option.dataset.filterKey, option.dataset.filterValue);
    });

    document.addEventListener('click', handleDocumentClick);

    // 结果点击事件代理
    els.resultsContainer.addEventListener('click', (e) => {
      const detailBtn = e.target.closest('.btn-detail');
      if (detailBtn) {
        const index = parseInt(detailBtn.dataset.index);
        handleDetailView(index);
        return;
      }

      const compareBtn = e.target.closest('.btn-compare');
      if (compareBtn) {
        const index = parseInt(compareBtn.dataset.index);
        handleAddToCompare(index);
        return;
      }

      const candidateBtn = e.target.closest('.btn-candidate');
      if (candidateBtn) {
        const index = parseInt(candidateBtn.dataset.index);
        handleCandidateAction(index, candidateBtn.dataset.action || 'toggle');
      }
    });

    // 导航按钮
    document.querySelector('.nav-brand')?.addEventListener('click', () => switchView('home'));
    document.getElementById('newSearchBtn')?.addEventListener('click', startNewSearch);
    document.getElementById('navHome')?.addEventListener('click', () => switchView('home'));
    document.getElementById('navCandidates')?.addEventListener('click', () => switchView('candidates'));
    document.getElementById('navCompare')?.addEventListener('click', () => switchView('compare'));
    document.getElementById('navSettings')?.addEventListener('click', () => switchView('settings'));
    document.getElementById('backToHomeBtn')?.addEventListener('click', () => switchView('home'));
    document.getElementById('backFromCandidates')?.addEventListener('click', navigateBack);
    document.getElementById('backFromCompare')?.addEventListener('click', navigateBack);
    document.getElementById('backFromSettings')?.addEventListener('click', navigateBack);
    document.getElementById('refreshCandidates')?.addEventListener('click', loadCandidates);

    // Token 保存
    document.getElementById('saveApiBase')?.addEventListener('click', handleSaveApiBase);
    document.getElementById('saveToken')?.addEventListener('click', handleSaveToken);
    document.getElementById('clearToken')?.addEventListener('click', handleClearToken);

    // 对比面板关闭
    document.getElementById('closeCompare')?.addEventListener('click', navigateBack);
    document.getElementById('closeHeroGuide')?.addEventListener('click', dismissHeroGuide);

    // 详情遮罩关闭
    document.getElementById('panelOverlay')?.addEventListener('click', () => {
      closeDetailPanel();
    });

    // 用户友好详情面板中的加入对比
    document.addEventListener('addToCompare', (e) => {
      const repoData = e.detail;
      if (!repoData?.repo?.full_name) return;
      toggleCompareItem(repoData);
    });

    document.addEventListener('toggleCandidate', (e) => {
      const repoData = e.detail;
      if (!repoData?.repo?.full_name) return;
      toggleCandidateItem(repoData);
    });

    document.addEventListener('adoptCandidate', (e) => {
      const repoData = e.detail;
      if (!repoData?.repo?.full_name) return;
      markCandidateAdopted(repoData);
    });

    document.addEventListener('candidateListAction', (e) => {
      const { fullName, action } = e.detail || {};
      if (!fullName || !action) return;
      if (action === 'remove') {
        removeCandidateByFullName(fullName);
      } else if (action === 'adopt') {
        adoptCandidateByFullName(fullName);
      }
    });

    els.searchModeSwitch?.addEventListener('click', (e) => {
      const btn = e.target.closest('.search-mode-btn');
      if (!btn) return;
      setSearchMode(btn.dataset.mode || 'stack');
    });

    // 清空对比
    document.getElementById('clearCompare')?.addEventListener('click', () => {
      state.compareList = [];
      updateCompareCount();
    });
  }

  /**
   * 渲染初始状态
   */
  function renderInitialState() {
    UI.renderHotCategories(els.categoriesGrid);
    UI.renderSearchHistory(els.historyContainer);
    if (els.apiBaseInput) {
      els.apiBaseInput.value = GitHubAPI.getVibeStackApiBase();
    }
    updateComposeEntry(false);
    updateTokenStatus();
    setupHeroGuide();
    setSearchMode(state.searchMode);
    syncProfileSummary();
    loadCandidates();
    syncComposerToolState();
    syncComposerActionState();
  }

  /**
   * 执行搜索
   */
  async function handleSearch() {
    const rawQuery = els.searchInput.value.trim();
    if (!rawQuery || state.isLoading) return;
    if (state.searchMode === 'repo') {
      await handleRepoAnalysis(rawQuery);
      return;
    }
    syncSearchInputs('home');
    state.isLoading = true;
    syncComposerActionState();

    // 保存历史
    UI.saveSearchHistory(rawQuery);
    window.VibeStackApp?.recordInteraction?.('search', { query: rawQuery });

    // 切换到结果视图
    switchView('results');
    updateLoadingState({
      stage: '阶段 1/2',
      message: '正在理解你的想法，并寻找最合适的开源方案…',
    });

    try {
      const recommendation = await GitHubAPI.recommendStack(rawQuery, {
        limit: 30,
        enableLLM: true,
        uiFilters: state.uiFilters,
        entrepreneurProfile: state.entrepreneurProfile,
        searchMode: state.searchMode,
      });

      if (recommendation?.contentSafetyViolation) {
        state.lastParsed = null;
        state.lastRecommendation = recommendation;
        updateComposeEntry(false);
        els.resultsContainer.innerHTML = `
          <div class="empty-state">
            <div class="empty-icon empty-glyph" aria-hidden="true"></div>
            <h3>该需求无法处理</h3>
            <p>${recommendation?.violationReason || '输入触发了内容安全校验，已拒绝继续推荐。'}</p>
          </div>`;
        els.resultCount.textContent = '0 个结果';
        return;
      }

      const parsed = normalizeBackendParsed(recommendation?.parsed, rawQuery);
      let items = normalizeBackendResults(
        recommendation?.repos || [],
        parsed,
        recommendation?.recommendationSummary || [],
      );

      state.lastParsed = parsed;
      state.lastRecommendation = recommendation;
      renderQueryAnalysis(parsed);
      window.VibeStackApp?.recordInteraction?.('search', { query: rawQuery, parsed });

      if (items.length === 0) {
        updateComposeEntry(false);
        els.resultsContainer.innerHTML = `
          <div class="empty-state">
            <div class="empty-icon empty-glyph" aria-hidden="true"></div>
            <h3>未找到"${rawQuery}"相关项目</h3>
            <p>这次还没有找到足够贴近的结果。你可以补充场景、技术偏好或上线约束，我会继续帮你缩小范围。</p>
          </div>`;
        els.resultCount.textContent = '0 个结果';
        return;
      }

      // 按评分排序
      items.sort((a, b) => b.score.total - a.score.total);
      state.currentResults = items;
      annotateCandidateState(state.currentResults);
      updateComposeEntry(items.length > 0);

      updateLoadingState({
        stage: '阶段 2/2',
        message: `正在比对前 ${Math.min(state.currentResults.length, 30)} 个候选项目的落地价值…`,
        progress: 0,
        total: state.currentResults.length,
      });
      await enrichResultsInPlace(state.currentResults, {
        concurrency: INITIAL_ENRICH_CONCURRENCY,
        rerender: false,
        onProgress: ({ completed, total }) => {
          updateLoadingState({
            stage: '阶段 2/2',
            message: '正在补充项目细节，给你更稳妥的推荐顺序…',
            progress: completed,
            total,
          });
        },
      });

      // 渲染
      state.currentResults.sort((a, b) => b.score.total - a.score.total);
      UI.renderResultCards(state.currentResults, els.resultsContainer);
      const filterNote = state.searchMode === 'feature'
        ? '（按单功能匹配度排序）'
        : parsed.isNLP ? `（已按需求智能筛选）` : `（按综合评分排序）`;
      els.resultCount.textContent = `${state.currentResults.length} 个结果${filterNote}`;
      renderResultsSearchMeta(parsed);

    } catch (error) {
      updateComposeEntry(false);
      UI.showError(els.resultsContainer, error.message);
      els.resultCount.textContent = '搜索失败';
    } finally {
      state.isLoading = false;
      syncComposerActionState();
      checkRateLimit();
    }
  }

  async function handleRefineQuery() {
    const rawQuery = els.searchInput?.value.trim();
    if (!rawQuery || state.isRefining) return;
    if (state.searchMode === 'repo') {
      alert('仓库分析模式不需要完善需求，直接输入 GitHub 链接或 owner/repo 即可。');
      return;
    }

    state.isRefining = true;
    syncComposerActionState();

    try {
      const result = await GitHubAPI.refineQuery(rawQuery, {
        enableLLM: true,
        uiFilters: state.uiFilters,
        entrepreneurProfile: state.entrepreneurProfile,
      });
      const refinedQuery = String(result?.refinedQuery || '').trim();
      if (refinedQuery) {
        els.searchInput.value = refinedQuery;
        syncSearchInputs('home');
      }
      els.searchInput?.focus();
      els.searchInput?.setSelectionRange(els.searchInput.value.length, els.searchInput.value.length);
    } catch (error) {
      alert(error.message || '需求完善失败，请稍后重试');
    } finally {
      state.isRefining = false;
      syncComposerActionState();
    }
  }

  function normalizeBackendParsed(parsed, rawQuery) {
    const fallback = Query.parseQuery(rawQuery);
    if (!parsed || typeof parsed !== 'object') return fallback;

    const languages = parsed.languages || parsed.constraints?.languages || [];
    const license = parsed.license || parsed.constraints?.license || { preferred: null, excluded: [], isPermissive: false };
    const qualities = parsed.qualities || parsed.constraints?.qualities || [];
    const minStars = parsed.minStars || parsed.constraints?.minStars || 0;
    const stage = parsed.stage || parsed.constraints?.stage || 'unknown';
    const domainLabels = parsed.scenarios?.map(item => item.label) || parsed.userTags?.domain || [];

    const normalized = {
      ...fallback,
      original: parsed.original || rawQuery,
      normalized: parsed.normalized || rawQuery,
      searchQuery: parsed.searchQuery || parsed.searchCandidates?.[0] || fallback.searchQuery,
      search: {
        query: parsed.searchQuery || parsed.searchCandidates?.[0] || fallback.searchQuery,
        strategy: parsed.llm?.used ? 'tailored_match' : 'direct_match',
        candidates: (parsed.searchCandidates || []).map(query => ({ query, strategy: 'backend_candidate' })),
        usedQuery: parsed.searchQuery || parsed.searchCandidates?.[0] || fallback.searchQuery,
        usedStrategy: parsed.llm?.used ? 'tailored_match' : 'direct_match',
      },
      confidence: parsed.confidence ?? parsed.llm?.confidence ?? fallback.confidence,
      filters: {
        languages,
        license,
        qualities,
        exclusions: fallback.filters?.exclusions || [],
        minStars,
        stage,
      },
      entrepreneurProfile: parsed.entrepreneurProfile || state.entrepreneurProfile || {},
      searchMode: parsed.searchMode || state.searchMode || 'stack',
      filterConfig: {
        languages,
        license,
        qualities,
        exclusions: fallback.filters?.exclusions || [],
        minStars,
        stage,
      },
      scenarios: domainLabels.map(label => ({ label, searchTerms: [] })),
      stage,
      preferredStack: parsed.preferredStack || fallback.preferredStack,
      userTags: {
        domains: parsed.userTags?.domain || [],
        stages: parsed.userTags?.scenario || (stage === 'unknown' ? [] : [stage]),
        qualities: qualities.map(item => item.filter || item.label || item),
        constraints: languages.map(language => `language:${String(language).toLowerCase()}`),
      },
      extractedEntities: buildExtractedEntities({ languages, license, qualities, minStars, stage, domainLabels }),
      entities: buildExtractedEntities({ languages, license, qualities, minStars, stage, domainLabels }),
      isNLP: true,
      contentSafetyCheck: parsed.contentSafetyCheck || '合规',
      contentSafetyViolation: Boolean(parsed.contentSafetyViolation),
      violationReason: parsed.violationReason || null,
      semanticParse: parsed.semanticParse || null,
      ambiguityAnalysis: parsed.ambiguityAnalysis || null,
    };

    return normalized;
  }

  function normalizeBackendResults(items, parsed, recommendationSummary = []) {
    const summaryByRepo = new Map(
      (recommendationSummary || [])
        .filter(item => item?.fullName)
        .map(item => [item.fullName, item])
    );

    return (items || []).map(item => {
      const repo = item.repo || item.fullInfo?.details || {};
      const fullInfo = normalizeFullInfo(item.fullInfo, repo);
      const score = buildDisplayScore(item.score, fullInfo, parsed);
      const tags = item.tags || Tags.getAllTags(repo, score);
      const risks = normalizeBackendRisks(item.risks || [], repo, fullInfo);
      const recommendationSummary = summaryByRepo.get(repo.full_name || repo.name) || null;

      return {
        repo,
        fullInfo,
        score,
        tags,
        risks,
        candidateStatus: getCandidateStatus(repo.full_name || repo.name),
        recommendationSummary,
        filterDecision: {
          excluded: false,
          penalty: 0,
          reasons: [],
        },
      };
    });
  }

  function normalizeBackendScore(score = {}) {
    const dimensions = {
      ...(score.dimensions || {}),
      update: score.dimensions?.update || score.dimensions?.updateFrequency,
      contributors: score.dimensions?.contributors || score.dimensions?.maintainers,
      releases: score.dimensions?.releases || score.dimensions?.releaseFrequency,
    };
    const total = Number(score.total || 0);
    return {
      ...score,
      total,
      baseTotal: score.baseTotal ?? total,
      finalTotal: score.finalTotal ?? total,
      dimensions,
      breakdown: score.breakdown || {
        baseTotal: score.baseTotal ?? total,
        finalTotal: score.finalTotal ?? total,
        synergyBonus: 0,
        preferenceBonus: 0,
        penalty: 0,
      },
    };
  }

  function buildDisplayScore(score = {}, fullInfo, parsed = null) {
    const normalized = normalizeBackendScore(score);
    const dims = normalized.dimensions || {};
    const hasVibeDimensions = ['startupFit', 'vibeFriendly', 'compatibility'].every(key => dims[key] != null);
    const hasRichBreakdown = normalized.breakdown && normalized.breakdown.baseTotal != null;

    if (hasVibeDimensions && hasRichBreakdown) {
      return normalized;
    }

    try {
      const startupIdea = parsed?.original || state.lastParsed?.original || '';
      const computed = VibeStackScoring.calculateScore(
        fullInfo || normalized.fullInfo || {},
        startupIdea,
        parsed?.preferredStack || state.lastParsed?.preferredStack || {},
        {
          stage: parsed?.stage || state.lastParsed?.stage || 'unknown',
          preferenceProfile: window.VibeStackApp?.getPreferenceProfile?.() || null,
          entrepreneurProfile: state.entrepreneurProfile,
        }
      );

      return {
        ...normalized,
        ...computed,
        total: computed.total ?? normalized.total,
        baseTotal: computed.baseTotal ?? normalized.baseTotal,
        finalTotal: computed.finalTotal ?? normalized.finalTotal,
        dimensions: {
          ...(normalized.dimensions || {}),
          ...(computed.dimensions || {}),
        },
        breakdown: {
          ...(normalized.breakdown || {}),
          ...(computed.breakdown || {}),
        },
        weights: computed.weights || normalized.weights,
        bonuses: computed.bonuses || normalized.bonuses,
      };
    } catch (err) {
      console.warn('buildDisplayScore fallback failed:', err);
      return normalized;
    }
  }

  function normalizeBackendRisks(risks, repo, fullInfo) {
    if (!Array.isArray(risks) || risks.length === 0) {
      return Risk.assessRisks(repo, fullInfo || {});
    }

    return risks.map(risk => ({
      ...risk,
      icon: risk.icon || getRiskIcon(risk.type, risk.severity),
      severityInfo: risk.severityInfo || Risk.SEVERITY_MAP[risk.severity] || Risk.SEVERITY_MAP.low,
    }));
  }

  function normalizeFullInfo(fullInfo, repo) {
    if (fullInfo?.details) return fullInfo;
    return {
      details: repo,
      contributors: [],
      releases: [],
      issues: [],
      readme: null,
    };
  }

  function buildExtractedEntities({ languages = [], license = {}, qualities = [], minStars = 0, stage = 'unknown', domainLabels = [] }) {
    const entities = [];
    if (languages.length > 0) entities.push({ type: '语言', value: languages.join(', '), icon: '💻' });
    if (domainLabels.length > 0) entities.push({ type: '领域', value: domainLabels.join(', '), icon: '🏷️' });
    if (license.preferred) entities.push({ type: '许可证', value: license.preferred, icon: '📜' });
    if (license.isPermissive) entities.push({ type: '协议偏好', value: '商用友好', icon: '💼' });
    if (qualities.length > 0) entities.push({ type: '质量要求', value: qualities.map(item => item.label || item.filter || item).join(', '), icon: '✅' });
    if (minStars > 0) entities.push({ type: 'Stars', value: `≥ ${minStars}`, icon: '⭐' });
    if (stage !== 'unknown') entities.push({ type: '阶段', value: stage === 'prototype' ? '原型期 / 快速验证' : '商用期 / 稳定扩张', icon: '🚦' });
    return entities;
  }

  function getRiskIcon(type, severity) {
    if (type === 'License') return severity === 'high' ? '⚠️' : '📜';
    if (type === 'Update') return severity === 'high' ? '💀' : '🐌';
    if (type === 'Status') return '🗄️';
    if (type === 'Community') return '👻';
    if (type === 'Maintainer') return '🧑';
    return '⚠️';
  }

  async function executeSearchWithFallback(parsed) {
    const candidates = parsed?.search?.candidates?.length
      ? parsed.search.candidates
      : [{ query: parsed.searchQuery, strategy: parsed?.search?.strategy || 'raw' }];

    let lastResult = { items: [] };

    for (const candidate of candidates) {
      try {
        const result = await GitHubAPI.searchRepos(candidate.query, { perPage: 15 });
        const items = result?.items || [];
        lastResult = result || { items: [] };

        if (items.length > 0) {
          parsed.searchQuery = candidate.query;
          parsed.search = {
            ...(parsed.search || {}),
            usedQuery: candidate.query,
            usedStrategy: candidate.strategy,
            query: parsed.search?.query || candidate.query,
            strategy: parsed.search?.strategy || candidate.strategy,
          };
          return result;
        }
      } catch (err) {
        console.warn('search candidate failed:', candidate, err);
      }
    }

    parsed.search = {
      ...(parsed.search || {}),
      usedQuery: candidates[0]?.query || parsed.searchQuery,
      usedStrategy: candidates[0]?.strategy || parsed?.search?.strategy || 'raw',
    };
    return lastResult;
  }

  function handleSearchFromResults() {
    if (!els.resultsSearchInput) return;
    els.searchInput.value = els.resultsSearchInput.value;
    handleSearch();
  }

  function syncSearchInputs(source = null) {
    if (!els.searchInput || !els.resultsSearchInput) return;
    if (source === 'home') {
      els.resultsSearchInput.value = els.searchInput.value;
      return;
    }
    if (source === 'results') {
      els.searchInput.value = els.resultsSearchInput.value;
      return;
    }

    if (document.activeElement === els.resultsSearchInput) {
      els.searchInput.value = els.resultsSearchInput.value;
    } else {
      els.resultsSearchInput.value = els.searchInput.value;
    }
  }

  function renderResultsSearchMeta(parsed) {
    const el = els.resultsSearchMeta;
    if (!el) return;

    const chips = [];
    if (state.searchMode === 'feature') chips.push({ label: '模式', value: '单功能找项目' });
    if (state.searchMode === 'repo') chips.push({ label: '模式', value: '单仓库分析' });
    if (parsed.original) chips.push({ label: '需求', value: truncateText(parsed.original, 28) });
    if ((parsed.filters?.languages || []).length > 0) chips.push({ label: '语言', value: parsed.filters.languages.join(' / ') });
    if (parsed.filters?.license?.preferred) chips.push({ label: '许可证', value: parsed.filters.license.preferred });
    if (parsed.filters?.license?.isPermissive) chips.push({ label: '协议偏好', value: '商用友好' });
    if ((parsed.filters?.qualities || []).length > 0) chips.push({ label: '质量要求', value: parsed.filters.qualities.map(q => q.label).join(' / ') });
    if (parsed.filters?.minStars > 0) chips.push({ label: 'Stars', value: `≥ ${parsed.filters.minStars}` });
    if (state.entrepreneurProfile.painPoint) chips.push({ label: '痛点', value: formatProfileLabel('painPoint', state.entrepreneurProfile.painPoint) });
    if (state.entrepreneurProfile.teamStack) chips.push({ label: '团队栈', value: state.entrepreneurProfile.teamStack });
    if (state.entrepreneurProfile.opsLevel) chips.push({ label: '运维', value: formatProfileLabel('opsLevel', state.entrepreneurProfile.opsLevel) });
    el.innerHTML = chips.slice(0, 4).map(chip => `
      <div class="results-meta-chip">
        <span class="results-meta-label">${chip.label}</span>
        <span class="results-meta-value">${chip.value}</span>
      </div>
    `).join('');
  }

  /**
   * 渲染查询分析卡片
   */
  function renderQueryAnalysis(parsed) {
    const el = els.queryAnalysis;
    if (!el) return;

    if (!parsed.isNLP) {
      el.style.display = 'none';
      return;
    }

    el.style.display = 'block';
    const entities = parsed.extractedEntities;
    const summaryText = entities.length > 0
      ? `已结合你的需求重点整理出 ${entities.length} 个关键信息`
      : '已按你的原始想法继续寻找更贴近的项目';

    el.innerHTML = `
      <details class="qa-card">
        <summary class="qa-header">
          <div>
            <div class="qa-eyebrow">本次理解</div>
            <span class="qa-title">${summaryText}</span>
          </div>
          <span class="qa-header-side">
            <span class="qa-badge">已优化推荐</span>
            <span class="qa-toggle" aria-hidden="true"></span>
          </span>
        </summary>
        <div class="qa-body">
          <div class="qa-original">
            <span class="qa-label">你的想法</span>
            <span class="qa-value">${parsed.original}</span>
          </div>
          ${renderEntrepreneurProfileSummary()}
          ${entities.length > 0 ? `
          <div class="qa-entities">
            ${entities.map(e => `
              <div class="qa-entity">
                <span class="qa-entity-type">${e.type}</span>
                <span class="qa-entity-value">${e.value}</span>
              </div>
            `).join('')}
          </div>` : ''}
          <div class="qa-search">
            <span class="qa-label">推荐重点</span>
            <code class="qa-code">${buildFriendlySearchFocus(parsed)}</code>
          </div>
        </div>
      </details>
    `;
  }

  function buildFriendlySearchFocus(parsed) {
    const focus = [];
    const domains = parsed?.userTags?.domains || [];
    const languages = parsed?.filters?.languages || [];
    const qualities = (parsed?.filters?.qualities || []).map(item => item.label || item.filter || item);

    if (domains.length > 0) focus.push(domains.slice(0, 2).join(' / '));
    if (languages.length > 0) focus.push(`优先 ${languages.join(' / ')}`);
    if (qualities.length > 0) focus.push(qualities.slice(0, 2).join(' / '));
    if (parsed?.filters?.license?.isPermissive) focus.push('商用友好');
    if (parsed?.filters?.minStars > 0) focus.push(`社区基础 ≥ ${parsed.filters.minStars} Stars`);

    return focus.length > 0 ? focus.join(' · ') : '围绕你的需求做更贴近的项目匹配';
  }

  function truncateText(text, maxLength = 32) {
    if (!text || text.length <= maxLength) return text;
    return `${text.slice(0, maxLength)}…`;
  }

  function bindEntrepreneurProfileEvents() {
    const mappings = [
      ['profileStartupStage', 'startupStage'],
      ['profilePainPoint', 'painPoint'],
      ['profileTeamStack', 'teamStack'],
      ['profileTeamSize', 'teamSize'],
      ['profileOpsLevel', 'opsLevel'],
    ];

    mappings.forEach(([elementKey, stateKey]) => {
      const element = els[elementKey];
      if (!element) return;
      element.addEventListener('change', () => {
        state.entrepreneurProfile[stateKey] = element.value || '';
        if (stateKey === 'startupStage') {
          state.uiFilters.stage = element.value === 'prototype' || element.value === 'growth'
            ? element.value
            : null;
        }
        syncProfileSummary();
        syncComposerToolState();
      });
    });
  }

  function renderEntrepreneurProfileSummary() {
    const entries = Object.entries(state.entrepreneurProfile)
      .filter(([, value]) => Boolean(value))
      .map(([key, value]) => formatProfileLabel(key, value))
      .filter(Boolean);

    if (entries.length === 0) return '';

    return `
      <div class="qa-search">
        <span class="qa-label">创业画像</span>
        <code class="qa-code">${entries.join(' · ')}</code>
      </div>
    `;
  }

  function syncProfileSummary() {
    if (!els.profileSummaryText) return;
    const entries = Object.entries(state.entrepreneurProfile)
      .filter(([, value]) => Boolean(value))
      .map(([key, value]) => formatProfileLabel(key, value))
      .filter(Boolean);

    els.profileSummaryText.textContent = entries.length > 0
      ? entries.slice(0, 3).join(' · ')
      : '可选补充，用来提升创业适配度';
  }

  function formatProfileLabel(key, value) {
    const labelMap = {
      startupStage: {
        prototype: '种子期 / MVP',
        growth: '成长期 / 商用化',
        mature: '成熟期 / 稳定扩张',
      },
      painPoint: {
        cost: '降本优先',
        speed: '快速上线',
        learning: '低学习成本',
        compliance: '商用合规',
        scale: '可扩展性',
      },
      teamSize: {
        solo: '1-2 人团队',
        small: '3-5 人团队',
        medium: '5 人以上团队',
      },
      opsLevel: {
        none: '几乎没有运维',
        docker: '会 Docker',
        cloud: '可维护云服务',
      },
    };

    return labelMap[key]?.[value] || value;
  }

  function applyFilterPenaltyToItem(item) {
    const penalty = item?.filterDecision?.penalty || 0;
    const baseTotal = Number(
      item?.score?.breakdown?.baseTotal ??
      item?.score?.baseTotal ??
      item?.score?.total ??
      0
    );
    const adjustedTotal = Math.max(1, Math.min(10, Math.round((baseTotal - penalty) * 10) / 10));

    return {
      ...item,
      score: {
        ...item.score,
        baseTotal,
        finalTotal: adjustedTotal,
        penalty,
        total: adjustedTotal,
        breakdown: {
          ...(item.score?.breakdown || {}),
          baseTotal,
          penalty,
          finalTotal: adjustedTotal,
        },
      },
    };
  }

  /**
   * 后台获取详细信息（丰富评分）
   */
  async function enrichTopResults(count) {
    await enrichResultsInPlace(state.currentResults.slice(0, count), {
      concurrency: INITIAL_ENRICH_CONCURRENCY,
      rerender: true,
    });
  }

  /**
   * 查看详情
   */
  async function handleDetailView(index) {
    const item = state.currentResults[index];
    if (!item) return;
    window.VibeStackApp?.recordInteraction?.('detail_view', { repo: item.repo });

    // 如果没有完整信息，先获取
    if (!item.fullInfo || !item.fullInfo.details || (item.fullInfo.contributors || []).length === 0) {
      try {
        const bundle = await GitHubAPI.getRepoBundle(item.repo.full_name, {
          startupIdea: state.lastParsed?.original || '',
          parsedQuery: state.lastParsed || null,
        });
        item.repo = bundle?.repo || item.repo;
        item.fullInfo = normalizeFullInfo(bundle?.fullInfo, item.repo);
        item.score = buildDisplayScore(bundle?.score || item.score, item.fullInfo, state.lastParsed);
        item.tags = bundle?.tags || Tags.getAllTags(item.repo, item.score);
        item.risks = normalizeBackendRisks(bundle?.risks || [], item.repo, item.fullInfo);
        item.candidateStatus = getCandidateStatus(item.repo.full_name || item.repo.name);
        if (state.lastParsed?.isNLP) refreshFilteredItem(item);
      } catch (err) {
        console.warn('获取详情失败:', err);
        fallbackScoreItem(item);
      }
    }

    try {
      UI.renderDetailPanel(item, els.detailPanel, state.lastParsed);
      openDetailPanel();
    } catch (renderError) {
      console.error('渲染详情面板失败:', renderError);
      UI.renderDetailPanel(item, els.detailPanel, state.lastParsed); // 回退到原始渲染
      openDetailPanel();
    }
    
    checkRateLimit();
  }

  function refreshFilteredItem(item) {
    const [filteredItem] = Query.applyFilters([item], state.lastParsed.filters);
    if (!filteredItem) return;
    item.filterDecision = filteredItem.filterDecision;
    Object.assign(item, applyFilterPenaltyToItem(item));
  }

  function rerenderResults() {
    state.currentResults.sort((a, b) => b.score.total - a.score.total);
    annotateCandidateState(state.currentResults);
    UI.renderResultCards(state.currentResults, els.resultsContainer);
    checkRateLimit();
  }

  function updateLoadingState({ stage, message, progress = 0, total = 0 } = {}) {
    UI.showLoading(els.resultsContainer, {
      stage,
      message,
      progress,
      total,
      skeletonCount: 3,
    });
    if (total > 0) {
      els.resultCount.textContent = `正在评估 ${progress}/${total}`;
    } else if (message) {
      els.resultCount.textContent = message;
    }
  }

  async function enrichResultsInPlace(items, { concurrency = 4, rerender = false, onProgress = null } = {}) {
    const queue = Array.isArray(items) ? items.filter(Boolean) : [];
    if (queue.length === 0) return;

    let cursor = 0;
    let completed = 0;
    const workerCount = Math.max(1, Math.min(concurrency, queue.length));

    const worker = async () => {
      while (cursor < queue.length) {
        const currentIndex = cursor;
        cursor += 1;
        const item = queue[currentIndex];
        if (!item?.repo?.full_name) continue;

        try {
          const bundle = await GitHubAPI.getRepoBundle(item.repo.full_name, {
            startupIdea: state.lastParsed?.original || '',
            parsedQuery: state.lastParsed || null,
          });
          item.repo = bundle?.repo || item.repo;
          item.fullInfo = normalizeFullInfo(bundle?.fullInfo, item.repo);
          item.score = buildDisplayScore(bundle?.score || item.score, item.fullInfo, state.lastParsed);
          item.tags = bundle?.tags || Tags.getAllTags(item.repo, item.score);
          item.risks = normalizeBackendRisks(bundle?.risks || [], item.repo, item.fullInfo);
          item.candidateStatus = getCandidateStatus(item.repo.full_name || item.repo.name);
          if (state.lastParsed?.isNLP) refreshFilteredItem(item);
        } catch (err) {
          console.warn(`丰富 ${item.repo?.full_name || item.repo?.name} 信息失败:`, err);
          fallbackScoreItem(item);
        } finally {
          completed += 1;
          if (typeof onProgress === 'function') {
            onProgress({ completed, total: queue.length });
          }
        }
      }
    };

    await Promise.all(Array.from({ length: workerCount }, () => worker()));
    if (rerender) rerenderResults();
  }

  function fallbackScoreItem(item) {
    try {
      const startupIdea = state.lastParsed?.original || '';
      item.score = VibeStackScoring.calculateScore(
        item.fullInfo || item.repo,
        startupIdea,
        state.lastParsed?.preferredStack || {},
        {
          stage: state.lastParsed?.stage || 'unknown',
          preferenceProfile: window.VibeStackApp?.getPreferenceProfile?.() || null,
        }
      );
      item.tags = item.tags || Tags.getAllTags(item.repo, item.score);
      item.risks = item.risks || normalizeBackendRisks([], item.repo, item.fullInfo);
      item.candidateStatus = getCandidateStatus(item.repo.full_name || item.repo.name);
      if (state.lastParsed?.isNLP) refreshFilteredItem(item);
      if (!item.fullInfo) item.fullInfo = normalizeFullInfo(null, item.repo);
    } catch (fallbackErr) {
      console.warn('回退评分计算也失败:', fallbackErr);
    }
  }

  /**
   * 加入对比
   */
  function handleAddToCompare(index) {
    const item = state.currentResults[index];
    if (!item) return;

    toggleCompareItem(item);
  }

  function handleCandidateAction(index, action = 'toggle') {
    const item = state.currentResults[index];
    if (!item) return;
    if (action === 'adopt') {
      markCandidateAdopted(item);
      return;
    }
    toggleCandidateItem(item);
  }

  async function toggleCandidateItem(item) {
    if (!item?.repo?.full_name) return;
    const fullName = item.repo.full_name;
    const existing = state.candidateList.find(candidate => candidate.fullName === fullName);

    try {
      if (existing) {
        await GitHubAPI.removeCandidate(fullName);
      } else {
        await GitHubAPI.addCandidate({
          fullName,
          repo: item.repo,
          sourceQuery: state.lastParsed?.original || '',
          searchMode: state.searchMode,
          status: 'candidate',
        });
      }
      await loadCandidates();
      rerenderResults();
    } catch (error) {
      alert(error.message || '候选操作失败');
    }
  }

  async function markCandidateAdopted(item) {
    if (!item?.repo?.full_name) return;
    const fullName = item.repo.full_name;
    try {
      const existing = state.candidateList.find(candidate => candidate.fullName === fullName);
      if (!existing) {
        await GitHubAPI.addCandidate({
          fullName,
          repo: item.repo,
          sourceQuery: state.lastParsed?.original || '',
          searchMode: state.searchMode,
          status: 'adopted',
        });
      } else {
        await GitHubAPI.updateCandidate(fullName, { status: 'adopted' });
      }
      await loadCandidates();
      rerenderResults();
    } catch (error) {
      alert(error.message || '标记采纳失败');
    }
  }

  async function removeCandidateByFullName(fullName) {
    try {
      await GitHubAPI.removeCandidate(fullName);
      await loadCandidates();
      rerenderResults();
    } catch (error) {
      alert(error.message || '移出候选失败');
    }
  }

  async function adoptCandidateByFullName(fullName) {
    try {
      await GitHubAPI.updateCandidate(fullName, { status: 'adopted' });
      await loadCandidates();
      rerenderResults();
    } catch (error) {
      alert(error.message || '标记采纳失败');
    }
  }

  function toggleCompareItem(item) {
    if (!item?.repo?.full_name) return;

    // 检查是否已在对比列表
    if (state.compareList.find(c => c.repo.full_name === item.repo.full_name)) {
      // 移除
      state.compareList = state.compareList.filter(c => c.repo.full_name !== item.repo.full_name);
    } else {
      if (state.compareList.length >= 4) {
        alert('最多对比 4 个项目');
        return;
      }
      state.compareList.push(item);
      window.VibeStackApp?.recordInteraction?.('compare_add', { repo: item.repo });
    }

    updateCompareCount();
  }

  /**
   * 更新对比计数
   */
  function updateCompareCount() {
    if (els.compareCount) {
      els.compareCount.textContent = state.compareList.length;
      els.compareCount.style.display = state.compareList.length > 0 ? 'flex' : 'none';
    }
  }

  function updateCandidateCount() {
    if (els.candidateCount) {
      els.candidateCount.textContent = state.candidateList.length;
      els.candidateCount.style.display = state.candidateList.length > 0 ? 'flex' : 'none';
    }
  }

  /**
   * 切换视图
   */
  function switchView(view, options = {}) {
    const rememberPrevious = options.rememberPrevious !== false;
    if (rememberPrevious && view !== state.currentView && ['candidates', 'compare', 'settings'].includes(view)) {
      state.previousView = ['candidates', 'compare', 'settings'].includes(state.currentView)
        ? (state.previousView || 'home')
        : (state.currentView || 'home');
    }

    state.currentView = view;
    document.body.classList.remove('view-home', 'view-results', 'view-candidates', 'view-compare', 'view-settings');
    document.body.classList.add(`view-${view}`);

    // 隐藏所有视图
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));

    switch (view) {
      case 'home':
        els.homeView.classList.add('active');
        UI.renderSearchHistory(els.historyContainer);
        break;
      case 'results':
        els.resultsView.classList.add('active');
        syncSearchInputs('home');
        break;
      case 'compare':
        els.comparePanel.classList.add('active');
        UI.renderCompareView(state.compareList, document.getElementById('compareContent'));
        break;
      case 'candidates':
        els.candidatesPanel.classList.add('active');
        UI.renderCandidateView(state.candidateList, els.candidatesContainer, els.candidatesSummary);
        break;
      case 'settings':
        els.settingsPanel.classList.add('active');
        break;
    }

    // 更新导航
    document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));
    document.getElementById(`nav${view.charAt(0).toUpperCase() + view.slice(1)}`)?.classList.add('active');
  }

  function navigateBack() {
    const target = state.previousView || 'home';
    switchView(target, { rememberPrevious: false });
  }

  function updateComposeEntry(enabled) {
    if (!els.composeStackBtn) return;
    const shouldEnable = enabled && state.searchMode === 'stack';
    els.composeStackBtn.disabled = !shouldEnable;
    els.composeStackBtn.classList.toggle('is-disabled', !shouldEnable);
  }

  /**
   * Token 管理
   */
  function handleSaveToken() {
    const token = els.tokenInput.value.trim();
    if (token) {
      GitHubAPI.setToken(token);
      els.tokenInput.value = '';
      updateTokenStatus();
      checkRateLimit();
    }
  }

  function handleSaveApiBase() {
    const nextBase = els.apiBaseInput?.value?.trim();
    if (!nextBase) return;
    GitHubAPI.setVibeStackApiBase(nextBase.replace(/\/$/, ''));
    if (els.apiBaseInput) {
      els.apiBaseInput.value = GitHubAPI.getVibeStackApiBase();
    }
    checkRateLimit();
  }

  function handleClearToken() {
    GitHubAPI.removeToken();
    updateTokenStatus();
    checkRateLimit();
  }

  function updateTokenStatus() {
    if (!els.tokenStatus) return;
    const hasToken = !!GitHubAPI.getToken();
    els.tokenStatus.className = hasToken ? 'token-status configured' : 'token-status not-configured';
    els.tokenStatus.textContent = hasToken ? 'Token 已配置（5000 次/小时）' : '未配置 Token（60 次/小时）';
  }

  /**
   * 检查 Rate Limit
   */
  async function checkRateLimit() {
    try {
      const data = await GitHubAPI.getVibeStackHealth();
      UI.updateRateLimit({
        ...data,
        service: 'vibestack-api',
        base: GitHubAPI.getVibeStackApiBase(),
      });
    } catch {
      try {
        const data = await GitHubAPI.getRateLimit();
        UI.updateRateLimit(data);
      } catch {
        UI.updateRateLimit({
          service: 'offline',
          base: GitHubAPI.getVibeStackApiBase(),
        });
      }
    }
  }

  function setupHeroGuide() {
    if (!els.heroGuide) return;
    const dismissed = localStorage.getItem('vibestack_hero_guide_dismissed') === '1';
    if (dismissed) return;
    els.heroGuide.style.display = 'flex';
    window.setTimeout(() => {
      dismissHeroGuide();
    }, 30000);
  }

  function dismissHeroGuide() {
    if (!els.heroGuide) return;
    els.heroGuide.style.display = 'none';
    localStorage.setItem('vibestack_hero_guide_dismissed', '1');
  }

  function startNewSearch() {
    if (els.searchInput) els.searchInput.value = '';
    if (els.resultsSearchInput) els.resultsSearchInput.value = '';
    state.uiFilters = {
      stage: null,
      license: null,
      language: null,
      quality: [],
      output: [],
    };
    state.entrepreneurProfile = {
      startupStage: '',
      painPoint: '',
      teamStack: '',
      teamSize: '',
      opsLevel: '',
    };
    ['profileStartupStage', 'profilePainPoint', 'profileTeamStack', 'profileTeamSize', 'profileOpsLevel'].forEach(key => {
      if (els[key]) els[key].value = '';
    });
    state.activeComposerMenu = null;
    state.searchMode = 'stack';
    syncProfileSummary();
    syncComposerToolState();
    syncComposerMenuState();
    setSearchMode('stack');
    switchView('home');
    els.searchInput?.focus();
  }

  function toggleUiFilter(key, value) {
    if (!key || !value) return;

    const multiSelectKeys = new Set(['quality', 'output']);
    if (multiSelectKeys.has(key)) {
      const currentValues = new Set(state.uiFilters[key] || []);
      if (currentValues.has(value)) {
        currentValues.delete(value);
      } else {
        currentValues.add(value);
      }
      state.uiFilters[key] = Array.from(currentValues);
    } else {
      state.uiFilters[key] = state.uiFilters[key] === value ? null : value;
    }

    syncComposerToolState();
    if (!multiSelectKeys.has(key)) {
      state.activeComposerMenu = null;
      syncComposerMenuState();
    }
    els.searchInput?.focus();
  }

  function syncComposerToolState() {
    const triggerLabels = {
      language: state.uiFilters.language || '语言',
      license: getLicenseLabel(state.uiFilters.license),
      stage: getStageLabel(state.uiFilters.stage),
      quality: getMultiLabel(state.uiFilters.quality, '偏好'),
      output: getMultiLabel(state.uiFilters.output, '输出'),
    };

    els.composerTools?.querySelectorAll('.composer-menu-trigger').forEach(btn => {
      const menu = btn.dataset.menu;
      const label = btn.querySelector('.composer-tool-label');
      if (label && triggerLabels[menu]) label.textContent = triggerLabels[menu];
      btn.classList.toggle('active', state.activeComposerMenu === menu || isFilterMenuActive(menu));
    });

    els.composerMenuLayer?.querySelectorAll('.composer-menu-option').forEach(btn => {
      const key = btn.dataset.filterKey;
      const value = btn.dataset.filterValue;
      const isActive = Array.isArray(state.uiFilters[key])
        ? state.uiFilters[key].includes(value)
        : state.uiFilters[key] === value;
      btn.classList.toggle('active', isActive);
    });
  }

  function syncComposerActionState() {
    if (els.searchBtn) {
      els.searchBtn.disabled = state.isLoading || state.isRefining;
      els.searchBtn.classList.toggle('is-loading', state.isLoading);
      const label = els.searchBtn.querySelector('.composer-submit-label');
      if (label) {
        const idleMap = {
          stack: '生成我的技术栈',
          feature: '帮我找项目',
          repo: '分析这个项目',
        };
        label.textContent = state.isLoading ? '处理中...' : (idleMap[state.searchMode] || '生成我的技术栈');
      }
    }

    if (els.refineQueryBtn) {
      els.refineQueryBtn.disabled = state.isLoading || state.isRefining || state.searchMode === 'repo';
      els.refineQueryBtn.classList.toggle('is-loading', state.isRefining);
      const label = els.refineQueryBtn.querySelector('.composer-refine-label');
      if (label) {
        label.textContent = state.searchMode === 'repo'
          ? '仓库分析无需完善'
          : state.isRefining ? 'AI 正在完善...' : 'AI 帮我完善需求';
      }
    }
  }

  function toggleComposerMenu(menu) {
    state.activeComposerMenu = state.activeComposerMenu === menu ? null : menu;
    syncComposerToolState();
    syncComposerMenuState();
  }

  function syncComposerMenuState() {
    els.composerMenuLayer?.querySelectorAll('.composer-menu').forEach(panel => {
      panel.classList.toggle('active', panel.dataset.menuPanel === state.activeComposerMenu);
    });
  }

  function handleDocumentClick(e) {
    const withinComposer = e.target.closest('.composer-input-shell');
    if (withinComposer) return;
    if (state.activeComposerMenu) {
      state.activeComposerMenu = null;
      syncComposerToolState();
      syncComposerMenuState();
    }
  }

  function isFilterMenuActive(menu) {
    switch (menu) {
      case 'language':
        return !!state.uiFilters.language;
      case 'license':
        return !!state.uiFilters.license;
      case 'stage':
        return !!state.uiFilters.stage;
      case 'quality':
        return (state.uiFilters.quality || []).length > 0;
      case 'output':
        return (state.uiFilters.output || []).length > 0;
      default:
        return false;
    }
  }

  function getLicenseLabel(value) {
    const map = {
      permissive: '商用友好',
      mit: 'MIT',
      apache: 'Apache',
    };
    return map[value] || '协议';
  }

  function getStageLabel(value) {
    const map = {
      prototype: 'MVP 优先',
      growth: '生产可用',
    };
    return map[value] || '阶段';
  }

  function getMultiLabel(values, fallback) {
    if (!values || values.length === 0) return fallback;
    if (values.length === 1) {
      const map = {
        active: '活跃维护',
        docs: '文档完善',
        simple: '简单易用',
        performance: '高性能',
        prompt: 'Vibe Prompt',
        stack: '组合方案',
      };
      return map[values[0]] || fallback;
    }
    return `${fallback} ${values.length}`;
  }

  async function handleRepoAnalysis(rawInput) {
    if (!rawInput || state.isLoading) return;
    syncSearchInputs('home');
    state.isLoading = true;
    syncComposerActionState();
    switchView('results');
    updateComposeEntry(false);
    updateLoadingState({
      stage: '项目分析',
      message: '正在读取仓库信息，并生成采用建议…',
    });

    try {
      const bundle = await GitHubAPI.analyzeRepo(rawInput, {
        startupIdea: rawInput,
        parsedQuery: state.lastParsed || null,
      });
      const parsed = {
        original: rawInput,
        normalized: rawInput,
        searchMode: 'repo',
        isNLP: false,
        filters: { languages: [], license: {}, qualities: [], minStars: 0, stage: 'unknown' },
      };
      const item = normalizeBackendResults([bundle], parsed, [])[0];
      state.lastParsed = parsed;
      state.lastRecommendation = bundle;
      state.currentResults = [item];
      annotateCandidateState(state.currentResults);
      if (els.queryAnalysis) {
        els.queryAnalysis.style.display = 'none';
        els.queryAnalysis.innerHTML = '';
      }
      UI.renderResultCards(state.currentResults, els.resultsContainer);
      els.resultCount.textContent = '1 个项目分析结果';
      renderResultsSearchMeta(parsed);
      handleDetailView(0);
    } catch (error) {
      UI.showError(els.resultsContainer, error.message);
      els.resultCount.textContent = '项目分析失败';
    } finally {
      state.isLoading = false;
      syncComposerActionState();
    }
  }

  function setSearchMode(mode) {
    state.searchMode = ['stack', 'feature', 'repo'].includes(mode) ? mode : 'stack';
    els.searchModeSwitch?.querySelectorAll('.search-mode-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mode === state.searchMode);
    });

    const placeholderMap = {
      stack: '描述你的产品想法，例如：做一个 AI 客服 SaaS，需要 RAG 和商用友好协议',
      feature: '描述你要找的单项能力，例如：找一个 Python 的网页数据抓取框架',
      repo: '输入 GitHub 仓库链接或 owner/repo，例如：langchain-ai/langchain',
    };

    if (els.searchInput) els.searchInput.placeholder = placeholderMap[state.searchMode];
    if (els.profileDrawer) {
      const shouldShowProfile = state.searchMode === 'stack';
      els.profileDrawer.style.display = shouldShowProfile ? '' : 'none';
      if (!shouldShowProfile) {
        els.profileDrawer.open = false;
      }
    }
    updateComposeEntry(state.currentResults.length > 0);
    syncComposerActionState();
  }

  async function loadCandidates() {
    try {
      const payload = await GitHubAPI.getCandidates();
      state.candidateList = Array.isArray(payload?.candidates) ? payload.candidates : [];
      updateCandidateCount();
      annotateCandidateState(state.currentResults);
      if (state.currentView === 'results' && state.currentResults.length > 0) {
        UI.renderResultCards(state.currentResults, els.resultsContainer);
      }
      if (state.currentView === 'candidates') {
        UI.renderCandidateView(state.candidateList, els.candidatesContainer, els.candidatesSummary);
      }
    } catch (error) {
      console.warn('加载候选失败:', error);
    }
  }

  function getCandidateStatus(fullName) {
    const item = state.candidateList.find(candidate => candidate.fullName === fullName);
    return item?.status || '';
  }

  function annotateCandidateState(items = []) {
    items.forEach(item => {
      item.candidateStatus = getCandidateStatus(item?.repo?.full_name || item?.repo?.name);
    });
  }

  function openDetailPanel() {
    if (!els.detailPanel) return;
    els.detailPanel.style.display = 'block';
    els.detailPanel.classList.add('active');
  }

  function closeDetailPanel() {
    if (!els.detailPanel) return;
    els.detailPanel.classList.remove('active');
    els.detailPanel.style.display = '';
  }

  // DOM 加载完毕后初始化
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      init();
      // 初始化 VibeStack 扩展
      if (typeof VibeStackApp !== 'undefined') {
        VibeStackApp.init(App);
      }
    });
  } else {
    init();
    // 初始化 VibeStack 扩展
    if (typeof VibeStackApp !== 'undefined') {
      VibeStackApp.init(App);
    }
  }

  return { state, switchView };
})();
