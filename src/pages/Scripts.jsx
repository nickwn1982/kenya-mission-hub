import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Drama, BookOpen, Music, Loader2, Minus, Plus, Sun, Moon, Flame, MonitorSmartphone, CloudOff, FileText, ChevronDown, Play, ExternalLink, FolderOpen } from 'lucide-react';
import { listReadables, loadDoc, listWorship, loadWorship } from '../lib/data.js';
import { packItems } from '../lib/offline.js';
import { MIME, openPdf } from '../lib/fileparse.js';
import { rolesOf } from '../lib/docparse.js';
import { useLocalState, useWakeLock } from '../lib/hooks.js';
import { USE_MOCK } from '../lib/config.js';
import WorshipLinks from '../components/v2/WorshipLinks.jsx';
import JonahPlayer from '../components/JonahPlayer.jsx';
import WorshipPlayer from '../components/WorshipPlayer.jsx';

export default function Scripts({ ctx }) {
  const [sub, setSub] = useLocalState('kmh.scriptsTab', 'drama');
  const [open, setOpen] = useState(null);
  if (open) return <Reader item={open} onClose={() => setOpen(null)} ctx={ctx} />;
  return (
    <div className="space-y-3">
      <div className="flex gap-1 p-1 card">
        {[['drama', '劇本', Drama], ['lesson', '教案', BookOpen], ['worship', '敬拜譜面', Music]].map(([k, l, Icon]) => (
          <button key={k} onClick={() => setSub(k)} data-testid={`sub-${k}`}
            className={`flex-1 py-2 rounded-xl text-sm font-bold flex items-center justify-center gap-1 ${sub === k ? 'bg-accent text-accentInk' : 'text-muted'}`}><Icon size={16} />{l}</button>
        ))}
      </div>
      {sub === 'worship' ? <><WorshipPlayer ctx={ctx} /><WorshipLinks online={ctx.online} /><h3 className="font-black px-1 pt-2">和弦／歌詞卡（可離線）</h3><WorshipList ctx={ctx} /></>
        : <>{sub === 'drama' && <JonahPlayer ctx={ctx} />}{sub === 'lesson' && <LessonAnimation ctx={ctx} />}<DocList group={sub} ctx={ctx} onOpen={setOpen} /></>}
    </div>
  );
}

/** 球類教案修訂版動畫講解：Drive preview 內嵌播放（點按才載入，離線不白屏），直連按鈕為主要入口 */
const ANIMATION_ID = '1qmnRF24-xJzdMtP522rK5ZeTlJj6o8i7';
function LessonAnimation({ ctx }) {
  const [play, setPlay] = useState(false);
  const links = [
    { title: '在 Drive 開啟動畫', url: `https://drive.google.com/file/d/${ANIMATION_ID}/view?usp=drivesdk`, primary: true },
    { title: '正式教案資料夾（1-1_2027正式教案與流程表）', url: 'https://drive.google.com/drive/folders/1EGxI_PiOs8_29zsivyNZPh0vNwF9Vgtn' },
    { title: '球類教案修訂版 PDF', url: 'https://drive.google.com/file/d/1RmTzyR2_dVv8v_CdtViEE-dPnkkIljfT/view?usp=drivesdk' },
    { title: '球類教案可編輯 Word', url: 'https://docs.google.com/document/d/1yB7wgaiWvVgJJpp5eN3wp7gPs-tg2Wtk/edit?usp=drivesdk' },
  ];
  return (
    <section className="card p-4 space-y-3" data-testid="lesson-animation">
      <h3 className="font-black flex items-center gap-2"><Play size={18} />球類教案三天主題版－修訂版動畫講解（4:55）</h3>
      <p className="text-xs text-muted">13 幕定案版：You are brave、合力運球移除、救援球只能打腳、隊輔、不用紙箱、Light 螢光綠；Day1 收尾「神愛我們，神永遠會記得我們是誰和我們的名字」。</p>
      {play ? (
        <div className="aspect-video w-full overflow-hidden rounded-xl bg-black">
          <iframe
            src={`https://drive.google.com/file/d/${ANIMATION_ID}/preview`}
            title="球類教案三天主題版－修訂版動畫講解"
            className="h-full w-full border-0"
            allow="autoplay; fullscreen"
            allowFullScreen
            loading="lazy"
          />
        </div>
      ) : (
        <button onClick={() => setPlay(true)} disabled={!ctx.online} className="btn-primary w-full" data-testid="lesson-animation-play">
          <Play size={18} />{ctx.online ? '在 APP 內播放動畫解說' : '離線中，連網後可播放'}
        </button>
      )}
      <div className="space-y-2">
        {links.map((l) => (
          <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer"
            className={`${l.primary ? 'btn-primary' : 'btn-ghost'} w-full !justify-start text-sm`}>
            {l.title.includes('資料夾') ? <FolderOpen size={16} className="shrink-0" /> : <ExternalLink size={16} className="shrink-0" />}
            <span className="text-left">{l.title}</span>
          </a>
        ))}
      </div>
      <p className="text-xs text-muted">若內嵌播放被手機瀏覽器擋下或無法全螢幕，請用「在 Drive 開啟動畫」觀看。</p>
    </section>
  );
}

function useList(loader, deps) {
  const [state, setState] = useState({ loading: true, items: [], err: '' });
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true, err: '' }));
    loader().then((items) => alive && setState({ loading: false, items, err: '' }))
      .catch((e) => alive && setState({ loading: false, items: [], err: e.message }));
    return () => { alive = false; };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}

/** 線上：Drive 清單；離線或未登入：離線包 */
async function readableSource(group, ctx) {
  const kind = group === 'drama' ? 'script' : 'lesson';
  const fromPack = async () => (await packItems()).filter((p) => p.kind === kind).map((p) => ({ id: p.id, name: p.title, offline: true }));
  if (!ctx.online || (!USE_MOCK && !ctx.user)) return fromPack();
  const packed = new Set((await packItems()).map((p) => p.id));
  return (await listReadables()).filter((r) => r.group === group).map((r) => ({ ...r, offline: packed.has(r.id) }));
}

function DocList({ group, ctx, onOpen }) {
  const { loading, items, err } = useList(() => readableSource(group, ctx), [group, ctx.online, ctx.user]);
  if (loading) return <Loading />;
  return (
    <div className="space-y-2">
      {err && <p className="text-warn text-sm">{err}</p>}
      {!items.length && <Empty ctx={ctx} group={group} />}
      {items.map((it) => (
        <button key={it.id} onClick={() => onOpen(it)} className="card w-full p-4 flex items-center gap-3 text-left" data-testid="doc-item">
          <FileText className="text-accent shrink-0" />
          <span className="flex-1 font-bold break-all">{it.name.replace(/\.(docx|pdf)$/i, '')}</span>
          {it.mimeType === MIME.docx && <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-blue-600/10 text-blue-700">Word</span>}
          {it.mimeType === MIME.pdf && <span className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-red-600/10 text-red-700">PDF</span>}
          {it.offline && <CloudOff size={16} className="text-muted" aria-label="已離線" />}
        </button>
      ))}
    </div>
  );
}

const FOLDER_NAME = { drama: '1-4_戲劇素材', lesson: '1-1_2027正式教案與流程表', worship: '07_敬拜詩歌與樂譜' };
function Empty({ ctx, group }) {
  return (
    <div className="card p-4 text-sm text-muted">
      {!ctx.online ? '離線中，且尚未同步離線包。請連網後到「資料工具」→「一鍵同步離線包」。'
        : !USE_MOCK && !ctx.user ? '請先登入 Google，或使用已同步的離線包。'
          : `「${FOLDER_NAME[group] || '資料夾'}」內目前沒有可閱讀的檔案（支援 Google 文件、Word .docx、PDF；影片／簡報／音檔不列入）。`}
    </div>
  );
}

const Loading = () => <div className="flex justify-center py-10 text-muted"><Loader2 className="animate-spin" /></div>;

function Reader({ item, onClose, ctx }) {
  const [doc, setDoc] = useState(null);
  const [err, setErr] = useState('');
  const [size, setSize] = useLocalState('kmh.fontSize', 19);
  const [role, setRole] = useState(null);
  const wake = useWakeLock();

  useEffect(() => { loadDoc(item.id, item.name, item.mimeType).then(setDoc).catch((e) => setErr(`讀取失敗：${e.message}`)); }, [item]);
  const roles = useMemo(() => (doc ? rolesOf(doc.blocks) : []), [doc]);

  const themeBtns = [['warm', Flame, '暖色'], ['sun', Sun, '強光'], ['oled', Moon, '純黑']];
  return (
    <div className="space-y-3" data-testid="reader">
      <div className="sticky top-[57px] z-10 -mx-4 px-4 py-2 bg-bg/95 backdrop-blur border-b border-line space-y-2">
        <div className="flex items-center gap-2">
          <button onClick={onClose} className="p-2 -ml-2" aria-label="返回"><ArrowLeft /></button>
          <h1 className="font-black flex-1 truncate">{doc?.title || item.name}</h1>
          {doc?.offline && <CloudOff size={16} className="text-muted" aria-label="離線版本" />}
        </div>
        <div className="flex items-center gap-1 flex-wrap">
          <button className="btn-ghost !p-2" onClick={() => setSize((s) => Math.max(14, s - 2))} aria-label="縮小字體" data-testid="font-minus"><Minus size={18} /></button>
          <span className="text-sm w-10 text-center" data-testid="font-size">{size}</span>
          <button className="btn-ghost !p-2" onClick={() => setSize((s) => Math.min(36, s + 2))} aria-label="放大字體" data-testid="font-plus"><Plus size={18} /></button>
          <span className="w-2" />
          {themeBtns.map(([k, Icon, l]) => (
            <button key={k} onClick={() => ctx.setTheme(k)} aria-label={l} data-testid={`reader-theme-${k}`}
              className={`btn !p-2 border ${ctx.theme === k ? 'bg-accent text-accentInk border-accent' : 'border-line'}`}><Icon size={18} /></button>
          ))}
          {wake.supported && (
            <button onClick={wake.toggle} data-testid="wake-lock" className={`btn !py-2 !px-3 text-sm border ml-auto ${wake.active ? 'bg-accent text-accentInk border-accent' : 'border-line'}`}>
              <MonitorSmartphone size={16} />{wake.active ? '不熄屏中' : '不熄屏'}
            </button>
          )}
        </div>
        {roles.length > 0 && (
          <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1" role="radiogroup" aria-label="角色高亮">
            <span className="text-xs text-muted self-center shrink-0">角色</span>
            {roles.map((r) => (
              <button key={r} role="radio" aria-checked={role === r} data-testid="role-chip" onClick={() => setRole(role === r ? null : r)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-sm font-bold border ${role === r ? 'bg-hl text-black border-hl' : 'border-line'}`}>{r}</button>
            ))}
          </div>
        )}
      </div>

      {/約拿|jonah/i.test(item.name || '') && <JonahPlayer ctx={ctx} />}
      {err && <p className="text-warn">{err}</p>}
      {!doc && !err && <Loading />}
      {doc && (
        <article style={{ fontSize: `${size}px` }} className="leading-relaxed space-y-2 pb-8">
          {doc.blocks.map((b, i) => {
            if (b.type === 'h1') return <h2 key={i} className="text-[1.4em] font-black pt-3">{b.text}</h2>;
            if (b.type === 'h2') return <h3 key={i} className="text-[1.2em] font-black pt-3 text-accent">{b.text}</h3>;
            if (b.type === 'h3') return <h4 key={i} className="font-black pt-2">{b.text}</h4>;
            // 動作腳本常把角色寫在動作描述裡：描述提到該角色也一併標示
            const mention = role && b.text.includes(role.replace(/（.*?）|\(.*?\)/g, '').trim());
            if (b.type === 'li') return <p key={i} className={`pl-4 -indent-3 ${mention ? 'hl-line px-2' : role ? 'opacity-60' : ''}`} data-hl={mention ? '1' : undefined}>• {b.text}</p>;
            if (b.type === 'line') {
              const on = role && b.speaker === role; // 對白行只標示該角色自己的台詞
              const dim = role && !on;
              return (
                <p key={i} className={`px-2 py-1 ${on ? 'hl-line' : ''} ${dim ? 'opacity-60' : ''}`} data-speaker={b.speaker} data-hl={on ? '1' : undefined}>
                  <span className="font-black text-accent">{b.speaker}：</span>{b.text}
                </p>
              );
            }
            return <p key={i} className={mention ? 'hl-line px-2' : role ? 'text-muted opacity-60' : 'text-muted'} data-hl={mention ? '1' : undefined}>{b.text}</p>;
          })}
        </article>
      )}
    </div>
  );
}

function WorshipList({ ctx }) {
  const source = async () => {
    const fromPack = async () => (await packItems()).filter((p) => p.kind === 'worship').map((p) => ({ id: p.id, name: p.title, mimeType: p.mimeType || 'application/vnd.google-apps.document', offline: true }));
    if (!ctx.online || (!USE_MOCK && !ctx.user)) return fromPack();
    const packed = new Set((await packItems()).map((p) => p.id));
    return (await listWorship()).map((w) => ({ ...w, offline: packed.has(w.id) }));
  };
  const { loading, items, err } = useList(source, [ctx.online, ctx.user]);
  const [openId, setOpenId] = useState(null);
  const [size, setSize] = useLocalState('kmh.chordSize', 17);
  const [zoom, setZoom] = useLocalState('kmh.pdfZoom', 1);
  if (loading) return <Loading />;
  return (
    <div className="space-y-2">
      {err && <p className="text-warn text-sm">{err}</p>}
      {!items.length && <Empty ctx={ctx} group="worship" />}
      {items.map((it) => (
        <div key={it.id} className="card">
          <button className="w-full p-4 flex items-center gap-3 text-left" onClick={() => setOpenId(openId === it.id ? null : it.id)} aria-expanded={openId === it.id} data-testid="worship-item">
            <Music className="text-accent shrink-0" />
            <span className="flex-1 font-bold break-all">{it.name.replace(/\.pdf$/i, '')}</span>
            {it.offline && <CloudOff size={16} className="text-muted" />}
            <ChevronDown className={`transition ${openId === it.id ? 'rotate-180' : ''}`} size={18} />
          </button>
          {openId === it.id && <WorshipBody item={it} size={size} setSize={setSize} zoom={zoom} setZoom={setZoom} />}
        </div>
      ))}
    </div>
  );
}

function ZoomBar({ label, value, onMinus, onPlus, extra }) {
  return (
    <div className="flex items-center gap-2 px-4 pb-2">
      <span className="text-xs text-muted flex-1">{label}</span>
      {extra}
      <button className="btn-ghost !p-2" onClick={onMinus} aria-label={`${label}縮小`} data-testid="zoom-minus"><Minus size={16} /></button>
      <span className="text-sm w-12 text-center" data-testid="zoom-value">{value}</span>
      <button className="btn-ghost !p-2" onClick={onPlus} aria-label={`${label}放大`} data-testid="zoom-plus"><Plus size={16} /></button>
    </div>
  );
}

function WorshipBody({ item, size, setSize, zoom, setZoom }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let u;
    loadWorship(item).then((d) => { setData(d); if (d.blob) { u = URL.createObjectURL(d.blob); setUrl(u); } }).catch((e) => setErr(e.message));
    return () => u && URL.revokeObjectURL(u);
  }, [item]);
  if (err) return <p className="px-4 pb-4 text-warn text-sm">{err}</p>;
  if (!data) return <Loading />;
  if (data.text) {
    return (
      <>
        <ZoomBar label="字體大小" value={size} onMinus={() => setSize((s) => Math.max(12, s - 1))} onPlus={() => setSize((s) => Math.min(30, s + 1))} />
        <pre className="px-4 pb-4 overflow-x-auto font-mono leading-snug whitespace-pre" style={{ fontSize: `${size}px` }} data-testid="chord-sheet">{data.text}</pre>
      </>
    );
  }
  const z = (d) => setZoom((v) => Math.min(3, Math.max(0.6, Math.round((v + d) * 10) / 10)));
  const isImg = /image\//.test(data.mimeType || item.mimeType);
  return (
    <>
      <ZoomBar label="譜面縮放" value={`${Math.round(zoom * 100)}%`} onMinus={() => z(-0.2)} onPlus={() => z(0.2)}
        extra={url && <a className="text-xs text-accent underline mr-2" href={url} target="_blank" rel="noopener noreferrer">原檔</a>} />
      <div className="overflow-auto px-2 pb-3" style={{ maxHeight: '75vh' }}>
        {isImg
          ? <img src={url} alt={item.name} style={{ width: `${zoom * 100}%`, maxWidth: 'none' }} />
          : <PdfPages blob={data.blob} zoom={zoom} />}
      </div>
    </>
  );
}

/** 在 App 內直接渲染 PDF（不用跳出），縮放改變寬度 */
function PdfPages({ blob, zoom }) {
  const ref = useRef(null);
  const [state, setState] = useState('loading');
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const doc = await openPdf(blob);
        const host = ref.current; if (!host) return;
        host.innerHTML = '';
        const cssW = host.clientWidth * zoom;
        for (let p = 1; p <= doc.numPages && !cancelled; p++) {
          const page = await doc.getPage(p);
          const base = page.getViewport({ scale: 1 });
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const vp = page.getViewport({ scale: (cssW / base.width) * dpr });
          const c = document.createElement('canvas');
          c.width = vp.width; c.height = vp.height;
          c.style.width = `${cssW}px`; c.style.maxWidth = 'none'; c.style.display = 'block'; c.style.marginBottom = '8px'; c.style.background = '#fff';
          c.dataset.testid = 'pdf-page';
          host.appendChild(c);
          await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        }
        if (!cancelled) setState('ok');
      } catch (e) { if (!cancelled) setState(`PDF 顯示失敗：${e.message}`); }
    })();
    return () => { cancelled = true; };
  }, [blob, zoom]);
  return (
    <>
      {state === 'loading' && <Loading />}
      {state !== 'loading' && state !== 'ok' && <p className="text-warn text-sm px-2">{state}</p>}
      <div ref={ref} data-testid="pdf-host" />
    </>
  );
}
