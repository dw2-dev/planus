-- 2단계: 여행(trips)과 참여(members)
-- Supabase 대시보드의 SQL Editor에 통째로 붙여 넣고 Run을 누른다. 여러 번 실행해도 된다.
--
-- 지키는 것
--   1. 여행과 메이트는 그 여행에 참여한 사람만 볼 수 있다.
--   2. 여행을 만들고 참여하는 일은 아래 함수로만 한다(표에 직접 넣을 수 없다).
--   3. 초대 코드는 서버가 만들고, 앱에서는 바꿀 수 없다.

-- ---------------------------------------------------------------------------
-- 표
-- ---------------------------------------------------------------------------

create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 40),
  place text not null default '' check (char_length(place) <= 60),
  -- 날짜를 아직 못 정한 여행은 둘 다 비워 둔다.
  start_date date,
  end_date date,
  color text not null default '#2A5FD0' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  -- pool: 공금 모아서, split: 각자 내고 정산
  money_mode text not null default 'split' check (money_mode in ('pool', 'split')),
  currency text not null default 'KRW' check (currency ~ '^[A-Z]{3}$'),
  daily_budget numeric check (daily_budget is null or daily_budget >= 0),
  invite_code text not null unique,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint trips_dates_together check ((start_date is null) = (end_date is null)),
  constraint trips_dates_order check (end_date >= start_date)
);

create table if not exists public.members (
  trip_id uuid not null references public.trips (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  nickname text not null check (char_length(nickname) between 1 and 20),
  is_owner boolean not null default false,
  can_edit boolean not null default true,
  joined_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);

create index if not exists members_user_id_idx on public.members (user_id);

-- ---------------------------------------------------------------------------
-- 규칙에서 쓰는 도우미 함수 (앱에서 직접 부를 수 없는 private 스키마에 둔다)
-- ---------------------------------------------------------------------------

create schema if not exists private;

create or replace function private.is_trip_member(p_trip uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.members m
    where m.trip_id = p_trip and m.user_id = (select auth.uid())
  );
$$;

create or replace function private.can_edit_trip(p_trip uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.members m
    where m.trip_id = p_trip and m.user_id = (select auth.uid()) and m.can_edit
  );
$$;

create or replace function private.is_trip_owner(p_trip uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.members m
    where m.trip_id = p_trip and m.user_id = (select auth.uid()) and m.is_owner
  );
$$;

-- 초대 코드 8자. 헷갈리는 글자(0, O, 1, I, L)는 뺀다.
create or replace function private.new_invite_code()
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  bytes bytea;
  code text;
  i int;
begin
  loop
    -- gen_random_uuid는 암호용 난수로 만든다. 버전 표시가 섞인 6, 8번째 바이트는 쓰지 않는다.
    bytes := uuid_send(gen_random_uuid());
    code := '';
    foreach i in array array[0, 1, 2, 3, 4, 5, 10, 11] loop
      code := code || substr(alphabet, (get_byte(bytes, i) % length(alphabet)) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.trips t where t.invite_code = code);
  end loop;
  return code;
end;
$$;

-- 사람이 친 초대 코드를 저장된 모양으로 바꾼다(소문자, 띄어쓰기, 줄표 허용).
create or replace function private.clean_invite_code(p_code text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9]', '', 'g');
$$;

-- ---------------------------------------------------------------------------
-- 앱이 부르는 함수
-- ---------------------------------------------------------------------------

-- 여행을 만들고, 만든 사람을 첫 메이트로 넣는다.
create or replace function public.create_trip(
  p_name text,
  p_place text,
  p_start_date date,
  p_end_date date,
  p_color text,
  p_money_mode text,
  p_nickname text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_trip uuid;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;

  insert into public.trips (name, place, start_date, end_date, color, money_mode, invite_code, created_by)
  values (
    btrim(p_name),
    btrim(coalesce(p_place, '')),
    p_start_date,
    p_end_date,
    p_color,
    p_money_mode,
    private.new_invite_code(),
    v_user
  )
  returning id into v_trip;

  insert into public.members (trip_id, user_id, nickname, is_owner, can_edit)
  values (v_trip, v_user, btrim(p_nickname), true, true);

  return v_trip;
end;
$$;

-- 초대 코드로 여행을 미리 본다(참여하기 전에 이름과 날짜를 보여 주려고).
create or replace function public.find_trip_by_code(p_code text)
returns table (
  id uuid,
  name text,
  place text,
  start_date date,
  end_date date,
  color text,
  owner_nickname text,
  member_count int,
  already_member boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    t.id,
    t.name,
    t.place,
    t.start_date,
    t.end_date,
    t.color,
    (select m.nickname from public.members m where m.trip_id = t.id and m.is_owner limit 1),
    (select count(*)::int from public.members m where m.trip_id = t.id),
    exists (
      select 1 from public.members m
      where m.trip_id = t.id and m.user_id = (select auth.uid())
    )
  from public.trips t
  where (select auth.uid()) is not null
    and t.invite_code = private.clean_invite_code(p_code);
$$;

-- 초대 코드로 참여한다. 이미 참여한 여행이면 그대로 둔다.
create or replace function public.join_trip(p_code text, p_nickname text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_trip uuid;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '28000';
  end if;

  select t.id into v_trip
  from public.trips t
  where t.invite_code = private.clean_invite_code(p_code);

  if v_trip is null then
    raise exception 'invite code not found' using errcode = 'P0002';
  end if;

  insert into public.members (trip_id, user_id, nickname)
  values (v_trip, v_user, btrim(p_nickname))
  on conflict (trip_id, user_id) do nothing;

  return v_trip;
end;
$$;

-- 만든 사람이 다른 메이트를 "함께 편집" 또는 "보기만"으로 바꾼다.
create or replace function public.set_member_can_edit(p_trip uuid, p_user uuid, p_can_edit boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_trip_owner(p_trip) then
    raise exception 'only the owner can change this' using errcode = '42501';
  end if;

  update public.members m
  set can_edit = p_can_edit
  where m.trip_id = p_trip and m.user_id = p_user and not m.is_owner;
end;
$$;

-- ---------------------------------------------------------------------------
-- 권한: 꼭 필요한 것만 연다
-- ---------------------------------------------------------------------------

revoke all on schema private from public, anon;
grant usage on schema private to authenticated;
revoke all on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_trip_member(uuid) to authenticated;
grant execute on function private.can_edit_trip(uuid) to authenticated;
grant execute on function private.is_trip_owner(uuid) to authenticated;

revoke all on function public.create_trip(text, text, date, date, text, text, text) from public, anon;
revoke all on function public.find_trip_by_code(text) from public, anon;
revoke all on function public.join_trip(text, text) from public, anon;
revoke all on function public.set_member_can_edit(uuid, uuid, boolean) from public, anon;
grant execute on function public.create_trip(text, text, date, date, text, text, text) to authenticated;
grant execute on function public.find_trip_by_code(text) to authenticated;
grant execute on function public.join_trip(text, text) to authenticated;
grant execute on function public.set_member_can_edit(uuid, uuid, boolean) to authenticated;

revoke all on table public.trips from anon, authenticated;
revoke all on table public.members from anon, authenticated;
grant select, delete on table public.trips to authenticated;
-- 초대 코드와 만든 사람은 앱에서 바꿀 수 없다.
grant update (name, place, start_date, end_date, color, money_mode, currency, daily_budget)
  on table public.trips to authenticated;
grant select, delete on table public.members to authenticated;

-- ---------------------------------------------------------------------------
-- 줄 단위 규칙 (RLS)
-- ---------------------------------------------------------------------------

alter table public.trips enable row level security;
alter table public.members enable row level security;

drop policy if exists "참여한 사람만 여행을 본다" on public.trips;
create policy "참여한 사람만 여행을 본다" on public.trips
  for select to authenticated
  using (private.is_trip_member(id));

drop policy if exists "편집할 수 있는 사람만 여행을 고친다" on public.trips;
create policy "편집할 수 있는 사람만 여행을 고친다" on public.trips
  for update to authenticated
  using (private.can_edit_trip(id))
  with check (private.can_edit_trip(id));

drop policy if exists "만든 사람만 여행을 지운다" on public.trips;
create policy "만든 사람만 여행을 지운다" on public.trips
  for delete to authenticated
  using (private.is_trip_owner(id));

drop policy if exists "같은 여행의 메이트만 서로 본다" on public.members;
create policy "같은 여행의 메이트만 서로 본다" on public.members
  for select to authenticated
  using (private.is_trip_member(trip_id));

-- 만든 사람은 나갈 수 없다(여행을 지워야 한다).
drop policy if exists "내가 여행에서 나간다" on public.members;
create policy "내가 여행에서 나간다" on public.members
  for delete to authenticated
  using (user_id = (select auth.uid()) and not is_owner);
