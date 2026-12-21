// 資料服務層：同一組介面，展示模式走假資料、真實模式走 Google API；離線時優先讀 IndexedDB 離線包
import { USE_MOCK, CONFIG } from './config.js';
import { google } from './google.js';
import { db } from './db.js';
import { htmlToBlocks, textToBlocks } from './docparse.js';
import { READABLE_MIMES, fileToBlocks } from './fileparse.js';
import { parseQuery, summarize } from './ai.js';
import { MOCK_FOLDERS, MOCK_FILES, MOCK_SCRIPTS, MOCK_WORSHIP } from './mock.js';

const DOC = 'application/vnd.google-apps.document';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const folderCache = new Map();

async function foldersFor(key) {
  const id = CONFIG.folders[key];
  if (!id) return [];
  if (!folderCache.has(id)) folderCache.set(id, google.descendantFolders(id, 3).catch(() => [id]));
  return folderCache.get(id);
}

/** 00_～07_ 資料夾與可編輯狀態（直接反映登入者 Drive 權限） */
export async function folderOverview() {
  if (USE_MOCK) { await sleep(200); return MOCK_FOLDERS; }
  const kids = await google.children(CONFIG.folders.root, "mimeType='application/vnd.google-apps.folder'");
  return kids.filter((f) => /^0\d_/.test(f.name)).sort((a, b) => a.name.localeCompare(b.name))
    .map((f) => ({ id: f.id, name: f.name, canEdit: !!f.capabilities?.canEdit, link: f.webViewLink }));
}

/** 自然語言搜尋：AI（或本機規則）解析 → 以使用者自己的 Token 查 Drive */
export async function nlSearch(query) {
  const parsed = await parseQuery(query);
  let results;
  if (USE_MOCK) {
    await sleep(350);
    results = MOCK_FILES.filter((f) => {
      const day = f.modifiedTime.slice(0, 10);
      const dateOk = !parsed.dateFrom || (day >= parsed.dateFrom && day <= (parsed.dateTo || parsed.dateFrom));
      const folderOk = !parsed.folder || f.folder === parsed.folder || (parsed.folder === 'finance' && f.folder.startsWith('receipt'));
      const kwOk = !parsed.keywords.length || parsed.keywords.some((k) => f.name.includes(k) || f.snippet.includes(k));
      return dateOk && folderOk && (kwOk || (parsed.folder && !parsed.keywords.length) || (parsed.dateFrom && parsed.folder));
    }).map((f) => ({ ...f, webViewLink: '#', summary: f.snippet }));
    return { parsed, results, summary: results.length ? `（展示模式）找到 ${results.length} 筆：${results.map((r) => r.summary).join(' ')}` : '' };
  }
  let folderIds = [];
  if (parsed.folder === 'finance') folderIds = [...(await foldersFor('receiptPre')), ...(await foldersFor('receiptLocal')), CONFIG.folders.finance];
  else if (parsed.folder) folderIds = await foldersFor(parsed.folder);
  results = await google.search({ keywords: parsed.keywords, dateFrom: parsed.dateFrom, dateTo: parsed.dateTo, folderIds: folderIds.filter(Boolean) });
  // 放寬：有日期與資料夾但查無 → 去掉關鍵字再查一次
  if (!results.length && parsed.keywords.length && (parsed.dateFrom || folderIds.length)) {
    results = await google.search({ keywords: [], dateFrom: parsed.dateFrom, dateTo: parsed.dateTo, folderIds });
  }
  let summary = '';
  const docs = results.filter((r) => r.mimeType === DOC).slice(0, 3);
  if (docs.length && CONFIG.ai.enabled) {
    const texts = await Promise.all(docs.map(async (d) => ({ name: d.name, text: (await google.exportDoc(d.id, 'text/plain').catch(() => '')).slice(0, 4000) })));
    summary = await summarize(query, texts);
  }
  return { parsed, results, summary };
}

/** 劇本與教案清單（1-1、1-4 內的 Google 文件／Word／PDF，排除影片、簡報、音檔） */
export async function listReadables() {
  if (USE_MOCK) {
    await sleep(150);
    return MOCK_FILES.filter((f) => ['drama', 'lesson'].includes(f.folder)).map((f) => ({ id: f.id, name: f.name, group: f.folder, modifiedTime: f.modifiedTime }));
  }
  const out = [];
  for (const key of ['drama', 'lesson']) {
    const ids = await foldersFor(key);
    if (!ids.length) continue;
    const mimeQ = READABLE_MIMES.map((m) => `mimeType='${m}'`).join(' or ');
    const files = await google.list(`(${ids.slice(0, 60).map((id) => `'${id}' in parents`).join(' or ')}) and (${mimeQ})`, { pageSize: 200, orderBy: 'name' });
    files.forEach((f) => out.push({ id: f.id, name: f.name, group: key, mimeType: f.mimeType, size: Number(f.size || 0), modifiedTime: f.modifiedTime }));
  }
  return out;
}

/** 讀取文件區塊：離線包優先，其次即時匯出 */
export async function loadDoc(id, title, mimeType = DOC) {
  const cached = await db.get('pack', id);
  if (cached?.blocks && (!navigator.onLine || USE_MOCK || cached.fresh)) return { ...cached, offline: true };
  if (USE_MOCK) { await sleep(150); return { id, ...MOCK_SCRIPTS[id], offline: false }; }
  try {
    if (mimeType === DOC) return { id, title, blocks: htmlToBlocks(await google.exportDoc(id, 'text/html')), offline: false };
    return { id, title, blocks: await fileToBlocks(await google.download(id), mimeType), offline: false };
  } catch (e) {
    if (cached?.blocks) return { ...cached, offline: true };
    throw e;
  }
}

/** 敬拜詩歌清單：Docs（歌詞/和弦）、PDF、圖片 */
// 敬拜譜面只列正式使用版本：備份區（99_／備份／備用）資料夾不列入、不進離線包
async function worshipFolderIds() {
  const root = CONFIG.folders.worship;
  if (!root) return [];
  const ids = [root];
  let frontier = [root];
  for (let d = 0; d < 3 && frontier.length; d++) {
    const chunk = frontier.slice(0, 40).map((id) => `'${id}' in parents`).join(' or ');
    const subs = await google.list(`(${chunk}) and mimeType='application/vnd.google-apps.folder'`, { pageSize: 200 });
    frontier = subs.filter((f) => !/^(99_|.*備份|.*備用)/.test(f.name)).map((f) => f.id);
    ids.push(...frontier);
  }
  return ids;
}

export async function listWorship() {
  if (USE_MOCK) { await sleep(100); return MOCK_WORSHIP.map((w) => ({ id: w.id, name: w.title, mimeType: DOC })); }
  const ids = await worshipFolderIds().catch(() => foldersFor('worship'));
  if (!ids.length) return [];
  return google.list(`(${ids.slice(0, 60).map((id) => `'${id}' in parents`).join(' or ')}) and (mimeType='${DOC}' or mimeType='application/pdf' or mimeType contains 'image/')`, { pageSize: 200, orderBy: 'name' });
}

export async function loadWorship(item) {
  const cached = await db.get('pack', item.id);
  if (cached && (!navigator.onLine || USE_MOCK)) return { ...cached, offline: true };
  if (USE_MOCK) { const w = MOCK_WORSHIP.find((x) => x.id === item.id); return { id: w.id, title: w.title, text: w.text, offline: false }; }
  try {
    if (item.mimeType === DOC) return { id: item.id, title: item.name, text: await google.exportDoc(item.id, 'text/plain'), offline: false };
    return { id: item.id, title: item.name, blob: await google.download(item.id), mimeType: item.mimeType, offline: false };
  } catch (e) {
    if (cached) return { ...cached, offline: true };
    throw e;
  }
}

export { textToBlocks };
