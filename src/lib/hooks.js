import { useEffect, useState, useCallback, useRef } from 'react';
import { onDbChange } from './db.js';
import { queueCount } from './offline.js';

export function useOnline() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true); const off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  return online;
}

export function useQueueCount() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const refresh = () => queueCount().then(setN).catch(() => {});
    refresh();
    return onDbChange(refresh);
  }, []);
  return n;
}

export function useLocalState(key, initial) {
  const [v, setV] = useState(() => {
    try { const s = localStorage.getItem(key); return s === null ? initial : JSON.parse(s); } catch { return initial; }
  });
  const set = useCallback((val) => {
    setV((prev) => {
      const next = typeof val === 'function' ? val(prev) : val;
      try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }, [key]);
  return [v, set];
}

/** Screen Wake Lock：排練時不熄屏；切回前景自動重新取得 */
export function useWakeLock() {
  const [active, setActive] = useState(false);
  const lockRef = useRef(null);
  const wanted = useRef(false);
  const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;

  const acquire = useCallback(async () => {
    if (!supported) return false;
    try {
      lockRef.current = await navigator.wakeLock.request('screen');
      lockRef.current.addEventListener('release', () => setActive(false));
      setActive(true);
      return true;
    } catch { setActive(false); return false; }
  }, [supported]);

  const toggle = useCallback(async () => {
    if (active) { wanted.current = false; await lockRef.current?.release(); lockRef.current = null; setActive(false); }
    else { wanted.current = true; await acquire(); }
  }, [active, acquire]);

  useEffect(() => {
    const vis = () => { if (document.visibilityState === 'visible' && wanted.current) acquire(); };
    document.addEventListener('visibilitychange', vis);
    return () => { document.removeEventListener('visibilitychange', vis); lockRef.current?.release().catch(() => {}); };
  }, [acquire]);

  return { supported, active, toggle };
}
