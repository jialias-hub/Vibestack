#!/usr/bin/env node

import http from 'node:http';
import { loadLocalEnv } from './lib/env.js';
import { recommendStack } from './lib/recommend-service.js';
import { refineSearchQuery } from './lib/refine-service.js';
import { generateVibePrompt } from './lib/prompt-service.js';
import * as GitHubAPI from './lib/github-api.js';
import * as Scoring from './lib/scoring.js';
import * as Tags from './lib/tags.js';
import * as Risk from './lib/risk.js';

loadLocalEnv();

const PORT = Number(process.env.PORT || 3002);
const HOST = process.env.HOST || '127.0.0.1';

const server = http.createServer(async (req, res) => {
  setCors(res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  try {
    if (req.url === '/health') {
      return sendJson(res, 200, { ok: true, service: 'vibestack-api' });
    }

    if (req.method === 'POST' && req.url === '/api/recommend') {
      const body = await readJson(req);
      const query = String(body?.query || '').trim();
      if (!query) return sendJson(res, 400, { error: 'query is required' });
      const result = await recommendStack(query, {
        limit: body?.limit,
        enableLLM: body?.enableLLM !== false,
        uiFilters: body?.uiFilters || {},
      });
      return sendJson(res, 200, result);
    }

    if (req.method === 'POST' && req.url === '/api/refine-query') {
      const body = await readJson(req);
      const query = String(body?.query || '').trim();
      if (!query) return sendJson(res, 400, { error: 'query is required' });
      const result = await refineSearchQuery(query, {
        enableLLM: body?.enableLLM !== false,
        uiFilters: body?.uiFilters || {},
      });
      return sendJson(res, 200, result);
    }

    if (req.method === 'POST' && req.url === '/api/prompt') {
      const body = await readJson(req);
      const startupIdea = String(body?.startupIdea || '').trim();
      if (!startupIdea) return sendJson(res, 400, { error: 'startupIdea is required' });
      const result = await generateVibePrompt({
        startupIdea,
        variantName: body?.variantName || 'standard',
        stack: body?.stack || {},
        parsedQuery: body?.parsedQuery || {},
        options: {
          enableLLM: body?.enableLLM !== false,
        },
      });
      return sendJson(res, 200, result);
    }

    if (req.method === 'POST' && req.url === '/api/repo') {
      const body = await readJson(req);
      const fullName = String(body?.fullName || '').trim();
      if (!fullName || !fullName.includes('/')) {
        return sendJson(res, 400, { error: 'fullName is required, format owner/repo' });
      }

      const [owner, repo] = fullName.split('/');
      const fullInfo = await GitHubAPI.getFullRepoInfo(owner, repo);
      const startupIdea = String(body?.startupIdea || '').trim();
      const preferredStack = body?.parsedQuery?.preferredStack || {};
      const stage = body?.parsedQuery?.stage || 'unknown';
      const score = Scoring.calculateScore(fullInfo, startupIdea, preferredStack, { stage });
      const tags = Tags.getAllTags(fullInfo.details, score);
      const risks = Risk.assessRisks(fullInfo.details, fullInfo);

      return sendJson(res, 200, {
        repo: fullInfo.details,
        fullInfo,
        score,
        tags,
        risks,
      });
    }

    return sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    return sendJson(res, 500, { error: err?.message || 'Internal server error' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`VibeStack API listening on http://${HOST}:${PORT}`);
});

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
}

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', chunk => { data += chunk; });
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}
