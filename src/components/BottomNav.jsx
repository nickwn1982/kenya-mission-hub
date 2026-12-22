import { LayoutDashboard, BookOpenText, HeartHandshake, Camera, Scale, Wrench } from 'lucide-react';

const TABS = [
  { key: 'home', label: '首頁戰情', Icon: LayoutDashboard },
  { key: 'scripts', label: '劇本敬拜', Icon: BookOpenText },
  { key: 'prayer', label: '靈修禱告', Icon: HeartHandshake },
  { key: 'receipt', label: '快拍單據', Icon: Camera },
  { key: 'settle', label: '分帳結算', Icon: Scale },
  { key: 'tools', label: '資料工具', Icon: Wrench },
];

export default function BottomNav({ tab, setTab, pending }) {
  return (
    <nav className="fixed bottom-0 inset-x-0 z-30 bg-card/95 backdrop-blur border-t border-line safe-bottom" aria-label="主導覽">
      <div className="max-w-3xl mx-auto grid grid-cols-6">
        {TABS.map(({ key, label, Icon }) => {
          const on = tab === key;
          return (
            <button key={key} onClick={() => setTab(key)} data-testid={`nav-${key}`}
              className={`relative flex flex-col items-center gap-0.5 py-2.5 text-[12px] font-bold ${on ? 'text-accent' : 'text-muted'}`}
              aria-current={on ? 'page' : undefined}>
              <Icon size={24} strokeWidth={on ? 2.6 : 2} />
              {label}
              {key === 'receipt' && pending > 0 && (
                <span data-testid="queue-badge" className="absolute top-1 right-[18%] min-w-5 h-5 px-1 rounded-full bg-orange-500 text-white text-[11px] leading-5 font-black">{pending}</span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
