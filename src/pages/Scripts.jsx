import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Drama, BookOpen, Music, Loader2, Minus, Plus, Sun, Moon, Flame, MonitorSmartphone, CloudOff, FileText, ChevronDown } from 'lucide-react';
import { listReadables, loadDoc, listWorship, loadWorship } from '../lib/data.js';
import { packItems } from '../lib/offline.js';
import { rolesOf } from '../lib/docparse.js';
import { useLocalState, useWakeLock } from '../lib/hooks.js';
import { USE_MOCK } from '../lib/config.js';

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
      {sub === 'worship' ? <WorshipList ctx={ctx} /> : <DocList group={sub} ctx={ctx} onOpen={setOpen} />}
    </div>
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
      {!items.length && <Empty ctx={ctx} />}
      {items.map((it) => (
        <button key={it.id} onClick={() => onOpen(it)} className="card w-full p-4 flex items-center gap-3 text-left" data-testid="doc-item">
          <FileText className="text-accent shrink-0" />
          <span className="flex-1 font-bold">{it.name}</span>
          {it.offline && <CloudOff size={16} className="text-muted" aria-label="已離線" />}
        </button>
      ))}
    </div>
  );
}

function Empty({ ctx }) {
  return (
    <div className="card p-4 text-sm text-muted">
      {!ctx.online ? '離線中，且尚未同步離線包。請連網後到「資料工具」→「一鍵同步離線包」。'
        : !USE_MOCK && !ctx.user ? '請先登入 Google，或使用已同步的離線包。' : '資料夾內目前沒有可閱讀的 Google 文件。'}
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

  useEffect(() => { loadDoc(item.id, item.name).then(setDoc).catch((e) => setErr(e.message)); }, [item]);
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

      {err && <p className="text-warn">{err}</p>}
      {!doc && !err && <Loading />}
      {doc && (
        <article style={{ fontSize: `${size}px` }} className="leading-relaxed space-y-2 pb-8">
          {doc.blocks.map((b, i) => {
            if (b.type === 'h1') return <h2 key={i} className="text-[1.4em] font-black pt-3">{b.text}</h2>;
            if (b.type === 'h2') return <h3 key={i} className="text-[1.2em] font-black pt-3 text-accent">{b.text}</h3>;
            if (b.type === 'h3') return <h4 key={i} className="font-black pt-2">{b.text}</h4>;
            if (b.type === 'li') return <p key={i} className="pl-4 -indent-3">• {b.text}</p>;
            if (b.type === 'line') {
              const on = role && b.speaker === role;
              const dim = role && !on;
              return (
                <p key={i} className={`px-2 py-1 ${on ? 'hl-line' : ''} ${dim ? 'opacity-60' : ''}`} data-speaker={b.speaker} data-hl={on ? '1' : undefined}>
                  <span className="font-black text-accent">{b.speaker}：</span>{b.text}
                </p>
              );
            }
            return <p key={i} className="text-muted">{b.text}</p>;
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
  if (loading) return <Loading />;
  return (
    <div className="space-y-2">
      {err && <p className="text-warn text-sm">{err}</p>}
      {!items.length && <Empty ctx={ctx} />}
      {items.length > 0 && (
        <div className="flex items-center gap-2 justify-end">
          <button className="btn-ghost !p-2" onClick={() => setSize((s) => Math.max(12, s - 1))} aria-label="縮小譜面"><Minus size={16} /></button>
          <span className="text-sm">{size}</span>
          <button className="btn-ghost !p-2" onClick={() => setSize((s) => Math.min(30, s + 1))} aria-label="放大譜面"><Plus size={16} /></button>
        </div>
      )}
      {items.map((it) => (
        <div key={it.id} className="card">
          <button className="w-full p-4 flex items-center gap-3 text-left" onClick={() => setOpenId(openId === it.id ? null : it.id)} aria-expanded={openId === it.id} data-testid="worship-item">
            <Music className="text-accent shrink-0" />
            <span className="flex-1 font-bold">{it.name}</span>
            {it.offline && <CloudOff size={16} className="text-muted" />}
            <ChevronDown className={`transition ${openId === it.id ? 'rotate-180' : ''}`} size={18} />
          </button>
          {openId === it.id && <WorshipBody item={it} size={size} />}
        </div>
      ))}
    </div>
  );
}

function WorshipBody({ item, size }) {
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
  if (data.text) return <pre className="px-4 pb-4 overflow-x-auto font-mono leading-snug whitespace-pre" style={{ fontSize: `${size}px` }} data-testid="chord-sheet">{data.text}</pre>;
  if (url && /image\//.test(data.mimeType || item.mimeType)) return <img src={url} alt={item.name} className="w-full px-2 pb-2" />;
  if (url) return <div className="px-4 pb-4"><a className="btn-primary w-full" href={url} target="_blank" rel="noopener noreferrer">開啟 PDF 譜面</a></div>;
  return null;
}
