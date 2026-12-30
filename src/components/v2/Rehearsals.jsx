import { useState } from 'react';
import { CalendarDays, Music, Drama, GraduationCap, Navigation, Copy, Check, Lock } from 'lucide-react';
import { REHEARSALS, VENUE } from '../../lib/v2content.js';
import { daysBetween, parseYmd, fmtMD, ymd } from '../../lib/dates.js';

const iconOf = (t) => ((t.includes('敬拜') || t.includes('練團')) ? Music : t.includes('戲劇') ? Drama : GraduationCap);

/** 首頁「行前排練」：時間公開；地點與導航只在隊員驗證後渲染 */
export default function Rehearsals({ member }) {
  const today = new Date();
  const list = REHEARSALS.filter((r) => r.date >= ymd(today));
  if (!list.length) return null;
  return (
    <section className="card p-4 space-y-3" data-testid="rehearsals">
      <h2 className="font-black flex items-center gap-2"><CalendarDays size={18} />行前排練與提醒</h2>
      <ul className="space-y-2">
        {list.map((r) => {
          const n = daysBetween(today, parseYmd(r.date));
          const Icon = iconOf(r.title);
          return (
            <li key={r.date + r.title} className="flex items-start gap-3">
              <Icon size={18} className="text-accent mt-1 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="font-bold">{fmtMD(r.date)} {r.time && <span className="font-normal">{r.time}</span>}</div>
                <div className="text-sm">{r.title}{r.note && <span className="text-muted">・{r.note}</span>}</div>
              </div>
              <span className={`text-sm font-bold shrink-0 ${n <= 3 ? 'text-warn' : 'text-muted'}`}>{n === 0 ? '今天' : `${n} 天後`}</span>
            </li>
          );
        })}
      </ul>
      {member ? <VenueNav /> : (
        <p className="text-sm text-muted flex items-center gap-1.5" data-testid="venue-locked"><Lock size={14} />登入後顯示排練地點與導航</p>
      )}
    </section>
  );
}

function VenueNav() {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(VENUE.address); }
    catch {
      // 舊版 iOS / 非 https：退回選取文字
      const t = document.createElement('textarea'); t.value = VENUE.address; document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); } catch { /* ignore */ } t.remove();
    }
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="rounded-xl bg-accent/10 p-3 space-y-2" data-testid="venue">
      <div>
        <div className="font-black">{VENUE.name}</div>
        <div className="text-sm" data-testid="venue-address">{VENUE.address}</div>
        <div className="text-xs text-muted">最新排練地點</div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <a href={VENUE.google} target="_blank" rel="noopener noreferrer" className="btn-primary !px-2 !py-2.5 text-sm" data-testid="nav-google"><Navigation size={16} />Google</a>
        <a href={VENUE.apple} target="_blank" rel="noopener noreferrer" className="btn-ghost !px-2 !py-2.5 text-sm" data-testid="nav-apple"><Navigation size={16} />Apple</a>
        <button onClick={copy} className="btn-ghost !px-2 !py-2.5 text-sm" data-testid="copy-address">{copied ? <><Check size={16} />已複製</> : <><Copy size={16} />複製</>}</button>
      </div>
    </div>
  );
}
