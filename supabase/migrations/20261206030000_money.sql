-- 5단계: 예산과 정산 (가진 돈, 지출, 나눌 사람, 정산, 사고 싶은 것)
-- Supabase 웹사이트의 SQL Editor에 통째로 붙여 넣고 Run을 누른다. 여러 번 실행해도 된다.
-- 앞의 세 파일(…000000, …010000, …020000)을 먼저 실행해 둬야 한다.
--
-- 지키는 것
--   1. 돈에 관한 것은 모두 그 여행의 메이트만 본다.
--   2. 공금(같이 쓰는 돈)과 지출, 사고 싶은 것을 고치는 것은 "함께 편집"인 메이트만 한다.
--   3. "내 돈"으로 적어 둔 가진 돈은 넣은 사람만 본다. 다른 메이트에게도, 여행을 만든 사람에게도 안 보인다.
--   4. 정산 체크는 돈을 주고받는 두 사람만 넣고 뺄 수 있다. "보기만"인 메이트도 자기 정산은 체크할 수 있다.
--      누가 언제 체크했는지는 서버가 적는다.

-- ---------------------------------------------------------------------------
-- 표
-- ---------------------------------------------------------------------------

-- 가진 돈
create table if not exists public.funds (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  -- cash: 현금, card: 카드
  kind text not null check (kind in ('cash', 'card')),
  label text not null check (char_length(label) between 1 and 20),
  amount numeric(14, 2) not null check (amount >= 0 and amount <= 999999999999),
  -- 비어 있으면 공금(메이트 모두가 본다). 채워져 있으면 그 사람의 돈(그 사람만 본다).
  owner_id uuid references auth.users (id) on delete cascade,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint funds_id_trip_key unique (id, trip_id)
);

create index if not exists funds_trip_id_idx on public.funds (trip_id);

-- 지출
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0 and amount <= 999999999999),
  -- 어디서
  title text not null check (char_length(title) between 1 and 60),
  category text not null check (category in ('food', 'transport', 'shopping', 'ticket', 'stay', 'etc')),
  -- 어느 가진 돈에서 냈는지. 그 돈을 지우면 비워진다.
  fund_id uuid,
  -- 자기 돈으로 낸 사람. 비어 있으면 공금으로 낸 것이다.
  payer_id uuid references auth.users (id) on delete set null,
  spent_on date not null,
  memo text not null default '' check (char_length(memo) <= 200),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint expenses_id_trip_key unique (id, trip_id),
  constraint expenses_fund_fkey foreign key (fund_id, trip_id)
    references public.funds (id, trip_id) on delete set null (fund_id)
);

create index if not exists expenses_trip_id_idx on public.expenses (trip_id);

-- 그 지출을 누구와 나누는지. 적힌 사람 수로 똑같이 나눈다.
create table if not exists public.expense_shares (
  expense_id uuid not null,
  trip_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  primary key (expense_id, user_id),
  constraint expense_shares_expense_fkey foreign key (expense_id, trip_id)
    references public.expenses (id, trip_id) on delete cascade
);

create index if not exists expense_shares_trip_id_idx on public.expense_shares (trip_id);

-- 정산: 누가 누구에게 주었는지
create table if not exists public.settlements (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  -- 돈을 보낸 사람과 받은 사람
  from_user uuid not null references auth.users (id) on delete cascade,
  to_user uuid not null references auth.users (id) on delete cascade,
  -- 어느 지출의 몫을 주고받았는지. 금액만 따로 적은 것이면 비어 있다.
  expense_id uuid,
  amount numeric(14, 2) not null check (amount > 0 and amount <= 999999999999),
  memo text not null default '' check (char_length(memo) <= 100),
  settled_on date not null default current_date,
  -- 누가 언제 체크했는지
  checked_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint settlements_two_people check (from_user <> to_user),
  constraint settlements_expense_fkey foreign key (expense_id, trip_id)
    references public.expenses (id, trip_id) on delete cascade
);

create index if not exists settlements_trip_id_idx on public.settlements (trip_id);
-- 한 지출에서 같은 두 사람 사이의 체크는 하나만
create unique index if not exists settlements_item_key
  on public.settlements (expense_id, from_user, to_user)
  where expense_id is not null;

-- 사고 싶은 것
create table if not exists public.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  -- 예상 가격. 모르면 비워 둔다.
  price numeric(14, 2) check (price >= 0 and price <= 999999999999),
  -- 어디서 살지 같은 메모
  note text not null default '' check (char_length(note) <= 60),
  -- 누가 사고 싶은지. 비어 있으면 "같이"
  owner_id uuid references auth.users (id) on delete set null,
  bought boolean not null default false,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists wishlist_items_trip_id_idx on public.wishlist_items (trip_id);

-- ---------------------------------------------------------------------------
-- 지출을 한 번에 저장하는 함수
-- ---------------------------------------------------------------------------
-- 지출과 "나눌 사람"을 따로 저장하면 중간에 끊겼을 때 나눌 사람이 없는 지출이 남는다.
-- 그래서 한 번에 저장한다. 부르는 사람의 권한으로 돌아서 아래의 규칙이 그대로 적용된다.

create or replace function public.save_expense(
  p_id uuid,
  p_trip uuid,
  p_amount numeric,
  p_title text,
  p_category text,
  p_fund uuid,
  p_payer uuid,
  p_spent_on date,
  p_memo text,
  p_sharers uuid[]
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid := p_id;
begin
  if p_sharers is null or cardinality(p_sharers) = 0 then
    raise exception '나눌 사람을 한 명 이상 골라야 해요' using errcode = '23514';
  end if;

  if v_id is null then
    insert into public.expenses (trip_id, amount, title, category, fund_id, payer_id, spent_on, memo)
    values (p_trip, p_amount, btrim(p_title), p_category, p_fund, p_payer, p_spent_on, btrim(coalesce(p_memo, '')))
    returning id into v_id;
  else
    update public.expenses
    set amount = p_amount,
        title = btrim(p_title),
        category = p_category,
        fund_id = p_fund,
        payer_id = p_payer,
        spent_on = p_spent_on,
        memo = btrim(coalesce(p_memo, ''))
    where id = v_id and trip_id = p_trip;
    if not found then
      raise exception '지출을 고칠 수 없어요' using errcode = '42501';
    end if;
    delete from public.expense_shares where expense_id = v_id;
  end if;

  insert into public.expense_shares (expense_id, trip_id, user_id)
  select v_id, p_trip, u from (select distinct unnest(p_sharers) as u) as sharers;

  return v_id;
end;
$$;

revoke all on function public.save_expense(uuid, uuid, numeric, text, text, uuid, uuid, date, text, uuid[])
  from public, anon;
grant execute on function public.save_expense(uuid, uuid, numeric, text, text, uuid, uuid, date, text, uuid[])
  to authenticated;

-- ---------------------------------------------------------------------------
-- 권한
-- ---------------------------------------------------------------------------

revoke all on table public.funds from anon, authenticated;
revoke all on table public.expenses from anon, authenticated;
revoke all on table public.expense_shares from anon, authenticated;
revoke all on table public.settlements from anon, authenticated;
revoke all on table public.wishlist_items from anon, authenticated;

grant select, delete on table public.funds to authenticated;
grant insert (trip_id, kind, label, amount, owner_id) on table public.funds to authenticated;
-- 공금인지 내 돈인지(owner_id)는 만든 뒤에 못 바꾼다. 내 돈이 실수로 모두에게 보이지 않게.
grant update (kind, label, amount) on table public.funds to authenticated;

grant select, delete on table public.expenses to authenticated;
grant insert (trip_id, amount, title, category, fund_id, payer_id, spent_on, memo)
  on table public.expenses to authenticated;
grant update (amount, title, category, fund_id, payer_id, spent_on, memo)
  on table public.expenses to authenticated;

grant select, delete on table public.expense_shares to authenticated;
grant insert (expense_id, trip_id, user_id) on table public.expense_shares to authenticated;

grant select, delete on table public.settlements to authenticated;
-- 누가 체크했는지(checked_by)와 체크한 시각은 서버가 적는다. 체크는 고칠 수 없고, 빼고 다시 넣는다.
grant insert (trip_id, from_user, to_user, expense_id, amount, memo, settled_on)
  on table public.settlements to authenticated;

grant select, delete on table public.wishlist_items to authenticated;
grant insert (trip_id, name, price, note, owner_id) on table public.wishlist_items to authenticated;
grant update (name, price, note, owner_id, bought) on table public.wishlist_items to authenticated;

-- ---------------------------------------------------------------------------
-- 줄 단위 규칙 (RLS)
-- ---------------------------------------------------------------------------

alter table public.funds enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_shares enable row level security;
alter table public.settlements enable row level security;
alter table public.wishlist_items enable row level security;

-- 가진 돈 ---------------------------------------------------------------------

drop policy if exists "공금은 메이트가, 내 돈은 나만 본다" on public.funds;
create policy "공금은 메이트가, 내 돈은 나만 본다" on public.funds
  for select to authenticated
  using (
    private.is_trip_member(trip_id)
    and (owner_id is null or owner_id = (select auth.uid()))
  );

drop policy if exists "가진 돈을 넣는다" on public.funds;
create policy "가진 돈을 넣는다" on public.funds
  for insert to authenticated
  with check (
    case
      -- 내 돈은 보기만인 메이트도 적어 둘 수 있다.
      when owner_id is not null then owner_id = (select auth.uid()) and private.is_trip_member(trip_id)
      else private.can_edit_trip(trip_id)
    end
  );

drop policy if exists "가진 돈을 고친다" on public.funds;
create policy "가진 돈을 고친다" on public.funds
  for update to authenticated
  using (
    case
      when owner_id is not null then owner_id = (select auth.uid()) and private.is_trip_member(trip_id)
      else private.can_edit_trip(trip_id)
    end
  )
  with check (
    case
      when owner_id is not null then owner_id = (select auth.uid())
      else private.can_edit_trip(trip_id)
    end
  );

drop policy if exists "가진 돈을 지운다" on public.funds;
create policy "가진 돈을 지운다" on public.funds
  for delete to authenticated
  using (
    case
      when owner_id is not null then owner_id = (select auth.uid()) and private.is_trip_member(trip_id)
      else private.can_edit_trip(trip_id)
    end
  );

-- 지출 -----------------------------------------------------------------------
-- 아래 규칙 안의 funds 조회에도 위의 규칙이 적용된다.
-- 그래서 볼 수 없는 돈(남의 "내 돈")에서 냈다고 적을 수 없다.

drop policy if exists "메이트만 지출을 본다" on public.expenses;
create policy "메이트만 지출을 본다" on public.expenses
  for select to authenticated
  using (private.is_trip_member(trip_id));

drop policy if exists "편집할 수 있는 메이트가 지출을 넣는다" on public.expenses;
create policy "편집할 수 있는 메이트가 지출을 넣는다" on public.expenses
  for insert to authenticated
  with check (
    private.can_edit_trip(trip_id)
    and (payer_id is null or private.is_member_of(trip_id, payer_id))
    and (fund_id is null or exists (select 1 from public.funds f where f.id = fund_id))
  );

drop policy if exists "편집할 수 있는 메이트가 지출을 고친다" on public.expenses;
create policy "편집할 수 있는 메이트가 지출을 고친다" on public.expenses
  for update to authenticated
  using (private.can_edit_trip(trip_id))
  with check (
    private.can_edit_trip(trip_id)
    and (payer_id is null or private.is_member_of(trip_id, payer_id))
  );

drop policy if exists "편집할 수 있는 메이트가 지출을 지운다" on public.expenses;
create policy "편집할 수 있는 메이트가 지출을 지운다" on public.expenses
  for delete to authenticated
  using (private.can_edit_trip(trip_id));

-- 나눌 사람 ------------------------------------------------------------------

drop policy if exists "메이트만 나눌 사람을 본다" on public.expense_shares;
create policy "메이트만 나눌 사람을 본다" on public.expense_shares
  for select to authenticated
  using (private.is_trip_member(trip_id));

drop policy if exists "편집할 수 있는 메이트가 나눌 사람을 넣는다" on public.expense_shares;
create policy "편집할 수 있는 메이트가 나눌 사람을 넣는다" on public.expense_shares
  for insert to authenticated
  with check (private.can_edit_trip(trip_id) and private.is_member_of(trip_id, user_id));

drop policy if exists "편집할 수 있는 메이트가 나눌 사람을 뺀다" on public.expense_shares;
create policy "편집할 수 있는 메이트가 나눌 사람을 뺀다" on public.expense_shares
  for delete to authenticated
  using (private.can_edit_trip(trip_id));

-- 정산 -----------------------------------------------------------------------

drop policy if exists "메이트만 정산을 본다" on public.settlements;
create policy "메이트만 정산을 본다" on public.settlements
  for select to authenticated
  using (private.is_trip_member(trip_id));

drop policy if exists "주고받는 두 사람만 정산을 체크한다" on public.settlements;
create policy "주고받는 두 사람만 정산을 체크한다" on public.settlements
  for insert to authenticated
  with check (
    checked_by = (select auth.uid())
    and (select auth.uid()) in (from_user, to_user)
    and private.is_member_of(trip_id, from_user)
    and private.is_member_of(trip_id, to_user)
  );

drop policy if exists "주고받는 두 사람만 정산 체크를 뺀다" on public.settlements;
create policy "주고받는 두 사람만 정산 체크를 뺀다" on public.settlements
  for delete to authenticated
  using ((select auth.uid()) in (from_user, to_user) and private.is_trip_member(trip_id));

-- 사고 싶은 것 ----------------------------------------------------------------

drop policy if exists "메이트만 사고 싶은 것을 본다" on public.wishlist_items;
create policy "메이트만 사고 싶은 것을 본다" on public.wishlist_items
  for select to authenticated
  using (private.is_trip_member(trip_id));

drop policy if exists "편집할 수 있는 메이트가 살 것을 넣는다" on public.wishlist_items;
create policy "편집할 수 있는 메이트가 살 것을 넣는다" on public.wishlist_items
  for insert to authenticated
  with check (
    private.can_edit_trip(trip_id)
    and (owner_id is null or private.is_member_of(trip_id, owner_id))
  );

drop policy if exists "편집할 수 있는 메이트가 살 것을 고친다" on public.wishlist_items;
create policy "편집할 수 있는 메이트가 살 것을 고친다" on public.wishlist_items
  for update to authenticated
  using (private.can_edit_trip(trip_id))
  with check (
    private.can_edit_trip(trip_id)
    and (owner_id is null or private.is_member_of(trip_id, owner_id))
  );

drop policy if exists "편집할 수 있는 메이트가 살 것을 지운다" on public.wishlist_items;
create policy "편집할 수 있는 메이트가 살 것을 지운다" on public.wishlist_items
  for delete to authenticated
  using (private.can_edit_trip(trip_id));
