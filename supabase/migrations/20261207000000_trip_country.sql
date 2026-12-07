-- 여행의 나라(country)와, 여행을 만들 때 통화·나라를 같이 정하기
-- Supabase 웹사이트의 SQL Editor에 통째로 붙여 넣고 Run을 누른다. 여러 번 실행해도 된다.
-- 앞의 파일들(…000000 ~ …060000)을 먼저 실행해 둬야 한다.
--
-- 지키는 것
--   1. 나라는 두 글자 코드(JP, KR …)만 담는다. 모르면 비워 둔다.
--   2. 나라를 고치는 것은 여행을 고칠 수 있는 메이트만 한다(trips의 기존 규칙 그대로).
--   3. 예전 create_trip(7칸)은 그대로 둔다. 예전 앱도 계속 여행을 만들 수 있다.

alter table public.trips
  add column if not exists country text check (country is null or country ~ '^[A-Z]{2}$');

grant update (country) on table public.trips to authenticated;

-- 여행을 만들면서 통화와 나라를 같이 정한다. 만든 사람이 첫 메이트가 된다.
create or replace function public.create_trip(
  p_name text,
  p_place text,
  p_start_date date,
  p_end_date date,
  p_color text,
  p_money_mode text,
  p_nickname text,
  p_currency text,
  p_country text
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

  insert into public.trips
    (name, place, start_date, end_date, color, money_mode, currency, country, invite_code, created_by)
  values (
    btrim(p_name),
    btrim(coalesce(p_place, '')),
    p_start_date,
    p_end_date,
    p_color,
    p_money_mode,
    coalesce(nullif(btrim(p_currency), ''), 'KRW'),
    nullif(btrim(p_country), ''),
    private.new_invite_code(),
    v_user
  )
  returning id into v_trip;

  insert into public.members (trip_id, user_id, nickname, is_owner, can_edit)
  values (v_trip, v_user, btrim(p_nickname), true, true);

  return v_trip;
end;
$$;

revoke all on function public.create_trip(text, text, date, date, text, text, text, text, text)
  from public, anon;
grant execute on function public.create_trip(text, text, date, date, text, text, text, text, text)
  to authenticated;
