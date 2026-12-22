import { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, Plane, FileText, FolderOpen, ExternalLink, LogIn, Loader2, RefreshCw } from 'lucide-react';
import { USE_MOCK } from '../lib/config.js';
import { loadPersonalDocs } from '../lib/personalDocs.js';

/**
 * 我的個人資料：護照・簽證・疫苗（3-1）＋機票・航班（3-2）。
 * 以登入者自己的 Google 權限查詢，Drive 只回傳本人有權限的資料夾，
 * 所以每個人只看得到自己的；擁有者看得到全部，方便協助團員。
 */
export default function PersonalDocs({ ctx }) {
  const [state, setState] = useState({ loading: false, people: null, err: '' });
  const can = !USE_MOCK && ctx.user && ctx.online;

  const refresh = useCallback(() => {
    if (!can) return;
    setState({ loading: true, people: null, err: '' });
    loadPersonalDocs()
      .then((people) => setState({ loading: false, people, err: '' }))
      .catch((e) => setState({ loading: false, people: null, err: e.message }));
  }, [can]);

  useEffect(() => { refresh(); }, [refresh]);

  return (
    <section className="card p-4 space-y-3" data-testid="personal-docs">
      <h2 className="font-black flex items-center gap-2">
        <ShieldCheck size={18} className="text-accent" />我的個人資料（護照・簽證・機票）
      </h2>
      {USE_MOCK && <p className="text-sm text-muted">展示模式不顯示個人資料。真實模式登入後，只會顯示你自己有權限的資料夾。</p>}
      {!USE_MOCK && !ctx.user && (
        <>
          <p className="text-sm text-muted">登入 Google 後顯示你的護照、簽證與機票資料夾。每個人只看得到自己的，請用受邀的 email 帳號登入。</p>
          <button className="btn-primary w-full" onClick={ctx.login} disabled={!ctx.online} data-testid="personal-docs-login">
            <LogIn size={16} />登入查看我的資料
          </button>
        </>
      )}
      {!USE_MOCK && ctx.user && !ctx.online && (
        <p className="text-sm text-muted">目前離線，個人資料需要連網開啟。建議出發前先開啟一次，確認檔案都在。</p>
      )}
      {state.loading && <Loader2 className="animate-spin text-muted" />}
      {state.err && <p className="text-sm text-warn">{state.err}</p>}
      {can && state.people && state.people.length === 0 && (
        <p className="text-sm text-warn">
          這個帳號（{ctx.user.email}）還沒有個人資料夾權限。請確認登入的是受邀 email（有備用信箱者兩個都可），或聯絡國政協助設定。
        </p>
      )}
      {state.people?.map((person) => (
        <div key={person.name} className="space-y-2" data-testid="personal-docs-person">
          {state.people.length > 1 && <h3 className="font-black">{person.name}</h3>}
          {person.sections.map((s) => (
            <div key={s.label} className="rounded-xl border border-line p-3 space-y-2">
              <div className="flex items-center gap-2">
                {s.label.startsWith('機票') ? <Plane size={17} className="text-accent shrink-0" /> : <ShieldCheck size={17} className="text-accent shrink-0" />}
                <span className="font-bold flex-1">{s.label}</span>
                {s.folderLink && (
                  <a href={s.folderLink} target="_blank" rel="noopener noreferrer" className="text-xs text-accent font-bold flex items-center gap-1">
                    開啟資料夾<ExternalLink size={12} />
                  </a>
                )}
              </div>
              {s.items.length === 0
                ? <p className="text-sm text-muted">尚無檔案</p>
                : (
                  <ul className="divide-y divide-line">
                    {s.items.map((it) => (
                      <li key={it.name} className="py-1.5">
                        <a href={it.link} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-sm">
                          {it.isFolder ? <FolderOpen size={16} className="text-accent shrink-0" /> : <FileText size={16} className="text-muted shrink-0" />}
                          <span className="flex-1 break-all">{it.name}</span>
                          <ExternalLink size={14} className="text-muted shrink-0" />
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
            </div>
          ))}
        </div>
      ))}
      {can && (
        <button className="btn-ghost w-full" onClick={refresh} disabled={state.loading} data-testid="personal-docs-refresh">
          <RefreshCw size={16} />重新整理
        </button>
      )}
      <p className="text-xs text-muted">權限與 Google Drive 完全一致：資料夾只分享給本人（編輯者），其他團員看不到。檔案開啟需要網路，建議出發前先在 Drive App 設為離線可用。</p>
    </section>
  );
}
