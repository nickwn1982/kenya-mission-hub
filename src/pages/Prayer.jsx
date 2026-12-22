import { useState } from 'react';
import { HeartHandshake, ExternalLink, CheckCircle2, PenLine, X } from 'lucide-react';
import { useLocalState } from '../lib/hooks.js';
import { ymd } from '../lib/dates.js';
import {
  PRAYER_SOURCE, PRAYER_DAYS, COMMON_PRAYER_KENYA, COMMON_PRAYER_OTHERS,
  SUPPLIES, TEAM_PRAYERS_ONGOING, TEAM_PRAYERS_ANSWERED,
} from '../lib/prayerContent.js';

const SUBS = [['days', '每日代禱'], ['common', '公禱事項'], ['supplies', '物資募集'], ['team', '隊員代禱']];

/** 靈修禱告：內容內建（來源：十天代禱網站），離線可讀；最新請求連原站 */
export default function Prayer() {
  const [sub, setSub] = useLocalState('kmh.prayerSub', 'days');
  const [showWall, setShowWall] = useState(false);
  const today = ymd();
  return (
    <div className="space-y-4">
      <section className="card p-4">
        <h1 className="font-black flex items-center gap-2"><HeartHandshake size={20} className="text-accent" />靈修禱告・十天代禱</h1>
        <p className="text-sm text-muted mt-1">2027 年 1 月 15 日 – 24 日。謝謝你在禱告中與我們同行。</p>
        <p className="text-xs text-muted mt-1">內容內建於 APP，離線可讀；卡片上標示的姓名為該日代禱者。</p>
        <div className="grid grid-cols-2 gap-2 mt-3">
          <button onClick={() => setShowWall(!showWall)} aria-expanded={showWall} data-testid="prayer-wall-toggle" className="btn-primary !py-3 text-sm">
            {showWall ? <X size={16} /> : <PenLine size={16} />}{showWall ? '收起填寫區' : '填寫代禱事項'}
          </button>
          <a href={PRAYER_SOURCE} target="_blank" rel="noopener noreferrer" className="btn-ghost !py-3 text-sm">
            <ExternalLink size={16} />開啟原網站
          </a>
        </div>
      </section>

      {showWall && (
        <section className="card overflow-hidden" data-testid="prayer-wall">
          <div className="p-4 pb-2 space-y-1">
            <h2 className="font-black">填寫代禱事項（Live Prayer Wall）</h2>
            <p className="text-sm text-muted">在下方填「人名」與「事項」後按「送出代禱請求」，會直接更新到原網站；也可展開每則代禱「留下禱告」。這裡的請求和回應可由持有網站連結的人看到，請只分享適合公開的內容。填寫需連網。</p>
          </div>
          <iframe
            title="十天代禱原網站填寫區"
            src={`${PRAYER_SOURCE}#updates`}
            className="w-full border-0 bg-white"
            style={{ height: '72dvh' }}
            loading="lazy"
          />
          <div className="p-4 pt-2">
            <a href={`${PRAYER_SOURCE}#updates`} target="_blank" rel="noopener noreferrer" className="btn-ghost w-full !py-3 text-sm">
              <ExternalLink size={16} />若上方空白或無法填寫，點此開啟原站填寫
            </a>
          </div>
        </section>
      )}

      <div className="flex gap-1 p-1 card" role="tablist" aria-label="靈修禱告分頁">
        {SUBS.map(([k, l]) => (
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
                  <span className="font-black text-accent">第 {i + 1} 天・{d.label}</span>
                  {isToday && <span className="text-xs bg-accent text-accentInk rounded-full px-2 py-0.5 font-bold">今天</span>}
                  {d.who && <span className="text-sm text-muted ml-auto">代禱者：{d.who}</span>}
                </div>
                <h2 className="font-black">{d.title}<span className="block text-sm font-normal text-muted">{d.titleEn}</span></h2>
                <ol className="space-y-1.5 text-[15px] leading-relaxed list-decimal pl-5">
                  {d.zh.map((t) => <li key={t}>{t}</li>)}
                </ol>
                <ol className="space-y-1 text-sm text-muted leading-relaxed list-decimal pl-5">
                  {d.en.map((t) => <li key={t}>{t}</li>)}
                </ol>
              </section>
            );
          })}
        </div>
      )}

      {sub === 'common' && (
        <div className="space-y-3">
          <h2 className="font-black px-1">為肯亞隊禱告 <span className="text-sm font-normal text-muted">Pray for the Kenya Team</span></h2>
          {COMMON_PRAYER_KENYA.map((p, i) => (
            <section key={p.title} className="card p-4 space-y-2">
              <h3 className="font-black">{i + 1}・{p.title}<span className="block text-sm font-normal text-muted">{p.titleEn}</span></h3>
              <p className="text-[15px] leading-relaxed">{p.zh}</p>
              <p className="text-sm text-muted leading-relaxed">{p.en}</p>
            </section>
          ))}
          <blockquote className="card p-4 text-center space-y-1">
            <p className="font-black">「你出你入，耶和華要保護你，從今時直到永遠。」</p>
            <p className="text-sm text-muted">詩篇 121:8 · The Lord will watch over your coming and going both now and forevermore. · Psalm 121:8</p>
          </blockquote>
          {COMMON_PRAYER_OTHERS.map((p) => (
            <section key={p.title} className="card p-4 space-y-2">
              <h3 className="font-black">{p.title}<span className="block text-sm font-normal text-muted">{p.titleEn}</span></h3>
              <p className="text-[15px] leading-relaxed">{p.zh}</p>
            </section>
          ))}
        </div>
      )}

      {sub === 'supplies' && (
        <div className="space-y-3">
          {SUPPLIES.map((s) => (
            <section key={s.title} className="card p-4 space-y-2">
              <h3 className="font-black flex items-center gap-2 flex-wrap">{s.title}
                {s.done && <span className="text-xs bg-accent text-accentInk rounded-full px-2 py-0.5 font-bold inline-flex items-center gap-1"><CheckCircle2 size={12} />已募得</span>}
                <span className="block w-full text-sm font-normal text-muted">{s.titleEn}</span>
              </h3>
              <p className="text-[15px] leading-relaxed">{s.zh}</p>
              <p className="text-sm text-muted leading-relaxed">{s.en}</p>
              {s.done && <p className="text-sm font-bold text-accent">已募得，謝謝您的愛心。Fully collected. Thank you for your generosity!</p>}
            </section>
          ))}
          <section className="card p-4 space-y-2 text-[15px] leading-relaxed">
            <p>若有剩餘物資，將交由當地宣教士用於兒童事工。Any remaining supplies will go to local missionaries for children’s ministry.</p>
            <p>若想參與物資募集，請把物資交給您認識的短宣隊員。To donate supplies, please give them to a mission team member you know.</p>
            <p><span className="font-black">歡迎財務奉獻</span>，支持兒童營午餐及手工皂採購。Financial Gifts Welcome — your gift helps provide camp lunches and purchase handmade soap.</p>
            <p className="font-black">所有奉獻請於 1/6 前交給短宣隊員。Please give all donations to a mission team member before January 6.</p>
          </section>
          <blockquote className="card p-4 text-center space-y-1">
            <p className="font-black">「好施捨的，必得豐裕；滋潤人的，必得滋潤。」</p>
            <p className="text-sm text-muted">箴言 11:25 · “A generous person will prosper; whoever refreshes others will be refreshed.” · Proverbs 11:25 (NIV)</p>
          </blockquote>
        </div>
      )}

      {sub === 'team' && (
        <div className="space-y-3">
          <h2 className="font-black px-1">禱告中 <span className="text-sm font-normal text-muted">Ongoing Prayers</span></h2>
          {TEAM_PRAYERS_ONGOING.map((p, i) => (
            <section key={i} className="card p-4 space-y-2">
              <h3 className="font-black text-accent">{p.who}</h3>
              <p className="text-[15px] leading-relaxed">{p.zh}</p>
              <p className="text-sm text-muted leading-relaxed">{p.en}</p>
            </section>
          ))}
          <h2 className="font-black px-1 pt-2">已成就 <span className="text-sm font-normal text-muted">Answered Prayers</span></h2>
          {TEAM_PRAYERS_ANSWERED.map((p, i) => (
            <section key={i} className="card p-4 space-y-2">
              <h3 className="font-black text-accent flex items-center gap-1.5"><CheckCircle2 size={16} />{p.who}</h3>
              <p className="text-[15px] leading-relaxed">{p.zh}</p>
              <p className="text-sm text-muted leading-relaxed">{p.en}</p>
            </section>
          ))}
          <button onClick={() => { setShowWall(true); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="btn-primary w-full !py-3 text-sm">
            <PenLine size={16} />填寫代禱事項／查看最新請求
          </button>
        </div>
      )}

      <p className="text-xs text-muted text-center pb-2">
        內容來源：<a href={PRAYER_SOURCE} target="_blank" rel="noopener noreferrer" className="underline">肯亞短宣｜十天代禱</a>（2026-12-22 同步內建）
      </p>
    </div>
  );
}
