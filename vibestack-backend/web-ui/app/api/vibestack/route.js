import { NextResponse } from 'next/server';

const DEFAULT_BASE_URL = process.env.OPENCLAW_BASE_URL || 'http://127.0.0.1:3000';
const REQUEST_TIMEOUT_MS = 20000;
const ENABLE_LLM = process.env.VIBESTACK_ENABLE_LLM !== 'false';
const V2_STACK_ENDPOINT = `${DEFAULT_BASE_URL}/api/v2/entrepreneur-stack`;

export async function POST(request) {
  try {
    const { requirement } = await request.json();

    if (!requirement) {
      return NextResponse.json({ error: '需求描述不能为空' }, { status: 400 });
    }

    const recommendPayload = await postJsonWithTimeout(
      V2_STACK_ENDPOINT,
      buildV2Payload({
        requirement,
        limit: 10,
      }),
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

function buildV2Payload({ requirement, limit = 10, uiFilters = {} }) {
  return {
    requirement,
    enableLLM: ENABLE_LLM,
    uiFilters,
    entrepreneurProfile: {},
    clarificationAnswers: {},
    continueWhenClarificationNeeded: true,
    limit,
    searchMode: 'stack',
  };
}

function normalizeRecommendation(requirement, payload = {}) {
  const modules = payload?.modules || {};
  const stackComposer = modules.stackComposer || {};
  const inputSemantic = modules.inputSemantic || {};
  const filterRankingRaw = modules.filterRanking?.rawRecommendation || {};
  const scoringRepos = modules.scoringEvaluator?.scoredRepos || [];
  const repos = Array.isArray(filterRankingRaw?.repos)
    ? filterRankingRaw.repos
    : scoringRepos;
  const projects = (Array.isArray(repos) ? repos : []).slice(0, 6).map(item => normalizeProject(item));
  const standardStack = stackComposer?.standard || stackComposer?.stackVariants?.standard || [];
  const prompt = resolveVibePrompt(payload);
  const nextGaps = formatNextGaps(stackComposer?.nextGaps);
  const semanticIntent = inputSemantic?.semanticFill?.overallIntent || {};
  const sceneExplanation = formatSceneExplanation({
    primaryScenario: semanticIntent?.primaryScenario || '',
    solutionShape: stackComposer?.compositionIntent?.solutionShape || semanticIntent?.solutionShape || '',
    integrationMode: stackComposer?.compositionIntent?.integrationMode || semanticIntent?.integrationMode || '',
  });

  return {
    success: true,
    requirement,
    projects,
    techStack: formatStackSummary(standardStack),
    vibePrompt: prompt,
    stackSummary: stackComposer?.summary || '',
    compositionIntent: stackComposer?.compositionIntent || {},
    nextGaps,
    sceneExplanation,
    semanticFill: inputSemantic?.semanticFill || null,
    clarification: {
      questions: inputSemantic?.clarification?.questions || [],
    },
    deploymentSteps: [
      '1. 选择推荐主栈并确认语言与协议',
      '2. 按 Prompt 在 Vibe Coding 中生成项目骨架',
      '3. 补齐环境变量、依赖与部署配置',
      '4. 本地验证后进入迭代开发',
    ],
    rawRecommendation: payload,
  };
}

function resolveVibePrompt(payload = {}) {
  return (
    payload?.prompts?.standard?.vibeCodingPrompt?.content ||
    payload?.prompts?.standard?.prompt ||
    payload?.prompts?.lean?.vibeCodingPrompt?.content ||
    payload?.prompts?.lean?.prompt ||
    payload?.rawRecommendation?.prompts?.standard?.vibeCodingPrompt?.content ||
    payload?.rawRecommendation?.prompts?.standard?.prompt ||
    payload?.rawRecommendation?.prompts?.lean?.vibeCodingPrompt?.content ||
    payload?.rawRecommendation?.prompts?.lean?.prompt ||
    ''
  );
}

function formatSceneExplanation(intent = {}) {
  const parts = [];
  if (intent.primaryScenario) {
    parts.push(`主场景：${intent.primaryScenario}`);
  }
  if (intent.solutionShape) {
    parts.push(`方案形态：${intent.solutionShape}`);
  }
  if (intent.integrationMode) {
    parts.push(`接入方式：${intent.integrationMode}`);
  }
  return parts.length > 0 ? parts.join('；') : '暂无场景解释';
}

function formatNextGaps(gaps = []) {
  if (!Array.isArray(gaps) || gaps.length === 0) {
    return '暂无下一步建议';
  }
  const lines = gaps.map((gap) => {
    const title = typeof gap === 'string' ? gap : gap?.title || gap?.id || '';
    const desc = typeof gap === 'object' && gap?.description ? gap.description : '';
    return [title, desc].filter(Boolean).join('：');
  }).filter(Boolean);
  return lines.length > 0 ? lines.join('\n') : '暂无下一步建议';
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
  const lines = Array.isArray(stack)
    ? stack
      .map(item => {
        const role = item?.role || 'component';
        const label = item?.fullName || item?.name || '';
        if (!label) return null;
        return `${role}: ${label}${item?.language ? ` (${item.language})` : ''}`;
      })
      .filter(Boolean)
    : Object.entries(stack)
      .map(([category, item]) => {
        const repo = item?.repo || {};
        const label = repo.full_name || repo.name;
        if (!label) return null;
        return `${category}: ${label}${repo.language ? ` (${repo.language})` : ''}`;
      })
      .filter(Boolean);

  return lines.length > 0 ? lines.join('\n') : '暂无可用技术栈组合';
}
