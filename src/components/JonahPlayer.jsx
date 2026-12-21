import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, Pause, RotateCcw, Rewind, FastForward, Download, CheckCircle2, Loader2, Trash2, Volume2, CloudOff } from 'lucide-react';
import { JONAH_LANGS, localJonahAudio, findJonahAudio, downloadJonahAudio, deleteJonahAudio } from '../lib/jonahAudio.js';
import { fmtTime } from '../lib/jonahAudioMeta.js';
import { fmtBytes } from '../lib/image.js';
import { USE_MOCK } from '../lib/config.js';
import { useLocalState } from '../lib/hooks.js';
import { onDbChange } from '../lib/db.js';

const SPEEDS = [0.75, 0.9, 1];

/**
 * 《約拿與大魚》三語旁白播放器（演出用：大按鈕、切語言不中斷進度）
 * 音檔先下載到裝置（IndexedDB），之後離線也能播；未下載且連網登入時可即時下載。
 */
export default function JonahPlayer({ ctx }) {
  const [lang, setLang] = useLocalState('kmh.jonahLang', 'en');
  const [speed, setSpeed] = useLocalState('kmh.jonahSpeed', 1);
  const [local, setLocal] = useState({});
  const [remote, setRemote] = useState(null); // null=尚未查 Drive
  const [busy, setBusy] = useState(''); // 正在下載的語言 key
  const [progress, setProgress] = useState(null);
  const [err, setErr] = useState('');
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [dur, setDur] = useState(0);
  const audioRef = useRef(null);
  const urlRef = useRef(null);
  const resumeRef = useRef(null); // 切語言時要接續的時間與播放狀態

  const refreshLocal = useCallback(() => localJonahAudio().then(setLocal).catch(() => {}), []);
  useEffect(() => { refreshLocal(); return onDbChange(refreshLocal); }, [refreshLocal]);

  // 連網且已登入時查 Drive 上有哪些版本（判斷是否需要下載／更新）
  useEffect(() => {
    if (USE_MOCK || !ctx.online || !ctx.user) return;
    let alive = true;
    findJonahAudio().then((r) => alive && setRemote(r)).catch((e) => { if (alive) { setRemote({}); if (ctx.user) setErr(e.message); } });
    return () => { alive = false; };
  }, [ctx.online, ctx.user]);

  const cur = local[lang];
  const meta = JONAH_LANGS.find((l) => l.key === lang);

  // 載入目前語言的本機音檔
  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    if (urlRef.current) { URL.revokeObjectURL(urlRef.current); urlRef.current = null; }
    if (cur?.blob) {
      urlRef.current = URL.createObjectURL(cur.blob);
      a.src = urlRef.current;
      a.playbackRate = speed;
      const resume = resumeRef.current;
      resumeRef.current = null;
      if (resume) {
        const seek = () => { a.currentTime = Math.min(resume.time, (a.duration || resume.time)); if (resume.play) a.play().catch(() => {}); };
        if (a.readyState >= 1) seek(); else a.addEventListener('loadedmetadata', seek, { once: true });
      }
    } else {
      a.removeAttribute('src');
      a.load();
      setPlaying(false); setTime(0); setDur(meta?.duration || 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang, cur?.downloadedAt]);

  useEffect(() => { if (audioRef.current) audioRef.current.playbackRate = speed; }, [speed]);
  useEffect(() => () => { if (urlRef.current) URL.revokeObjectURL(urlRef.current); }, []);

  const switchLang = (key) => {
    if (key === lang) return;
    const a = audioRef.current;
    if (a && cur) resumeRef.current = { time: a.currentTime || 0, play: !a.paused };
    setLang(key);
  };

  const download = async (key) => {
    setErr('');
    try {
      if (!USE_MOCK && !ctx.user) await ctx.login();
      let files = remote;
      if (!files?.[key]) { files = await findJonahAudio(); setRemote(files); }
      if (!files?.[key]) throw new Error('Drive 戲劇資料夾裡找不到這個語言的音檔，請確認檔名（約拿與大魚_中文／_English／_Kiswahili）');
      setBusy(key); setProgress(0);
      await downloadJonahAudio(key, files[key], setProgress);
      await refreshLocal();
    } catch (e) { setErr(e.message); }
    finally { setBusy(''); setProgress(null); }
  };

  const downloadAll = async () => {
    for (const l of JONAH_LANGS) {
      if (!local[l.key]) await download(l.key);
    }
  };

  const toggle = () => {
    const a = audioRef.current;
    if (!a || !cur) return;
    if (a.paused) a.play().catch((e) => setErr(`播放失敗：${e.message}`));
    else a.pause();
  };
  const seekBy = (d) => { const a = audioRef.current; if (a && cur) a.currentTime = Math.max(0, Math.min(a.duration || 0, a.currentTime + d)); };
  const restart = () => { const a = audioRef.current; if (a && cur) { a.currentTime = 0; a.play().catch(() => {}); } };

  const downloadedCount = JONAH_LANGS.filter((l) => local[l.key]).length;
  const needUpdate = (key) => remote?.[key] && local[key] && remote[key].modifiedTime && local[key].modifiedTime
    && remote[key].modifiedTime > local[key].modifiedTime;

  return (
    <section className="card p-4 space-y-3" data-testid="jonah-player" aria-label="約拿與大魚三語音檔">
      <div className="flex items-center gap-2">
        <Volume2 className="text-accent" size={20} />
        <h2 className="font-black flex-1">約拿與大魚・三語旁白音檔</h2>
        <span className="text-xs font-bold text-muted" data-testid="jonah-downloaded-count">已離線 {downloadedCount}/3</span>
      </div>

      <div className="flex gap-1 p-1 rounded-2xl border border-line" role="tablist" aria-label="旁白語言">
        {JONAH_LANGS.map((l) => (
          <button key={l.key} onClick={() => switchLang(l.key)} data-testid={`jonah-lang-${l.key}`} role="tab" aria-selected={lang === l.key}
            className={`flex-1 py-2.5 rounded-xl font-black flex flex-col items-center leading-tight ${lang === l.key ? 'bg-accent text-accentInk' : 'text-muted'}`}>
            <span>{l.label}</span>
            <span className="text-[11px] font-bold opacity-80 flex items-center gap-1">
              {local[l.key] ? <><CheckCircle2 size={12} />已下載</> : '未下載'}
            </span>
          </button>
        ))}
      </div>

      <audio ref={audioRef} preload="metadata"
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)}
        onTimeUpdate={(e) => setTime(e.target.currentTime)}
        onLoadedMetadata={(e) => setDur(e.target.duration || meta?.duration || 0)} />

      {cur ? (
        <>
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold tabular-nums w-12" data-testid="jonah-time">{fmtTime(time)}</span>
            <input type="range" min="0" max={dur || meta?.duration || 0} step="0.1" value={Math.min(time, dur || time)}
              onChange={(e) => { const a = audioRef.current; if (a) { a.currentTime = Number(e.target.value); setTime(Number(e.target.value)); } }}
              className="flex-1 accent-[rgb(var(--accent))]" aria-label="播放進度" data-testid="jonah-seek" />
            <span className="text-sm text-muted tabular-nums w-12 text-right">{fmtTime(dur || meta?.duration)}</span>
          </div>
          <div className="flex items-center justify-center gap-2">
            <button className="btn-ghost !p-3" onClick={restart} aria-label="從頭播放" data-testid="jonah-restart"><RotateCcw size={22} /></button>
            <button className="btn-ghost !p-3" onClick={() => seekBy(-10)} aria-label="倒退 10 秒" data-testid="jonah-back"><Rewind size={22} /></button>
            <button className="btn-primary !p-5 !rounded-full" onClick={toggle} aria-label={playing ? '暫停' : '播放'} data-testid="jonah-play">
              {playing ? <Pause size={34} /> : <Play size={34} />}
            </button>
            <button className="btn-ghost !p-3" onClick={() => seekBy(10)} aria-label="快進 10 秒" data-testid="jonah-fwd"><FastForward size={22} /></button>
            <div className="flex flex-col gap-1">
              {SPEEDS.map((s) => (
                <button key={s} onClick={() => setSpeed(s)} data-testid={`jonah-speed-${s}`}
                  className={`px-2 py-0.5 rounded-lg text-xs font-black border ${speed === s ? 'bg-accent text-accentInk border-accent' : 'border-line text-muted'}`}>{s}x</button>
              ))}
            </div>
          </div>
          <p className="text-xs text-muted flex items-center gap-1">
            <CloudOff size={14} />{meta.label}已下載到這台裝置（{fmtBytes(cur.size)}），沒網路也能播。切換語言會接續目前進度。
            <button className="ml-auto text-warn font-bold flex items-center gap-1" data-testid="jonah-delete"
              onClick={() => confirm(`刪除裝置上的${meta.label}離線音檔？`) && deleteJonahAudio(lang).then(refreshLocal)}>
              <Trash2 size={14} />刪除
            </button>
          </p>
          {needUpdate(lang) && ctx.online && (
            <button className="btn-ghost w-full text-sm" onClick={() => download(lang)} disabled={!!busy} data-testid="jonah-update">
              {busy === lang ? <Loader2 className="animate-spin" size={18} /> : <Download size={18} />}Drive 上有新版，重新下載{meta.label}
            </button>
          )}
        </>
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-muted">
            {USE_MOCK ? '展示模式沒有真實音檔；正式模式登入後可下載三語音檔到裝置，離線播放。'
              : !ctx.online ? `${meta.label}音檔尚未下載到這台裝置，目前離線無法下載。請連網後再下載，或先用已下載的語言。`
                : `先把${meta.label}音檔下載到這台裝置，之後到肯亞沒網路也能直接播放。`}
          </p>
          {!USE_MOCK && (
            <button className="btn-primary w-full text-lg" onClick={() => download(lang)} disabled={!!busy || !ctx.online} data-testid="jonah-download">
              {busy === lang
                ? <><Loader2 className="animate-spin" />下載中{progress != null ? ` ${Math.round(progress * 100)}%` : '…'}</>
                : <><Download />下載{meta.label}音檔（約 6.5MB）</>}
            </button>
          )}
        </div>
      )}

      {!USE_MOCK && downloadedCount < 3 && ctx.online && (
        <button className="btn-ghost w-full" onClick={downloadAll} disabled={!!busy} data-testid="jonah-download-all">
          {busy ? <><Loader2 className="animate-spin" size={18} />下載中{progress != null ? ` ${Math.round(progress * 100)}%` : '…'}</> : <><Download size={18} />一次下載三語（共約 19MB，出發前建議）</>}
        </button>
      )}
      {err && <p className="text-sm text-warn" data-testid="jonah-err">{err}</p>}
    </section>
  );
}
