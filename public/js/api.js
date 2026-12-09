import { state } from './state.js';

const SNAPSHOT_KEY = 'tim.lastSnapshot.v2';

export function saveOfflineSnapshot(data, meta) {
  try {
    localStorage.setItem(
      SNAPSHOT_KEY,
      JSON.stringify({ savedAt: Date.now(), data, meta })
    );
  } catch {}
}

export function readOfflineSnapshot() {
  try {
    return JSON.parse(localStorage.getItem(SNAPSHOT_KEY) || 'null');
  } catch {
    return null;
  }
}

export async function apiFetch(url, opts = {}) {
  const headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
  if (state.adminKey) headers['x-admin-key'] = state.adminKey;

  const res = await fetch(url, Object.assign({}, opts, { headers }));
  const body = await res.json().catch(() => ({}));

  if (!res.ok || body.ok === false) {
    const err = new Error(body.error || 'Lỗi kết nối máy chủ (' + res.status + ')');
    err.status = res.status;
    throw err;
  }
  return body;
}

export function clearAdminSession() {
  state.adminKey = '';
  try {
    sessionStorage.removeItem('tim.adminKey');
  } catch {}
}

export function handleAuthFailure(err, onRequireLogin) {
  if (err && err.status === 401) {
    clearAdminSession();
    if (typeof onRequireLogin === 'function') onRequireLogin();
    return true;
  }
  return false;
}
