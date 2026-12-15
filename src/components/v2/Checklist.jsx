import { CheckSquare, Square, AlertTriangle, ExternalLink, Lock, RotateCcw } from 'lucide-react';
import { CHECKLIST, CHECKLIST_IDS, SUPPLY_SHEET_URL } from '../../lib/v2content.js';
import { useLocalState } from '../../lib/hooks.js';

/** 行前必備檢核清單：localStorage 離線優先，每台裝置各自勾選 */
export default function Checklist({ ctx }) {
  const [done, setDone] = useLocalState('kmh.checklist.v2', {});
  const n = CHECKLIST_IDS.filter((id) => done[id]).length;
  const pct = Math.round((n / CHECKLIST_IDS.length) * 100);
  const toggle = (id) => setDone((d) => ({ ...d, [id]: !d[id] }));

  return (
    <div className="space-y-3" data-testid="checklist">
      <section className="card p-4">
        <div className="flex items-end justify-between mb-2">
          <h2 className="font-black">行前必備檢核</h2>
          <span className="text-2xl font-black text-accent" data-testid="checklist-pct">{pct}%</span>
        </div>
        <div className="h-3 rounded-full bg-line overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full bg-accent transition-all" style={{ width: `${pct}%` }} />
        </div>
        <p className="text-xs text-muted mt-2">已完成 {n} / {CHECKLIST_IDS.length}・勾選只存在這支手機，離線也能勾</p>
      </section>

      {CHECKLIST.map((g, gi) => (
        <section key={g.key} className="card p-4">
          <h3 className="font-black mb-2">{gi + 1}. {g.title}</h3>
          <ul className="space-y-1">
            {g.items.map((it) => {
              const on = !!done[it.id];
              return (
                <li key={it.id}>
                  <button onClick={() => toggle(it.id)} aria-pressed={on} data-testid={`chk-${it.id}`}
                    className="w-full flex items-start gap-3 text-left py-2 min-h-11">
                    {on ? <CheckSquare className="text-accent shrink-0" size={24} /> : <Square className="text-muted shrink-0" size={24} />}
                    <span className={`flex-1 ${on ? 'line-through text-muted' : ''}`}>
                      {it.text}
                      {it.sub && <span className="block text-sm text-muted no-underline">{it.sub}</span>}
                    </span>
                  </button>
                  {it.warn && (
                    <p className="ml-9 mb-1 rounded-lg bg-red-600 text-white font-bold px-2 py-1.5 text-sm flex items-center gap-1.5" data-testid="visa-warn">
                      <AlertTriangle size={16} className="shrink-0" />{it.warn}
                    </p>
                  )}
                  {it.plug && <PlugCard />}
                  {it.link === 'supply' && (ctx.member
                    ? <a href={SUPPLY_SHEET_URL} target="_blank" rel="noopener noreferrer" className="ml-9 mb-1 btn-ghost !py-2 text-sm" data-testid="supply-link"><ExternalLink size={16} />開啟物資清單</a>
                    : <p className="ml-9 text-sm text-muted flex items-center gap-1.5"><Lock size={14} />登入後顯示物資清單連結</p>)}
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {n > 0 && (
        <button className="btn-ghost w-full text-sm" onClick={() => confirm('清除這支手機上的所有勾選？') && setDone({})}><RotateCcw size={16} />全部重設</button>
      )}
    </div>
  );
}

/** 插座規格圖卡：台灣 A/B 110V → 肯亞英規 G 型 230V（CSS 示意圖，不用圖片） */
function PlugCard() {
  const slot = 'bg-neutral-800 rounded-[2px]';
  return (
    <div className="ml-9 mb-2 rounded-xl border border-line p-3" data-testid="plug-card">
      <div className="flex items-center justify-around gap-2 text-center">
        <div>
          <div className="mx-auto w-16 h-16 rounded-xl bg-white border border-line shadow-sm flex items-center justify-center gap-2.5" aria-label="台灣 A/B 型插座示意">
            <span className={`${slot} w-1.5 h-5`} /><span className={`${slot} w-1.5 h-5`} />
          </div>
          <p className="mt-1.5 text-sm font-bold">台灣 A/B 型</p>
          <p className="text-xs text-muted">110V・60Hz</p>
        </div>
        <div className="text-2xl font-black text-accent" aria-hidden="true">→</div>
        <div>
          <div className="mx-auto w-16 h-16 rounded-xl bg-white border-2 border-accent shadow-sm relative" aria-label="肯亞英規 G 型插座示意">
            <span className={`${slot} absolute left-1/2 top-2.5 -translate-x-1/2 w-1.5 h-4`} />
            <span className={`${slot} absolute left-3 bottom-3.5 w-4 h-1.5`} />
            <span className={`${slot} absolute right-3 bottom-3.5 w-4 h-1.5`} />
          </div>
          <p className="mt-1.5 text-sm font-bold">肯亞英規 G 型</p>
          <p className="text-xs text-muted">230V・50Hz</p>
        </div>
      </div>
      <p className="mt-3 rounded-lg bg-red-600 text-white font-bold px-2 py-1.5 text-sm flex items-center gap-1.5">
        <AlertTriangle size={16} className="shrink-0" />轉接頭不等於變壓器：確認電器標示 100–240V，110V 專用（如吹風機）勿直接插
      </p>
    </div>
  );
}
