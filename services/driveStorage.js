const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { google } = require('googleapis');

const LOCAL_DATA_PATH = path.join(__dirname, '..', 'data', 'the-infinite-mind-data.json');
const VALID_TOPICS = new Set([
  'triet-hoc',
  'vu-tru-hoc',
  'khong-gian-thoi-gian',
  'vat-ly',
  'y-thuc',
  'cau-hoi'
]);
const VALID_KNOWLEDGE = new Set(['cn', 'kh', 'kc']);

let cacheData = null;
let cacheTimestamp = 0;
let lastSyncedAt = null;
let writeQueue = Promise.resolve();
let driveClientCache = null;

function getCacheTtlMs() {
  const sec = Number(process.env.CACHE_TTL_SECONDS);
  return Number.isFinite(sec) && sec >= 0 ? sec * 1000 : 15000;
}

function hasDriveApiCredentials() {
  const fileId = (process.env.GOOGLE_DRIVE_FILE_ID || '').trim();
  if (!fileId) return false;
  const keyPath = (process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH || '').trim();
  const hasKeyFile = keyPath && fs.existsSync(path.resolve(keyPath));
  const hasInlineCreds =
    Boolean((process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || '').trim()) &&
    Boolean((process.env.GOOGLE_PRIVATE_KEY || '').trim());
  return Boolean(hasKeyFile || hasInlineCreds);
}

function getStorageMode() {
  const configured = (process.env.DRIVE_MODE || 'auto').trim().toLowerCase();
  if (configured === 'gas' || configured === 'api' || configured === 'local') {
    return configured;
  }
  if ((process.env.GAS_WEBHOOK_URL || '').trim()) return 'gas';
  if (hasDriveApiCredentials()) return 'api';
  return 'local';
}

function getModeLabel(mode = getStorageMode()) {
  if (mode === 'gas') return 'Google Drive (Apps Script)';
  if (mode === 'api') return 'Google Drive (API v3)';
  return 'Cục bộ (chưa cấu hình Drive)';
}

function normalizeData(raw) {
  const posts = Array.isArray(raw && raw.posts) ? raw.posts : [];
  const journal = Array.isArray(raw && raw.journal) ? raw.journal : [];

  const cleanPosts = posts
    .filter((p) => p && typeof p.id === 'number' && VALID_TOPICS.has(p.t) && typeof p.h === 'string' && Array.isArray(p.v) && p.v.length > 0)
    .map((p) => ({
      id: p.id,
      t: p.t,
      k: VALID_KNOWLEDGE.has(p.k) ? p.k : 'cn',
      tags: Array.isArray(p.tags) ? p.tags.map((s) => String(s).trim()).filter(Boolean) : [],
      h: String(p.h).trim(),
      s: typeof p.s === 'string' ? p.s : '',
      links: Array.isArray(p.links) ? p.links.map(Number).filter(Number.isFinite) : [],
      v: p.v.map((ver, idx) => ({
        l: typeof ver.l === 'string' && ver.l.trim() ? ver.l.trim() : `Phiên bản ${idx + 1}`,
        x: typeof ver.x === 'string' ? ver.x : '',
        from: ver.from == null ? null : Number(ver.from),
        why: typeof ver.why === 'string' ? ver.why : '',
        ms: Boolean(ver.ms),
        at: typeof ver.at === 'string' ? ver.at : ''
      }))
    }));

  const cleanJournal = journal
    .filter((j) => j && typeof j.d === 'string')
    .map((j, idx) => ({
      id: typeof j.id === 'number' ? j.id : Date.now() + idx,
      d: j.d,
      i1: j.i1 || '',
      i2: j.i2 || '',
      i3: j.i3 || '',
      i4: j.i4 || '',
      i5: j.i5 || ''
    }));

  return { journal: cleanJournal, posts: cleanPosts };
}

async function readSeedData() {
  try {
    const raw = await fsp.readFile(LOCAL_DATA_PATH, 'utf-8');
    return normalizeData(JSON.parse(raw));
  } catch (err) {
    return { journal: [], posts: [] };
  }
}

function getDriveApiClient() {
  if (driveClientCache) return driveClientCache;

  const keyPath = (process.env.GOOGLE_SERVICE_ACCOUNT_KEY_PATH || '').trim();
  const email = (process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL || '').trim();
  const privateKey = (process.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n').trim();

  let auth;
  if (email && privateKey) {
    auth = new google.auth.GoogleAuth({
      credentials: {
        client_email: email,
        private_key: privateKey
      },
      scopes: ['https://www.googleapis.com/auth/drive']
    });
  } else if (keyPath && fs.existsSync(path.resolve(keyPath))) {
    auth = new google.auth.GoogleAuth({
      keyFile: path.resolve(keyPath),
      scopes: ['https://www.googleapis.com/auth/drive']
    });
  } else {
    throw new Error('Thiếu thông tin xác thực Google Service Account trong .env hoặc file service-account.json.');
  }

  driveClientCache = google.drive({ version: 'v3', auth });
  return driveClientCache;
}

async function readFromDriveApi() {
  const fileId = (process.env.GOOGLE_DRIVE_FILE_ID || '').trim();
  if (!fileId) {
    throw new Error('Thiếu GOOGLE_DRIVE_FILE_ID trong file .env.');
  }
  const drive = getDriveApiClient();
  const res = await drive.files.get(
    { fileId, alt: 'media', supportsAllDrives: true },
    { responseType: 'text' }
  );

  let parsed = null;
  if (typeof res.data === 'string') {
    const trimmed = res.data.trim();
    parsed = trimmed ? JSON.parse(trimmed) : null;
  } else if (res.data && typeof res.data === 'object') {
    parsed = res.data;
  }

  const normalized = normalizeData(parsed);
  if (normalized.posts.length === 0 && (!parsed || !Array.isArray(parsed.posts) || parsed.posts.length === 0)) {
    const seed = await readSeedData();
    if (seed.posts.length > 0) {
      await writeToDriveApi(seed);
      return seed;
    }
  }
  return normalized;
}

async function writeToDriveApi(data) {
  const fileId = (process.env.GOOGLE_DRIVE_FILE_ID || '').trim();
  if (!fileId) {
    throw new Error('Thiếu GOOGLE_DRIVE_FILE_ID trong file .env.');
  }
  const drive = getDriveApiClient();
  await drive.files.update({
    fileId,
    supportsAllDrives: true,
    media: {
      mimeType: 'application/json',
      body: JSON.stringify(data, null, 2)
    }
  });
}

async function readFromGas() {
  const url = (process.env.GAS_WEBHOOK_URL || '').trim();
  if (!url) {
    throw new Error('Thiếu GAS_WEBHOOK_URL trong file .env.');
  }
  const res = await fetch(url, { method: 'GET', redirect: 'follow' });
  if (!res.ok) {
    throw new Error(`Không đọc được từ Google Apps Script (HTTP ${res.status}).`);
  }
  const json = await res.json();
  if (json && json.ok === false) {
    throw new Error(json.error || 'Google Apps Script trả về lỗi khi đọc dữ liệu.');
  }
  const payload = json && json.data ? json.data : json;
  const normalized = normalizeData(payload);

  // Tự động khởi tạo 31 bài mẫu lên Drive nếu file trên Drive đang trống
  if (normalized.posts.length === 0) {
    const seed = await readSeedData();
    if (seed.posts.length > 0) {
      await writeToGas(seed);
      return seed;
    }
  }
  return normalized;
}

async function writeToGas(data) {
  const url = (process.env.GAS_WEBHOOK_URL || '').trim();
  if (!url) {
    throw new Error('Thiếu GAS_WEBHOOK_URL trong file .env.');
  }
  const secret = (process.env.GAS_SECRET || '').trim();
  const res = await fetch(url, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ secret, data })
  });
  if (!res.ok) {
    throw new Error(`Không ghi được lên Google Apps Script (HTTP ${res.status}).`);
  }
  const json = await res.json();
  if (json && json.ok === false) {
    throw new Error(json.error || 'Google Apps Script từ chối ghi dữ liệu.');
  }
}

async function readFromLocal() {
  const data = await readSeedData();
  return data;
}

async function writeToLocal(data) {
  await fsp.mkdir(path.dirname(LOCAL_DATA_PATH), { recursive: true });
  await fsp.writeFile(LOCAL_DATA_PATH, JSON.stringify(data, null, 2), 'utf-8');
}

async function loadData({ forceRefresh = false } = {}) {
  const now = Date.now();
  if (!forceRefresh && cacheData && now - cacheTimestamp < getCacheTtlMs()) {
    return cacheData;
  }

  const mode = getStorageMode();
  let data;
  if (mode === 'gas') {
    data = await readFromGas();
  } else if (mode === 'api') {
    data = await readFromDriveApi();
  } else {
    data = await readFromLocal();
  }

  cacheData = data;
  cacheTimestamp = Date.now();
  lastSyncedAt = new Date().toISOString();
  return data;
}

function saveData(nextData) {
  const clean = normalizeData(nextData);
  const task = writeQueue.then(async () => {
    const mode = getStorageMode();
    if (mode === 'gas') {
      await writeToGas(clean);
    } else if (mode === 'api') {
      await writeToDriveApi(clean);
    } else {
      await writeToLocal(clean);
    }
    cacheData = clean;
    cacheTimestamp = Date.now();
    lastSyncedAt = new Date().toISOString();
    return clean;
  });
  writeQueue = task.catch(() => {});
  return task;
}

function mutateData(mutator) {
  const task = writeQueue.then(async () => {
    const current = await loadData({ forceRefresh: true });
    const clone = JSON.parse(JSON.stringify(current));
    const result = await mutator(clone);
    const mode = getStorageMode();
    const clean = normalizeData(clone);
    if (mode === 'gas') {
      await writeToGas(clean);
    } else if (mode === 'api') {
      await writeToDriveApi(clean);
    } else {
      await writeToLocal(clean);
    }
    cacheData = clean;
    cacheTimestamp = Date.now();
    lastSyncedAt = new Date().toISOString();
    return { data: clean, result };
  });
  writeQueue = task.catch(() => {});
  return task;
}

function getMeta() {
  const mode = getStorageMode();
  return {
    mode,
    modeLabel: getModeLabel(mode),
    driveConnected: mode === 'gas' || mode === 'api',
    lastSyncedAt,
    hasAdminPassword: Boolean((process.env.ADMIN_PASSWORD || '').trim())
  };
}

module.exports = {
  VALID_TOPICS,
  VALID_KNOWLEDGE,
  getStorageMode,
  getModeLabel,
  getMeta,
  normalizeData,
  loadData,
  saveData,
  mutateData
};
