import { useMemo, useRef, useState } from 'react';
import { Camera, CheckCircle2, ExternalLink, FolderOpen, Loader2, RotateCcw, UploadCloud, XCircle } from 'lucide-react';
import { accessToken, AuthError } from '../lib/google.js';
import { matchMember } from '../lib/config.js';
import { fmtBytes } from '../lib/image.js';

// 6-1_隊員手機照片影片上傳區（依個人資料夾）
const FOLDERS = [
  { key: 'A', label: 'A_劉乃一', member: '劉乃一', id: '1g1mS3s22e5mN9jeXOMaNEOG5vR2aoJ0O' },
  { key: 'B', label: 'B_翁玲芝', member: '翁玲芝', id: '186iyW7Fz0l1IRk7UuCgIINfySINkMz5E' },
  { key: 'C', label: 'C_吳雨儂', member: '吳雨儂', id: '1eSVy38Gr6W9lKl_9s_AoYopKQPnbulEk' },
  { key: 'D', label: 'D_李玉雯', member: '李玉雯', id: '1RBsULTJQ6D_ur49cGtbat8RHoqcwglTR' },
  { key: 'E', label: 'E_羅紫琳', member: '羅紫琳', id: '1P-9qkHofuo6EK1D7UsCV64v7TQerkGAL' },
  { key: 'F', label: 'F_張博涵牧師', member: '張博涵', id: '1NtshoWQTUhcFC5GXezDpiyo2tbcpq9pJ' },
  { key: 'G', label: 'G_温國政', member: '温國政', id: '1xbKQj6y0PWGfTXvTCLS_nbybRG_oaUAC' },
  { key: 'Z', label: 'Z_未分類', member: '', id: '18oyFye7bzU0aaSczw_ExVK2tWE7GjALi' },
];

const LINKS = [
  { title: '靈神短宣影像素材拍攝指南（Rick Lin）PDF', url: 'https://drive.google.com/file/d/1OSB8KM7owmg-vChn6Lwi15BnhM1svPEw/view', note: '上課資料・六大拍攝重點' },
  { title: '肯亞短宣拍攝計畫 PDF', url: 'https://drive.google.com/file/d/1dO6gerG5qLRXXbMACBmq1gE097-Pt1wr/view', note: '2027-01-15 至 01-24 拍攝安排' },
  { title: '06_影音紀錄與照片素材庫', url: 'https://drive.google.com/drive/folders/1cthtnXHufe-msLCA2DucRMeh4BjWBW_i', note: '影音總資料夾（負責人：温國政）' },
  { title: '6-1_隊員手機照片影片上傳區', url: 'https://drive.google.com/drive/folders/1ZV6xjtzZfSZsHV5i5suJ87Ti8ryRIFiO', note: '依個人資料夾分類' },
  { title: '6-2_國政主機素材庫', url: 'https://drive.google.com/drive/folders/11fmgqGsb9GpyfJnAQFQcaEU1bIBM5jI3', note: '依戲劇／事工分類' },
  { title: '6-3_短宣成果影片輸出與結案成品', url: 'https://drive.google.com/drive/folders/1tA-0h5fBwPQFjNhtrGvLUHLp9h0_1rco', note: '成果影片與結案成品' },
];

const POINTS = ['戰略性影像', '代禱需求影像', '主責牧者', '重要同工／關鍵會友', '教會環境', '工作記錄'];

/** Drive resumable upload：先建 session，再以 XHR PUT 檔案本體回報進度（大影片適用） */
async function resumableUpload(file, parentId, onProgress) {
  const token = accessToken();
  if (!token) throw new AuthError('登入已過期，請重新登入 Google');
  const init = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&supportsAllDrives=true&fields=id,webViewLink', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': file.type || 'application/octet-stream',
      'X-Upload-Content-Length': String(file.size),
    },
    body: JSON.stringify({ name: file.name, parents: [parentId], mimeType: file.type || 'application/octet-stream' }),
  });
  if (init.status === 401) throw new AuthError('登入已過期，請重新登入 Google');
  if (!init.ok) {
    let msg = `${init.status}`;
    try { const j = await init.json(); msg = j.error?.message || msg; } catch { /* ignore */ }
    if (init.status === 403) throw new Error(`沒有此資料夾的編輯權限（${msg}）。請確認已登入正確帳號，或請國政開通權限後再上傳。`);
    throw new Error(`無法開始上傳：${msg}`);
  }
  const sessionUri = init.headers.get('Location');
  if (!sessionUri) throw new Error('無法開始上傳：Google 未回傳上傳位置，請重試。');
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', sessionUri);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try { resolve(JSON.parse(xhr.responseText)); } catch { resolve({}); }
      } else if (xhr.status === 401) reject(new AuthError('登入已過期，請重新登入 Google'));
      else if (xhr.status === 403) reject(new Error('沒有此資料夾的編輯權限，請確認登入帳號或請國政開通權限。'));
      else reject(new Error(`上傳失敗（${xhr.status}），可按重試。`));
    };
    xhr.onerror = () => reject(new Error('網路中斷，上傳未完成，可按重試。'));
    xhr.send(file);
  });
}

export default function MediaZone({ ctx }) {
  const defaultKey = useMemo(() => {
    const saved = localStorage.getItem('kmh.mediaFolder');
    if (saved && FOLDERS.some((f) => f.key === saved)) return saved;
    const me = matchMember(ctx.user) || ctx.user?.name || '';
    return FOLDERS.find((f) => f.member && me.includes(f.member))?.key || 'Z';
  }, [ctx.user]);
  const [folderKey, setFolderKey] = useState(defaultKey);
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const fileRef = useRef(null);
  const folder = FOLDERS.find((f) => f.key === folderKey) || FOLDERS[FOLDERS.length - 1];

  const pickFolder = (key) => { setFolderKey(key); localStorage.setItem('kmh.mediaFolder', key); };
  const addFiles = (list) => {
    const added = [...list].map((file) => ({ id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, file, status: 'pending', progress: 0, error: '', link: '' }));
    setItems((prev) => [...prev, ...added]);
    if (fileRef.current) fileRef.current.value = '';
  };
  const patch = (id, p) => setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...p } : it)));

  const uploadOne = async (it) => {
    patch(it.id, { status: 'uploading', progress: 0, error: '' });
    try {
      const r = await resumableUpload(it.file, folder.id, (pct) => patch(it.id, { progress: pct }));
      patch(it.id, { status: 'done', progress: 100, link: r.webViewLink || '' });
    } catch (e) {
      patch(it.id, { status: 'error', error: e.message });
      if (e instanceof AuthError) setErr(e.message);
    }
  };
  const uploadAll = async () => {
    setErr('');
    if (!ctx.user) { await ctx.login(); if (!accessToken()) { setErr('請先登入 Google 並勾選 Drive 授權，才能上傳。'); return; } }
    setBusy(true);
    try {
      for (const it of items.filter((x) => x.status === 'pending' || x.status === 'error')) {
        // 逐檔依序上傳，避免手機網路同時擠多支大影片
        // eslint-disable-next-line no-await-in-loop
        await uploadOne(it);
      }
    } finally { setBusy(false); }
  };
  const pendingCount = items.filter((x) => x.status === 'pending' || x.status === 'error').length;

  return (
    <section className="card p-4 space-y-3" data-testid="media-zone">
      <h2 className="font-black flex items-center gap-2"><Camera size={18} className="text-accent" />影音專區</h2>

      <div className="space-y-2">
        <h3 className="font-bold text-sm">上傳照片／影片到我的資料夾（6-1）</h3>
        <label className="block text-xs text-muted" htmlFor="media-folder">選擇個人資料夾</label>
        <select id="media-folder" className="input" value={folderKey} onChange={(e) => pickFolder(e.target.value)} data-testid="media-folder">
          {FOLDERS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
        </select>
        <input
          ref={fileRef}
          type="file"
          accept="image/*,video/*"
          multiple
          className="hidden"
          data-testid="media-files"
          onChange={(e) => addFiles(e.target.files || [])}
        />
        <div className="flex gap-2">
          <button className="btn-ghost flex-1" onClick={() => fileRef.current?.click()} disabled={busy}>
            <FolderOpen size={16} />從相簿選擇照片／影片
          </button>
          <button className="btn-primary flex-1" onClick={uploadAll} disabled={busy || pendingCount === 0} data-testid="media-upload">
            {busy ? <><Loader2 className="animate-spin" size={16} />上傳中…</> : <><UploadCloud size={16} />上傳{pendingCount ? `（${pendingCount} 檔）` : ''}</>}
          </button>
        </div>
        {err && <p className="text-sm text-warn font-bold">{err}</p>}
        {items.length > 0 && (
          <ul className="space-y-2">
            {items.map((it) => (
              <li key={it.id} className="text-sm border border-line rounded-xl p-2.5 space-y-1">
                <div className="flex items-center gap-2">
                  {it.status === 'done' && <CheckCircle2 size={17} className="text-green-700 shrink-0" />}
                  {it.status === 'error' && <XCircle size={17} className="text-warn shrink-0" />}
                  {it.status === 'uploading' && <Loader2 size={17} className="animate-spin text-accent shrink-0" />}
                  <span className="flex-1 min-w-0 truncate font-bold">{it.file.name}</span>
                  <span className="text-xs text-muted shrink-0">{fmtBytes(it.file.size)}</span>
                  {it.status === 'error' && !busy && (
                    <button className="text-accent font-bold flex items-center gap-0.5 shrink-0" onClick={() => uploadOne(it)}><RotateCcw size={14} />重試</button>
                  )}
                </div>
                {it.status === 'uploading' && (
                  <div className="h-2 rounded-full bg-black/10 overflow-hidden" role="progressbar" aria-valuenow={it.progress} aria-valuemin="0" aria-valuemax="100">
                    <div className="h-full bg-accent transition-all" style={{ width: `${it.progress}%` }} />
                  </div>
                )}
                <div className="text-xs text-muted">
                  {it.status === 'pending' && `待上傳至 ${folder.label}`}
                  {it.status === 'uploading' && `上傳中 ${it.progress}%（請勿關閉 APP）`}
                  {it.status === 'done' && <>已上傳至 {folder.label}{it.link && <>・<a className="text-accent font-bold underline" href={it.link} target="_blank" rel="noopener noreferrer">在 Drive 開啟</a></>}</>}
                  {it.status === 'error' && <span className="text-warn">{it.error}</span>}
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-muted">上傳限制：需登入 Google 並在授權畫面勾選 Drive 權限；以登入者帳號上傳，對目標資料夾需有編輯權限（權限繼承 Drive 設定），無權限會顯示失敗原因。大影片請用 Wi-Fi 上傳，上傳中勿關閉 APP。</p>
      </div>

      <div className="space-y-2">
        <h3 className="font-bold text-sm">上課資料與資料夾入口</h3>
        <ul className="divide-y divide-line">
          {LINKS.map((l) => (
            <li key={l.url}>
              <a href={l.url} target="_blank" rel="noopener noreferrer" className="py-2 flex items-center gap-2 text-sm">
                <span className="flex-1 min-w-0">
                  <span className="font-bold block leading-tight">{l.title}</span>
                  <span className="text-xs text-muted">{l.note}</span>
                </span>
                <ExternalLink size={16} className="text-muted shrink-0" />
              </a>
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-1.5 text-sm">
        <h3 className="font-bold">六大拍攝重點（靈神拍攝指南）</h3>
        <ol className="list-decimal pl-5 space-y-0.5">
          {POINTS.map((p) => <li key={p}>{p}</li>)}
        </ol>
        <p className="text-muted text-[13px] leading-relaxed">
          交件規格：重點 1–5 每項 ≤10 張、重點 6 ≤20 張、精選上限 70 張；影片 3–5 分鐘 1080P。
          照片橫式 3:2、600 萬像素以上；影片橫式 4K（至少 1080P）、開防手震；三分法構圖。
        </p>
      </div>
    </section>
  );
}
