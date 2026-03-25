/**
 * 风险识别模块
 * 规则引擎，识别项目潜在风险
 */

const Risk = (() => {

  // 风险规则定义
  const RISK_RULES = [
    {
      id: 'license_gpl',
      type: 'License',
      severity: 'high',
      icon: '⚠️',
      check: (repo) => {
        const key = repo.license?.spdx_id?.toLowerCase() || '';
        return ['gpl-2.0', 'gpl-3.0', 'agpl-3.0'].includes(key);
      },
      message: '使用 GPL/AGPL 许可证，不可用于闭源商业项目',
      suggestion: '建议寻找 MIT 或 Apache-2.0 许可的替代方案',
    },
    {
      id: 'no_license',
      type: 'License',
      severity: 'medium',
      icon: '📜',
      check: (repo) => !repo.license,
      message: '未声明开源许可证，使用需谨慎',
      suggestion: '默认受版权法保护，可能存在法律风险',
    },
    {
      id: 'stale_project',
      type: 'Update',
      severity: 'high',
      icon: '💀',
      check: (repo) => {
        const lastUpdate = new Date(repo.pushed_at);
        const daysSince = (Date.now() - lastUpdate) / (1000 * 60 * 60 * 24);
        return daysSince > 365;
      },
      message: '超过一年未更新，可能已停止维护',
      suggestion: '建议检查是否有活跃的 Fork 版本',
    },
    {
      id: 'slowing_down',
      type: 'Update',
      severity: 'low',
      icon: '🐌',
      check: (repo) => {
        const lastUpdate = new Date(repo.pushed_at);
        const daysSince = (Date.now() - lastUpdate) / (1000 * 60 * 60 * 24);
        return daysSince > 180 && daysSince <= 365;
      },
      message: '超过半年未更新，维护节奏放缓',
      suggestion: '关注项目动态，评估是否有长期维护计划',
    },
    {
      id: 'low_community',
      type: 'Community',
      severity: 'medium',
      icon: '👻',
      check: (repo, extraData) => {
        if (!extraData?.issues || extraData.issues.length === 0) return false;
        const realIssues = extraData.issues.filter(i => !i.pull_request);
        if (realIssues.length < 3) return false;
        const noReply = realIssues.filter(i => i.comments === 0).length;
        return (noReply / realIssues.length) > 0.8;
      },
      message: 'Issue 回复率低于 20%，社区支持较弱',
      suggestion: '遇到问题可能难以获得帮助',
    },
    {
      id: 'archived',
      type: 'Status',
      severity: 'critical',
      icon: '🗄️',
      check: (repo) => repo.archived,
      message: '项目已被归档，不再接受更新',
      suggestion: '项目已终止开发，请寻找替代方案',
    },
    {
      id: 'few_stars',
      type: 'Popularity',
      severity: 'low',
      icon: '🌱',
      check: (repo) => repo.stargazers_count < 100,
      message: 'Stars 数较少，尚处于早期阶段',
      suggestion: '项目成熟度较低，生产使用需慎重',
    },
    {
      id: 'single_maintainer',
      type: 'Maintainer',
      severity: 'medium',
      icon: '🧑',
      check: (repo, extraData) => {
        if (!extraData?.contributors) return false;
        return extraData.contributors.length <= 1;
      },
      message: '仅有一名维护者，Bus Factor 为 1',
      suggestion: '项目高度依赖单人维护，存在长期风险',
    },
    {
      id: 'high_issues',
      type: 'Quality',
      severity: 'low',
      icon: '📋',
      check: (repo) => repo.open_issues_count > 500,
      message: '积压了大量未关闭的 Issue',
      suggestion: '可能存在维护人手不足或质量问题',
    },
  ];

  // 风险严重程度映射
  const SEVERITY_MAP = {
    critical: { label: '严重', color: '#dc2626', priority: 4 },
    high:     { label: '高',   color: '#ef4444', priority: 3 },
    medium:   { label: '中',   color: '#f59e0b', priority: 2 },
    low:      { label: '低',   color: '#94a3b8', priority: 1 },
  };

  /**
   * 评估项目风险
   * @param {Object} repo - 仓库基本信息
   * @param {Object} extraData - 额外数据 (issues, contributors 等)
   * @returns {Array} 风险列表
   */
  function assessRisks(repo, extraData = {}) {
    const risks = [];

    for (const rule of RISK_RULES) {
      try {
        if (rule.check(repo, extraData)) {
          risks.push({
            id: rule.id,
            type: rule.type,
            severity: rule.severity,
            severityInfo: SEVERITY_MAP[rule.severity],
            icon: rule.icon,
            message: rule.message,
            suggestion: rule.suggestion,
          });
        }
      } catch {
        // 忽略检查错误
      }
    }

    // 按严重程度排序
    risks.sort((a, b) => b.severityInfo.priority - a.severityInfo.priority);

    return risks;
  }

  /**
   * 获取风险标签
   */
  function getRiskTags(risks) {
    const tags = [];
    for (const risk of risks) {
      if (risk.severity === 'critical' || risk.severity === 'high') {
        if (risk.type === 'License') tags.push('不可商用');
        if (risk.type === 'Update' || risk.type === 'Status') tags.push('停更');
        if (risk.type === 'Community') tags.push('社区弱');
      }
    }
    return [...new Set(tags)];
  }

  /**
   * 获取风险等级
   */
  function getRiskLevel(risks) {
    if (risks.length === 0) return { level: '低风险', color: '#10b981', class: 'low' };
    const maxSeverity = Math.max(...risks.map(r => r.severityInfo.priority));
    if (maxSeverity >= 4) return { level: '高风险', color: '#dc2626', class: 'critical' };
    if (maxSeverity >= 3) return { level: '中高风险', color: '#ef4444', class: 'high' };
    if (maxSeverity >= 2) return { level: '中风险', color: '#f59e0b', class: 'medium' };
    return { level: '低风险', color: '#10b981', class: 'low' };
  }

  /**
   * 生成商用建议
   */
  function getCommercialAdvice(repo, risks) {
    const licenseRisks = risks.filter(r => r.type === 'License');
    if (licenseRisks.some(r => r.id === 'license_gpl')) {
      return { canCommercial: false, advice: 'GPL/AGPL 许可证不允许闭源商用，需寻找替代方案或联系作者获取商业授权。' };
    }
    if (licenseRisks.some(r => r.id === 'no_license')) {
      return { canCommercial: false, advice: '未声明许可证，默认受版权法保护，商用存在法律风险。' };
    }
    return { canCommercial: true, advice: `${repo.license?.spdx_id || ''} 许可证允许商业使用。` };
  }

  return {
    assessRisks,
    getRiskTags,
    getRiskLevel,
    getCommercialAdvice,
    SEVERITY_MAP,
  };
})();
