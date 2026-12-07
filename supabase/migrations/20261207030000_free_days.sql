-- 가능한 날짜(free_days): 날짜를 못 정한 여행에서, 메이트마다 갈 수 있는 날을 여러 개 고른다
-- Supabase 웹사이트의 SQL Editor에 통째로 붙여 넣고 Run을 누른다. 여러 번 실행해도 된다.
-- 앞의 파일들(…000000 ~ 20261207020000)을 먼저 실행해 둬야 한다.
--
-- 지키는 것
--   1. 그 여행의 메이트만 본다. 저장하는 것은 날짜뿐이다(이유나 메모는 없다).
--   2. 내가 되는 날만 넣고 뺀다. "보기만" 메이트도 자기 날짜는 고를 수 있다.
--   3. 여행에서 나가거나 내보내지면 그 사람의 날짜도 같이 지워진다.
--   4. 여행 날짜를 정하는 것은 trips의 기존 규칙대로 "함께 편집"인 메이트만 한다.

-- trip_id는 trips에 따로 잇지 않고 members(여행, 사람)에만 잇는다.
-- trips와 members에 둘 다 이으면 Supabase가 이 표를 "여행과 메이트를 잇는 또 하나의 길"로 봐서,
-- 앱이 여행 목록을 읽을 때(trips 안에 members를 같이 읽을 때) 어느 길인지 몰라 오류를 낸다.
-- 여행을 지우면 members가 지워지고, 그러면 여기도 같이 지워지므로 따로 이을 필요가 없다.
create table if not exists public.free_days (
  trip_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day date not null,
  primary key (trip_id, user_id, day),
  constraint free_days_member_fkey foreign key (trip_id, user_id)
    references public.members (trip_id, user_id) on delete cascade
);

-- 이 파일의 예전 판을 이미 실행했다면 trips로 가는 연결이 남아 있다. 그것을 뗀다.
alter table public.free_days drop constraint if exists free_days_trip_id_fkey;

-- 권한: 꼭 필요한 것만 연다. 누구 날짜인지(user_id)는 서버가 채운다. 고치는 일은 없다(넣고 뺄 뿐).
revoke all on table public.free_days from anon, authenticated;
grant select, delete on table public.free_days to authenticated;
grant insert (trip_id, day) on table public.free_days to authenticated;

alter table public.free_days enable row level security;

drop policy if exists "메이트만 가능한 날짜를 본다" on public.free_days;
create policy "메이트만 가능한 날짜를 본다" on public.free_days
  for select to authenticated
  using (private.is_trip_member(trip_id));

drop policy if exists "내 가능한 날짜만 넣는다" on public.free_days;
create policy "내 가능한 날짜만 넣는다" on public.free_days
  for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_trip_member(trip_id));

drop policy if exists "내 가능한 날짜만 뺀다" on public.free_days;
create policy "내 가능한 날짜만 뺀다" on public.free_days
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- 바뀐 표 모양을 Supabase가 바로 다시 읽게 한다.
notify pgrst, 'reload schema';
