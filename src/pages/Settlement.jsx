import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Scale, Loader2, RefreshCw, LogIn, Copy, Check, X, ChevronDown, ExternalLink, AlertTriangle, PiggyBank, Lock, Pencil, Plus, Users, ListFilter, Divide,
} from 'lucide-react';
import { USE_MOCK, matchMember } from '../lib/config.js';
import { AuthError } from '../lib/google.js';
import { fmtTWD } from '../lib/settlement.js';
import { ymd } from '../lib/dates.js';
import {
  loadFund, cachedFund, addFundEntry, updateRichart, updatePayment, perPerson, filterLedger, buildFundText, sheetUrl, inputDate,
  TYPES, CATEGORIES, INCOME_CATEGORIES, STATUSES, PAY_STATUSES, TEAM_SIZE,
} from '../lib/fund.js';

const STATUS_TONE = {
  已入帳: 'text-green-600', 已核對: 'text-green-600', '免繳/已豁免': 'text-muted',
  待入帳: 'text-warn', 待核對: 'text-warn', '1月待收': 'text-warn', 款項未全: 'text-warn', 異常: 'text-accent',
};

/** 分帳結算：以《2027 肯亞公積金收支表》為單一事實來源 */
export default function Settlement({ ctx }) {
  const [data, setData] = useState(() => (USE_MOCK ? null : cachedFund()));
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState('');
  const [toast, setToast] = useState('');
  const needLogin = !USE_MOCK && !ctx.user;

  const load = useCallback(async () => {
    setLoading(true); setErr('');
    try { setData(await loadFund()); }
    catch (e) { setErr(e instanceof AuthError ? 'Google 登入已過期，請重新登入。' : (e.message || '讀取失敗')); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { if (USE_MOCK || (ctx.user && ctx.online)) load(); }, [ctx.user, ctx.online, load]);
  useEffect(() => { if (!toast) return undefined; const t = setTimeout(() => setToast(''), 3000); return () => clearTimeout(t); }, [toast]);

  if (needLogin && !data) {
    return (
      <section className="card p-5 space-y-3 text-center" data-testid="settlement-login">
        <Scale className="mx-auto text-accent" size={36} />
        <p className="font-bold">請先登入 Google</p>
        <p className="text-sm text-muted">用有權限的 Gmail 登入後，才看得到公積金收支。</p>
        <button className="btn-primary w-full" disabled={!ctx.online} onClick={ctx.login}>
          <LogIn size={18} />{ctx.online ? '用 Google 登入' : '離線中，連網後再登入'}
        </button>
      </section>
    );
  }

  const offline = !USE_MOCK && !ctx.online;
  const canEdit = !!data?.canEdit && !offline && !needLogin;
  // 寫入成功後重新讀取，讓 G 欄與 A2/C2/E2/I2 公式結果以 Google Sheet 為準
  const afterWrite = async (msg) => { setToast(msg); await load(); };
  const handler = matchMember(ctx.user) || '';

  return (
    <div className="space-y-4" data-testid="settlement">
      <div className="flex items-center gap-2 text-xs text-muted">
        <span className="flex-1 truncate">資料來源：2027 肯亞公積金收支表{USE_MOCK && '（展示資料）'}</span>
        {data && (
          <span data-testid="fund-perm" className={`inline-flex items-center gap-1 font-bold ${canEdit ? 'text-green-600' : ''}`}>
            {canEdit ? <><Pencil size={12} />可編輯</> : <><Lock size={12} />唯讀</>}
          </span>
        )}
        {!USE_MOCK && sheetUrl() && <a className="text-accent inline-flex items-center gap-1" href={sheetUrl()} target="_blank" rel="noreferrer"><ExternalLink size={12} />開啟</a>}
      </div>

      {err && (
        <div className="card p-3 flex gap-2 items-start text-sm border-warn" data-testid="fund-error">
          <AlertTriangle className="text-warn shrink-0" size={18} />
          <div className="flex-1">{err}</div>
          {!USE_MOCK && <button className="btn-primary !px-3 !py-2 text-sm shrink-0" disabled={!ctx.online} onClick={ctx.login}><LogIn size={16} />重新登入</button>}
        </div>
      )}
      {offline && data && <p className="text-xs text-warn text-center">離線中：顯示上次讀取的資料，無法寫入。</p>}
      {data && !data.headerOk && <p className="text-sm text-warn card p-3">試算表欄位名稱與預期不同，為避免寫錯欄位，已停用 App 內編輯。請財務確認表頭。</p>}

      {!data && loading && <p className="text-center text-muted py-8"><Loader2 className="inline animate-spin" size={18} /> 讀取公積金收支表…</p>}

      {data && (
        <>
          <KpiCard kpi={data.kpi} canEdit={canEdit} onSaved={afterWrite} />
          <PerPersonCard balance={data.kpi.balance} n={data.members.length || TEAM_SIZE} data={data} />
          <PaymentCard members={data.members} total={data.total} canEdit={canEdit} onSaved={afterWrite} />
          {canEdit && <AddEntryCard handler={handler} onSaved={afterWrite} />}
          <LedgerCard rows={data.ledger} />
        </>
      )}

      {toast && <div className="fixed left-1/2 -translate-x-1/2 bottom-24 z-40 card px-4 py-2 text-sm font-bold shadow-lg" role="status" data-testid="fund-toast"><Check size={16} className="inline text-green-600" /> {toast}</div>}

      {!USE_MOCK && (
        <button className="btn-ghost w-full" disabled={loading || !ctx.online} onClick={load} data-testid="settlement-refresh">
          {loading ? <><Loader2 className="animate-spin" size={18} />讀取中…</> : <><RefreshCw size={18} />{ctx.online ? '重新整理' : '離線中，連網後可更新'}</>}
        </button>
      )}
      {data?.loadedAt && <p className="text-xs text-muted text-center">更新時間：{new Date(data.loadedAt).toLocaleString('zh-TW')}</p>}
    </div>
  );
}

function Stat({ label, value, tone = '', testid, children }) {
  return (
    <div className="rounded-xl border border-line p-2 text-center min-w-0" data-testid={testid}>
      <div className="text-xs text-muted truncate">{label}</div>
      <div className={`font-black tabular-nums ${tone}`}>{fmtTWD(value)}</div>
      {children}
    </div>
  );
}

function KpiCard({ kpi, canEdit, onSaved }) {
  const [editing, setEditing] = useState(false);
  const [val, setVal] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const save = async () => {
    setBusy(true); setMsg('');
    try { await updateRichart(val, { canEdit }); setEditing(false); await onSaved('已更新萬用罐實際餘額'); }
    catch (e) { setMsg(e.message || '更新失敗'); }
    finally { setBusy(false); }
  };

  return (
    <section className="card p-4 space-y-3" data-testid="fund-kpi">
      <h2 className="font-black flex items-center gap-2"><PiggyBank size={18} className="text-accent" />公積金總覽</h2>
      <div className="grid grid-cols-3 gap-2">
        <Stat label="總收入" value={kpi.income} testid="kpi-income" />
        <Stat label="總支出" value={kpi.expense} testid="kpi-expense" />
        <Stat label="帳面結餘" value={kpi.balance} tone={kpi.balance < 0 ? 'text-warn' : ''} testid="kpi-balance" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Stat label="萬用罐實際餘額" value={kpi.richart} testid="kpi-richart">
          {canEdit && !editing && (
            <button className="mt-1 text-xs text-accent font-bold inline-flex items-center gap-1 py-1" onClick={() => { setVal(String(kpi.richart)); setMsg(''); setEditing(true); }} data-testid="richart-edit">
              <Pencil size={12} />更新網銀餘額
            </button>
          )}
        </Stat>
        <Stat label="對帳差額" value={kpi.diff} tone={Math.abs(kpi.diff) >= 1 ? 'text-warn' : 'text-green-600'} testid="kpi-diff">
          <div className="text-[11px] text-muted mt-1">{Math.abs(kpi.diff) >= 1 ? '帳面與網銀不一致' : '已對平'}</div>
        </Stat>
      </div>
      {editing && (
        <div className="space-y-2" data-testid="richart-form">
          <label className="label" htmlFor="richart-input">Richart 萬用罐目前餘額（TWD）</label>
          <input id="richart-input" className="input tabular-nums" inputMode="decimal" type="number" min="0" step="1" value={val} onChange={(e) => setVal(e.target.value)} autoFocus />
          <div className="flex gap-2">
            <button className="btn-ghost flex-1" onClick={() => setEditing(false)} disabled={busy}><X size={18} />取消</button>
            <button className="btn-primary flex-1" onClick={save} disabled={busy || val === ''} data-testid="richart-save">
              {busy ? <Loader2 className="animate-spin" size={18} /> : <Check size={18} />}儲存
            </button>
          </div>
        </div>
      )}
      {msg && <p className="text-sm text-warn">{msg}</p>}
    </section>
  );
}

function PerPersonCard({ balance, n, data }) {
  const { each, remainder } = perPerson(balance, n);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    const text = buildFundText(data, fmtTWD);
    try { await navigator.clipboard.writeText(text); }
    catch {
      const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
      document.execCommand('copy'); ta.remove();
    }
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  };
  return (
    <section className="card p-4 space-y-2 text-center" data-testid="fund-per-person">
      <div className="text-sm text-muted inline-flex items-center gap-1"><Divide size={14} />公積金結餘 ÷ {n} 人</div>
      <div className="text-3xl font-black tabular-nums" data-testid="per-person-each">{fmtTWD(each)}<span className="text-base font-bold text-muted">／人</span></div>
      <div className="text-xs text-muted">帳面結餘 {fmtTWD(balance)}{Math.abs(remainder) >= 1 ? `，尾差 ${fmtTWD(remainder)}` : ''}（即時試算，未寫入試算表）</div>
      <button className="btn-ghost w-full" onClick={copy} data-testid="settlement-copy">
        {copied ? <><Check size={18} />已複製，可貼到 LINE 群組</> : <><Copy size={18} />複製公積金摘要</>}
      </button>
    </section>
  );
}

function PaymentCard({ members, total, canEdit, onSaved }) {
  const [open, setOpen] = useState(null);
  return (
    <section className="card p-4 space-y-2" data-testid="fund-payments">
      <h2 className="font-black flex items-center gap-2"><Users size={18} className="text-accent" />隊員繳費追蹤</h2>
      <ul className="divide-y divide-line">
        {members.map((m) => {
          const isOpen = open === m.row;
          return (
            <li key={m.row} data-testid="payment-row">
              <button className="w-full py-3 flex items-center gap-2 text-left" onClick={() => setOpen(isOpen ? null : m.row)} aria-expanded={isOpen}>
                <span className="flex-1 min-w-0">
                  <span className="font-bold block truncate">{m.name}</span>
                  <span className="text-xs text-muted block truncate">{m.role}</span>
                </span>
                <span className="text-right shrink-0">
                  <span className={`text-xs font-bold block ${STATUS_TONE[m.status] || 'text-muted'}`} data-testid="payment-status">{m.status || '未填'}</span>
                  <span className="text-xs tabular-nums block">{fmtTWD(m.paid)} / {fmtTWD(m.due)}</span>
                </span>
                <ChevronDown size={16} className={`text-muted transition shrink-0 ${isOpen ? 'rotate-180' : ''}`} />
              </button>
              {isOpen && (canEdit
                ? <PaymentForm m={m} onSaved={async (msg) => { setOpen(null); await onSaved(msg); }} />
                : (
                  <dl className="pb-3 grid grid-cols-3 gap-2 text-center text-sm">
                    <div><dt className="text-xs text-muted">尚欠</dt><dd className={`font-bold ${m.owe > 0 ? 'text-warn' : ''}`}>{fmtTWD(m.owe)}</dd></div>
                    <div><dt className="text-xs text-muted">匯款日期</dt><dd className="font-bold">{m.date || '—'}</dd></div>
                    <div><dt className="text-xs text-muted">末五碼</dt><dd className="font-bold">{m.last5 || '—'}</dd></div>
                  </dl>
                ))}
            </li>
          );
        })}
      </ul>
      {members.length === 0 && <p className="text-sm text-muted">還沒有隊員資料。</p>}
      <div className="grid grid-cols-3 gap-2 text-center text-sm border-t border-line pt-2" data-testid="payment-total">
        <div><div className="text-xs text-muted">應繳合計</div><div className="font-black">{fmtTWD(total.due)}</div></div>
        <div><div className="text-xs text-muted">已繳合計</div><div className="font-black">{fmtTWD(total.paid)}</div></div>
        <div><div className="text-xs text-muted">尚欠合計</div><div className={`font-black ${total.owe > 0 ? 'text-warn' : ''}`}>{fmtTWD(total.owe)}</div></div>
      </div>
    </section>
  );
}

function PaymentForm({ m, onSaved }) {
  const [f, setF] = useState({ due: String(m.due), paid: String(m.paid), date: inputDate(m.date), last5: m.last5, status: m.status });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const save = async () => {
    setBusy(true); setMsg('');
    try { await updatePayment(m.row, f, { canEdit: true }); await onSaved(`已更新 ${m.name} 的繳費資料`); }
    catch (e) { setMsg(e.message || '更新失敗'); }
    finally { setBusy(false); }
  };
  return (
    <div className="pb-3 space-y-2" data-testid="payment-form">
      <div className="grid grid-cols-2 gap-2">
        <div><label className="label">應繳</label><input className="input tabular-nums" type="number" inputMode="numeric" min="0" value={f.due} onChange={(e) => set('due', e.target.value)} /></div>
        <div><label className="label">已繳</label><input className="input tabular-nums" type="number" inputMode="numeric" min="0" value={f.paid} onChange={(e) => set('paid', e.target.value)} /></div>
        <div className="min-w-0"><label className="label">匯款日期</label><input className="input" type="date" value={f.date} onChange={(e) => set('date', e.target.value)} /></div>
        <div><label className="label">末五碼</label><input className="input tabular-nums" inputMode="numeric" maxLength={5} value={f.last5} onChange={(e) => set('last5', e.target.value.replace(/\D/g, ''))} placeholder="5 位數字" /></div>
      </div>
      <div>
        <label className="label">核對狀態</label>
        <select className="input" value={f.status} onChange={(e) => set('status', e.target.value)} data-testid="payment-status-select">
          {!PAY_STATUSES.includes(f.status) && <option value={f.status}>{f.status || '（未填）'}</option>}
          {PAY_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>
      <p className="text-xs text-muted">尚欠金額由試算表公式自動計算：{fmtTWD(Number(f.due || 0) - Number(f.paid || 0))}</p>
      <button className="btn-primary w-full" onClick={save} disabled={busy} data-testid="payment-save">
        {busy ? <Loader2 className="animate-spin" size={18} /> : <Check size={18} />}儲存到試算表
      </button>
      {msg && <p className="text-sm text-warn">{msg}</p>}
    </div>
  );
}

const blankEntry = (handler) => ({ date: ymd(), type: '支出', category: '', summary: '', amount: '', handler, link: '', status: '待核對' });

function AddEntryCard({ handler, onSaved }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(() => blankEntry(handler));
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const set = (k, v) => { setF((s) => ({ ...s, [k]: v })); setConfirming(false); setMsg(''); };
  const cats = f.type === '收入' ? INCOME_CATEGORIES : CATEGORIES.filter((c) => !['義賣盈餘', '隊員繳費', '奉獻贊助'].includes(c));

  const review = () => {
    if (!f.category) return setMsg('請選擇分類');
    if (!f.summary.trim()) return setMsg('請填寫項目摘要');
    if (!(Number(f.amount) > 0)) return setMsg('金額需大於 0');
    setMsg(''); setConfirming(true);
    return undefined;
  };
  const submit = async () => {
    setBusy(true); setMsg('');
    try {
      const row = await addFundEntry(f, { canEdit: true });
      setF(blankEntry(handler)); setConfirming(false); setOpen(false);
      await onSaved(`已寫入收支明細第 ${row} 列`);
    } catch (e) { setMsg(e.message || '寫入失敗'); setConfirming(false); }
    finally { setBusy(false); }
  };

  if (!open) {
    return <button className="btn-primary w-full" onClick={() => setOpen(true)} data-testid="entry-open"><Plus size={18} />新增一筆公積金收支</button>;
  }
  return (
    <section className="card p-4 space-y-3" data-testid="entry-form">
      <h2 className="font-black flex items-center gap-2"><Plus size={18} className="text-accent" />新增公積金收支</h2>
      <div className="grid grid-cols-2 gap-2">
        {TYPES.map((t) => (
          <button key={t} type="button" onClick={() => { set('type', t); setF((s) => ({ ...s, category: '' })); }} data-testid={`entry-type-${t}`}
            className={`py-3 rounded-xl text-sm font-bold border ${f.type === t ? 'bg-accent text-accentInk border-accent' : 'border-line'}`}>{t}</button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="min-w-0"><label className="label">日期</label><input className="input" type="date" value={f.date} onChange={(e) => set('date', e.target.value)} /></div>
        <div><label className="label">金額（TWD）</label><input className="input tabular-nums" type="number" inputMode="decimal" min="0" value={f.amount} onChange={(e) => set('amount', e.target.value)} placeholder="0" data-testid="entry-amount" /></div>
      </div>
      <div>
        <label className="label">分類</label>
        <select className="input" value={f.category} onChange={(e) => set('category', e.target.value)} data-testid="entry-category">
          <option value="">請選擇</option>
          {cats.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      <div><label className="label">項目摘要</label><input className="input" value={f.summary} onChange={(e) => set('summary', e.target.value)} placeholder="例：VBS 衛教包材料" data-testid="entry-summary" /></div>
      <div><label className="label">經手人 / 末五碼</label><input className="input" value={f.handler} onChange={(e) => set('handler', e.target.value)} placeholder="例：温國政/14933" /></div>
      <div><label className="label">憑證 / 收據連結（選填）</label><input className="input" type="url" inputMode="url" value={f.link} onChange={(e) => set('link', e.target.value)} placeholder="https://drive.google.com/…" /></div>
      <div>
        <label className="label">對帳狀態</label>
        <select className="input" value={f.status} onChange={(e) => set('status', e.target.value)}>
          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      {confirming ? (
        <div className="rounded-xl border-2 border-accent p-3 space-y-2" data-testid="entry-confirm">
          <p className="text-sm font-bold">確認寫入？</p>
          <p className="text-sm">{f.date.replaceAll('-', '/')}・{f.type}・{f.category}<br />{f.summary}・<span className="font-black">{fmtTWD(f.amount)}</span></p>
          <div className="flex gap-2">
            <button className="btn-ghost flex-1" onClick={() => setConfirming(false)} disabled={busy}>返回修改</button>
            <button className="btn-primary flex-1" onClick={submit} disabled={busy} data-testid="entry-submit">
              {busy ? <Loader2 className="animate-spin" size={18} /> : <Check size={18} />}確認寫入
            </button>
          </div>
        </div>
      ) : (
        <div className="flex gap-2">
          <button className="btn-ghost flex-1" onClick={() => { setOpen(false); setMsg(''); }}>取消</button>
          <button className="btn-primary flex-1" onClick={review} data-testid="entry-review"><Check size={18} />下一步</button>
        </div>
      )}
      {msg && <p className="text-sm text-warn" data-testid="entry-msg">{msg}</p>}
    </section>
  );
}

function LedgerCard({ rows }) {
  const [flt, setFlt] = useState({ type: '', category: '', status: '', q: '' });
  const list = useMemo(() => filterLedger(rows, flt).slice().reverse(), [rows, flt]);
  const sum = useMemo(() => list.reduce((s, r) => s + (r.income || 0) - (r.expense || 0), 0), [list]);
  const set = (k, v) => setFlt((s) => ({ ...s, [k]: v }));
  const filtered = flt.type || flt.category || flt.status || flt.q;
  return (
    <section className="card p-4 space-y-3" data-testid="fund-ledger">
      <h2 className="font-black flex items-center gap-2"><ListFilter size={18} className="text-accent" />收支明細<span className="text-sm text-muted font-bold">{list.length}／{rows.length} 筆</span></h2>
      <div className="grid grid-cols-3 gap-2">
        {[['', '全部'], ['收入', '收入'], ['支出', '支出']].map(([v, l]) => (
          <button key={l} type="button" onClick={() => set('type', v)} data-testid={`ledger-type-${l}`}
            className={`py-2 rounded-xl text-sm font-bold border ${flt.type === v ? 'bg-accent text-accentInk border-accent' : 'border-line'}`}>{l}</button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <select className="input" value={flt.category} onChange={(e) => set('category', e.target.value)} aria-label="分類篩選" data-testid="ledger-category">
          <option value="">全部分類</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select className="input" value={flt.status} onChange={(e) => set('status', e.target.value)} aria-label="對帳狀態篩選" data-testid="ledger-status">
          <option value="">全部狀態</option>
          {STATUSES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      <input className="input" type="search" value={flt.q} onChange={(e) => set('q', e.target.value)} placeholder="搜尋摘要、經手人、日期" data-testid="ledger-search" />
      {filtered && <p className="text-xs text-muted">篩選結果淨額：<span className={`font-bold ${sum < 0 ? 'text-warn' : ''}`}>{fmtTWD(sum, { sign: true })}</span></p>}

      <ul className="divide-y divide-line">
        {list.map((r) => (
          <li key={r.row} className="py-3 flex items-start gap-2" data-testid="ledger-row">
            <div className="flex-1 min-w-0">
              <div className="font-bold break-words">{r.summary || '（無摘要）'}</div>
              <div className="text-xs text-muted">
                {r.date}・{r.category || '未分類'}・<span className={STATUS_TONE[r.status] || ''}>{r.status || '未填'}</span>
                {r.handler ? `・${r.handler}` : ''}
              </div>
              {r.link && <a className="text-xs text-accent inline-flex items-center gap-1 mt-1" href={r.link} target="_blank" rel="noreferrer"><ExternalLink size={12} />憑證</a>}
            </div>
            <div className="text-right shrink-0">
              <div className={`font-black tabular-nums ${r.type === '收入' ? 'text-green-600' : ''}`}>
                {r.type === '收入' ? fmtTWD(r.income ?? 0, { sign: true }) : fmtTWD(-(r.expense ?? 0), { sign: true })}
              </div>
              {r.running !== null && <div className="text-[11px] text-muted tabular-nums">結餘 {fmtTWD(r.running)}</div>}
            </div>
          </li>
        ))}
      </ul>
      {list.length === 0 && <p className="text-sm text-muted text-center">{rows.length ? '沒有符合條件的紀錄。' : '還沒有收支紀錄。'}</p>}
    </section>
  );
}
