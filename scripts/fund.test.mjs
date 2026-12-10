// 公積金收支表（分帳結算 SSOT）測試：解析、寫入範圍護欄、首個空白列、權限、G 欄公式檢查
import { build } from 'esbuild';
import assert from 'node:assert/strict';

async function load(env) {
  const out = await build({
    stdin: { contents: "export * from './src/lib/fund.js'; export { google } from './src/lib/google.js';", resolveDir: process.cwd(), loader: 'js' },
    bundle: true, write: false, format: 'esm', platform: 'neutral',
    define: { 'import.meta.env': JSON.stringify(env) },
  });
  return import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64') + `#${Math.random()}`);
}
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });

const F = await load({ VITE_USE_MOCK: 'false', VITE_GOOGLE_CLIENT_ID: 'x', VITE_SHEET_FUND_ID: 'SHEET' });

// ---- 純函式 ----
assert.deepEqual(F.parseKpi([3600, '', 820, '', 2780, '', 2700, '', 80]), { income: 3600, expense: 820, balance: 2780, richart: 2700, diff: 80 });
assert.equal(F.money('$1,100'), 1100);
const led = F.parseLedger([
  ['2026/12/16', '收入', '義賣盈餘', 'A', 1100, '', 1100, '吳/1', '', '已入帳'],
  ['', '', '', '', '', '', ''],
  ['2026/12/09', '支出', '衛教物資', 'B', '', 820, 280, '温/2', 'https://x', '待核對'],
]);
assert.deepEqual(led.map((r) => r.row), [7, 9]);
assert.equal(led[1].expense, 820); assert.equal(led[1].income, null); assert.equal(led[1].running, 280);

const pay = F.parsePayments([F.PAY_HEADER, ...Array.from({ length: 6 }, (_, i) => [`M${i}`, 'r', 500, i ? 500 : 0, i ? 0 : 500, '2026/12/08', 12345, '已核對']), ['合計', '', 3000, 2500, 500]]);
assert.equal(pay.members.length, 6); assert.deepEqual(pay.members.map((m) => m.row), [2, 3, 4, 5, 6, 7]);
assert.deepEqual(pay.total, { due: 3000, paid: 2500, owe: 500 });

assert.equal(F.firstEmptyRow([['a'], ['b'], [], ['c']]), 9);
assert.equal(F.firstEmptyRow([['a'], ['b']]), 9);
assert.equal(F.firstEmptyRow([]), 7);

assert.deepEqual(F.perPerson(3600), { each: 600, remainder: 0 });
assert.deepEqual(F.perPerson(1000, 6), { each: 167, remainder: -2 });

const entry = { date: '2026-12-20', type: '支出', category: '機票交通', summary: '=HYPERLINK("x")', amount: '1250', handler: '温國政/14933', link: '', status: '' };
assert.equal(F.validateEntry(entry), '');
assert.match(F.validateEntry({ ...entry, category: '材料採購' }), /分類/);
assert.match(F.validateEntry({ ...entry, amount: '0' }), /大於 0/);
assert.match(F.validateEntry({ ...entry, link: 'javascript:alert(1)' }), /http/);
const w = F.buildLedgerWrite(entry, 13);
assert.deepEqual(w.map((c) => c.range), ['收支明細!A13:F13', '收支明細!H13:J13'], '只寫 A:F 與 H:J，跳過 G');
assert.deepEqual(w[0].values[0], ['2026/12/20', '支出', '機票交通', `'=HYPERLINK("x")`, '', 1250]);
assert.deepEqual(w[1].values[0], ['温國政/14933', '', '待核對']);
assert.deepEqual(F.buildLedgerWrite({ ...entry, type: '收入', category: '奉獻贊助' }, 13)[0].values[0].slice(4), [1250, '']);

const pw = F.buildPaymentWrite(3, { due: 500, paid: 300, date: '2026-12-08', last5: '04933', status: '款項未全' });
assert.deepEqual(pw.map((c) => c.range), ['隊員繳費追蹤!C3:D3', '隊員繳費追蹤!F3:H3'], '跳過 E 欄公式');
assert.deepEqual(pw[1].values[0], ['2026/12/08', "'04933", '款項未全']);
assert.throws(() => F.buildPaymentWrite(8, { due: 0, paid: 0 }), /列號/, '第 8 列合計不可寫');
assert.throws(() => F.buildPaymentWrite(1, { due: 0, paid: 0 }), /列號/);
assert.throws(() => F.buildPaymentWrite(2, { due: 0, paid: 0, status: '亂填' }), /核對狀態/);
assert.throws(() => F.buildPaymentWrite(2, { due: 0, paid: 0, last5: '123' }), /末五碼/);
assert.deepEqual(F.buildRichartWrite('3600'), [{ range: '收支明細!G2', values: [[3600]] }]);
assert.throws(() => F.buildRichartWrite(''), /金額/);
assert.throws(() => F.buildRichartWrite('-1'), /金額/);

assert.equal(F.filterLedger(led, { type: '支出' }).length, 1);
assert.equal(F.filterLedger(led, { q: '吳' }).length, 1);
assert.equal(F.filterLedger(led, { status: '異常' }).length, 0);
assert.ok(F.isRunningFormula('=IF(AND(E13="",F13=""),"",SUM($E$7:E13)-SUM($F$7:F13))'));
assert.ok(!F.isRunningFormula(''));

// ---- 真實模式流程（假 Google API）----
const G = F.google;
const calls = [];
G.batchUpdate = async (id, data) => { calls.push({ id, data }); return {}; };
G.appendRow = async () => { throw new Error('禁止使用 values.append'); };
const gFormula = (n) => [`=IF(AND(E${n}="",F${n}=""),"",SUM($E$7:E${n})-SUM($F$7:F${n}))`];
G.sheetBatchGet = async (id, ranges, opts) => {
  if (opts.valueRenderOption === 'FORMULA') return [[[46372], [46364], [46364]], Array.from({ length: 42 }, (_, i) => gFormula(7 + i))];
  return [[[3600, '', 0, '', 3600, '', 3600, '', 0]], [F.LEDGER_HEADER], [['2026/12/16', '收入', '義賣盈餘', 'A', 1100, '', 1100]], [F.PAY_HEADER, ['M', 'r', 500, 500, 0, '', '', '已核對']]];
};
G.getFile = async () => ({ capabilities: { canEdit: false } });
let d = await F.loadFund();
assert.equal(d.canEdit, false, '唯讀帳號 canEdit=false');
assert.equal(d.headerOk, true);
await assert.rejects(F.addFundEntry(entry, { canEdit: d.canEdit }), /檢視權限/);
await assert.rejects(F.updateRichart(100, { canEdit: d.canEdit }), /檢視權限/);
await assert.rejects(F.updatePayment(2, { due: 1, paid: 1 }, { canEdit: d.canEdit }), /檢視權限/);
assert.equal(calls.length, 0, '唯讀帳號不可觸發任何寫入');
assert.equal(JSON.parse(store.get('kmh.fund.cache')).kpi.income, 3600, '離線快取');

G.getFile = async () => ({ capabilities: { canEdit: true } });
d = await F.loadFund();
assert.equal(d.canEdit, true);
assert.equal(await F.addFundEntry(entry, { canEdit: true }), 10, '寫到第一個空白列');
assert.deepEqual(calls[0].data.map((c) => c.range), ['收支明細!A10:F10', '收支明細!H10:J10']);

// G 欄公式只預填到某列：超過就拒寫
G.sheetBatchGet = async () => [Array.from({ length: 42 }, () => [1]), Array.from({ length: 42 }, (_, i) => gFormula(7 + i))];
await assert.rejects(F.addFundEntry(entry, { canEdit: true }), /第 49 列的 G 欄沒有累計結餘公式/);
G.sheetBatchGet = async () => [Array.from({ length: 192 }, () => [1]), []];
await assert.rejects(F.addFundEntry(entry, { canEdit: true }), /已滿/);
assert.equal(calls.length, 1);

// 表頭被改 → 停用寫入
G.sheetBatchGet = async () => [[[]], [['日期', '類型']], [], [F.PAY_HEADER]];
d = await F.loadFund();
assert.equal(d.canEdit, false); assert.equal(d.headerOk, false);

// ---- 展示模式 ----
const M = await load({ VITE_USE_MOCK: 'true' });
let m = await M.loadFund();
assert.equal(m.members.length, 6); assert.equal(m.canEdit, true);
assert.equal(m.kpi.balance, m.kpi.income - m.kpi.expense);
assert.equal(m.kpi.diff, m.kpi.balance - m.kpi.richart);
const before = m.ledger.length;
await M.addFundEntry({ ...entry, summary: '機票訂金' }, { canEdit: true });
m = await M.loadFund();
assert.equal(m.ledger.length, before + 1);
assert.equal(m.ledger.at(-1).running, m.kpi.balance, '累計結餘＝帳面結餘');
await M.updateRichart(m.kpi.balance, { canEdit: true });
assert.equal((await M.loadFund()).kpi.diff, 0);
await M.updatePayment(7, { due: 500, paid: 500, date: '2026-12-20', last5: '00006', status: '已核對' }, { canEdit: true });
m = await M.loadFund();
assert.equal(m.members[5].status, '已核對'); assert.equal(m.total.owe, 0);
store.set('kmh.fund.mockReadonly', '1');
assert.equal((await M.loadFund()).canEdit, false);
assert.match(M.buildFundText(m, (v) => `NT$${v}`, new Date(2026, 11, 10)), /截至 12\/10[\s\S]*÷ 6 人/);
console.log('fund tests passed');
