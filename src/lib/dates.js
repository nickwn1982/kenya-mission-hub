// 統一以本機日期處理（台灣/肯亞皆以裝置時區顯示）
export const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const ymdCompact = (d = new Date()) => ymd(d).replaceAll('-', '');
export const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const daysBetween = (a, b) => Math.round((parseYmd(ymd(b)) - parseYmd(ymd(a))) / 86400000);
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const fmtMD = (s) => { const d = parseYmd(s); return `${d.getMonth() + 1}/${d.getDate()}（${'日一二三四五六'[d.getDay()]}）`; };
export const toSheetDate = (s) => s.replaceAll('-', '/');

/** 依日期判斷：出發日（含）起為肯亞現地模式 */
export function autoMode(today = new Date(), departure = '2027-01-15') {
  return ymd(today) >= departure ? 'field' : 'prep';
}
/** 單據預設資料夾：1/15 前 5-2，1/15 起 5-3 */
export function defaultReceiptTarget(today = new Date(), departure = '2027-01-15') {
  return ymd(today) >= departure ? 'local' : 'pre';
}
