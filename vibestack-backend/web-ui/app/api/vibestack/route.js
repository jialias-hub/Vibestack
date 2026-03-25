import { NextResponse } from 'next/server';

const DEFAULT_BASE_URL = process.env.OPENCLAW_BASE_URL || 'http://127.0.0.1:3000';
const REQUEST_TIMEOUT_MS = 20000;
const ENABLE_LLM = process.env.VIBESTACK_ENABLE_LLM !== 'false';

export async function POST(request) {
  try {
    const { requirement } = await request.json();

    if (!requirement) {
      return NextResponse.json({ error: '需求描述不能为空' }, { status: 400 });
    }

    const recommendPayload = await postJsonWithTimeout(
      `${DEFAULT_BASE_URL}/api/recommend`,
      {
        query: requirement,
        limit: 10,
        enableLLM: ENABLE_LLM,
        uiFilters: {},
      },
    );

    if (recommendPayload?.contentSafetyViolation) {
      return NextResponse.json({
        error: recommendPayload.violationReason || '请求触发内容安全校验',
      }, { status: 400 });
    }

    if (recommendPayload?.error) {
      return NextResponse.json(
        { error: recommendPayload.error || '统一推荐接口调用失败' },
        { status: 500 },
      );
    }

    return NextResponse.json(normalizeRecommendation(requirement, recommendPayload));
  } catch (error) {
    console.error('WebUI API 错误:', error);
    return NextResponse.json(
      { error: '服务器内部错误', details: error.message },
      { status: 500 },
    );
  }
}

async function postJsonWithTimeout(url, payload) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data?.error || `请求失败: ${response.status}`);
    }
    return data;
  } finally {
    clearTimeout(timeout);
  }
}

function normalizeRecommendation(requirement, payload = {}) {
  const repos = Array.isArray(payload.repos) ? payload.repos : [];
  const projects = repos.slice(0, 6).map(item => normalizeProject(item));
  const standardStack = payload?.composition?.stackVariants?.standard || {};
  const prompt =
    payload?.prompts?.standard?.vibeCodingPrompt?.content ||
    payload?.prompts?.standard?.prompt ||
    payload?.prompts?.lean?.vibeCodingPrompt?.content ||
    payload?.prompts?.lean?.prompt ||
    '';

  return {
    success: true,
    requirement,
    projects,
    techStack: formatStackSummary(standardStack),
    vibePrompt: prompt,
    deploymentSteps: [
      '1. 选择推荐主栈并确认语言与协议',
      '2. 按 Prompt 在 Vibe Coding 中生成项目骨架',
      '3. 补齐环境变量、依赖与部署配置',
      '4. 本地验证后进入迭代开发',
    ],
    rawRecommendation: payload,
  };
}

function normalizeProject(item = {}) {
  const repo = item.repo || {};
  const risks = Array.isArray(item.risks) && item.risks.length > 0
    ? item.risks.map(risk => risk.label || risk.message || risk.title).filter(Boolean).join('；')
    : '无';

  return {
    name: repo.full_name || repo.name || '未知项目',
    url: repo.html_url || '#',
    description: repo.description || '',
    stars: Number(repo.stargazers_count || 0),
    language: repo.language || 'Unknown',
    license: repo.license?.spdx_id || '未声明',
    totalScore: Number(item.score?.total || 0).toFixed(1),
    risks,
  };
}

function formatStackSummary(stack = {}) {
  const lines = Object.entries(stack)
    .map(([category, item]) => {
      const repo = item?.repo || {};
      const label = repo.full_name || repo.name;
      if (!label) return null;
      return `${category}: ${label}${repo.language ? ` (${repo.language})` : ''}`;
    })
    .filter(Boolean);

  return lines.length > 0 ? lines.join('\n') : '暂无可用技术栈组合';
}
