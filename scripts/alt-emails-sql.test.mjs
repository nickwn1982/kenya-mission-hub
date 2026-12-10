// 002 備用信箱：兩個帳號都能登入、只算一位隊員
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const read = (f) => fs.readFileSync(new URL(`../supabase/migrations/${f}`, import.meta.url), 'utf8').replace(/create extension if not exists pgcrypto;/, '');
const db = new PGlite();
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create function auth.jwt() returns jsonb language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  grant usage on schema auth to anon, authenticated;
  grant execute on function auth.jwt() to anon, authenticated;
  grant usage on schema public to anon, authenticated;
`);
await db.exec(read('001_kenya_vbs_finance.sql'));
await db.exec(read('002_team_member_alt_emails.sql'));
await db.exec(read('002_team_member_alt_emails.sql')); // 可重複執行
await db.exec(`
  insert into public.team_members (email, display_name, role, alt_emails) values
   ('soso@gmail.com','李玉雯','finance', array['soso@yahoo.com.tw']),
   ('d@x.com','温國政','treasurer', '{}'),
   ('cb@gmail.com','張博涵','member', '{}');
`);
async function as(email, sql) {
  await db.exec(`reset role; select set_config('request.jwt.claims', '${JSON.stringify({ email })}', false); set role authenticated;`);
  try { return (await db.query(sql)).rows; } finally { await db.exec('reset role'); }
}
const yuwen = (await db.query(`select id from team_members where display_name='李玉雯'`)).rows[0].id;
assert.equal((await as('soso@gmail.com', 'select public.current_member_id() id'))[0].id, yuwen);
assert.equal((await as('SOSO@yahoo.com.tw', 'select public.current_member_id() id'))[0].id, yuwen, 'yahoo 也對到同一人（大小寫不拘）');
assert.equal((await as('soso@yahoo.com.tw', 'select public.is_finance_admin() ok'))[0].ok, true, 'yahoo 也有財務權限');
assert.equal((await as('cb@gmail.com', 'select public.is_finance_admin() ok'))[0].ok, false);
assert.equal((await as('nobody@x.com', 'select public.is_team_member() ok'))[0].ok, false);
assert.equal((await as('soso@yahoo.com.tw', 'select count(*)::int n from team_members'))[0].n, 3, '隊員仍是 3 列，不會重複');
console.log('✅ alt-emails SQL 測試通過');
