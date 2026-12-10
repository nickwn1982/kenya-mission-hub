-- =============================================================================
-- 2027 肯亞短宣 VBS：多幣別記帳、一鍵分帳、RLS
-- 可整份貼到 Supabase Dashboard → SQL Editor 執行（可重複執行；資料表用 IF NOT EXISTS）
--
-- 設計重點
--   * Google Drive 仍是唯一收據原檔庫：本檔只存 drive_file_id / drive_url，不使用 Supabase Storage
--   * 身分：Supabase Auth（Google 登入）→ auth.jwt()->>'email' 比對 team_members 白名單
--   * 金額欄位 numeric(14,2)；匯率 numeric(12,6)；twd_amount 由資料庫計算（交易當下匯率快照）
--   * 一般團員只能新增／修改／刪除「自己建立且仍為 pending」的帳；approved 後即鎖定
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. team_members：6 人白名單
-- -----------------------------------------------------------------------------
create table if not exists public.team_members (
  id            uuid primary key default gen_random_uuid(),
  email         text not null unique check (email = lower(btrim(email)) and email <> ''),
  display_name  text not null,
  role          text not null default 'member' check (role in ('finance', 'treasurer', 'member')),
  is_active     boolean not null default true,
  created_at    timestamptz not null default now()
);
comment on table public.team_members is '短宣隊白名單；email 必須是登入 Supabase 用的 Google 帳號（小寫）';

-- -----------------------------------------------------------------------------
-- 2. RLS 輔助函式（SECURITY DEFINER：繞過 team_members 自身的 RLS，避免政策遞迴）
-- -----------------------------------------------------------------------------
create or replace function public.current_member_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.id
  from public.team_members m
  where m.email = lower(coalesce(auth.jwt() ->> 'email', ''))
    and m.is_active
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
    where m.email = lower(coalesce(auth.jwt() ->> 'email', ''))
      and m.is_active
      and m.role in ('finance', 'treasurer')
  )
$$;

create or replace function public.is_team_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.current_member_id() is not null
$$;

revoke all on function public.current_member_id() from public, anon;
revoke all on function public.is_finance_admin()  from public, anon;
revoke all on function public.is_team_member()    from public, anon;
grant execute on function public.current_member_id() to authenticated;
grant execute on function public.is_finance_admin()  to authenticated;
grant execute on function public.is_team_member()    to authenticated;

-- -----------------------------------------------------------------------------
-- 3. exchange_rates：匯率基準（1 單位外幣 = ? TWD）
-- -----------------------------------------------------------------------------
create table if not exists public.exchange_rates (
  currency     text primary key check (currency in ('TWD', 'USD', 'KES')),
  rate_to_twd  numeric(12,6) not null check (rate_to_twd > 0),
  note         text,
  updated_at   timestamptz not null default now()
);

insert into public.exchange_rates (currency, rate_to_twd, note) values
  ('TWD', 1,    '基準幣別'),
  ('USD', 32,   '行前預估，出發前由財務更新'),
  ('KES', 0.25, '行前預估，到肯亞換匯後由財務更新')
on conflict (currency) do nothing;

-- -----------------------------------------------------------------------------
-- 4. pool_deposits：公費預繳（團員交 USD / TWD 現金給財務）
-- -----------------------------------------------------------------------------
create table if not exists public.pool_deposits (
  id              uuid primary key default gen_random_uuid(),
  member_id       uuid not null references public.team_members(id),
  currency        text not null check (currency in ('TWD', 'USD')),
  amount          numeric(14,2) not null check (amount > 0),
  fx_rate_to_twd  numeric(12,6) not null check (fx_rate_to_twd > 0),
  twd_amount      numeric(14,2) generated always as (round(amount * fx_rate_to_twd, 2)) stored,
  deposited_on    date not null default current_date,
  received_by     uuid references public.team_members(id),
  note            text,
  created_by      uuid references public.team_members(id) default public.current_member_id(),
  created_at      timestamptz not null default now(),
  constraint pool_deposits_twd_rate check (currency <> 'TWD' or fx_rate_to_twd = 1)
);
create index if not exists pool_deposits_member_idx on public.pool_deposits(member_id);

-- -----------------------------------------------------------------------------
-- 5. expenses：多幣別支出主檔
-- -----------------------------------------------------------------------------
create table if not exists public.expenses (
  id                 uuid primary key default gen_random_uuid(),
  client_tx_id       uuid not null unique,                 -- 前端離線佇列產生，防重複入帳
  expense_date       date not null default current_date,
  stage              text check (stage in ('行前籌備', '肯亞現地')),
  category           text,                                 -- 預算項目
  description        text not null check (btrim(description) <> ''),
  vendor             text,
  currency           text not null check (currency in ('TWD', 'USD', 'KES')),
  amount             numeric(14,2) not null check (amount > 0),
  fx_rate_to_twd     numeric(12,6) not null check (fx_rate_to_twd > 0),
  twd_amount         numeric(14,2) generated always as (round(amount * fx_rate_to_twd, 2)) stored,
  funding_source     text not null check (funding_source in ('pool', 'personal')),
  paid_by_member_id  uuid references public.team_members(id),
  pay_method         text,
  note               text,
  -- Google Drive 收據（原檔只放 Drive 5-2 / 5-3）
  receipt_folder     text check (receipt_folder in ('5-2', '5-3')),
  drive_file_id      text,
  drive_file_name    text,
  drive_url          text,
  -- 核銷
  status             text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by        uuid references public.team_members(id),
  reviewed_at        timestamptz,
  review_note        text,
  created_by         uuid not null references public.team_members(id) default public.current_member_id(),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint expenses_personal_needs_payer check (funding_source = 'pool' or paid_by_member_id is not null),
  constraint expenses_twd_rate check (currency <> 'TWD' or fx_rate_to_twd = 1)
);
create index if not exists expenses_status_idx  on public.expenses(status);
create index if not exists expenses_paid_by_idx on public.expenses(paid_by_member_id);
create index if not exists expenses_created_by_idx on public.expenses(created_by);

-- -----------------------------------------------------------------------------
-- 6. expense_splits：分攤明細
-- -----------------------------------------------------------------------------
create table if not exists public.expense_splits (
  id            uuid primary key default gen_random_uuid(),
  expense_id    uuid not null references public.expenses(id) on delete cascade,
  member_id     uuid not null references public.team_members(id),
  share_amount  numeric(14,2) not null check (share_amount >= 0),   -- 原幣
  share_twd     numeric(14,2) not null check (share_twd >= 0),      -- 依該筆支出匯率換算，尾差已補齊
  created_at    timestamptz not null default now(),
  unique (expense_id, member_id)
);
create index if not exists expense_splits_member_idx on public.expense_splits(member_id);

-- -----------------------------------------------------------------------------
-- 7. 觸發器：updated_at、核銷人／時間自動蓋章
-- -----------------------------------------------------------------------------
create or replace function public.tg_expenses_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  if new.status is distinct from old.status then
    if new.status = 'pending' then
      new.reviewed_by := null;
      new.reviewed_at := null;
    else
      new.reviewed_by := coalesce(new.reviewed_by, public.current_member_id());
      new.reviewed_at := coalesce(new.reviewed_at, now());
    end if;
  end if;
  return new;
end
$$;

drop trigger if exists expenses_before_update on public.expenses;
create trigger expenses_before_update
  before update on public.expenses
  for each row execute function public.tg_expenses_before_update();

-- -----------------------------------------------------------------------------
-- 8. 一鍵分帳結算 View（security_invoker：沿用呼叫者的 RLS）
--    net_balance_twd = 預繳 + 個人代墊 − 應分攤；正數＝應退款、負數＝需補繳
-- -----------------------------------------------------------------------------
create or replace view public.v_member_settlement
with (security_invoker = true) as
with deposits as (
  select d.member_id, sum(d.twd_amount) as total_twd
  from public.pool_deposits d
  group by d.member_id
),
personal_paid as (
  select e.paid_by_member_id as member_id, sum(e.twd_amount) as total_twd
  from public.expenses e
  where e.funding_source = 'personal'
    and e.status <> 'rejected'
  group by e.paid_by_member_id
),
shares as (
  select s.member_id, sum(s.share_twd) as total_twd
  from public.expense_splits s
  join public.expenses e on e.id = s.expense_id
  where e.status <> 'rejected'
  group by s.member_id
)
select
  m.id            as member_id,
  m.display_name,
  m.role,
  m.is_active,
  coalesce(d.total_twd, 0)::numeric(14,2) as total_deposited_twd,
  coalesce(p.total_twd, 0)::numeric(14,2) as total_personal_paid_twd,
  coalesce(s.total_twd, 0)::numeric(14,2) as total_share_twd,
  (coalesce(d.total_twd, 0) + coalesce(p.total_twd, 0) - coalesce(s.total_twd, 0))::numeric(14,2) as net_balance_twd
from public.team_members m
left join deposits      d on d.member_id = m.id
left join personal_paid p on p.member_id = m.id
left join shares        s on s.member_id = m.id;

-- 公費池總覽（預繳總額、公費支出、剩餘）
create or replace view public.v_pool_summary
with (security_invoker = true) as
with dep as (select coalesce(sum(twd_amount), 0) as t from public.pool_deposits),
     spent as (
       select coalesce(sum(twd_amount), 0) as t
       from public.expenses
       where funding_source = 'pool' and status <> 'rejected'
     ),
     pending as (select count(*) as n from public.expenses where status = 'pending')
select dep.t::numeric(14,2)            as total_deposited_twd,
       spent.t::numeric(14,2)          as total_pool_spent_twd,
       (dep.t - spent.t)::numeric(14,2) as pool_balance_twd,
       pending.n                        as pending_count
from dep, spent, pending;

-- -----------------------------------------------------------------------------
-- 9. 原子性寫入 RPC：create_expense_with_splits
--    * SECURITY INVOKER：完整套用 RLS（一般團員只能建立自己的 pending 帳）
--    * 冪等：同一 client_tx_id 重送 → 回傳既有 expense_id，不重複寫入
--    * p_split_mode：
--        'equal_all'      全體 is_active 團員均攤
--        'equal_selected' p_split_member_ids 內的團員均攤（依陣列順序）
--        'custom'         p_custom_splits = [{"member_id": "...", "share_amount": 123.45}, ...]，總和須等於 p_amount
--    * 均攤除不盡的尾差（以 0.01 為單位）：p_remainder_to = 'payer'（代墊人在名單內時）或 'first'
--    * p_fx_rate_to_twd 為 null 時取 exchange_rates 目前匯率作為快照
--    回傳 jsonb：{ "expense_id": uuid, "already_existed": bool }
-- -----------------------------------------------------------------------------
create or replace function public.create_expense_with_splits(
  p_client_tx_id       uuid,
  p_description        text,
  p_currency           text,
  p_amount             numeric,
  p_funding_source     text,
  p_expense_date       date    default current_date,
  p_paid_by_member_id  uuid    default null,
  p_fx_rate_to_twd     numeric default null,
  p_category           text    default null,
  p_vendor             text    default null,
  p_stage              text    default null,
  p_pay_method         text    default null,
  p_note               text    default null,
  p_receipt_folder     text    default null,
  p_drive_file_id      text    default null,
  p_drive_file_name    text    default null,
  p_drive_url          text    default null,
  p_split_mode         text    default 'equal_all',
  p_split_member_ids   uuid[]  default null,
  p_custom_splits      jsonb   default null,
  p_remainder_to       text    default 'payer'
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_me          uuid := public.current_member_id();
  v_existing    uuid;
  v_expense_id  uuid;
  v_fx          numeric(12,6);
  v_amount      numeric(14,2);
  v_paid_by     uuid := p_paid_by_member_id;
  v_members     uuid[];
  v_shares      numeric[];
  v_n           int;
  v_cents       bigint;
  v_base        bigint;
  v_rem         bigint;
  v_rem_idx     int := 1;
  v_twd_total   numeric(14,2);
  v_twd         numeric[];
  v_twd_sum     numeric(14,2) := 0;
  v_sum         numeric(14,2) := 0;
  i             int;
begin
  if v_me is null then
    raise exception 'not_team_member: 此帳號不在短宣隊白名單' using errcode = '42501';
  end if;
  if p_client_tx_id is null then
    raise exception 'client_tx_id_required' using errcode = '22023';
  end if;

  -- 冪等：已入帳就直接回傳
  select e.id into v_existing from public.expenses e where e.client_tx_id = p_client_tx_id;
  if v_existing is not null then
    return jsonb_build_object('expense_id', v_existing, 'already_existed', true);
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'invalid_amount: 金額必須大於 0' using errcode = '22023';
  end if;
  if p_amount <> round(p_amount, 2) then
    raise exception 'invalid_amount: 金額最多兩位小數' using errcode = '22023';
  end if;
  v_amount := p_amount;

  if p_currency not in ('TWD', 'USD', 'KES') then
    raise exception 'invalid_currency: %', p_currency using errcode = '22023';
  end if;
  if p_funding_source not in ('pool', 'personal') then
    raise exception 'invalid_funding_source: %', p_funding_source using errcode = '22023';
  end if;
  if p_remainder_to not in ('payer', 'first') then
    raise exception 'invalid_remainder_to: %', p_remainder_to using errcode = '22023';
  end if;

  -- 匯率快照
  if p_currency = 'TWD' then
    v_fx := 1;
  elsif p_fx_rate_to_twd is not null then
    if p_fx_rate_to_twd <= 0 then
      raise exception 'invalid_fx_rate' using errcode = '22023';
    end if;
    v_fx := p_fx_rate_to_twd;
  else
    select r.rate_to_twd into v_fx from public.exchange_rates r where r.currency = p_currency;
    if v_fx is null then
      raise exception 'missing_exchange_rate: %', p_currency using errcode = '22023';
    end if;
  end if;

  -- 個人代墊未指定代墊人 → 預設為登入者
  if p_funding_source = 'personal' and v_paid_by is null then
    v_paid_by := v_me;
  end if;
  if v_paid_by is not null and not exists (
    select 1 from public.team_members m where m.id = v_paid_by and m.is_active
  ) then
    raise exception 'invalid_paid_by: 代墊人不在白名單' using errcode = '22023';
  end if;

  -- 分攤名單與原幣金額
  if p_split_mode = 'custom' then
    if p_custom_splits is null or jsonb_typeof(p_custom_splits) <> 'array' or jsonb_array_length(p_custom_splits) = 0 then
      raise exception 'custom_splits_required' using errcode = '22023';
    end if;
    select array_agg((x ->> 'member_id')::uuid order by ord),
           array_agg(round((x ->> 'share_amount')::numeric, 2) order by ord)
      into v_members, v_shares
      from jsonb_array_elements(p_custom_splits) with ordinality as t(x, ord);
    if exists (select 1 from unnest(v_shares) s where s is null or s < 0) then
      raise exception 'invalid_share_amount' using errcode = '22023';
    end if;
  elsif p_split_mode = 'equal_selected' then
    if p_split_member_ids is null or cardinality(p_split_member_ids) = 0 then
      raise exception 'split_member_ids_required' using errcode = '22023';
    end if;
    v_members := p_split_member_ids;
  elsif p_split_mode = 'equal_all' then
    select array_agg(m.id order by m.created_at, m.id) into v_members
      from public.team_members m where m.is_active;
  else
    raise exception 'invalid_split_mode: %', p_split_mode using errcode = '22023';
  end if;

  v_n := coalesce(cardinality(v_members), 0);
  if v_n = 0 then
    raise exception 'no_split_members' using errcode = '22023';
  end if;
  if (select count(distinct u) from unnest(v_members) u) <> v_n then
    raise exception 'duplicate_split_member' using errcode = '22023';
  end if;
  if (select count(*) from public.team_members m where m.id = any(v_members) and m.is_active) <> v_n then
    raise exception 'invalid_split_member: 分攤對象須為白名單中的有效團員' using errcode = '22023';
  end if;

  -- 尾差承擔者：代墊人（在名單內且 p_remainder_to='payer'）否則第一位
  if p_remainder_to = 'payer' and v_paid_by is not null then
    v_rem_idx := coalesce(array_position(v_members, v_paid_by), 1);
  end if;

  if p_split_mode <> 'custom' then
    v_cents := round(v_amount * 100)::bigint;
    v_base  := v_cents / v_n;
    v_rem   := v_cents - v_base * v_n;
    v_shares := array_fill(0::numeric, array[v_n]);
    for i in 1..v_n loop
      v_shares[i] := (v_base + case when i = v_rem_idx then v_rem else 0 end)::numeric / 100;
    end loop;
  else
    -- 自訂分攤：台幣尾差交給份額最大者（同額取第一位）
    v_rem_idx := 1;
    for i in 1..v_n loop
      if v_shares[i] > v_shares[v_rem_idx] then v_rem_idx := i; end if;
    end loop;
  end if;

  for i in 1..v_n loop
    v_sum := v_sum + v_shares[i];
  end loop;
  if v_sum <> v_amount then
    raise exception 'split_sum_mismatch: 分攤總和 % 不等於支出金額 %', v_sum, v_amount using errcode = '22023';
  end if;

  -- 台幣分攤：逐筆四捨五入後，把差額補給尾差承擔者，確保總和 = expenses.twd_amount
  v_twd_total := round(v_amount * v_fx, 2);
  v_twd := array_fill(0::numeric, array[v_n]);
  for i in 1..v_n loop
    v_twd[i] := round(v_shares[i] * v_fx, 2);
    v_twd_sum := v_twd_sum + v_twd[i];
  end loop;
  v_twd[v_rem_idx] := v_twd[v_rem_idx] + (v_twd_total - v_twd_sum);
  if v_twd[v_rem_idx] < 0 then
    raise exception 'split_twd_rounding_error' using errcode = '22023';
  end if;

  begin
    insert into public.expenses (
      client_tx_id, expense_date, stage, category, description, vendor,
      currency, amount, fx_rate_to_twd, funding_source, paid_by_member_id, pay_method, note,
      receipt_folder, drive_file_id, drive_file_name, drive_url, created_by
    ) values (
      p_client_tx_id, coalesce(p_expense_date, current_date), p_stage, p_category, p_description, p_vendor,
      p_currency, v_amount, v_fx, p_funding_source, v_paid_by, p_pay_method, p_note,
      p_receipt_folder, p_drive_file_id, p_drive_file_name, p_drive_url, v_me
    )
    returning id into v_expense_id;
  exception when unique_violation then
    -- 併發重送（兩個分頁同時同步同一筆）：回傳先寫入者
    select e.id into v_existing from public.expenses e where e.client_tx_id = p_client_tx_id;
    if v_existing is null then raise; end if;
    return jsonb_build_object('expense_id', v_existing, 'already_existed', true);
  end;

  insert into public.expense_splits (expense_id, member_id, share_amount, share_twd)
  select v_expense_id, v_members[g.idx], v_shares[g.idx], v_twd[g.idx]
  from generate_series(1, v_n) as g(idx);

  return jsonb_build_object('expense_id', v_expense_id, 'already_existed', false);
end
$$;

revoke all on function public.create_expense_with_splits(
  uuid, text, text, numeric, text, date, uuid, numeric, text, text, text, text, text,
  text, text, text, text, text, uuid[], jsonb, text
) from public, anon;
grant execute on function public.create_expense_with_splits(
  uuid, text, text, numeric, text, date, uuid, numeric, text, text, text, text, text,
  text, text, text, text, text, uuid[], jsonb, text
) to authenticated;

-- -----------------------------------------------------------------------------
-- 10. RLS
-- -----------------------------------------------------------------------------
alter table public.team_members   enable row level security;
alter table public.exchange_rates enable row level security;
alter table public.pool_deposits  enable row level security;
alter table public.expenses       enable row level security;
alter table public.expense_splits enable row level security;

-- 匿名角色完全不給
revoke all on public.team_members, public.exchange_rates, public.pool_deposits,
              public.expenses, public.expense_splits from anon;
revoke all on public.v_member_settlement, public.v_pool_summary from anon;
grant select, insert, update, delete on public.team_members, public.exchange_rates, public.pool_deposits,
              public.expenses, public.expense_splits to authenticated;
grant select on public.v_member_settlement, public.v_pool_summary to authenticated;

-- 重新執行時先清掉舊政策
do $$
declare r record;
begin
  for r in
    select schemaname, tablename, policyname from pg_policies
    where schemaname = 'public'
      and tablename in ('team_members', 'exchange_rates', 'pool_deposits', 'expenses', 'expense_splits')
  loop
    execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end
$$;

-- team_members / exchange_rates / pool_deposits：全員可讀，財務／出納可寫
create policy team_members_select on public.team_members for select to authenticated using (public.is_team_member());
create policy team_members_admin_insert on public.team_members for insert to authenticated with check (public.is_finance_admin());
create policy team_members_admin_update on public.team_members for update to authenticated using (public.is_finance_admin()) with check (public.is_finance_admin());
create policy team_members_admin_delete on public.team_members for delete to authenticated using (public.is_finance_admin());

create policy exchange_rates_select on public.exchange_rates for select to authenticated using (public.is_team_member());
create policy exchange_rates_admin_insert on public.exchange_rates for insert to authenticated with check (public.is_finance_admin());
create policy exchange_rates_admin_update on public.exchange_rates for update to authenticated using (public.is_finance_admin()) with check (public.is_finance_admin());
create policy exchange_rates_admin_delete on public.exchange_rates for delete to authenticated using (public.is_finance_admin());

create policy pool_deposits_select on public.pool_deposits for select to authenticated using (public.is_team_member());
create policy pool_deposits_admin_insert on public.pool_deposits for insert to authenticated with check (public.is_finance_admin());
create policy pool_deposits_admin_update on public.pool_deposits for update to authenticated using (public.is_finance_admin()) with check (public.is_finance_admin());
create policy pool_deposits_admin_delete on public.pool_deposits for delete to authenticated using (public.is_finance_admin());

-- expenses
create policy expenses_select on public.expenses for select to authenticated using (public.is_team_member());

create policy expenses_insert on public.expenses for insert to authenticated
  with check (
    public.is_finance_admin()
    or (
      public.is_team_member()
      and created_by = public.current_member_id()
      and status = 'pending'
      and reviewed_by is null
      and reviewed_at is null
    )
  );

create policy expenses_update on public.expenses for update to authenticated
  using (
    public.is_finance_admin()
    or (created_by = public.current_member_id() and status = 'pending')
  )
  with check (
    public.is_finance_admin()
    or (
      created_by = public.current_member_id()
      and status = 'pending'
      and reviewed_by is null
      and reviewed_at is null
    )
  );

create policy expenses_delete on public.expenses for delete to authenticated
  using (
    public.is_finance_admin()
    or (created_by = public.current_member_id() and status = 'pending')
  );

-- expense_splits：跟著母單權限走
create policy expense_splits_select on public.expense_splits for select to authenticated using (public.is_team_member());

create policy expense_splits_insert on public.expense_splits for insert to authenticated
  with check (
    public.is_finance_admin()
    or exists (
      select 1 from public.expenses e
      where e.id = expense_id and e.created_by = public.current_member_id() and e.status = 'pending'
    )
  );

create policy expense_splits_update on public.expense_splits for update to authenticated
  using (
    public.is_finance_admin()
    or exists (
      select 1 from public.expenses e
      where e.id = expense_id and e.created_by = public.current_member_id() and e.status = 'pending'
    )
  )
  with check (
    public.is_finance_admin()
    or exists (
      select 1 from public.expenses e
      where e.id = expense_id and e.created_by = public.current_member_id() and e.status = 'pending'
    )
  );

create policy expense_splits_delete on public.expense_splits for delete to authenticated
  using (
    public.is_finance_admin()
    or exists (
      select 1 from public.expenses e
      where e.id = expense_id and e.created_by = public.current_member_id() and e.status = 'pending'
    )
  );

-- =============================================================================
-- 6 位團員白名單範本（把 email 換成各自登入 Supabase 的 Google 帳號，全部小寫，取消註解後執行）
-- 第一位財務／出納必須用 SQL Editor 寫入（SQL Editor 以 postgres 身分執行，不受 RLS 限制）
-- =============================================================================
-- insert into public.team_members (email, display_name, role) values
--   ('',  '劉乃一',      'member'),
--   ('',  '翁玲芝',      'member'),
--   ('',  '李玉雯',      'finance'),
--   ('',  '温國政',      'treasurer'),
--   ('',  '吳雨儂 Sylvia', 'member'),
--   ('',  '羅紫琳',      'member')
-- on conflict (email) do update
--   set display_name = excluded.display_name, role = excluded.role, is_active = true;
