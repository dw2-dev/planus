-- 8단계: 계정 지우기
-- Supabase 웹사이트의 SQL Editor에 통째로 붙여 넣고 Run을 누른다. 여러 번 실행해도 된다.
-- 앞의 네 파일(…000000, …010000, …020000, …030000)을 먼저 실행해 둬야 한다.
--
-- 지키는 것
--   1. 자기 계정만 지울 수 있다. 누구를 지울지 받지 않고, 로그인한 사람 자신만 지운다.
--   2. 계정을 지우면 서버에 있던 그 사람의 것이 함께 지워진다(표마다 걸어 둔 on delete cascade).
--        - 내가 만든 여행: 메이트에게서도 사라진다.
--        - 다른 사람의 여행: 나는 메이트에서 빠지고, 내가 적은 할 일·짐·일정·지출도 지워진다.
--        - 이메일을 연결했다면 그 이메일 주소도 지워진다.
--   3. 로그인하지 않은 사람(anon)은 부를 수 없다.

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null then
    raise exception '로그인한 사람만 계정을 지울 수 있다' using errcode = '42501';
  end if;

  delete from auth.users where id = v_me;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
