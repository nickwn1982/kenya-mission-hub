import { useCallback, useEffect, useMemo, useState } from 'react';
import { Scale, Loader2, RefreshCw, LogIn, Copy, Check, X, ChevronDown, ExternalLink, ClipboardCheck, AlertTriangle, PiggyBank } from 'lucide-react';
import { useSupabaseSession } from '../lib/hooks.js';
import {
  isSupabaseConfigured, signInSupabaseWithGoogle, fetchSettlement, fetchPoolSummary, fetchPendingExpenses,
  fetchMyMember, reviewExpense, isSupabaseAuthError,
} from '../lib/supabase';
import {
  classify, LABEL, fmtTWD, num, sortSettlement, totals, buildSettlementText, DEMO_SETTLEMENT, DEMO_POOL, DEMO_PENDING,
} from '../lib/settlement.js';

const DEMO = !isSupabaseConfigured;
const TONE = {
  refund: 'text-green-600',
  owe: 'text-warn',
  settled: 'text-muted',
};

/** 一鍵分帳結算：公費池總覽、每人淨額、（財務／出納）待核銷清單 */
export default function Settlement({ ctx }) {
  const { session, ready } = useSupabaseSession();
  const [rows, setRows] = useState(DEMO ? DEMO_SETTLEMENT : []);
  const [pool, setPool] = useState(DEMO ? DEMO_POOL : null);
  const [pending, setPending] = useState(DEMO ? DEMO_PENDING : []);
  const [me, setMe] = useState(DEMO ? { id: 'm4', role: 'treasurer' } : null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [loadedAt, setLoadedAt] = useState(null);

  const load = useCallback(async () => {
    if (DEMO) return;
    setLoading(true); setErr('');
    try {
      const [s, p, list, mine] = await Promise.all([fetchSettlement(), fetchPoolSummary(), fetchPendingExpenses(), fetchMyMember()]);
      setRows(s); setPool(p); setPending(list); setMe(mine); setLoadedAt(new Date());
    } catch (e) {
      setErr(isSupabaseAuthError(e) ? '記帳系統登入已過期，或你的 Gmail 不在團員白名單。' : (e.message || '讀取失敗'));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { if (session && ctx.online) load(); }, [session, ctx.online, load]);

  const isAdmin = me?.role === 'finance' || me?.role === 'treasurer';
  const names = useMemo(() => Object.fromEntries(rows.map((r) => [r.member_id, r.display_name])), [rows]);

  if (!DEMO && ready && !session) {
    return (
      <section className="card p-5 space-y-3 text-center" data-testid="settlement-login">
        <Scale className="mx-auto text-accent" size={36} />
        <p className="font-bold">請先登入記帳系統</p>
        <p className="text-sm text-muted">用白名單內的 Gmail 登入後，才看得到分帳結算。</p>
        <button className="btn-primary w-full" disabled={!ctx.online} onClick={() => signInSupabaseWithGoogle().catch((e) => setErr(e.message))}>
          <LogIn size={18} />{ctx.online ? '用 Google 登入' : '離線中，連網後再登入'}
        </button>
        {err && <p className="text-sm text-warn">{err}</p>}
      </section>
    );
  }

  const myRow = rows.find((r) => r.member_id === me?.id);

  return (
    <div className="space-y-4" data-testid="settlement">
      {DEMO && <p className="text-xs text-muted text-center">展示資料（尚未連接記帳系統）</p>}

      {err && (
        <div className="card p-3 flex gap-2 items-start text-sm border-warn">
          <AlertTriangle className="text-warn shrink-0" size={18} />
          <div className="flex-1">{err}</div>
          <button className="btn-primary !px-3 !py-2 text-sm shrink-0" disabled={!ctx.online} onClick={() => signInSupabaseWithGoogle().catch((e) => setErr(e.message))}><LogIn size={16} />重新登入</button>
        </div>
      )}

      {myRow && <MyCard row={myRow} />}
      <PoolCard pool={pool} />
      <MemberList rows={rows} pool={pool} meId={me?.id} />
      {isAdmin && <PendingReview items={pending} names={names} online={ctx.online || DEMO} onDone={load} demo={DEMO} setItems={setPending} />}
      {!isAdmin && pending.length > 0 && <p className="text-sm text-muted text-center">目前有 {pending.length} 筆帳等待財務核銷，核銷後數字可能變動。</p>}

      {!DEMO && (
        <button className="btn-ghost w-full" disabled={loading || !ctx.online} onClick={load} data-testid="settlement-refresh">
          {loading ? <><Loader2 className="animate-spin" size={18} />讀取中…</> : <><RefreshCw size={18} />{ctx.online ? '重新整理' : '離線中，連網後可更新'}</>}
        </button>
      )}
      {loadedAt && <p className="text-xs text-muted text-center">更新時間：{loadedAt.toLocaleString('zh-TW')}</p>}
    </div>
  );
}

function MyCard({ row }) {
  const c = classify(row.net_balance_twd);
  const n = num(row.net_balance_twd);
  return (
    <section className="card p-4 text-center space-y-1" data-testid="settlement-me">
      <div className="text-sm text-muted">我的結算（{row.display_name}）</div>
      <div className={`text-3xl font-black ${TONE[c]}`}>
        {c === 'settled' ? '已結清' : `${LABEL[c]} ${fmtTWD(Math.abs(n))}`}
      </div>
      <div className="text-xs text-muted">
        預繳 {fmtTWD(row.total_deposited_twd)} ＋ 代墊 {fmtTWD(row.total_personal_paid_twd)} − 應分攤 {fmtTWD(row.total_share_twd)}
      </div>
    </section>
  );
}

function PoolCard({ pool }) {
  if (!pool) return null;
  const items = [
    ['預繳總額', pool.total_deposited_twd],
    ['公費支出', pool.total_pool_spent_twd],
    ['公費剩餘', pool.pool_balance_twd],
  ];
  return (
    <section className="card p-4 space-y-3" data-testid="settlement-pool">
      <h2 className="font-black flex items-center gap-2"><PiggyBank size={18} className="text-accent" />公費池總覽</h2>
      <div className="grid grid-cols-3 gap-2 text-center">
        {items.map(([k, v]) => (
          <div key={k} className="rounded-xl border border-line p-2">
            <div className="text-xs text-muted">{k}</div>
            <div className={`font-black text-sm sm:text-base tabular-nums ${k === '公費剩餘' && num(v) < 0 ? 'text-warn' : ''}`}>{fmtTWD(v)}</div>
          </div>
        ))}
      </div>
      {num(pool.pending_count) > 0 && <p className="text-xs text-muted">以上含待核銷 {num(pool.pending_count)} 筆；被駁回的帳不列入。</p>}
    </section>
  );
}

function MemberList({ rows, pool, meId }) {
  const [open, setOpen] = useState(null);
  const [copied, setCopied] = useState(false);
  const sorted = useMemo(() => sortSettlement(rows), [rows]);
  const t = useMemo(() => totals(rows.filter((r) => r.is_active)), [rows]);

  const copy = async () => {
    const text = buildSettlementText(rows, pool);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // 舊版瀏覽器：退回 textarea 複製
      const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
      document.execCommand('copy'); ta.remove();
    }
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section className="card p-4 space-y-3" data-testid="settlement-members">
      <h2 className="font-black flex items-center gap-2"><Scale size={18} className="text-accent" />每人結算</h2>
      <div className="flex gap-2 text-sm">
        <div className="flex-1 rounded-xl border border-line p-2 text-center"><div className="text-xs text-muted">需補繳合計</div><div className={`font-black ${TONE.owe}`}>{fmtTWD(t.owe)}</div></div>
        <div className="flex-1 rounded-xl border border-line p-2 text-center"><div className="text-xs text-muted">應退款合計</div><div className={`font-black ${TONE.refund}`}>{fmtTWD(t.refund)}</div></div>
      </div>

      <ul className="divide-y divide-line">
        {sorted.map((r) => {
          const c = classify(r.net_balance_twd);
          const isOpen = open === r.member_id;
          return (
            <li key={r.member_id} className={r.is_active ? '' : 'opacity-50'}>
              <button className="w-full py-3 flex items-center gap-2 text-left" onClick={() => setOpen(isOpen ? null : r.member_id)} aria-expanded={isOpen} data-testid="settlement-row">
                <span className="flex-1 min-w-0 font-bold truncate">{r.display_name}{r.member_id === meId && <span className="text-xs text-accent">（我）</span>}{!r.is_active && <span className="text-xs text-muted">（停用）</span>}</span>
                <span className={`text-xs font-bold ${TONE[c]}`}>{LABEL[c]}</span>
                <span className={`font-black tabular-nums ${TONE[c]}`}>{c === 'settled' ? '—' : fmtTWD(Math.abs(num(r.net_balance_twd)))}</span>
                <ChevronDown size={16} className={`text-muted transition ${isOpen ? 'rotate-180' : ''}`} />
              </button>
              {isOpen && (
                <dl className="pb-3 grid grid-cols-3 gap-2 text-center text-sm">
                  <div><dt className="text-xs text-muted">預繳</dt><dd className="font-bold">{fmtTWD(r.total_deposited_twd)}</dd></div>
                  <div><dt className="text-xs text-muted">個人代墊</dt><dd className="font-bold">{fmtTWD(r.total_personal_paid_twd)}</dd></div>
                  <div><dt className="text-xs text-muted">應分攤</dt><dd className="font-bold">{fmtTWD(r.total_share_twd)}</dd></div>
                </dl>
              )}
            </li>
          );
        })}
      </ul>
      {sorted.length === 0 && <p className="text-sm text-muted">還沒有團員資料。</p>}

      <button className="btn-primary w-full" onClick={copy} disabled={sorted.length === 0} data-testid="settlement-copy">
        {copied ? <><Check size={18} />已複製，可貼到 LINE 群組</> : <><Copy size={18} />複製結算文字</>}
      </button>
    </section>
  );
}

function PendingReview({ items, names, online, onDone, demo, setItems }) {
  const [busyId, setBusyId] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState('');

  const act = async (it, status) => {
    if (status === 'rejected' && !reason.trim()) { setMsg('駁回請填寫原因，方便經手人修正。'); return; }
    setBusyId(it.id); setMsg('');
    try {
      if (demo) {
        setItems((xs) => xs.filter((x) => x.id !== it.id));
      } else {
        const ok = await reviewExpense(it.id, status, status === 'rejected' ? reason : null);
        if (!ok) setMsg('這筆已被其他人處理，或你沒有核銷權限。');
        await onDone();
      }
      setRejecting(null); setReason('');
    } catch (e) { setMsg(e.message || '操作失敗'); }
    finally { setBusyId(null); }
  };

  return (
    <section className="card p-4 space-y-3" data-testid="settlement-pending">
      <h2 className="font-black flex items-center gap-2">
        <ClipboardCheck size={18} className="text-accent" />待核銷
        {items.length > 0 && <span className="text-orange-500">{items.length}</span>}
      </h2>
      {items.length === 0 && <p className="text-sm text-muted">目前沒有待核銷的帳。</p>}
      <ul className="divide-y divide-line">
        {items.map((it) => (
          <li key={it.id} className="py-3 space-y-2" data-testid="pending-item">
            <div className="flex items-start gap-2">
              <div className="flex-1 min-w-0">
                <div className="font-bold">{it.description}</div>
                <div className="text-xs text-muted">
                  {it.expense_date}・{it.funding_source === 'pool' ? '公費' : `個人代墊：${names[it.paid_by_member_id] || '未知'}`}
                  {it.category ? `・${it.category}` : ''}{it.vendor ? `・${it.vendor}` : ''}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="font-black tabular-nums">{fmtTWD(it.twd_amount)}</div>
                {it.currency !== 'TWD' && <div className="text-xs text-muted">{it.currency} {num(it.amount).toLocaleString('en-US')}</div>}
              </div>
            </div>
            {it.drive_url && <a className="text-sm text-accent inline-flex items-center gap-1" href={it.drive_url} target="_blank" rel="noreferrer"><ExternalLink size={14} />看收據</a>}

            {rejecting === it.id ? (
              <div className="space-y-2">
                <input className="input" placeholder="駁回原因（必填）" value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
                <div className="flex gap-2">
                  <button className="btn-ghost flex-1" onClick={() => { setRejecting(null); setReason(''); setMsg(''); }}>取消</button>
                  <button className="btn-primary flex-1 !bg-warn" disabled={busyId === it.id || !online || !reason.trim()} onClick={() => act(it, 'rejected')}>
                    {busyId === it.id ? <Loader2 className="animate-spin" size={18} /> : <X size={18} />}確定駁回
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex gap-2">
                <button className="btn-ghost flex-1" disabled={!!busyId || !online} onClick={() => { setRejecting(it.id); setReason(''); setMsg(''); }} data-testid="pending-reject"><X size={18} />駁回</button>
                <button className="btn-primary flex-1" disabled={!!busyId || !online} onClick={() => act(it, 'approved')} data-testid="pending-approve">
                  {busyId === it.id ? <Loader2 className="animate-spin" size={18} /> : <Check size={18} />}核准
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {!online && items.length > 0 && <p className="text-xs text-muted">離線中無法核銷，連網後再操作。</p>}
      {msg && <p className="text-sm text-warn" data-testid="pending-msg">{msg}</p>}
    </section>
  );
}
