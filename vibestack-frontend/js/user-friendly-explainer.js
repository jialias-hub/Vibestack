/**
 * 用户友好解释器
 * 将当前仓库的真实字段转换成更容易理解的解释。
 */

class UserFriendlyExplainer {
  generateExplanation(item, parsedQuery) {
    const repo = item.fullInfo?.details || item.repo;
    const score = item.score || { total: 0, dimensions: {} };
    const risks = item.risks || [];
    const tags = item.tags || {};
    const context = this.buildContext(repo, item.fullInfo, parsedQuery);

    return {
      basicInfo: this.generateBasicInfo(repo, context),
      matchSummary: this.generateMatchSummary(repo, context),
      matchDetails: this.generateMatchDetails(repo, score, context),
      scoreExplanation: this.generateScoreExplanation(repo, score, context),
      riskExplanation: this.generateRiskExplanation(risks),
      usageAdvice: this.generateUsageAdvice(repo, score, risks),
      compatibilityNote: this.generateCompatibilityNote(repo, tags, context),
      summary: this.generateSummary(repo, score, context, risks),
    };
  }

  buildContext(repo, fullInfo, parsedQuery) {
    const pushedDays = this.daysSince(repo.pushed_at);
    return {
      query: parsedQuery?.original || '',
      normalizedQuery: parsedQuery?.normalized || '',
      confidence: parsedQuery?.confidence ?? null,
      searchStrategy: parsedQuery?.search?.strategy || '',
      userTags: parsedQuery?.userTags || {},
      languages: parsedQuery?.filters?.languages || [],
      license: parsedQuery?.filters?.license || {},
      qualities: parsedQuery?.filters?.qualities || [],
      scenarios: parsedQuery?.scenarios || [],
      minStars: parsedQuery?.filters?.minStars || 0,
      pushedDays,
      contributorCount: Array.isArray(fullInfo?.contributors) ? fullInfo.contributors.length : null,
      releaseCount: Array.isArray(fullInfo?.releases) ? fullInfo.releases.length : null,
      issueCount: Array.isArray(fullInfo?.issues) ? fullInfo.issues.filter(i => !i.pull_request).length : null,
      readmeLength: fullInfo?.readme?.decoded_content?.length || 0,
    };
  }

  generateBasicInfo(repo, context) {
    const focus = this.describeFocus(repo, context);
    return {
      title: `关于 ${repo.name}`,
      description: repo.description || '该项目暂无详细描述',
      purpose: context.query
        ? `基于你的需求“${context.query}”，这个项目更像是在解决“${focus}”这类问题。`
        : `这个项目主要聚焦在“${focus}”这类问题。`,
    };
  }

  generateMatchSummary(repo, context) {
    const checks = this.buildChecks(repo, context);
    const actionable = checks.filter(c => c.status !== 'info');
    const matched = actionable.filter(c => c.status === 'match').length;
    const partial = actionable.filter(c => c.status === 'partial').length;
    const percent = actionable.length === 0
      ? 0
      : Math.round(((matched + partial * 0.5) / actionable.length) * 100);

    let label = '信息不足';
    if (percent >= 80) label = '高度匹配';
    else if (percent >= 50) label = '部分匹配';
    else if (actionable.length > 0) label = '匹配度偏低';

    return `当前项目和你的需求匹配度约为 ${percent}%（${label}）。下面的判断都来自这个仓库的真实字段，而不是通用模板。`;
  }

  generateMatchDetails(repo, score, context) {
    const checks = this.buildChecks(repo, context);
    if (checks.length === 0) {
      return '<p>这次搜索没有提取到明确的筛选条件，所以这里只展示仓库本身的实际情况。</p>';
    }

    return `
      <div class="explanation-list">
        ${checks.map(check => `
          <div class="explanation-item">
            <strong>${check.title}</strong>
            <p>${check.detail}</p>
          </div>
        `).join('')}
      </div>
    `;
  }

  generateScoreExplanation(repo, score, context) {
    const lines = [];
    const dimensions = score.dimensions || {};
    const breakdown = score.breakdown || {};

    lines.push(
      `<p>综合分是 <strong>${score.total.toFixed(1)}/10</strong>。这个分数主要由仓库的活跃度、许可证、社区体量和与你需求的贴合度共同决定。</p>`
    );
    if (context.confidence != null || breakdown.baseTotal != null) {
      const parts = [];
      if (context.confidence != null) parts.push(`本次需求解析置信度约 ${Math.round(context.confidence * 100)}%`);
      if (context.searchStrategy) parts.push(`搜索策略为“${this.describeSearchStrategy(context.searchStrategy)}”`);
      if (breakdown.baseTotal != null) parts.push(`基础评分 ${breakdown.baseTotal.toFixed(1)}`);
      if ((breakdown.synergyBonus || 0) > 0) parts.push(`协同加分 ${breakdown.synergyBonus.toFixed(2)}`);
      if ((breakdown.preferenceBonus || 0) > 0) parts.push(`偏好加分 ${breakdown.preferenceBonus.toFixed(2)}`);
      if ((breakdown.penalty || 0) > 0) parts.push(`过滤扣分 ${breakdown.penalty.toFixed(2)}`);
      if (parts.length > 0) {
        lines.push(`<p><strong>这次推荐是怎么算出来的：</strong>${parts.join('，')}。</p>`);
      }
    }

    const highlights = [
      {
        ok: (dimensions.startupFit || 0) >= 7,
        text: `需求贴合度高：仓库描述和名称与“${context.query || '当前搜索'}”有明显重合。`,
      },
      {
        ok: (dimensions.updateFrequency || 0) >= 7,
        text: `维护节奏不错：最近一次更新是 ${this.formatRelativeDate(repo.pushed_at)}。`,
      },
      {
        ok: (dimensions.license || 0) >= 8,
        text: `许可证较友好：当前是 ${repo.license?.spdx_id || '未声明许可证'}。`,
      },
      {
        ok: (dimensions.vibeFriendly || 0) >= 7,
        text: `开发体验较好：主语言是 ${repo.language || '未知'}，属于当前较常见的技术栈。`,
      },
    ].filter(item => item.ok);

    const weakPoints = [
      {
        bad: (dimensions.updateFrequency || 0) <= 3,
        text: `更新偏慢：最近一次更新距今 ${this.formatRelativeDate(repo.pushed_at)}。`,
      },
      {
        bad: (dimensions.license || 0) <= 4,
        text: `许可证需要谨慎：当前是 ${repo.license?.spdx_id || '未声明许可证'}。`,
      },
      {
        bad: (dimensions.startupFit || 0) <= 4 && !!context.query,
        text: `需求贴合度一般：从仓库描述里没有看到很多和“${context.query}”直接对应的信号。`,
      },
      {
        bad: repo.stargazers_count < 100,
        text: `项目还比较早期：目前 Stars 只有 ${this.formatNumber(repo.stargazers_count || 0)}。`,
      },
    ].filter(item => item.bad);

    if (highlights.length > 0) {
      lines.push(`<p><strong>拉高分数的原因：</strong></p><ul>${highlights.map(item => `<li>${item.text}</li>`).join('')}</ul>`);
    }

    if (weakPoints.length > 0) {
      lines.push(`<p><strong>拉低分数的原因：</strong></p><ul>${weakPoints.map(item => `<li>${item.text}</li>`).join('')}</ul>`);
    }

    return lines.join('');
  }

  generateRiskExplanation(risks) {
    if (!risks || risks.length === 0) {
      return '<p>目前没有识别到明显高风险项，至少从许可证、停更、归档这些基础规则看是相对安全的。</p>';
    }

    return `
      <div class="explanation-list">
        ${risks.map(risk => `
          <div class="explanation-item">
            <strong>${risk.icon} ${risk.type}风险 (${risk.severityInfo.label})</strong>
            <p>${risk.message}</p>
            <p>建议：${risk.suggestion}</p>
          </div>
        `).join('')}
      </div>
    `;
  }

  generateUsageAdvice(repo, score, risks) {
    const severeCount = risks.filter(r => (r.severityInfo?.priority || 0) >= 3).length;

    if (score.total >= 8 && severeCount === 0) {
      return `更适合直接进入生产验证阶段。这个仓库现在的语言是 ${repo.language || '未知'}，许可证是 ${repo.license?.spdx_id || '未声明'}，基础条件比较稳。`;
    }
    if (score.total >= 6) {
      return '更适合先做 POC 或小范围试点。功能方向大致对，但还建议你先验证部署复杂度、依赖链和真实使用体验。';
    }
    if (score.total >= 4) {
      return '更适合做备选方案或参考样本，不建议直接当成主方案投入。';
    }
    return '更像是了解市场和技术路线时的参考项，不建议直接纳入你的核心方案。';
  }

  generateCompatibilityNote(repo, tags, context) {
    const scenarios = (tags.scenario || []).join('、');
    const language = repo.language || '未知';
    const parts = [];

    parts.push(`主语言是 ${language}`);
    if (scenarios) parts.push(`当前标签更偏向 ${scenarios}`);
    if (context.contributorCount != null) parts.push(`维护者约 ${context.contributorCount} 人`);
    if ((context.userTags?.domains || []).length > 0) parts.push(`你的需求更偏向 ${(context.userTags.domains || []).join('、')}`);

    return `从组合角度看，这个项目的关键信号是：${parts.join('，')}。如果它正好落在你想补的那一层能力上，就适合入栈；否则更适合当备选。`;
  }

  generateSummary(repo, score, context, risks) {
    const riskLevel = risks.length === 0 ? '风险较低' : `有 ${risks.length} 个风险点`;
    return `${repo.full_name} 当前评分 ${score.total.toFixed(1)}/10，主语言 ${repo.language || '未知'}，许可证 ${repo.license?.spdx_id || '未声明'}，最近更新 ${this.formatRelativeDate(repo.pushed_at)}，${riskLevel}。`;
  }

  buildChecks(repo, context) {
    const checks = [];

    if (context.languages.length > 0) {
      const expected = context.languages[0];
      const actual = repo.language || '未知';
      checks.push({
        status: actual.toLowerCase() === expected.toLowerCase() ? 'match' : 'mismatch',
        title: '编程语言',
        detail: `你想找 ${expected} 项目，当前仓库主语言是 ${actual}。`,
      });
    }

    if (context.license.preferred) {
      const actual = repo.license?.spdx_id || '无许可证';
      const match = actual.toLowerCase() === context.license.preferred.toLowerCase();
      checks.push({
        status: match ? 'match' : 'mismatch',
        title: '许可证',
        detail: `你偏好 ${context.license.preferred}，当前仓库是 ${actual}。`,
      });
    } else if (context.license.isPermissive) {
      const actual = repo.license?.spdx_id || '无许可证';
      const permissive = ['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', 'Unlicense'].includes(actual);
      checks.push({
        status: permissive ? 'match' : 'mismatch',
        title: '商用友好度',
        detail: `你要商用友好协议，当前仓库许可证是 ${actual}。`,
      });
    }

    if (context.minStars > 0) {
      const ok = (repo.stargazers_count || 0) >= context.minStars;
      checks.push({
        status: ok ? 'match' : 'mismatch',
        title: '项目热度',
        detail: `你希望至少有 ${this.formatNumber(context.minStars)} Stars，当前仓库是 ${this.formatNumber(repo.stargazers_count || 0)}。`,
      });
    }

    if (context.qualities.some(q => q.filter === 'activelyMaintained')) {
      let status = 'mismatch';
      if (context.pushedDays <= 30) status = 'match';
      else if (context.pushedDays <= 90) status = 'partial';
      checks.push({
        status,
        title: '活跃维护',
        detail: `当前仓库最近一次更新是 ${this.formatRelativeDate(repo.pushed_at)}。`,
      });
    }

    if (context.scenarios.length > 0) {
      const searchText = `${repo.name} ${repo.description || ''} ${(repo.topics || []).join(' ')}`.toLowerCase();
      const matchedTerms = context.scenarios.flatMap(s => s.searchTerms).filter(term => searchText.includes(term.toLowerCase()));
      const status = matchedTerms.length >= 2 ? 'match' : matchedTerms.length === 1 ? 'partial' : 'info';
      checks.push({
        status,
        title: '领域匹配',
        detail: matchedTerms.length > 0
          ? `仓库描述里匹配到了这些关键词：${matchedTerms.slice(0, 4).join('、')}。`
          : '仓库描述里没有直接命中你的领域关键词，需要你再看功能细节。',
      });
    }

    if (checks.length === 0) {
      checks.push({
        status: 'info',
        title: '仓库概况',
        detail: `当前仓库有 ${this.formatNumber(repo.stargazers_count || 0)} Stars，主语言 ${repo.language || '未知'}，许可证 ${repo.license?.spdx_id || '未声明'}。`,
      });
    }

    return checks;
  }

  describeFocus(repo, context) {
    if (context.scenarios.length > 0) {
      return context.scenarios.map(s => s.label).join('、');
    }

    const text = `${repo.name} ${repo.description || ''} ${(repo.topics || []).join(' ')}`.toLowerCase();
    if (text.includes('rag') || text.includes('retrieval')) return 'RAG / 知识检索';
    if (text.includes('admin') || text.includes('dashboard')) return '后台管理';
    if (text.includes('chat') || text.includes('llm')) return 'AI 对话';
    if (text.includes('auth')) return '认证授权';
    if (text.includes('workflow')) return '工作流';
    return '通用开发能力';
  }

  describeSearchStrategy(strategy) {
    const labels = {
      raw: '原始查询',
      scenario_mapped: '场景映射',
      normalized_fallback: '清洗回退',
      raw_fallback: '异常回退',
    };
    return labels[strategy] || strategy;
  }

  daysSince(dateStr) {
    if (!dateStr) return Number.POSITIVE_INFINITY;
    return Math.floor((Date.now() - new Date(dateStr)) / 86400000);
  }

  formatRelativeDate(dateStr) {
    if (!dateStr) return '未知';
    const days = this.daysSince(dateStr);
    if (days <= 0) return '今天';
    if (days < 30) return `${days} 天前`;
    if (days < 365) return `${Math.floor(days / 30)} 个月前`;
    return `${Math.floor(days / 365)} 年前`;
  }

  formatNumber(n) {
    if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
    if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
    return String(n);
  }
}

window.UserFriendlyExplainer = UserFriendlyExplainer;
