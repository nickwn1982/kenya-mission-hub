// Google Identity Services + Drive v3 / Sheets v4（一律使用登入者個人 Token，權限 100% 繼承 Drive 設定）
import { CONFIG } from './config.js';

const SCOPES = [
  'openid', 'email', 'profile',
  'https://www.googleapis.com/auth/drive',          // 讀取隊上共用資料夾 + 上傳單據到既有資料夾
  'https://www.googleapis.com/auth/spreadsheets',   // 收支表新增一列
].join(' ');

const TOKEN_KEY = 'kmh.token'; // localStorage：PWA 關掉重開仍保留，最長 1 小時（Google Token 本身效期）後自動失效
let tokenClient = null;
let token = null;

function loadGis() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = resolve;
    s.onerror = () => reject(new Error('無法載入 Google 登入元件（請確認網路）'));
    document.head.appendChild(s);
  });
}

function restore() {
  if (token && token.expiresAt > Date.now() + 60_000) return token;
  token = null;
  try {
    const t = JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null');
    if (t && t.expiresAt > Date.now() + 60_000) token = t;
  } catch { /* ignore */ }
  return token;
}

export function hasValidToken() { return !!restore(); }
export function accessToken() { return restore()?.access || ''; }

/** 必須由使用者點擊觸發（瀏覽器彈窗限制） */
export async function signIn({ prompt = '' } = {}) {
  await loadGis();
  return new Promise((resolve, reject) => {
    tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: CONFIG.clientId,
      scope: SCOPES,
      callback: (resp) => {
        if (resp.error) return reject(new Error(resp.error_description || resp.error));
        if (resp.scope && !resp.scope.includes('auth/drive')) {
          localStorage.setItem('kmh.needConsent', '1');
          return reject(new Error('Google 授權未勾選 Drive 權限，請重新登入並在授權畫面勾選全部權限'));
        }
        localStorage.removeItem('kmh.needConsent');
        token = { access: resp.access_token, expiresAt: Date.now() + (resp.expires_in - 30) * 1000 };
        localStorage.setItem(TOKEN_KEY, JSON.stringify(token));
        resolve(token);
      },
      error_callback: (e) => reject(new Error(e?.message || '登入已取消')),
    });
    tokenClient.requestAccessToken({ prompt: prompt || (localStorage.getItem('kmh.needConsent') ? 'consent' : '') });
  });
}

export function signOut() {
  const t = restore();
  if (t && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(t.access, () => {});
  token = null;
  localStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
}

export class AuthError extends Error { constructor(m) { super(m); this.name = 'AuthError'; } }

async function gfetch(url, opts = {}) {
  const t = restore();
  if (!t) throw new AuthError('登入已過期，請重新登入 Google');
  const res = await fetch(url, { ...opts, headers: { Authorization: `Bearer ${t.access}`, ...(opts.headers || {}) } });
  if (res.status === 401) { signOut(); throw new AuthError('登入已過期，請重新登入 Google'); }
  if (!res.ok) {
    let msg = `${res.status}`;
    try { const j = await res.json(); msg = j.error?.message || msg; } catch { /* ignore */ }
    if (/insufficient authentication scopes/i.test(msg)) {
      localStorage.setItem('kmh.needConsent', '1');
      signOut();
      throw new AuthError('Google 授權未勾選 Drive 權限：請重新登入，授權畫面出現時勾選全部權限（存取 Google Drive 與試算表）');
    }
    throw new Error(`Google API 錯誤：${msg}`);
  }
  return res;
}

const DRIVE = 'https://www.googleapis.com/drive/v3';
const FILE_FIELDS = 'id,name,mimeType,modifiedTime,createdTime,webViewLink,iconLink,size,parents,owners(displayName),capabilities(canEdit,canAddChildren)';
const q = (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

export const google = {
  async userinfo() {
    return (await gfetch('https://www.googleapis.com/oauth2/v3/userinfo')).json();
  },
  async getFile(id, fields = FILE_FIELDS) {
    return (await gfetch(`${DRIVE}/files/${id}?fields=${encodeURIComponent(fields)}&supportsAllDrives=true`)).json();
  },
  async list(query, { pageSize = 50, orderBy = 'modifiedTime desc' } = {}) {
    const p = new URLSearchParams({
      q: `${query} and trashed=false`, pageSize, orderBy, fields: `files(${FILE_FIELDS})`,
      supportsAllDrives: 'true', includeItemsFromAllDrives: 'true', corpora: 'allDrives',
    });
    return (await (await gfetch(`${DRIVE}/files?${p}`)).json()).files || [];
  },
  children(folderId, extra = '') {
    return this.list(`'${folderId}' in parents${extra ? ` and ${extra}` : ''}`, { orderBy: 'folder,name' });
  },
  /** 遞迴收集子資料夾 ID（Drive q 不支援 ancestors，只能 BFS） */
  async descendantFolders(rootId, maxDepth = 3) {
    const ids = [rootId];
    let frontier = [rootId];
    for (let d = 0; d < maxDepth && frontier.length; d++) {
      const chunk = frontier.slice(0, 40).map((id) => `'${id}' in parents`).join(' or ');
      const subs = await this.list(`(${chunk}) and mimeType='application/vnd.google-apps.folder'`, { pageSize: 200 });
      frontier = subs.map((f) => f.id);
      ids.push(...frontier);
    }
    return ids;
  },
  /** 依 AI 解析結果組 Drive 查詢 */
  async search({ keywords = [], dateFrom, dateTo, folderIds = [], mime }) {
    const parts = [];
    const kw = keywords.filter(Boolean).slice(0, 4);
    if (kw.length) parts.push(`(${kw.map((k) => `name contains '${q(k)}' or fullText contains '${q(k)}'`).join(' or ')})`);
    if (dateFrom) {
      const from = `${dateFrom}T00:00:00`;
      const to = `${dateTo || dateFrom}T23:59:59`;
      const nameDates = [dateFrom, dateFrom.replaceAll('-', ''), dateFrom.slice(5).replace('-', '')].map((s) => `name contains '${s}'`).join(' or ');
      parts.push(`((modifiedTime >= '${from}' and modifiedTime <= '${to}') or (createdTime >= '${from}' and createdTime <= '${to}') or ${nameDates})`);
    }
    if (folderIds.length) parts.push(`(${folderIds.slice(0, 60).map((id) => `'${id}' in parents`).join(' or ')})`);
    if (mime) parts.push(`mimeType contains '${q(mime)}'`);
    parts.push(`mimeType != 'application/vnd.google-apps.folder'`);
    return this.list(parts.join(' and '), { pageSize: 25 });
  },
  async exportDoc(id, mime = 'text/html') {
    return (await gfetch(`${DRIVE}/files/${id}/export?mimeType=${encodeURIComponent(mime)}`)).text();
  },
  async download(id) {
    return (await gfetch(`${DRIVE}/files/${id}?alt=media&supportsAllDrives=true`)).blob();
  },
  /** 同 download，但回報進度（onProgress: 0~1；伺服器沒給總量時傳 null） */
  async downloadWithProgress(id, onProgress = () => {}) {
    const res = await gfetch(`${DRIVE}/files/${id}?alt=media&supportsAllDrives=true`);
    const total = Number(res.headers.get('content-length') || 0);
    if (!res.body?.getReader) return res.blob();
    const reader = res.body.getReader();
    const chunks = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      got += value.length;
      onProgress(total ? Math.min(1, got / total) : null);
    }
    return new Blob(chunks, { type: res.headers.get('content-type') || 'application/octet-stream' });
  },
  /** extraMeta 例如 { appProperties: { client_tx_id } }，供斷線重試時找回已上傳的檔案 */
  async upload(blob, name, parentId, extraMeta = {}) {
    const meta = { name, parents: [parentId], mimeType: blob.type || 'image/jpeg', ...extraMeta };
    const form = new FormData();
    form.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
    form.append('file', blob);
    const res = await gfetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink', { method: 'POST', body: form });
    return res.json();
  },
  /** 依 appProperties 找檔（只會找到本 App 建立的檔案） */
  async findByAppProperty(key, value, parentId) {
    const cond = `appProperties has { key='${q(key)}' and value='${q(value)}' }`;
    return this.list(parentId ? `${cond} and '${parentId}' in parents` : cond, { pageSize: 5 });
  },
  async sheetValues(sheetId, range) {
    const r = await gfetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(range)}`);
    return (await r.json()).values || [];
  },
  /** 一次讀多個範圍；opts 例：{ valueRenderOption: 'UNFORMATTED_VALUE', dateTimeRenderOption: 'FORMATTED_STRING' } */
  async sheetBatchGet(sheetId, ranges, opts = {}) {
    const p = new URLSearchParams(opts);
    ranges.forEach((r) => p.append('ranges', r));
    const r = await gfetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values:batchGet?${p}`);
    return ((await r.json()).valueRanges || []).map((v) => v.values || []);
  },
  /** 第一個空白列（以某欄判斷，例如 '收支明細!B2:B'，startRow 為該範圍起始列號） */
  async firstEmptyRow(sheetId, colRange, startRow) {
    const vals = await this.sheetValues(sheetId, colRange);
    const idx = vals.findIndex((r) => !r || r[0] === undefined || String(r[0]).trim() === '');
    return startRow + (idx === -1 ? vals.length : idx);
  },
  /** 一次寫入多個範圍（USER_ENTERED，日期/公式依 Sheets 介面規則解析） */
  async batchUpdate(sheetId, data) {
    const r = await gfetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values:batchUpdate`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ valueInputOption: 'USER_ENTERED', data }),
    });
    return r.json();
  },
  async appendRow(sheetId, range, row) {
    const p = new URLSearchParams({ valueInputOption: 'USER_ENTERED', insertDataOption: 'INSERT_ROWS' });
    const r = await gfetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(range)}:append?${p}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ values: [row] }),
    });
    return r.json();
  },
};
