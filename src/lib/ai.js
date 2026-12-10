// AI Proxy 客戶端；Proxy 未設定或離線時改用本機規則解析（不會卡住使用者）
import { CONFIG } from './config.js';
import { ymd, addDays } from './dates.js';
import { accessToken } from './google.js';

export const FOLDER_HINTS = [
  { key: 'meeting', label: '4-1 行前會議記錄', words: ['開會', '會議', '會議記錄', '週會', 'meet', 'meeting'] },
  { key: 'drama', label: '1-4 戲劇素材', words: ['劇本', '戲劇', '短劇', '約拿', '大衛', '歌利亞', '撒瑪利亞', '台詞'] },
  { key: 'lesson', label: '1-1 正式教案與流程表', words: ['教案', '流程', '流程表', '課程', '品格營', 'vbs'] },
  { key: 'worship', label: '07 敬拜詩歌與樂譜', words: ['敬拜', '詩歌', '樂譜', '歌詞', '和弦', '譜'] },
  { key: 'finance', label: '05 財務預算與司庫單據', words: ['收據', '單據', '發票', '收支', '預算', '5-2', '5-3', '報帳'] },
  { key: 'admin', label: '03 隊務行政與後勤', words: ['行程', '機票', '住宿', '緊急聯絡', '保險', '行政'] },
];
const STOP = ['肯亞短宣', '肯亞', '短宣', '資料', '檔案', '文件', '的', '給我', '找', '查', '幫我', '一下', '昨天', '今天', '前天', '上週', '本週', '這週', '上星期', '這星期', '最近'];

export function localParse(query, today = new Date()) {
  const s = query.trim();
  let dateFrom = null; let dateTo = null;
  const rel = { 今天: 0, 昨天: -1, 前天: -2, 大前天: -3 };
  for (const [w, n] of Object.entries(rel)) if (s.includes(w)) { dateFrom = dateTo = ymd(addDays(today, n)); }
  const nAgo = s.match(/(\d+)\s*天前/);
  if (nAgo) dateFrom = dateTo = ymd(addDays(today, -Number(nAgo[1])));
  if (/上週|上星期|上禮拜/.test(s)) {
    const dow = (today.getDay() + 6) % 7; // 週一=0
    dateFrom = ymd(addDays(today, -dow - 7)); dateTo = ymd(addDays(today, -dow - 1));
  } else if (/本週|這週|這星期|這禮拜/.test(s)) {
    const dow = (today.getDay() + 6) % 7;
    dateFrom = ymd(addDays(today, -dow)); dateTo = ymd(today);
  } else if (/最近/.test(s)) { dateFrom = ymd(addDays(today, -14)); dateTo = ymd(today); }
  const md = s.match(/(\d{1,2})\s*[/月]\s*(\d{1,2})\s*日?/);
  if (md && !/^5-[23]/.test(s)) {
    const m = Number(md[1]); const d = Number(md[2]);
    let y = today.getFullYear();
    if (m > today.getMonth() + 2) y -= 1; // 例：1 月查 12/7 → 去年
    dateFrom = dateTo = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  const hit = FOLDER_HINTS.find((h) => h.words.some((w) => s.toLowerCase().includes(w)));
  const receipt = s.match(/5-([23])/);
  let folder = hit?.key || null;
  if (receipt) folder = receipt[1] === '2' ? 'receiptPre' : 'receiptLocal';

  let rest = s.replace(/\d+\s*天前/g, ' ').replace(/(\d{1,2})\s*[/月]\s*(\d{1,2})\s*日?/g, ' ').replace(/5-[23]/g, ' ');
  STOP.forEach((w) => { rest = rest.replaceAll(w, ' '); });
  const folderWords = hit ? hit.words : [];
  folderWords.filter((w) => !['約拿', '大衛', '歌利亞', '撒瑪利亞'].includes(w)).forEach((w) => { rest = rest.replaceAll(w, ' '); });
  rest = rest.replace(/[與和及的]/g, ' ');
  const keywords = rest.split(/[\s，,、]+/).map((x) => x.trim()).filter((x) => x.length >= 1 && !folderWords.includes(x));
  // 劇本名稱本身就是好關鍵字
  ['約拿', '大衛', '歌利亞', '撒瑪利亞'].forEach((n) => s.includes(n) && !keywords.includes(n) && keywords.push(n));
  return { dateFrom, dateTo, keywords: [...new Set(keywords)].slice(0, 4), folder, explain: '本機規則解析', source: 'local' };
}

async function post(url, body, timeoutMs = 20000) {
  if (!CONFIG.ai.enabled) throw new Error('AI Proxy 尚未設定');
  if (!navigator.onLine) throw new Error('目前離線');
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(accessToken() ? { Authorization: `Bearer ${accessToken()}` } : {}) },
      body: JSON.stringify(body), signal: ctrl.signal,
    });
    if (!res.ok) {
      let detail = '';
      try { detail = (await res.json()).error || ''; } catch { /* ignore */ }
      throw new Error(`AI Proxy ${res.status}${detail ? `：${detail}` : ''}`);
    }
    return await res.json();
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('AI 回應逾時，請稍後再試');
    throw e;
  } finally { clearTimeout(t); }
}

export async function parseQuery(query) {
  try {
    const r = await post(CONFIG.ai.search, { action: 'parse', query, today: ymd(), folders: FOLDER_HINTS.map(({ key, label }) => ({ key, label })) });
    return { ...localParse(query), ...r, source: 'gemini' };
  } catch {
    return localParse(query);
  }
}

export async function summarize(query, docs) {
  try {
    const r = await post(CONFIG.ai.search, { action: 'summarize', query, docs }, 30000);
    return r.summary || '';
  } catch { return ''; }
}

export async function ocrReceipt(imageBase64, mimeType = 'image/jpeg') {
  return post(CONFIG.ai.ocr, { imageBase64, mimeType }, 40000);
}
