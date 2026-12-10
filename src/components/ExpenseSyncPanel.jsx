import { useEffect, useState } from 'react';
import { Database, Loader2, RefreshCw, LogIn, Trash2, RotateCcw, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useExpenseQueue, useSupabaseSession } from '../lib/hooks.js';
import { listQueue, syncNow, resumeAfterAuth, retryItem, discardItem } from '../lib/offlineSyncQueue';
import { signInSupabaseWithGoogle, fetchTeamMembers } from '../lib/supabase';
import { TEAM_CACHE_KEY } from '../lib/receiptExpense';
import { db, onDbChange } from '../lib/db.js';

const LABEL = {
  queued: '待同步',
  uploading_drive: '上傳收據到 Drive…',
  syncing_supabase: '入帳中（收據已在 Drive）',
  synced: '已入帳',
  failed: '需要修正',
  auth_required: '等待重新登入',
};

/** Supabase 記帳同步狀態：待同步筆數、手動同步、登入過期提示 */
export default function ExpenseSyncPanel({ ctx }) {
  const q = useExpenseQueue();
  const { session, ready } = useSupabaseSession();
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  useEffect(() => { const r = () => listQueue().then(setItems); r(); return onDbChange(r); }, []);
  // 連線且已登入時快取白名單（離線時用來把經手人對應到 member_id）
  useEffect(() => {
    if (!session || !ctx.online) return;
    fetchTeamMembers().then((t) => db.put('kv', t, TEAM_CACHE_KEY)).catch(() => {});
  }, [session, ctx.online]);

  const unsynced = items.filter((i) => i.status !== 'synced');

  const run = async (fn) => {
    setBusy(true); setNote('');
    try {
      const r = await fn();
      if (r?.skipped === 'offline') setNote('目前離線，連網後會自動同步。');
      else if (r?.paused) setNote(r.paused === 'google' ? 'Google 登入已過期，請重新登入。' : '記帳系統登入已過期，請重新登入。');
      else if (r?.interrupted) setNote('網路中斷，恢復連線後會自動續傳。');
      else if (r && !r.skipped) setNote(r.failed ? `入帳 ${r.synced} 筆，${r.failed} 筆需要修正。` : `入帳 ${r.synced} 筆，剩餘 ${r.remaining} 筆。`);
    } catch (e) { setNote(e.message); }
    finally { setBusy(false); }
  };

  const relogin = async () => {
    if (q.authProvider === 'google') {
      await ctx.login();
      await run(resumeAfterAuth);
    } else {
      // 整頁導向 Supabase Google 登入；本機佇列存在 IndexedDB，不會遺失
      await signInSupabaseWithGoogle();
    }
  };

  // 從 Supabase 登入導回來後自動續傳
  useEffect(() => {
    if (session && q.authRequired && q.authProvider === 'supabase' && ctx.online) run(resumeAfterAuth);
  }, [session]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="card p-4 space-y-3" data-testid="expense-sync-panel">
      <h2 className="font-black flex items-center gap-2">
        <Database size={18} className="text-accent" />記帳同步
        {q.pending > 0 && <span className="text-orange-500" data-testid="expense-pending">{q.pending}</span>}
      </h2>

      {ready && !session && (
        <div className="text-sm flex items-center gap-2">
          <span className="flex-1">尚未登入記帳系統。離線時仍可記帳，登入後會補上傳。</span>
          <button className="btn-primary !px-3 !py-2 text-sm" disabled={!ctx.online} onClick={() => signInSupabaseWithGoogle().catch((e) => setNote(e.message))}><LogIn size={16} />登入</button>
        </div>
      )}

      {q.authRequired && (
        <div className="flex gap-2 items-start text-sm border border-warn rounded-xl p-3" data-testid="auth-required">
          <AlertTriangle className="text-warn shrink-0" size={18} />
          <div className="flex-1">
            {q.authProvider === 'google' ? 'Google 登入已過期' : '記帳系統登入已過期'}，同步已暫停。本機資料都還在，重新登入後會從中斷處接續。
          </div>
          <button className="btn-primary !px-3 !py-2 text-sm shrink-0" disabled={!ctx.online} onClick={() => relogin().catch((e) => setNote(e.message))}><LogIn size={16} />重新登入</button>
        </div>
      )}

      {unsynced.length > 0 && (
        <ul className="divide-y divide-line">
          {unsynced.map((it) => (
            <li key={it.client_tx_id} className="py-2 flex items-center gap-2 text-sm">
              <div className="flex-1 min-w-0">
                <div className="font-bold truncate">{it.expense.p_description}・{it.expense.p_currency} {it.expense.p_amount}</div>
                <div className="text-xs text-muted">{it.expense.p_expense_date}・{LABEL[it.status]}{it.last_error && it.status !== 'queued' ? `・${it.last_error}` : ''}</div>
              </div>
              {it.status === 'failed' && <button className="p-2 text-muted" aria-label="重試" onClick={() => run(() => retryItem(it.client_tx_id))}><RotateCcw size={16} /></button>}
              {(it.status === 'failed' || it.status === 'queued') && (
                <button className="p-2 text-muted" aria-label="刪除" onClick={() => {
                  if (confirm(`確定刪除這筆尚未入帳的記帳？${it.drive ? '（Drive 上的收據檔會保留）' : '（收據照片也會一起刪除）'}`)) discardItem(it.client_tx_id, { confirmed: true });
                }}><Trash2 size={16} /></button>
              )}
            </li>
          ))}
        </ul>
      )}

      {unsynced.length === 0 && items.length > 0 && <p className="text-sm text-muted flex items-center gap-1"><CheckCircle2 size={16} className="text-green-600" />全部已入帳</p>}

      <button className="btn-ghost w-full" disabled={busy || q.syncing || !ctx.online || q.authRequired || unsynced.length === 0} onClick={() => run(syncNow)} data-testid="expense-sync-now">
        {busy || q.syncing ? <><Loader2 className="animate-spin" size={18} />同步中…</> : <><RefreshCw size={18} />{ctx.online ? '立即同步' : '離線中，連網後自動同步'}</>}
      </button>
      {note && <p className="text-sm" data-testid="expense-sync-note">{note}</p>}
      {q.lastSyncAt && <p className="text-xs text-muted">上次同步：{new Date(q.lastSyncAt).toLocaleString('zh-TW')}</p>}
    </section>
  );
}
