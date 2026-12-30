import { useState } from 'react';
import { WifiOff, AlertTriangle, Users, ExternalLink, BookOpen } from 'lucide-react';
import { ITINERARY, CAMP_DAYS, CAMP_FRAME, CAMP_PEOPLE, LESSON_LINKS } from '../../lib/v2content.js';
import { fmtMD, ymd } from '../../lib/dates.js';
import { useLocalState } from '../../lib/hooks.js';
import { matchMember, normName } from '../../lib/config.js';

/** 依登入者推測預設篩選的短名（例：温國政 → 國政） */
function guessMe(user) {
  const full = normName(matchMember(user) || user?.name || '');
  return CAMP_PEOPLE.find((p) => full.includes(normName(p))) || '';
}

/** 營會行程：10 日總行程 ／ 馬賽 3 天品格營（純靜態，100% 離線可用） */
export default function Schedule({ ctx }) {
  const [view, setView] = useLocalState('kmh.scheduleView', 'trip');
  return (
    <div className="space-y-3">
      <div className="flex gap-1 p-1 card" role="tablist">
        {[['trip', '10 日總行程'], ['camp', '馬賽 3 天品格營']].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={view === k} onClick={() => setView(k)} data-testid={`sched-${k}`}
            className={`flex-1 py-2 rounded-xl text-sm font-bold ${view === k ? 'bg-accent text-accentInk' : 'text-muted'}`}>{l}</button>
        ))}
      </div>
      {view === 'trip' ? <Trip onCamp={() => setView('camp')} /> : <Camp ctx={ctx} />}
    </div>
  );
}

function Trip({ onCamp }) {
  const today = ymd();
  return (
    <ol className="card p-3 space-y-2" data-testid="trip">
      {ITINERARY.map((d) => {
        const isToday = d.date === today;
        const Tag = d.camp !== undefined ? 'button' : 'div';
        return (
          <li key={d.date}>
            <Tag onClick={d.camp !== undefined ? onCamp : undefined}
              className={`w-full text-left rounded-xl p-3 border ${isToday ? 'border-accent bg-accent/10' : 'border-line'}`}>
              <div className="flex items-center gap-2">
                <span className="font-black w-20 shrink-0">{fmtMD(d.date)}</span>
                <span className="font-bold flex-1">{d.title}</span>
                {d.offline && <WifiOff size={16} className="text-warn" aria-label="無電無網" />}
                {isToday && <span className="text-xs bg-accent text-accentInk rounded-full px-2">今天</span>}
              </div>
              {d.note && <div className="text-sm text-muted mt-1 pl-[5.5rem]">{d.note}</div>}
            </Tag>
          </li>
        );
      })}
    </ol>
  );
}

function Camp({ ctx }) {
  const today = ymd();
  const todayIdx = CAMP_DAYS.findIndex((d) => d.date === today);
  const [active, setDayIdx] = useState(todayIdx >= 0 ? todayIdx : 0); // 營會當天自動跳到今天
  const [who, setWho] = useLocalState('kmh.campWho', null);
  const me = who ?? guessMe(ctx.user);
  const day = CAMP_DAYS[active];

  return (
    <div className="space-y-3" data-testid="camp">
      {/* 固定架構條 */}
      <div className="sticky top-[57px] z-10 rounded-xl px-3 py-2 bg-accent text-accentInk shadow text-[13px] font-bold leading-snug" data-testid="camp-frame">
        {CAMP_FRAME.join('｜')}
      </div>


      {/* 球類／團康教案與影片連結（12/30 更新） */}
      <section className="card p-4" data-testid="lesson-links">
        <h3 className="font-black mb-2 flex items-center gap-2"><BookOpen size={18} />球類／團康教案與影片</h3>
        <ul className="space-y-2">
          {LESSON_LINKS.map((l) => (
            <li key={l.url}>
              <a href={l.url} target="_blank" rel="noopener noreferrer" className="btn-ghost w-full !justify-start text-sm">
                <ExternalLink size={16} className="shrink-0" /><span className="text-left">{l.title}</span>
              </a>
              {l.note && <p className="text-xs text-muted mt-1 ml-1">{l.note}</p>}
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted mt-2">團康：Day1 背背相傳／默契傳球王、Day2 蒙眼尋寶／信任導航王、Day3 成果發表頒獎不排團康（立水瓶備案）；紙杯攻防戰已取消。</p>
      </section>

      <div className="grid grid-cols-3 gap-1 p-1 card">
        {CAMP_DAYS.map((d, i) => (
          <button key={d.day} onClick={() => setDayIdx(i)} data-testid={`camp-day-${d.day}`}
            className={`py-2 rounded-xl text-sm font-bold ${active === i ? 'bg-accent text-accentInk' : 'text-muted'}`}>
            Day {d.day}<span className="block text-[11px] font-normal">{fmtMD(d.date)}</span>
          </button>
        ))}
      </div>

      <div className="card p-3">
        <div className="text-xs text-muted mb-1.5 flex items-center gap-1"><Users size={14} />高亮我的任務</div>
        <div className="flex flex-wrap gap-1.5" data-testid="camp-filter">
          {['', ...CAMP_PEOPLE].map((p) => (
            <button key={p || 'all'} onClick={() => setWho(p)} aria-pressed={me === p}
              className={`px-3 py-1.5 rounded-full text-sm font-bold border ${me === p ? 'bg-accent text-accentInk border-accent' : 'border-line'}`}>{p || '全部'}</button>
          ))}
        </div>
      </div>

      {day.slots.map((s) => {
        const mine = me && s.tasks.some((t) => t.who.includes(me));
        return (
          <section key={s.key} className={`card p-4 ${mine ? 'ring-2 ring-accent' : ''}`} data-testid={`slot-${s.key}`}>
            <h3 className="font-black mb-1.5 flex items-center gap-2">{s.label}{mine && <span className="text-xs bg-accent text-accentInk rounded-full px-2 py-0.5">我負責</span>}</h3>
            {s.note && <p className="text-xs text-muted mb-1.5">{s.note}</p>}
            <ul className="space-y-1.5">
              {s.tasks.map((t) => {
                const hl = me && t.who.includes(me);
                return (
                  <li key={t.text} className={`rounded-lg px-2 py-1.5 ${hl ? 'hl-line' : ''}`} data-mine={hl ? 'true' : undefined}>
                    {t.text}{t.who.length > 0 && <span className={`ml-1 text-sm ${hl ? '' : 'text-muted'}`}>— {t.who.join('／')}</span>}
                  </li>
                );
              })}
            </ul>
            {s.alert && <p className="mt-2 rounded-lg bg-warn/15 text-warn font-bold px-2 py-1.5 text-sm flex items-center gap-1.5"><AlertTriangle size={16} className="shrink-0" />{s.alert}</p>}
          </section>
        );
      })}
    </div>
  );
}
