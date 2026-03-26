require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');

// 引入 VibeStack 插件
const githubSearchTool = require('./plugins/github_search');
const projectEvaluatorTool = require('./plugins/project_evaluator');
const stackComposerTool = require('./plugins/stack_composer');
const algorithmProvider = require('./lib/providers/vibestack-algorithm-provider');
const candidateStore = require('./lib/candidate-store');
const { runEntrepreneurStackWorkflow } = require('./lib/workflow/entrepreneur-stack-workflow');

const app = express();
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  return next();
});
app.use(bodyParser.json());

// health check
app.get('/health', (req, res) => {
  res.json({ ok: true, service: 'vibestack-api' });
});

app.get('/api/llm-config', async (req, res) => {
  try {
    const runtime = await algorithmProvider.getRuntimeInfo();
    return res.json({
      ok: true,
      ...runtime,
    });
  } catch (err) {
    console.error('llm-config api error:', err);
    return res.status(500).json({ ok: false, error: String(err?.message || err) });
  }
});

app.post('/api/recommend', async (req, res) => {
  try {
    const body = req.body || {};
    const query = String(body.query || '').trim();

    if (!query) {
      return res.status(400).json({ error: 'query is required' });
    }

    const result = await algorithmProvider.recommendProjects(query, {
      limit: body.limit,
      enableLLM: body.enableLLM !== false,
      uiFilters: body.uiFilters || {},
      entrepreneurProfile: body.entrepreneurProfile || {},
      enableLLMRerank: body.enableLLMRerank === true,
      searchMode: body.searchMode || 'stack',
    });

    return res.json(result);
  } catch (err) {
    console.error('recommend api error:', err);
    return res.status(500).json({ error: String(err?.message || err) });
  }
});

app.post('/api/refine-query', async (req, res) => {
  try {
    const body = req.body || {};
    const query = String(body.query || '').trim();

    if (!query) {
      return res.status(400).json({ error: 'query is required' });
    }

    const result = await algorithmProvider.refineRequirement(query, {
      enableLLM: body.enableLLM !== false,
      uiFilters: body.uiFilters || {},
      entrepreneurProfile: body.entrepreneurProfile || {},
    });

    return res.json(result);
  } catch (err) {
    console.error('refine-query api error:', err);
    return res.status(500).json({ error: String(err?.message || err) });
  }
});

app.post('/api/v2/entrepreneur-stack', async (req, res) => {
  try {
    const {
      requirement,
      enableLLM = true,
      uiFilters = {},
      entrepreneurProfile = {},
      clarificationAnswers = {},
      continueWhenClarificationNeeded = false,
      limit = 12,
      searchMode = 'stack',
    } = req.body || {};

    if (!requirement) {
      return res.status(400).json({ error: 'requirement is required' });
    }

    const result = await runEntrepreneurStackWorkflow({
      requirement,
      enableLLM,
      uiFilters,
      entrepreneurProfile,
      clarificationAnswers,
      continueWhenClarificationNeeded,
      limit,
      searchMode,
    });

    return res.json(result);
  } catch (err) {
    console.error('entrepreneur-stack api error:', err);
    return res.status(500).json({ error: String(err?.message || err) });
  }
});

app.post('/api/prompt', async (req, res) => {
  try {
    const body = req.body || {};
    const startupIdea = String(body.startupIdea || '').trim();

    if (!startupIdea) {
      return res.status(400).json({ error: 'startupIdea is required' });
    }

    const result = await algorithmProvider.generatePrompt({
      startupIdea,
      variantName: body.variantName || 'standard',
      stack: body.stack || {},
      parsedQuery: body.parsedQuery || {},
      options: {
        enableLLM: body.enableLLM !== false,
        avoidPaidDependencies: body.avoidPaidDependencies,
        maxComplexity: body.maxComplexity,
      },
    });

    return res.json(result);
  } catch (err) {
    console.error('prompt api error:', err);
    return res.status(500).json({ error: String(err?.message || err) });
  }
});

app.post('/api/repo', async (req, res) => {
  try {
    const body = req.body || {};
    const fullName = String(body.fullName || '').trim();

    if (!fullName || !fullName.includes('/')) {
      return res.status(400).json({ error: 'fullName is required, format owner/repo' });
    }

    const result = await algorithmProvider.getRepoBundle({
      fullName,
      startupIdea: String(body.startupIdea || '').trim(),
      parsedQuery: body.parsedQuery || null,
    });

    return res.json(result);
  } catch (err) {
    console.error('repo api error:', err);
    return res.status(500).json({ error: String(err?.message || err) });
  }
});

app.post('/api/repo-analyze', async (req, res) => {
  try {
    const body = req.body || {};
    const result = await algorithmProvider.analyzeRepoInput({
      repoUrl: String(body.repoUrl || '').trim(),
      fullName: String(body.fullName || '').trim(),
      startupIdea: String(body.startupIdea || '').trim(),
      parsedQuery: body.parsedQuery || null,
    });

    return res.json(result);
  } catch (err) {
    console.error('repo-analyze api error:', err);
    return res.status(500).json({ error: String(err?.message || err) });
  }
});

app.get('/api/candidates', (req, res) => {
  try {
    return res.json({
      ok: true,
      candidates: candidateStore.listCandidates(),
      events: candidateStore.listEvents(120),
    });
  } catch (err) {
    console.error('candidates list error:', err);
    return res.status(500).json({ ok: false, error: String(err?.message || err) });
  }
});

app.post('/api/candidates', (req, res) => {
  try {
    const item = candidateStore.addCandidate(req.body || {});
    return res.json({ ok: true, item });
  } catch (err) {
    console.error('candidate add error:', err);
    return res.status(400).json({ ok: false, error: String(err?.message || err) });
  }
});

app.patch('/api/candidates/:encodedFullName', (req, res) => {
  try {
    const fullName = decodeURIComponent(req.params.encodedFullName || '');
    const item = candidateStore.updateCandidate(fullName, req.body || {});
    return res.json({ ok: true, item });
  } catch (err) {
    console.error('candidate patch error:', err);
    return res.status(400).json({ ok: false, error: String(err?.message || err) });
  }
});

app.delete('/api/candidates/:encodedFullName', (req, res) => {
  try {
    const fullName = decodeURIComponent(req.params.encodedFullName || '');
    const removed = candidateStore.removeCandidate(fullName);
    return res.json({ ok: true, removed });
  } catch (err) {
    console.error('candidate delete error:', err);
    return res.status(400).json({ ok: false, error: String(err?.message || err) });
  }
});

// 直连 API：便于 Web/UI 或外部系统调用
app.post('/api/v1/vibestack', async (req, res) => {
  try {
    const {
      requirement,
      searchMode = 'feature',
      enableLLM = true,
      uiFilters = {},
      entrepreneurProfile = {},
    } = req.body || {};

    if (!requirement) {
      return res.status(400).json({ error: 'requirement is required' });
    }

    const semanticResult = await runSemanticRecommendation(requirement, {
      limit: 12,
      enableLLM,
      uiFilters,
      entrepreneurProfile,
      searchMode,
    });

    if (semanticResult?.contentSafetyViolation) {
      return res.status(400).json({ error: semanticResult.violationReason || '请求触发内容安全校验' });
    }

    return res.json(buildLegacyPipelinePayload(requirement, semanticResult));
  } catch (err) {
    console.error('vibestack api error:', err);
    return res.status(500).json({ error: String(err?.message || err) });
  }
});

// MCP 风格的 tool-exec 端点
app.post('/api/v1/tool-exec', async (req, res) => {
  const { tool, params } = req.body || {};

  if (!tool) {
    return res.status(400).json({ error: 'missing tool field' });
  }

  try {
    if (tool === 'github_search') {
      const {
        query,
        min_stars,
        days_active,
        minStars,
        daysActive,
        licenses,
      } = params || {};

      const result = await githubSearchTool.execute(
        query,
        min_stars ?? minStars ?? 300,
        days_active ?? daysActive ?? 30,
        licenses ?? ['mit', 'apache-2.0'],
      );

      return res.json(result);
    }

    if (tool === 'project_evaluator') {
      const { projects } = params || {};
      if (!Array.isArray(projects)) {
        return res.status(400).json({ error: 'projects must be an array' });
      }
      const result = await projectEvaluatorTool.execute(projects);
      return res.json({ success: true, projects: result });
    }

    if (tool === 'stack_composer') {
      const { projects, requirement } = params || {};
      if (!Array.isArray(projects)) {
        return res.status(400).json({ error: 'projects must be an array' });
      }
      const result = await stackComposerTool.execute(projects, requirement || '');
      return res.json({ success: true, ...result });
    }

    if (tool === 'vibestack_pipeline') {
      const {
        requirement,
        enableLLM = true,
        uiFilters = {},
        entrepreneurProfile = {},
        searchMode = 'feature',
      } = params || {};

      if (!requirement) {
        return res.status(400).json({ error: 'requirement is required' });
      }

      const semanticResult = await runSemanticRecommendation(requirement, {
        limit: 12,
        enableLLM,
        uiFilters,
        entrepreneurProfile,
        searchMode,
      });

      if (semanticResult?.contentSafetyViolation) {
        return res.status(400).json({ error: semanticResult.violationReason || '请求触发内容安全校验' });
      }

      return res.json(buildLegacyPipelinePayload(requirement, semanticResult));
    }

    if (tool === 'vibestack_workflow') {
      const {
        requirement,
        enableLLM = true,
        uiFilters = {},
        entrepreneurProfile = {},
        clarificationAnswers = {},
        continueWhenClarificationNeeded = false,
        limit = 12,
        searchMode = 'stack',
      } = params || {};

      if (!requirement) {
        return res.status(400).json({ error: 'requirement is required' });
      }

      const result = await runEntrepreneurStackWorkflow({
        requirement,
        enableLLM,
        uiFilters,
        entrepreneurProfile,
        clarificationAnswers,
        continueWhenClarificationNeeded,
        limit,
        searchMode,
      });

      return res.json(result);
    }

    return res.status(400).json({ error: `unsupported tool: ${tool}` });
  } catch (err) {
    console.error('tool-exec error:', err);
    res.status(500).json({ error: String(err?.message || err) });
  }
});

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '127.0.0.1';
app.listen(PORT, HOST, () => {
  console.log(`tool-exec server listening on http://${HOST}:${PORT}`);
});

async function runSemanticRecommendation(requirement, options = {}) {
  return legacyLLMBridge.recommendStack(requirement, {
    limit: options.limit || 12,
    enableLLM: options.enableLLM !== false,
    uiFilters: options.uiFilters || {},
    entrepreneurProfile: options.entrepreneurProfile || {},
    searchMode: options.searchMode || 'feature',
  });
}

function buildLegacyPipelinePayload(requirement, semanticResult = {}) {
  const repos = Array.isArray(semanticResult.repos) ? semanticResult.repos : [];
  const projects = repos.slice(0, 3).map(normalizeSemanticProject);
  const standardPrompt =
    semanticResult?.prompts?.standard?.vibeCodingPrompt?.content ||
    semanticResult?.prompts?.standard?.prompt ||
    semanticResult?.prompts?.lean?.vibeCodingPrompt?.content ||
    semanticResult?.prompts?.lean?.prompt ||
    '';
  const techStack =
    semanticResult?.composition?.summary ||
    formatSemanticTechStack(semanticResult?.composition?.stackVariants?.standard) ||
    '暂无可用技术栈组合';

  return {
    success: true,
    source: 'semantic_recommend',
    requirement,
    projects,
    techStack,
    vibePrompt: standardPrompt,
    deploymentSteps: [
      '1. 先确认知识库/问答/权限等核心能力是否齐全',
      '2. 选择最匹配的开源项目并验证部署方式',
      '3. 用推荐 Prompt 生成接入层与配置代码',
      '4. 联调搜索、权限、知识导入与回答链路',
    ],
    parsed: semanticResult.parsed || null,
    search: semanticResult.search || null,
    rawRecommendation: semanticResult,
  };
}

function normalizeSemanticProject(item = {}) {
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
    tags: item.tags || {},
  };
}

function formatSemanticTechStack(stack = {}) {
  const lines = Object.entries(stack || {})
    .map(([category, item]) => {
      const repo = item?.repo || {};
      const label = repo.full_name || repo.name;
      if (!label) return null;
      return `${category}: ${label}${repo.language ? ` (${repo.language})` : ''}`;
    })
    .filter(Boolean);

  return lines.length > 0 ? lines.join('\n') : '';
}
