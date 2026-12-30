import { useEffect, useState } from 'react';
import { DownloadCloud, Loader2, Trash2, FolderLock, FolderOpen, Languages, PhoneCall, Settings, HardDrive, CheckCircle2, XCircle, RefreshCw, Plane, ExternalLink, Volume2, Map as MapIcon } from 'lucide-react';
import ThemeSwitch from '../components/ThemeSwitch.jsx';
import AppGuide from '../components/AppGuide.jsx';
import PersonalDocs from '../components/PersonalDocs.jsx';
import MediaZone from '../components/MediaZone.jsx';
import { syncOfflinePack, packMeta, packItems, clearPack } from '../lib/offline.js';
import { folderOverview } from '../lib/data.js';
import { onDbChange } from '../lib/db.js';
import { fmtBytes } from '../lib/image.js';
import { SEMA } from '../lib/sema.js';
import { BORDERLINES } from '../lib/v2content.js';
import { USE_MOCK, CONFIG, OFFLINE_LIMIT_BYTES } from '../lib/config.js';
import { checkOfflineReady } from '../lib/offlineReady.js';

export default function Tools({ ctx, logout }) {
  return (
    <div className="space-y-4">
      <PersonalDocs ctx={ctx} />
      <MediaZone ctx={ctx} />
      <AppGuide />
      <OfflineReady ctx={ctx} />
      <OfflinePack ctx={ctx} />
      <Emergency />
      <MinistryTools />
      <SemaCards />
      <Folders ctx={ctx} />
      <SettingsCard ctx={ctx} logout={logout} />
    </div>
  );
}

/** 出發前離線就緒檢查：殼層快取＋離線包＋三語音檔，全部打勾再測飛航模式 */
function OfflineReady({ ctx }) {
  const [st, setSt] = useState(null);
  const refresh = () => checkOfflineReady().then(setSt).catch(() => {});
  useEffect(() => { refresh(); return onDbChange(refresh); }, []);
  const Row = ({ ok, label, hint }) => (
    <li className="flex items-start gap-2 text-[15px]">
      {ok ? <CheckCircle2 size={19} className="text-green-700 shrink-0 mt-0.5" /> : <XCircle size={19} className="text-warn shrink-0 mt-0.5" />}
      <span><b>{label}</b>{hint && <span className="text-muted">・{hint}</span>}</span>
    </li>
  );
  return (
    <section className="card p-4 space-y-3" data-testid="offline-ready">
      <h2 className="font-black flex items-center gap-2"><Plane size={18} className="text-accent" />離線就緒檢查（出發前）</h2>
      {!st ? <Loader2 className="animate-spin text-muted" /> : (
        <>
          <ul className="space-y-1.5">
            <Row ok={st.shellCached} label="APP 本體已快取" hint={st.shellCached ? '飛航模式打得開' : '連網開啟 APP 等 10 秒再重新檢查'} />
            <Row ok={st.packSynced} label="離線包已同步" hint={st.packSynced ? new Date(st.packAt).toLocaleString('zh-TW') : '請按下方一鍵同步離線包'} />
            <Row ok={st.audioCount === 3} label={`約拿三語音檔 ${st.audioCount}/3`} hint={st.audioCount === 3 ? '中／英／Kiswahili 都在裝置上' : '到劇本敬拜下載，或同步離線包一併下載'} />
            <Row ok={st.standalone} label="從主畫面圖示開啟" hint={st.standalone ? '目前是主畫面模式' : '目前是瀏覽器分頁，請先加入主畫面再用圖示開啟'} />
          </ul>
          {st.ready
            ? <p className="text-sm font-bold text-green-700">✅ 全部就緒。請完全關閉 APP → 開飛航模式 → 從主畫面圖示開啟測試。</p>
            : <p className="text-sm text-warn font-bold">尚未全部就緒，先補齊上面打叉的項目，再測飛航模式。</p>}
          <button className="btn-ghost w-full" onClick={refresh} data-testid="offline-ready-refresh"><RefreshCw size={16} />重新檢查</button>
        </>
      )}
    </section>
  );
}

function OfflinePack({ ctx }) {
  const [meta, setMeta] = useState(null);
  const [counts, setCounts] = useState({});
  const [prog, setProg] = useState(null);
  const [err, setErr] = useState('');
  const [est, setEst] = useState(null);
  const refresh = async () => {
    setMeta(await packMeta());
    const c = {}; (await packItems()).forEach((p) => { c[p.kind] = (c[p.kind] || 0) + 1; }); setCounts(c);
    navigator.storage?.estimate?.().then(setEst).catch(() => {});
  };
  useEffect(() => { refresh(); return onDbChange(refresh); }, []);

  const sync = async () => {
    setErr('');
    try {
      if (!USE_MOCK && !ctx.user) await ctx.login();
      await syncOfflinePack((i, n, t) => setProg({ i, n, t }));
    } catch (e) { setErr(e.message); }
    finally { setProg(null); }
  };
  const labels = { script: '劇本', lesson: '教案', worship: '詩歌譜', emergency: '緊急聯絡' };

  return (
    <section className="card p-4 space-y-3" data-testid="offline-pack">
      <h2 className="font-black flex items-center gap-2"><HardDrive size={18} />離線包（馬賽 3 天無電無網）</h2>
      {meta ? (
        <div className="text-sm space-y-1" data-testid="pack-meta">
          <div className="flex items-center gap-1 text-green-700 font-bold"><CheckCircle2 size={16} />已同步 {meta.count} 項・共 {fmtBytes(meta.bytes)}（上限 {fmtBytes(OFFLINE_LIMIT_BYTES)}，沒用滿是正常的）</div>
          <div className="text-muted">{new Date(meta.syncedAt).toLocaleString('zh-TW')}・{Object.entries(counts).map(([k, v]) => `${labels[k] || k} ${v}`).join('、')}・Sema 卡內建{meta.audioLangs?.length ? `・約拿音檔 ${meta.audioLangs.length}/3（約 19MB 另存，不計入上面容量）` : ''}</div>
          {meta.skipped?.length > 0 && (
            <details className="text-warn">
              <summary className="font-bold cursor-pointer">略過 {meta.skipped.length} 項（點開看清單）</summary>
              <ul className="list-disc pl-5 mt-1 space-y-0.5">
                {meta.skipped.map((s, i) => <li key={i}>{s.title}・{s.reason}</li>)}
              </ul>
            </details>
          )}
        </div>
      ) : <p className="text-sm text-muted">尚未同步。出發前（1/17 前）請在有網路時同步一次，並開飛航模式測試。</p>}
      {est && <p className="text-xs text-muted">裝置可用儲存空間：{fmtBytes(est.quota - est.usage)}</p>}
      <div className="flex gap-2">
        <button className="btn-primary flex-1" onClick={sync} disabled={!!prog || (!ctx.online && !USE_MOCK)} data-testid="sync-pack">
          {prog ? <><Loader2 className="animate-spin" />{prog.i}/{prog.n}</> : <><DownloadCloud />一鍵同步離線包</>}
        </button>
        {meta && <button className="btn-ghost" aria-label="清除離線包" onClick={() => confirm('清除裝置上的離線包？') && clearPack()}><Trash2 size={18} /></button>}
      </div>
      {prog && <p className="text-xs text-muted truncate">正在下載：{prog.t}</p>}
      {err && <p className="text-sm text-warn">{err}</p>}
      <p className="text-xs text-muted">包含：教案、《約拿與大魚》劇本、敬拜譜面、緊急聯絡、Sema 三語卡，並一併下載《約拿與大魚》中／英／史瓦希里語音檔（約 19MB，另存裝置）；不含影片，離線包總量上限 50MB（避免 iOS 自動清除）。</p>
    </section>
  );
}

function Emergency() {
  const [doc, setDoc] = useState(null);
  useEffect(() => {
    const r = async () => setDoc((await packItems()).find((p) => p.kind === 'emergency') || null);
    r(); return onDbChange(r);
  }, []);
  return (
    <details className="card p-4" data-testid="emergency">
      <summary className="font-black flex items-center gap-2 cursor-pointer"><PhoneCall size={18} />緊急聯絡資訊</summary>
      <div className="mt-3 space-y-1.5 text-[17px]">
        {!doc && <p className="text-sm text-muted">同步離線包後顯示（來源：03_隊務行政與後勤 中標題含「緊急聯絡」的文件）。</p>}
        {doc?.blocks?.map((b, i) => {
          const tel = b.text.match(/(\+?\d[\d\s-]{6,}\d)/);
          return (
            <p key={i} className={b.type.startsWith('h') ? 'font-black pt-1' : ''}>
              {b.type === 'line' ? <><b>{b.speaker}：</b>{b.text}</> : b.text}
              {tel && <a className="ml-2 text-accent font-bold underline" href={`tel:${tel[1].replace(/[\s-]/g, '')}`}>撥打</a>}
            </p>
          );
        })}
      </div>
    </details>
  );
}

/** 延伸事工入口：《穿越邊界》與 Sema 卡並列 */
function MinistryTools() {
  return (
    <section className="grid grid-cols-2 gap-2" data-testid="ministry-tools">
      <a href={BORDERLINES.url} target="_blank" rel="noopener noreferrer" className="card p-3 flex flex-col gap-1" data-testid="borderlines">
        <MapIcon className="text-accent" />
        <span className="font-black leading-tight">{BORDERLINES.title}</span>
        <span className="text-xs text-muted">{BORDERLINES.note}</span>
        <span className="text-xs text-accent font-bold flex items-center gap-1 mt-auto pt-1">開啟 APP<ExternalLink size={12} /></span>
      </a>
      <a href="#sema" className="card p-3 flex flex-col gap-1" onClick={(e) => { e.preventDefault(); document.querySelector('[data-testid=sema]')?.scrollIntoView({ behavior: 'smooth' }); }}>
        <Languages className="text-accent" />
        <span className="font-black leading-tight">Sema 三語離線翻譯卡</span>
        <span className="text-xs text-muted">中／英／斯瓦希里語，內建離線</span>
        <span className="text-xs text-accent font-bold mt-auto pt-1">往下查看</span>
      </a>
    </section>
  );
}

function SemaCards() {
  const [g, setG] = useState(0);
  const [noSwVoice, setNoSwVoice] = useState(false);
  // Android Chrome：語音清單非同步載入，且多數裝置未安裝史瓦希里語音包，
  // 指定 sw-KE 又無對應語音時會完全無聲（乃一回報）。先預載語音，朗讀時挑選：
  // 史瓦希里語音優先，否則退回英文語音唸（拼音式發音仍可溝通），避免無聲。
  useEffect(() => {
    if (!('speechSynthesis' in window)) return undefined;
    const check = () => {
      const vs = speechSynthesis.getVoices();
      if (vs.length) setNoSwVoice(!vs.some((v) => v.lang?.toLowerCase().startsWith('sw')));
    };
    check();
    speechSynthesis.addEventListener?.('voiceschanged', check);
    return () => speechSynthesis.removeEventListener?.('voiceschanged', check);
  }, []);
  const speak = (text) => {
    try {
      const vs = speechSynthesis.getVoices();
      const voice = vs.find((v) => v.lang?.toLowerCase().startsWith('sw'))
        || vs.find((v) => v.lang?.toLowerCase().startsWith('en')) || null;
      const u = new SpeechSynthesisUtterance(text);
      if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = 'sw-KE';
      u.rate = 0.85;
      // Android Chrome 在 cancel() 後同一個 tick 直接 speak() 常被吞掉；先 resume 再延遲送出
      speechSynthesis.resume();
      if (speechSynthesis.speaking || speechSynthesis.pending) {
        speechSynthesis.cancel();
        setTimeout(() => speechSynthesis.speak(u), 60);
      } else speechSynthesis.speak(u);
    } catch { /* ignore */ }
  };
  return (
    <section className="card p-4 space-y-3" data-testid="sema">
      <h2 className="font-black flex items-center gap-2"><Languages size={18} />Sema 三語快捷卡</h2>
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {SEMA.map((s, i) => (
          <button key={s.group} onClick={() => setG(i)} className={`shrink-0 px-3 py-1.5 rounded-full text-sm font-bold border ${g === i ? 'bg-accent text-accentInk border-accent' : 'border-line'}`}>{s.group}</button>
        ))}
      </div>
      {noSwVoice && <p className="text-xs text-muted">此裝置未安裝史瓦希里語音，先以英文語音朗讀；Android 可至「設定→語言與輸入→文字轉語音」下載 Kiswahili 語音包，發音會更準。</p>}
      <ul className="divide-y divide-line">
        {SEMA[g].items.map(([zh, en, sw]) => (
          <li key={zh} className="py-2.5 flex items-center gap-2">
            <div className="flex-1">
              <div className="text-xl font-black">{sw}</div>
              <div className="text-sm text-muted">{zh}・{en}</div>
            </div>
            {'speechSynthesis' in window && <button className="p-2 text-accent" aria-label={`朗讀 ${sw}`} onClick={() => speak(sw.split('/')[0])}><Volume2 size={20} /></button>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Folders({ ctx }) {
  const [state, setState] = useState({ loading: false, items: null, err: '' });
  const can = USE_MOCK || (ctx.user && ctx.online);
  useEffect(() => {
    if (!can) return;
    setState({ loading: true, items: null, err: '' });
    folderOverview().then((items) => setState({ loading: false, items, err: '' })).catch((e) => setState({ loading: false, items: null, err: e.message }));
  }, [can]);
  return (
    <section className="card p-4 space-y-2" data-testid="folders">
      <h2 className="font-black flex items-center gap-2"><FolderOpen size={18} />我的資料夾權限</h2>
      {!can && <p className="text-sm text-muted">登入並連網後顯示（與 Google Drive 權限完全一致）。</p>}
      {state.loading && <Loader2 className="animate-spin text-muted" />}
      {state.err && <p className="text-sm text-warn">{state.err}</p>}
      <ul className="divide-y divide-line">
        {state.items?.map((f) => (
          <li key={f.id} className="py-2 flex items-center gap-2 text-sm">
            {f.canEdit ? <FolderOpen size={18} className="text-accent shrink-0" /> : <FolderLock size={18} className="text-muted shrink-0" />}
            <span className="flex-1">{f.name}</span>
            <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${f.canEdit ? 'bg-green-600/10 text-green-700' : 'bg-black/5 text-muted'}`}>{f.canEdit ? '可編輯' : '唯讀'}</span>
            {f.link && <a href={f.link} target="_blank" rel="noopener noreferrer" aria-label="在 Drive 開啟"><ExternalLink size={16} className="text-muted" /></a>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function SettingsCard({ ctx, logout }) {
  return (
    <section className="card p-4 space-y-3">
      <h2 className="font-black flex items-center gap-2"><Settings size={18} />顯示與設定</h2>
      <ThemeSwitch theme={ctx.theme} setTheme={ctx.setTheme} />
      <dl className="text-xs text-muted grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        <dt>資料模式</dt><dd>{USE_MOCK ? '展示模式（假資料）' : '真實 Google 模式'}</dd>
        <dt>AI Proxy</dt><dd>{!CONFIG.ai.enabled ? '未設定（使用本機規則解析）' : CONFIG.ai.backend === 'worker' ? 'Cloudflare Worker' : 'Netlify Functions'}</dd>
        <dt>帳號</dt><dd>{ctx.user?.email || '未登入'}</dd>
        <dt>版本</dt><dd>v2.0.0</dd>
      </dl>
      {!USE_MOCK && ctx.user && <button className="btn-ghost w-full" onClick={logout}>登出 Google</button>}
      <p className="text-xs text-muted">安裝：iPhone 用 Safari →「分享」→「加入主畫面」；Android 用 Chrome → 選單 →「安裝應用程式」。</p>
    </section>
  );
}
