import { useState } from 'react';
import { Search, Plane, Video, CalendarDays, ExternalLink, Loader2, Sparkles, WifiOff, MapPin, BookOpenText, Languages, PhoneCall } from 'lucide-react';
import { CONFIG, TRIP, USE_MOCK } from '../lib/config.js';
import { daysBetween, parseYmd, fmtMD, ymd } from '../lib/dates.js';
import { nlSearch } from '../lib/data.js';
import { FOLDER_HINTS } from '../lib/ai.js';
import { useLocalState } from '../lib/hooks.js';
import { ITINERARY } from '../lib/v2content.js';
import Rehearsals from '../components/v2/Rehearsals.jsx';
import Schedule from '../components/v2/Schedule.jsx';
import Checklist from '../components/v2/Checklist.jsx';

const FOLDER_LABEL = { ...Object.fromEntries(FOLDER_HINTS.map((h) => [h.key, h.label])), receiptPre: '5-2 行前收據', receiptLocal: '5-3 肯亞當地單據' };

const EXAMPLES = ['昨天肯亞短宣開會資料', '5-2 收據', '大衛與歌利亞劇本', '本週教案'];

const SUBS = [['overview', '總覽'], ['schedule', '營會行程'], ['checklist', '行前清單']];

export default function Home({ ctx }) {
  const [sub, setSub] = useLocalState('kmh.homeSub', 'overview');
  return (
    <div className="space-y-4">
      <div className="flex gap-1 p-1 card" role="tablist" aria-label="首頁分頁">
        {SUBS.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={sub === k} onClick={() => setSub(k)} data-testid={`home-${k}`}
            className={`flex-1 py-2 rounded-xl text-sm font-bold ${sub === k ? 'bg-ink text-bg' : 'text-muted'}`}>{l}</button>
        ))}
      </div>
      {sub === 'schedule' && <Schedule ctx={ctx} />}
      {sub === 'checklist' && <Checklist ctx={ctx} />}
      {sub === 'overview' && (
        <>
          <ModeSwitch ctx={ctx} />
          {ctx.mode === 'prep' ? <PrepPanel ctx={ctx} /> : <FieldPanel setTab={ctx.setTab} setSub={setSub} />}
          <SmartSearch ctx={ctx} />
        </>
      )}
    </div>
  );
}

function ModeSwitch({ ctx }) {
  const opts = [['auto', '自動'], ['prep', '行前籌備'], ['field', '肯亞現地']];
  return (
    <div className="flex items-center gap-1 p-1 card" role="radiogroup" aria-label="模式">
      {opts.map(([k, l]) => (
        <button key={k} role="radio" aria-checked={ctx.modePref === k} onClick={() => ctx.setModePref(k)} data-testid={`mode-${k}`}
          className={`flex-1 py-2 rounded-xl text-sm font-bold ${ctx.modePref === k ? 'bg-accent text-accentInk' : 'text-muted'}`}>{l}</button>
      ))}
    </div>
  );
}

function PrepPanel({ ctx }) {
  const today = new Date();
  const left = daysBetween(today, parseYmd(TRIP.departure));
  const isMonday = today.getDay() === 1;
  return (
    <>
      <section className="card overflow-hidden">
        <img src={`${import.meta.env.BASE_URL}icons/banner.jpg`} alt="2027 巴拿巴短宣隊 肯亞短宣" className="w-full h-28 object-cover" />
        <div className="p-4 flex items-center gap-3">
          <Plane className="text-accent shrink-0" size={30} />
          <div className="flex-1">
            <div className="text-sm text-muted">距離 {fmtMD(TRIP.departure)} 出發</div>
            <div className="text-4xl font-black text-accent" data-testid="countdown">{left > 0 ? `${left} 天` : '出發囉！'}</div>
          </div>
        </div>
      </section>

      <Rehearsals member={ctx.member} />

      {/* 內部連結：僅隊員驗證後渲染 */}
      {ctx.member && CONFIG.meet.length > 0 && (
        <section className={`card p-4 ${isMonday ? 'ring-2 ring-accent' : ''}`}>
          <h2 className="font-black mb-2 flex items-center gap-2"><Video size={18} />週一 Google Meet {isMonday && <span className="text-xs bg-accent text-accentInk rounded-full px-2 py-0.5">今天開會</span>}</h2>
          <div className="grid grid-cols-3 gap-2">
            {CONFIG.meet.map((m) => (
              <a key={m.name} href={m.url} target="_blank" rel="noopener noreferrer" className="btn-ghost !px-2 text-sm">{m.name}</a>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function FieldPanel({ setTab, setSub }) {
  const today = ymd();
  return (
    <>
      <section className="card p-4">
        <h2 className="font-black mb-3 flex items-center gap-2"><MapPin size={18} />肯亞行程 1/16–1/23</h2>
        <ol className="space-y-2">
          {ITINERARY.filter((d) => d.date >= '2027-01-16').map((d) => {
            const isToday = d.date === today;
            return (
              <li key={d.date} className={`rounded-xl p-3 border ${isToday ? 'border-accent bg-accent/10' : 'border-line'}`}>
                <div className="flex items-center gap-2">
                  <span className="font-black w-20 shrink-0">{fmtMD(d.date)}</span>
                  <span className="font-bold flex-1">{d.title}</span>
                  {d.offline && <WifiOff size={16} className="text-warn" aria-label="無網路" />}
                  {isToday && <span className="text-xs bg-accent text-accentInk rounded-full px-2">今天</span>}
                </div>
                {d.note && <div className="text-sm text-muted mt-1 pl-[5.5rem]">{d.note}</div>}
              </li>
            );
          })}
        </ol>
      </section>
      <section className="grid grid-cols-2 gap-2">
        <button className="btn-ghost flex-col !py-4 text-sm" onClick={() => setSub('schedule')}><CalendarDays />營會輪站</button>
        <button className="btn-ghost flex-col !py-4 text-sm" onClick={() => setTab('scripts')}><BookOpenText />劇本教案</button>
        <button className="btn-ghost flex-col !py-4 text-sm" onClick={() => setTab('tools')}><Languages />Sema 卡</button>
        <button className="btn-ghost flex-col !py-4 text-sm" onClick={() => setTab('tools')}><PhoneCall />緊急聯絡</button>
      </section>
    </>
  );
}

function SmartSearch({ ctx }) {
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState(null);
  const [err, setErr] = useState('');
  const needLogin = !USE_MOCK && !ctx.user;

  const run = async (text) => {
    const query = (text ?? q).trim();
    if (!query) return;
    setQ(query); setBusy(true); setErr(''); setRes(null);
    try { setRes(await nlSearch(query)); }
    catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  return (
    <section className="card p-4">
      <h2 className="font-black mb-2 flex items-center gap-2"><Sparkles size={18} />智慧搜尋</h2>
      <form onSubmit={(e) => { e.preventDefault(); run(); }} className="flex gap-2">
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="例：昨天肯亞短宣開會資料" enterKeyHint="search" data-testid="search-input" aria-label="搜尋" />
        <button className="btn-primary !px-4" disabled={busy || needLogin || !ctx.online} aria-label="搜尋">{busy ? <Loader2 className="animate-spin" size={20} /> : <Search size={20} />}</button>
      </form>
      <div className="flex flex-wrap gap-2 mt-2">
        {EXAMPLES.map((e) => <button key={e} onClick={() => run(e)} disabled={needLogin || !ctx.online} className="text-xs px-3 py-1.5 rounded-full border border-line text-muted">{e}</button>)}
      </div>
      {needLogin && <p className="text-sm text-muted mt-2">請先點右上角「登入」，搜尋結果會依你的 Google Drive 權限顯示。</p>}
      {!ctx.online && <p className="text-sm text-warn mt-2">離線中無法搜尋，已同步的內容請到「劇本敬拜」或「資料工具」查看。</p>}
      {err && <p className="text-sm text-warn mt-2">{err}</p>}

      {res && (
        <div className="mt-3 space-y-3" data-testid="search-results">
          <div className="text-xs text-muted flex flex-wrap gap-x-3">
            <span>解析（{res.parsed.source === 'gemini' ? 'Gemini' : '本機規則'}）：</span>
            {res.parsed.dateFrom && <span>📅 {res.parsed.dateFrom}{res.parsed.dateTo && res.parsed.dateTo !== res.parsed.dateFrom ? ` ~ ${res.parsed.dateTo}` : ''}</span>}
            {res.parsed.folder && <span>📁 {FOLDER_LABEL[res.parsed.folder] || res.parsed.folder}</span>}
            {res.parsed.keywords?.length > 0 && <span>🔑 {res.parsed.keywords.join('、')}</span>}
          </div>
          {res.summary && <div className="rounded-xl bg-accent/10 p-3 text-sm leading-relaxed whitespace-pre-wrap" data-testid="search-summary">{res.summary}</div>}
          {res.results.length === 0 ? <p className="text-sm text-muted">查無符合且你有權限檢視的檔案。</p> : (
            <ul className="divide-y divide-line">
              {res.results.map((f) => (
                <li key={f.id} className="py-2">
                  <a href={f.webViewLink} target="_blank" rel="noopener noreferrer" className="flex items-start gap-2">
                    <div className="flex-1 min-w-0">
                      <div className="font-bold break-words">{f.name}</div>
                      <div className="text-xs text-muted">{new Date(f.modifiedTime).toLocaleString('zh-TW', { dateStyle: 'medium', timeStyle: 'short' })}{f.owners?.[0] && `・${f.owners[0].displayName}`}</div>
                      {f.summary && <div className="text-sm text-muted mt-0.5">{f.summary}</div>}
                    </div>
                    <ExternalLink size={16} className="text-accent shrink-0 mt-1" />
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
