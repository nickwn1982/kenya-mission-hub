import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Rewind, FastForward, Download, CheckCircle2, Loader2, Trash2, Clapperboard, CloudOff, ChevronDown, ExternalLink } from 'lucide-react';
import { WORSHIP_SONGS, localWorshipVideos, findWorshipVideos, downloadWorshipVideo, deleteWorshipVideo } from '../lib/worshipMedia.js';
import { fmtTime } from '../lib/jonahAudioMeta.js';
import { fmtBytes } from '../lib/image.js';
import { USE_MOCK } from '../lib/config.js';
import { useLocalState } from '../lib/hooks.js';
import { onDbChange } from '../lib/db.js';

const SPEEDS = [0.75, 0.9, 1];

/**
 * 兒童營敬拜影片播放器（比照約拿三語播放器：大按鈕、進度、速度）
 * 影片先下載到裝置（IndexedDB），之後離線也能播；英文歌詞內建，離線可看。
 */
export default function WorshipPlayer({ ctx }) {
  const [songKey, setSongKey] = useLocalState('kmh.worshipSong', 'shout');
  const [speed, setSpeed] = useLocalState('kmh.worshipSpeed', 1);
  const [local, setLocal] = useState({});
  const [remote, setRemote] = useState(null);
  const [busy, setBusy] = useState('');
  const [progress, setProgress] = useState(null);
  const [err, setErr] = useState('');
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(0);
  const [showLyrics, setShowLyrics] = useState(false);
  const videoRef = useRef(null);
  const urlRef = useRef(null);

  const refreshLocal = useCallback(() => localWorshipVideos().then(setLocal).catch(() => {}), []);
  useEffect(() => { refreshLocal(); return onDbChange(refreshLocal); }, [refreshLocal]);

  useEffect(() => {
    if (USE_MOCK || !ctx.online || !ctx.user) return;
    let alive = true;
    findWorshipVideos().then((r) => alive && setRemote(r)).catch((e) => { if (alive) { setRemote({}); if (ctx.user) setErr(e.message); } });
    return () => { alive = false; };
  }, [ctx.online, ctx.user]);

  const song = WORSHIP_SONGS.find((s) => s.key === songKey) || WORSHIP_SONGS[0];
  const cur = local[song.key];

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (urlRef.current) { URL.revokeObjectURL(urlRef.current); urlRef.current = null; }
    if (cur?.blob) {
      urlRef.current = URL.createObjectURL(cur.blob.type === 'video/mp4' ? cur.blob : new Blob([cur.blob], { type: 'video/mp4' }));
      v.src = urlRef.current;
      v.playbackRate = speed;
    } else {
      v.removeAttribute('src');
      v.load();
      setPlaying(false); setTime(0); setDur(song.duration || 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [song.key, cur?.downloadedAt]);

  useEffect(() => { if (videoRef.current) videoRef.current.playbackRate = speed; }, [speed]);
  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []);

  const download = async (key) => {
    setErr('');
    try {
      if (!USE_MOCK && !ctx.user) await ctx.login();
      let files = remote;
      if (!files?.[key]) { files = await findWorshipVideos(); setRemote(files); }
      if (!files?.[key]) throw new Error('Drive「02_兒童營詩歌」資料夾裡找不到這首影片，請確認檔名（兒童營詩歌_…）');
      setBusy(key); setProgress(0);
      await downloadWorshipVideo(key, files[key], setProgress);
      await refreshLocal();
    } catch (e) { setErr(e.message); }
    finally { setBusy(''); setProgress(null); }
  };

  const downloadAll = async () => {
    for (const s of WORSHIP_SONGS) if (!local[s.key]) await download(s.key);
  };

  const toggle = () => {
    const v = videoRef.current;
    if (!v || !cur) return;
    if (v.paused) v.play().catch((e) => setErr(`播放失敗：${e.message}`));
    else v.pause();
  };
  const seekBy = (d) => { const v = videoRef.current; if (v && cur) v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + d)); };
  const restart = () => { const v = videoRef.current; if (v && cur) { v.currentTime = 0; v.play().catch(() => {}); } };

  const downloadedCount = WORSHIP_SONGS.filter((s) => local[s.key]).length;
  const needUpdate = remote?.[song.key] && cur && remote[song.key].modifiedTime && cur.modifiedTime
    && remote[song.key].modifiedTime > cur.modifiedTime;

  return (
    <section className="card p-4 space-y-3" data-testid="worship-player" aria-label="兒童營敬拜影片">
      <div className="flex items-center gap-2">
        <Clapperboard className="text-accent" size={20} />
        <h2 className="font-black flex-1">兒童營敬拜影片</h2>
        <span className="text-xs font-bold text-muted" data-testid="worship-downloaded-count">已離線 {downloadedCount}/3</span>
      </div>

      <div className="flex gap-1 p-1 rounded-2xl border border-line" role="tablist" aria-label="敬拜歌曲">
        {WORSHIP_SONGS.map((s) => (
          <button key={s.key} onClick={() => setSongKey(s.key)} data-testid={`worship-song-${s.key}`} role="tab" aria-selected={song.key === s.key}
            className={`flex-1 py-2.5 px-1 rounded-xl font-black flex flex-col items-center leading-tight ${song.key === s.key ? 'bg-accent text-accentInk' : 'text-muted'}`}>
            <span className="text-[13px]">{s.title}</span>
            <span className="text-[11px] font-bold opacity-80 flex items-center gap-1">
              {local[s.key] ? <><CheckCircle2 size={12} />已下載</> : '未下載'}
            </span>
          </button>
        ))}
      </div>

      <div className="text-sm text-muted">{song.sub}・{fmtTime(song.duration)}</div>
      {song.note && <p className="text-sm rounded-lg bg-accent/10 px-2 py-1.5">{song.note}</p>}

      {cur ? (
        <>
          <video ref={videoRef} preload="auto" playsInline controls={false}
            className="w-full rounded-2xl bg-black aspect-video"
            onClick={toggle}
            onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
            onTimeUpdate={(e) => setTime(e.target.currentTime)}
            onLoadedMetadata={(e) => setDur(e.target.duration || song.duration)} />
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold tabular-nums w-12" data-testid="worship-time">{fmtTime(time)}</span>
            <input type="range" min="0" max={dur || song.duration || 0} step="0.1" value={Math.min(time, dur || time)}
              onChange={(e) => { const v = videoRef.current; if (v) { v.currentTime = Number(e.target.value); setTime(Number(e.target.value)); } }}
              className="flex-1 accent-[rgb(var(--accent))]" aria-label="播放進度" data-testid="worship-seek" />
            <span className="text-sm text-muted tabular-nums w-12 text-right">{fmtTime(dur || song.duration)}</span>
          </div>
          <div className="flex items-center justify-center gap-2">
            <button className="btn-ghost !p-3" onClick={restart} aria-label="從頭播放" data-testid="worship-restart"><RotateCcw size={22} /></button>
            <button className="btn-ghost !p-3" onClick={() => seekBy(-10)} aria-label="倒退 10 秒" data-testid="worship-back"><Rewind size={22} /></button>
            <button className="btn-primary !p-5 !rounded-full" onClick={toggle} aria-label={playing ? '暫停' : '播放'} data-testid="worship-play">
              {playing ? <Pause size={34} /> : <Play size={34} />}
            </button>
            <button className="btn-ghost !p-3" onClick={() => seekBy(10)} aria-label="快進 10 秒" data-testid="worship-fwd"><FastForward size={22} /></button>
            <div className="flex flex-col gap-1">
              {SPEEDS.map((s) => (
                <button key={s} onClick={() => setSpeed(s)} data-testid={`worship-speed-${s}`}
                  className={`px-2 py-0.5 rounded-lg text-xs font-black border ${speed === s ? 'bg-accent text-accentInk border-accent' : 'border-line text-muted'}`}>{s}x</button>
              ))}
            </div>
          </div>
          <p className="text-xs text-muted flex items-center gap-1">
            <CloudOff size={14} className="shrink-0" /><span className="flex-1">已下載到這台裝置（{fmtBytes(cur.size)}），沒網路也能播。點畫面可播放／暫停。</span>
            <button className="ml-auto text-warn font-bold flex items-center gap-1" data-testid="worship-delete"
              onClick={() => confirm(`刪除裝置上的《${song.title}》離線影片？`) && deleteWorshipVideo(song.key).then(refreshLocal)}>
              <Trash2 size={14} />刪除
            </button>
          </p>
          {needUpdate && ctx.online && (
            <button className="btn-ghost w-full text-sm" onClick={() => download(song.key)} disabled={!!busy} data-testid="worship-update">
              {busy === song.key ? <Loader2 className="animate-spin" size={18} /> : <Download size={18} />}Drive 上有新版，重新下載
            </button>
          )}
        </>
      ) : (
        <div className="space-y-2">
          <video ref={videoRef} className="hidden" />
          <p className="text-sm text-muted">
            {USE_MOCK ? '展示模式沒有真實影片；正式模式登入後可下載三首敬拜影片到裝置，離線播放。'
              : !ctx.online ? `《${song.title}》尚未下載到這台裝置，目前離線無法下載。請連網後再下載，或先播已下載的歌曲。`
                : `先把《${song.title}》下載到這台裝置，之後到馬賽沒網路也能直接播放（動作與歌詞都在畫面裡）。`}
          </p>
          {!USE_MOCK && (
            <button className="btn-primary w-full text-lg" onClick={() => download(song.key)} disabled={!!busy || !ctx.online} data-testid="worship-download">
              {busy === song.key
                ? <><Loader2 className="animate-spin" />下載中{progress != null ? ` ${Math.round(progress * 100)}%` : '…'}</>
                : <><Download />下載《{song.title}》（約 {song.approxMB}MB）</>}
            </button>
          )}
          {ctx.online && (
            <a className="btn-ghost w-full text-sm" href={song.youtube} target="_blank" rel="noopener noreferrer" data-testid="worship-youtube">
              <ExternalLink size={16} />先在 YouTube 觀看
            </a>
          )}
        </div>
      )}

      {!USE_MOCK && downloadedCount < 3 && ctx.online && (
        <button className="btn-ghost w-full" onClick={downloadAll} disabled={!!busy} data-testid="worship-download-all">
          {busy ? <><Loader2 className="animate-spin" size={18} />下載中{progress != null ? ` ${Math.round(progress * 100)}%` : '…'}</> : <><Download size={18} />一次下載三首（共約 32MB，出發前建議）</>}
        </button>
      )}

      <div className="border-t border-line pt-2">
        <button className="w-full flex items-center gap-2 font-black" onClick={() => setShowLyrics((v) => !v)} aria-expanded={showLyrics} data-testid="worship-lyrics-toggle">
          英文歌詞<span className="text-xs text-muted font-bold">（離線可看）</span>
          <ChevronDown className={`ml-auto transition ${showLyrics ? 'rotate-180' : ''}`} size={18} />
        </button>
        {showLyrics && (
          <div data-testid="worship-lyrics">
            <pre className="whitespace-pre-wrap font-sans text-[15px] leading-relaxed pt-2">{song.lyrics}</pre>
            <p className="text-xs text-muted pt-2">{song.lyricsSource}</p>
          </div>
        )}
      </div>
      {err && <p className="text-sm text-warn" data-testid="worship-err">{err}</p>}
    </section>
  );
}
