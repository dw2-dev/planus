-- 닉네임 규칙: 딱 한 글자, 그리고 같은 여행 안에서는 서로 달라야 한다
-- Supabase 웹사이트의 SQL Editor에 통째로 붙여 넣고 Run을 누른다. 여러 번 실행해도 된다.
-- 앞의 파일들(…000000 ~ 20261207010000)을 먼저 실행해 둬야 한다.
--
-- 지키는 것
--   1. 여행에 들어올 때(만들 때, 초대 코드로 참가할 때) 닉네임은 한 글자여야 한다.
--   2. 같은 여행에 이미 같은 글자를 쓰는 메이트가 있으면 들어올 수 없다(영문은 대소문자를 같게 본다).
--   3. 이 규칙이 생기기 전에 들어온 메이트의 긴 이름은 그대로 둔다(규칙은 새로 들어올 때만 본다).

create or replace function private.check_member_nickname()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- 이미 들어와 있는 사람이 다시 참가를 누른 경우: 아무것도 바뀌지 않으니 그냥 지나간다.
  if exists (
    select 1 from public.members m
    where m.trip_id = new.trip_id and m.user_id = new.user_id
  ) then
    return new;
  end if;

  new.nickname := btrim(new.nickname);

  if char_length(new.nickname) <> 1 then
    raise exception 'nickname must be one letter' using errcode = 'PN001';
  end if;

  -- 두 사람이 같은 글자로 동시에 들어와도 한 명씩 확인하게 그 여행 줄을 잠근다.
  perform 1 from public.trips t where t.id = new.trip_id for update;

  if exists (
    select 1 from public.members m
    where m.trip_id = new.trip_id and lower(m.nickname) = lower(new.nickname)
  ) then
    raise exception 'nickname is taken in this trip' using errcode = 'PN002';
  end if;

  return new;
end;
$$;

drop trigger if exists members_check_nickname on public.members;
create trigger members_check_nickname
  before insert on public.members
  for each row execute function private.check_member_nickname();

revoke all on function private.check_member_nickname() from public, anon, authenticated;
