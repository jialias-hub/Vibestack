/**
 * GitHub API 封装 — Node.js 版
 */

const BASE_URL = 'https://api.github.com';
const CACHE_TTL_MS = 5 * 60 * 1000;
const cache = new Map();

function getToken() {
  return process.env.GITHUB_TOKEN || '';
}

async function request(endpoint) {
  const cached = getCache(endpoint);
  if (cached) return cached;

  const token = getToken();
  const headers = { 'Accept': 'application/vnd.github.v3+json', 'User-Agent': 'github-insight-mcp' };
  if (token) headers['Authorization'] = `token ${token}`;

  const url = endpoint.startsWith('http') ? endpoint : `${BASE_URL}${endpoint}`;
  const response = await fetch(url, { headers });

  if (response.status === 403) {
    const remaining = response.headers.get('X-RateLimit-Remaining');
    if (remaining === '0') {
      throw new Error('GitHub API 速率限制已用完。请配置 GITHUB_TOKEN 环境变量。');
    }
  }
  if (!response.ok) {
    throw new Error(`GitHub API 错误: ${response.status} ${response.statusText}`);
  }
  const data = await response.json();
  setCache(endpoint, data);
  return data;
}

export async function searchRepos(query, { perPage = 15 } = {}) {
  const params = new URLSearchParams({ q: query, sort: 'stars', order: 'desc', per_page: perPage });
  return request(`/search/repositories?${params}`);
}

export async function getRepoDetails(owner, repo) {
  return request(`/repos/${owner}/${repo}`);
}

export async function getContributors(owner, repo) {
  try { return await request(`/repos/${owner}/${repo}/contributors?per_page=30`); }
  catch { return []; }
}

export async function getReleases(owner, repo) {
  try { return await request(`/repos/${owner}/${repo}/releases?per_page=30`); }
  catch { return []; }
}

export async function getRecentIssues(owner, repo) {
  try {
    const since = new Date();
    since.setDate(since.getDate() - 30);
    const params = new URLSearchParams({ state: 'all', since: since.toISOString(), per_page: 30, sort: 'updated' });
    return await request(`/repos/${owner}/${repo}/issues?${params}`);
  } catch { return []; }
}

export async function getReadme(owner, repo) {
  try {
    const data = await request(`/repos/${owner}/${repo}/readme`);
    if (data.content) {
      data.decoded_content = Buffer.from(data.content, 'base64').toString('utf-8');
    }
    return data;
  } catch { return null; }
}

export async function getFullRepoInfo(owner, repo) {
  const cacheKey = `full:${owner}/${repo}`;
  const cached = getCache(cacheKey);
  if (cached) return cached;

  const [details, contributors, releases, issues, readme] = await Promise.all([
    getRepoDetails(owner, repo),
    getContributors(owner, repo),
    getReleases(owner, repo),
    getRecentIssues(owner, repo),
    getReadme(owner, repo),
  ]);
  const bundle = { details, contributors, releases, issues, readme };
  setCache(cacheKey, bundle);
  return bundle;
}

function getCache(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    cache.delete(key);
    return null;
  }
  return hit.value;
}

function setCache(key, value) {
  cache.set(key, {
    value,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });
}
