-- =============================================================================
-- 002：隊員備用登入信箱（alt_emails）
-- 用途：同一位隊員有兩個 Google 帳號（例：李玉雯 yahoo＋gmail）時，兩個都能登入，
--       但 team_members 仍只有一列 → 預設均分不會把她算成兩個人。
-- 可重複執行。
-- =============================================================================

alter table public.team_members
  add column if not exists alt_emails text[] not null default '{}';

comment on column public.team_members.alt_emails is '備用登入信箱（全部小寫）；與 email 對應同一位隊員';

-- 主信箱或備用信箱相符即視為該隊員
create or replace function public.current_member_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.id
  from public.team_members m
  where m.is_active
    and (m.email = lower(coalesce(auth.jwt() ->> 'email', ''))
         or lower(coalesce(auth.jwt() ->> 'email', '')) = any (m.alt_emails))
  order by (m.email = lower(coalesce(auth.jwt() ->> 'email', ''))) desc
  limit 1
$$;

create or replace function public.is_finance_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.team_members m
    where m.id = public.current_member_id()
      and m.role in ('finance', 'treasurer')
  )
$$;

revoke all on function public.current_member_id() from public, anon;
revoke all on function public.is_finance_admin()  from public, anon;
grant execute on function public.current_member_id() to authenticated;
grant execute on function public.is_finance_admin()  to authenticated;

-- -----------------------------------------------------------------------------
-- 2026-12-10 白名單更新（SQL Editor 以 postgres 身分執行）
-- -----------------------------------------------------------------------------
-- update public.team_members
--   set alt_emails = array['soso1482000@yahoo.com.tw']
--   where email = 'soso1482000@gmail.com';
-- insert into public.team_members (email, display_name, role) values
--   ('changbohan@gmail.com', '張博涵', 'member')
-- on conflict (email) do update set display_name = excluded.display_name, is_active = true;
