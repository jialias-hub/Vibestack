import * as GitHubAPI from './github-api.js';
import * as Scoring from './scoring.js';
import * as Tags from './tags.js';
import * as Risk from './risk.js';
import { enhanceQuery } from './query.js';
import { parseNaturalLanguageQueryWithLLM } from './nlp-service.js';
import { assistRecommendationNarrative, assistRepositoryRerank } from './llm-service.js';
import { generateVibePrompt } from './prompt-service.js';
import { assessContentSafety, assessProjectSafety, mergeSafetyStatus } from './content-safety.js';
import { analyzeAmbiguity } from './ambiguity-service.js';

export async function recommendStack(rawQuery, options = {}) {
  const limit = Math.min(50, Math.max(5, options.limit || 20));
  const enableLLM = options.enableLLM !== false;
  const enableLLMRerank = options.enableLLMRerank === true;
  const searchMode = normalizeSearchMode(options.searchMode);
  const entrepreneurProfile = normalizeEntrepreneurProfile(options.entrepreneurProfile || {});
  const inputSafety = assessContentSafety(rawQuery);
  if (inputSafety.contentSafetyViolation) {
    return {
      ...inputSafety,
      query: rawQuery,
      effectiveQuery: rawQuery,
      parsed: null,
      semanticParse: null,
      ambiguityAnalysis: null,
      search: { candidates: [], totalRepos: 0 },
      repos: [],
      unsafeProject: null,
      projectCombinationAnalysis: null,
      composition: { error: inputSafety.violationReason, stackVariants: {} },
      prompts: {},
    };
  }

  const effectiveQuery = buildEffectiveQuery(rawQuery, options.uiFilters || {}, entrepreneurProfile, searchMode);
  const parsed = await parseNaturalLanguageQueryWithLLM(effectiveQuery, { enableLLM });
  parsed.original = rawQuery;
  parsed.uiFilters = options.uiFilters || {};
  parsed.entrepreneurProfile = entrepreneurProfile;
  parsed.searchMode = searchMode;
  if (options.semanticFill && typeof options.semanticFill === 'object') {
    parsed.semanticFill = options.semanticFill;
  }
  if (parsed.stage === 'unknown' && entrepreneurProfile.startupStage) {
    parsed.stage = entrepreneurProfile.startupStage === 'mature' ? 'growth' : entrepreneurProfile.startupStage;
    parsed.userTags = {
      ...(parsed.userTags || {}),
      scenario: [parsed.stage],
    };
  }
  if ((parsed.languages || []).length === 0 && entrepreneurProfile.teamStack && entrepreneurProfile.teamStack !== 'Mixed') {
    parsed.languages = [entrepreneurProfile.teamStack];
    parsed.constraints = {
      ...(parsed.constraints || {}),
      languages: parsed.languages,
    };
  }
  const candidates = [
    ...(parsed.searchCandidates || []),
    ...buildRelaxedCandidates(effectiveQuery, parsed),
    enhanceQuery(effectiveQuery),
  ].filter(Boolean).filter((item, index, arr) => arr.indexOf(item) === index).slice(0, 6);

  const repos = await searchReposWithFallback(candidates, limit);
  let items = repos.map(repo => {
    const score = Scoring.quickScore(repo, effectiveQuery, parsed.preferredStack, {
      stage: parsed.stage,
      entrepreneurProfile,
    });
    return {
      repo,
      score,
      tags: Tags.getAllTags(repo, score),
      risks: Risk.assessRisks(repo),
    };
  });

  items = applyLanguagePreference(items, parsed);
  items.sort((a, b) => b.score.total - a.score.total);

  const enrichPromise = enrichTopItems(items, 2, effectiveQuery, parsed, entrepreneurProfile);
  const rerankPromise = !enableLLMRerank
    ? Promise.resolve(null)
    : assistRepositoryRerank({ rawQuery: effectiveQuery, parsedQuery: parsed, repos: items });

  await enrichPromise;
  const llmAdjustments = await rerankPromise;
  if (llmAdjustments) {
    items = applyLLMRerank(items, llmAdjustments);
  }

  const projectSafety = assessProjectSafety(items.map(item => item.repo));
  const unsafeProjectNames = new Set((projectSafety.unsafeProjects || []).map(item => item.name));
  items = items.filter(item => !unsafeProjectNames.has(item.repo?.full_name) && !unsafeProjectNames.has(item.repo?.name));
  items = items.filter(item => shouldKeepCandidate(item, effectiveQuery, parsed));
  items = applyLanguagePreference(items, parsed);
  const semanticIntent = extractSemanticIntentSignals(parsed);
  items = applySemanticIntentRerank(items, semanticIntent);
  items.sort((a, b) => b.score.total - a.score.total);

  const composition = composeStack(items, effectiveQuery, searchMode);
  const projectCombinationAnalysis = buildProjectCombinationAnalysis(composition, parsed, rawQuery);
  const prompts = searchMode === 'feature' ? {} : await buildPrompts(effectiveQuery, composition, parsed, {
    ...options,
    enableLLM: false,
  });
  const ambiguity = parsed?.ambiguityAnalysis || analyzeAmbiguity(rawQuery, parsed).ambiguityAnalysis;
  const safety = mergeSafetyStatus(inputSafety, projectSafety);

  const recommendationSummary = await buildRecommendationSummary(items, parsed, rawQuery, entrepreneurProfile, enableLLM);

  return {
    ...safety,
    query: rawQuery,
    effectiveQuery,
    parsed,
    semanticParse: parsed?.semanticParse || null,
    ambiguityAnalysis: ambiguity || null,
    search: {
      candidates,
      totalRepos: items.length,
    },
    repos: items,
    unsafeProject: safety.unsafeProject || null,
    projectCombinationAnalysis,
    composition,
    prompts,
    recommendationSummary,
  };
}

function buildEffectiveQuery(rawQuery, uiFilters = {}, entrepreneurProfile = {}, searchMode = 'stack') {
  const phrases = [];

  if (uiFilters.stage === 'prototype') phrases.push('适合快速启动和 MVP 验证');
  if (uiFilters.stage === 'growth') phrases.push('适合生产环境和长期扩展');
  if (uiFilters.license === 'permissive') phrases.push('商用友好协议');
  if (uiFilters.license === 'mit') phrases.push('MIT 协议');
  if (uiFilters.license === 'apache') phrases.push('Apache 2.0 协议');
  if (uiFilters.language) phrases.push(`${uiFilters.language} 技术栈`);

  const qualityMap = {
    active: '活跃维护',
    docs: '文档完善',
    simple: '简单易用',
    performance: '高性能',
  };
  const outputMap = {
    prompt: '需要生成 Vibe Coding Prompt',
    stack: '需要输出完整技术栈组合',
  };

  for (const value of uiFilters.quality || []) {
    if (qualityMap[value]) phrases.push(qualityMap[value]);
  }
  for (const value of uiFilters.output || []) {
    if (outputMap[value]) phrases.push(outputMap[value]);
  }

  const painPointMap = {
    cost: '优先降低初期开支和授权成本',
    speed: '优先快速上线和 MVP 验证',
    learning: '优先低学习成本和快速上手',
    compliance: '优先商用合规和协议安全',
    scale: '优先可扩展性和长期演进',
  };

  if (entrepreneurProfile.startupStage === 'prototype') phrases.push('种子期团队，优先轻量落地');
  if (entrepreneurProfile.startupStage === 'growth') phrases.push('成长期团队，优先稳定扩展');
  if (entrepreneurProfile.painPoint && painPointMap[entrepreneurProfile.painPoint]) phrases.push(painPointMap[entrepreneurProfile.painPoint]);
  if (entrepreneurProfile.teamStack && entrepreneurProfile.teamStack !== 'Mixed') phrases.push(`团队主技术栈是 ${entrepreneurProfile.teamStack}`);
  if (entrepreneurProfile.teamSize === 'solo') phrases.push('团队规模很小，优先低维护成本');
  if (entrepreneurProfile.opsLevel === 'none') phrases.push('缺少运维能力，避免复杂基础设施');
  if (entrepreneurProfile.opsLevel === 'docker') phrases.push('接受 Docker 部署');

  if (searchMode === 'feature') {
    phrases.unshift('当前目标是寻找单项功能项目，而不是完整创业技术栈');
  }
  const suffix = phrases.filter(Boolean).join('，');
  return suffix ? `${rawQuery}，${suffix}` : rawQuery;
}

async function searchReposWithFallback(candidates, limit) {
  const merged = [];
  const seen = new Set();

  const results = await Promise.allSettled(
    candidates.map(candidate => GitHubAPI.searchRepos(candidate, { perPage: limit }))
  );

  for (let index = 0; index < candidates.length; index++) {
    const result = results[index];
    if (result.status !== 'fulfilled') {
      console.warn('recommend-service fallback failed:', candidates[index], result.reason?.message || result.reason);
      continue;
    }

    const items = result.value?.items || [];
    for (const item of items) {
      if (!item?.full_name || seen.has(item.full_name)) continue;
      seen.add(item.full_name);
      merged.push(item);
      if (merged.length >= limit) return merged;
    }
  }

  return merged;
}

async function enrichTopItems(items, count, rawQuery, parsed, entrepreneurProfile = {}) {
  await Promise.all(
    items.slice(0, count).map(async item => {
      try {
        const [owner, name] = item.repo.full_name.split('/');
        const fullInfo = await GitHubAPI.getFullRepoInfo(owner, name);
        item.fullInfo = fullInfo;
        item.repo = fullInfo.details;
        item.score = Scoring.calculateScore(fullInfo, rawQuery, parsed.preferredStack, {
          stage: parsed.stage,
          entrepreneurProfile,
        });
        item.tags = Tags.getAllTags(fullInfo.details, item.score);
        item.risks = Risk.assessRisks(fullInfo.details, fullInfo);
      } catch (err) {
        console.warn('recommend enrich failed:', item.repo?.full_name, err?.message || err);
      }
    })
  );
}

function applyLLMRerank(items, adjustments) {
  const byRepo = new Map(adjustments.map(item => [item.full_name, item]));
  return items.map(item => {
    const adjustment = byRepo.get(item.repo?.full_name);
    if (!adjustment) return item;
    return {
      ...item,
      score: {
        ...item.score,
        total: clamp(Math.round(((item.score?.total || 0) + adjustment.boost) * 10) / 10, 0, 10),
        llmBoost: adjustment.boost,
        llmReason: adjustment.reason,
      },
    };
  });
}

function shouldKeepCandidate(item, rawQuery, parsed) {
  const repo = item?.repo || {};
  const text = buildRepositoryText(repo);

  const q = ` ${String(rawQuery || '').toLowerCase()} `;
  const excludeRag =
    // "连RAG都不是"
    /连\s*(?:rag|r\s*\.\s*a\s*\.\s*g|retrieval-augmented)\s*都\s*不\s*是/i.test(q) ||
    // "不是RAG / 非RAG"
    /(?:不是|非)\s*(?:rag|r\s*\.\s*a\s*\.\s*g|retrieval-augmented)/i.test(q) ||
    // "不要/不需要/不用 RAG"
    /(不要|不需要|不用|排除|不想要|拒绝)\s*(?:rag|r\s*\.\s*a\s*\.\s*g|retrieval-augmented)/i.test(q) ||
    // "不要向量检索/不做语义检索/不需要embedding"
    /(不要|不需要|不用|排除|不想要|拒绝).{0,18}(?:检索增强|向量检索|语义检索|embedding|embeddings|向量数据库|retrieval-augmented)/i.test(q);
  const repoLooksLikeRag =
    /(rag|r\\s*\\.\\s*a\\s*\\.\\s*g|retrieval-augmented|检索增强|向量检索|语义检索|embedding|embeddings|向量数据库|vector\\s*database|vector\\s*store)/i.test(text);

  if (excludeRag && repoLooksLikeRag) return false;

  if ((item?.score?.llmBoost || 0) <= -0.5) return false;
  if (!isTechnicallyRelevantRepository(repo, text, rawQuery, parsed)) return false;

  const preferredLanguages = parsed?.languages || [];
  if (preferredLanguages.length > 0) {
    const preferred = normalizeLanguageName(preferredLanguages[0]);
    const actual = normalizeLanguageName(repo.language);
    if (preferred && actual && preferred !== actual) {
      const sameFamily = isSameLanguageFamily(preferred, actual);
      if (!sameFamily) return false;
      if (preferred === 'javascript' && actual === 'typescript') return false;
      if (preferred === 'typescript' && actual === 'javascript') return false;
    }
  }

  const requiredSignals = extractIntentSignals(rawQuery, parsed);
  if (requiredSignals.length === 0) return true;

  const hitCount = requiredSignals.filter(signal => text.includes(signal)).length;
  if (hitCount >= 1) return true;

  if ((repo.stargazers_count || 0) < 50) return false;
  if (isKnowledgeBaseIntent(rawQuery, parsed)) {
    return hasKnowledgeProductSignal(text);
  }
  return /(\brag\b|\bllm\b|\bagent\b|\bsaas\b|\bauth\b|\badmin\b|\bdashboard\b|\bchat\b|客服|知识库|multi-tenant)/.test(text);
}

function applyLanguagePreference(items, parsed) {
  const preferredLanguages = parsed?.languages || [];
  if (!preferredLanguages.length) return items;

  const preferred = normalizeLanguageName(preferredLanguages[0]);
  if (!preferred) return items;

  const exactMatches = items.filter(item => normalizeLanguageName(item?.repo?.language) === preferred);
  const familyMatches = items.filter(item => isSameLanguageFamily(preferred, normalizeLanguageName(item?.repo?.language)));

  if (exactMatches.length >= Math.min(5, items.length)) {
    return items.filter(item => normalizeLanguageName(item?.repo?.language) === preferred);
  }

  return items
    .map(item => {
      const actual = normalizeLanguageName(item?.repo?.language);
      let adjusted = item;

      if (actual === preferred) {
        adjusted = {
          ...item,
          score: {
            ...item.score,
            total: clamp((item.score?.total || 0) + 0.8, 0, 10),
          },
        };
      } else if (!isSameLanguageFamily(preferred, actual)) {
        adjusted = {
          ...item,
          score: {
            ...item.score,
            total: clamp((item.score?.total || 0) - 1.6, 0, 10),
          },
        };
      } else if (preferred === 'javascript' && actual === 'typescript') {
        adjusted = {
          ...item,
          score: {
            ...item.score,
            total: clamp((item.score?.total || 0) - 0.9, 0, 10),
          },
        };
      } else if (preferred === 'typescript' && actual === 'javascript') {
        adjusted = {
          ...item,
          score: {
            ...item.score,
            total: clamp((item.score?.total || 0) - 0.5, 0, 10),
          },
        };
      }

      return adjusted;
    })
    .sort((a, b) => {
      const aExact = normalizeLanguageName(a?.repo?.language) === preferred ? 1 : 0;
      const bExact = normalizeLanguageName(b?.repo?.language) === preferred ? 1 : 0;
      if (aExact !== bExact) return bExact - aExact;
      return (b.score?.total || 0) - (a.score?.total || 0);
    });
}

function extractSemanticIntentSignals(parsed = {}) {
  const semanticFill = parsed?.semanticFill || {};
  const overallIntent = semanticFill?.overallIntent || {};
  const slotMap = buildSemanticSlotMap(semanticFill);
  const solutionShape = normalizeSemanticValue(
    overallIntent.solutionShape || slotMap.solutionShape
  );
  const integrationMode = normalizeSemanticValue(
    overallIntent.integrationMode || slotMap.integrationMode
  );
  const userSkillLevel = normalizeSemanticValue(
    overallIntent.userSkillLevel || slotMap.userSkillLevel
  );
  const deliveryStage = normalizeSemanticValue(
    slotMap.deliveryStage || parsed?.stage
  );
  const deploymentPreference = normalizeSemanticValue(
    slotMap.deploymentPreference
  );
  const builderPreference = normalizeSemanticValue(
    slotMap.builderPreference
  );
  const governancePriority = normalizeSemanticValue(
    slotMap.governancePriority
  );

  const enabled = [
    solutionShape,
    integrationMode,
    userSkillLevel,
    deliveryStage,
    deploymentPreference,
    builderPreference,
    governancePriority,
  ].some(Boolean);

  return {
    enabled,
    source: String(semanticFill?.source || '').trim() || 'none',
    confidence: Number(semanticFill?.confidence || 0),
    solutionShape,
    integrationMode,
    userSkillLevel,
    deliveryStage,
    deploymentPreference,
    builderPreference,
    governancePriority,
  };
}

function buildSemanticSlotMap(semanticFill = {}) {
  const map = {};
  const slots = [
    ...(Array.isArray(semanticFill?.explicitSlots) ? semanticFill.explicitSlots : []),
    ...(Array.isArray(semanticFill?.inferredSlots) ? semanticFill.inferredSlots : []),
  ];

  for (const slot of slots) {
    const field = normalizeSemanticValue(slot?.field);
    const value = normalizeSemanticValue(slot?.value);
    if (!field || !value || map[field]) continue;
    map[field] = value;
  }

  return map;
}

function normalizeSemanticValue(value) {
  const normalized = String(value || '').trim().toLowerCase().replace(/\s+/g, '_');
  if (!normalized) return '';
  if (normalized === 'self_hosted') return 'self-hosted';
  if (normalized === 'production') return 'growth';
  return normalized;
}

function applySemanticIntentRerank(items = [], semanticIntent = {}) {
  if (!semanticIntent?.enabled) return items;

  return items.map(item => {
    const semanticRerank = evaluateSemanticIntentBoost(item?.repo, semanticIntent);
    if (!semanticRerank) return item;

    const boost = semanticRerank.boost || 0;
    if (Math.abs(boost) < 0.01) return item;

    const nextTotal = clamp(
      Math.round(((item?.score?.total || 0) + boost) * 10) / 10,
      0,
      10
    );

    return {
      ...item,
      score: {
        ...(item?.score || {}),
        total: nextTotal,
        semanticBoost: clamp(
          Number(((item?.score?.semanticBoost || 0) + boost).toFixed(2)),
          -2,
          2
        ),
        semanticReasons: dedupeTextList([
          ...(item?.score?.semanticReasons || []),
          ...(semanticRerank.reasons || []),
        ]).slice(0, 6),
        semanticIntent: {
          solutionShape: semanticIntent.solutionShape || '',
          integrationMode: semanticIntent.integrationMode || '',
          userSkillLevel: semanticIntent.userSkillLevel || '',
          deliveryStage: semanticIntent.deliveryStage || '',
          deploymentPreference: semanticIntent.deploymentPreference || '',
          builderPreference: semanticIntent.builderPreference || '',
          governancePriority: semanticIntent.governancePriority || '',
          source: semanticIntent.source || 'none',
        },
      },
    };
  });
}

function evaluateSemanticIntentBoost(repo = {}, semanticIntent = {}) {
  const text = buildRepositoryText(repo);
  let boost = 0;
  const reasons = [];

  const analyticsSignal = /(dashboard|analytics|bi|chart|visualization|widget|embeddable|embed|sdk|headless|plugin|图表|仪表盘|看板|可视化)/i;
  const knowledgeSignal = /(knowledge[- ]base|help center|document|docs|faq|wiki|search|rbac|permission|auth|知识库|帮助中心|文档|权限)/i;
  const supportSignal = /(customer support|helpdesk|ticket|客服|工单|chatbot|assistant|conversation|inbox|support desk)/i;
  const integrationSignal = /(api|sdk|plugin|embed|widget|headless|integration|webhook|extensibility|extension)/i;
  const hostedSignal = /(hosted|cloud|saas|managed|vercel|netlify|云托管)/i;
  const simpleSignal = /(simple|easy|starter|template|boilerplate|quick start|one-click|low-code|no-code|开箱即用|低代码|易用|简单)/i;
  const infraHeavySignal = /(kubernetes|terraform|helm|service mesh|cluster|distributed|operator|microservice|istio|consul|运维平台)/i;
  const growthSignal = /(enterprise|scalable|rbac|audit|monitoring|observability|high availability|多租户|审计|高可用|生产级)/i;
  const selfHostedSignal = /(self-hosted|on-prem|docker|kubernetes|helm|私有化|本地部署|自部署)/i;

  if (semanticIntent.solutionShape === 'embedded_analytics') {
    if (analyticsSignal.test(text)) {
      boost += 0.65;
      reasons.push('语义意图匹配：嵌入式分析能力');
    } else {
      boost -= 0.2;
      reasons.push('语义意图偏差：缺少嵌入式分析信号');
    }
  } else if (semanticIntent.solutionShape === 'knowledge_base_platform') {
    if (knowledgeSignal.test(text)) {
      boost += 0.65;
      reasons.push('语义意图匹配：知识库平台能力');
    } else {
      boost -= 0.2;
      reasons.push('语义意图偏差：知识库平台信号不足');
    }
  } else if (semanticIntent.solutionShape === 'support_workspace') {
    if (supportSignal.test(text)) {
      boost += 0.65;
      reasons.push('语义意图匹配：客服工作台能力');
    } else if (knowledgeSignal.test(text)) {
      boost += 0.2;
      reasons.push('语义意图部分匹配：具备知识支持能力');
    } else {
      boost -= 0.2;
      reasons.push('语义意图偏差：缺少客服与工单信号');
    }
  }

  if (semanticIntent.integrationMode === 'existing_product') {
    if (integrationSignal.test(text)) {
      boost += 0.45;
      reasons.push('接入方式匹配：更适合集成到现有产品');
    } else {
      boost -= 0.15;
      reasons.push('接入方式偏差：集成接口信号较弱');
    }
  }

  const prefersLowOps =
    semanticIntent.userSkillLevel === 'non_technical' ||
    semanticIntent.builderPreference === 'ready_made_or_low_code' ||
    semanticIntent.builderPreference === 'ready_made' ||
    semanticIntent.builderPreference === 'low_code';

  if (prefersLowOps) {
    if (hostedSignal.test(text)) {
      boost += 0.3;
      reasons.push('团队能力匹配：托管/低运维更友好');
    }
    if (simpleSignal.test(text)) {
      boost += 0.35;
      reasons.push('团队能力匹配：上手与交付成本较低');
    }
    if (infraHeavySignal.test(text)) {
      boost -= 0.7;
      reasons.push('团队能力偏差：基础设施复杂度偏高');
    }
  }

  if (semanticIntent.deliveryStage === 'prototype') {
    if (simpleSignal.test(text)) boost += 0.2;
    if (infraHeavySignal.test(text)) boost -= 0.25;
  } else if (semanticIntent.deliveryStage === 'growth') {
    if (growthSignal.test(text)) boost += 0.25;
  }

  if (semanticIntent.deploymentPreference === 'self-hosted') {
    if (selfHostedSignal.test(text)) {
      boost += 0.3;
      reasons.push('部署偏好匹配：支持私有化/自部署');
    } else if (hostedSignal.test(text)) {
      boost -= 0.12;
      reasons.push('部署偏差：更偏托管而非私有化');
    }
  } else if (semanticIntent.deploymentPreference === 'hosted') {
    if (hostedSignal.test(text)) {
      boost += 0.3;
      reasons.push('部署偏好匹配：更偏云托管');
    } else if (selfHostedSignal.test(text)) {
      boost -= 0.12;
      reasons.push('部署偏差：部署方式更偏自建');
    }
  } else if (semanticIntent.deploymentPreference === 'docker') {
    if (/(docker|compose|container)/i.test(text)) {
      boost += 0.2;
      reasons.push('部署偏好匹配：支持 Docker 交付');
    }
  }

  const clampedBoost = clamp(Number(boost.toFixed(2)), -1.6, 1.6);
  return {
    boost: clampedBoost,
    reasons: dedupeTextList(reasons),
  };
}

function dedupeTextList(items = []) {
  const seen = new Set();
  const result = [];
  for (const item of items) {
    const text = String(item || '').trim();
    if (!text || seen.has(text)) continue;
    seen.add(text);
    result.push(text);
  }
  return result;
}

function normalizeLanguageName(language) {
  return String(language || '').trim().toLowerCase();
}

function buildRepositoryText(repo = {}) {
  return [
    repo.name,
    repo.full_name,
    repo.description,
    ...(repo.topics || []),
    repo.language,
    repo.homepage,
  ].filter(Boolean).join(' ').toLowerCase();
}

function hasSoftwareProjectSignal(text = '') {
  return /(\bapi\b|\bsdk\b|\bcli\b|\bserver\b|\bbackend\b|\bfrontend\b|\bplatform\b|\bapp\b|\bapplication\b|\bservice\b|\bframework\b|\btool\b|\btemplate\b|\bstarter\b|\bboilerplate\b|\bplugin\b|\bintegration\b|\bagent\b|\bassistant\b|\bchatbot\b|\brag\b|\bretrieval\b|\bvector\b|\bembedding\b|\bsearch\b|\bworkflow\b|\bautomation\b|\bmcp\b|self-hosted|\bdocker\b|\bkubernetes\b|\bhelm\b|\boauth\b|\bsso\b|\brbac\b|\bcms\b|\bheadless\b|\bdatabase\b|\bpostgres\b|\bmysql\b|\bredis\b|\bfastapi\b|\bexpress\b|\bnestjs\b|\bflask\b|\bdjango\b|\bspring\b|next\.?js|\breact\b|\bvue\b|\bsvelte\b|\belectron\b|\bdesktop\b)/.test(text);
}

function hasKnowledgeProductSignal(text = '') {
  return /(\bplatform\b|\bapp\b|\bapplication\b|\bservice\b|\btool\b|\btemplate\b|\bstarter\b|\bboilerplate\b|\bworkspace\b|\bportal\b|\bagent\b|\bassistant\b|\bchatbot\b|\brag\b|\bretrieval\b|\bvector\b|\bembedding\b|\bsearch\b|\bplugin\b|\bintegration\b|self-hosted|\bdocker\b|faq app|ready to use|\bdeploy\b|\bhosted\b)/.test(text);
}

function mentionsKnowledgeBase(text = '') {
  return /(knowledge[- ]base|document[- ]qa|文档问答|知识库|help center|帮助中心)/.test(text);
}

function looksLikeTopicalKnowledgeBase(text = '') {
  return /(knowledge[- ]base (about|covering|of)\b|knowledge[- ]base .*topics\b|comprehensive[^.]*knowledge[- ]base\b|authoritative[^.]*knowledge[- ]base\b|encyclopedia|resource hub|reference site)/.test(text);
}

function looksLikeContentRepository(repo = {}, text = '') {
  const contentName = String(repo.full_name || repo.name || '').toLowerCase();
  const contentSignals = /(curated|resources?\b|awesome[-\s]|wiki\b|guide\b|tutorial\b|documentation\b|docs\b|blog\b|articles?\b|notes?\b|handbook\b|playbook\b|cheatsheet\b|knowledge-base-content)/.test(text);
  const contentLikeName = /(?:^|[\/-])(docs?|wiki|blog|notes|articles|handbook|playbook|knowledge-base-content)(?:$|[-/])/.test(contentName);
  return !hasSoftwareProjectSignal(text) && (contentSignals || contentLikeName || looksLikeTopicalKnowledgeBase(text));
}

function hasKnowledgeSolutionRelevance(text = '') {
  return mentionsKnowledgeBase(text)
    || /(document[- ]qa|help center|\bfaq\b|\brag\b|\bretrieval\b|\bvector\b|\bembedding\b|semantic search|\bchatbot\b|\bassistant\b)/.test(text);
}

function looksLikeReferenceRepository(text = '') {
  return /(api-directory|awesome-list|data-catalog|data-sources|datasets?\b|reference-data|public-data|research-data|statistics|open-data|directory\b|catalog\b)/.test(text);
}

function isKnowledgeBaseIntent(rawQuery, parsed) {
  const raw = String(rawQuery || '').toLowerCase();
  const domains = (parsed?.userTags?.domain || []).map(item => String(item).toLowerCase());
  return raw.includes('知识库')
    || raw.includes('文档问答')
    || raw.includes('help center')
    || raw.includes('knowledge base')
    || domains.includes('knowledge_base')
    || domains.includes('rag');
}

function isTechnicallyRelevantRepository(repo = {}, text = '', rawQuery, parsed) {
  if (repo.archived || repo.disabled) return false;
  if (String(repo.description || '').length > 500) return false;
  if (looksLikeContentRepository(repo, text)) return false;
  if (isKnowledgeBaseIntent(rawQuery, parsed) && !hasKnowledgeSolutionRelevance(text)) return false;
  if (isKnowledgeBaseIntent(rawQuery, parsed) && !hasKnowledgeProductSignal(text)) return false;
  if (isKnowledgeBaseIntent(rawQuery, parsed) && looksLikeReferenceRepository(text)) return false;
  if (isKnowledgeBaseIntent(rawQuery, parsed) && mentionsKnowledgeBase(text) && looksLikeTopicalKnowledgeBase(text) && !hasKnowledgeProductSignal(text)) {
    return false;
  }
  return true;
}

function isSameLanguageFamily(expected, actual) {
  if (!expected || !actual) return false;
  if (expected === actual) return true;
  const families = [
    ['javascript', 'typescript'],
  ];
  return families.some(group => group.includes(expected) && group.includes(actual));
}

function extractIntentSignals(rawQuery, parsed) {
  const signals = new Set();
  const raw = String(rawQuery || '').toLowerCase();
  const domainMap = {
    rag: ['rag', 'retrieval', 'knowledge-base', '知识库'],
    knowledge_base: ['knowledge-base', 'knowledge base', 'document-qa', 'document qa', 'vector-database', '知识库', '文档问答', '帮助中心'],
    saas: ['saas', 'multi-tenant', 'billing'],
    'ai-customer-service': ['customer service', 'chatbot', '客服', 'chat'],
    auth: ['auth', 'oauth', 'sso', 'rbac', '权限', '认证'],
    deployment: ['docker', 'kubernetes', 'self-hosted', '私有化', '部署'],
    data_collection: ['scraper', 'crawler', 'spider', 'web-scraping', 'data extraction', '抓取', '采集', '爬虫'],
  };

  (parsed?.userTags?.domain || []).forEach(domain => {
    (domainMap[String(domain).toLowerCase()] || [String(domain).toLowerCase()]).forEach(signal => signals.add(signal));
  });

  if (raw.includes('后台') || raw.includes('管理')) {
    ['admin', 'dashboard', 'panel', 'console'].forEach(signal => signals.add(signal));
  }
  if (raw.includes('商用')) {
    ['mit', 'apache', 'bsd', 'license'].forEach(signal => signals.add(signal));
  }
  if (raw.includes('知识库') || raw.includes('文档问答') || raw.includes('帮助中心')) {
    ['knowledge base', 'knowledge-base', 'document qa', 'document-qa'].forEach(signal => signals.add(signal));
  }
  if (raw.includes('私有化') || raw.includes('本地部署')) {
    ['self-hosted', 'private deployment'].forEach(signal => signals.add(signal));
  }

  return [...signals].filter(Boolean);
}

function buildRelaxedCandidates(rawQuery, parsed) {
  const domains = parsed?.userTags?.domain || [];
  const qualityLabels = (parsed?.qualities || []).map(item => String(item?.label || item?.filter || item).toLowerCase());
  const candidates = [];

  if (domains.includes('rag')) {
    candidates.push('open source rag chatbot');
    candidates.push('rag knowledge base chat');
  }
  if (domains.includes('knowledge_base')) {
    candidates.push('open source knowledge base');
    candidates.push('open source document qa');
    candidates.push('self hosted knowledge base');
  }
  if (domains.includes('data_collection')) {
    candidates.push('open source web scraper');
    candidates.push('crawler framework');
    candidates.push('web scraping tool');
  }
  if (domains.includes('saas')) {
    candidates.push('open source saas boilerplate');
    candidates.push('multi tenant admin dashboard');
  }
  if (domains.includes('ai-customer-service')) {
    candidates.push('open source ai customer service chatbot');
    candidates.push('customer support knowledge base open source');
  }
  if (domains.includes('admin')) {
    candidates.push('open source admin dashboard');
  }
  if (domains.includes('auth')) {
    candidates.push('open source auth oauth sso');
  }
  if (domains.includes('deployment')) {
    candidates.push('docker deploy open source');
    candidates.push('self hosted open source');
  }
  if (qualityLabels.some(label => label.includes('commercial') || label.includes('license'))) {
    candidates.push('mit apache open source chatbot');
  }

  const lower = String(rawQuery || '').toLowerCase();
  if (lower.includes('后台') || lower.includes('管理')) {
    candidates.push('admin dashboard react');
  }
  if (lower.includes('客服') || lower.includes('chat')) {
    candidates.push('open source chatbot');
  }
  if (lower.includes('知识库') || lower.includes('文档问答') || lower.includes('帮助中心')) {
    candidates.push('open source knowledge base');
    candidates.push('document qa open source');
  }
  if (lower.includes('抓取') || lower.includes('采集') || lower.includes('爬虫')) {
    candidates.push('web scraper');
    candidates.push('scraper framework');
    candidates.push('crawler tool');
  }

  return candidates
    .map(item => item.trim())
    .filter(Boolean)
    .filter((item, index, arr) => arr.indexOf(item) === index)
    .slice(0, 6);
}

function composeStack(items, startupIdea, searchMode = 'stack') {
  if (searchMode === 'feature') {
    return {
      startupIdea,
      recommendedProjects: items.slice(0, 8),
      stackVariants: {},
      summary: '当前是单功能找项目模式，不生成整套技术栈组合。',
      error: null,
    };
  }
  const recommendedProjects = items.filter(item => (item.score?.total || 0) >= 4).slice(0, 12);
  if (recommendedProjects.length === 0) {
    return { error: '未找到合适的项目组合', stackVariants: {} };
  }

  const categories = categorizeProjects(recommendedProjects);
  const lean = generateTechStack(categories, startupIdea, { mode: 'lean' });
  const standard = generateTechStack(categories, startupIdea, { mode: 'standard' });

  return {
    startupIdea,
    recommendedProjects,
    stackVariants: { lean, standard },
    summary: generateSummary(standard, startupIdea),
  };
}

function categorizeProjects(projects) {
  const categories = { frontend: [], backend: [], database: [], ai_ml: [], devops: [], utilities: [] };
  projects.forEach(item => {
    categories[determineCategory(item.repo)].push(item);
  });
  return categories;
}

function determineCategory(project = {}) {
  const name = String(project.name || '').toLowerCase();
  const description = String(project.description || '').toLowerCase();
  const language = normalizeLanguageName(project.language);
  const text = buildRepositoryText(project);

  if (looksLikeContentRepository(project, text) || (mentionsKnowledgeBase(text) && looksLikeTopicalKnowledgeBase(text) && !hasKnowledgeProductSignal(text))) return 'utilities';

  if (/scrap|crawler|spider|puppeteer|playwright|selenium|beautifulsoup|colly/.test(name) || /web scraping|crawler|scraper|browser automation|data extraction/.test(description)) return 'backend';
  if ((/(ai|ml|machine|deep|neural|langchain|llm|transformer|rag|embedding|vector|retrieval|agent|chatbot|assistant|mcp)/.test(name) || /(artificial intelligence|machine learning|large language model|rag|retrieval|vector|embedding|agent|chatbot|assistant|model-context-protocol)/.test(description)) && hasSoftwareProjectSignal(text)) return 'ai_ml';
  if (mentionsKnowledgeBase(text) && hasKnowledgeProductSignal(text)) {
    if (/(rag|retrieval|vector|embedding|agent|assistant|chatbot|llm|mcp)/.test(text)) return 'ai_ml';
    return 'backend';
  }
  if (/db|database|sql|mongo|redis|postgres|mysql|sqlite|cassandra|elasticsearch|chroma/.test(name) || /database|storage|vector|embedding/.test(description)) return 'database';
  if (['python', 'go', 'rust', 'java', 'c#', 'php'].includes(language) || /api|server|backend|fastapi|express|flask|django|spring/.test(name) || /backend|server|api|microservice/.test(description)) return 'backend';
  if (['javascript', 'typescript', 'astro'].includes(language) || /react|vue|angular|next|nuxt|svelte|frontend|ui|web/.test(name) || /frontend|ui|user interface|web application/.test(description)) return 'frontend';
  if (/docker|k8s|kubernetes|deploy|ci|cd|terraform|ansible|jenkins/.test(name) || /deployment|container|infrastructure|orchestration/.test(description)) return 'devops';
  return 'utilities';
}

function generateTechStack(categories, startupIdea, options = {}) {
  const stack = {};
  const priorities = getCategoryPriorities(startupIdea);
  const mode = options.mode || 'standard';
  const maxComponents = mode === 'lean' ? 3 : 5;
  const allowedCategories = mode === 'lean'
    ? priorities.filter(category => category !== 'devops').slice(0, 4)
    : priorities;

  allowedCategories.forEach(category => {
    if (Object.keys(stack).length >= maxComponents) return;
    const candidates = categories[category] || [];
    if (candidates.length === 0) return;
    const ranked = [...candidates].sort((a, b) =>
      getCandidateStackScore(b, category, startupIdea, stack, { mode }) -
      getCandidateStackScore(a, category, startupIdea, stack, { mode })
    );
    const selected = ranked.find(item => isCandidateAllowedForMode(item, category, mode)) || ranked[0];
    if (selected) stack[category] = selected;
  });

  if (mode === 'standard' && !stack.devops && (categories.devops || []).length > 0 && Object.keys(stack).length < maxComponents) {
    const ranked = [...categories.devops].sort((a, b) =>
      getCandidateStackScore(b, 'devops', startupIdea, stack, { mode }) -
      getCandidateStackScore(a, 'devops', startupIdea, stack, { mode })
    );
    if (ranked[0]) stack.devops = ranked[0];
  }

  return stack;
}

function getCategoryPriorities(startupIdea = '') {
  const idea = String(startupIdea).toLowerCase();
  const priorities = [];
  if (idea.includes('rag') || idea.includes('知识库') || idea.includes('embedding')) priorities.push('ai_ml', 'database', 'backend', 'frontend');
  else if (idea.includes('agent') || idea.includes('工作流')) priorities.push('ai_ml', 'backend', 'frontend', 'database');
  else if (idea.includes('后台') || idea.includes('管理') || idea.includes('saas')) priorities.push('frontend', 'backend', 'database', 'utilities');
  else priorities.push('frontend', 'backend', 'database');
  priorities.push('devops', 'utilities');
  return [...new Set(priorities)];
}

function getCandidateStackScore(item, category, startupIdea, currentStack = {}, options = {}) {
  const repo = item.repo || {};
  const dims = item.score?.dimensions || {};
  const highRiskCount = (item.risks || []).filter(r => (r.priority || 0) >= 3).length;
  const mode = options.mode || 'standard';
  let total = (item.score?.total || 0) * 10;
  total += (dims.startupFit || 0) * 2.5;
  total += (dims.documentation || 0) * 1.2;
  total += (dims.vibeFriendly || 0) * 1.0;
  total += dims.license || 0;
  total += compatibilityBonus(repo, currentStack, category);
  total -= highRiskCount * 5;
  total -= complexityPenalty(repo, startupIdea, mode);

  if (mode === 'lean') {
    if (category === 'devops') total -= 12;
    if (/enterprise|observability|distributed|cluster|helm|terraform|kubernetes/i.test(`${repo.name || ''} ${repo.description || ''}`)) total -= 8;
    if ((repo.license?.spdx_id || '').match(/GPL|AGPL/i)) total -= 6;
  } else {
    if (category === 'devops') total += 2;
    if (/production|scalable|enterprise|observability|monitoring/i.test(`${repo.name || ''} ${repo.description || ''}`)) total += 3;
  }

  return total;
}

function compatibilityBonus(repo, currentStack, category) {
  const language = String(repo.language || '').toLowerCase();
  const text = `${repo.name || ''} ${repo.description || ''}`.toLowerCase();
  let bonus = 0;

  Object.entries(currentStack).forEach(([existingCategory, item]) => {
    const existing = item?.repo || {};
    const existingText = `${existing.name || ''} ${existing.description || ''}`.toLowerCase();
    const existingLang = String(existing.language || '').toLowerCase();

    if (category === 'frontend' && existingCategory === 'backend') {
      if (language.includes('typescript') && existingLang.includes('typescript')) bonus += 2;
      if (/react|next/.test(text) && /node|express|nestjs/.test(existingText)) bonus += 1;
    }
    if (category === 'database' && existingCategory === 'backend') {
      if (/postgres|mysql|sqlite|redis/.test(text) && /python|typescript|go/.test(existingLang)) bonus += 1;
    }
  });

  return bonus;
}

function complexityPenalty(repo, startupIdea, mode) {
  const text = `${repo.name || ''} ${repo.description || ''}`.toLowerCase();
  let complexity = 0;
  if (/kubernetes|service mesh|distributed|cassandra/.test(text)) complexity += 3;
  if (/terraform|helm|ansible|orchestration/.test(text)) complexity += 2;
  if (/docker|deploy|monitoring/.test(text)) complexity += 1;
  if (String(startupIdea || '').toLowerCase().includes('mvp')) complexity += 1;
  return complexity * (mode === 'lean' ? 1.6 : 1.0);
}

function isCandidateAllowedForMode(item, category, mode) {
  if (mode !== 'lean') return true;
  const repo = item?.repo || {};
  const text = `${repo.name || ''} ${repo.description || ''}`.toLowerCase();
  if (category === 'devops') return false;
  if (/kubernetes|terraform|helm|service mesh|cluster|distributed|observability/.test(text)) return false;
  return true;
}

function generateSummary(stack, startupIdea) {
  const names = Object.values(stack).map(item => item.repo?.name).filter(Boolean).join(', ');
  return names ? `围绕“${startupIdea}”，推荐主栈组件为：${names}。` : `围绕“${startupIdea}”，暂未生成可用主栈。`;
}

async function buildPrompts(startupIdea, composition, parsed, options) {
  const variants = composition?.stackVariants || {};
  const entries = await Promise.all(
    Object.entries(variants).map(async ([variantName, stack]) => ([
      variantName,
      await generateVibePrompt({
        startupIdea,
        variantName,
        stack,
        parsedQuery: parsed,
        options: { enableLLM: options.enableLLM !== false },
      }),
    ]))
  );
  return Object.fromEntries(entries);
}

function buildProjectCombinationAnalysis(composition, parsed, rawQuery) {
  const standard = composition?.stackVariants?.standard || Object.values(composition?.stackVariants || {})[0] || {};
  const selected = Object.values(standard).filter(Boolean);
  if (selected.length === 0) {
    return {
      synergy: null,
      versionCompatibility: null,
      userMatch: null,
      risk: composition?.error || '暂无足够项目形成有效组合',
      confidence: 0.4,
    };
  }

  const names = selected.map(item => item?.repo?.name).filter(Boolean);
  const languages = [...new Set(selected.map(item => item?.repo?.language).filter(Boolean))];
  const versions = selected
    .map(item => `${item?.repo?.name || 'unknown'} ${item?.repo?.default_branch ? `(${item.repo.default_branch})` : ''}`.trim())
    .filter(Boolean)
    .join('，');
  const risks = selected.flatMap(item => item?.risks || []).filter(Boolean);

  return {
    synergy: `${names.join('、')} 组成当前推荐组合，${languages.length > 0 ? `主要集中在 ${languages.join(' / ')} 生态` : '可覆盖主要实现层'}，适合围绕“${rawQuery}”快速落地。`,
    versionCompatibility: versions || null,
    userMatch: parsed?.stage === 'prototype'
      ? '整体更偏轻量和快速验证，适合 MVP/种子期团队使用'
      : parsed?.stage === 'growth'
        ? '整体更偏可扩展和持续维护，适合进入生产或长期演进'
        : '整体与当前需求基本匹配，建议结合团队熟悉度进一步确认',
    risk: risks.length > 0 ? risks.slice(0, 2).map(item => item.message || item.title || item.type).join('；') : null,
    confidence: Number((selected.length >= 3 ? 0.9 : 0.78).toFixed(2)),
  };
}

async function buildRecommendationSummary(items, parsed, rawQuery, entrepreneurProfile = {}, enableLLM = true) {
  const topItems = items.slice(0, 5);
  const baseSummaries = topItems.map(item => {
    const repo = item?.repo || {};
    const score = item?.score || {};
    const dims = score.dimensions || {};
    const reasons = [];
    const cautions = [];
    const text = `${repo.name || ''} ${repo.description || ''} ${Array.isArray(repo.topics) ? repo.topics.join(' ') : ''}`.toLowerCase();
    const projectProfile = inferProjectExecutionProfile(repo, item, entrepreneurProfile);

    if ((dims.startupFit || 0) >= 7) {
      reasons.push(`与“${rawQuery}”场景较贴合`);
    } else if ((dims.startupFit || 0) >= 5) {
      reasons.push('与目标场景部分贴合');
    }

    if ((dims.documentation || 0) >= 7) reasons.push('文档较完整，上手成本较低');
    if ((dims.license || 0) >= 8) reasons.push(`许可证 ${repo.license?.spdx_id || '友好'}`);
    if ((dims.compatibility || 0) >= 7) reasons.push('组件兼容性较好，适合入栈');
    if ((dims.updateFrequency || 0) >= 7) reasons.push('维护活跃');
    if (/(docker|vercel|netlify|fastapi|next|starter|boilerplate|template)/i.test(text)) reasons.push('更适合快速验证');
    if (entrepreneurProfile.teamStack && entrepreneurProfile.teamStack !== 'Mixed' && String(repo.language || '').toLowerCase() === entrepreneurProfile.teamStack.toLowerCase()) {
      reasons.push(`贴合 ${entrepreneurProfile.teamStack} 团队技术栈`);
    }
    if (entrepreneurProfile.opsLevel === 'none' && /(docker|vercel|netlify|standalone|single binary)/i.test(text)) {
      reasons.push('部署相对简单，适合低运维团队');
    }

    if ((dims.startupFit || 0) <= 4) cautions.push('和你当前想做的方向还不算特别贴近');
    if ((dims.license || 0) <= 4) cautions.push('协议商用风险较高');
    if ((dims.security || 0) <= 4) cautions.push('在安全性和长期治理上还需要额外评估');
    if ((item?.risks || []).length > 0) cautions.push('存在需额外评估的风险项');
    if (entrepreneurProfile.opsLevel === 'none' && /(kubernetes|terraform|helm|cluster|distributed)/i.test(text)) {
      cautions.push('如果团队暂时不想投入太多运维，这类方案会更吃力');
    }

    return {
      fullName: repo.full_name || repo.name || null,
      score: score.total || 0,
      startupFit: dims.startupFit || 0,
      reasons: reasons.slice(0, 3),
      cautions: cautions.slice(0, 2),
      projectProfile,
      stageHint: parsed?.stage === 'prototype'
        ? '更适合 MVP/快速验证'
        : parsed?.stage === 'growth'
          ? '更适合生产演进'
          : '适合作为候选方案进一步验证',
      naturalLanguage: {
        whyItFits: buildWhyItFitsText(reasons, entrepreneurProfile),
        teamFit: buildTeamFitNarrative(projectProfile, entrepreneurProfile, repo),
        deliveryCost: buildDeliveryNarrative(projectProfile),
        watchouts: buildWatchoutsNarrative(cautions, projectProfile, parsed),
      },
    };
  });

  if (!enableLLM) return baseSummaries;

  const enhanced = await Promise.all(baseSummaries.map(async summary => {
    const sourceItem = topItems.find(item => (item?.repo?.full_name || item?.repo?.name) === summary.fullName);
    const assisted = await assistRecommendationNarrative({
      rawQuery,
      entrepreneurProfile,
      repo: sourceItem?.repo || {},
      summary,
    });

    return assisted
      ? {
          ...summary,
          naturalLanguage: {
            whyItFits: assisted.whyItFits || summary.naturalLanguage.whyItFits,
            teamFit: assisted.teamFit || summary.naturalLanguage.teamFit,
            deliveryCost: assisted.deliveryCost || summary.naturalLanguage.deliveryCost,
            watchouts: assisted.watchouts || summary.naturalLanguage.watchouts,
          },
        }
      : summary;
  }));

  return enhanced;
}

function inferProjectExecutionProfile(repo = {}, item = {}, entrepreneurProfile = {}) {
  const text = `${repo.name || ''} ${repo.description || ''} ${Array.isArray(repo.topics) ? repo.topics.join(' ') : ''}`.toLowerCase();
  const docScore = item?.score?.dimensions?.documentation || 0;
  const updateScore = item?.score?.dimensions?.updateFrequency || 0;

  let costLevel = '低';
  if ((repo.license?.spdx_id || '').match(/gpl|agpl/i)) costLevel = '中';
  if (/enterprise|paid|cloud only|hosted/i.test(text)) costLevel = '中';

  let deployComplexity = '简单';
  if (/(vercel|netlify|docker|fastapi|next|standalone|single binary|starter|template)/i.test(text)) deployComplexity = '极简';
  if (/(kubernetes|terraform|helm|cluster|service mesh|distributed)/i.test(text)) deployComplexity = '复杂';

  let learningCost = '中';
  if (docScore >= 7 || /(quick start|starter|template|boilerplate|easy|simple)/i.test(text)) learningCost = '低';
  if (/(distributed|microservice|operator|service mesh|event driven)/i.test(text)) learningCost = '高';

  let communityActivity = '中';
  if (updateScore >= 8) communityActivity = '高';
  if (updateScore <= 4) communityActivity = '低';

  const teamFit = entrepreneurProfile.teamStack && entrepreneurProfile.teamStack !== 'Mixed'
    ? (String(repo.language || '').toLowerCase() === entrepreneurProfile.teamStack.toLowerCase() ? '高' : '中')
    : '中';

  return {
    costLevel,
    deployComplexity,
    learningCost,
    communityActivity,
    teamFit,
  };
}

function buildWhyItFitsText(reasons = [], entrepreneurProfile = {}) {
  const pieces = [...reasons];
  if (entrepreneurProfile.painPoint === 'speed') pieces.push('更适合先把可用版本跑起来，再逐步补功能');
  if (entrepreneurProfile.painPoint === 'cost') pieces.push('对创业早期控制成本更友好');
  return pieces.filter(Boolean).slice(0, 3).join('；') || '整体上和你当前想做的方向比较贴近。';
}

function buildTeamFitNarrative(profile = {}, entrepreneurProfile = {}, repo = {}) {
  const pieces = [];
  if (entrepreneurProfile.teamStack && entrepreneurProfile.teamStack !== 'Mixed') {
    const language = repo?.language || '未知';
    pieces.push(
      String(language).toLowerCase() === entrepreneurProfile.teamStack.toLowerCase()
        ? `主语言就是 ${language}，团队接手会更顺`
        : `主语言是 ${language}，正式采用前最好先确认团队是否愿意接受这条技术线`
    );
  }
  if (profile.learningCost) pieces.push(`从现有信息看，上手门槛大致属于“${profile.learningCost}”`);
  return pieces.join('；') || '如果你的团队希望尽快上手，这个方案整体比较友好。';
}

function buildDeliveryNarrative(profile = {}) {
  const pieces = [];
  if (profile.deployComplexity) pieces.push(`部署复杂度偏“${profile.deployComplexity}”`);
  if (profile.costLevel) pieces.push(`整体投入更接近“${profile.costLevel}”成本`);
  if (profile.communityActivity) pieces.push(`社区活跃度约为“${profile.communityActivity}”`);
  return pieces.join('；') || '作为落地方案来看，整体投入和部署门槛都还算可控。';
}

function buildWatchoutsNarrative(cautions = [], profile = {}, parsed = {}) {
  const pieces = [...cautions];
  if (profile.deployComplexity === '复杂') pieces.push('如果当前不想投入太多运维，这点要特别留意');
  if (profile.learningCost === '高') pieces.push('上手和二次开发可能会比想象中更花时间');
  if (parsed?.stage === 'prototype') pieces.push('更适合先做验证版，再决定是否长期投入');
  return pieces.filter(Boolean).slice(0, 3).join('；') || '整体没有明显硬伤，但正式采用前仍建议做一次小范围验证。';
}

function normalizeEntrepreneurProfile(profile = {}) {
  return {
    startupStage: String(profile.startupStage || '').trim(),
    painPoint: String(profile.painPoint || '').trim(),
    teamStack: String(profile.teamStack || '').trim(),
    teamSize: String(profile.teamSize || '').trim(),
    opsLevel: String(profile.opsLevel || '').trim(),
  };
}

function normalizeSearchMode(value) {
  const mode = String(value || '').trim().toLowerCase();
  if (['stack', 'feature'].includes(mode)) return mode;
  return 'stack';
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}
