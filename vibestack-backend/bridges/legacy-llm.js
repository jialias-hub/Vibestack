const path = require('path');
const { pathToFileURL } = require('url');

let legacyModulesPromise = null;

async function loadLegacyModules() {
  if (!legacyModulesPromise) {
    legacyModulesPromise = (async () => {
      const baseDir = path.resolve(__dirname, '../../vibestack-frontend/mcp-server/lib');
      const envModule = await importModule(path.join(baseDir, 'env.js'));
      envModule.loadLocalEnv?.();

      const [
        recommendModule,
        refineModule,
        promptModule,
        llmModule,
        githubApiModule,
        scoringModule,
        tagsModule,
        riskModule,
      ] = await Promise.all([
        importModule(path.join(baseDir, 'recommend-service.js')),
        importModule(path.join(baseDir, 'refine-service.js')),
        importModule(path.join(baseDir, 'prompt-service.js')),
        importModule(path.join(baseDir, 'llm-service.js')),
        importModule(path.join(baseDir, 'github-api.js')),
        importModule(path.join(baseDir, 'scoring.js')),
        importModule(path.join(baseDir, 'tags.js')),
        importModule(path.join(baseDir, 'risk.js')),
      ]);

      return {
        recommendStack: recommendModule.recommendStack,
        refineSearchQuery: refineModule.refineSearchQuery,
        assistSemanticFill: llmModule.assistSemanticFill,
        generateVibePrompt: promptModule.generateVibePrompt,
        getLLMRuntimeInfo: llmModule.getLLMRuntimeInfo,
        GitHubAPI: githubApiModule,
        Scoring: scoringModule,
        Tags: tagsModule,
        Risk: riskModule,
      };
    })();
  }

  return legacyModulesPromise;
}

async function importModule(filePath) {
  return import(pathToFileURL(filePath).href);
}

async function recommendStack(query, options = {}) {
  const legacy = await loadLegacyModules();
  return legacy.recommendStack(query, options);
}

async function refineSearchQuery(query, options = {}) {
  const legacy = await loadLegacyModules();
  return legacy.refineSearchQuery(query, options);
}

async function generateVibePrompt(payload) {
  const legacy = await loadLegacyModules();
  return legacy.generateVibePrompt(payload);
}

async function assistSemanticFill(payload) {
  const legacy = await loadLegacyModules();
  return legacy.assistSemanticFill ? legacy.assistSemanticFill(payload) : null;
}

async function getLLMRuntimeInfo() {
  const legacy = await loadLegacyModules();
  return legacy.getLLMRuntimeInfo ? legacy.getLLMRuntimeInfo() : null;
}

async function getRepoBundle({ fullName, startupIdea = '', parsedQuery = null }) {
  const legacy = await loadLegacyModules();

  if (!fullName || !String(fullName).includes('/')) {
    throw new Error('fullName is required, format owner/repo');
  }

  const [owner, repo] = String(fullName).split('/');
  const fullInfo = await legacy.GitHubAPI.getFullRepoInfo(owner, repo);
  const preferredStack = parsedQuery?.preferredStack || {};
  const stage = parsedQuery?.stage || 'unknown';
  const score = legacy.Scoring.calculateScore(fullInfo, startupIdea, preferredStack, { stage });
  const tags = legacy.Tags.getAllTags(fullInfo.details, score);
  const risks = legacy.Risk.assessRisks(fullInfo.details, fullInfo);

  return {
    repo: fullInfo.details,
    fullInfo,
    score,
    tags,
    risks,
  };
}

async function analyzeRepoInput({ repoUrl = '', fullName = '', startupIdea = '', parsedQuery = null }) {
  const normalized = normalizeRepoInput(repoUrl || fullName);
  if (!normalized) {
    throw new Error('repoUrl 或 fullName 无效，请输入 GitHub 仓库链接或 owner/repo');
  }

  const bundle = await getRepoBundle({
    fullName: normalized,
    startupIdea,
    parsedQuery,
  });

  return {
    ok: true,
    fullName: normalized,
    ...bundle,
  };
}

function normalizeRepoInput(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^[^/\s]+\/[^/\s]+$/.test(raw)) return raw;

  const match = raw.match(/github\.com\/([^/\s]+)\/([^/\s?#]+)/i);
  if (!match) return '';
  return `${match[1]}/${match[2].replace(/\.git$/i, '')}`;
}

module.exports = {
  loadLegacyModules,
  recommendStack,
  refineSearchQuery,
  assistSemanticFill,
  generateVibePrompt,
  getLLMRuntimeInfo,
  getRepoBundle,
  analyzeRepoInput,
};
