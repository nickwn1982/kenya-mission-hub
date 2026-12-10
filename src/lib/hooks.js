import { useEffect, useState, useCallback, useRef } from 'react';
import { onDbChange } from './db.js';
import { queueCount } from './offline.js';
import { getValidSession, onSupabaseAuthChange, isSupabaseConfigured } from './supabase';
import { subscribeQueue } from './offlineSyncQueue';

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

// ---------------- Supabase 記帳 ----------------

/** Supabase 登入狀態（離線時沿用本機 session，不會因斷網被登出） */
export function useSupabaseSession() {
  const [session, setSession] = useState(null);
  const [ready, setReady] = useState(!isSupabaseConfigured);
  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;
    getValidSession().then((s) => { setSession(s); setReady(true); }).catch(() => setReady(true));
    return onSupabaseAuthChange(setSession);
  }, []);
  return { session, ready };
}

/** 記帳佇列狀態：pending、failed、authRequired、syncing… */
export function useExpenseQueue() {
  const [state, setState] = useState({ pending: 0, failed: 0, authRequired: false, authProvider: null, syncing: false, lastSyncAt: null, lastError: null });
  useEffect(() => (isSupabaseConfigured ? subscribeQueue(setState) : undefined), []);
  return state;
}
