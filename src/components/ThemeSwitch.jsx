import { Sun, Flame, Moon } from 'lucide-react';

export const THEMES = [
  { key: 'warm', label: '標準暖色', Icon: Flame },
  { key: 'sun', label: '戶外強光', Icon: Sun },
  { key: 'oled', label: '省電純黑', Icon: Moon },
];

export default function ThemeSwitch({ theme, setTheme, compact = false }) {
  if (compact) {
    const i = THEMES.findIndex((t) => t.key === theme);
    const cur = THEMES[i] || THEMES[0];
    const next = THEMES[(i + 1) % THEMES.length];
    return (
      <button data-testid="theme-cycle" onClick={() => setTheme(next.key)} className="p-2 text-ink" aria-label={`主題：${cur.label}，點擊切換為${next.label}`}>
        <cur.Icon size={20} />
      </button>
    );
  }
  return (
    <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="顯示主題">
      {THEMES.map(({ key, label, Icon }) => (
        <button key={key} role="radio" aria-checked={theme === key} data-testid={`theme-${key}`} onClick={() => setTheme(key)}
          className={`btn !py-2 text-sm border ${theme === key ? 'bg-accent text-accentInk border-accent' : 'bg-card border-line text-ink'}`}>
          <Icon size={16} />{label}
        </button>
      ))}
    </div>
  );
}
