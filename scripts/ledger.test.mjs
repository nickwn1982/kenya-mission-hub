// 收支表寫入規則測試：不可寫入 ARRAYFORMULA 欄（A、J），寫到第一個空白列
import { build } from 'esbuild';
import assert from 'node:assert/strict';
const out = await build({
  stdin: { contents: "export { buildSheetRow } from './src/lib/offline.js'; export { google } from './src/lib/google.js';", resolveDir: process.cwd(), loader: 'js' },
  bundle: true, write: false, format: 'esm', platform: 'neutral', external: ['idb'],
  define: { 'import.meta.env': JSON.stringify({ VITE_USE_MOCK: 'false', VITE_GOOGLE_CLIENT_ID: 'x' }) },
});
const url = 'data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text.replace(/^import .*from "idb";$/m, 'const openDB = () => new Promise(() => {});')).toString('base64');
const { buildSheetRow, google } = await import(url);
const rec = { ledger: 'expense', target: 'pre', date: '2026-11-13', item: '嘉義肉飯', currency: 'TWD', amount: 175, rate: '', handler: '温國政', payMethod: '現金' };
const e = buildSheetRow(rec, 'L').cells(8);
assert.deepEqual(e.map((c) => c.range), ['收支明細!B8:I8', '收支明細!K8:Q8']);
assert.ok(!e.some((c) => /![AJ]/.test(c.range)), '不得寫入 A/J 欄');
assert.equal(e[0].values[0][0], '2026/11/13');
const f = buildSheetRow({ ...rec, ledger: 'fund' }, 'L').cells(10);
assert.equal(f[1].values[0][0], '=IF(AND(E10="",F10=""),"",SUM($E$7:E10)-SUM($F$7:F10))');
google.sheetValues = async () => [['a'], ['b'], [], ['c']];
assert.equal(await google.firstEmptyRow('id', 'X!B2:B', 2), 4);
google.sheetValues = async () => [['a'], ['b']];
assert.equal(await google.firstEmptyRow('id', 'X!B2:B', 2), 4);
console.log('ledger tests passed');
