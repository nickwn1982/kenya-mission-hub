import { useEffect, useRef, useState } from 'react';
import { Camera, Loader2, Wand2, Lock, Send, RefreshCw, Trash2, CloudUpload, CheckCircle2, AlertTriangle, ImagePlus } from 'lucide-react';
import { CONFIG, USE_MOCK } from '../lib/config.js';
import { ymd, defaultReceiptTarget } from '../lib/dates.js';
import { compressImage, blobToBase64, fmtBytes } from '../lib/image.js';
import { ocrReceipt } from '../lib/ai.js';
import { google, hasValidToken } from '../lib/google.js';
import { RECEIPT_TARGETS, receiptFileName, receiptPermission, submitReceipt, queueItems, flushQueue, removeQueueItem } from '../lib/offline.js';
import { onDbChange } from '../lib/db.js';

const CURRENCIES = ['TWD', 'KES', 'USD'];
const PAY = ['現金', '轉帳', '信用卡', 'M-Pesa', '公積金萬用罐'];

const blank = (handler) => ({
  target: defaultReceiptTarget(), ledger: 'expense', date: ymd(), item: '', currency: defaultReceiptTarget() === 'local' ? 'KES' : 'TWD',
  amount: '', rate: '', category: '', payMethod: '現金', receiptType: '收據／發票', handler,
});

export default function Receipt({ ctx }) {
  const myName = ctx.user?.name || '';
  const [f, setF] = useState(() => blank(CONFIG.team.find((n) => myName.includes(n)) || CONFIG.team[0] || myName));
  const [blob, setBlob] = useState(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState(null);
  const [ocrMsg, setOcrMsg] = useState(null);
  const [perm, setPerm] = useState(null);
  const [cats, setCats] = useState([]);
  const fileRef = useRef(null);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const needLogin = !USE_MOCK && !ctx.user;

  useEffect(() => { set('rate', f.currency === 'TWD' ? '' : String(CONFIG.rates[f.currency] || '')); }, [f.currency]);
  useEffect(() => {
    if (needLogin) { setPerm(null); return; }
    setPerm(null);
    receiptPermission(f.target).then(setPerm).catch(() => setPerm({ canUpload: false, canEditFinance: false }));
  }, [f.target, needLogin, ctx.online]);
  useEffect(() => {
    // 預算項目候選：讀取收支登記表「預算表」A 欄
    if (USE_MOCK || needLogin || !ctx.online || !CONFIG.sheets.expense.id) { setCats(['勞作材料', '禮物', '交通', '餐費', '住宿', '其他']); return; }
    google.sheetValues(CONFIG.sheets.expense.id, '預算表!A2:A30').then((v) => setCats(v.flat().filter(Boolean))).catch(() => {});
  }, [needLogin, ctx.online]);
  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  const onPick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy('壓縮中…'); setMsg(null);
    try {
      const out = await compressImage(file);
      setBlob(out); setPreview(URL.createObjectURL(out));
    } catch (err) { setMsg({ type: 'err', text: `圖片處理失敗：${err.message}` }); }
    finally { setBusy(''); }
  };

  const runOcr = async () => {
    if (!blob) return;
    setMsg(null); setOcrMsg(null);
    // AI Proxy 只接受已登入隊員：未登入或登入已過期時先請使用者登入
    if (!USE_MOCK && CONFIG.aiProxyUrl && !hasValidToken()) {
      try { await ctx.login(); } catch { /* 由 App 顯示錯誤 */ }
      if (!hasValidToken()) { setOcrMsg({ type: 'err', text: '請先登入 Google（右上角「登入」）才能使用 AI 辨識。' }); return; }
    }
    setBusy('AI 辨識中…');
    try {
      let r;
      if (USE_MOCK && !CONFIG.aiProxyUrl) {
        await new Promise((res) => setTimeout(res, 700));
        r = { date: ymd(), item: '勞作材料（色紙、膠水）', currency: f.currency, amount: f.currency === 'KES' ? 1500 : 1250 };
      } else r = await ocrReceipt(await blobToBase64(blob), blob.type);
      setF((s) => ({
        ...s,
        date: /^\d{4}-\d{2}-\d{2}$/.test(r.date || '') ? r.date : s.date,
        item: r.item || s.item,
        currency: CURRENCIES.includes(r.currency) ? r.currency : s.currency,
        amount: r.amount != null && !Number.isNaN(Number(r.amount)) ? String(r.amount) : s.amount,
      }));
      setOcrMsg({ type: 'ok', text: 'AI 已填入辨識結果，請核對後再送出。' });
    } catch (err) { setOcrMsg({ type: 'err', text: `辨識失敗（${err.message}），請手動填寫。` }); }
    finally { setBusy(''); }
  };

  const valid = blob && f.item.trim() && Number(f.amount) > 0 && f.handler && (f.currency === 'TWD' || Number(f.rate) > 0);
  const locked = perm && !perm.canUpload;

  const submit = async () => {
    if (!valid || locked) return;
    setBusy('上傳中…'); setMsg(null);
    try {
      const r = await submitReceipt({ ...f, amount: Number(f.amount), rate: Number(f.rate) || '' }, blob);
      setMsg(r.queued
        ? { type: 'warn', text: `已存入待同步佇列${r.error ? `（${r.error.message}）` : '（目前離線）'}，恢復連線後按「一鍵批次上傳」。` }
        : { type: 'ok', text: `已上傳 ${receiptFileName(f)} 並寫入《${CONFIG.sheets[f.ledger].label}》。` });
      setBlob(null); setPreview(null);
      setF((s) => ({ ...blank(s.handler), target: s.target, ledger: s.ledger, currency: s.currency }));
    } catch (err) { setMsg({ type: 'err', text: err.message }); }
    finally { setBusy(''); }
  };

  return (
    <div className="space-y-4">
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
        {preview ? (
          <div className="relative">
            <img src={preview} alt="單據預覽" className="w-full max-h-80 object-contain rounded-xl bg-black/5" />
            <span className="absolute bottom-2 left-2 text-xs bg-black/70 text-white rounded px-2 py-0.5">{fmtBytes(blob.size)}</span>
            <button onClick={() => fileRef.current.click()} className="absolute bottom-2 right-2 btn !py-1.5 !px-3 text-sm bg-black/70 text-white"><RefreshCw size={14} />重拍</button>
          </div>
        ) : (
          <button onClick={() => fileRef.current.click()} className="w-full h-40 rounded-2xl border-2 border-dashed border-accent text-accent flex flex-col items-center justify-center gap-2 font-black text-lg" data-testid="shoot">
            <Camera size={40} />拍攝單據
            <span className="text-xs font-normal text-muted flex items-center gap-1"><ImagePlus size={12} />電腦上可選擇圖片檔</span>
          </button>
        )}

        <button onClick={runOcr} disabled={!blob || !!busy || !ctx.online} className="btn-ghost w-full" data-testid="ocr">
          {busy === 'AI 辨識中…' ? <><Loader2 className="animate-spin" size={18} />AI 辨識中…</> : <><Wand2 size={18} />AI 自動辨識（日期／品項／幣別／金額）</>}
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
          {CONFIG.team.length ? (
            <select className="input" value={f.handler} onChange={(e) => set('handler', e.target.value)}>{CONFIG.team.map((n) => <option key={n}>{n}</option>)}</select>
          ) : <input className="input" value={f.handler} onChange={(e) => set('handler', e.target.value)} placeholder="姓名" />}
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
          <input className="input" list="cats" value={f.category} onChange={(e) => set('category', e.target.value)} placeholder="選擇或輸入" />
          <datalist id="cats">{cats.map((c) => <option key={c} value={c} />)}</datalist>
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
        {msg && (
          <div className={`col-span-2 text-sm rounded-xl p-3 flex gap-2 ${msg.type === 'ok' ? 'bg-green-600/10 text-green-700' : msg.type === 'warn' ? 'bg-orange-500/10 text-orange-700' : 'bg-red-600/10 text-red-700'}`} data-testid="submit-msg">
            {msg.type === 'ok' ? <CheckCircle2 size={18} className="shrink-0" /> : <AlertTriangle size={18} className="shrink-0" />}{msg.text}
          </div>
        )}
      </section>

      <QueuePanel ctx={ctx} />
    </div>
  );
}

function Field({ label, full, children }) {
  return <label className={full ? 'col-span-2' : ''}><span className="label">{label}</span>{children}</label>;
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
