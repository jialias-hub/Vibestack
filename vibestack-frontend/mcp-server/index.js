#!/usr/bin/env node

/**
 * GitHub Insight — MCP Server
 *
 * 技术选型决策工具，通过 MCP 协议为 AI 代理提供 GitHub 项目搜索、评分、风险分析能力。
 *
 * Tools:
 *   - search_github_repos: 搜索并评分 GitHub 项目
 *   - analyze_repo: 深度分析单个项目
 *   - compare_repos: 对比多个项目
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { loadLocalEnv } from './lib/env.js';

import * as GitHubAPI from './lib/github-api.js';
import * as Scoring from './lib/scoring.js';
import * as Tags from './lib/tags.js';
import * as Risk from './lib/risk.js';
import { enhanceQuery } from './lib/query.js';
import { assistRepositoryRerank } from './lib/llm-service.js';
import { parseNaturalLanguageQueryWithLLM } from './lib/nlp-service.js';

loadLocalEnv();

// ── Helper: 格式化数字 ──
function fmtNum(n) {
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
  if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
  return String(n);
}

function fmtDays(dateStr) {
  if (!dateStr) return '—';
  const days = Math.floor((Date.now() - new Date(dateStr)) / 86400000);
  if (days === 0) return '今天';
  if (days < 30) return `${days} 天前`;
  if (days < 365) return `${Math.floor(days / 30)} 个月前`;
  return `${Math.floor(days / 365)} 年前`;
}

// ── Helper: 生成项目摘要 Markdown ──
function repoSummaryMd(repo, score, tags, risks) {
  const level = Scoring.getScoreLevel(score.total);
  const riskLevel = Risk.getRiskLevel(risks);
  const commercial = Risk.getCommercialAdvice(repo, risks);
  const allTags = [...tags.language, ...tags.scenario, ...tags.usage, ...tags.quality];

  let md = `### ${repo.full_name} — ${level.emoji} ${score.total}/10 (${level.level})\n\n`;
  md += `> ${repo.description || '暂无描述'}\n\n`;
  md += `| 指标 | 值 |\n|------|----|\n`;
  md += `| ⭐ Stars | ${fmtNum(repo.stargazers_count)} |\n`;
  md += `| 🍴 Forks | ${fmtNum(repo.forks_count)} |\n`;
  md += `| 📅 最近更新 | ${fmtDays(repo.pushed_at)} |\n`;
  md += `| 🔤 语言 | ${repo.language || '—'} |\n`;
  md += `| 📜 许可证 | ${repo.license?.spdx_id || '无'} |\n`;
  md += `| 🏷️ 标签 | ${allTags.join(', ') || '—'} |\n`;
  md += `| ⚠️ 风险等级 | ${riskLevel} |\n`;
  md += `| 💼 商用 | ${commercial.text} |\n`;
  md += `| 🔗 链接 | ${repo.html_url} |\n\n`;

  // 评分维度详情（完整评分时）
  if (!score.isQuick && score.dimensions) {
    md += `**评分详情：**\n`;
    for (const [key, dim] of Object.entries(Scoring.DIMENSIONS)) {
      const val = score.dimensions[key];
      if (val !== undefined) {
        md += `- ${dim.icon} ${dim.label}: ${val.toFixed(1)}/10 (权重 ${(dim.weight * 100)}%)\n`;
      }
    }
    md += '\n';
  }

  // 风险详情
  if (risks.length > 0) {
    md += `**风险提示：**\n`;
    for (const r of risks) {
      md += `- ⚠️ [${r.label}] ${r.message} — 💡 ${r.suggestion}\n`;
    }
    md += '\n';
  }

  return md;
}

// ── Helper: 决策建议 ──
function decisionAdvice(score, risks) {
  const total = score.total;
  let advice;
  if (total >= 8) advice = '🏭 **推荐用于生产环境**。该项目质量优秀，活跃度高。建议关注其发布日志和迁移指南。';
  else if (total >= 6) advice = '🧪 **推荐 POC/试用**。整体表现良好，建议先在非核心场景试用，验证后逐步推广。';
  else if (total >= 4) advice = '📖 **可作为学习参考**。生产使用需谨慎评估风险。';
  else advice = '⚡ **仅供了解**。存在较多风险因素，不建议在重要项目中使用。';

  const highRisks = risks.filter(r => r.priority >= 3);
  if (highRisks.length > 0) {
    advice += ` ⚠️ 注意：存在 ${highRisks.length} 个高风险项。`;
  }
  return advice;
}

// ══════════════════════════════════════════════
// MCP Server 定义
// ══════════════════════════════════════════════

const server = new McpServer({
  name: 'vibestack',
  version: '1.0.0',
  description: 'VibeStack — AI 创业者的开源技术栈智能猎手。搜索、评分、组合 GitHub 开源项目，生成完整开发方案。',
});

// ── Tool 1: search_github_repos ──
server.tool(
  'search_github_repos',
  '搜索 GitHub 项目并按多维度评分排序。支持中英文查询（如"AI RAG 框架"、"后台管理"、"react"）。返回 Top N 推荐，含评分、标签、风险和决策建议。',
  {
    query: z.string().describe('搜索关键词（支持中英文，如 "AI RAG 框架"、"react ui library"）'),
    limit: z.number().optional().describe('返回结果数量（1-15），默认 5'),
  },
  async ({ query, limit }) => {
    limit = Math.min(15, Math.max(1, limit || 5));
    try {
      const parsed = await parseNaturalLanguageQueryWithLLM(query, { enableLLM: true });
      const candidates = [
        ...(parsed.searchCandidates || []),
        enhanceQuery(query),
      ].filter(Boolean).filter((item, index, arr) => arr.indexOf(item) === index).slice(0, 5);
      const repos = await searchReposWithFallback(candidates, limit);

      if (repos.length === 0) {
        return { content: [{ type: 'text', text: `未找到"${query}"相关的 GitHub 项目。试试其他关键词。` }] };
      }

      // 为搜索结果计算快速评分
      let items = repos.map(repo => {
        const score = Scoring.quickScore(repo);
        const tags = Tags.getAllTags(repo, score);
        const risks = Risk.assessRisks(repo);
        return { repo, score, tags, risks };
      });

      // 按评分排序
      items.sort((a, b) => b.score.total - a.score.total);

      // 对 Top 3 做完整评分
      for (let i = 0; i < Math.min(3, items.length); i++) {
        try {
          const [owner, name] = items[i].repo.full_name.split('/');
          const fullInfo = await GitHubAPI.getFullRepoInfo(owner, name);
          items[i].score = Scoring.calculateScore(fullInfo);
          items[i].tags = Tags.getAllTags(items[i].repo, items[i].score);
          items[i].risks = Risk.assessRisks(items[i].repo, fullInfo);
        } catch { /* 降级为快速评分 */ }
      }

      const llmAdjustments = await assistRepositoryRerank({
        rawQuery: query,
        parsedQuery: parsed,
        repos: items,
      });
      if (llmAdjustments) {
        items = applyLLMRerank(items, llmAdjustments);
      }

      // 重新排序
      items.sort((a, b) => b.score.total - a.score.total);

      // 生成 Markdown 输出
      let md = `# 🔮 GitHub Insight — "${query}" 搜索结果\n\n`;
      md += `共找到 ${items.length} 个推荐项目（按综合评分排序，前 3 名已深度分析）：\n\n`;
      if (parsed?.llm?.used) {
        md += `> 已启用 LLM 辅助解析：${parsed.llm.notes || '用于补充自然语言理解和搜索候选生成。'}\n\n`;
      }

      if (candidates.length > 1) {
        md += `> 搜索回退候选：${candidates.join(' → ')}\n\n`;
      }

      items.forEach((item, i) => {
        md += `---\n\n## #${i + 1}\n\n`;
        md += repoSummaryMd(item.repo, item.score, item.tags, item.risks);
      });

      // 总结建议
      md += `---\n\n## 🎯 决策建议\n\n`;
      if (items.length > 0) {
        const best = items[0];
        md += `**首选推荐：${best.repo.full_name}**\n\n`;
        md += decisionAdvice(best.score, best.risks) + '\n';
      }

      return { content: [{ type: 'text', text: md }] };
    } catch (err) {
      return { content: [{ type: 'text', text: `搜索失败: ${err.message}` }], isError: true };
    }
  }
);

async function searchReposWithFallback(candidates, limit) {
  const merged = [];
  const seen = new Set();

  for (const candidate of candidates) {
    try {
      const result = await GitHubAPI.searchRepos(candidate, { perPage: limit });
      const items = result?.items || [];
      for (const item of items) {
        if (!item?.full_name || seen.has(item.full_name)) continue;
        seen.add(item.full_name);
        merged.push(item);
        if (merged.length >= limit) return merged;
      }
    } catch (err) {
      console.warn('searchReposWithFallback candidate failed:', candidate, err?.message || err);
    }
  }

  return merged;
}

function applyLLMRerank(items, adjustments) {
  const byRepo = new Map(adjustments.map(item => [item.full_name, item]));

  return items.map(item => {
    const adjustment = byRepo.get(item.repo?.full_name);
    if (!adjustment) return item;

    const nextTotal = Math.max(0, Math.min(10, Math.round(((item.score?.total || 0) + adjustment.boost) * 10) / 10));
    return {
      ...item,
      score: {
        ...item.score,
        total: nextTotal,
        llmBoost: adjustment.boost,
        llmReason: adjustment.reason,
      },
    };
  });
}

// ── Tool 2: analyze_repo ──
server.tool(
  'analyze_repo',
  '深度分析单个 GitHub 项目。提供 8 维度评分、标签分类、风险识别、商用可行性和决策建议。',
  {
    repo: z.string().describe('GitHub 仓库全名（格式: owner/repo，如 "langchain-ai/langchain"）'),
  },
  async ({ repo }) => {
    try {
      const [owner, name] = repo.split('/');
      if (!owner || !name) {
        return { content: [{ type: 'text', text: '参数格式错误。请使用 owner/repo 格式，如 "langchain-ai/langchain"。' }], isError: true };
      }

      const fullInfo = await GitHubAPI.getFullRepoInfo(owner, name);
      const score = Scoring.calculateScore(fullInfo);
      const tags = Tags.getAllTags(fullInfo.details, score);
      const risks = Risk.assessRisks(fullInfo.details, fullInfo);
      const level = Scoring.getScoreLevel(score.total);

      let md = `# 🔮 GitHub Insight — ${repo} 深度分析\n\n`;
      md += repoSummaryMd(fullInfo.details, score, tags, risks);

      md += `## 🎯 决策建议\n\n`;
      md += decisionAdvice(score, risks) + '\n';

      return { content: [{ type: 'text', text: md }] };
    } catch (err) {
      return { content: [{ type: 'text', text: `分析失败: ${err.message}` }], isError: true };
    }
  }
);

// ── Tool 3: compare_repos ──
server.tool(
  'compare_repos',
  '对比多个 GitHub 项目。对比各维度评分、许可证、风险等级和商用可行性，给出最佳选择建议。',
  {
    repos: z.array(z.string()).min(2).max(4).describe('GitHub 仓库全名数组（2-4个），格式: ["owner/repo", "owner/repo"]'),
  },
  async ({ repos }) => {
    try {
      const results = [];

      for (const repoName of repos) {
        const [owner, name] = repoName.split('/');
        const fullInfo = await GitHubAPI.getFullRepoInfo(owner, name);
        const score = Scoring.calculateScore(fullInfo);
        const tags = Tags.getAllTags(fullInfo.details, score);
        const risks = Risk.assessRisks(fullInfo.details, fullInfo);
        results.push({ repo: fullInfo.details, score, tags, risks });
      }

      let md = `# 🔮 GitHub Insight — 项目对比\n\n`;

      // 对比表格
      const header = ['维度', ...results.map(r => r.repo.name)];
      md += `| ${header.join(' | ')} |\n`;
      md += `| ${header.map(() => '---').join(' | ')} |\n`;

      // 综合评分
      md += `| 🎯 **综合评分** | ${results.map(r => {
        const l = Scoring.getScoreLevel(r.score.total);
        return `**${r.score.total}** ${l.emoji}`;
      }).join(' | ')} |\n`;

      // 各维度
      for (const [key, dim] of Object.entries(Scoring.DIMENSIONS)) {
        md += `| ${dim.icon} ${dim.label} | ${results.map(r =>
          (r.score.dimensions[key] ?? 0).toFixed(1)
        ).join(' | ')} |\n`;
      }

      // License
      md += `| 📜 License | ${results.map(r => r.repo.license?.spdx_id || '无').join(' | ')} |\n`;

      // 风险
      md += `| ⚠️ 风险等级 | ${results.map(r => Risk.getRiskLevel(r.risks)).join(' | ')} |\n`;

      // 商用
      md += `| 💼 商用 | ${results.map(r => {
        const c = Risk.getCommercialAdvice(r.repo, r.risks);
        return c.ok ? '✅ 可商用' : '❌ 不可商用';
      }).join(' | ')} |\n`;

      md += '\n';

      // 推荐
      results.sort((a, b) => b.score.total - a.score.total);
      const best = results[0];
      md += `## 🎯 推荐\n\n`;
      md += `**最佳选择：${best.repo.full_name}** (${best.score.total}/10)\n\n`;
      md += decisionAdvice(best.score, best.risks) + '\n';

      return { content: [{ type: 'text', text: md }] };
    } catch (err) {
      return { content: [{ type: 'text', text: `对比失败: ${err.message}` }], isError: true };
    }
  }
);

// ── 启动 ──
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch(console.error);
