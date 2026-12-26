import { useState } from 'react';
import { HeartHandshake, ExternalLink, CheckCircle2, PenLine, X, Languages } from 'lucide-react';
import { useLocalState } from '../lib/hooks.js';
import { ymd } from '../lib/dates.js';
import {
  PRAYER_SOURCE, PRAYER_DAYS, COMMON_PRAYER_KENYA, COMMON_PRAYER_OTHERS,
  SUPPLIES, TEAM_PRAYERS_ONGOING, TEAM_PRAYERS_ANSWERED,
} from '../lib/prayerContent.js';

const SUBS = {
  zh: [['days', '每日代禱'], ['common', '公禱事項'], ['supplies', '物資募集'], ['team', '隊員代禱']],
  en: [['days', 'Daily Prayer'], ['common', 'Shared Prayer'], ['supplies', 'Supply Drive'], ['team', 'Team Prayers']],
};

const T = {
  zh: {
    title: '靈修禱告・十天代禱',
    intro: '2027 年 1 月 15 日 – 24 日。謝謝你在禱告中與我們同行。',
    note: '內容內建於 APP，離線可讀；卡片上標示的姓名為該日代禱者。',
    write: '填寫代禱／回應', close: '收起填寫區', openSite: '開啟原網站',
    wallTitle: '填寫與回應（原網站）',
    wallNote: '下方是原網站完整頁面，可填寫所有區塊：新增代禱請求（人名＋事項→送出代禱請求），以及展開任一則代禱「查看或留下禱告」回應（每日代禱各日、公禱事項三隊、最新請求、隊員代禱、已成就皆可，在下方頁面內捲動或點日期卡片前往）。請求和回應可由持有網站連結的人看到，請只分享適合公開的內容。填寫需連網；語言可在原站頁首切換。',
    fallback: '若上方空白或無法填寫，點此開啟原站填寫',
    day: (i, label) => `第 ${i + 1} 天・${label}`, today: '今天', intercessor: '代禱者',
    kenyaTeam: '為肯亞隊禱告',
    verse: '「你出你入，耶和華要保護你，從今時直到永遠。」', verseRef: '詩篇 121:8',
    done: '已募得', doneNote: '已募得，謝謝您的愛心！',
    ongoing: '禱告中', answered: '已成就',
    teamWrite: '填寫代禱事項／查看最新請求',
    source: '內容來源：', sourceName: '肯亞短宣｜十天代禱', synced: '（2026-12-26 同步內建）',
  },
  en: {
    title: 'Devotion & Prayer · Ten Days of Prayer',
    intro: 'January 15–24, 2027. Thank you for joining us in prayer.',
    note: 'Content is built into the app for offline reading; names on each card are the intercessors for that day.',
    write: 'Write / Respond', close: 'Close form', openSite: 'Open original site',
    wallTitle: 'Write & Respond (original site)',
    wallNote: 'Below is the full original site. You can fill in every section: submit a new prayer request (name + request), and open any prayer to leave a response (each Daily Prayer day, the three Shared Prayer teams, Latest Requests, Team Prayer Updates, and Answered Prayers — scroll within the page below or tap a date card). Requests and replies can be seen by anyone with the site link — please share only what you are comfortable making public. Writing requires a connection; switch language at the top of the original site.',
    fallback: 'If the form above is blank, tap here to open the original site',
    day: (i, label) => `Day ${i + 1} · ${label}`, today: 'Today', intercessor: 'Intercessor',
    kenyaTeam: 'Pray for the Kenya Team',
    verse: '“The Lord will watch over your coming and going both now and forevermore.”', verseRef: 'Psalm 121:8',
    done: 'Collected', doneNote: 'Fully collected. Thank you for your generosity!',
    ongoing: 'Ongoing Prayers', answered: 'Answered Prayers',
    teamWrite: 'Write a prayer request / view latest',
    source: 'Source: ', sourceName: 'Kenya Mission · Ten Days of Prayer', synced: ' (synced 2026-12-26)',
  },
};

/** 靈修禱告：內容內建（來源：十天代禱網站），中英切換、離線可讀；填寫區內嵌原站完整頁面 */
export default function Prayer() {
  const [sub, setSub] = useLocalState('kmh.prayerSub', 'days');
  const [lang, setLang] = useLocalState('kmh.prayerLang', 'zh');
  const [showWall, setShowWall] = useState(false);
  const today = ymd();
  const t = T[lang];
  const pick = (o) => (lang === 'en' ? (o.en ?? o.zh) : o.zh);
  const titleOf = (o) => (lang === 'en' ? (o.titleEn ?? o.title) : o.title);

  return (
    <div className="space-y-4">
      <section className="card p-4">
        <div className="flex items-start gap-2">
          <h1 className="font-black flex items-center gap-2 flex-1"><HeartHandshake size={20} className="text-accent shrink-0" />{t.title}</h1>
          <div className="flex items-center gap-1 shrink-0" role="radiogroup" aria-label="語言 Language">
            <Languages size={16} className="text-muted" />
            {[['zh', '中文'], ['en', 'English']].map(([k, l]) => (
              <button key={k} role="radio" aria-checked={lang === k} onClick={() => setLang(k)} data-testid={`prayer-lang-${k}`}
                className={`px-2.5 py-1 rounded-full text-xs font-bold border ${lang === k ? 'bg-accent text-accentInk border-accent' : 'border-line text-muted'}`}>{l}</button>
            ))}
          </div>
        </div>
        <p className="text-sm text-muted mt-1">{t.intro}</p>
        <p className="text-xs text-muted mt-1">{t.note}</p>
        <div className="grid grid-cols-2 gap-2 mt-3">
          <button onClick={() => setShowWall(!showWall)} aria-expanded={showWall} data-testid="prayer-wall-toggle" className="btn-primary !py-3 text-sm">
            {showWall ? <X size={16} /> : <PenLine size={16} />}{showWall ? t.close : t.write}
          </button>
          <a href={PRAYER_SOURCE} target="_blank" rel="noopener noreferrer" className="btn-ghost !py-3 text-sm">
            <ExternalLink size={16} />{t.openSite}
          </a>
        </div>
      </section>

      {showWall && (
        <section className="card overflow-hidden" data-testid="prayer-wall">
          <div className="p-4 pb-2 space-y-1">
            <h2 className="font-black">{t.wallTitle}</h2>
            <p className="text-sm text-muted">{t.wallNote}</p>
          </div>
          <iframe
            title="十天代禱原網站"
            src={`${PRAYER_SOURCE}#updates`}
            className="w-full border-0 bg-white"
            style={{ height: '75dvh' }}
            loading="lazy"
          />
          <div className="p-4 pt-2">
            <a href={`${PRAYER_SOURCE}#updates`} target="_blank" rel="noopener noreferrer" className="btn-ghost w-full !py-3 text-sm">
              <ExternalLink size={16} />{t.fallback}
            </a>
          </div>
        </section>
      )}

      <div className="flex gap-1 p-1 card" role="tablist" aria-label="靈修禱告分頁">
        {SUBS[lang].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={sub === k} onClick={() => setSub(k)} data-testid={`prayer-${k}`}
            className={`flex-1 py-2 rounded-xl text-sm font-bold ${sub === k ? 'bg-ink text-bg' : 'text-muted'}`}>{l}</button>
        ))}
      </div>

      {sub === 'days' && (
        <div className="space-y-3">
          {PRAYER_DAYS.map((d, i) => {
            const isToday = d.date === today;
            return (
              <section key={d.date} data-testid="prayer-day" className={`card p-4 space-y-2 ${isToday ? 'ring-2 ring-accent' : ''}`}>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-black text-accent">{t.day(i, lang === 'en' ? d.labelEn : d.label)}</span>
                  {isToday && <span className="text-xs bg-accent text-accentInk rounded-full px-2 py-0.5 font-bold">{t.today}</span>}
                  {d.who && <span className="text-sm text-muted ml-auto">{t.intercessor}：{d.who}</span>}
                </div>
                <h2 className="font-black">{titleOf(d)}</h2>
                <ol className="space-y-1.5 text-[15px] leading-relaxed list-decimal pl-5">
                  {(lang === 'en' ? d.en : d.zh).map((x) => <li key={x}>{x}</li>)}
                </ol>
              </section>
            );
          })}
        </div>
      )}

      {sub === 'common' && (
        <div className="space-y-3">
          <h2 className="font-black px-1">{t.kenyaTeam}</h2>
          {COMMON_PRAYER_KENYA.map((p, i) => (
            <section key={p.title} className="card p-4 space-y-2">
              <h3 className="font-black">{i + 1}・{titleOf(p)}</h3>
              <p className="text-[15px] leading-relaxed whitespace-pre-line">{pick(p)}</p>
            </section>
          ))}
          <blockquote className="card p-4 text-center space-y-1">
            <p className="font-black">{t.verse}</p>
            <p className="text-sm text-muted">{t.verseRef}</p>
          </blockquote>
          {COMMON_PRAYER_OTHERS.map((p) => (
            <section key={p.title} className="card p-4 space-y-2">
              <h3 className="font-black">{titleOf(p)}</h3>
              <p className="text-[15px] leading-relaxed whitespace-pre-line">{pick(p)}</p>
            </section>
          ))}
        </div>
      )}

      {sub === 'supplies' && (
        <div className="space-y-3">
          {SUPPLIES.map((s) => (
            <section key={s.title} className="card p-4 space-y-2">
              <h3 className="font-black flex items-center gap-2 flex-wrap">{titleOf(s)}
                {s.done && <span className="text-xs bg-accent text-accentInk rounded-full px-2 py-0.5 font-bold inline-flex items-center gap-1"><CheckCircle2 size={12} />{t.done}</span>}
              </h3>
              <p className="text-[15px] leading-relaxed">{pick(s)}</p>
              {s.done && <p className="text-sm font-bold text-accent">{t.doneNote}</p>}
            </section>
          ))}
          <section className="card p-4 space-y-2 text-[15px] leading-relaxed">
            {lang === 'zh' ? (
              <>
                <p>若有剩餘物資，將交由當地宣教士用於兒童事工。</p>
                <p>若想參與物資募集，請把物資交給您認識的短宣隊員。</p>
                <p><span className="font-black">歡迎財務奉獻</span>，支持兒童營午餐及手工皂採購。</p>
                <p className="font-black">所有奉獻請於 1/6 前交給短宣隊員。</p>
              </>
            ) : (
              <>
                <p>Any remaining supplies will go to local missionaries for children’s ministry.</p>
                <p>To donate supplies, please give them to a mission team member you know.</p>
                <p><span className="font-black">Financial Gifts Welcome</span> — your gift helps provide camp lunches and purchase handmade soap.</p>
                <p className="font-black">Please give all donations to a mission team member before January 6.</p>
              </>
            )}
          </section>
          <blockquote className="card p-4 text-center space-y-1">
            <p className="font-black">{lang === 'zh' ? '「好施捨的，必得豐裕；滋潤人的，必得滋潤。」' : '“A generous person will prosper; whoever refreshes others will be refreshed.”'}</p>
            <p className="text-sm text-muted">{lang === 'zh' ? '箴言 11:25' : 'Proverbs 11:25 (NIV)'}</p>
          </blockquote>
        </div>
      )}

      {sub === 'team' && (
        <div className="space-y-3">
          <h2 className="font-black px-1">{t.ongoing}</h2>
          {TEAM_PRAYERS_ONGOING.map((p, i) => (
            <section key={i} className="card p-4 space-y-2">
              <h3 className="font-black text-accent">{p.who}</h3>
              <p className="text-[15px] leading-relaxed whitespace-pre-line">{pick(p)}</p>
            </section>
          ))}
          <h2 className="font-black px-1 pt-2">{t.answered}</h2>
          {TEAM_PRAYERS_ANSWERED.map((p, i) => (
            <section key={i} className="card p-4 space-y-2">
              <h3 className="font-black text-accent flex items-center gap-1.5"><CheckCircle2 size={16} />{p.who}</h3>
              <p className="text-[15px] leading-relaxed whitespace-pre-line">{pick(p)}</p>
            </section>
          ))}
          <button onClick={() => { setShowWall(true); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="btn-primary w-full !py-3 text-sm">
            <PenLine size={16} />{t.teamWrite}
          </button>
        </div>
      )}

      <p className="text-xs text-muted text-center pb-2">
        {t.source}<a href={PRAYER_SOURCE} target="_blank" rel="noopener noreferrer" className="underline">{t.sourceName}</a>{t.synced}
      </p>
    </div>
  );
}
