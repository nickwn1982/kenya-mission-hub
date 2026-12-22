import { useEffect, useState, useCallback } from 'react';
import { WifiOff, LogIn, LogOut } from 'lucide-react';
import BottomNav from './components/BottomNav.jsx';
import ThemeSwitch from './components/ThemeSwitch.jsx';
import Home from './pages/Home.jsx';
import Scripts from './pages/Scripts.jsx';
import Prayer from './pages/Prayer.jsx';
import Receipt from './pages/Receipt.jsx';
import Tools from './pages/Tools.jsx';
import Settlement from './pages/Settlement.jsx';
import { useOnline, useQueueCount, useLocalState, useExpenseQueue } from './lib/hooks.js';
import { USE_MOCK } from './lib/config.js';
import { signIn, signOut, hasValidToken, google } from './lib/google.js';
import { MOCK_USER } from './lib/mock.js';
import { autoMode } from './lib/dates.js';
import { initOfflineSync } from './lib/offlineSyncQueue';
import { isVerifiedMember } from './lib/member.js';

export default function App() {
  const [tab, setTab] = useLocalState('kmh.tab', 'home');
  const [theme, setTheme] = useLocalState('kmh.theme', 'warm');
  const [modePref, setModePref] = useLocalState('kmh.mode', 'auto');
  const [user, setUser] = useState(USE_MOCK ? MOCK_USER : null);
  const [authMsg, setAuthMsg] = useState('');
  const online = useOnline();
  const expenseQueue = useExpenseQueue();
  const pending = useQueueCount() + expenseQueue.pending; // 舊單據佇列 + Supabase 記帳佇列
  const mode = modePref === 'auto' ? autoMode() : modePref;
  // 最後一次驗證成功的隊員信箱（離線時沿用；登出清除）
  const [memberMark, setMemberMark] = useLocalState('kmh.member', '');
  const member = isVerifiedMember(user, !user && !online ? memberMark : '');
  useEffect(() => { if (!USE_MOCK && user && isVerifiedMember(user, '')) setMemberMark(user.email || 'member'); }, [user, setMemberMark]);

  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  // Supabase 記帳離線佇列：online／切回前景自動同步（未設定 Supabase 時不做事）
  useEffect(() => (USE_MOCK ? undefined : initOfflineSync()), []);
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute('content', theme === 'oled' ? '#000000' : theme === 'sun' ? '#FFFFFF' : '#B91C1C');
  }, [theme]);

  // 真實模式：若本次工作階段仍有有效 Token，自動取回使用者資訊
  useEffect(() => {
    if (USE_MOCK || !hasValidToken() || !navigator.onLine) return;
    google.userinfo().then(setUser).catch(() => setUser(null));
  }, []);

  const login = useCallback(async () => {
    setAuthMsg('');
    try { await signIn(); setUser(await google.userinfo()); }
    catch (e) { setAuthMsg(e.message); }
  }, []);
  const logout = () => { signOut(); setUser(null); setMemberMark(''); };
  const ctx = { user, member, login, mode, modePref, setModePref, theme, setTheme, online, setTab, pending };

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="sticky top-0 z-20 bg-bg/95 backdrop-blur border-b border-line safe-top">
        <div className="max-w-3xl mx-auto px-4 py-2 flex items-center gap-2">
          <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" className="w-9 h-9 rounded-xl" />
          <div className="flex-1 min-w-0">
            <div className="font-black leading-tight truncate">2027 肯亞短宣</div>
            <div className="text-xs text-muted truncate">
              {mode === 'field' ? '肯亞現地模式' : '行前籌備模式'}{USE_MOCK && '・展示模式'}{user && !USE_MOCK && `・${user.name || user.email}`}
            </div>
          </div>
          {!online && <span className="flex items-center gap-1 text-xs font-bold text-warn"><WifiOff size={14} />離線</span>}
          <ThemeSwitch theme={theme} setTheme={setTheme} compact />
          {!USE_MOCK && (user
            ? <button aria-label="登出" onClick={logout} className="p-2 text-muted"><LogOut size={18} /></button>
            : <button onClick={login} disabled={!online} className="btn-primary !px-3 !py-2 text-sm"><LogIn size={16} />登入</button>)}
        </div>
        {authMsg && <div className="max-w-3xl mx-auto px-4 pb-2 text-sm text-warn">{authMsg}</div>}
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 pt-4 pb-28">
        {tab === 'home' && <Home ctx={ctx} />}
        {tab === 'scripts' && <Scripts ctx={ctx} />}
        {tab === 'prayer' && <Prayer ctx={ctx} />}
        {tab === 'receipt' && <Receipt ctx={ctx} />}
        {tab === 'settle' && <Settlement ctx={ctx} />}
        {tab === 'tools' && <Tools ctx={ctx} logout={logout} />}
      </main>

      <BottomNav tab={tab} setTab={setTab} pending={pending} />
    </div>
  );
}
