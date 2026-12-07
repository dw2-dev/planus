-- 메이트 내보내기, 초대 코드 새로 만들기, 날짜를 바꿨을 때의 "날짜 확인" 표시
-- Supabase 웹사이트의 SQL Editor에 통째로 붙여 넣고 Run을 누른다. 여러 번 실행해도 된다.
-- 앞의 다섯 파일(…000000 ~ …040000)을 먼저 실행해 둬야 한다.
--
-- 지키는 것
--   1. 메이트를 내보내는 것과 초대 코드를 새로 만드는 것은 여행을 만든 사람만 한다.
--   2. 메이트를 내보내면 초대 코드도 같이 바꾼다. 내보낸 사람이 알고 있던 코드로 다시 들어오지 못하게.
--   3. 만든 사람 자신은 내보낼 수 없다.
--   4. "날짜 확인" 표시는 서버가 붙이고, 끄는 것은 "함께 편집"인 메이트만 한다.

-- ---------------------------------------------------------------------------
-- 초대 코드 새로 만들기
-- ---------------------------------------------------------------------------

create or replace function public.reset_invite_code(p_trip uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
begin
  if not private.is_trip_owner(p_trip) then
    raise exception 'only the owner can change this' using errcode = '42501';
  end if;

  update public.trips t
  set invite_code = private.new_invite_code()
  where t.id = p_trip
  returning t.invite_code into v_code;

  return v_code;
end;
$$;

-- ---------------------------------------------------------------------------
-- 메이트 내보내기 (초대 코드도 같이 바뀐다. 새 코드를 돌려준다)
-- ---------------------------------------------------------------------------

create or replace function public.remove_member(p_trip uuid, p_user uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text;
begin
  if not private.is_trip_owner(p_trip) then
    raise exception 'only the owner can change this' using errcode = '42501';
  end if;

  -- 만든 사람(is_owner)은 지워지지 않는다. 이미 나간 사람이면 아무것도 지우지 않고 코드만 바꾼다.
  delete from public.members m
  where m.trip_id = p_trip and m.user_id = p_user and not m.is_owner;

  update public.trips t
  set invite_code = private.new_invite_code()
  where t.id = p_trip
  returning t.invite_code into v_code;

  return v_code;
end;
$$;

revoke all on function public.reset_invite_code(uuid) from public, anon;
revoke all on function public.remove_member(uuid, uuid) from public, anon;
grant execute on function public.reset_invite_code(uuid) to authenticated;
grant execute on function public.remove_member(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 날짜 확인: 가는 날을 옮기면 시간을 고정해 둔 일정(예약)에 표시를 붙인다
-- ---------------------------------------------------------------------------

alter table public.stops add column if not exists date_check boolean not null default false;

-- 끄는 것만 앱에서 한다. 누가 끌 수 있는지는 stops의 기존 규칙(함께 편집인 메이트)이 정한다.
grant update (date_check) on table public.stops to authenticated;

create or replace function private.flag_fixed_stops()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- 처음 날짜를 정할 때나 오는 날만 바꿀 때는 일정의 날짜가 그대로라 표시하지 않는다.
  if old.start_date is not null
     and new.start_date is not null
     and old.start_date <> new.start_date then
    update public.stops s
    set date_check = true
    where s.trip_id = new.id and s.time_fixed;
  end if;
  return null;
end;
$$;

drop trigger if exists trips_flag_fixed_stops on public.trips;
create trigger trips_flag_fixed_stops
  after update of start_date on public.trips
  for each row execute function private.flag_fixed_stops();

revoke all on function private.flag_fixed_stops() from public, anon, authenticated;
