import { ListMusic, CirclePlay, WifiOff, Info } from 'lucide-react';
import { WORSHIP_SETS } from '../../lib/v2content.js';

/** 敬拜歌單直連（YouTube Music）；離線時提示改看下方已快取的和弦／歌詞卡 */
export default function WorshipLinks({ online }) {
  return (
    <div className="space-y-2" data-testid="worship-links">
      {!online && (
        <p className="card p-3 text-sm font-bold text-warn flex items-center gap-2" data-testid="worship-offline">
          <WifiOff size={16} className="shrink-0" />目前離線，請直接檢視下方已快取之和弦／歌詞卡
        </p>
      )}
      {WORSHIP_SETS.map((s) => (
        <section key={s.key} className="card p-4 space-y-2">
          <div className="flex items-start gap-2">
            <div className="flex-1">
              <h3 className="font-black">{s.title}</h3>
              <div className="text-xs text-muted">{s.sub}</div>
            </div>
            {s.playlist && (
              <a href={s.playlist} target="_blank" rel="noopener noreferrer" aria-disabled={!online}
                className={`btn-primary !px-3 !py-2 text-sm shrink-0 ${online ? '' : 'opacity-40 pointer-events-none'}`} data-testid={`playlist-${s.key}`}>
                <ListMusic size={16} />播放清單
              </a>
            )}
          </div>
          <ul className="divide-y divide-line" data-testid={`songs-${s.key}`}>
            {s.songs.map((song) => (
              <li key={song.url} className="py-2">
                <a href={song.url} target="_blank" rel="noopener noreferrer"
                  className={`flex items-center gap-2 ${online ? '' : 'pointer-events-none text-muted'}`}>
                  <CirclePlay size={18} className="text-accent shrink-0" /><span className="flex-1 font-bold">{song.title}</span>
                </a>
                {song.note && <div className="text-sm text-muted pl-[26px]">{song.note}</div>}
                {song.jump && (
                  <a href={song.jump.url} target="_blank" rel="noopener noreferrer"
                    className={`ml-[26px] mt-1 inline-flex text-sm font-bold text-accent underline ${online ? '' : 'pointer-events-none opacity-40'}`}>{song.jump.label}</a>
                )}
              </li>
            ))}
          </ul>
          {s.note && <p className="text-sm rounded-lg bg-accent/10 px-2 py-1.5 flex items-start gap-1.5"><Info size={16} className="text-accent shrink-0 mt-0.5" />{s.note}</p>}
        </section>
      ))}
    </div>
  );
}
