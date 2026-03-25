/**
 * 风险识别 — Node.js 版
 */

const RISK_RULES = [
  {
    id: 'license_gpl', type: 'License', severity: 'high',
    check: (repo) => ['gpl-2.0', 'gpl-3.0', 'agpl-3.0'].includes((repo.license?.spdx_id || '').toLowerCase()),
    message: 'GPL/AGPL 许可证，不可用于闭源商业项目',
    suggestion: '建议寻找 MIT 或 Apache-2.0 许可的替代方案',
  },
  {
    id: 'no_license', type: 'License', severity: 'medium',
    check: (repo) => !repo.license,
    message: '未声明开源许可证',
    suggestion: '默认受版权法保护，商用存在法律风险',
  },
  {
    id: 'stale_project', type: 'Update', severity: 'high',
    check: (repo) => (Date.now() - new Date(repo.pushed_at)) / (1000 * 60 * 60 * 24) > 365,
    message: '超过一年未更新，可能已停止维护',
    suggestion: '检查是否有活跃的 Fork 版本',
  },
  {
    id: 'slowing_down', type: 'Update', severity: 'low',
    check: (repo) => {
      const days = (Date.now() - new Date(repo.pushed_at)) / (1000 * 60 * 60 * 24);
      return days > 180 && days <= 365;
    },
    message: '超过半年未更新，维护节奏放缓',
    suggestion: '关注项目动态，评估长期维护计划',
  },
  {
    id: 'archived', type: 'Status', severity: 'critical',
    check: (repo) => repo.archived,
    message: '项目已被归档，不再接受更新',
    suggestion: '项目已终止，请寻找替代方案',
  },
  {
    id: 'few_stars', type: 'Popularity', severity: 'low',
    check: (repo) => repo.stargazers_count < 100,
    message: 'Stars 数较少，尚处于早期阶段',
    suggestion: '成熟度较低，生产使用需慎重',
  },
  {
    id: 'low_community', type: 'Community', severity: 'medium',
    check: (repo, extra) => {
      if (!extra?.issues || extra.issues.length === 0) return false;
      const real = extra.issues.filter(i => !i.pull_request);
      if (real.length < 3) return false;
      return (real.filter(i => i.comments === 0).length / real.length) > 0.8;
    },
    message: 'Issue 回复率低于 20%，社区支持弱',
    suggestion: '遇到问题可能难以获得帮助',
  },
  {
    id: 'single_maintainer', type: 'Maintainer', severity: 'medium',
    check: (repo, extra) => extra?.contributors && extra.contributors.length <= 1,
    message: '仅有一名维护者，Bus Factor 为 1',
    suggestion: '项目高度依赖单人，存在长期风险',
  },
  {
    id: 'high_issues', type: 'Quality', severity: 'low',
    check: (repo) => repo.open_issues_count > 500,
    message: '积压了大量未关闭的 Issue',
    suggestion: '可能存在维护人手不足或质量问题',
  },
];

const SEVERITY_PRIORITY = { critical: 4, high: 3, medium: 2, low: 1 };
const SEVERITY_LABEL = { critical: '严重', high: '高', medium: '中', low: '低' };

export function assessRisks(repo, extraData = {}) {
  const risks = [];
  for (const rule of RISK_RULES) {
    try {
      if (rule.check(repo, extraData)) {
        risks.push({
          id: rule.id, type: rule.type, severity: rule.severity,
          label: SEVERITY_LABEL[rule.severity],
          priority: SEVERITY_PRIORITY[rule.severity],
          message: rule.message, suggestion: rule.suggestion,
        });
      }
    } catch { /* ignore */ }
  }
  risks.sort((a, b) => b.priority - a.priority);
  return risks;
}

export function getRiskLevel(risks) {
  if (risks.length === 0) return '低风险 ✅';
  const max = Math.max(...risks.map(r => r.priority));
  if (max >= 4) return '高风险 🔴';
  if (max >= 3) return '中高风险 🟠';
  if (max >= 2) return '中风险 🟡';
  return '低风险 ✅';
}

export function getCommercialAdvice(repo, risks) {
  if (risks.some(r => r.id === 'license_gpl')) {
    return { ok: false, text: '❌ GPL/AGPL 许可证不允许闭源商用。需联系作者获取商业授权或寻找替代方案。' };
  }
  if (risks.some(r => r.id === 'no_license')) {
    return { ok: false, text: '⚠️ 未声明许可证，默认受版权法保护，商用有法律风险。' };
  }
  return { ok: true, text: `✅ ${repo.license?.spdx_id || ''} 许可证允许商业使用。` };
}
