-- 지출에 남기는 후기(expense_reviews): 먹은 것, 산 것에 각자 한마디
-- Supabase 웹사이트의 SQL Editor에 통째로 붙여 넣고 Run을 누른다. 여러 번 실행해도 된다.
-- 앞의 파일들(…000000 ~ 20261207000000)을 먼저 실행해 둬야 한다.
--
-- 지키는 것 (일정의 후기 reviews와 같은 규칙)
--   1. 그 여행의 메이트만 본다.
--   2. 내 후기만 쓰고, 고치고, 지운다. "보기만" 메이트도 자기 후기는 남길 수 있다.
--   3. 지출이 지워지면 후기도 같이 지워진다.

create table if not exists public.expense_reviews (
  expense_id uuid not null,
  trip_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- again: 또 먹을래(또 할래), ok: 괜찮았어, bad: 별로
  rating text not null check (rating in ('again', 'ok', 'bad')),
  comment text not null default '' check (char_length(comment) <= 200),
  updated_at timestamptz not null default now(),
  primary key (expense_id, user_id),
  constraint expense_reviews_expense_fkey foreign key (expense_id, trip_id)
    references public.expenses (id, trip_id) on delete cascade
);

create index if not exists expense_reviews_trip_id_idx on public.expense_reviews (trip_id);

create or replace function private.stamp_expense_review_time()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists expense_reviews_stamp_time on public.expense_reviews;
create trigger expense_reviews_stamp_time
  before update on public.expense_reviews
  for each row execute function private.stamp_expense_review_time();

revoke all on function private.stamp_expense_review_time() from public, anon, authenticated;

-- 권한: 꼭 필요한 것만 연다. 누구 후기인지(user_id)와 어느 여행인지(trip_id)는 고칠 수 없다.
revoke all on table public.expense_reviews from anon, authenticated;
grant select, delete on table public.expense_reviews to authenticated;
grant insert (expense_id, trip_id, rating, comment) on table public.expense_reviews to authenticated;
grant update (rating, comment) on table public.expense_reviews to authenticated;

alter table public.expense_reviews enable row level security;

drop policy if exists "메이트만 지출 후기를 본다" on public.expense_reviews;
create policy "메이트만 지출 후기를 본다" on public.expense_reviews
  for select to authenticated
  using (private.is_trip_member(trip_id));

drop policy if exists "내 지출 후기만 쓴다" on public.expense_reviews;
create policy "내 지출 후기만 쓴다" on public.expense_reviews
  for insert to authenticated
  with check (user_id = (select auth.uid()) and private.is_trip_member(trip_id));

drop policy if exists "내 지출 후기만 고친다" on public.expense_reviews;
create policy "내 지출 후기만 고친다" on public.expense_reviews
  for update to authenticated
  using (user_id = (select auth.uid()) and private.is_trip_member(trip_id))
  with check (user_id = (select auth.uid()));

drop policy if exists "내 지출 후기만 지운다" on public.expense_reviews;
create policy "내 지출 후기만 지운다" on public.expense_reviews
  for delete to authenticated
  using (user_id = (select auth.uid()));
