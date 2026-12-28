import { openDB } from 'idb';

const dbp = openDB('kenya-hub', 4, {
  upgrade(db, oldVersion) {
    if (oldVersion < 1) {
      db.createObjectStore('pack', { keyPath: 'id' });   // 離線包內容
      db.createObjectStore('queue', { keyPath: 'id' });  // 待同步單據（Drive → Google 試算表）
      db.createObjectStore('kv');                        // 設定/中繼資料
    }
    if (oldVersion < 2) {
      // Supabase 記帳離線佇列（Drive → create_expense_with_splits）；既有資料不受影響
      const s = db.createObjectStore('expenseQueue', { keyPath: 'client_tx_id' });
      s.createIndex('status', 'status');
    }
    if (oldVersion < 3) {
      // 約拿三語旁白音檔（keyPath: lang = zh/en/sw），下載後離線播放；既有資料不受影響
      db.createObjectStore('audio', { keyPath: 'lang' });
    }
    if (oldVersion < 4) {
      // 兒童營敬拜影片（keyPath: key = shout/jesus/oneway），下載後離線播放；既有資料不受影響
      db.createObjectStore('media', { keyPath: 'key' });
    }
  },
});

export const db = {
  async all(store) { return (await dbp).getAll(store); },
  async get(store, key) { return (await dbp).get(store, key); },
  async put(store, val, key) { return (await dbp).put(store, val, key); },
  async del(store, key) { return (await dbp).delete(store, key); },
  async clear(store) { return (await dbp).clear(store); },
  async count(store) { return (await dbp).count(store); },
};

// 輕量事件匯流排：佇列/離線包變更時通知 UI
const listeners = new Set();
export const onDbChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const emitDbChange = () => listeners.forEach((fn) => fn());
