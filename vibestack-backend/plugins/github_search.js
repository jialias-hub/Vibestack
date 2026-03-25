// VibeStack GitHub 搜索插件（集成二进制评估）
const { exec } = require('child_process');
const util = require('util');
const execPromise = util.promisify(exec);
const BinaryEvaluator = require('./binary_evaluator');

let iflowAvailable = null;
let iflowWarningPrinted = false;

function normalizeRequirements(input) {
  if (typeof input === 'string') {
    return buildRequirementsFromText(input);
  }

  const requirements = {
    rawInput: input?.rawInput || input?.query || input?.requirement || 'ai',
    techStack: Array.isArray(input?.techStack) ? input.techStack : [],
    functionKeywords: Array.isArray(input?.functionKeywords) ? input.functionKeywords : [],
    deployRequire: Array.isArray(input?.deployRequire) ? input.deployRequire : [],
    licensePrefer: input?.licensePrefer || null,
  };

  if (requirements.techStack.length === 0 && requirements.functionKeywords.length === 0) {
    return buildRequirementsFromText(requirements.rawInput);
  }

  return requirements;
}

function buildRequirementsFromText(text = '') {
  const rawInput = String(text || '').trim() || 'ai';
  const lower = rawInput.toLowerCase();
  const techStack = [];
  const functionKeywords = [];
  const deployRequire = [];

  const techMap = {
    python: ['python', 'py', 'fastapi', 'django'],
    javascript: ['javascript', 'js', 'node', 'nodejs', 'express'],
    typescript: ['typescript', 'ts', 'next.js', 'nestjs'],
    go: ['go', 'golang'],
  };

  Object.entries(techMap).forEach(([tech, aliases]) => {
    if (aliases.some((alias) => lower.includes(alias))) techStack.push(tech);
  });

  const keywordGroups = [
    { trigger: /数据抓取|网页抓取|数据采集|网页采集|爬虫/i, values: ['web scraping', 'scraper', 'crawler', 'data extraction'] },
    { trigger: /rag|知识库|检索增强/i, values: ['rag', 'knowledge base', 'retrieval augmented'] },
    { trigger: /管理后台|后台|dashboard|admin/i, values: ['admin', 'dashboard', 'management'] },
    { trigger: /登录|鉴权|权限|auth|oauth/i, values: ['auth', 'authentication', 'oauth'] },
    { trigger: /客服|chatbot|聊天/i, values: ['chatbot', 'customer support', 'conversation'] },
  ];

  keywordGroups.forEach((group) => {
    if (group.trigger.test(rawInput)) functionKeywords.push(...group.values);
  });

  if (/docker|容器|自部署|私有化/i.test(rawInput)) {
    deployRequire.push('docker', 'self-hosted');
  }

  if (/mit/i.test(rawInput)) return { rawInput, techStack, functionKeywords, deployRequire, licensePrefer: 'MIT' };
  if (/apache/i.test(rawInput)) return { rawInput, techStack, functionKeywords, deployRequire, licensePrefer: 'Apache-2.0' };

  return {
    rawInput,
    techStack: [...new Set(techStack)],
    functionKeywords: [...new Set(functionKeywords)],
    deployRequire: [...new Set(deployRequire)],
    licensePrefer: null,
  };
}

function buildSearchQuery(requirements, minStars) {
  const terms = [];
  if (requirements.functionKeywords.length > 0) {
    terms.push(requirements.functionKeywords.slice(0, 3).join(' '));
  } else {
    terms.push(requirements.rawInput);
  }

  if (requirements.techStack.length > 0) {
    const primaryTech = requirements.techStack[0];
    if (primaryTech === 'python') terms.push('language:python');
    if (primaryTech === 'javascript') terms.push('language:javascript');
    if (primaryTech === 'typescript') terms.push('language:typescript');
    if (primaryTech === 'go') terms.push('language:go');
  }

  terms.push(`stars:>=${minStars}`);
  return terms.filter(Boolean).join(' ');
}

async function searchViaIfLow(query) {
  const available = await checkIfLowAvailable();
  if (!available) {
    throw new Error('iflow CLI 不可用');
  }
  const mcpCommand = `iflow mcp call github search_repositories --q ${JSON.stringify(query)}`;
  const { stdout } = await execPromise(mcpCommand);
  const result = JSON.parse(stdout);
  return result.items || [];
}

async function checkIfLowAvailable() {
  if (typeof iflowAvailable === 'boolean') return iflowAvailable;
  try {
    await execPromise('command -v iflow');
    iflowAvailable = true;
  } catch {
    iflowAvailable = false;
  }
  return iflowAvailable;
}

async function searchViaGitHubRest(query) {
  const token = process.env.GITHUB_TOKEN || '';
  const authHeader = token ? ` -H "Authorization: token ${token}"` : '';
  const searchUrl = `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&sort=stars&order=desc&per_page=30`;
  const { stdout } = await execPromise(`curl -s${authHeader} -H "Accept: application/vnd.github+json" "${searchUrl}"`);
  const result = JSON.parse(stdout || '{}');
  return result.items || [];
}

async function githubSearch(input, minStars = 100) {
  const requirements = normalizeRequirements(input);
  const query = buildSearchQuery(requirements, minStars);

  let rawProjects = [];
  let searchSource = 'iflow';
  try {
    rawProjects = await searchViaIfLow(query);
  } catch (error) {
    if (!iflowWarningPrinted) {
      console.warn('iflow 不可用，已自动回退到 GitHub REST 搜索。');
      iflowWarningPrinted = true;
    }
    rawProjects = await searchViaGitHubRest(query);
    searchSource = 'github_rest';
  }

  const evaluator = new BinaryEvaluator(process.env.GITHUB_TOKEN);
  const evaluatedProjects = await evaluator.evaluateProjects(rawProjects, requirements);
  const filteredProjects = evaluator.filterByVector(evaluatedProjects);

  return {
    success: true,
    query,
    requirements,
    searchSource,
    projects: filteredProjects.length > 0 ? filteredProjects : evaluatedProjects,
  };
}

module.exports = {
  execute: githubSearch,
  githubSearch,
};
