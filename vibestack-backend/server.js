require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');

// 引入 VibeStack 插件
const githubSearchTool = require('./plugins/github_search');
const projectEvaluatorTool = require('./plugins/project_evaluator');
const stackComposerTool = require('./plugins/stack_composer');
const legacyLLMBridge = require('./bridges/legacy-llm');
const candidateStore = require('./lib/candidate-store');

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
    const runtime = await legacyLLMBridge.getLLMRuntimeInfo();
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

    const result = await legacyLLMBridge.recommendStack(query, {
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

    const result = await legacyLLMBridge.refineSearchQuery(query, {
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

app.post('/api/prompt', async (req, res) => {
  try {
    const body = req.body || {};
    const startupIdea = String(body.startupIdea || '').trim();

    if (!startupIdea) {
      return res.status(400).json({ error: 'startupIdea is required' });
    }

    const result = await legacyLLMBridge.generateVibePrompt({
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

    const result = await legacyLLMBridge.getRepoBundle({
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
    const result = await legacyLLMBridge.analyzeRepoInput({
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
      minStars = 100,
      daysActive = 180,
      licenses = ['mit', 'apache-2.0'],
    } = req.body || {};

    if (!requirement) {
      return res.status(400).json({ error: 'requirement is required' });
    }

    const searchResult = await githubSearchTool.execute(
      requirement,
      minStars,
      daysActive,
      licenses,
    );

    if (!searchResult?.success) {
      return res.status(500).json({ error: searchResult?.error || 'search failed' });
    }

    const evaluated = await projectEvaluatorTool.execute(searchResult.projects || []);
    const composed = await stackComposerTool.execute(evaluated, requirement);

    return res.json({
      success: true,
      requirement,
      projects: evaluated.slice(0, 3),
      techStack: composed.techStack,
      vibePrompt: composed.vibePrompt,
      deploymentSteps: composed.deploymentSteps,
    });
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
        min_stars,
        days_active,
        minStars,
        daysActive,
        licenses,
      } = params || {};

      const searchResult = await githubSearchTool.execute(
        requirement,
        min_stars ?? minStars ?? 100,
        days_active ?? daysActive ?? 180,
        licenses ?? ['mit', 'apache-2.0'],
      );

      if (!searchResult?.success) {
        return res.status(500).json({ error: searchResult?.error || 'search failed' });
      }

      const evaluated = await projectEvaluatorTool.execute(searchResult.projects || []);
      const composed = await stackComposerTool.execute(evaluated, requirement || '');

      return res.json({
        success: true,
        projects: evaluated.slice(0, 3),
        techStack: composed.techStack,
        vibePrompt: composed.vibePrompt,
        deploymentSteps: composed.deploymentSteps,
      });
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
