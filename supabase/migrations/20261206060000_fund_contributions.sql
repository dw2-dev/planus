-- 공금에 누가 얼마 넣었는지
-- Supabase 웹사이트의 SQL Editor에 통째로 붙여 넣고 Run을 누른다. 여러 번 실행해도 된다.
-- 앞의 파일들(…000000 ~ …050000)을 먼저 실행해 둬야 한다.
--
-- 지키는 것
--   1. 그 여행의 메이트만 본다.
--   2. "함께 편집"인 메이트만 적고 고치고 지운다.
--   3. 공금에만 적는다. 나만 보는 "내 돈"에는 적을 수 없다(내 돈이 있다는 것이 남에게 보이지 않게).
--   4. 그 여행의 메이트 이름으로만 적는다.

create table if not exists public.fund_contributions (
  fund_id uuid not null,
  trip_id uuid not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  amount numeric(14, 2) not null check (amount > 0 and amount <= 999999999999),
  primary key (fund_id, user_id),
  constraint fund_contributions_fund_fkey foreign key (fund_id, trip_id)
    references public.funds (id, trip_id) on delete cascade
);

create index if not exists fund_contributions_trip_id_idx on public.fund_contributions (trip_id);

-- 그 가진 돈이 공금인지. 규칙 안에서 쓰려고 표의 규칙을 건너뛰어 읽는다.
create or replace function private.is_pool_fund(p_fund uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.funds f where f.id = p_fund and f.owner_id is null
  );
$$;

revoke all on function private.is_pool_fund(uuid) from public, anon;
grant execute on function private.is_pool_fund(uuid) to authenticated;

revoke all on table public.fund_contributions from anon, authenticated;
grant select, delete on table public.fund_contributions to authenticated;
grant insert (fund_id, trip_id, user_id, amount) on table public.fund_contributions to authenticated;
grant update (amount) on table public.fund_contributions to authenticated;

alter table public.fund_contributions enable row level security;

drop policy if exists "넣은 돈은 메이트가 본다" on public.fund_contributions;
create policy "넣은 돈은 메이트가 본다" on public.fund_contributions
  for select to authenticated
  using (private.is_trip_member(trip_id));

drop policy if exists "넣은 돈을 적는다" on public.fund_contributions;
create policy "넣은 돈을 적는다" on public.fund_contributions
  for insert to authenticated
  with check (
    private.can_edit_trip(trip_id)
    and private.is_pool_fund(fund_id)
    and exists (
      select 1 from public.members m
      where m.trip_id = fund_contributions.trip_id and m.user_id = fund_contributions.user_id
    )
  );

drop policy if exists "넣은 돈을 고친다" on public.fund_contributions;
create policy "넣은 돈을 고친다" on public.fund_contributions
  for update to authenticated
  using (private.can_edit_trip(trip_id))
  with check (private.can_edit_trip(trip_id));

drop policy if exists "넣은 돈을 지운다" on public.fund_contributions;
create policy "넣은 돈을 지운다" on public.fund_contributions
  for delete to authenticated
  using (private.can_edit_trip(trip_id));
