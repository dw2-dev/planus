/**
 * 가능한 날짜(free_days)를 서버에서 읽고 쓰고, 화면들이 함께 쓴다. 틀은 trip-store에 있다.
 * 서버에 올라가는 것은 "누가 어느 날에 되는지"뿐이고, 그 여행의 메이트만 본다.
 */
import { emptyDatePoll, type DatePoll } from '@/lib/date-poll';
import type { DateKey } from '@/lib/dates';
import { explainServerError, type ServerError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { createTripStore, type Loadable } from '@/lib/trip-store';

export type DatePollState = Loadable<DatePoll>;

const MISSING =
  '서버에 이 기능이 아직 없어요. supabase/migrations의 free_days SQL을 Supabase에서 실행해 주세요.';

function client() {
  if (!supabase) throw new Error('서버에 연결되지 않았어요');
  return supabase;
}

/** 나중에 더한 표라 서버에 아직 없을 수 있다. */
function isMissingTable(error: ServerError): boolean {
  return error.code === 'PGRST205' || error.code === '42P01';
}

function explain(error: ServerError): Error {
  if (isMissingTable(error)) return new Error(MISSING);
  if (error.code === '42501') return new Error('이 여행의 메이트만 날짜를 고를 수 있어요.');
  return explainServerError(error, '날짜');
}

async function fetchDatePoll(tripId: string): Promise<DatePoll> {
  const { data, error } = await client()
    .from('free_days')
    .select('user_id, day')
    .eq('trip_id', tripId);
  if (error) {
    // 표가 없으면 아직 아무도 안 고른 것으로 보여 주고, 저장할 때 무엇을 해야 하는지 알려 준다.
    if (isMissingTable(error)) return { days: [], missing: true };
    throw explain(error);
  }
  const rows = (data ?? []) as { user_id: string; day: string }[];
  return { days: rows.map((row) => ({ userId: row.user_id, day: row.day })), missing: false };
}

/** 내가 되는 날을 바꾼다. 빠진 날은 지우고 새로 고른 날은 넣는다. */
export async function saveMyFreeDays(
  tripId: string,
  userId: string,
  before: readonly DateKey[],
  after: readonly DateKey[],
): Promise<void> {
  const removed = before.filter((day) => !after.includes(day));
  const added = after.filter((day) => !before.includes(day));

  if (removed.length > 0) {
    const { error } = await client()
      .from('free_days')
      .delete()
      .eq('trip_id', tripId)
      .eq('user_id', userId)
      .in('day', removed);
    if (error) throw explain(error);
  }
  if (added.length > 0) {
    // 다른 기기에서 이미 넣은 날이 섞여 있어도 멈추지 않게, 있는 날은 그냥 넘어간다.
    const { error } = await client()
      .from('free_days')
      .upsert(
        added.map((day) => ({ trip_id: tripId, day })),
        { onConflict: 'trip_id,user_id,day', ignoreDuplicates: true },
      );
    if (error) throw explain(error);
  }
}

const store = createTripStore<DatePoll>('dates', fetchDatePoll, emptyDatePoll);

/** 내가 바꾼 뒤에 부른다: 내 화면을 새로 읽고, 다른 메이트에게 신호를 보낸다. */
export const datePollChanged = store.changed;

export function useDatePoll(tripId: string | undefined): DatePollState {
  return store.useStore(tripId);
}
