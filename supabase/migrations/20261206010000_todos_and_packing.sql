-- 3단계: 준비 (사전 할 일과 짐 목록)
-- Supabase 웹사이트의 SQL Editor에 통째로 붙여 넣고 Run을 누른다. 여러 번 실행해도 된다.
-- 앞의 20261206000000_trips_and_members.sql을 먼저 실행해 둬야 한다.
--
-- 지키는 것
--   1. 할 일과 같이 보는 짐은 그 여행의 메이트만 본다. 고치는 것은 "함께 편집"인 메이트만 한다.
--   2. "나만 보는" 짐은 넣은 사람만 본다. 다른 메이트에게도, 여행을 만든 사람에게도 안 보인다.
--   3. 짐을 챙겼다는 체크는 자기 것만 넣고 뺄 수 있다. "보기만"인 메이트도 자기 체크는 할 수 있다.

-- ---------------------------------------------------------------------------
-- 표
-- ---------------------------------------------------------------------------

create table if not exists public.todos (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 60),
  memo text not null default '' check (char_length(memo) <= 200),
  -- 기한은 둘 중 하나만 쓴다. 둘 다 비면 기한 없음.
  --   due_days_before: 출발 며칠 전(출발일이 바뀌면 같이 옮겨진다)
  --   due_date: 날짜를 직접 고른 경우
  due_days_before int check (due_days_before between 0 and 365),
  due_date date,
  -- 담당. 비어 있으면 "같이"
  assignee_id uuid references auth.users (id) on delete set null,
  done boolean not null default false,
  done_by uuid references auth.users (id) on delete set null,
  done_at timestamptz,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint todos_one_due check (due_days_before is null or due_date is null)
);

create index if not exists todos_trip_id_idx on public.todos (trip_id);

create table if not exists public.packing_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  -- each: 모두 각자 챙기기, one: 한 명이 챙기기, private: 나만 보는 목록
  kind text not null check (kind in ('each', 'one', 'private')),
  -- one일 때 맡은 사람
  assignee_id uuid references auth.users (id) on delete set null,
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  -- packing_checks가 (id, trip_id)를 함께 가리켜서 체크가 다른 여행에 붙지 않게 한다.
  constraint packing_items_id_trip_key unique (id, trip_id)
);

create index if not exists packing_items_trip_id_idx on public.packing_items (trip_id);

-- 누가 어느 짐을 챙겼는지. 줄이 있으면 챙긴 것이다.
create table if not exists public.packing_checks (
  item_id uuid not null,
  trip_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  checked_at timestamptz not null default now(),
  primary key (item_id, user_id),
  constraint packing_checks_item_fkey foreign key (item_id, trip_id)
    references public.packing_items (id, trip_id) on delete cascade
);

create index if not exists packing_checks_trip_id_idx on public.packing_checks (trip_id);

-- ---------------------------------------------------------------------------
-- 도우미 함수
-- ---------------------------------------------------------------------------

-- 담당이나 맡을 사람으로 고른 사용자가 그 여행의 메이트인지
create or replace function private.is_member_of(p_trip uuid, p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.members m
    where m.trip_id = p_trip and m.user_id = p_user
  );
$$;

-- 할 일을 끝냈다고 표시하면 누가 언제 했는지 서버가 적는다.
create or replace function private.stamp_todo_done()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.done and not old.done then
    new.done_by := auth.uid();
    new.done_at := now();
  elsif not new.done then
    new.done_by := null;
    new.done_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists todos_stamp_done on public.todos;
create trigger todos_stamp_done
  before update on public.todos
  for each row execute function private.stamp_todo_done();

revoke all on function private.stamp_todo_done() from public, anon, authenticated;
revoke all on function private.is_member_of(uuid, uuid) from public, anon;
grant execute on function private.is_member_of(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 권한
-- ---------------------------------------------------------------------------

revoke all on table public.todos from anon, authenticated;
revoke all on table public.packing_items from anon, authenticated;
revoke all on table public.packing_checks from anon, authenticated;

grant select, delete on table public.todos to authenticated;
grant insert (trip_id, title, memo, due_days_before, due_date, assignee_id)
  on table public.todos to authenticated;
-- 누가 언제 끝냈는지(done_by, done_at)는 아래 트리거가 적는다. 앱에서는 못 바꾼다.
grant update (title, memo, due_days_before, due_date, assignee_id, done)
  on table public.todos to authenticated;

grant select, delete on table public.packing_items to authenticated;
grant insert (trip_id, name, kind, assignee_id) on table public.packing_items to authenticated;
-- 종류(kind)는 만든 뒤에 못 바꾼다. 나만 보던 것이 실수로 모두에게 보이지 않게.
grant update (name, assignee_id) on table public.packing_items to authenticated;

grant select, delete on table public.packing_checks to authenticated;
grant insert (item_id, trip_id) on table public.packing_checks to authenticated;

-- ---------------------------------------------------------------------------
-- 줄 단위 규칙 (RLS)
-- ---------------------------------------------------------------------------

alter table public.todos enable row level security;
alter table public.packing_items enable row level security;
alter table public.packing_checks enable row level security;

-- 할 일 ---------------------------------------------------------------------

drop policy if exists "메이트만 할 일을 본다" on public.todos;
create policy "메이트만 할 일을 본다" on public.todos
  for select to authenticated
  using (private.is_trip_member(trip_id));

drop policy if exists "편집할 수 있는 메이트가 할 일을 넣는다" on public.todos;
create policy "편집할 수 있는 메이트가 할 일을 넣는다" on public.todos
  for insert to authenticated
  with check (
    private.can_edit_trip(trip_id)
    and (assignee_id is null or private.is_member_of(trip_id, assignee_id))
  );

drop policy if exists "편집할 수 있는 메이트가 할 일을 고친다" on public.todos;
create policy "편집할 수 있는 메이트가 할 일을 고친다" on public.todos
  for update to authenticated
  using (private.can_edit_trip(trip_id))
  with check (
    private.can_edit_trip(trip_id)
    and (assignee_id is null or private.is_member_of(trip_id, assignee_id))
  );

drop policy if exists "편집할 수 있는 메이트가 할 일을 지운다" on public.todos;
create policy "편집할 수 있는 메이트가 할 일을 지운다" on public.todos
  for delete to authenticated
  using (private.can_edit_trip(trip_id));

-- 짐 -----------------------------------------------------------------------

drop policy if exists "메이트만 짐을 본다(나만 보는 짐은 나만)" on public.packing_items;
create policy "메이트만 짐을 본다(나만 보는 짐은 나만)" on public.packing_items
  for select to authenticated
  using (
    private.is_trip_member(trip_id)
    and (kind <> 'private' or created_by = (select auth.uid()))
  );

drop policy if exists "짐을 넣는다" on public.packing_items;
create policy "짐을 넣는다" on public.packing_items
  for insert to authenticated
  with check (
    case kind
      -- 나만 보는 짐은 보기만인 메이트도 넣을 수 있다.
      when 'private' then private.is_trip_member(trip_id) and assignee_id is null
      when 'one' then private.can_edit_trip(trip_id)
        and assignee_id is not null
        and private.is_member_of(trip_id, assignee_id)
      else private.can_edit_trip(trip_id) and assignee_id is null
    end
  );

drop policy if exists "짐을 고친다" on public.packing_items;
create policy "짐을 고친다" on public.packing_items
  for update to authenticated
  using (
    case kind
      when 'private' then private.is_trip_member(trip_id) and created_by = (select auth.uid())
      else private.can_edit_trip(trip_id)
    end
  )
  with check (
    case kind
      when 'private' then created_by = (select auth.uid()) and assignee_id is null
      when 'one' then assignee_id is not null and private.is_member_of(trip_id, assignee_id)
      else assignee_id is null
    end
  );

drop policy if exists "짐을 지운다" on public.packing_items;
create policy "짐을 지운다" on public.packing_items
  for delete to authenticated
  using (
    case kind
      when 'private' then private.is_trip_member(trip_id) and created_by = (select auth.uid())
      else private.can_edit_trip(trip_id)
    end
  );

-- 짐 체크 ------------------------------------------------------------------
-- 아래 규칙 안의 packing_items 조회에도 위의 규칙이 적용된다.
-- 그래서 볼 수 없는 짐(남의 "나만 보는" 짐)의 체크는 보이지도, 넣을 수도 없다.

drop policy if exists "볼 수 있는 짐의 체크만 본다" on public.packing_checks;
create policy "볼 수 있는 짐의 체크만 본다" on public.packing_checks
  for select to authenticated
  using (
    private.is_trip_member(trip_id)
    and exists (select 1 from public.packing_items i where i.id = item_id)
  );

drop policy if exists "내 체크만 넣는다" on public.packing_checks;
create policy "내 체크만 넣는다" on public.packing_checks
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and private.is_trip_member(trip_id)
    and exists (
      select 1 from public.packing_items i
      where i.id = item_id
        -- 한 명이 챙기는 짐은 맡은 사람만 체크한다.
        and (i.kind <> 'one' or i.assignee_id = (select auth.uid()))
    )
  );

drop policy if exists "내 체크만 뺀다" on public.packing_checks;
create policy "내 체크만 뺀다" on public.packing_checks
  for delete to authenticated
  using (user_id = (select auth.uid()));
