/**
 * GitHub API 封装模块
 * 封装所有 GitHub REST API v3 调用
 */

const GitHubAPI = (() => {
  const BASE_URL = 'https://api.github.com';
  const DEFAULT_VIBESTACK_API_BASE = 'http://127.0.0.1:3000';

  // Token 管理
  function getToken() {
    return localStorage.getItem('github_token') || '';
  }

  function setToken(token) {
    localStorage.setItem('github_token', token);
  }

  function removeToken() {
    localStorage.removeItem('github_token');
  }

  function getVibeStackApiBase() {
    const saved = localStorage.getItem('vibestack_api_base');
    if (!saved || saved === 'http://127.0.0.1:3002') return DEFAULT_VIBESTACK_API_BASE;
    return saved;
  }

  function setVibeStackApiBase(baseUrl) {
    localStorage.setItem('vibestack_api_base', baseUrl);
  }

  // 通用请求方法
  async function request(endpoint, options = {}) {
    const token = getToken();
    const headers = {
      'Accept': 'application/vnd.github.v3+json',
    };
    if (token) {
      headers['Authorization'] = `token ${token}`;
    }

    const url = endpoint.startsWith('http') ? endpoint : `${BASE_URL}${endpoint}`;
    const response = await fetch(url, { headers, ...options });

    if (response.status === 403) {
      const rateLimitRemaining = response.headers.get('X-RateLimit-Remaining');
      if (rateLimitRemaining === '0') {
        const resetTime = response.headers.get('X-RateLimit-Reset');
        const resetDate = new Date(resetTime * 1000);
        throw new Error(`API 速率限制已用完，将在 ${resetDate.toLocaleTimeString()} 重置。请配置 GitHub Token 以获取更高限额。`);
      }
    }

    if (!response.ok) {
      throw new Error(`GitHub API 请求失败: ${response.status} ${response.statusText}`);
    }

    return response.json();
  }

  async function requestVibeStack(path, options = {}) {
    const response = await fetch(`${getVibeStackApiBase()}${path}`, {
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      ...options,
    });

    if (!response.ok) {
      let message = `VibeStack API 请求失败: ${response.status}`;
      try {
        const errorBody = await response.json();
        if (errorBody?.error) message = errorBody.error;
      } catch {
        // ignore
      }
      throw new Error(message);
    }

    return response.json();
  }

  // 搜索仓库
  async function searchRepos(query, options = {}) {
    const { sort = 'stars', order = 'desc', perPage = 20, page = 1 } = options;
    const params = new URLSearchParams({
      q: query,
      sort,
      order,
      per_page: perPage,
      page,
    });
    return request(`/search/repositories?${params}`);
  }

  // 获取仓库详情
  async function getRepoDetails(owner, repo) {
    return request(`/repos/${owner}/${repo}`);
  }

  // 获取贡献者
  async function getContributors(owner, repo, perPage = 30) {
    try {
      return await request(`/repos/${owner}/${repo}/contributors?per_page=${perPage}`);
    } catch {
      return [];
    }
  }

  // 获取发布列表
  async function getReleases(owner, repo, perPage = 30) {
    try {
      return await request(`/repos/${owner}/${repo}/releases?per_page=${perPage}`);
    } catch {
      return [];
    }
  }

  // 获取最近 Issue（30天内）
  async function getRecentIssues(owner, repo) {
    try {
      const since = new Date();
      since.setDate(since.getDate() - 30);
      const params = new URLSearchParams({
        state: 'all',
        since: since.toISOString(),
        per_page: 30,
        sort: 'updated',
      });
      return await request(`/repos/${owner}/${repo}/issues?${params}`);
    } catch {
      return [];
    }
  }

  // 获取 README
  async function getReadme(owner, repo) {
    try {
      const data = await request(`/repos/${owner}/${repo}/readme`);
      // content 是 base64 编码的
      if (data.content) {
        data.decoded_content = atob(data.content.replace(/\n/g, ''));
      }
      return data;
    } catch {
      return null;
    }
  }

  // 获取 Rate Limit 状态
  async function getRateLimit() {
    return request('/rate_limit');
  }

  // 获取仓库语言统计
  async function getLanguages(owner, repo) {
    try {
      return await request(`/repos/${owner}/${repo}/languages`);
    } catch {
      return {};
    }
  }

  // 获取仓库的完整信息（聚合多个 API 调用）
  async function getFullRepoInfo(owner, repo) {
    const [details, contributors, releases, issues, readme] = await Promise.all([
      getRepoDetails(owner, repo),
      getContributors(owner, repo),
      getReleases(owner, repo),
      getRecentIssues(owner, repo),
      getReadme(owner, repo),
    ]);

    return {
      details,
      contributors,
      releases,
      issues,
      readme,
    };
  }

  async function recommendStack(query, options = {}) {
    return requestVibeStack('/api/recommend', {
      method: 'POST',
      body: JSON.stringify({
        query,
        limit: options.limit || 15,
        enableLLM: options.enableLLM !== false,
        uiFilters: options.uiFilters || {},
        entrepreneurProfile: options.entrepreneurProfile || {},
        searchMode: options.searchMode || 'stack',
      }),
    });
  }

  async function refineQuery(query, options = {}) {
    return requestVibeStack('/api/refine-query', {
      method: 'POST',
      body: JSON.stringify({
        query,
        enableLLM: options.enableLLM !== false,
        uiFilters: options.uiFilters || {},
        entrepreneurProfile: options.entrepreneurProfile || {},
      }),
    });
  }

  async function generatePrompt(payload) {
    return requestVibeStack('/api/prompt', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    });
  }

  async function getRepoBundle(fullName, options = {}) {
    return requestVibeStack('/api/repo', {
      method: 'POST',
      body: JSON.stringify({
        fullName,
        startupIdea: options.startupIdea || '',
        parsedQuery: options.parsedQuery || null,
      }),
    });
  }

  async function analyzeRepo(repoInput, options = {}) {
    const normalized = normalizeRepoInput(repoInput);
    return requestVibeStack('/api/repo-analyze', {
      method: 'POST',
      body: JSON.stringify({
        repoUrl: normalized.isUrl ? normalized.value : '',
        fullName: normalized.isUrl ? '' : normalized.value,
        startupIdea: options.startupIdea || '',
        parsedQuery: options.parsedQuery || null,
      }),
    });
  }

  async function getCandidates() {
    return requestVibeStack('/api/candidates', { method: 'GET' });
  }

  async function addCandidate(payload) {
    return requestVibeStack('/api/candidates', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    });
  }

  async function updateCandidate(fullName, payload) {
    return requestVibeStack(`/api/candidates/${encodeURIComponent(fullName)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload || {}),
    });
  }

  async function removeCandidate(fullName) {
    return requestVibeStack(`/api/candidates/${encodeURIComponent(fullName)}`, {
      method: 'DELETE',
    });
  }

  function normalizeRepoInput(value) {
    const raw = String(value || '').trim();
    if (!raw) throw new Error('请输入 GitHub 仓库链接或 owner/repo');
    const repoPathMatch = raw.match(/^[^/\s]+\/[^/\s]+$/);
    if (repoPathMatch) {
      return { value: raw, isUrl: false };
    }
    const urlMatch = raw.match(/github\.com\/[^/\s]+\/[^/\s?#]+/i);
    if (urlMatch) {
      return { value: raw, isUrl: true };
    }
    throw new Error('仓库输入格式无效，请输入 GitHub 链接或 owner/repo');
  }

  async function getVibeStackHealth() {
    return requestVibeStack('/health', {
      method: 'GET',
    });
  }

  return {
    getToken,
    setToken,
    removeToken,
    getVibeStackApiBase,
    setVibeStackApiBase,
    searchRepos,
    getRepoDetails,
    getContributors,
    getReleases,
    getRecentIssues,
    getReadme,
    getRateLimit,
    getLanguages,
    getFullRepoInfo,
    recommendStack,
    refineQuery,
    generatePrompt,
    getRepoBundle,
    analyzeRepo,
    getCandidates,
    addCandidate,
    updateCandidate,
    removeCandidate,
    getVibeStackHealth,
  };
})();
