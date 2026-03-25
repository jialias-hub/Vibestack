/**
 * 用户友好 UI 扩展 - 为非技术用户提供清晰的界面
 */

const UserFriendlyUI = (() => {
  
  /**
   * 渲染用户友好的详情面板
   */
  function renderUserFriendlyDetailPanel(repoData, panel, parsedQuery) {
    const { repo, score, tags, risks, fullInfo } = repoData;
    const tagList = normalizeTags(tags);
    
    // 使用用户友好解释器
    const explainer = new UserFriendlyExplainer();
    const explanation = explainer.generateExplanation(repoData, parsedQuery);
    
    // 获取评分等级
    const scoreLevel = VibeStackScoring.getScoreLevel(score.total);
    
    panel.innerHTML = `
      <div class="detail-header">
        <button class="detail-close" id="closeDetail">✕</button>
        <div class="detail-title-row">
          <h2 class="detail-title">
            <a href="${repo.html_url}" target="_blank" rel="noopener">${repo.full_name}</a>
          </h2>
          <div class="detail-score ${getScoreClass(score.total)}">
            <span class="score-big">${score.total.toFixed(1)}</span>
            <span class="score-label-big">${scoreLevel.level}</span>
          </div>
        </div>
        <p class="detail-description">${explanation.basicInfo.description}</p>
      </div>

      <!-- 用户友好的需求匹配分析 -->
      <div class="detail-section user-friendly-section">
        <h3>🎯 需求匹配分析</h3>
        <div class="user-friendly-explanation">
          <p>${explanation.basicInfo.purpose}</p>
          <div class="explanation-card">
            <h4>💡 简单来说：</h4>
            <p>${explanation.summary}</p>
          </div>
          ${explanation.matchDetails}
        </div>
      </div>

      <!-- 用户友好的评分解释 -->
      <div class="detail-section user-friendly-section">
        <h3>📊 为什么这样评分？</h3>
        <div class="user-friendly-explanation">
          <p>${explanation.matchSummary}</p>
          ${explanation.scoreExplanation}
        </div>
      </div>

      <!-- 风险提示（用户友好） -->
      <div class="detail-section user-friendly-section">
        <h3>⚠️ 需要注意什么？</h3>
        <div class="user-friendly-explanation">
          ${explanation.riskExplanation}
        </div>
      </div>

      <!-- 使用建议 -->
      <div class="detail-section user-friendly-section">
        <h3>🚀 我该怎么用？</h3>
        <div class="user-friendly-explanation">
          <p><strong>${explanation.usageAdvice}</strong></p>
          <p>${explanation.compatibilityNote}</p>
        </div>
      </div>

      <!-- 技术详情（折叠） -->
      <details class="detail-section tech-details">
        <summary>🔧 技术详情（点击展开）</summary>
        <div class="tech-grid">
          <div class="tech-item">
            <span class="tech-label">⭐ Stars</span>
            <span class="tech-value">${repo.stargazers_count || 0}</span>
          </div>
          <div class="tech-item">
            <span class="tech-label">🍴 Forks</span>
            <span class="tech-value">${repo.forks_count || 0}</span>
          </div>
          <div class="tech-item">
            <span class="tech-label">📅 最近更新</span>
            <span class="tech-value">${formatDate(repo.pushed_at)}</span>
          </div>
          <div class="tech-item">
            <span class="tech-label">🔤 主要语言</span>
            <span class="tech-value">${repo.language || '未知'}</span>
          </div>
          <div class="tech-item">
            <span class="tech-label">📜 许可证</span>
            <span class="tech-value">${repo.license?.spdx_id || '无'}</span>
          </div>
          <div class="tech-item">
            <span class="tech-label">🏷️ 标签</span>
            <span class="tech-value">${tagList.length > 0 ? tagList.join(', ') : '暂无'}</span>
          </div>
        </div>
        
        <!-- 详细评分维度 -->
        <div class="score-bars user-friendly-bars">
          ${Object.entries(VibeStackScoring.DIMENSIONS).map(([key, dim]) => {
            const val = score.dimensions[key] || 0;
            const level = VibeStackScoring.getScoreLevel(val);
            return `
              <div class="score-bar-row">
                <span class="score-bar-label">${dim.icon} ${dim.label}</span>
                <div class="score-bar-track">
                  <div class="score-bar-fill" style="width: ${val * 10}%; background: ${level.color}"></div>
                </div>
                <span class="score-bar-value" style="color: ${level.color}">${val.toFixed(1)}</span>
              </div>`;
          }).join('')}
        </div>
      </details>

      <!-- 操作按钮 -->
      <div class="detail-actions">
        <button class="btn-primary btn-detail-action" data-action="compare">
          ⚖️ 加入对比
        </button>
        <button class="btn-secondary btn-detail-action" data-action="github">
          🔗 查看 GitHub
        </button>
      </div>
    `;

    // 绑定关闭事件 - 使用与原版相同的类名
    const closeBtn = panel.querySelector('#closeDetail');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        panel.classList.remove('active');
        panel.style.display = '';
      });
    }
    
    // 也绑定使用 detail-close 类的按钮（保持与原始 UI 一致）
    const detailCloseBtns = panel.querySelectorAll('.detail-close');
    detailCloseBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        panel.classList.remove('active');
        panel.style.display = '';
      });
    });

    // 绑定操作按钮事件
    panel.querySelectorAll('.btn-detail-action').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const action = e.target.dataset.action;
        if (action === 'compare') {
          // 触发加入对比事件（需要在主应用中处理）
          const event = new CustomEvent('addToCompare', { detail: repoData });
          document.dispatchEvent(event);
        } else if (action === 'github') {
          window.open(repo.html_url, '_blank');
        }
      });
    });
  }

  // 辅助函数
  function getScoreClass(score) {
    if (score >= 8) return 'score-excellent';
    if (score >= 6) return 'score-good';
    if (score >= 4) return 'score-fair';
    return 'score-poor';
  }

  function formatDate(dateStr) {
    if (!dateStr) return '—';
    const days = Math.floor((Date.now() - new Date(dateStr)) / 86400000);
    if (days === 0) return '今天';
    if (days < 30) return `${days} 天前`;
    if (days < 365) return `${Math.floor(days / 30)} 个月前`;
    return `${Math.floor(days / 365)} 年前`;
  }

  function normalizeTags(tags) {
    if (Array.isArray(tags)) return tags;
    if (!tags || typeof tags !== 'object') return [];

    return [
      ...(tags.language || []),
      ...(tags.scenario || []),
      ...(tags.usage || []),
      ...(tags.quality || []),
    ];
  }

  /**
   * 覆盖结果卡片渲染，确保按钮有正确的类名
   */
  function renderResultCardsWithFriendlyButtons(repos, container) {
    // 这里暂时不改变原始的渲染逻辑，只是确保详情按钮能正常工作
    // 我们需要扩展UI对象来包含这个功能
    
    // 直接返回，让原始UI处理结果卡片渲染
  }

  return {
    renderUserFriendlyDetailPanel: renderUserFriendlyDetailPanel,
    renderResultCardsWithFriendlyButtons: renderResultCardsWithFriendlyButtons
  };
})();
