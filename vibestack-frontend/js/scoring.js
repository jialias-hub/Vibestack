/**
 * 评分算法模块
 * 基于 8 个维度的加权评分系统
 */

const Scoring = (() => {

  // 评分维度与权重
  const DIMENSIONS = {
    stars:          { weight: 0.15, label: 'Stars',      icon: '⭐' },
    update:         { weight: 0.20, label: '更新频率',    icon: '🔄' },
    issueActivity:  { weight: 0.15, label: 'Issue活跃度', icon: '💬' },
    license:        { weight: 0.15, label: '许可证',      icon: '📜' },
    documentation:  { weight: 0.10, label: '文档质量',    icon: '📖' },
    contributors:   { weight: 0.05, label: '维护者',      icon: '👥' },
    releases:       { weight: 0.10, label: 'Release频率', icon: '🚀' },
    security:       { weight: 0.10, label: '安全性',      icon: '🛡️' },
  };

  // License 评分映射
  const LICENSE_SCORES = {
    'mit':          10,
    'apache-2.0':   10,
    'bsd-2-clause': 8,
    'bsd-3-clause': 8,
    'isc':          8,
    'mpl-2.0':      7,
    'unlicense':    7,
    'lgpl-2.1':     5,
    'lgpl-3.0':     5,
    'gpl-2.0':      4,
    'gpl-3.0':      4,
    'agpl-3.0':     2,
  };

  /**
   * Stars 评分: log 对数评分
   */
  function scoreStars(stars) {
    if (stars <= 0) return 0;
    return Math.min(10, Math.log10(stars) * 2.5);
  }

  /**
   * 更新频率评分: 基于最后更新天数衰减
   */
  function scoreUpdate(lastUpdateDate) {
    if (!lastUpdateDate) return 0;
    const now = new Date();
    const lastUpdate = new Date(lastUpdateDate);
    const daysSinceUpdate = Math.floor((now - lastUpdate) / (1000 * 60 * 60 * 24));

    if (daysSinceUpdate <= 7)   return 10;
    if (daysSinceUpdate <= 30)  return 9;
    if (daysSinceUpdate <= 90)  return 7;
    if (daysSinceUpdate <= 180) return 5;
    if (daysSinceUpdate <= 365) return 3;
    return 1;
  }

  /**
   * Issue 活跃度评分: 基于最近回复比例
   */
  function scoreIssueActivity(issues) {
    if (!issues || issues.length === 0) return 5; // 没有 Issue 数据给中等分

    // 过滤掉 PR（pull_request 字段存在的是 PR）
    const realIssues = issues.filter(i => !i.pull_request);
    if (realIssues.length === 0) return 5;

    // 计算有回复的 Issue 比例
    const withComments = realIssues.filter(i => i.comments > 0).length;
    const ratio = withComments / realIssues.length;

    return Math.round(ratio * 10);
  }

  /**
   * License 评分
   */
  function scoreLicense(licenseKey) {
    if (!licenseKey) return 2; // 无 License
    const key = licenseKey.toLowerCase();
    return LICENSE_SCORES[key] || 5;
  }

  /**
   * 文档质量评分: 基于 README 长度和结构
   */
  function scoreDocumentation(readme) {
    if (!readme || !readme.decoded_content) return 1;

    const content = readme.decoded_content;
    let score = 0;

    // 长度评分 (最多 4 分)
    if (content.length > 5000) score += 4;
    else if (content.length > 2000) score += 3;
    else if (content.length > 500) score += 2;
    else score += 1;

    // 结构化评分 (最多 3 分)
    const hasHeadings = (content.match(/^#{1,3}\s/gm) || []).length;
    if (hasHeadings >= 5) score += 3;
    else if (hasHeadings >= 3) score += 2;
    else if (hasHeadings >= 1) score += 1;

    // 代码示例 (最多 2 分)
    const hasCodeBlocks = (content.match(/```/g) || []).length / 2;
    if (hasCodeBlocks >= 3) score += 2;
    else if (hasCodeBlocks >= 1) score += 1;

    // 安装说明 (1 分)
    if (/install|setup|getting started|quick start/i.test(content)) score += 1;

    return Math.min(10, score);
  }

  /**
   * 维护者数量评分
   */
  function scoreContributors(contributors) {
    const count = Array.isArray(contributors) ? contributors.length : 0;
    if (count === 0) return 1;
    return Math.min(10, Math.round(count / 5 * 2));
  }

  /**
   * Release 频率评分: 基于最近一年发布次数
   */
  function scoreReleases(releases) {
    if (!releases || releases.length === 0) return 2;

    const oneYearAgo = new Date();
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);

    const recentReleases = releases.filter(r => new Date(r.published_at || r.created_at) > oneYearAgo);
    const count = recentReleases.length;

    if (count >= 12) return 10;
    if (count >= 6)  return 8;
    if (count >= 3)  return 6;
    if (count >= 1)  return 4;
    return 2;
  }

  /**
   * 安全性评分: 基于项目特征推断
   */
  function scoreSecurity(repoDetails) {
    let score = 5; // 基础分

    // 有 Security Policy
    if (repoDetails.security_and_analysis) score += 2;

    // 项目有良好的社区支持（间接安全指标）
    if (repoDetails.stargazers_count > 1000) score += 1;
    if (repoDetails.watchers_count > 100) score += 1;

    // 是否 archived
    if (repoDetails.archived) score -= 3;

    // 是否被 disabled
    if (repoDetails.disabled) score -= 5;

    return Math.max(0, Math.min(10, score));
  }

  /**
   * 计算项目综合评分
   * @param {Object} repoData - 包含 details, contributors, releases, issues, readme
   * @returns {Object} 评分结果
   */
  function calculateScore(repoData) {
    const { details, contributors, releases, issues, readme } = repoData;

    const scores = {
      stars:         scoreStars(details.stargazers_count),
      update:        scoreUpdate(details.pushed_at),
      issueActivity: scoreIssueActivity(issues),
      license:       scoreLicense(details.license?.spdx_id),
      documentation: scoreDocumentation(readme),
      contributors:  scoreContributors(contributors),
      releases:      scoreReleases(releases),
      security:      scoreSecurity(details),
    };

    // 计算加权总分
    let total = 0;
    for (const [key, value] of Object.entries(scores)) {
      total += value * DIMENSIONS[key].weight;
    }

    return {
      total: Math.round(total * 10) / 10,
      dimensions: scores,
      meta: DIMENSIONS,
    };
  }

  /**
   * 仅基于搜索结果的快速评分（不需要额外 API 调用）
   */
  function quickScore(repo) {
    const scores = {
      stars:   scoreStars(repo.stargazers_count),
      update:  scoreUpdate(repo.pushed_at),
      license: scoreLicense(repo.license?.spdx_id),
    };

    // 快速总分（只用三个维度，重新归一化权重）
    const quickWeight = { stars: 0.3, update: 0.4, license: 0.3 };
    let total = 0;
    for (const [key, value] of Object.entries(scores)) {
      total += value * quickWeight[key];
    }

    return {
      total: Math.round(total * 10) / 10,
      dimensions: scores,
      isQuick: true,
    };
  }

  /**
   * 获取评分等级
   */
  function getScoreLevel(score) {
    if (score >= 8) return { level: '优秀', color: '#10b981', class: 'excellent' };
    if (score >= 6) return { level: '良好', color: '#3b82f6', class: 'good' };
    if (score >= 4) return { level: '一般', color: '#f59e0b', class: 'average' };
    return { level: '较差', color: '#ef4444', class: 'poor' };
  }

  return {
    DIMENSIONS,
    calculateScore,
    quickScore,
    getScoreLevel,
    // 导出单项评分函数用于测试
    scoreStars,
    scoreUpdate,
    scoreIssueActivity,
    scoreLicense,
    scoreDocumentation,
    scoreContributors,
    scoreReleases,
    scoreSecurity,
  };
})();
