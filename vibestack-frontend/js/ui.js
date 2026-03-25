/**
 * UI 渲染与交互模块
 */

const UI = (() => {

  /**
   * 渲染搜索结果卡片列表
   */
  function renderResultCards(repos, container) {
    container.innerHTML = '';

    if (!repos || repos.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon empty-glyph" aria-hidden="true"></div>
          <h3>未找到匹配的项目</h3>
          <p>试试其他关键词或调整搜索条件</p>
        </div>`;
      return;
    }

    repos.forEach((repo, index) => {
      const card = createRepoCard(repo, index);
      container.appendChild(card);
    });
  }

  /**
   * 创建单个项目卡片
   */
  function createRepoCard(repoData, index) {
    const { repo, score, tags, risks } = repoData;
    const scoreLevel = Scoring.getScoreLevel(score.total);
    const riskLevel = Risk.getRiskLevel(risks);
    const rankReasons = getRankReasons(repoData);
    const roleHint = getCardRoleHint(repoData);
    const scoreSummary = getScoreSummary(score);
    const cardReasons = [...rankReasons, ...scoreSummary].slice(0, 4);

    const card = document.createElement('div');
    card.className = 'repo-card';
    card.style.animationDelay = `${index * 0.08}s`;
    const candidateStatus = repoData.candidateStatus || '';
    const candidateLabel = candidateStatus === 'adopted'
      ? '已采纳'
      : candidateStatus === 'candidate'
        ? '已加入候选'
        : '加入候选';

    // 风险标签
    const riskTags = Risk.getRiskTags(risks);

    // 所有标签：合并
    const allTags = [
      ...tags.language.map(t => ({ text: t, color: Tags.getTagColor(t), type: 'language' })),
      ...tags.scenario.map(t => ({ text: t, color: '#6366f1', type: 'scenario' })),
      ...tags.usage.map(t => ({ text: t, color: Tags.getTagColor(t), type: 'usage' })),
      ...tags.quality.map(t => ({ text: t, color: Tags.getTagColor(t), type: 'quality' })),
      ...riskTags.map(t => ({ text: t, color: '#ef4444', type: 'risk' })),
    ].slice(0, 6);

    card.innerHTML = `
      <div class="card-header">
        <div class="card-title-row">
          <div class="card-rank">#${index + 1}</div>
          <div class="card-title-group">
            <h3 class="card-title">
              <a href="${repo.html_url}" target="_blank" rel="noopener">${repo.full_name}</a>
            </h3>
            <p class="card-description">${repo.description || '暂无描述'}</p>
          </div>
          <div class="card-score ${scoreLevel.class}">
            <span class="score-value">${score.total}</span>
            <span class="score-label">${scoreLevel.level}</span>
          </div>
        </div>
      </div>

      <div class="card-tags">
        ${allTags.map(t => `<span class="tag tag-${t.type}" style="--tag-color: ${t.color}">${t.text}</span>`).join('')}
      </div>

      <div class="card-stats">
        <div class="stat"><span class="stat-icon">⭐️</span><span class="stat-label">Stars</span><span class="stat-value">${formatNumber(repo.stargazers_count)}</span></div>
        <div class="stat"><span class="stat-icon stat-icon-fork" aria-hidden="true"></span><span class="stat-label">Forks</span><span class="stat-value">${formatNumber(repo.forks_count)}</span></div>
        <div class="stat">更新 ${formatDate(repo.pushed_at)}</div>
        <div class="stat">${repo.language || '—'}</div>
        <div class="stat license-stat">${repo.license?.spdx_id || '未声明许可证'}</div>
      </div>

      <div class="card-insights">
        <div class="card-role">
          <span class="card-role-badge">${roleHint.role}</span>
          <span class="card-role-text">${roleHint.text}</span>
        </div>
        ${cardReasons.length > 0 ? `
        <div class="card-reasons">
          ${cardReasons.map(reason => `<span class="card-reason">${reason}</span>`).join('')}
        </div>` : ''}
      </div>

      ${risks.length > 0 ? `
      <div class="card-risks risk-${riskLevel.class}">
        <span class="risk-badge" style="background: ${riskLevel.color}">${riskLevel.level}</span>
        <span class="risk-summary">${risks[0].message}</span>
        ${risks.length > 1 ? `<span class="risk-more">+${risks.length - 1} 更多</span>` : ''}
      </div>` : ''}

      <div class="card-actions">
        <button class="btn-detail" data-repo="${repo.full_name}" data-index="${index}">
          详细分析
        </button>
        <button class="btn-candidate ${candidateStatus ? 'is-active' : ''}" data-action="toggle" data-repo="${repo.full_name}" data-index="${index}">
          ${candidateLabel}
        </button>
        <button class="btn-compare" data-repo="${repo.full_name}" data-index="${index}">
          加入对比
        </button>
      </div>
    `;

    return card;
  }

  function getRankReasons(repoData) {
    const { repo, score } = repoData;
    const reasons = [];
    const dims = score.dimensions || {};
    const breakdown = score.breakdown || {};

    if ((dims.updateFrequency || dims.update || 0) >= 7) {
      reasons.push(`更新较活跃 (${formatDate(repo.pushed_at)})`);
    }
    if ((dims.license || 0) >= 8) {
      reasons.push(`协议友好 (${repo.license?.spdx_id || '未声明'})`);
    }
    if ((dims.startupFit || 0) >= 7) {
      reasons.push('和当前需求贴合度高');
    }
    if ((dims.vibeFriendly || 0) >= 7) {
      reasons.push(`技术栈友好 (${repo.language || '未知'})`);
    }
    if ((repo.stargazers_count || 0) >= 1000) {
      reasons.push(`社区体量较大 (${formatNumber(repo.stargazers_count)} Stars)`);
    }
    if ((breakdown.synergyBonus || 0) >= 0.2) {
      reasons.push(`组合协同加分 ${breakdown.synergyBonus.toFixed(2)}`);
    }
    if ((breakdown.preferenceBonus || 0) >= 0.1) {
      reasons.push(`偏好匹配加分 ${breakdown.preferenceBonus.toFixed(2)}`);
    }

    if (reasons.length === 0) {
      reasons.push(`当前综合分 ${score.total.toFixed(1)}/10`);
    }

    return reasons.slice(0, 3);
  }

  function getCardRoleHint(repoData) {
    const { score, risks, tags } = repoData;
    const severeRisks = risks.filter(r => (r.severityInfo?.priority || 0) >= 3).length;
    const scenarios = tags?.scenario || [];

    if (score.total >= 8 && severeRisks === 0) {
      return {
        role: '核心组件',
        text: scenarios.length > 0 ? `适合承担 ${scenarios[0]} 相关核心能力。` : '适合承担主栈里的核心能力。',
      };
    }
    if (score.total >= 6) {
      return {
        role: '增强组件',
        text: '更适合补足某个子模块，而不是一开始就做唯一核心依赖。',
      };
    }
    if (score.total >= 4) {
      return {
        role: '验证样本',
        text: '适合做 PoC、对照测试或方案预研。',
      };
    }
    return {
      role: '备选工具',
      text: '建议先观察，不要直接纳入主方案。',
    };
  }

  /**
   * 渲染评分雷达图 (SVG)
   */
  function renderRadarChart(scores, container) {
    const dimensions = Object.entries(Scoring.DIMENSIONS);
    const n = dimensions.length;
    const size = 240;
    const center = size / 2;
    const radius = size / 2 - 30;

    // 计算角度
    const angleStep = (2 * Math.PI) / n;

    // 绘制背景网格
    let gridLines = '';
    for (let level = 1; level <= 5; level++) {
      const r = (radius * level) / 5;
      let points = '';
      for (let i = 0; i < n; i++) {
        const angle = angleStep * i - Math.PI / 2;
        const x = center + r * Math.cos(angle);
        const y = center + r * Math.sin(angle);
        points += `${x},${y} `;
      }
      gridLines += `<polygon points="${points}" class="radar-grid" />`;
    }

    // 绘制轴线
    let axisLines = '';
    for (let i = 0; i < n; i++) {
      const angle = angleStep * i - Math.PI / 2;
      const x = center + radius * Math.cos(angle);
      const y = center + radius * Math.sin(angle);
      axisLines += `<line x1="${center}" y1="${center}" x2="${x}" y2="${y}" class="radar-axis" />`;
    }

    // 绘制数据
    let dataPoints = '';
    let dots = '';
    for (let i = 0; i < n; i++) {
      const [key] = dimensions[i];
      const value = scores[key] || 0;
      const r = (radius * value) / 10;
      const angle = angleStep * i - Math.PI / 2;
      const x = center + r * Math.cos(angle);
      const y = center + r * Math.sin(angle);
      dataPoints += `${x},${y} `;
      dots += `<circle cx="${x}" cy="${y}" r="4" class="radar-dot" />`;
    }

    // 绘制标签
    let labels = '';
    for (let i = 0; i < n; i++) {
      const [key, dim] = dimensions[i];
      const value = scores[key] || 0;
      const angle = angleStep * i - Math.PI / 2;
      const lx = center + (radius + 20) * Math.cos(angle);
      const ly = center + (radius + 20) * Math.sin(angle);
      const anchor = Math.abs(angle + Math.PI / 2) < 0.1 ? 'middle' :
                     (lx > center ? 'start' : 'end');
      labels += `<text x="${lx}" y="${ly}" text-anchor="${anchor}" class="radar-label">${value.toFixed(1)}</text>`;
    }

    container.innerHTML = `
      <svg viewBox="0 0 ${size} ${size}" class="radar-chart">
        ${gridLines}
        ${axisLines}
        <polygon points="${dataPoints}" class="radar-data" />
        ${dots}
        ${labels}
      </svg>
    `;
  }

  /**
   * 渲染详情面板
   * @param {Object} repoData
   * @param {HTMLElement} panel
   * @param {Object} [parsedQuery] - NLP 解析结果，可选
   */
  function renderDetailPanel(repoData, panel, parsedQuery) {
    const { repo, score, tags, risks, fullInfo } = repoData;
    const effectiveRepo = fullInfo?.details || repo;
    const scoreLevel = Scoring.getScoreLevel(score.total);
    const riskLevel = Risk.getRiskLevel(risks);
    const commercial = Risk.getCommercialAdvice(effectiveRepo, risks);
    const hasRecommendationBasis = parsedQuery?.confidence != null || score?.breakdown;
    const hasTechnicalDetails = score?.dimensions && Object.keys(score.dimensions).length > 0;

    // 生成需求匹配分析 HTML
    const matchAnalysisHTML = (parsedQuery && parsedQuery.isNLP)
      ? renderMatchAnalysis(repoData, parsedQuery)
      : '';

    panel.innerHTML = `
      <div class="detail-header">
        <button class="detail-close" id="closeDetail">✕</button>
        <div class="detail-title-row">
          <h2 class="detail-title">
            <a href="${effectiveRepo.html_url}" target="_blank" rel="noopener">${effectiveRepo.full_name}</a>
          </h2>
          <div class="detail-score ${scoreLevel.class}">
            <span class="score-big">${score.total}</span>
            <span class="score-label-big">${scoreLevel.level}</span>
          </div>
        </div>
        <div class="detail-header-actions">
          <button class="detail-action-btn ${repoData.candidateStatus ? 'is-active' : ''}" id="toggleCandidateBtn">
            ${repoData.candidateStatus === 'adopted' ? '已采纳' : repoData.candidateStatus === 'candidate' ? '已在候选中' : '加入候选'}
          </button>
          <button class="detail-action-btn detail-action-primary" id="adoptCandidateBtn">标记采纳</button>
        </div>
        <p class="detail-description">${effectiveRepo.description || '暂无描述'}</p>
      </div>

      ${hasRecommendationBasis ? `
      <div class="detail-section detail-section-primary">
        <h3>先看结论</h3>
        <p class="detail-section-intro">先看它为什么值得继续看，再决定要不要放进候选名单。</p>
        ${renderRecommendationBasis(repoData, parsedQuery, score)}
      </div>` : ''}

      <div class="detail-section detail-section-guidance">
        <h3>采用建议</h3>
        <p class="detail-section-intro">如果你准备继续推进，这里先把商用、风险和团队接手成本讲清楚。</p>
        ${renderAdoptionGuidance(repoData, parsedQuery, riskLevel, commercial)}
      </div>

      ${matchAnalysisHTML}

      ${hasTechnicalDetails ? `
      <div class="detail-section detail-section-technical">
        <details class="detail-metrics">
          <summary class="detail-metrics-summary">
            <div>
              <span class="detail-metrics-title">技术细节</span>
              <span class="detail-metrics-subtitle">展开看详细指标、维度评分和技术面表现</span>
            </div>
            <span class="detail-metrics-toggle">展开</span>
          </summary>
          <div class="detail-metrics-body">
            <div class="radar-container" id="radarContainer"></div>
            <div class="score-bars">
              ${Object.entries(Scoring.DIMENSIONS).map(([key, dim]) => {
                const val = score.dimensions[key] || 0;
                const level = Scoring.getScoreLevel(val);
                return `
                  <div class="score-bar-row">
                    <span class="score-bar-label">${dim.label}</span>
                    <div class="score-bar-track">
                      <div class="score-bar-fill" style="width: ${val * 10}%; background: ${level.color}"></div>
                    </div>
                    <span class="score-bar-value" style="color: ${level.color}">${val.toFixed(1)}</span>
                  </div>`;
              }).join('')}
            </div>
          </div>
        </details>
      </div>` : ''}
    `;

    // 渲染雷达图
    if (!score.isQuick && hasTechnicalDetails) {
      const radarContainer = panel.querySelector('#radarContainer');
      renderRadarChart(score.dimensions, radarContainer);
    }

    panel.classList.add('active');

    // 关闭按钮
    panel.querySelector('#closeDetail').addEventListener('click', () => {
      panel.classList.remove('active');
    });
    panel.querySelector('#toggleCandidateBtn')?.addEventListener('click', () => {
      document.dispatchEvent(new CustomEvent('toggleCandidate', { detail: repoData }));
    });
    panel.querySelector('#adoptCandidateBtn')?.addEventListener('click', () => {
      document.dispatchEvent(new CustomEvent('adoptCandidate', { detail: repoData }));
    });
  }

  // ══════════════════════════════════════════════
  // 需求匹配分析
  // ══════════════════════════════════════════════

  /**
   * 生成需求匹配分析 HTML
   * 将用户的自然语言需求与项目实际属性按 8 维度逐一对照
   */
  function renderMatchAnalysis(repoData, parsed) {
    const { repo, score, risks, fullInfo } = repoData;
    const effectiveRepo = fullInfo?.details || repo;
    const filters = parsed.filters || {};
    const items = [];

    // ── 1. 语言匹配 ──
    if (filters.languages && filters.languages.length > 0) {
      const wanted = filters.languages[0];
      const actual = effectiveRepo.language || '未知';
      const match = actual.toLowerCase() === wanted.toLowerCase();
      items.push({
        icon: '💻',
        label: '编程语言',
        requirement: `期望使用 ${wanted}`,
        actual: `项目主语言为 ${actual}`,
        status: match ? 'match' : 'mismatch',
        verdict: match ? `项目主要使用 ${actual} 开发，符合要求` : `语言不匹配，项目使用 ${actual}，而非 ${wanted}`,
      });
    }

    // ── 2. 许可证匹配（对应评分维度：许可证） ──
    if (filters.license?.preferred) {
      const wanted = filters.license.preferred;
      const actual = effectiveRepo.license?.spdx_id || '无';
      const match = actual.toLowerCase() === wanted.toLowerCase();
      const lScore = score.dimensions?.license;
      items.push({
        icon: '📜',
        label: '许可证',
        requirement: `期望 ${wanted} 协议`,
        actual: `实际为 ${actual}`,
        score: lScore,
        dimension: 'license',
        status: match ? 'match' : 'mismatch',
        verdict: match
          ? `${actual} 协议符合要求${lScore != null ? `，许可证维度得分 ${lScore.toFixed(1)}` : ''}`
          : `期望 ${wanted}，实际 ${actual}${lScore != null ? `，许可证得分 ${lScore.toFixed(1)}` : ''}`,
      });
    }

    // ── 3. 更新频率（活跃维护匹配） ──
    const wantsActive = (filters.qualities || []).some(q =>
      ['activelyMaintained', 'stable', 'production'].includes(q.filter)
    );
    if (wantsActive) {
      const daysSinceUpdate = Math.floor((Date.now() - new Date(effectiveRepo.pushed_at)) / 86400000);
      const updateScore = score.dimensions?.update;
      let status, verdict;

      if (daysSinceUpdate <= 7) {
        status = 'match';
        verdict = `最近 ${daysSinceUpdate || 1} 天内有更新${updateScore != null ? `，更新频率得分 ${updateScore.toFixed(1)}/10` : ''}`;
      } else if (daysSinceUpdate <= 30) {
        status = 'match';
        verdict = `${daysSinceUpdate} 天前有更新${updateScore != null ? `，得分 ${updateScore.toFixed(1)}/10` : ''}`;
      } else if (daysSinceUpdate <= 90) {
        status = 'partial';
        verdict = `近期活跃度一般。最近更新在 ${daysSinceUpdate} 天前${updateScore != null ? `，得分 ${updateScore.toFixed(1)}/10` : ''}`;
      } else {
        status = 'mismatch';
        verdict = `不符合“活跃维护”要求。已 ${daysSinceUpdate} 天未更新${updateScore != null ? `，得分仅 ${updateScore.toFixed(1)}/10` : ''}`;
      }

      items.push({
        icon: '🔄',
        label: '更新频率',
        requirement: '期望活跃维护',
        actual: `最近更新于 ${formatDate(effectiveRepo.pushed_at)}`,
        score: updateScore,
        dimension: 'update',
        status,
        verdict,
      });
    }

    // ── 4. Stars 阈值（对应 Stars 维度） ──
    if (filters.minStars > 0) {
      const actual = effectiveRepo.stargazers_count;
      const match = actual >= filters.minStars;
      const starsScore = score.dimensions?.stars;
      items.push({
        icon: '⭐',
        label: 'Stars',
        requirement: `期望 ≥ ${formatNumber(filters.minStars)}`,
        actual: `实际 ${formatNumber(actual)}`,
        score: starsScore,
        dimension: 'stars',
        status: match ? 'match' : 'mismatch',
        verdict: match
          ? `拥有 ${formatNumber(actual)} Stars${starsScore != null ? `，Stars 得分 ${starsScore.toFixed(1)}/10` : ''}`
          : `仅 ${formatNumber(actual)} Stars，低于期望的 ${formatNumber(filters.minStars)}`,
      });
    }

    // ── 5. 商用可行性（宽松协议要求） ──
    if (filters.license?.isPermissive) {
      const actual = effectiveRepo.license?.spdx_id || '无';
      const PERMISSIVE = ['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', 'Unlicense'];
      const match = PERMISSIVE.includes(actual);
      items.push({
        icon: '💼',
        label: '商用可行性',
        requirement: '期望宽松开源协议（可商用）',
        actual: `协议为 ${actual}`,
        status: match ? 'match' : 'mismatch',
        verdict: match
          ? `${actual} 属于宽松协议，可商用`
          : `${actual} 不属于宽松协议，商用需谨慎`,
      });
    }

    // ── 6. 基于质量要求的其他维度匹配 ──
    for (const q of (filters.qualities || [])) {
      if (q.filter === 'activelyMaintained') continue; // 已在第 3 步处理

      if (q.filter === 'simple' || q.filter === 'lightweight') {
        const sizeKB = effectiveRepo.size;
        const isSmall = sizeKB < 50000;
        items.push({
          icon: q.icon,
          label: q.label,
          requirement: `期望${q.label}`,
          actual: `项目大小 ${sizeKB > 1024 ? (sizeKB / 1024).toFixed(1) + ' MB' : sizeKB + ' KB'}`,
          status: isSmall ? 'match' : 'partial',
          verdict: isSmall
            ? `项目体积小，符合“${q.label}”要求`
            : `项目体积较大，可能不符合“${q.label}”期望`,
        });
      }

      if (q.filter === 'enterprise' || q.filter === 'production') {
        const safetyScore = score.dimensions?.security;
        const releaseScore = score.dimensions?.releases;
        const isReady = effectiveRepo.stargazers_count >= 1000 && (safetyScore == null || safetyScore >= 5);
        items.push({
          icon: q.icon,
          label: q.label,
          requirement: `期望${q.label}`,
          actual: `Stars ${formatNumber(effectiveRepo.stargazers_count)}${safetyScore != null ? `，安全得分 ${safetyScore.toFixed(1)}` : ''}`,
          score: safetyScore,
          dimension: 'security',
          status: isReady ? 'match' : 'partial',
          verdict: isReady
            ? `项目规模和安全性符合${q.label}要求${releaseScore != null ? `，Release 频率得分 ${releaseScore.toFixed(1)}` : ''}`
            : `可能尚未完全达到${q.label}标准，建议进一步评估`,
        });
      }

      if (q.filter === 'documented') {
        const docScore = score.dimensions?.documentation;
        const isGood = docScore != null && docScore >= 6;
        items.push({
          icon: '📖',
          label: '文档质量',
          requirement: '期望文档完善',
          actual: docScore != null ? `文档得分 ${docScore.toFixed(1)}/10` : '未评估',
          score: docScore,
          dimension: 'documentation',
          status: isGood ? 'match' : (docScore != null && docScore >= 4 ? 'partial' : 'mismatch'),
          verdict: isGood
            ? `文档质量较好，得分 ${docScore.toFixed(1)}/10`
            : `文档${docScore != null ? `得分 ${docScore.toFixed(1)}/10，` : ''}可能不够完善`,
        });
      }

      if (q.filter === 'activeCommunity') {
        const contribScore = score.dimensions?.contributors;
        const issueScore = score.dimensions?.issueActivity;
        const isActive = (contribScore != null && contribScore >= 5) || (issueScore != null && issueScore >= 5);
        items.push({
          icon: '👥',
          label: '社区活跃度',
          requirement: '期望社区活跃',
          actual: `维护者得分 ${contribScore != null ? contribScore.toFixed(1) : '-'}，Issue 得分 ${issueScore != null ? issueScore.toFixed(1) : '-'}`,
          score: contribScore,
          dimension: 'contributors',
          status: isActive ? 'match' : 'partial',
          verdict: isActive
            ? `社区较活跃，维护者和 Issue 响应情况良好`
            : `社区活跃度一般，可能影响问题解决速度`,
        });
      }

      if (q.filter === 'performance') {
        items.push({
          icon: '⚡',
          label: '高性能',
          requirement: '期望高性能',
          actual: '需要实测验证',
          status: 'info',
          verdict: '性能需要通过实际 Benchmark 验证，建议查看项目的性能测试报告',
        });
      }
    }

    // ── 7. 风险排除匹配 ──
    if (filters.license?.excluded?.length > 0) {
      const actual = effectiveRepo.license?.spdx_id || '无';
      const excluded = filters.license.excluded;
      const isExcluded = excluded.some(l => actual.toLowerCase().includes(l.toLowerCase()));
      items.push({
        icon: '🚫',
        label: '协议排除',
        requirement: `排除 ${excluded.join(', ')}`,
        actual: `实际为 ${actual}`,
        status: isExcluded ? 'mismatch' : 'match',
        verdict: isExcluded
          ? `项目使用了被排除的协议 ${actual}`
          : `项目协议 ${actual} 不在排除名单中`,
      });
    }

    // ── 8. 领域/场景匹配 ──
    if (parsed.scenarios && parsed.scenarios.length > 0) {
      const scenarioLabels = parsed.scenarios.map(s => s.label).join(', ');
      const desc = (effectiveRepo.description || '').toLowerCase();
      const topics = (effectiveRepo.topics || []).join(' ').toLowerCase();
      const combined = desc + ' ' + topics;
      const matchTerms = parsed.scenarios.flatMap(s => s.searchTerms);
      const matchCount = matchTerms.filter(t => combined.includes(t.toLowerCase())).length;
      const matchRatio = matchTerms.length > 0 ? matchCount / matchTerms.length : 0;

      let status, verdict;
      if (matchRatio >= 0.3) {
        status = 'match';
        verdict = `项目与“${scenarioLabels}”领域高度相关（匹配 ${matchCount}/${matchTerms.length} 个关键词）`;
      } else if (matchCount > 0) {
        status = 'partial';
        verdict = `部分相关，匹配了 ${matchCount}/${matchTerms.length} 个“${scenarioLabels}”关键词`;
      } else {
        status = 'info';
        verdict = `未在描述中直接找到“${scenarioLabels}”关键词，请具体确认功能`;
      }

      items.push({
        icon: '🎯',
        label: '领域匹配',
        requirement: `期望属于“${scenarioLabels}”领域`,
        actual: effectiveRepo.description || '无描述',
        status,
        verdict,
      });
    }

    // 如果没有匹配项，返回空
    if (items.length === 0) return '';

    // 计算总体匹配度
    const matchCount = items.filter(i => i.status === 'match').length;
    const partialCount = items.filter(i => i.status === 'partial').length;
    const mismatchCount = items.filter(i => i.status === 'mismatch').length;
    const totalChecks = items.filter(i => i.status !== 'info').length;
    const matchPercent = totalChecks > 0
      ? Math.round(((matchCount + partialCount * 0.5) / totalChecks) * 100)
      : 0;

    let overallClass, overallLabel;
    if (matchPercent >= 80) { overallClass = 'match-excellent'; overallLabel = '高度匹配'; }
    else if (matchPercent >= 50) { overallClass = 'match-good'; overallLabel = '部分匹配'; }
    else { overallClass = 'match-poor'; overallLabel = '匹配度较低'; }

    const headerMeta = [];
    if (parsed?.filters?.languages?.length > 0) headerMeta.push(`优先技术栈：${parsed.filters.languages.join(' / ')}`);
    if (parsed?.filters?.license?.isPermissive) headerMeta.push('考虑商用友好协议');

    return `
      <div class="detail-section match-section">
        <div class="match-header">
          <h3>为什么推荐它</h3>
          <div class="match-overall ${overallClass}">
            <span class="match-percent">${matchPercent}%</span>
            <span class="match-label">${overallLabel}</span>
          </div>
        </div>
        <p class="match-subtitle">围绕“${parsed.original}”这类需求，我们重点看了它和你当前目标的贴合程度${headerMeta.length > 0 ? ` · ${headerMeta.join(' · ')}` : ''}</p>
        <div class="match-stats">
          <span class="match-stat match-stat-ok">明确符合 ${matchCount}</span>
          <span class="match-stat match-stat-warn">可接受 ${partialCount}</span>
          <span class="match-stat match-stat-fail">需留意 ${mismatchCount}</span>
        </div>
        <div class="match-items">
          ${items.map(item => `
            <div class="match-item match-item-${item.status}">
              <div class="match-item-header">
                <span class="match-item-icon">·</span>
                <span class="match-item-label">${item.label}</span>
                ${item.score != null ? `<span class="match-item-score">${item.score.toFixed(1)}/10</span>` : ''}
              </div>
              <div class="match-item-body">
                <div class="match-item-comparison">
                  <span class="match-item-req">${item.requirement}</span>
                  <span class="match-item-actual">${item.actual}</span>
                </div>
                <p class="match-item-verdict">${item.verdict}</p>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  /**
   * 生成决策建议
   */
  function generateDecisionAdvice(repoData) {
    const { score, risks } = repoData;
    const total = score.total;

    let purpose = '';
    let advice = '';

    if (total >= 8) {
      purpose = '生产环境';
      advice = '该项目质量优秀，活跃度高，适合直接用于生产环境。建议关注其发布日志和迁移指南。';
    } else if (total >= 6) {
      purpose = 'POC / 试用';
      advice = '该项目整体表现良好，建议先在非核心场景试用，验证后逐步推广。';
    } else if (total >= 4) {
      purpose = '学习参考';
      advice = '该项目可作为学习参考，但生产使用需谨慎评估风险。';
    } else {
      purpose = '仅供了解';
      advice = '该项目存在较多风险因素，不建议在重要项目中使用。';
    }

    if (risks.length > 0) {
      const highRisks = risks.filter(r => r.severityInfo.priority >= 3);
      if (highRisks.length > 0) {
        advice += ` 当前存在 ${highRisks.length} 个高风险项，请重点关注。`;
      }
    }

    return `
      <div class="advice-purpose">${purpose}</div>
      <p class="advice-text">${advice}</p>
    `;
  }

  function renderAdoptionGuidance(repoData, parsedQuery, riskLevel, commercial) {
    const { risks } = repoData;
    const decision = generateDecisionAdvice(repoData);
    const roleAdvice = generateVibeStackRoleAdvice(repoData, parsedQuery);
    const riskSummary = risks.length === 0
      ? '当前没有看到明显硬伤，更适合先进入候选名单。'
      : `当前有 ${risks.length} 个需要留意的点，正式采用前建议先做一轮小范围验证。`;
    const decisionTitle = repoData.score.total >= 8
      ? '适合优先推进'
      : repoData.score.total >= 6
        ? '适合进入验证'
        : repoData.score.total >= 4
          ? '适合先做参考'
          : '暂不建议优先投入';

    const topRisks = risks.slice(0, 2).map(r => `
      <div class="guidance-risk-item">
        <div class="guidance-risk-title">
          <span>${r.type}</span>
          <span style="color:${r.severityInfo.color}">${r.severityInfo.label}</span>
        </div>
        <p>${r.message}</p>
      </div>
    `).join('');

    return `
      <div class="guidance-panel">
        <div class="guidance-shell">
          <div class="guidance-topline">
            <div class="guidance-topline-main">
              <div class="guidance-hero-kicker">决策摘要</div>
              <div class="guidance-hero-heading">${decisionTitle}</div>
              <p class="guidance-hero-note">把它当成一个可推进候选时，优先看这三个关键信号：是否值得投入、商用是否省心、风险是否可控。</p>
            </div>
          </div>

          <div class="guidance-signals-row">
            <div class="guidance-signals">
              <div class="guidance-pill is-neutral">
                <span class="guidance-pill-label">当前建议</span>
                <span class="guidance-pill-value">${decisionTitle}</span>
              </div>
              <div class="guidance-pill ${commercial.canCommercial ? 'is-good' : 'is-warn'}">
                <span class="guidance-pill-label">商用判断</span>
                <span class="guidance-pill-value">${commercial.canCommercial ? '可以优先考虑' : '建议谨慎评估'}</span>
              </div>
              <div class="guidance-pill ${risks.length === 0 ? 'is-good' : 'is-warn'}">
                <span class="guidance-pill-label">风险状态</span>
                <span class="guidance-pill-value">${risks.length === 0 ? '当前较稳' : `${risks.length} 个待留意点`}</span>
              </div>
            </div>
          </div>

          <div class="guidance-body">
            <div class="guidance-main-card">
              <div class="guidance-card-title">推荐你怎么用它</div>
              ${decision}
              <div class="guidance-inline-note">
                <span class="guidance-inline-label">商用建议</span>
                <p>${commercial.advice}</p>
              </div>
            </div>

            <div class="guidance-side-stack">
              <div class="guidance-card">
                <div class="guidance-card-title">风险提醒</div>
                <p class="guidance-card-copy">${riskSummary}</p>
                ${topRisks ? `<div class="guidance-risk-list">${topRisks}</div>` : `<div class="guidance-safe">${riskLevel.level}</div>`}
              </div>

              <div class="guidance-card">
                <div class="guidance-card-title">更适合扮演什么角色</div>
                <div class="guidance-role">${roleAdvice}</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function generateVibeStackRoleAdvice(repoData, parsedQuery) {
    const { repo, fullInfo, score, risks, tags } = repoData;
    const effectiveRepo = fullInfo?.details || repo;
    const language = effectiveRepo.language || '未知';
    const scenarios = tags?.scenario || [];
    const license = effectiveRepo.license?.spdx_id || '未声明';
    const highRiskCount = risks.filter(r => (r.severityInfo?.priority || 0) >= 3).length;
    const activeDays = Math.floor((Date.now() - new Date(effectiveRepo.pushed_at)) / 86400000);

    let role = '备选工具';
    let recommendation = '更适合放进候选池，等你验证完部署成本和真实体验后再决定是否纳入主栈。';

    if (score.total >= 8 && highRiskCount === 0) {
      role = '核心组件';
      recommendation = '这个项目适合承担主栈里的核心能力，可以优先进入 MVP 或正式方案。';
    } else if (score.total >= 6) {
      role = '增强组件';
      recommendation = '更适合承担某个子能力模块，建议先作为增强层接入，而不是一上来就做唯一核心依赖。';
    } else if (score.total >= 4) {
      role = '验证样本';
      recommendation = '适合用来做方案验证、竞品对照或快速 PoC，不建议直接作为唯一方案投入。';
    }

    const bullets = [];
    bullets.push(`建议角色：${role}`);
    bullets.push(`主语言：${language}`);
    bullets.push(`许可证：${license}`);
    bullets.push(`最近更新：${formatDate(effectiveRepo.pushed_at)}`);

    if (scenarios.length > 0) {
      bullets.push(`更偏向的能力方向：${scenarios.join('、')}`);
    }

    if (parsedQuery?.original) {
      bullets.push(`结合你当前的需求“${parsedQuery.original}”，它更适合放在这个位置来使用。`);
    }

    if (activeDays > 180) {
      bullets.push('维护节奏偏慢，纳入主栈前建议再看最近 commit 和 issue 响应情况。');
    }

    if (highRiskCount > 0) {
      bullets.push(`当前有 ${highRiskCount} 个高风险项，更适合谨慎接入。`);
    }

    return `
      <div class="vibestack-role-badge">${role}</div>
      <p class="vibestack-role-text">${recommendation}</p>
      <ul class="vibestack-role-list">
        ${bullets.map(item => `<li>${item}</li>`).join('')}
      </ul>
    `;
  }

  /**
   * 渲染对比视图
   */
  function renderCompareView(repoDataList, container) {
    if (repoDataList.length < 2) {
      container.innerHTML = `
        <div class="compare-hint">
          <p>请至少选择 2 个项目进行对比（点击卡片上的"加入对比"按钮）</p>
        </div>`;
      return;
    }

    const dimensions = Object.entries(Scoring.DIMENSIONS);

    container.innerHTML = `
      <div class="compare-table-wrap">
        <table class="compare-table">
          <thead>
            <tr>
              <th>维度</th>
              ${repoDataList.map(d => `<th><a href="${d.repo.html_url}" target="_blank">${d.repo.name}</a></th>`).join('')}
            </tr>
          </thead>
          <tbody>
            <tr class="compare-total">
              <td>综合评分</td>
              ${repoDataList.map(d => {
                const level = Scoring.getScoreLevel(d.score.total);
                return `<td><span class="compare-score" style="color: ${level.color}">${d.score.total}</span></td>`;
              }).join('')}
            </tr>
            ${dimensions.map(([key, dim]) => `
              <tr>
                <td>${dim.label}</td>
                ${repoDataList.map(d => {
                  const val = d.score.dimensions[key] || 0;
                  const level = Scoring.getScoreLevel(val);
                  return `<td class="compare-cell" style="--cell-color: ${level.color}">${val.toFixed(1)}</td>`;
                }).join('')}
              </tr>
            `).join('')}
            <tr>
              <td>License</td>
              ${repoDataList.map(d => `<td>${d.repo.license?.spdx_id || '无'}</td>`).join('')}
            </tr>
            <tr>
              <td>风险等级</td>
              ${repoDataList.map(d => {
                const riskLevel = Risk.getRiskLevel(d.risks);
                return `<td style="color: ${riskLevel.color}">${riskLevel.level}</td>`;
              }).join('')}
            </tr>
            <tr>
              <td>商用</td>
              ${repoDataList.map(d => {
                const c = Risk.getCommercialAdvice(d.repo, d.risks);
                return `<td>${c.canCommercial ? '可商用' : '谨慎评估'}</td>`;
              }).join('')}
            </tr>
          </tbody>
        </table>
      </div>
    `;
  }

  function renderCandidateView(candidates, container, summaryEl) {
    if (summaryEl) {
      const adoptedCount = (candidates || []).filter(item => item.status === 'adopted').length;
      summaryEl.innerHTML = `
        <div class="candidate-summary-card">
          <div class="candidate-summary-metric">
            <span class="candidate-summary-label">候选总数</span>
            <strong>${(candidates || []).length}</strong>
          </div>
          <div class="candidate-summary-metric">
            <span class="candidate-summary-label">已采纳</span>
            <strong>${adoptedCount}</strong>
          </div>
          <div class="candidate-summary-note">这里会沉淀你的偏好轨迹，后续也可以作为知识库案例样本。</div>
        </div>
      `;
    }

    if (!container) return;
    if (!candidates || candidates.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon empty-glyph" aria-hidden="true"></div>
          <h3>还没有候选项目</h3>
          <p>你可以在结果页或详情页把感兴趣的项目加入候选，后续再统一对比和采纳。</p>
        </div>
      `;
      return;
    }

    container.innerHTML = candidates.map(item => `
      <div class="candidate-card">
        <div class="candidate-card-main">
          <div class="candidate-card-title-row">
            <a class="candidate-card-title" href="${item.repo?.html_url || '#'}" target="_blank" rel="noopener">${item.fullName}</a>
            <span class="candidate-status-badge ${item.status === 'adopted' ? 'is-adopted' : ''}">${item.status === 'adopted' ? '已采纳' : '候选中'}</span>
          </div>
          <p class="candidate-card-desc">${item.repo?.description || '暂无描述'}</p>
          <div class="candidate-card-meta">
            <span>${item.repo?.language || '未知语言'}</span>
            <span>${item.repo?.license?.spdx_id || '未声明许可证'}</span>
            <span>${item.searchMode === 'feature' ? '来自单功能搜索' : item.searchMode === 'repo' ? '来自单仓库分析' : '来自创业方案推荐'}</span>
          </div>
        </div>
        <div class="candidate-card-actions">
          <button class="candidate-inline-btn" data-candidate-action="adopt" data-full-name="${item.fullName}">标记采纳</button>
          <button class="candidate-inline-btn is-ghost" data-candidate-action="remove" data-full-name="${item.fullName}">移出候选</button>
        </div>
      </div>
    `).join('');
  }

  function renderRecommendationBasis(repoData, parsedQuery, score) {
    const confidence = parsedQuery?.confidence;
    const searchStrategy = parsedQuery?.search?.strategy;
    const userTags = parsedQuery?.userTags || {};
    const breakdown = score?.breakdown || {};
    const summary = repoData?.recommendationSummary || {};
    const profile = summary?.projectProfile || {};
    const entrepreneurProfile = parsedQuery?.entrepreneurProfile || {};
    const naturalLanguage = summary?.naturalLanguage || {};
    const tagItems = [
      ...(userTags.domains || []),
      ...(userTags.stages || []),
      ...(userTags.qualities || []),
    ].filter(Boolean);

    const reasonItems = Array.isArray(summary.reasons) ? summary.reasons : [];
    const cautionItems = Array.isArray(summary.cautions) ? summary.cautions : [];
    const fitText = naturalLanguage.whyItFits || buildEntrepreneurFitText(reasonItems, entrepreneurProfile);
    const teamText = naturalLanguage.teamFit || buildTeamFitText(profile, entrepreneurProfile, repoData?.repo);
    const deliveryText = naturalLanguage.deliveryCost || buildDeliveryText(profile);
    const riskText = naturalLanguage.watchouts || buildRiskText(cautionItems, profile);

    return `
      ${(fitText || teamText || deliveryText || riskText || summary.stageHint) ? `
      <div class="explanation-panel">
        ${fitText ? `
          <div class="explanation-row">
            <div class="explanation-kicker">值得优先看的原因</div>
            <div class="explanation-copy">${fitText}</div>
          </div>
        ` : ''}
        ${teamText ? `
          <div class="explanation-row">
            <div class="explanation-kicker">团队接手难不难</div>
            <div class="explanation-copy">${teamText}</div>
          </div>
        ` : ''}
        ${deliveryText ? `
          <div class="explanation-row">
            <div class="explanation-kicker">落地会不会很重</div>
            <div class="explanation-copy">${deliveryText}</div>
          </div>
        ` : ''}
        ${(riskText || summary.stageHint) ? `
          <div class="explanation-row">
            <div class="explanation-kicker">使用前先看这点</div>
            <div class="explanation-copy">${[riskText, summary.stageHint].filter(Boolean).join(' ')}</div>
          </div>
        ` : ''}
      </div>` : ''}
      <div class="match-stats match-stats-soft">
        ${confidence != null ? `<span class="match-stat">需求理解较明确</span>` : ''}
        ${searchStrategy ? `<span class="match-stat">${formatSearchStrategy(searchStrategy)}</span>` : ''}
        ${breakdown.baseTotal != null ? `<span class="match-stat">整体基础较稳</span>` : ''}
        ${breakdown.synergyBonus != null && breakdown.synergyBonus > 0 ? `<span class="match-stat">更适合放进组合方案</span>` : ''}
        ${breakdown.preferenceBonus != null && breakdown.preferenceBonus > 0 ? `<span class="match-stat">贴近你的当前偏好</span>` : ''}
        ${(breakdown.penalty || 0) > 0 ? `<span class="match-stat">有些地方还需权衡</span>` : ''}
      </div>
      ${tagItems.length > 0 ? `
      <div class="card-tags">
        ${tagItems.slice(0, 6).map(tag => `<span class="tag tag-quality">${tag}</span>`).join('')}
      </div>` : ''}
    `;
  }

  function buildEntrepreneurFitText(reasonItems, entrepreneurProfile = {}) {
    const pieces = [];
    if (reasonItems.length > 0) pieces.push(reasonItems.join('；'));
    if (entrepreneurProfile.painPoint === 'speed') pieces.push('它更偏向快速起步和 MVP 验证');
    if (entrepreneurProfile.painPoint === 'cost') pieces.push('更适合控制初期开支');
    if (entrepreneurProfile.painPoint === 'learning') pieces.push('更适合希望快速上手的小团队');
    if (entrepreneurProfile.painPoint === 'compliance') pieces.push('对商用合规需求更友好');
    return pieces.length > 0 ? `${pieces.join('；')}。` : '';
  }

  function buildTeamFitText(profile = {}, entrepreneurProfile = {}, repo = {}) {
    const pieces = [];
    if (entrepreneurProfile.teamStack && entrepreneurProfile.teamStack !== 'Mixed') {
      const language = repo?.language || '未知';
      const expected = String(entrepreneurProfile.teamStack).toLowerCase();
      const actual = String(language).toLowerCase();
      pieces.push(
        actual === expected
          ? `你的团队主技术栈是 ${entrepreneurProfile.teamStack}，这个项目可以更自然地接进现有开发方式`
          : (expected === 'javascript' && actual === 'typescript')
            ? `你的团队偏向 JavaScript，这个项目是 TypeScript 方案，整体仍接近前端生态，但会多一层类型约束需要适应`
            : `你的团队主技术栈是 ${entrepreneurProfile.teamStack}，但这个项目主语言是 ${language}，采用前最好先确认学习和迁移成本`
      );
    }
    if (entrepreneurProfile.teamSize === 'solo') pieces.push('当前团队规模较小，更适合选择维护成本可控的方案');
    if (profile.learningCost) pieces.push(`从目前公开资料看，它的上手门槛大致属于“${profile.learningCost}”`);
    return pieces.length > 0 ? `${pieces.join('；')}。` : '';
  }

  function buildDeliveryText(profile = {}) {
    const pieces = [];
    if (profile.deployComplexity) pieces.push(`部署门槛偏“${profile.deployComplexity}”`);
    if (profile.costLevel) pieces.push(`整体投入更接近“${profile.costLevel}”成本`);
    if (profile.communityActivity) pieces.push(`社区活跃度大致属于“${profile.communityActivity}”`);
    return pieces.length > 0 ? `${pieces.join('；')}。` : '';
  }

  function buildRiskText(cautionItems = [], profile = {}) {
    const pieces = [...cautionItems];
    if (profile.deployComplexity === '复杂') pieces.push('如果你现在希望轻装上阵，这类方案会更吃团队精力');
    if (profile.learningCost === '高') pieces.push('上手和二次开发花的时间，可能会比预期更多');
    return pieces.length > 0 ? `${pieces.join('；')}。` : '';
  }

  function getScoreSummary(score) {
    const breakdown = score?.breakdown || {};
    const parts = [];
    if (breakdown.baseTotal != null) parts.push('基础质量稳定');
    if ((breakdown.synergyBonus || 0) > 0) parts.push('适合组合搭配');
    if ((breakdown.preferenceBonus || 0) > 0) parts.push('更贴近当前需求');
    if ((breakdown.penalty || 0) > 0) parts.push('仍有一些取舍点');
    return parts.slice(0, 2);
  }

  function formatSearchStrategy(strategy) {
    const labels = {
      raw: '按你的原始想法理解',
      scenario_mapped: '已结合场景进行匹配',
      normalized_fallback: '已尽量贴近你的表达',
      raw_fallback: '已按原始需求继续匹配',
      direct_match: '按你的原始需求匹配',
      tailored_match: '已结合你的需求重点匹配',
    };
    return labels[strategy] || strategy;
  }

  /**
   * 渲染搜索历史
   */
  function renderSearchHistory(container) {
    const history = JSON.parse(localStorage.getItem('search_history') || '[]');
    const filteredHistory = getDisplaySearchHistory(history);
    if (filteredHistory.length === 0) {
      container.innerHTML = '';
      return;
    }

    container.innerHTML = `
      <div class="search-history">
        <div class="history-header">
          <span class="history-title">历史对话</span>
          <button class="history-clear-btn" data-action="clear-history">清空</button>
        </div>
        <div class="history-tags">
          ${filteredHistory.slice(0, 12).map(q => `<button class="history-tag" data-query="${q}">${q}</button>`).join('')}
        </div>
      </div>
    `;
  }

  /**
   * 保存搜索记录
   */
  function saveSearchHistory(query) {
    if (!query.trim()) return;
    let history = JSON.parse(localStorage.getItem('search_history') || '[]');
    history = [query, ...history.filter(h => h !== query)].slice(0, 20);
    localStorage.setItem('search_history', JSON.stringify(history));
  }

  function clearSearchHistory() {
    localStorage.removeItem('search_history');
  }

  /**
   * 渲染热门分类
   */
  function renderHotCategories(container) {
    const categories = Query.getHotCategories();
    container.innerHTML = categories.slice(0, 6).map(cat =>
      `<button class="category-btn" data-query="${cat.query}">
        <span class="category-label">${cat.label}</span>
      </button>`
    ).join('');
  }

  /**
   * 显示 loading 状态
   */
  function showLoading(container, options = '正在搜索 GitHub 项目并分析评分...') {
    const config = typeof options === 'string'
      ? { message: options }
      : (options || {});
    const message = config.message || '正在搜索 GitHub 项目并分析评分...';
    const stage = config.stage || '';
    const progress = Number(config.progress || 0);
    const total = Number(config.total || 0);
    const percent = total > 0 ? Math.max(0, Math.min(100, Math.round((progress / total) * 100))) : 0;
    const hint = total > 0 ? `已完成 ${progress}/${total}` : '';
    const skeletonCount = Number(config.skeletonCount || 3);

    container.innerHTML = `
      <div class="loading-state">
        <div class="loading-spinner"></div>
        ${stage ? `<div class="loading-stage">${stage}</div>` : ''}
        <p>${message}</p>
        ${hint ? `
          <div class="loading-progress">
            <div class="loading-progress-bar">
              <div class="loading-progress-fill" style="width:${percent}%"></div>
            </div>
            <div class="loading-progress-text">${hint}</div>
          </div>
        ` : ''}
        <div class="loading-skeletons">
          ${Array.from({ length: skeletonCount }, () => `
            <div class="loading-card-skeleton">
              <div class="loading-card-line is-title"></div>
              <div class="loading-card-line"></div>
              <div class="loading-card-line is-short"></div>
            </div>
          `).join('')}
        </div>
      </div>`;
  }

  /**
   * 显示错误
   */
  function showError(container, message) {
    container.innerHTML = `
      <div class="error-state">
        <div class="error-icon error-glyph" aria-hidden="true"></div>
        <h3>出错了</h3>
        <p>${message}</p>
      </div>`;
  }

  /**
   * 更新 Rate Limit 显示
   */
  function updateRateLimit(data) {
    const el = document.getElementById('rateLimit');
    if (!el) return;
    if (!shouldShowRateLimit()) {
      el.className = 'rate-limit is-hidden';
      el.textContent = '';
      return;
    }
    if (data?.service === 'vibestack-api') {
      el.textContent = `API: ${data.base || 'online'}`;
      el.className = 'rate-limit';
      return;
    }
    if (data?.service === 'offline') {
      el.textContent = `API: ${data.base || 'offline'} (offline)`;
      el.className = 'rate-limit warning';
      return;
    }
    const core = data.resources?.core;
    if (core) {
      el.textContent = `API: ${core.remaining}/${core.limit}`;
      el.className = core.remaining < 10 ? 'rate-limit warning' : 'rate-limit';
    }
  }

  function getDisplaySearchHistory(history) {
    return history.filter(isMeaningfulHistoryQuery);
  }

  function isMeaningfulHistoryQuery(query) {
    const text = String(query || '').trim();
    if (!text || text.length < 6 || text.length > 80) return false;

    const sceneKeywords = [
      'ai', 'saas', 'rag', 'agent', '后台', '知识库', '客服', '平台', '系统',
      '工作流', '自动化', '数据', '仪表板', '商城', '电商', '管理', '教育', '医疗',
      '协作', '支付', '监控', '日志', '图表', '文档',
    ];

    const junkPatterns = [
      /(^|\s)git($|\s)/i,
      /^ui\s*设计/i,
      /^找一个/i,
      /^推荐一个/i,
    ];

    if (junkPatterns.some(pattern => pattern.test(text)) && text.length < 14) return false;

    const normalized = text.toLowerCase();
    const hitCount = sceneKeywords.filter(keyword => normalized.includes(keyword)).length;
    if (hitCount >= 1) return true;

    return /[，,+、]/.test(text) || text.length >= 12;
  }

  function shouldShowRateLimit() {
    const host = window.location.hostname;
    return window.__VIBESTACK_DEV__ === true || host === 'localhost' || host === '127.0.0.1';
  }

  // ── 工具函数 ──

  function formatNumber(num) {
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
    if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
    return num.toString();
  }

  function formatDate(dateStr) {
    if (!dateStr) return '—';
    const date = new Date(dateStr);
    const now = new Date();
    const days = Math.floor((now - date) / (1000 * 60 * 60 * 24));
    if (days === 0) return '今天';
    if (days === 1) return '昨天';
    if (days < 30) return `${days} 天前`;
    if (days < 365) return `${Math.floor(days / 30)} 个月前`;
    return `${Math.floor(days / 365)} 年前`;
  }

  return {
    renderResultCards,
    renderDetailPanel,
    renderRadarChart,
    renderCompareView,
    renderCandidateView,
    renderSearchHistory,
    clearSearchHistory,
    saveSearchHistory,
    renderHotCategories,
    showLoading,
    showError,
    updateRateLimit,
    formatNumber,
    formatDate,
  };
})();
