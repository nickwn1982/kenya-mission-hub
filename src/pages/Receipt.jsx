import { useEffect, useRef, useState } from 'react';
import { Camera, Loader2, Wand2, Lock, Send, RefreshCw, Trash2, CloudUpload, CheckCircle2, AlertTriangle, ImagePlus } from 'lucide-react';
import { CONFIG, USE_MOCK, matchMember } from '../lib/config.js';
import { scanEInvoice, composeItem } from '../lib/einvoice.js';
import { ymd, defaultReceiptTarget } from '../lib/dates.js';
import { compressImage, blobToBase64, fmtBytes } from '../lib/image.js';
import { ocrReceipt } from '../lib/ai.js';
import { google, hasValidToken } from '../lib/google.js';
import { RECEIPT_TARGETS, receiptFileName, receiptPermission, submitReceipt, queueItems, flushQueue, removeQueueItem } from '../lib/offline.js';
import { db, onDbChange } from '../lib/db.js';
import { isSupabaseConfigured } from '../lib/supabase';
import { enqueueExpense } from '../lib/offlineSyncQueue';
import { receiptToExpenseInput, TEAM_CACHE_KEY } from '../lib/receiptExpense';
import ExpenseSyncPanel from '../components/ExpenseSyncPanel.jsx';
import { CATEGORIES as FUND_CATEGORIES, INCOME_CATEGORIES as FUND_INCOME_CATEGORIES } from '../lib/fund.js';

// 設定 Supabase 後，送出改走「Drive → Supabase 記帳（→ 試算表）」離線佇列；展示模式維持原流程
const USE_SUPABASE_LEDGER = isSupabaseConfigured && !USE_MOCK;

const CURRENCIES = ['TWD', 'KES', 'USD'];
const PAY = ['現金', '轉帳', '信用卡', 'M-Pesa', '公積金萬用罐'];
// 收支登記表「預算表」的支出項目（內建備援；連網登入後會以試算表最新清單覆蓋）
const EXPENSE_CATS = ['機票', '簽證／疫苗／保險', '當地住宿', '當地交通', '餐費', '兒童品格營教材', '兒童禮物', '醫療衛教用品', '敬拜／音響器材', '對當地教會奉獻', '行李超重／運費', '匯兌手續費', '雜支'];
const FUND_EXPENSE_CATS = FUND_CATEGORIES.filter((c) => !FUND_INCOME_CATEGORIES.includes(c) || c === '其他雜項');

const blank = (handler) => ({
  target: defaultReceiptTarget(), ledger: 'expense', date: ymd(), item: '', currency: defaultReceiptTarget() === 'local' ? 'KES' : 'TWD',
  amount: '', rate: '', category: '', payMethod: '現金', receiptType: '收據／發票', handler,
});

const TEAM = CONFIG.team.map((m) => m.name);
const HANDLER_KEY = 'kmh.lastHandler';
function defaultHandler(user) {
  const last = (() => { try { return localStorage.getItem(HANDLER_KEY); } catch { return null; } })();
  return matchMember(user) || (TEAM.includes(last) ? last : null) || TEAM[0] || user?.name || '';
}

export default function Receipt({ ctx }) {
  const [f, setF] = useState(() => blank(defaultHandler(ctx.user)));
  const [done, setDone] = useState([]);
  const topRef = useRef(null);
  const handlerTouched = useRef(false);
  const [blob, setBlob] = useState(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState(null);
  const [ocrMsg, setOcrMsg] = useState(null);
  const [perm, setPerm] = useState(null);
  const [cats, setCats] = useState(EXPENSE_CATS);
  const fileRef = useRef(null);
  const galleryRef = useRef(null);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const needLogin = !USE_MOCK && !ctx.user;

  useEffect(() => { set('rate', f.currency === 'TWD' ? '' : String(CONFIG.rates[f.currency] || '')); }, [f.currency]);
  useEffect(() => {
    if (needLogin) { setPerm(null); return; }
    setPerm(null);
    receiptPermission(f.target).then(setPerm).catch(() => setPerm({ canUpload: false, canEditFinance: false }));
  }, [f.target, needLogin, ctx.online]);
  useEffect(() => {
    // 預算項目候選：讀取收支登記表「預算表」A:B，只列支出項目；讀不到就用內建清單
    if (USE_MOCK || needLogin || !ctx.online || !CONFIG.sheets.expense.id) return;
    google.sheetValues(CONFIG.sheets.expense.id, '預算表!A2:B30')
      .then((v) => { const list = v.filter((r) => r[0] && r[1] === '支出').map((r) => r[0]); if (list.length) setCats(list); })
      .catch(() => {});
  }, [needLogin, ctx.online]);
  const catOptions = f.ledger === 'fund' ? FUND_EXPENSE_CATS : cats;
  // 切換收支表時，分類不在新清單內就清空，避免寫入錯分類
  useEffect(() => { if (f.category && !catOptions.includes(f.category)) set('category', ''); }, [f.ledger]);
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);
  // 登入後自動帶入登入者為經手人（使用者手動改過就不覆蓋）
  useEffect(() => { const m = matchMember(ctx.user); if (m && !handlerTouched.current) set('handler', m); }, [ctx.user]);
  const setHandler = (v) => { handlerTouched.current = true; set('handler', v); try { localStorage.setItem(HANDLER_KEY, v); } catch { /* ignore */ } };

  const onPick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy('壓縮中…'); setMsg(null); setOcrMsg(null);
    // 換新照片：清空上一張的辨識結果（保留經手人、資料夾、收支表、付款方式）
    setF((s) => ({ ...s, item: '', amount: '', date: ymd() }));
    let out;
    try {
      out = await compressImage(file);
      setBlob(out); setPreview(URL.createObjectURL(out));
    } catch (err) { setMsg({ type: 'err', text: `圖片處理失敗：${err.message}` }); setBusy(''); return; }
    setBusy('');
    runOcr(out); // 拍完自動辨識，可連續作業
  };

  const runOcr = async (img = blob) => {
    if (!img) return;
    setMsg(null); setOcrMsg(null);
    setBusy('辨識中…');
    let filled = {}; const notes = [];
    try {
      // 1) 台灣電子發票：本機解析 QR Code（離線可用，日期／金額／品名精準）
      const inv = await scanEInvoice(img);
      if (inv) {
        filled = { date: inv.date, amount: String(inv.amount), currency: 'TWD', items: inv.items };
        notes.push(`已讀取發票 QR（${inv.invoiceNo}）`);
      }
      // 2) Gemini：店家名稱與非電子發票收據（需登入、連網）
      const canAi = ctx.online && (USE_MOCK ? !CONFIG.aiProxyUrl || hasValidToken() : CONFIG.ai.enabled);
      if (canAi && !USE_MOCK && !hasValidToken() && !inv) {
        try { await ctx.login(); } catch { /* 由 App 顯示錯誤 */ }
      }
      if (canAi && (USE_MOCK || hasValidToken())) {
        setBusy('AI 辨識中…');
        try {
          let r;
          if (USE_MOCK && !CONFIG.aiProxyUrl) {
            await new Promise((res) => setTimeout(res, 500));
            r = { date: ymd(), vendor: '展示文具行', items: ['色紙', '膠水'], item: '勞作材料（色紙、膠水）', currency: f.currency, amount: f.currency === 'KES' ? 1500 : 1250 };
          } else r = await ocrReceipt(await blobToBase64(img), img.type);
          const aiItems = (r.items || []).map((name) => ({ name }));
          filled = {
            date: filled.date || (/^\d{4}-\d{2}-\d{2}$/.test(r.date || '') ? r.date : undefined),
            amount: filled.amount || (r.amount != null && !Number.isNaN(Number(r.amount)) ? String(r.amount) : undefined),
            currency: filled.currency || (CURRENCIES.includes(r.currency) ? r.currency : undefined),
            items: filled.items?.length ? filled.items : aiItems,
            vendor: r.vendor, aiItem: r.item,
          };
          notes.push('AI 已辨識店家／品項');
        } catch (err) {
          if (!inv) throw err;
          notes.push(`AI 未完成（${err.message}），已用 QR 資料`);
        }
      } else if (!inv) {
        throw new Error(!ctx.online ? '離線中且照片沒有可讀取的電子發票 QR Code' : '請先登入 Google（右上角「登入」）才能使用 AI 辨識');
      }
      const bad = /電子發票|證明聯|收據|發票/;
      const item = composeItem({ vendor: filled.vendor, items: filled.items, fallback: bad.test(filled.aiItem || '') ? '' : filled.aiItem });
      setF((s) => ({
        ...s,
        date: filled.date || s.date,
        amount: filled.amount || s.amount,
        currency: filled.currency || s.currency,
        item: item || s.item,
      }));
      setOcrMsg({ type: 'ok', text: `${notes.join('；')}。請核對後送出。` });
    } catch (err) { setOcrMsg({ type: 'err', text: `辨識失敗（${err.message}），請手動填寫。` }); }
    finally { setBusy(''); }
  };

  const valid = blob && f.item.trim() && Number(f.amount) > 0 && f.category && f.handler && (f.currency === 'TWD' || Number(f.rate) > 0);
  const locked = perm && !perm.canUpload;

  const submit = async () => {
    if (!valid || locked) return;
    setBusy('上傳中…'); setMsg(null);
    try {
      const rec = { ...f, amount: Number(f.amount), rate: Number(f.rate) || '' };
      if (USE_SUPABASE_LEDGER) {
        const team = await db.get('kv', TEAM_CACHE_KEY).catch(() => null);
        const item = await enqueueExpense(receiptToExpenseInput(rec, blob, team));
        setMsg(ctx.online
          ? { type: 'ok', text: `已存入記帳佇列，背景上傳 ${receiptFileName(f)} 並入帳中。` }
          : { type: 'warn', text: '已存入本機記帳佇列（目前離線），連網後會自動同步。' });
        setDone((d) => [{ id: item.client_tx_id, name: receiptFileName(f), queued: !ctx.online, link: null }, ...d].slice(0, 20));
        setBlob(null); setPreview(null); setOcrMsg(null);
        setF((s) => ({ ...blank(s.handler), target: s.target, ledger: s.ledger, currency: s.currency, payMethod: s.payMethod, category: '' }));
        topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      const r = await submitReceipt(rec, blob);
      setMsg(r.queued
        ? { type: 'warn', text: `已存入待同步佇列${r.error ? `（${r.error.message}）` : '（目前離線）'}，恢復連線後按「一鍵批次上傳」。` }
        : { type: 'ok', text: `已上傳 ${receiptFileName(f)} 並寫入《${CONFIG.sheets[f.ledger].label}》。` });
      setDone((d) => [{ id: r.item.id, name: receiptFileName(f), queued: r.queued, link: r.item.link }, ...d].slice(0, 20));
      setBlob(null); setPreview(null); setOcrMsg(null);
      setF((s) => ({ ...blank(s.handler), target: s.target, ledger: s.ledger, currency: s.currency, payMethod: s.payMethod, category: '' }));
      topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (err) { setMsg({ type: 'err', text: err.message }); }
    finally { setBusy(''); }
  };

  return (
    <div className="space-y-4" ref={topRef}>
      {msg && done.length > 0 && msg.type !== 'err' && (
        <div className={`card p-4 space-y-3 ${msg.type === 'ok' ? 'border-green-600/40' : 'border-orange-400'}`} data-testid="next-banner">
          <div className="flex gap-2 text-sm">{msg.type === 'ok' ? <CheckCircle2 className="text-green-600 shrink-0" size={18} /> : <CloudUpload className="text-orange-500 shrink-0" size={18} />}<span className="break-all">{msg.text}</span></div>
          <div className="grid grid-cols-2 gap-2">
            <button className="btn-primary text-lg" onClick={() => fileRef.current.click()} data-testid="shoot-next"><Camera />拍下一張（已送 {done.length} 張）</button>
            <button className="btn-ghost text-lg" onClick={() => galleryRef.current.click()} data-testid="upload-next"><ImagePlus />上傳下一張</button>
          </div>
        </div>
      )}
      {needLogin && <div className="card p-4 text-sm">請先點右上角「登入」Google。離線時仍可拍照，單據會先存進待同步佇列。</div>}
      {locked && (
        <div className="card p-4 flex gap-3 items-start border-warn" data-testid="readonly-lock">
          <Lock className="text-warn shrink-0" />
          <div className="text-sm"><b>唯讀權限</b>：你的帳號對「{RECEIPT_TARGETS[f.target].label}」沒有編輯權限，無法上傳單據。如需協助請聯絡司庫。</div>
        </div>
      )}

      <section className="card p-4 space-y-3">
        <div className="grid grid-cols-2 gap-2">
          {Object.entries(RECEIPT_TARGETS).map(([k, t]) => (
            <button key={k} onClick={() => set('target', k)} data-testid={`target-${k}`}
              className={`btn !py-2 text-sm border ${f.target === k ? 'bg-accent text-accentInk border-accent' : 'border-line'}`}>{t.label}</button>
          ))}
        </div>

        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={onPick} data-testid="camera-input" />
        <input ref={galleryRef} type="file" accept="image/*" className="hidden" onChange={onPick} data-testid="gallery-input" />
        {preview ? (
          <div className="relative">
            <img src={preview} alt="單據預覽" className="w-full max-h-80 object-contain rounded-xl bg-black/5" />
            <span className="absolute bottom-2 left-2 text-xs bg-black/70 text-white rounded px-2 py-0.5">{fmtBytes(blob.size)}</span>
            <span className="absolute bottom-2 right-2 flex gap-2">
              <button onClick={() => galleryRef.current.click()} className="btn !py-1.5 !px-3 text-sm bg-black/70 text-white" data-testid="replace-from-gallery"><ImagePlus size={14} />換一張</button>
              <button onClick={() => fileRef.current.click()} className="btn !py-1.5 !px-3 text-sm bg-black/70 text-white"><RefreshCw size={14} />重拍</button>
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => fileRef.current.click()} className="h-40 rounded-2xl border-2 border-dashed border-accent text-accent flex flex-col items-center justify-center gap-2 font-black text-lg" data-testid="shoot">
              <Camera size={40} />拍攝單據
              <span className="text-xs font-normal text-muted">紙本收據現場拍</span>
            </button>
            <button onClick={() => galleryRef.current.click()} className="h-40 rounded-2xl border-2 border-dashed border-line text-muted flex flex-col items-center justify-center gap-2 font-black text-lg" data-testid="upload">
              <ImagePlus size={40} />從相簿上傳
              <span className="text-xs font-normal">雲端發票／訂單截圖</span>
            </button>
          </div>
        )}

        <button onClick={() => runOcr()} disabled={!blob || !!busy} className="btn-ghost w-full" data-testid="ocr">
          {busy.includes('辨識') ? <><Loader2 className="animate-spin" size={18} />{busy}</> : <><Wand2 size={18} />重新辨識（發票 QR＋AI）</>}
        </button>
        {ocrMsg && (
          <div className={`text-sm rounded-xl p-3 flex gap-2 break-all ${ocrMsg.type === 'ok' ? 'bg-green-600/10 text-green-700' : 'bg-red-600/10 text-red-700'}`} data-testid="ocr-msg">
            {ocrMsg.type === 'ok' ? <CheckCircle2 size={18} className="shrink-0" /> : <AlertTriangle size={18} className="shrink-0" />}{ocrMsg.text}
          </div>
        )}
      </section>

      <section className="card p-4 grid grid-cols-2 gap-3">
        <Field label="日期"><input type="date" className="input" value={f.date} onChange={(e) => set('date', e.target.value)} /></Field>
        <Field label="經手人">
          {TEAM.length ? (
            <select className="input" value={f.handler} onChange={(e) => setHandler(e.target.value)} data-testid="f-handler">{TEAM.map((n) => <option key={n}>{n}</option>)}</select>
          ) : <input className="input" value={f.handler} onChange={(e) => setHandler(e.target.value)} placeholder="姓名" />}
        </Field>
        <Field label="品項說明" full><input className="input" value={f.item} onChange={(e) => set('item', e.target.value)} placeholder="例：勞作材料（色紙、膠水）" data-testid="f-item" /></Field>
        <Field label="幣別">
          <div className="grid grid-cols-3 gap-1">
            {CURRENCIES.map((c) => <button key={c} type="button" onClick={() => set('currency', c)} className={`py-3 rounded-xl text-sm font-bold border ${f.currency === c ? 'bg-accent text-accentInk border-accent' : 'border-line'}`}>{c}</button>)}
          </div>
        </Field>
        <Field label="金額"><input className="input" inputMode="decimal" value={f.amount} onChange={(e) => set('amount', e.target.value.replace(/[^\d.]/g, ''))} placeholder="0" data-testid="f-amount" /></Field>
        {f.currency !== 'TWD' && (
          <Field label={`匯率（1 ${f.currency} = ? TWD）`}><input className="input" inputMode="decimal" value={f.rate} onChange={(e) => set('rate', e.target.value.replace(/[^\d.]/g, ''))} /></Field>
        )}
        {f.currency !== 'TWD' && Number(f.amount) > 0 && Number(f.rate) > 0 && (
          <div className="self-end pb-3 text-sm text-muted">≈ TWD {Math.round(Number(f.amount) * Number(f.rate)).toLocaleString()}</div>
        )}
        <Field label="預算項目／分類">
          <select className="input" value={f.category} onChange={(e) => set('category', e.target.value)} data-testid="f-category">
            <option value="">請選擇分類</option>
            {catOptions.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="付款方式"><select className="input" value={f.payMethod} onChange={(e) => set('payMethod', e.target.value)}>{PAY.map((p) => <option key={p}>{p}</option>)}</select></Field>
        <Field label="寫入收支表" full>
          <div className="grid grid-cols-2 gap-2">
            {[['expense', '短宣隊收支登記表'], ['fund', '公積金收支表']].map(([k, l]) => (
              <button key={k} type="button" onClick={() => set('ledger', k)} className={`py-3 rounded-xl text-sm font-bold border ${f.ledger === k ? 'bg-accent text-accentInk border-accent' : 'border-line'}`}>{l}</button>
            ))}
          </div>
        </Field>
        {f.item && Number(f.amount) > 0 && <p className="col-span-2 text-xs text-muted break-all">檔名：{receiptFileName(f)}</p>}
        <button onClick={submit} disabled={!valid || !!busy || locked || (needLogin && ctx.online)} className="btn-primary col-span-2 text-lg" data-testid="submit">
          {busy ? <><Loader2 className="animate-spin" />{busy}</> : locked ? <><Lock />唯讀，無法送出</> : <><Send />{ctx.online ? '送出並入帳' : '存入待同步佇列'}</>}
        </button>
        {msg && (msg.type === 'err' || done.length === 0) && (
          <div className={`col-span-2 text-sm rounded-xl p-3 flex gap-2 ${msg.type === 'ok' ? 'bg-green-600/10 text-green-700' : msg.type === 'warn' ? 'bg-orange-500/10 text-orange-700' : 'bg-red-600/10 text-red-700'}`} data-testid="submit-msg">
            {msg.type === 'ok' ? <CheckCircle2 size={18} className="shrink-0" /> : <AlertTriangle size={18} className="shrink-0" />}{msg.text}
          </div>
        )}
      </section>

      {USE_SUPABASE_LEDGER && <ExpenseSyncPanel ctx={ctx} />}
      <QueuePanel ctx={ctx} />
    </div>
  );
}

function Field({ label, full, children }) {
  return <label className={`min-w-0 ${full ? 'col-span-2' : ''}`}><span className="label">{label}</span>{children}</label>;
}

function QueuePanel({ ctx }) {
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState('');
  useEffect(() => { const r = () => queueItems().then(setItems); r(); return onDbChange(r); }, []);
  if (!items.length && !result) return null;

  const sync = async () => {
    setResult('');
    try {
      if (!USE_MOCK && !ctx.user) await ctx.login();
      const r = await flushQueue((i, n) => setBusy(`同步中 ${i}/${n}`));
      setResult(r.failed ? `成功 ${r.ok} 筆，失敗 ${r.failed} 筆：${r.errors.join('；')}` : `全部 ${r.ok} 筆同步完成 ✅`);
    } catch (e) { setResult(e.message); }
    finally { setBusy(''); }
  };

  return (
    <section className="card p-4 space-y-3 border-orange-400" data-testid="queue-panel">
      <h2 className="font-black flex items-center gap-2"><CloudUpload className="text-orange-500" />待同步單據 <span className="text-orange-500">{items.length}</span></h2>
      <ul className="divide-y divide-line">
        {items.map((it) => (
          <li key={it.id} className="py-2 flex items-center gap-2 text-sm">
            <div className="flex-1 min-w-0">
              <div className="font-bold truncate">{it.record.item}・{it.record.currency} {it.record.amount}</div>
              <div className="text-xs text-muted">{it.record.date}・{RECEIPT_TARGETS[it.record.target].label}{it.status === 'photo-uploaded' && '・照片已上傳，待入帳'}{it.error && `・${it.error}`}</div>
            </div>
            <button className="p-2 text-muted" aria-label="刪除" onClick={() => { if (confirm('確定刪除這筆尚未同步的單據？')) removeQueueItem(it.id); }}><Trash2 size={16} /></button>
          </li>
        ))}
      </ul>
      {items.length > 0 && (
        <button onClick={sync} disabled={!ctx.online || !!busy} className="btn w-full bg-orange-500 text-white" data-testid="flush">
          {busy ? <><Loader2 className="animate-spin" />{busy}</> : <><CloudUpload />{ctx.online ? '一鍵批次上傳同步' : '離線中，連網後可同步'}</>}
        </button>
      )}
      {result && <p className="text-sm" data-testid="flush-result">{result}</p>}
    </section>
  );
}
