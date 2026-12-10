// Supabase migration 測試：用 PGlite（WASM Postgres）模擬 auth.jwt()、anon/authenticated 角色

import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const sqlPath = process.argv[2] || new URL('../supabase/migrations/001_kenya_vbs_finance.sql', import.meta.url);
const db = new PGlite();
const migration = fs.readFileSync(sqlPath, 'utf8').replace(/create extension if not exists pgcrypto;/, '');

await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create function auth.jwt() returns jsonb language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.jwt() to anon, authenticated;
  grant usage on schema public to anon, authenticated;
`);
await db.exec(migration);
// 重複執行應該成功
await db.exec(migration);

await db.exec(`
  insert into public.team_members (email, display_name, role, created_at) values
   ('a@x.com','劉乃一','member', now() - interval '6 min'),
   ('b@x.com','翁玲芝','member', now() - interval '5 min'),
   ('c@x.com','李玉雯','finance', now() - interval '4 min'),
   ('d@x.com','温國政','treasurer', now() - interval '3 min'),
   ('e@x.com','吳雨儂 Sylvia','member', now() - interval '2 min'),
   ('f@x.com','羅紫琳','member', now() - interval '1 min');
`);
const ids = Object.fromEntries((await db.query(`select email, id from team_members`)).rows.map((r) => [r.email[0], r.id]));

async function as(email, fn) {
  await db.exec(`reset role; select set_config('request.jwt.claims', '${JSON.stringify(email ? { email } : {})}', false); set role authenticated;`);
  try { return await fn(); } finally { await db.exec('reset role'); }
}
const q1 = async (sql, params) => (await db.query(sql, params)).rows;
const rejects = async (p, re) => { let err; try { await p; } catch (e) { err = e; } assert.ok(err, `expected error ${re}`); if (re) assert.match(err.message, re); return err; };

const rpc = (args) => {
  const keys = Object.keys(args);
  return q1(`select public.create_expense_with_splits(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`, Object.values(args)).then((r) => r[0].r);
};

// 1) 非白名單拒絕
await as('stranger@x.com', async () => {
  assert.equal((await q1('select * from team_members')).length, 0);
  await rejects(rpc({ p_client_tx_id: crypto.randomUUID(), p_description: 'x', p_currency: 'TWD', p_amount: 10, p_funding_source: 'pool' }), /not_team_member/);
  await rejects(q1(`insert into exchange_rates values ('USD', 30, '', now())`), /row-level security|duplicate/);
});
// 匿名
await db.exec(`reset role; set role anon;`);
await rejects(q1('select * from expenses'), /permission denied/);
await db.exec('reset role');

// 2) 一般團員均攤 1000 KES / 6 人 → 尾差給代墊人
const tx1 = crypto.randomUUID();
const r1 = await as('a@x.com', () => rpc({ p_client_tx_id: tx1, p_description: '馬賽午餐', p_currency: 'KES', p_amount: 1000, p_funding_source: 'personal', p_fx_rate_to_twd: 0.2512, p_receipt_folder: '5-3', p_drive_file_id: 'f1', p_drive_url: 'https://drive/f1' }));
assert.equal(r1.already_existed, false);
const sp1 = await q1(`select member_id, share_amount::text, share_twd::text from expense_splits where expense_id = $1`, [r1.expense_id]);
assert.equal(sp1.length, 6);
const payerShare = sp1.find((s) => s.member_id === ids.a);
assert.equal(payerShare.share_amount, '166.70');
assert.equal(sp1.filter((s) => s.share_amount === '166.66').length, 5);
const exp1 = (await q1(`select twd_amount::text, paid_by_member_id, created_by, status from expenses where id=$1`, [r1.expense_id]))[0];
assert.equal(exp1.twd_amount, '251.20');
assert.equal(exp1.paid_by_member_id, ids.a);
const twdSum = (await q1(`select sum(share_twd)::text s from expense_splits where expense_id=$1`, [r1.expense_id]))[0].s;
assert.equal(twdSum, '251.20');

// 3) 冪等重送
const r1b = await as('a@x.com', () => rpc({ p_client_tx_id: tx1, p_description: '馬賽午餐', p_currency: 'KES', p_amount: 1000, p_funding_source: 'personal' }));
assert.deepEqual(r1b, { expense_id: r1.expense_id, already_existed: true });
assert.equal((await q1(`select count(*)::int n from expenses`))[0].n, 1);

// 4) 自訂分攤總和不符 → 拒絕且不留下任何資料（原子性）
await as('b@x.com', async () => {
  await rejects(rpc({ p_client_tx_id: crypto.randomUUID(), p_description: '計程車', p_currency: 'TWD', p_amount: 300, p_funding_source: 'personal', p_split_mode: 'custom', p_custom_splits: JSON.stringify([{ member_id: ids.a, share_amount: 100 }, { member_id: ids.b, share_amount: 150 }]) }), /split_sum_mismatch/);
});
assert.equal((await q1(`select count(*)::int n from expenses`))[0].n, 1);

// 5) 自訂分攤成功；USD
const r2 = await as('b@x.com', () => rpc({ p_client_tx_id: crypto.randomUUID(), p_description: '簽證', p_currency: 'USD', p_amount: 100, p_fx_rate_to_twd: 32.33, p_funding_source: 'personal', p_split_mode: 'custom', p_custom_splits: JSON.stringify([{ member_id: ids.a, share_amount: 33.33 }, { member_id: ids.b, share_amount: 33.34 }, { member_id: ids.e, share_amount: 33.33 }]) }));
assert.equal((await q1(`select sum(share_twd)::text s from expense_splits where expense_id=$1`, [r2.expense_id]))[0].s, '3233.00');

// 6) equal_selected，pool，尾差給第一位
const r3 = await as('c@x.com', () => rpc({ p_client_tx_id: crypto.randomUUID(), p_description: '布料', p_currency: 'TWD', p_amount: 100, p_funding_source: 'pool', p_split_mode: 'equal_selected', p_split_member_ids: [ids.f, ids.e, ids.d] }));
const sp3 = await q1(`select member_id, share_amount::text from expense_splits where expense_id=$1`, [r3.expense_id]);
assert.equal(sp3.find((s) => s.member_id === ids.f).share_amount, '33.34');

// 7) RLS：b 不能改 a 的帳；a 可改自己 pending；a 不能自己核准
await as('b@x.com', async () => {
  const u = await q1(`update expenses set description='hack' where id=$1 returning id`, [r1.expense_id]);
  assert.equal(u.length, 0);
  const d = await q1(`delete from expense_splits where expense_id=$1 returning id`, [r1.expense_id]);
  assert.equal(d.length, 0);
  assert.equal((await q1('select * from expenses')).length, 3); // 全員可讀
});
await as('a@x.com', async () => {
  assert.equal((await q1(`update expenses set note='已更正' where id=$1 returning id`, [r1.expense_id])).length, 1);
  await rejects(q1(`update expenses set status='approved' where id=$1`, [r1.expense_id]), /row-level security/);
  await rejects(q1(`insert into pool_deposits (member_id, currency, amount, fx_rate_to_twd) values ($1,'USD',100,32)`, [ids.a]), /row-level security/);
  await rejects(q1(`update exchange_rates set rate_to_twd=1 where currency='USD' returning 1`).then((r) => { if (!r.length) throw new Error('row-level security (0 rows)'); }), /row-level security/);
  // 直接 insert 他人名義 → 拒絕
  await rejects(q1(`insert into expenses (client_tx_id, description, currency, amount, fx_rate_to_twd, funding_source, created_by) values (gen_random_uuid(),'x','TWD',1,1,'pool',$1)`, [ids.b]), /row-level security/);
});

// 8) 財務核准 → 一般團員鎖定；核銷蓋章
await as('c@x.com', async () => {
  const r = await q1(`update expenses set status='approved' where id=$1 returning reviewed_by, reviewed_at`, [r1.expense_id]);
  assert.equal(r[0].reviewed_by, ids.c);
  assert.ok(r[0].reviewed_at);
  await q1(`insert into pool_deposits (member_id, currency, amount, fx_rate_to_twd, received_by) values ($1,'USD',100,32,$2), ($3,'TWD',5000,1,$2)`, [ids.a, ids.c, ids.b]);
  await q1(`update exchange_rates set rate_to_twd=0.26 where currency='KES'`);
});
await as('a@x.com', async () => {
  assert.equal((await q1(`update expenses set note='x' where id=$1 returning id`, [r1.expense_id])).length, 0);
  assert.equal((await q1(`delete from expenses where id=$1 returning id`, [r1.expense_id])).length, 0);
  assert.equal((await q1(`delete from expense_splits where expense_id=$1 returning id`, [r1.expense_id])).length, 0);
});

// 9) 財務駁回 r2 → 不計入結算
await as('d@x.com', () => q1(`update expenses set status='rejected' where id=$1`, [r2.expense_id]));

// 10) 結算 view
const st = await as('e@x.com', () => q1(`select display_name, total_deposited_twd::text dep, total_personal_paid_twd::text paid, total_share_twd::text share, net_balance_twd::text net from v_member_settlement order by display_name`));
const by = Object.fromEntries(st.map((r) => [r.display_name, r]));
console.table(st);
assert.equal(by['劉乃一'].dep, '3200.00');
assert.equal(by['劉乃一'].paid, '251.20');
assert.equal(by['翁玲芝'].paid, '0.00'); // r2 已駁回
// 全隊 net 總和 = 預繳總額 - 公費支出（=公費池剩餘）
const sumNet = st.reduce((a, r) => a + Number(r.net), 0);
const pool = await as('e@x.com', () => q1(`select * from v_pool_summary`));
console.table(pool);
assert.equal(sumNet.toFixed(2), Number(pool[0].pool_balance_twd).toFixed(2));
assert.equal((await as('stranger@x.com', () => q1(`select * from v_member_settlement`))).length, 0);

// 11) 一般團員刪除自己 pending 帳 → splits cascade
const r4 = await as('f@x.com', () => rpc({ p_client_tx_id: crypto.randomUUID(), p_description: '文具', p_currency: 'TWD', p_amount: 60, p_funding_source: 'personal' }));
await as('f@x.com', () => q1(`delete from expenses where id=$1`, [r4.expense_id]));
assert.equal((await q1(`select count(*)::int n from expense_splits where expense_id=$1`, [r4.expense_id]))[0].n, 0);

console.log('ALL SQL TESTS PASSED');
