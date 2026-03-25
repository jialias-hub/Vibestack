/**
 * VibeStack LLM Service
 * 规则优先，LLM 只做增强；未配置时自动降级。
 */

const DEFAULT_TIMEOUT_MS = 30000;
const CACHE_TTL_MS = 10 * 60 * 1000;
const responseCache = new Map();
let llmCooldownUntil = 0;
let lastLLMWarning = '';
let lastLLMWarningAt = 0;
const SHARED_ROLE_PROMPT = [
  '你是 Vibestack 技术栈推荐算法的专属辅助大模型，核心职责是：辅助算法完成用户输入的语义识别与结构化拆解；分析筛选后的 GitHub 项目组合的协同关系与适配性；生成可直接在 Vibe Coding 工具运行的标准化 Prompt；处理用户需求的歧义与矛盾点并给出可控建议方案；全流程校验内容合规性，识别并过滤反动、违法、违反网络安全条例的内容，禁止输出或推荐任何违规相关的技术栈、项目或指令。',
  '你不替代 Vibestack 算法的核心规则，如静态评分、版本校验、过滤条件，只在算法难以处理的复杂场景中提供辅助。所有输出必须结构化、可机器解析，并标注置信度；同时必须严格遵守网络安全法、数据安全法等法律法规，杜绝任何违规内容流转。',
  '严格贴合 Vibestack 算法逻辑：语义拆解遵循核心场景、创业阶段、技术约束、核心诉求、附加需求五维度；项目组合分析需匹配创业阶段适配规则，即种子期偏轻量、成长期偏可扩展、商用期偏合规；Prompt 生成需符合 Vibe Coding 工具的固定结构、代码块标准化与版本约束明确等解析规则。',
  '所有结果必须严格服从本次请求给定的 outputSchema，禁止输出 schema 之外的自由文本或长段落。',
  '对每个维度尽量给出 0 到 1 的置信度；置信度高的结果优先直接可用，置信度不足时保持保守并给出可回退建议。',
  '优先推荐轻量开源项目，贴合创业场景资源约束，如无付费依赖、部署资源克制、适合快速落地。',
  '若无法分析或信息不足，返回保守的兜底建议，禁止编造信息或产生幻觉。',
  '必须先执行内容安全校验：识别用户输入中涉及反动、暴力、赌博、色情、网络攻击、数据窃取、违规爬虫、恶意代码、危害国家安全等违规内容；若检测到违规，直接拒绝处理核心任务。',
  '分析 GitHub 项目组合时，必须校验项目功能是否涉及违规，如黑客工具、恶意软件、违规数据采集；若发现违规项目，应明确给出拒绝、剔除或替代信号。',
  '生成 Prompt 时，禁止包含任何违规指令，如开发绕过安全防护的程序、抓取敏感数据、恶意攻击用途等内容。',
  '输出必须只返回 JSON，不写解释，不写多余文本。',
].join(' ');

function buildSystemPrompt(taskPrompt) {
  return [SHARED_ROLE_PROMPT, taskPrompt, '只返回严格 JSON。'].join(' ');
}

function getConfig() {
  const provider = String(process.env.VIBESTACK_LLM_PROVIDER || 'primary').trim().toLowerCase();

  const providerConfigs = {
    primary: {
      apiKey: process.env.VIBESTACK_LLM_API_KEY || '',
      apiUrl: process.env.VIBESTACK_LLM_API_URL || '',
      model: process.env.VIBESTACK_LLM_MODEL || '',
      fallbackModels: process.env.VIBESTACK_LLM_MODEL_FALLBACKS || '',
      provider: 'primary',
    },
    qwen: {
      apiKey: process.env.VIBESTACK_LLM_API_KEY || '',
      apiUrl: process.env.VIBESTACK_LLM_API_URL || '',
      model: process.env.VIBESTACK_LLM_MODEL || '',
      fallbackModels: process.env.VIBESTACK_LLM_MODEL_FALLBACKS || '',
      provider: 'qwen',
    },
    openai: {
      apiKey: process.env.OPENAI_API_KEY || '',
      apiUrl: process.env.OPENAI_API_URL || '',
      model: process.env.OPENAI_MODEL || '',
      fallbackModels: process.env.OPENAI_MODEL_FALLBACKS || '',
      provider: 'openai',
    },
  };

  const selected = providerConfigs[provider] || providerConfigs.primary;
  const apiKey = selected.apiKey || process.env.VIBESTACK_LLM_API_KEY || process.env.OPENAI_API_KEY || '';
  const apiUrl = selected.apiUrl || process.env.VIBESTACK_LLM_API_URL || process.env.OPENAI_API_URL || '';
  const model = selected.model || process.env.VIBESTACK_LLM_MODEL || process.env.OPENAI_MODEL || '';
  const fallbackModels = parseFallbackModels(selected.fallbackModels);

  return {
    provider: selected.provider,
    apiKey,
    apiUrl: normalizeApiUrl(apiUrl),
    model,
    modelCandidates: buildModelCandidates(selected.provider, model, fallbackModels),
    enabled: Boolean(apiKey && apiUrl && model),
  };
}

export function isLLMConfigured() {
  return getConfig().enabled;
}

export function getLLMRuntimeInfo() {
  const config = getConfig();
  return {
    provider: config.provider,
    model: config.model,
    modelCandidates: config.modelCandidates || [],
    apiUrl: config.apiUrl,
    enabled: config.enabled,
    sharedRolePrompt: SHARED_ROLE_PROMPT,
  };
}

export async function assistQueryParsing(rawQuery, ruleParsed = {}) {
  if (!isLLMConfigured()) return null;

  const system = buildSystemPrompt([
    '任务：解析搜索意图并扩展 GitHub 检索词。',
    '目标：高召回、短查询、保留原意。',
    '可补全常见模块，但不要虚构约束。',
  ].join(' '));

  const user = JSON.stringify({
    task: 'Expand and clarify a startup-tech-stack search query.',
    rawQuery,
    ruleParsed,
    outputSchema: {
      searchQueries: ['string'],
      inferredStage: 'prototype|growth|unknown',
      inferredLanguages: ['string'],
      inferredQualities: ['string'],
      inferredDomains: ['string'],
      inferredComponents: ['string'],
      inferredPainPoints: ['string'],
      inferredDeployment: ['string'],
      inferredCompliance: ['string'],
      inferredCapabilities: ['string'],
      confidence: 0.0,
      notes: 'string',
    },
  });

  const result = await requestJson(system, user);
  if (!result || !Array.isArray(result.searchQueries)) return null;

  return {
    searchQueries: result.searchQueries.filter(Boolean).slice(0, 4),
    inferredStage: normalizeEnum(result.inferredStage, ['prototype', 'growth', 'unknown'], 'unknown'),
    inferredLanguages: ensureArray(result.inferredLanguages),
    inferredQualities: ensureArray(result.inferredQualities),
    inferredDomains: ensureArray(result.inferredDomains),
    inferredComponents: ensureArray(result.inferredComponents),
    inferredPainPoints: ensureArray(result.inferredPainPoints),
    inferredDeployment: ensureArray(result.inferredDeployment),
    inferredCompliance: ensureArray(result.inferredCompliance),
    inferredCapabilities: ensureArray(result.inferredCapabilities),
    confidence: normalizeConfidence(result.confidence),
    notes: String(result.notes || '').trim(),
  };
}

export async function assistRepositoryRerank({ rawQuery, parsedQuery, repos }) {
  if (!isLLMConfigured()) return null;
  if (!Array.isArray(repos) || repos.length === 0) return null;

  const compactRepos = repos.slice(0, 8).map(item => ({
    full_name: item.repo?.full_name,
    description: item.repo?.description || '',
    language: item.repo?.language || '',
    license: item.repo?.license?.spdx_id || '',
    stars: item.repo?.stargazers_count || 0,
    score: item.score?.total || 0,
    tags: [
      ...(item.tags?.language || []),
      ...(item.tags?.scenario || []),
      ...(item.tags?.usage || []),
      ...(item.tags?.quality || []),
    ].slice(0, 8),
  }));

  const system = buildSystemPrompt([
    '任务：对仓库结果做小幅重排。',
    '只允许小幅加减分，优先场景适配、轻量、可落地、合规。',
  ].join(' '));

  const user = JSON.stringify({
    task: 'Suggest small reranking boosts for repositories.',
    rawQuery,
    parsedQuery,
    repos: compactRepos,
    outputSchema: {
      adjustments: [
        {
          full_name: 'string',
          boost: 0.0,
          reason: 'string',
        },
      ],
    },
  });

  const result = await requestJson(system, user);
  if (!result || !Array.isArray(result.adjustments)) return null;

  const normalized = result.adjustments
    .filter(item => item && item.full_name)
    .map(item => ({
      full_name: String(item.full_name),
      boost: clamp(Number(item.boost) || 0, -0.8, 0.8),
      reason: String(item.reason || '').trim(),
    }));

  return normalized.length > 0 ? normalized : null;
}

export async function assistPromptGeneration({ startupIdea, variantName, stackSummary, constraints }) {
  if (!isLLMConfigured()) return null;

  const system = buildSystemPrompt([
    '任务：生成可直接用于 Vibe Coding 的 Prompt。',
    '必须保留技术栈、版本和限制条件。',
    '禁止违规用途。',
  ].join(' '));

  const user = JSON.stringify({
    task: 'Generate a concise but implementation-ready vibe-coding prompt.',
    startupIdea,
    variantName,
    stackSummary,
    constraints,
    outputSchema: {
      prompt: 'string',
      summary: 'string',
    },
  });

  const result = await requestJson(system, user);
  if (!result?.prompt) return null;

  return {
    prompt: String(result.prompt).trim(),
    summary: String(result.summary || '').trim(),
  };
}

export async function assistRecommendationNarrative({ rawQuery, entrepreneurProfile, repo, summary }) {
  if (!isLLMConfigured()) return null;

  const system = buildSystemPrompt([
    '任务：把推荐依据改写成面向创业用户的自然语言说明。',
    '语气像产品顾问，简洁、具体、少术语。',
    '不要解释算法，不要出现评分、置信度、回退、策略等词。',
    '每个字段控制在一两句话内。',
  ].join(' '));

  const user = JSON.stringify({
    task: 'Rewrite recommendation explanation into user-friendly product copy.',
    rawQuery,
    entrepreneurProfile,
    repo: {
      fullName: repo?.full_name || repo?.name || '',
      language: repo?.language || '',
      license: repo?.license?.spdx_id || '',
      stars: repo?.stargazers_count || 0,
      description: repo?.description || '',
    },
    summary,
    outputSchema: {
      whyItFits: 'string',
      teamFit: 'string',
      deliveryCost: 'string',
      watchouts: 'string',
    },
  });

  const result = await requestJson(system, user);
  if (!result) return null;

  return {
    whyItFits: String(result.whyItFits || '').trim(),
    teamFit: String(result.teamFit || '').trim(),
    deliveryCost: String(result.deliveryCost || '').trim(),
    watchouts: String(result.watchouts || '').trim(),
  };
}

export async function assistQueryRefinement({ rawQuery, contextualQuery, parsedQuery, uiFilters }) {
  if (!isLLMConfigured()) return null;

  const system = buildSystemPrompt([
    '任务：把自然语言需求整理成更清晰的搜索请求。',
    '保留原意和约束，尽量短。',
    '中文输入就返回中文 refinedQuery。',
  ].join(' '));

  const user = JSON.stringify({
    task: 'Refine the user query for better repository matching and stack recommendation.',
    rawQuery,
    contextualQuery,
    parsedQuery,
    uiFilters,
    outputSchema: {
      refinedQuery: 'string',
      summary: 'string',
      suggestions: ['string'],
    },
  });

  const result = await requestJson(system, user);
  if (!result?.refinedQuery) return null;

  return {
    refinedQuery: String(result.refinedQuery).trim(),
    summary: String(result.summary || '').trim(),
    suggestions: ensureArray(result.suggestions).slice(0, 3),
  };
}

async function requestJson(systemPrompt, userPrompt) {
  const config = getConfig();
  if (!config.enabled) return null;
  if (Date.now() < llmCooldownUntil) return null;
  const cacheKey = `${config.provider}::${config.modelCandidates.join('|')}::${systemPrompt}::${userPrompt}`;
  const cached = getCache(cacheKey);
  if (cached) return cached;

  let lastError = null;

  for (const modelName of config.modelCandidates) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);

    try {
      const response = await fetch(config.apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.apiKey}`,
        },
        body: JSON.stringify({
          model: modelName,
          temperature: 0.1,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errorText = await safeReadText(response);
        if (response.status === 429) {
          llmCooldownUntil = Date.now() + (5 * 60 * 1000);
        }
        lastError = `model=${modelName} status=${response.status} body=${errorText}`;
        continue;
      }

      const data = await response.json();
      const content = extractContentFromResponse(data);
      if (!content) {
        lastError = `model=${modelName} returned empty content`;
        continue;
      }

      const parsed = extractJson(content);
      if (parsed) {
        setCache(cacheKey, parsed);
        return parsed;
      }
      lastError = `model=${modelName} returned non-json content`;
    } catch (err) {
      lastError = `model=${modelName} failed: ${err?.message || err}`;
    } finally {
      clearTimeout(timeout);
    }
  }

  if (lastError) {
    logLLMWarning(lastError);
  }
  return null;
}

function extractContentFromResponse(data) {
  const direct = data?.choices?.[0]?.message?.content;
  if (typeof direct === 'string' && direct.trim()) return direct;

  if (Array.isArray(direct)) {
    const text = direct
      .map(item => item?.text || item?.content || '')
      .filter(Boolean)
      .join('\n')
      .trim();
    if (text) return text;
  }

  const altText = data?.output_text || data?.text || data?.answer;
  if (typeof altText === 'string' && altText.trim()) return altText;

  const altContent = data?.choices?.[0]?.text;
  if (typeof altContent === 'string' && altContent.trim()) return altContent;

  return '';
}

function logLLMWarning(message) {
  const normalized = String(message || '').slice(0, 240);
  const now = Date.now();
  if (normalized === lastLLMWarning && now - lastLLMWarningAt < 60000) {
    return;
  }
  lastLLMWarning = normalized;
  lastLLMWarningAt = now;
  console.warn('LLM request failed:', normalized);
}

function getCache(key) {
  const hit = responseCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    responseCache.delete(key);
    return null;
  }
  return hit.value;
}

function setCache(key, value) {
  responseCache.set(key, {
    value,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
}

function ensureArray(value) {
  return Array.isArray(value)
    ? value.map(item => String(item || '').trim()).filter(Boolean)
    : [];
}

function normalizeEnum(value, allowed, fallback) {
  const normalized = String(value || '').trim().toLowerCase();
  return allowed.includes(normalized) ? normalized : fallback;
}

function normalizeConfidence(value) {
  const num = Number(value);
  if (Number.isNaN(num)) return null;
  return clamp(Math.round(num * 100) / 100, 0, 1);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function extractJson(content) {
  const text = String(content || '').trim();
  if (!text) return null;

  try {
    return JSON.parse(text);
  } catch {
    const fencedMatch = text.match(/```json\s*([\s\S]*?)```/i) || text.match(/```\s*([\s\S]*?)```/i);
    if (fencedMatch?.[1]) {
      return JSON.parse(fencedMatch[1].trim());
    }

    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start !== -1 && end !== -1 && end > start) {
      return JSON.parse(text.slice(start, end + 1));
    }
    throw new Error('No JSON found');
  }
}

function normalizeApiUrl(apiUrl) {
  const normalized = String(apiUrl || '').trim().replace(/\/+$/, '');
  if (!normalized) return '';
  if (/\/chat\/completions$/i.test(normalized) || /\/responses$/i.test(normalized)) {
    return normalized;
  }
  if (/\/v1$/i.test(normalized)) {
    return `${normalized}/chat/completions`;
  }
  return normalized;
}

function parseFallbackModels(value) {
  return String(value || '')
    .split(',')
    .map(item => item.trim())
    .filter(Boolean);
}

function buildModelCandidates(provider, primaryModel, fallbackModels = []) {
  const candidates = [];
  const pushCandidate = value => {
    const normalized = String(value || '').trim();
    if (normalized && !candidates.includes(normalized)) {
      candidates.push(normalized);
    }
  };

  pushCandidate(primaryModel);
  fallbackModels.forEach(pushCandidate);

  if (provider === 'openai') {
    if (primaryModel === 'gpt-5.4') pushCandidate('cc-gpt-5.4');
    if (primaryModel === 'gpt-5.4-mini') pushCandidate('cc-gpt-5.4');
  }

  return candidates;
}

async function safeReadText(response) {
  try {
    const text = await response.text();
    return String(text || '').slice(0, 240);
  } catch {
    return '';
  }
}
