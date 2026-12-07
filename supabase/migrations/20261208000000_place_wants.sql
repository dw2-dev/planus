-- 가고 싶어요(place_wants): 가고 싶은 곳에 메이트마다 "나도 가고 싶어요"를 누른다.
-- Supabase 웹사이트의 SQL Editor에 통째로 붙여 넣고 Run을 누른다. 여러 번 실행해도 된다.
-- 앞의 파일들(…000000 ~ 20261207030000)을 먼저 실행해 둬야 한다.
--
-- 서버에 두는 것: "누가 어느 장소에 눌렀는지"와 누른 시각뿐이다. 글이나 점수는 없다.
--
-- 지키는 것
--   1. 그 여행의 메이트만 본다.
--   2. 내 표시만 켜고 끈다. "보기만" 메이트도 자기 표시는 남길 수 있다.
--   3. 장소가 지워지면 표시도 같이 지워진다. 여행에서 나가면 그 사람의 표시도 지운다.
--
-- 이 표는 places에만 잇는다. trips나 members에 바로 이으면 Supabase가 여행과 메이트 사이의
-- 길을 여러 개로 보고 여행 목록 읽기를 거절할 수 있어서, 나간 사람의 표시는 트리거로 지운다.

create table if not exists public.place_wants (
  place_id uuid not null,
  trip_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (place_id, user_id),
  constraint place_wants_place_fkey foreign key (place_id, trip_id)
    references public.places (id, trip_id) on delete cascade
);

create index if not exists place_wants_trip_id_idx on public.place_wants (trip_id);
create index if not exists place_wants_user_id_idx on public.place_wants (user_id);

-- 여행에서 나가거나 내보내지면 그 사람이 그 여행에 남긴 표시를 지운다.
create or replace function private.drop_place_wants_of_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.place_wants w
  where w.trip_id = old.trip_id and w.user_id = old.user_id;
  return null;
end;
$$;

drop trigger if exists members_drop_place_wants on public.members;
create trigger members_drop_place_wants
  after delete on public.members
  for each row execute function private.drop_place_wants_of_member();

revoke all on function private.drop_place_wants_of_member() from public, anon, authenticated;

-- 권한: 꼭 필요한 것만 연다. 고치기(update)는 없다. 켜면 줄이 생기고 끄면 줄이 지워진다.
revoke all on table public.place_wants from anon, authenticated;
grant select, delete on table public.place_wants to authenticated;
grant insert (place_id, trip_id) on table public.place_wants to authenticated;

alter table public.place_wants enable row level security;

drop policy if exists "메이트만 가고 싶어요를 본다" on public.place_wants;
create policy "메이트만 가고 싶어요를 본다" on public.place_wants
  for select to authenticated
  using (private.is_trip_member(trip_id));

drop policy if exists "내 가고 싶어요만 켠다" on public.place_wants;
create policy "내 가고 싶어요만 켠다" on public.place_wants
  for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_trip_member(trip_id));

drop policy if exists "내 가고 싶어요만 끈다" on public.place_wants;
create policy "내 가고 싶어요만 끈다" on public.place_wants
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- Supabase가 표가 새로 생긴 것을 바로 알게 한다.
notify pgrst, 'reload schema';
