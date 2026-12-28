// 離線包（Read Offline）與單據待同步佇列（Write Offline）
import { USE_MOCK, CONFIG, OFFLINE_LIMIT_BYTES, OFFLINE_SINGLE_FILE_LIMIT } from './config.js';
import { db, emitDbChange } from './db.js';
import { google } from './google.js';
import { htmlToBlocks } from './docparse.js';
import { fileToBlocks, MIME } from './fileparse.js';
import { listReadables, listWorship } from './data.js';
import { MOCK_SCRIPTS, MOCK_WORSHIP, MOCK_EMERGENCY } from './mock.js';
import { toSheetDate } from './dates.js';
import { CATEGORIES as FUND_CATEGORIES } from './fund.js';
import { downloadAllJonahAudio } from './jonahAudio.js';
import { downloadAllWorshipVideos } from './worshipMedia.js';

const DOC = 'application/vnd.google-apps.document';
const sizeOf = (o) => (o.blob ? o.blob.size : new Blob([JSON.stringify(o.blocks || o.text || '')]).size);

// ---------------- 離線包 ----------------
export async function syncOfflinePack(onProgress = () => {}) {
  if (!USE_MOCK && !navigator.onLine) throw new Error('目前離線，請連上網路後再同步離線包');
  try { await navigator.storage?.persist?.(); } catch { /* iOS 可能不支援 */ }

  const items = [];
  const skipped = [];
  if (USE_MOCK) {
    Object.entries(MOCK_SCRIPTS).forEach(([id, s]) => items.push({ id, kind: id.startsWith('l') ? 'lesson' : 'script', title: s.title, blocks: s.blocks }));
    MOCK_WORSHIP.forEach((w) => items.push({ id: w.id, kind: 'worship', title: w.title, text: w.text }));
    items.push({ id: 'emergency', kind: 'emergency', ...MOCK_EMERGENCY });
    for (let i = 0; i < items.length; i++) { onProgress(i + 1, items.length, items[i].title); await new Promise((r) => setTimeout(r, 60)); }
  } else {
    const readables = await listReadables();
    const worship = await listWorship();
    let emergency = [];
    if (CONFIG.folders.admin) {
      const adminIds = await google.descendantFolders(CONFIG.folders.admin, 2).catch(() => [CONFIG.folders.admin]);
      emergency = await google.list(`(${adminIds.map((id) => `'${id}' in parents`).join(' or ')}) and name contains '緊急聯絡' and mimeType='${DOC}'`, { pageSize: 5 }).catch(() => []);
    }
    const jobs = [
      ...readables.map((r) => ({ id: r.id, kind: r.group === 'drama' ? 'script' : 'lesson', title: r.name, mimeType: r.mimeType || DOC, size: r.size || 0 })),
      ...worship.map((w) => ({ id: w.id, kind: 'worship', title: w.name, mimeType: w.mimeType, size: Number(w.size || 0) })),
      ...emergency.map((e) => ({ id: e.id, kind: 'emergency', title: e.name, mimeType: DOC })),
    ];
    let total = 0;
    for (let i = 0; i < jobs.length; i++) {
      const j = jobs[i];
      onProgress(i + 1, jobs.length, j.title);
      try {
        // 嚴格排除影片與大型檔案，總量控制 50MB 內（避免 iOS 清除）
        if (/video\//.test(j.mimeType)) { skipped.push({ title: j.title, reason: '影片不下載' }); continue; }
        if (j.size > OFFLINE_SINGLE_FILE_LIMIT) { skipped.push({ title: j.title, reason: '單檔超過 8MB' }); continue; }
        let item;
        if (j.mimeType === DOC) {
          item = j.kind === 'worship'
            ? { ...j, text: await google.exportDoc(j.id, 'text/plain') }
            : { ...j, blocks: htmlToBlocks(await google.exportDoc(j.id, 'text/html')) };
        } else if (j.kind !== 'worship' && (j.mimeType === MIME.docx || j.mimeType === MIME.pdf)) {
          // 劇本／教案：Word、PDF 轉成文字區塊存（體積小、可角色高亮）
          item = { ...j, blocks: await fileToBlocks(await google.download(j.id), j.mimeType) };
        } else {
          item = { ...j, blob: await google.download(j.id) };
        }
        const sz = sizeOf(item);
        if (total + sz > OFFLINE_LIMIT_BYTES) { skipped.push({ title: j.title, reason: '超過離線包 50MB 上限' }); continue; }
        total += sz;
        items.push(item);
      } catch (e) { console.warn('離線包略過', j.title, e); skipped.push({ title: j.title, reason: '下載失敗' }); }
    }
    if (!items.some((x) => x.kind === 'emergency')) items.push({ id: 'emergency', kind: 'emergency', ...MOCK_EMERGENCY });
  }
  await db.clear('pack');
  const syncedAt = new Date().toISOString();
  for (const it of items) await db.put('pack', { ...it, syncedAt, bytes: sizeOf(it) });
  // 約拿三語音檔一併下載到裝置（存 audio store，不計入離線包 50MB 上限；失敗不影響離線包）
  let audioLangs = [];
  let worshipSongs = [];
  if (!USE_MOCK) {
    onProgress(items.length, items.length, '約拿與大魚三語音檔');
    audioLangs = await downloadAllJonahAudio((label) => onProgress(items.length, items.length, `約拿音檔・${label}`)).catch(() => []);
    onProgress(items.length, items.length, '兒童營敬拜影片');
    worshipSongs = await downloadAllWorshipVideos((title) => onProgress(items.length, items.length, `敬拜影片・${title}`)).catch(() => []);
  }
  await db.put('kv', { syncedAt, count: items.length, bytes: items.reduce((a, b) => a + sizeOf(b), 0), audioLangs, worshipSongs, skipped }, 'packMeta');
  emitDbChange();
  return db.get('kv', 'packMeta');
}

export const packMeta = () => db.get('kv', 'packMeta');
export const packItems = () => db.all('pack');
export async function clearPack() { await db.clear('pack'); await db.put('kv', null, 'packMeta'); emitDbChange(); }

// ---------------- 單據 ----------------
export const RECEIPT_TARGETS = {
  pre: { key: 'receiptPre', label: '5-2 行前採購收據', stage: '行前籌備' },
  local: { key: 'receiptLocal', label: '5-3 肯亞當地支出單據', stage: '肯亞現地' },
};

export function receiptFileName(r) {
  const safe = (s) => String(s || '').replace(/[\\/:*?"<>|#%&{}$!'@`=+\s]+/g, '').slice(0, 30) || '未命名';
  const amt = Number(r.amount || 0).toString();
  return `${r.date.replaceAll('-', '')}_${safe(r.item)}_${r.currency}${amt}_${safe(r.handler)}.jpg`;
}

/**
 * 依目標試算表組出要寫入的儲存格（只寫手動欄位，跳過公式欄）
 * - 收支登記表：A 編號、J 台幣金額為 ARRAYFORMULA，不可寫入，否則會擋住陣列展開（#REF!）
 * - 公積金表：G 累計結餘為已預填的逐列公式，嚴禁寫入；分類需在下拉清單內，否則歸「其他雜項」
 * 回傳 { sheet: 'expense'|'fund', cells(row) => [{range, values}] }
 */
export function buildSheetRow(r, link) {
  const twd = r.currency === 'TWD' ? Number(r.amount) : Math.round(Number(r.amount) * Number(r.rate || CONFIG.rates[r.currency] || 0));
  const tab = CONFIG.sheets[r.ledger === 'fund' ? 'fund' : 'expense'].tab;
  if (r.ledger === 'fund') {
    // 日期｜收支類型｜分類｜項目摘要｜收入｜支出｜累計結餘｜經手人/末五碼｜憑證連結｜對帳狀態（資料自第 7 列起）
    const summary = r.currency === 'TWD' ? r.item : `${r.item}（${r.currency} ${r.amount} @${r.rate}）`;
    return {
      keyCol: `${tab}!A7:A198`, startRow: 7,
      cells: (n) => [
        { range: `${tab}!A${n}:F${n}`, values: [[toSheetDate(r.date), '支出', FUND_CATEGORIES.includes(r.category) ? r.category : '其他雜項', summary, '', twd]] },
        { range: `${tab}!H${n}:J${n}`, values: [[r.handler, link, '待核對']] },
      ],
    };
  }
  // 編號(A,公式)｜日期｜階段｜預算項目｜品項說明｜收/支｜幣別｜原幣金額｜匯率｜台幣金額(J,公式)｜經手人｜付款方式｜收據類型｜收據照片連結｜司庫登記｜財務核對｜備註
  return {
    keyCol: `${tab}!B2:B`, startRow: 2,
    cells: (n) => [
      { range: `${tab}!B${n}:I${n}`, values: [[toSheetDate(r.date), RECEIPT_TARGETS[r.target].stage, r.category || '', r.item, '支出', r.currency, Number(r.amount), r.currency === 'TWD' ? '' : Number(r.rate)]] },
      { range: `${tab}!K${n}:Q${n}`, values: [[r.handler, r.payMethod || '', r.receiptType || '收據／發票', link, false, false, 'App 快拍上傳']] },
    ],
  };
}

/** 檢查寫入權限：目標單據資料夾可新增檔案 + 05 財務資料夾 canEdit */
export async function receiptPermission(target) {
  if (USE_MOCK) return { canUpload: true, canEditFinance: true, note: '展示模式' };
  if (!navigator.onLine) {
    const cachedPerm = await db.get('kv', `perm.${target}`);
    return cachedPerm || { canUpload: true, canEditFinance: true, note: '離線中，送出後將排入待同步佇列' };
  }
  const [fin, folder] = await Promise.all([
    google.getFile(CONFIG.folders.finance, 'capabilities(canEdit)').catch(() => ({ capabilities: { canEdit: false } })),
    google.getFile(CONFIG.folders[RECEIPT_TARGETS[target].key], 'capabilities(canEdit,canAddChildren)').catch(() => ({ capabilities: {} })),
  ]);
  const perm = {
    canEditFinance: fin.capabilities?.canEdit === true,
    canUpload: folder.capabilities?.canAddChildren === true || folder.capabilities?.canEdit === true,
  };
  await db.put('kv', perm, `perm.${target}`);
  return perm;
}

/** 立即上傳；失敗或離線則寫入佇列 */
export async function submitReceipt(record, blob) {
  const item = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), record, blob, status: 'pending', fileId: null, link: null, error: null };
  if (!navigator.onLine) { await db.put('queue', item); emitDbChange(); return { queued: true, item }; }
  try {
    const done = await processQueueItem(item);
    return { queued: false, item: done };
  } catch (e) {
    item.error = e.message;
    await db.put('queue', item); emitDbChange();
    return { queued: true, item, error: e };
  }
}

/** 分兩階段：照片上傳 → 試算表寫入；任一階段失敗都保留進度可續傳 */
async function processQueueItem(item) {
  const r = item.record;
  if (USE_MOCK) {
    await new Promise((res) => setTimeout(res, 400));
    item.fileId = item.fileId || `mock-${item.id.slice(0, 6)}`; item.link = '#'; item.status = 'done';
    return item;
  }
  if (!item.fileId) {
    const up = await google.upload(item.blob, receiptFileName(r), CONFIG.folders[RECEIPT_TARGETS[r.target].key]);
    item.fileId = up.id; item.link = up.webViewLink || `https://drive.google.com/file/d/${up.id}/view`;
    item.status = 'photo-uploaded';
    await db.put('queue', item);
  }
  const sheet = CONFIG.sheets[r.ledger];
  if (sheet?.id) {
    const spec = buildSheetRow(r, item.link);
    const n = await google.firstEmptyRow(sheet.id, spec.keyCol, spec.startRow);
    await google.batchUpdate(sheet.id, spec.cells(n));
  }
  item.status = 'done';
  return item;
}

export const queueItems = async () => (await db.all('queue')).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
export const queueCount = () => db.count('queue');

export async function flushQueue(onProgress = () => {}) {
  const items = await queueItems();
  let ok = 0; const errors = [];
  for (let i = 0; i < items.length; i++) {
    onProgress(i + 1, items.length);
    const it = items[i];
    try {
      await processQueueItem(it);
      await db.del('queue', it.id); ok++;
    } catch (e) {
      it.error = e.message; await db.put('queue', it);
      errors.push(`${it.record.item}：${e.message}`);
      if (e.name === 'AuthError' || /登入/.test(e.message)) break;
    }
  }
  emitDbChange();
  return { ok, failed: items.length - ok, errors };
}

export async function removeQueueItem(id) { await db.del('queue', id); emitDbChange(); }
