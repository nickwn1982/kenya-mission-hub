import { openDB } from 'idb';

const dbp = openDB('kenya-hub', 1, {
  upgrade(db) {
    db.createObjectStore('pack', { keyPath: 'id' });   // 離線包內容
    db.createObjectStore('queue', { keyPath: 'id' });  // 待同步單據
    db.createObjectStore('kv');                        // 設定/中繼資料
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
