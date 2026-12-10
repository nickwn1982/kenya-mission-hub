// 分帳結算純函式測試：分類、排序、金額格式、LINE 文字
import assert from 'node:assert/strict';
import { classify, fmtTWD, sortSettlement, totals, buildSettlementText, DEMO_SETTLEMENT, DEMO_POOL } from '../src/lib/settlement.js';

assert.equal(classify(2550), 'refund');
assert.equal(classify(-1800), 'owe');
assert.equal(classify(0.6), 'settled');
assert.equal(classify(-0.99), 'settled');
assert.equal(classify('123.45'), 'refund'); // PostgREST numeric 可能是字串
assert.equal(classify(null), 'settled');

assert.equal(fmtTWD(1234.5), 'NT$1,235');
assert.equal(fmtTWD(-4350), '-NT$4,350');
assert.equal(fmtTWD(3600, { sign: true }), '+NT$3,600');
assert.equal(fmtTWD(0, { sign: true }), 'NT$0');

const sorted = sortSettlement([...DEMO_SETTLEMENT, { member_id: 'x', display_name: '停用者', is_active: false, net_balance_twd: -9999 }]);
assert.deepEqual(sorted.map((r) => r.display_name), ['吳雨儂', '翁玲芝', '温國政', '劉乃一', '李玉雯', '羅紫琳', '停用者']);

assert.deepEqual(totals(DEMO_SETTLEMENT), { refund: 6150, owe: 6150 });
// 示範資料自洽：淨額總和＝公費剩餘
assert.equal(DEMO_SETTLEMENT.reduce((s, r) => s + r.net_balance_twd, 0), DEMO_POOL.pool_balance_twd);

const text = buildSettlementText(DEMO_SETTLEMENT, DEMO_POOL, new Date(2026, 11, 10));
assert.match(text, /截至 12\/10（含待核銷 2 筆/);
assert.match(text, /需補繳：吳雨儂 NT\$4,350、翁玲芝 NT\$1,800/);
assert.match(text, /應退款：温國政 NT\$3,600、劉乃一 NT\$2,550/);
assert.match(text, /已結清：李玉雯、羅紫琳/);
assert.doesNotMatch(buildSettlementText(DEMO_SETTLEMENT, { ...DEMO_POOL, pending_count: 0 }), /待核銷/);
console.log('settlement tests passed');
