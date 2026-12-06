-- 4단계: 일정 (가고 싶은 곳, 하루 타임라인, 플랜 B, 후기)
-- Supabase 웹사이트의 SQL Editor에 통째로 붙여 넣고 Run을 누른다. 여러 번 실행해도 된다.
-- 앞의 두 파일(…000000_trips_and_members, …010000_todos_and_packing)을 먼저 실행해 둬야 한다.
--
-- 지키는 것
--   1. 장소, 일정, 플랜 B, 후기는 그 여행의 메이트만 본다.
--   2. 장소, 일정, 플랜 B를 고치는 것은 "함께 편집"인 메이트만 한다.
--   3. 후기는 자기 것만 쓰고 고치고 지운다. "보기만"인 메이트도 자기 후기는 남길 수 있다.
--   4. 여행 기간을 줄이면 빠지는 날의 일정은 지워지고, 장소는 "가고 싶은 곳"에 그대로 남는다.

-- ---------------------------------------------------------------------------
-- 표
-- ---------------------------------------------------------------------------

-- 가고 싶은 곳(장소 보관함). 일정에 넣기 전에도, 넣은 뒤에도 여기 남는다.
create table if not exists public.places (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  -- 맛집, 카페, 관광처럼 짧은 분류
  category text not null default '' check (char_length(category) <= 20),
  -- 동네 이름
  area text not null default '' check (char_length(area) <= 40),
  -- 영업시간 메모. 예: 11:00–18:00
  hours_note text not null default '' check (char_length(hours_note) <= 100),
  -- 쉬는 요일. 0 일요일 … 6 토요일
  closed_days smallint[] not null default '{}'
    check (closed_days <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[] and cardinality(closed_days) <= 7),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  -- stops와 plan_bs가 (id, trip_id)를 함께 가리켜서 다른 여행의 장소가 섞이지 않게 한다.
  constraint places_id_trip_key unique (id, trip_id)
);

create index if not exists places_trip_id_idx on public.places (trip_id);

-- 하루 타임라인의 한 칸
create table if not exists public.stops (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  place_id uuid not null,
  -- 몇 일차. 날짜가 아니라 일차로 적어서, 여행 날짜를 바꾸면 그대로 따라간다.
  day smallint not null check (day between 1 and 366),
  -- 도착 시각. 비어 있으면 "시간 미정"
  arrive_time time,
  -- 머무는 시간(분)
  stay_minutes int check (stay_minutes between 0 and 1440),
  -- 예약이나 입장 시간이 있는 곳
  time_fixed boolean not null default false,
  memo text not null default '' check (char_length(memo) <= 200),
  -- 다음 장소까지 이동수단과 걸리는 시간(분). 직접 입력한다.
  next_mode text check (next_mode in ('walk', 'subway', 'bus', 'taxi', 'train', 'car')),
  next_minutes int check (next_minutes between 0 and 1440),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint stops_id_trip_key unique (id, trip_id),
  constraint stops_place_fkey foreign key (place_id, trip_id)
    references public.places (id, trip_id) on delete cascade
);

create index if not exists stops_trip_id_idx on public.stops (trip_id);

-- 플랜 B: 어느 일정 대신 어디로 갈지, 지금 바꿔 둔 상태인지
create table if not exists public.plan_bs (
  stop_id uuid primary key,
  trip_id uuid not null,
  place_id uuid not null,
  active boolean not null default false,
  created_at timestamptz not null default now(),
  constraint plan_bs_stop_fkey foreign key (stop_id, trip_id)
    references public.stops (id, trip_id) on delete cascade,
  constraint plan_bs_place_fkey foreign key (place_id, trip_id)
    references public.places (id, trip_id) on delete cascade
);

create index if not exists plan_bs_trip_id_idx on public.plan_bs (trip_id);

-- 후기: 어느 일정에 누가 남겼는지
create table if not exists public.reviews (
  stop_id uuid not null,
  trip_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- again: 또 갈래, ok: 괜찮았어, bad: 별로
  rating text not null check (rating in ('again', 'ok', 'bad')),
  comment text not null default '' check (char_length(comment) <= 200),
  updated_at timestamptz not null default now(),
  primary key (stop_id, user_id),
  constraint reviews_stop_fkey foreign key (stop_id, trip_id)
    references public.stops (id, trip_id) on delete cascade
);

create index if not exists reviews_trip_id_idx on public.reviews (trip_id);

-- ---------------------------------------------------------------------------
-- 도우미 함수
-- ---------------------------------------------------------------------------

-- 그 일차가 여행 기간 안인지. 날짜를 아직 안 정한 여행은 몇 일차든 받는다.
create or replace function private.day_in_trip(p_trip uuid, p_day int)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.trips t
    where t.id = p_trip
      and (t.start_date is null or p_day <= t.end_date - t.start_date + 1)
  );
$$;

-- 여행 기간을 줄이면 빠지는 날의 일정을 지운다. 장소는 "가고 싶은 곳"에 남는다.
create or replace function private.trim_stops_to_trip()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.start_date is not null and new.end_date is not null then
    delete from public.stops s
    where s.trip_id = new.id
      and s.day > new.end_date - new.start_date + 1;
  end if;
  return null;
end;
$$;

drop trigger if exists trips_trim_stops on public.trips;
create trigger trips_trim_stops
  after update of start_date, end_date on public.trips
  for each row execute function private.trim_stops_to_trip();

-- 후기를 고치면 고친 시각을 서버가 적는다.
create or replace function private.stamp_review_time()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists reviews_stamp_time on public.reviews;
create trigger reviews_stamp_time
  before update on public.reviews
  for each row execute function private.stamp_review_time();

revoke all on function private.trim_stops_to_trip() from public, anon, authenticated;
revoke all on function private.stamp_review_time() from public, anon, authenticated;
revoke all on function private.day_in_trip(uuid, int) from public, anon;
grant execute on function private.day_in_trip(uuid, int) to authenticated;

-- ---------------------------------------------------------------------------
-- 권한
-- ---------------------------------------------------------------------------

revoke all on table public.places from anon, authenticated;
revoke all on table public.stops from anon, authenticated;
revoke all on table public.plan_bs from anon, authenticated;
revoke all on table public.reviews from anon, authenticated;

grant select, delete on table public.places to authenticated;
grant insert (trip_id, name, category, area, hours_note, closed_days)
  on table public.places to authenticated;
grant update (name, category, area, hours_note, closed_days)
  on table public.places to authenticated;

grant select, delete on table public.stops to authenticated;
grant insert (trip_id, place_id, day, arrive_time, stay_minutes, time_fixed, memo, next_mode, next_minutes)
  on table public.stops to authenticated;
grant update (place_id, day, arrive_time, stay_minutes, time_fixed, memo, next_mode, next_minutes)
  on table public.stops to authenticated;

grant select, delete on table public.plan_bs to authenticated;
grant insert (stop_id, trip_id, place_id, active) on table public.plan_bs to authenticated;
grant update (place_id, active) on table public.plan_bs to authenticated;

grant select, delete on table public.reviews to authenticated;
grant insert (stop_id, trip_id, rating, comment) on table public.reviews to authenticated;
-- 누구의 후기인지(user_id)와 고친 시각은 앱에서 못 바꾼다.
grant update (rating, comment) on table public.reviews to authenticated;

-- ---------------------------------------------------------------------------
-- 줄 단위 규칙 (RLS)
-- ---------------------------------------------------------------------------

alter table public.places enable row level security;
alter table public.stops enable row level security;
alter table public.plan_bs enable row level security;
alter table public.reviews enable row level security;

-- 가고 싶은 곳 ----------------------------------------------------------------

drop policy if exists "메이트만 장소를 본다" on public.places;
create policy "메이트만 장소를 본다" on public.places
  for select to authenticated
  using (private.is_trip_member(trip_id));

drop policy if exists "편집할 수 있는 메이트가 장소를 넣는다" on public.places;
create policy "편집할 수 있는 메이트가 장소를 넣는다" on public.places
  for insert to authenticated
  with check (private.can_edit_trip(trip_id));

drop policy if exists "편집할 수 있는 메이트가 장소를 고친다" on public.places;
create policy "편집할 수 있는 메이트가 장소를 고친다" on public.places
  for update to authenticated
  using (private.can_edit_trip(trip_id))
  with check (private.can_edit_trip(trip_id));

drop policy if exists "편집할 수 있는 메이트가 장소를 지운다" on public.places;
create policy "편집할 수 있는 메이트가 장소를 지운다" on public.places
  for delete to authenticated
  using (private.can_edit_trip(trip_id));

-- 일정 -----------------------------------------------------------------------

drop policy if exists "메이트만 일정을 본다" on public.stops;
create policy "메이트만 일정을 본다" on public.stops
  for select to authenticated
  using (private.is_trip_member(trip_id));

drop policy if exists "편집할 수 있는 메이트가 일정을 넣는다" on public.stops;
create policy "편집할 수 있는 메이트가 일정을 넣는다" on public.stops
  for insert to authenticated
  with check (private.can_edit_trip(trip_id) and private.day_in_trip(trip_id, day));

drop policy if exists "편집할 수 있는 메이트가 일정을 고친다" on public.stops;
create policy "편집할 수 있는 메이트가 일정을 고친다" on public.stops
  for update to authenticated
  using (private.can_edit_trip(trip_id))
  with check (private.can_edit_trip(trip_id) and private.day_in_trip(trip_id, day));

drop policy if exists "편집할 수 있는 메이트가 일정을 지운다" on public.stops;
create policy "편집할 수 있는 메이트가 일정을 지운다" on public.stops
  for delete to authenticated
  using (private.can_edit_trip(trip_id));

-- 플랜 B ---------------------------------------------------------------------

drop policy if exists "메이트만 플랜 B를 본다" on public.plan_bs;
create policy "메이트만 플랜 B를 본다" on public.plan_bs
  for select to authenticated
  using (private.is_trip_member(trip_id));

drop policy if exists "편집할 수 있는 메이트가 플랜 B를 넣는다" on public.plan_bs;
create policy "편집할 수 있는 메이트가 플랜 B를 넣는다" on public.plan_bs
  for insert to authenticated
  with check (private.can_edit_trip(trip_id));

drop policy if exists "편집할 수 있는 메이트가 플랜 B를 고친다" on public.plan_bs;
create policy "편집할 수 있는 메이트가 플랜 B를 고친다" on public.plan_bs
  for update to authenticated
  using (private.can_edit_trip(trip_id))
  with check (private.can_edit_trip(trip_id));

drop policy if exists "편집할 수 있는 메이트가 플랜 B를 지운다" on public.plan_bs;
create policy "편집할 수 있는 메이트가 플랜 B를 지운다" on public.plan_bs
  for delete to authenticated
  using (private.can_edit_trip(trip_id));

-- 후기 -----------------------------------------------------------------------

drop policy if exists "메이트만 후기를 본다" on public.reviews;
create policy "메이트만 후기를 본다" on public.reviews
  for select to authenticated
  using (private.is_trip_member(trip_id));

drop policy if exists "내 후기만 쓴다" on public.reviews;
create policy "내 후기만 쓴다" on public.reviews
  for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_trip_member(trip_id));

drop policy if exists "내 후기만 고친다" on public.reviews;
create policy "내 후기만 고친다" on public.reviews
  for update to authenticated
  using (user_id = (select auth.uid()) and private.is_trip_member(trip_id))
  with check (user_id = (select auth.uid()));

drop policy if exists "내 후기만 지운다" on public.reviews;
create policy "내 후기만 지운다" on public.reviews
  for delete to authenticated
  using (user_id = (select auth.uid()));
