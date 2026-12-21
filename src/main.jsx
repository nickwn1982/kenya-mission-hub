import React from 'react';
import ReactDOM from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.jsx';
import './index.css';

// autoUpdate：發現新版會自動重新整理。iOS 主畫面 App 從背景切回時不會重新導覽，
// 所以切回前景與每小時主動檢查一次，避免隊員一直看到舊版。
// 請求持久儲存，降低 iOS 自動清除離線快取／音檔的機率（不支援的瀏覽器忽略）
try { navigator.storage?.persist?.().catch(() => {}); } catch { /* ignore */ }

registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    const check = () => { if (navigator.onLine) reg.update().catch(() => {}); };
    setInterval(check, 60 * 60 * 1000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  },
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
