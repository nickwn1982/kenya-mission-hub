// 離線就緒檢查：APP 殼層快取／離線包／約拿三語音檔／持久儲存
// 背景：iOS Safari 在新版 Service Worker 快取尚未完成、或用 Safari 分頁（非主畫面圖示）開啟時，
// 開飛航模式可能出現 FetchEvent Load failed；出發前用這張檢查卡確認全部就緒再測飛航。
import { packMeta } from './offline.js';
import { localJonahAudio } from './jonahAudio.js';

export async function checkOfflineReady() {
  let shellCached = false;
  try {
    if ('caches' in window) {
      // Workbox precache 以 /index.html?__WB_REVISION__=... 為 key，必須 ignoreSearch 才比得到
      shellCached = !!(await caches.match('/index.html', { ignoreSearch: true }))
        || !!(await caches.match('/', { ignoreSearch: true }));
      if (!shellCached) {
        for (const name of await caches.keys()) {
          const keys = await (await caches.open(name)).keys();
          if (keys.some((r) => new URL(r.url).pathname.endsWith('/index.html'))) { shellCached = true; break; }
        }
      }
    }
  } catch { /* ignore */ }
  const swControlled = !!navigator.serviceWorker?.controller;
  let persisted = false;
  try { persisted = !!(await navigator.storage?.persisted?.()); } catch { /* ignore */ }
  const pack = await packMeta().catch(() => null);
  const audio = await localJonahAudio().catch(() => ({}));
  const audioCount = ['zh', 'en', 'sw'].filter((k) => audio[k]).length;
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || !!navigator.standalone;
  return {
    shellCached,
    swControlled,
    persisted,
    packSynced: !!pack,
    packAt: pack?.syncedAt || '',
    audioCount,
    standalone,
    ready: shellCached && !!pack && audioCount === 3,
  };
}
