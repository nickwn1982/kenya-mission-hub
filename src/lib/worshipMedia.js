// 兒童營敬拜影片：從 Drive 找檔 → 下載存進 IndexedDB → 離線播放（比照約拿三語音檔）
// 影片放在 Drive「02_兒童營詩歌（品格營用）」，權限跟 Drive 一致；
// 下載後存在裝置本機，馬賽營會無電無網也能播（帶動唱動作、敬拜歌詞都在畫面裡）。
import { USE_MOCK } from './config.js';
import { google, AuthError } from './google.js';
import { db, emitDbChange } from './db.js';
import { WORSHIP_SONGS, classifyWorshipVideo } from './worshipMediaMeta.js';

export { WORSHIP_SONGS };

const VIDEO_MIME_Q = "(mimeType contains 'video/' or name contains '.mp4')";

/** 已下載到裝置的影片：{ shout: {...}, jesus: {...}, oneway: {...} } */
export async function localWorshipVideos() {
  const rows = await db.all('media').catch(() => []);
  const out = {};
  rows.forEach((r) => { if (r?.blob) out[r.key] = r; });
  return out;
}

/** 在 Drive 以檔名找三首影片（同首多版本取最新修改） */
export async function findWorshipVideos() {
  if (USE_MOCK) return {};
  const hints = WORSHIP_SONGS.map((s) => `name contains '${s.fileHint}'`).join(' or ');
  const files = await google.list(`${VIDEO_MIME_Q} and (${hints})`, { pageSize: 50 })
    .catch((e) => { if (e instanceof AuthError) throw e; return []; });
  const out = {};
  files
    .filter((f) => classifyWorshipVideo(f.name))
    .sort((a, b) => String(b.modifiedTime || '').localeCompare(String(a.modifiedTime || '')))
    .forEach((f) => { const k = classifyWorshipVideo(f.name); if (!out[k]) out[k] = f; });
  return out;
}

/** 下載單首影片存進裝置（onProgress: 0~1） */
export async function downloadWorshipVideo(key, file, onProgress = () => {}) {
  try { await navigator.storage?.persist?.(); } catch { /* iOS 可能不支援，忽略 */ }
  const blob = await google.downloadWithProgress(file.id, onProgress);
  if (!blob.size) throw new Error('下載到的影片是空的，請稍後再試');
  const row = {
    key,
    // iPhone Safari 對 Blob 型別敏感：Drive 回傳型別不一律，強制標記 video/mp4，否則可能只有聲音沒畫面
    blob: new Blob([blob], { type: 'video/mp4' }),
    name: file.name,
    driveId: file.id,
    modifiedTime: file.modifiedTime || '',
    size: blob.size,
    downloadedAt: new Date().toISOString(),
  };
  await db.put('media', row);
  emitDbChange();
  return row;
}

/** 一次下載三首（離線包同步時呼叫）；單首失敗不中斷其他，回傳成功清單 */
export async function downloadAllWorshipVideos(onProgress = () => {}) {
  const remote = await findWorshipVideos();
  const done = [];
  for (const { key, title } of WORSHIP_SONGS) {
    if (!remote[key]) continue;
    onProgress(title);
    try {
      await downloadWorshipVideo(key, remote[key]);
      done.push(key);
    } catch (e) {
      console.warn('敬拜影片下載失敗', title, e);
    }
  }
  return done;
}

export async function deleteWorshipVideo(key) {
  await db.del('media', key);
  emitDbChange();
}
