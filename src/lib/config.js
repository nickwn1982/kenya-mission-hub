const env = import.meta.env;
const list = (s) => (s || '').split(',').map((x) => x.trim()).filter(Boolean);

export const USE_MOCK = env.VITE_USE_MOCK !== 'false' || !env.VITE_GOOGLE_CLIENT_ID;

export const CONFIG = {
  clientId: env.VITE_GOOGLE_CLIENT_ID || '',
  aiProxyUrl: (env.VITE_AI_PROXY_URL || '').replace(/\/$/, ''),
  // AI 端點：預設走同網域 Netlify Functions；若仍設定 VITE_AI_PROXY_URL（GitHub Pages + Cloudflare Worker）則沿用舊 Worker
  ai: (() => {
    const worker = (env.VITE_AI_PROXY_URL || '').replace(/\/$/, '');
    if (worker) return { enabled: true, backend: 'worker', search: `${worker}/api/nl-search`, ocr: `${worker}/api/ocr-receipt` };
    const enabled = env.VITE_AI_NETLIFY !== 'false';
    return { enabled, backend: 'netlify', search: '/.netlify/functions/gemini-search', ocr: '/.netlify/functions/ocr-receipt' };
  })(),
  folders: {
    root: env.VITE_FOLDER_ROOT,
    lesson: env.VITE_FOLDER_LESSON,
    drama: env.VITE_FOLDER_DRAMA,
    admin: env.VITE_FOLDER_ADMIN,
    meeting: env.VITE_FOLDER_MEETING,
    finance: env.VITE_FOLDER_FINANCE,
    receiptPre: env.VITE_FOLDER_RECEIPT_PRE,
    receiptLocal: env.VITE_FOLDER_RECEIPT_LOCAL,
    worship: env.VITE_FOLDER_WORSHIP,
  },
  sheets: {
    expense: { id: env.VITE_SHEET_EXPENSE_ID, tab: '收支明細', label: '2027肯亞短宣隊_收支登記表' },
    fund: { id: env.VITE_SHEET_FUND_ID, tab: '收支明細', label: '2027 肯亞公積金收支表' },
  },
  // 格式：姓名 或 姓名|Gmail（逗號分隔），有 Gmail 時以登入帳號對應經手人
  // 經手人姓名統一「温」（正式環境名單曾寫成「溫」，顯示／檔名／收支表都以此為準）
  team: list(env.VITE_TEAM_LIST || env.VITE_TEAM_MEMBERS).map((t) => { const [name, email = ''] = t.split('|').map((x) => x.trim()); return { name: name.replace(/溫/g, '温'), email: email.toLowerCase() }; }),
  // 12/16 決議不再線上開會：主會議與 RPG Meet 連結皆不保留
  meet: [],
  rates: { TWD: 1, KES: Number(env.VITE_RATE_KES || 0.25), USD: Number(env.VITE_RATE_USD || 32) },
};

// 行程（日期為台灣/肯亞當地日期；細節待隊長確認後更新）
export const TRIP = {
  departure: '2027-01-15',
  returnDate: '2027-01-23',
  rehearsals: [
    { date: '2026-12-27', title: '實體練習' },
    { date: '2027-01-05', title: '實體練習' },
    { date: '2027-01-06', title: '課前演練' },
    { date: '2027-01-10', title: '出發前實體演練' },
  ],
  itinerary: [
    { date: '2027-01-15', title: '台灣出發', note: '機場集合（時間依機票）' },
    { date: '2027-01-16', title: '抵達奈洛比', note: '入境、換匯、休息調整時差' },
    { date: '2027-01-17', title: '主日／華人教會見證分享', note: '02_其他核心事工' },
    { date: '2027-01-18', title: '馬賽兒童品格營 Day 1', note: '無電無網｜請先同步離線包', offline: true },
    { date: '2027-01-19', title: '馬賽兒童品格營 Day 2', note: '無電無網｜婦女縫紉教學', offline: true },
    { date: '2027-01-20', title: '馬賽兒童品格營 Day 3', note: '無電無網｜結業與分享', offline: true },
    { date: '2027-01-21', title: '返回奈洛比', note: '補傳離線單據、整理照片' },
    { date: '2027-01-22', title: '彙整與返程', note: '司庫結帳、行李整理' },
    { date: '2027-01-23', title: '返抵台灣', note: '' },
  ],
};

/** 姓名正規化：Google 帳號常用「溫」，表單用「温」；去空白 */
export const normName = (s = '') => s.replace(/溫/g, '温').replace(/\s+/g, '');
/** 依登入者對應經手人：Gmail 相符 > 姓名相符 > null */
export function matchMember(user) {
  if (!user) return null;
  const email = (user.email || '').toLowerCase();
  const byEmail = CONFIG.team.find((m) => m.email && m.email === email);
  if (byEmail) return byEmail.name;
  const n = normName(user.name || '');
  const byName = CONFIG.team.find((m) => n && (n.includes(normName(m.name)) || normName(m.name).includes(n)));
  return byName ? byName.name : null;
}

export const OFFLINE_LIMIT_BYTES = 50 * 1024 * 1024;
export const OFFLINE_SINGLE_FILE_LIMIT = 8 * 1024 * 1024;
