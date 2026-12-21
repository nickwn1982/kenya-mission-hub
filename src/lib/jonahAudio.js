// 《約拿與大魚》三語音檔：從 Drive 戲劇資料夾找檔 → 下載存進 IndexedDB → 離線播放
// 音檔本體不進程式碼 repo，放在隊上共用 Drive（1-4_戲劇素材／約拿與大魚Jonah_and_the_Fish），
// 權限跟 Drive 一致；下載後存在裝置本機，馬賽營會無電無網也能播。
import { USE_MOCK, CONFIG } from './config.js';
import { google, AuthError } from './google.js';
import { db, emitDbChange } from './db.js';
import { JONAH_LANGS, classifyJonahAudio } from './jonahAudioMeta.js';

export { JONAH_LANGS };

const AUDIO_MIME_Q = "(mimeType contains 'audio/' or name contains '.mp3' or name contains '.m4a')";

/** 已下載到裝置的音檔：{ zh: {...}, en: {...}, sw: {...} }（沒有的語言不會出現） */
export async function localJonahAudio() {
  const rows = await db.all('audio').catch(() => []);
  const out = {};
  rows.forEach((r) => { if (r?.blob) out[r.lang] = r; });
  return out;
}

/**
 * 在 Drive 找三語音檔，回傳 { zh: file, en: file, sw: file }（同語言多個版本取最新修改）。
 * 先限定在戲劇資料夾（含子資料夾）內找；找不到再用完整檔名全 Drive 找（避免資料夾設定不同就失效）。
 */
export async function findJonahAudio() {
  if (USE_MOCK) return {};
  const pick = (files) => {
    const out = {};
    files
      .filter((f) => classifyJonahAudio(f.name))
      .sort((a, b) => String(b.modifiedTime || '').localeCompare(String(a.modifiedTime || '')))
      .forEach((f) => { const k = classifyJonahAudio(f.name); if (!out[k]) out[k] = f; });
    return out;
  };
  let found = {};
  const dramaId = CONFIG.folders.drama;
  if (dramaId) {
    const ids = await google.descendantFolders(dramaId, 3).catch(() => [dramaId]);
    const files = await google.list(
      `(${ids.slice(0, 60).map((id) => `'${id}' in parents`).join(' or ')}) and ${AUDIO_MIME_Q} and (name contains '約拿' or name contains 'Jonah')`,
      { pageSize: 100 },
    ).catch((e) => { if (e instanceof AuthError) throw e; return []; });
    found = pick(files);
  }
  if (Object.keys(found).length < JONAH_LANGS.length) {
    const files = await google.list(
      `${AUDIO_MIME_Q} and (name contains '約拿與大魚_中文' or name contains '約拿與大魚_English' or name contains '約拿與大魚_Kiswahili')`,
      { pageSize: 50 },
    ).catch((e) => { if (e instanceof AuthError) throw e; return []; });
    found = { ...pick(files), ...found };
  }
  return found;
}

/** 下載單一語言音檔存進裝置（onProgress: 0~1，無法得知總量時傳 null） */
export async function downloadJonahAudio(lang, file, onProgress = () => {}) {
  try { await navigator.storage?.persist?.(); } catch { /* iOS 可能不支援，忽略 */ }
  const blob = await google.downloadWithProgress(file.id, onProgress);
  if (!blob.size) throw new Error('下載到的音檔是空的，請稍後再試');
  const row = {
    lang,
    blob: blob.type ? blob : new Blob([blob], { type: 'audio/mpeg' }),
    name: file.name,
    driveId: file.id,
    modifiedTime: file.modifiedTime || '',
    size: blob.size,
    downloadedAt: new Date().toISOString(),
  };
  await db.put('audio', row);
  emitDbChange();
  return row;
}

/** 一次下載三語（離線包同步時呼叫）；單一語言失敗不中斷其他語言，回傳成功語言清單 */
export async function downloadAllJonahAudio(onProgress = () => {}) {
  const remote = await findJonahAudio();
  const done = [];
  for (const { key, label } of JONAH_LANGS) {
    if (!remote[key]) continue;
    onProgress(label);
    try {
      await downloadJonahAudio(key, remote[key]);
      done.push(key);
    } catch (e) {
      console.warn('約拿音檔下載失敗', label, e);
    }
  }
  return done;
}

export async function deleteJonahAudio(lang) {
  await db.del('audio', lang);
  emitDbChange();
}
