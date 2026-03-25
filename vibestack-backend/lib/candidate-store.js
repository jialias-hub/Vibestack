const fs = require('fs');
const path = require('path');

const DATA_DIR = path.resolve(__dirname, '../data');
const STORE_PATH = path.join(DATA_DIR, 'candidate-store.json');

function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    fs.writeFileSync(
      STORE_PATH,
      JSON.stringify({ candidates: [], events: [] }, null, 2),
      'utf-8',
    );
  }
}

function readStore() {
  ensureStore();
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw || '{}');
    return {
      candidates: Array.isArray(parsed.candidates) ? parsed.candidates : [],
      events: Array.isArray(parsed.events) ? parsed.events : [],
    };
  } catch {
    return { candidates: [], events: [] };
  }
}

function writeStore(store) {
  ensureStore();
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf-8');
}

function listCandidates() {
  return readStore().candidates;
}

function addCandidate(payload = {}) {
  const store = readStore();
  const fullName = String(payload.fullName || '').trim();
  if (!fullName) throw new Error('fullName is required');

  const existing = store.candidates.find(item => item.fullName === fullName);
  const now = new Date().toISOString();
  const nextItem = {
    fullName,
    repo: payload.repo || existing?.repo || null,
    sourceQuery: payload.sourceQuery || existing?.sourceQuery || '',
    searchMode: payload.searchMode || existing?.searchMode || 'stack',
    note: payload.note || existing?.note || '',
    status: payload.status || existing?.status || 'candidate',
    addedAt: existing?.addedAt || now,
    updatedAt: now,
  };

  if (existing) {
    store.candidates = store.candidates.map(item => item.fullName === fullName ? nextItem : item);
  } else {
    store.candidates.unshift(nextItem);
  }

  store.events.unshift({
    type: 'candidate_add',
    fullName,
    at: now,
    searchMode: nextItem.searchMode,
    sourceQuery: nextItem.sourceQuery,
  });
  store.events = store.events.slice(0, 500);
  writeStore(store);
  return nextItem;
}

function updateCandidate(fullName, payload = {}) {
  const store = readStore();
  const target = String(fullName || '').trim();
  const existing = store.candidates.find(item => item.fullName === target);
  if (!existing) throw new Error('candidate not found');

  const now = new Date().toISOString();
  const nextItem = {
    ...existing,
    status: payload.status || existing.status,
    note: payload.note ?? existing.note,
    updatedAt: now,
  };

  store.candidates = store.candidates.map(item => item.fullName === target ? nextItem : item);
  store.events.unshift({
    type: payload.status === 'adopted' ? 'candidate_adopt' : 'candidate_update',
    fullName: target,
    at: now,
    status: nextItem.status,
  });
  store.events = store.events.slice(0, 500);
  writeStore(store);
  return nextItem;
}

function removeCandidate(fullName) {
  const store = readStore();
  const target = String(fullName || '').trim();
  const exists = store.candidates.some(item => item.fullName === target);
  if (!exists) return false;
  store.candidates = store.candidates.filter(item => item.fullName !== target);
  store.events.unshift({
    type: 'candidate_remove',
    fullName: target,
    at: new Date().toISOString(),
  });
  store.events = store.events.slice(0, 500);
  writeStore(store);
  return true;
}

function listEvents(limit = 100) {
  return readStore().events.slice(0, limit);
}

module.exports = {
  listCandidates,
  addCandidate,
  updateCandidate,
  removeCandidate,
  listEvents,
};
