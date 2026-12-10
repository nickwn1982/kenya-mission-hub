// 《2027 肯亞公積金收支表》服務層：分帳結算頁的單一事實來源（SSOT）
// - 真實模式：登入者個人 Google Token 直接讀寫 Sheets v4，可否寫入依該試算表的 Drive canEdit
// - 展示模式：同結構的記憶體假資料（重新整理即還原）
// 護欄：不用 values.append（會跳過已預填 G 欄公式的列）；不寫 G7:G198、隊員繳費 E2:E7 與第 8 列合計
import { USE_MOCK, CONFIG } from './config.js';
import { google } from './google.js';
import { toSheetDate } from './dates.js';

export const FUND_TAB = '收支明細';
export const PAY_TAB = '隊員繳費追蹤';
export const LEDGER_START = 7;
export const LEDGER_END = 198;
export const MEMBER_FIRST = 2;
export const MEMBER_LAST = 7;
export const TEAM_SIZE = 6;

export const TYPES = ['收入', '支出'];
export const CATEGORIES = ['義賣盈餘', '隊員繳費', '奉獻贊助', '機票交通', '住宿餐飲', '衛教物資', '行政保險', '其他雜項'];
export const INCOME_CATEGORIES = ['義賣盈餘', '隊員繳費', '奉獻贊助', '其他雜項'];
export const STATUSES = ['已入帳', '待入帳', '待核對', '異常'];
export const PAY_STATUSES = ['已核對', '1月待收', '待核對', '款項未全', '免繳/已豁免'];

export const LEDGER_HEADER = ['日期', '收支類型', '分類', '項目摘要', '收入 (TWD)', '支出 (TWD)', '累計結餘 (TWD)', '經手人 / 末五碼', '憑證 / 收據連結', '對帳狀態'];
export const PAY_HEADER = ['隊員姓名', '團隊角色', '應繳金額 (TWD)', '已繳金額 (TWD)', '尚欠金額 (TWD)', '匯款日期', '帳號末五碼', '核對狀態'];

const RANGES = {
  kpi: `${FUND_TAB}!A2:I2`,
  header: `${FUND_TAB}!A6:J6`,
  ledger: `${FUND_TAB}!A${LEDGER_START}:J${LEDGER_END}`,
  pay: `${PAY_TAB}!A1:H8`,
};

export const sheetUrl = (id = CONFIG.sheets.fund.id) => (id ? `https://docs.google.com/spreadsheets/d/${id}/edit` : '');

/** 數字（容許 "$1,100"、"1,100"、空字串） */
export const money = (v) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const n = Number(String(v ?? '').replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
};
const str = (v) => (v === undefined || v === null ? '' : String(v).trim());
const blankNum = (v) => (str(v) === '' ? null : money(v));

/** 文字欄以 = + - @ 開頭時加 '，避免 USER_ENTERED 被當公式執行 */
export const safeText = (s) => {
  const t = str(s);
  return /^[=+\-@]/.test(t) ? `'${t}` : t;
};
/** 末五碼保留前導 0（USER_ENTERED 會把 04933 變成 4933） */
const safeDigits = (s) => {
  const t = str(s);
  return /^0\d*$/.test(t) ? `'${t}` : t;
};
/** YYYY-MM-DD 或 YYYY/MM/DD → YYYY/MM/DD */
const sheetDate = (s) => toSheetDate(str(s).replaceAll('/', '-'));
/** YYYY/MM/DD → YYYY-MM-DD（給 <input type=date>） */
export const inputDate = (s) => {
  const m = str(s).match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : '';
};

const sameHeader = (row = [], expected) => expected.every((h, i) => str(row[i]) === h);

export function parseKpi(row = []) {
  return { income: money(row[0]), expense: money(row[2]), balance: money(row[4]), richart: money(row[6]), diff: money(row[8]) };
}

/** 收支明細 A7:J198 → 有資料的列（保留實際列號） */
export function parseLedger(rows = [], start = LEDGER_START) {
  const out = [];
  rows.forEach((r = [], i) => {
    if (!r.slice(0, 6).some((v) => str(v) !== '')) return;
    out.push({
      row: start + i, date: str(r[0]), type: str(r[1]), category: str(r[2]), summary: str(r[3]),
      income: blankNum(r[4]), expense: blankNum(r[5]), running: blankNum(r[6]),
      handler: str(r[7]), link: str(r[8]), status: str(r[9]),
    });
  });
  return out;
}

/** 隊員繳費追蹤 A1:H8 → { members（Row 2–7）, total（Row 8） } */
export function parsePayments(rows = []) {
  const members = [];
  for (let r = MEMBER_FIRST; r <= MEMBER_LAST; r++) {
    const v = rows[r - 1] || [];
    if (!str(v[0])) continue;
    members.push({
      row: r, name: str(v[0]), role: str(v[1]), due: money(v[2]), paid: money(v[3]), owe: money(v[4]),
      date: str(v[5]), last5: str(v[6]), status: str(v[7]),
    });
  }
  const t = rows[7] || [];
  return { members, total: { due: money(t[2]), paid: money(t[3]), owe: money(t[4]) } };
}

/** 空白列判斷：A7:A198 中第一個空白；values.get 會截掉尾端空白，超出長度即為下一列 */
export function firstEmptyRow(colA = [], start = LEDGER_START) {
  const idx = colA.findIndex((r) => !r || str(r[0]) === '');
  return start + (idx === -1 ? colA.length : idx);
}

/** 新增收支的防呆檢查，回傳錯誤訊息（空字串＝通過） */
export function validateEntry(e) {
  if (!/^\d{4}[-/]\d{1,2}[-/]\d{1,2}$/.test(str(e.date))) return '請選擇日期';
  if (!TYPES.includes(e.type)) return '請選擇收入或支出';
  if (!CATEGORIES.includes(e.category)) return '請選擇分類';
  if (!str(e.summary)) return '請填寫項目摘要';
  const amt = Number(e.amount);
  if (!Number.isFinite(amt) || amt <= 0) return '金額需大於 0';
  if (amt > 10_000_000) return '金額過大，請確認是否多打了 0';
  if (str(e.link) && !/^https?:\/\//i.test(str(e.link))) return '憑證連結需以 http(s):// 開頭';
  if (e.status && !STATUSES.includes(e.status)) return '對帳狀態不在清單內';
  return '';
}

/** 新增收支：只寫 A:F 與 H:J 兩段，刻意跳過 G（累計結餘公式） */
export function buildLedgerWrite(e, row) {
  const amt = Math.round(Number(e.amount) * 100) / 100;
  return [
    { range: `${FUND_TAB}!A${row}:F${row}`, values: [[sheetDate(e.date), e.type, e.category, safeText(e.summary), e.type === '收入' ? amt : '', e.type === '支出' ? amt : '']] },
    { range: `${FUND_TAB}!H${row}:J${row}`, values: [[safeText(e.handler), str(e.link), e.status || '待核對']] },
  ];
}

/** 隊員繳費：C:D 與 F:H 兩段，跳過 E（尚欠＝公式）；只允許 Row 2–7 */
export function buildPaymentWrite(row, p) {
  if (!Number.isInteger(row) || row < MEMBER_FIRST || row > MEMBER_LAST) throw new Error('隊員列號不正確');
  if (p.status && !PAY_STATUSES.includes(p.status)) throw new Error('核對狀態不在清單內');
  if (str(p.last5) && !/^\d{5}$/.test(str(p.last5))) throw new Error('帳號末五碼需為 5 位數字');
  for (const k of ['due', 'paid']) if (!Number.isFinite(Number(p[k])) || Number(p[k]) < 0) throw new Error('金額需為 0 以上的數字');
  return [
    { range: `${PAY_TAB}!C${row}:D${row}`, values: [[Number(p.due), Number(p.paid)]] },
    { range: `${PAY_TAB}!F${row}:H${row}`, values: [[str(p.date) ? sheetDate(p.date) : '', safeDigits(p.last5), p.status || '']] },
  ];
}

export function buildRichartWrite(v) {
  const n = Number(v);
  if (str(v) === '' || !Number.isFinite(n) || n < 0) throw new Error('請輸入 0 以上的金額');
  return [{ range: `${FUND_TAB}!G2`, values: [[Math.round(n * 100) / 100]] }];
}

/** 公積金結餘 ÷ 人數（四捨五入到元，並回傳尾差） */
export function perPerson(balance, n = TEAM_SIZE) {
  const each = n > 0 ? Math.round(money(balance) / n) : 0;
  return { each, remainder: money(balance) - each * n };
}

export function filterLedger(rows, { type = '', category = '', status = '', q = '' } = {}) {
  const kw = str(q).toLowerCase();
  return rows.filter((r) => (!type || r.type === type) && (!category || r.category === category) && (!status || r.status === status)
    && (!kw || `${r.summary} ${r.handler} ${r.date}`.toLowerCase().includes(kw)));
}

/** 寫入前確認目標列 G 欄仍是累計結餘公式；沒有就停止，避免結餘斷掉 */
export function isRunningFormula(f) {
  return /^=.*SUM\(\$E\$7/i.test(str(f));
}

// ---------------- 展示模式（假資料，結構同正式表；末五碼為虛構） ----------------
const MOCK_MEMBERS = [
  ['劉乃一', '隊長 / 敬拜 / 衛教'], ['翁玲芝', '副隊長 / 總務宿食'], ['李玉雯', '財務'],
  ['温國政', '出納 / 影音 / 敬拜'], ['吳雨儂', '文書 / 靈修 / 司琴'], ['羅紫琳', '學姊顧問'],
];
function mockInitial() {
  const ledger = [
    ['2026/12/08', '收入', '隊員繳費', '劉乃一－材料公積金', 500, '', '劉乃一/00001', '', '已入帳'],
    ['2026/12/08', '收入', '隊員繳費', '翁玲芝－材料公積金', 500, '', '翁玲芝/00002', '', '已入帳'],
    ['2026/12/08', '收入', '隊員繳費', '李玉雯－材料公積金', 500, '', '李玉雯/00003', '', '已入帳'],
    ['2026/12/08', '收入', '隊員繳費', '温國政－材料公積金', 500, '', '温國政/00004', '', '已入帳'],
    ['2026/12/08', '收入', '隊員繳費', '吳雨儂－材料公積金', 500, '', '吳雨儂/00005', '', '已入帳'],
    ['2026/12/08', '收入', '隊員繳費', '羅紫琳－材料公積金', 500, '', '羅紫琳/00006', '', '待核對'],
    ['2026/12/16', '收入', '義賣盈餘', '感恩餐會表演獎勵', 1100, '', '吳雨儂/00005', '', '已入帳'],
    ['2026/12/09', '支出', '衛教物資', 'VBS 衛教包材料', '', 820, '温國政/00004', '', '待核對'],
  ];
  return {
    richart: 3200,
    ledger, // 不含 G 欄（由 mockCompute 模擬公式）
    pay: MOCK_MEMBERS.map(([name, role], i) => [name, role, 500, i === 5 ? 0 : 500, '2026/12/08', `0000${i + 1}`, i === 5 ? '1月待收' : '已核對']),
  };
}
let mock = null;
const mockState = () => (mock ||= mockInitial());

function mockSnapshot() {
  const s = mockState();
  let run = 0; let inc = 0; let exp = 0;
  const rows = s.ledger.map((r) => {
    inc += money(r[4]); exp += money(r[5]); run = inc - exp;
    return [r[0], r[1], r[2], r[3], r[4], r[5], (str(r[4]) || str(r[5])) ? run : '', r[6], r[7], r[8]];
  });
  const payRows = [PAY_HEADER, ...s.pay.map((p) => [p[0], p[1], p[2], p[3], p[2] - p[3], p[4], p[5], p[6]])];
  const tot = s.pay.reduce((a, p) => [a[0] + p[2], a[1] + p[3]], [0, 0]);
  payRows.push(['合計', '', tot[0], tot[1], tot[0] - tot[1]]);
  return {
    kpi: parseKpi([inc, '', exp, '', inc - exp, '', s.richart, '', inc - exp - s.richart]),
    ledger: parseLedger(rows),
    ...parsePayments(payRows),
  };
}

const mockReadonly = () => { try { return localStorage.getItem('kmh.fund.mockReadonly') === '1'; } catch { return false; } };

// ---------------- 對外介面 ----------------
const CACHE_KEY = 'kmh.fund.cache';
export function cachedFund() {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null'); } catch { return null; }
}

function sheetId() {
  const id = CONFIG.sheets.fund.id;
  if (!id) throw new Error('尚未設定公積金收支表（VITE_SHEET_FUND_ID）');
  return id;
}

/** 讀取 KPI、收支明細與隊員繳費；回傳 { kpi, ledger, members, total, canEdit, headerOk } */
export async function loadFund() {
  if (USE_MOCK) return { ...mockSnapshot(), canEdit: !mockReadonly(), headerOk: true, loadedAt: Date.now() };
  const id = sheetId();
  const [vals, meta] = await Promise.all([
    google.sheetBatchGet(id, [RANGES.kpi, RANGES.header, RANGES.ledger, RANGES.pay], { valueRenderOption: 'UNFORMATTED_VALUE', dateTimeRenderOption: 'FORMATTED_STRING' }),
    google.getFile(id, 'capabilities(canEdit)').catch(() => ({ capabilities: { canEdit: false } })),
  ]);
  const [kpiRows, headerRows, ledgerRows, payRows] = vals;
  const headerOk = sameHeader(headerRows[0], LEDGER_HEADER) && sameHeader(payRows[0], PAY_HEADER);
  const data = {
    kpi: parseKpi(kpiRows[0]), ledger: parseLedger(ledgerRows), ...parsePayments(payRows),
    // 欄位被改動時一律停用寫入，避免寫錯欄
    canEdit: !!meta.capabilities?.canEdit && headerOk, headerOk, loadedAt: Date.now(),
  };
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ ...data, canEdit: false })); } catch { /* ignore */ }
  return data;
}

function assertWritable(canEdit) {
  if (!canEdit) throw new Error('你的帳號對公積金收支表只有檢視權限，無法寫入');
  if (!USE_MOCK && !navigator.onLine) throw new Error('離線中無法寫入，連網後再試');
}

/** 新增一筆收支到第一個空白列；回傳寫入的列號 */
export async function addFundEntry(entry, { canEdit }) {
  assertWritable(canEdit);
  const err = validateEntry(entry);
  if (err) throw new Error(err);
  if (USE_MOCK) {
    const s = mockState();
    if (s.ledger.length >= LEDGER_END - LEDGER_START + 1) throw new Error('收支明細已滿（第 198 列）');
    const amt = Number(entry.amount);
    s.ledger.push([sheetDate(entry.date), entry.type, entry.category, str(entry.summary), entry.type === '收入' ? amt : '', entry.type === '支出' ? amt : '', str(entry.handler), str(entry.link), entry.status || '待核對']);
    return LEDGER_START + s.ledger.length - 1;
  }
  const id = sheetId();
  const [colA, gCol] = await google.sheetBatchGet(id, [`${FUND_TAB}!A${LEDGER_START}:A${LEDGER_END}`, `${FUND_TAB}!G${LEDGER_START}:G${LEDGER_END}`], { valueRenderOption: 'FORMULA' });
  const row = firstEmptyRow(colA);
  if (row > LEDGER_END) throw new Error(`收支明細已滿（第 ${LEDGER_END} 列），請聯絡財務擴充`);
  if (!isRunningFormula(gCol[row - LEDGER_START]?.[0])) {
    throw new Error(`第 ${row} 列的 G 欄沒有累計結餘公式。請財務先在試算表把 G 欄公式往下拖曳，再新增（本次未寫入）`);
  }
  await google.batchUpdate(id, buildLedgerWrite(entry, row));
  return row;
}

export async function updateRichart(value, { canEdit }) {
  assertWritable(canEdit);
  const data = buildRichartWrite(value);
  if (USE_MOCK) { mockState().richart = Number(value); return; }
  await google.batchUpdate(sheetId(), data);
}

export async function updatePayment(row, patch, { canEdit }) {
  assertWritable(canEdit);
  const data = buildPaymentWrite(row, patch);
  if (USE_MOCK) {
    const p = mockState().pay[row - MEMBER_FIRST];
    if (!p) throw new Error('找不到這位隊員');
    Object.assign(p, { 2: Number(patch.due), 3: Number(patch.paid), 4: str(patch.date) ? sheetDate(patch.date) : '', 5: str(patch.last5), 6: patch.status || '' });
    return;
  }
  await google.batchUpdate(sheetId(), data);
}

/** 一鍵複製到 LINE 群組的公積金摘要 */
export function buildFundText(d, fmt, now = new Date()) {
  const { each } = perPerson(d.kpi.balance, d.members.length || TEAM_SIZE);
  const lines = [
    `【2027 肯亞公積金】截至 ${now.getMonth() + 1}/${now.getDate()}`,
    `總收入 ${fmt(d.kpi.income)}／總支出 ${fmt(d.kpi.expense)}／帳面結餘 ${fmt(d.kpi.balance)}`,
    `萬用罐實際餘額 ${fmt(d.kpi.richart)}（對帳差額 ${fmt(d.kpi.diff)}）`,
    `結餘 ÷ ${d.members.length || TEAM_SIZE} 人 ≈ 每人 ${fmt(each)}`,
  ];
  const notDone = d.members.filter((m) => m.status && m.status !== '已核對' && m.status !== '免繳/已豁免');
  if (notDone.length) lines.push(`繳費待處理：${notDone.map((m) => `${m.name}（${m.status}）`).join('、')}`);
  return lines.join('\n');
}

/** 測試用：重設展示資料 */
export function _resetMock() { mock = null; }
