/** 일정: 가고 싶은 곳, 하루 타임라인, 플랜 B, 후기. 서버와 주고받는 것과 화면에 쓸 계산. */
import { addDays, diffDays, weekdayName, weekdayOf, type DateKey } from '@/lib/dates';
import { explainServerError, type ServerError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

export type Place = {
  id: string;
  tripId: string;
  name: string;
  /** 맛집, 카페처럼 짧은 분류. 없으면 빈 글자 */
  category: string;
  area: string;
  /** 영업시간 메모. 예: 11:00–18:00 */
  hoursNote: string;
  /** 쉬는 요일. 0 일요일 … 6 토요일 */
  closedDays: number[];
  createdAt: string;
};

export type PlaceInput = Pick<Place, 'name' | 'category' | 'area' | 'hoursNote' | 'closedDays'>;

export type MoveMode = 'walk' | 'subway' | 'bus' | 'taxi' | 'train' | 'car';

export type Stop = {
  id: string;
  tripId: string;
  placeId: string;
  /** 몇 일차(1부터) */
  day: number;
  /** 'HH:MM'. 없으면 시간 미정 */
  arriveTime: string | null;
  stayMinutes: number | null;
  timeFixed: boolean;
  /** 여행 날짜가 옮겨져서 예약 날짜를 다시 봐야 한다(시간 고정 일정에만 서버가 붙인다) */
  dateCheck: boolean;
  memo: string;
  /** 다음 장소까지 */
  nextMode: MoveMode | null;
  nextMinutes: number | null;
  createdAt: string;
};

export type StopInput = Pick<
  Stop,
  | 'placeId'
  | 'day'
  | 'arriveTime'
  | 'stayMinutes'
  | 'timeFixed'
  | 'memo'
  | 'nextMode'
  | 'nextMinutes'
>;

export type PlanB = { stopId: string; placeId: string; active: boolean };

export type Rating = 'again' | 'ok' | 'bad';

export type Review = {
  stopId: string;
  userId: string;
  rating: Rating;
  comment: string;
  updatedAt: string;
};

/** 가고 싶어요: 누가 어느 장소에 눌렀는지 */
export type Want = { placeId: string; userId: string };

export type Plan = {
  places: Place[];
  stops: Stop[];
  planBs: PlanB[];
  reviews: Review[];
  wants: Want[];
};

export const emptyPlan: Plan = { places: [], stops: [], planBs: [], reviews: [], wants: [] };

// ---------------------------------------------------------------------------
// 서버
// ---------------------------------------------------------------------------

function client() {
  if (!supabase) throw new Error('서버에 연결되지 않았어요');
  return supabase;
}

/** 서버가 준 오류를 사람이 읽을 말로 바꾼다. */
function explain(error: ServerError): Error {
  return explainServerError(error, '일정');
}

/** 표가 서버에 아직 없을 때의 오류인지 */
function isMissingTable(error: ServerError): boolean {
  return error.code === 'PGRST205' || error.code === '42P01';
}

/** 규칙에 막히면 오류 없이 0줄이 돌아온다. 그때 알려 줄 말 */
const READ_ONLY = '보기만 할 수 있는 여행이라 바꿀 수 없어요.';

type PlaceRow = {
  id: string;
  trip_id: string;
  name: string;
  category: string;
  area: string;
  hours_note: string;
  closed_days: number[] | null;
  created_at: string;
};

type StopRow = {
  id: string;
  trip_id: string;
  place_id: string;
  day: number;
  arrive_time: string | null;
  stay_minutes: number | null;
  time_fixed: boolean;
  /** 나중에 더한 칸이라 서버에 아직 없을 수 있다 */
  date_check?: boolean;
  memo: string;
  next_mode: MoveMode | null;
  next_minutes: number | null;
  created_at: string;
};

const STOP_COLUMNS =
  'id, trip_id, place_id, day, arrive_time, stay_minutes, time_fixed, memo, next_mode, next_minutes, created_at';

/** 일정을 읽는다. date_check 칸이 서버에 아직 없으면(SQL을 덜 실행했으면) 그 칸 없이 다시 읽는다. */
async function fetchStops(tripId: string) {
  const db = client();
  const first = await db
    .from('stops')
    .select(`${STOP_COLUMNS}, date_check`)
    .eq('trip_id', tripId)
    .order('created_at');
  if (first.error?.code !== '42703') return first;
  return db.from('stops').select(STOP_COLUMNS).eq('trip_id', tripId).order('created_at');
}

export async function fetchPlan(tripId: string): Promise<Plan> {
  const db = client();
  const [places, stops, planBs, reviews, wants] = await Promise.all([
    db
      .from('places')
      .select('id, trip_id, name, category, area, hours_note, closed_days, created_at')
      .eq('trip_id', tripId)
      .order('created_at'),
    fetchStops(tripId),
    db.from('plan_bs').select('stop_id, place_id, active').eq('trip_id', tripId),
    db
      .from('reviews')
      .select('stop_id, user_id, rating, comment, updated_at')
      .eq('trip_id', tripId),
    db.from('place_wants').select('place_id, user_id').eq('trip_id', tripId),
  ]);
  if (places.error) throw explain(places.error);
  if (stops.error) throw explain(stops.error);
  if (planBs.error) throw explain(planBs.error);
  if (reviews.error) throw explain(reviews.error);
  // 나중에 더한 표라 서버에 아직 없을 수 있다. 그때는 아무도 안 누른 것으로 본다.
  if (wants.error && !isMissingTable(wants.error)) throw explain(wants.error);

  return {
    places: (places.data as PlaceRow[]).map((row) => ({
      id: row.id,
      tripId: row.trip_id,
      name: row.name,
      category: row.category,
      area: row.area,
      hoursNote: row.hours_note,
      closedDays: row.closed_days ?? [],
      createdAt: row.created_at,
    })),
    stops: (stops.data as StopRow[]).map((row) => ({
      id: row.id,
      tripId: row.trip_id,
      placeId: row.place_id,
      day: row.day,
      // 서버는 '09:30:00'으로 준다.
      arriveTime: row.arrive_time ? row.arrive_time.slice(0, 5) : null,
      stayMinutes: row.stay_minutes,
      timeFixed: row.time_fixed,
      dateCheck: row.time_fixed && row.date_check === true,
      memo: row.memo,
      nextMode: row.next_mode,
      nextMinutes: row.next_minutes,
      createdAt: row.created_at,
    })),
    planBs: (planBs.data as { stop_id: string; place_id: string; active: boolean }[]).map(
      (row) => ({
        stopId: row.stop_id,
        placeId: row.place_id,
        active: row.active,
      }),
    ),
    reviews: (
      reviews.data as {
        stop_id: string;
        user_id: string;
        rating: Rating;
        comment: string;
        updated_at: string;
      }[]
    ).map((row) => ({
      stopId: row.stop_id,
      userId: row.user_id,
      rating: row.rating,
      comment: row.comment,
      updatedAt: row.updated_at,
    })),
    wants: ((wants.data ?? []) as { place_id: string; user_id: string }[]).map((row) => ({
      placeId: row.place_id,
      userId: row.user_id,
    })),
  };
}

function placeColumns(input: PlaceInput) {
  return {
    name: input.name.trim(),
    category: input.category.trim(),
    area: input.area.trim(),
    hours_note: input.hoursNote.trim(),
    closed_days: [...input.closedDays].sort(),
  };
}

/** 가고 싶은 곳을 넣고 그 번호를 돌려준다. */
export async function addPlace(tripId: string, input: PlaceInput): Promise<string> {
  const { data, error } = await client()
    .from('places')
    .insert({ trip_id: tripId, ...placeColumns(input) })
    .select('id')
    .single();
  if (error) throw explain(error);
  return (data as { id: string }).id;
}

export async function updatePlace(id: string, input: PlaceInput): Promise<void> {
  const { data, error } = await client()
    .from('places')
    .update(placeColumns(input))
    .eq('id', id)
    .select('id');
  if (error) throw explain(error);
  if (!data || data.length === 0) throw new Error(READ_ONLY);
}

/** 장소를 지우면 그 장소가 들어간 일정도 서버에서 같이 지워진다. */
export async function deletePlace(id: string): Promise<void> {
  const { data, error } = await client().from('places').delete().eq('id', id).select('id');
  if (error) throw explain(error);
  if (!data || data.length === 0) throw new Error(READ_ONLY);
}

function stopColumns(input: StopInput) {
  return {
    place_id: input.placeId,
    day: input.day,
    arrive_time: input.arriveTime,
    stay_minutes: input.stayMinutes,
    time_fixed: input.timeFixed,
    memo: input.memo.trim(),
    next_mode: input.nextMode,
    next_minutes: input.nextMode ? input.nextMinutes : null,
  };
}

export async function addStop(tripId: string, input: StopInput): Promise<string> {
  const { data, error } = await client()
    .from('stops')
    .insert({ trip_id: tripId, ...stopColumns(input) })
    .select('id')
    .single();
  if (error) throw explain(error);
  return (data as { id: string }).id;
}

export async function updateStop(id: string, input: StopInput): Promise<void> {
  const { data, error } = await client()
    .from('stops')
    .update(stopColumns(input))
    .eq('id', id)
    .select('id');
  if (error) throw explain(error);
  if (!data || data.length === 0) throw new Error(READ_ONLY);
}

/** "날짜 확인" 표시를 끈다(예약 날짜를 확인했다는 뜻). */
export async function confirmStopDate(id: string): Promise<void> {
  const { data, error } = await client()
    .from('stops')
    .update({ date_check: false })
    .eq('id', id)
    .select('id');
  if (error) throw explain(error);
  if (!data || data.length === 0) throw new Error(READ_ONLY);
}

export async function deleteStop(id: string): Promise<void> {
  const { data, error } = await client().from('stops').delete().eq('id', id).select('id');
  if (error) throw explain(error);
  if (!data || data.length === 0) throw new Error(READ_ONLY);
}

/** 그 일정의 플랜 B 장소를 정한다. placeId가 없으면 플랜 B를 없앤다. */
export async function setPlanB(
  stop: Pick<Stop, 'id' | 'tripId'>,
  placeId: string | null,
): Promise<void> {
  const db = client();
  if (!placeId) {
    const { error } = await db.from('plan_bs').delete().eq('stop_id', stop.id);
    if (error) throw explain(error);
    return;
  }
  const updated = await db
    .from('plan_bs')
    .update({ place_id: placeId })
    .eq('stop_id', stop.id)
    .select('stop_id');
  if (updated.error) throw explain(updated.error);
  if (updated.data && updated.data.length > 0) return;
  const { error } = await db
    .from('plan_bs')
    .insert({ stop_id: stop.id, trip_id: stop.tripId, place_id: placeId });
  if (error) throw explain(error);
}

/** 하루를 통째로 플랜 B로 바꾸거나 되돌린다. 메이트 모두에게 같이 바뀐다. */
export async function setPlanBActive(stopIds: string[], active: boolean): Promise<void> {
  if (stopIds.length === 0) return;
  const { data, error } = await client()
    .from('plan_bs')
    .update({ active })
    .in('stop_id', stopIds)
    .select('stop_id');
  if (error) throw explain(error);
  if (!data || data.length === 0) throw new Error(READ_ONLY);
}

/** 내 후기를 남기거나 고친다. */
export async function saveReview(
  stop: Pick<Stop, 'id' | 'tripId'>,
  userId: string,
  rating: Rating,
  comment: string,
): Promise<void> {
  const db = client();
  const updated = await db
    .from('reviews')
    .update({ rating, comment: comment.trim() })
    .eq('stop_id', stop.id)
    .eq('user_id', userId)
    .select('stop_id');
  if (updated.error) throw explain(updated.error);
  if (updated.data && updated.data.length > 0) return;
  const { error } = await db
    .from('reviews')
    .insert({ stop_id: stop.id, trip_id: stop.tripId, rating, comment: comment.trim() });
  if (error) throw explain(error);
}

export async function deleteReview(stopId: string, userId: string): Promise<void> {
  const { error } = await client()
    .from('reviews')
    .delete()
    .eq('stop_id', stopId)
    .eq('user_id', userId);
  if (error) throw explain(error);
}

const WANTS_MISSING = new Error(
  '서버에 이 기능이 아직 없어요. supabase/migrations의 place_wants SQL을 Supabase에서 실행해 주세요.',
);

/** 그 장소에 내 "가고 싶어요"를 켜거나 끈다. 보기만 하는 메이트도 할 수 있다. */
export async function setWant(
  place: Pick<Place, 'id' | 'tripId'>,
  userId: string,
  want: boolean,
): Promise<void> {
  const db = client();
  if (!want) {
    const { error } = await db
      .from('place_wants')
      .delete()
      .eq('place_id', place.id)
      .eq('user_id', userId);
    if (error) throw isMissingTable(error) ? WANTS_MISSING : explain(error);
    return;
  }
  const { error } = await db
    .from('place_wants')
    .insert({ place_id: place.id, trip_id: place.tripId });
  // 23505: 이미 켜져 있다(다른 폰에서 눌렀거나 두 번 눌렀다). 원하는 대로 된 것이다.
  if (error && error.code !== '23505') {
    throw isMissingTable(error) ? WANTS_MISSING : explain(error);
  }
}

// ---------------------------------------------------------------------------
// 계산
// ---------------------------------------------------------------------------

/**
 * 그 장소에 "가고 싶어요"를 누른 사람. 지금 메이트인 사람만, members의 순서대로 돌려준다
 * (나간 사람의 표시가 서버에 남아 있어도 세지 않는다).
 */
export function wantersOf<M extends { userId: string }>(
  placeId: string,
  wants: Want[],
  members: M[],
): M[] {
  const ids = new Set(wants.filter((w) => w.placeId === placeId).map((w) => w.userId));
  return members.filter((m) => ids.has(m.userId));
}

export const moveModes: { key: MoveMode; label: string }[] = [
  { key: 'walk', label: '걸어서' },
  { key: 'subway', label: '지하철' },
  { key: 'bus', label: '버스' },
  { key: 'taxi', label: '택시' },
  { key: 'train', label: '기차' },
  { key: 'car', label: '차' },
];

export function moveLabel(mode: MoveMode): string {
  return moveModes.find((m) => m.key === mode)?.label ?? '';
}

export const ratings: { key: Rating; label: string }[] = [
  { key: 'again', label: '또 갈래' },
  { key: 'ok', label: '괜찮았어' },
  { key: 'bad', label: '별로' },
];

export function ratingLabel(rating: Rating): string {
  return ratings.find((r) => r.key === rating)?.label ?? '';
}

export const placeCategories = ['맛집', '카페', '관광', '쇼핑', '숙소', '이동'];

export const weekdayLetters = ['일', '월', '화', '수', '목', '금', '토'];

/** '09:30' → 570 */
export function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

/** 570 → '09:30'. 자정을 넘기면 다시 0시부터 센다. */
export function fromMinutes(total: number): string {
  const wrapped = ((total % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** 사람이 친 시각을 'HH:MM'으로. '930', '0930', '9:30', '9시 30분' 모두 받는다. 못 읽으면 null */
export function parseTimeInput(text: string): string | null {
  const digits = text.replace(/[^0-9]/g, '');
  if (digits.length === 0) return null;
  let h: number;
  let m: number;
  if (/[:시]/.test(text)) {
    const [a, b] = text.split(/[:시]/);
    h = Number(a.replace(/[^0-9]/g, ''));
    m = Number(b.replace(/[^0-9]/g, '') || '0');
  } else if (digits.length <= 2) {
    h = Number(digits);
    m = 0;
  } else if (digits.length <= 4) {
    h = Number(digits.slice(0, digits.length - 2));
    m = Number(digits.slice(-2));
  } else {
    return null;
  }
  if (!Number.isInteger(h) || !Number.isInteger(m) || h > 23 || m > 59) return null;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * 사람이 적은 머무는 시간을 분으로. '150', '2:30', '2시간 30분', '2시간', '40분' 모두 받는다.
 * 못 읽거나 하루(1440분)를 넘으면 null
 */
export function parseDuration(text: string): number | null {
  const cleaned = text.replace(/\s/g, '');
  let minutes: number | null = null;
  const colon = /^(\d{1,2}):(\d{1,2})$/.exec(cleaned);
  const words = /^(?:(\d{1,2})시간)?(?:(\d{1,4})분?)?$/.exec(cleaned);
  if (colon) minutes = Number(colon[1]) * 60 + Number(colon[2]);
  else if (cleaned && words) minutes = Number(words[1] ?? 0) * 60 + Number(words[2] ?? 0);
  if (minutes === null || minutes < 1 || minutes > 1440) return null;
  return minutes;
}

/** 90 → '1시간 30분' */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}분`;
  if (m === 0) return `${h}시간`;
  return `${h}시간 ${m}분`;
}

/** 날짜를 안 정한 여행에서 미리 짤 수 있는 날 수의 한도 */
export const MAX_PLAN_DAYS = 60;

/**
 * 일정에 있는 날 수.
 * 날짜를 안 정한 여행은 일정을 넣어 둔 마지막 날까지만 센다. 아무것도 안 넣었으면 0이라
 * 타임라인이 비어 있고, 짜고 싶은 사람이 1일차부터 직접 연다(빈 날을 미리 만들어 두지 않는다).
 */
export function dayCount(
  trip: { startDate: DateKey | null; endDate: DateKey | null },
  stops: Stop[],
): number {
  if (trip.startDate && trip.endDate) {
    return diffDays(trip.startDate, trip.endDate) + 1;
  }
  const last = stops.reduce((max, stop) => Math.max(max, stop.day), 0);
  return Math.min(last, MAX_PLAN_DAYS);
}

/** 그 일차의 날짜. 날짜를 안 정한 여행은 null */
export function dayDate(trip: { startDate: DateKey | null }, day: number): DateKey | null {
  return trip.startDate ? addDays(trip.startDate, day - 1) : null;
}

/** 하루의 일정을 시각 순으로. 시간 미정은 맨 뒤로 간다. */
export function stopsOfDay(stops: Stop[], day: number): Stop[] {
  return stops
    .filter((stop) => stop.day === day)
    .sort((a, b) => {
      if (a.arriveTime && b.arriveTime && a.arriveTime !== b.arriveTime) {
        return a.arriveTime < b.arriveTime ? -1 : 1;
      }
      if (a.arriveTime && !b.arriveTime) return -1;
      if (!a.arriveTime && b.arriveTime) return 1;
      return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0;
    });
}

export type Shown = {
  /** 지금 가기로 한 장소(플랜 B로 바꿔 뒀으면 대안 장소) */
  place: Place | undefined;
  /** 플랜 B로 바꿔 둔 상태일 때, 원래 가려던 장소 */
  original: Place | undefined;
  /** 정해 둔 플랜 B 장소(바꿔 두지 않았어도) */
  alternative: Place | undefined;
  swapped: boolean;
};

export function shownPlace(stop: Stop, plan: Plan): Shown {
  const planned = plan.places.find((p) => p.id === stop.placeId);
  const planB = plan.planBs.find((b) => b.stopId === stop.id);
  const alternative = planB ? plan.places.find((p) => p.id === planB.placeId) : undefined;
  if (planB?.active && alternative) {
    return { place: alternative, original: planned, alternative, swapped: true };
  }
  return { place: planned, original: undefined, alternative, swapped: false };
}

/** 그 날이 쉬는 요일이면 알려 줄 말 */
export function closedWarning(place: Place | undefined, date: DateKey | null): string | null {
  if (!place || !date) return null;
  if (!place.closedDays.includes(weekdayOf(date))) return null;
  return `${weekdayName(date)}요일은 쉬는 날이에요`;
}

/** 쉬는 요일을 글로. [5] → '금요일 휴무' */
export function closedDaysLabel(closedDays: number[]): string {
  if (closedDays.length === 0) return '';
  if (closedDays.length === 7) return '매일 휴무';
  const names = [...closedDays].sort().map((d) => weekdayLetters[d]);
  return `${names.join('·')}요일 휴무`;
}

/** 장소 한 줄 설명: 카페 · 니혼바시 · 11:00–18:00 · 금요일 휴무 */
export function placeLine(place: Place): string {
  return [place.category, place.area, place.hoursNote, closedDaysLabel(place.closedDays)]
    .filter(Boolean)
    .join(' · ');
}

/** 이 장소에서 떠나는 시각. 도착 시각이나 머무는 시간을 모르면 null */
export function leaveTime(stop: Pick<Stop, 'arriveTime' | 'stayMinutes'>): string | null {
  if (!stop.arriveTime || stop.stayMinutes === null) return null;
  return fromMinutes(toMinutes(stop.arriveTime) + stop.stayMinutes);
}

/**
 * 다음 일정까지 남는 시간(분). 음수면 그만큼 모자란다.
 * 도착 시각, 머무는 시간 중 모르는 것이 있으면 null
 */
export function slackToNext(
  stop: Pick<Stop, 'arriveTime' | 'stayMinutes' | 'nextMinutes'>,
  next: Pick<Stop, 'arriveTime'> | undefined,
): number | null {
  if (!next?.arriveTime || !stop.arriveTime || stop.stayMinutes === null) return null;
  const arriveNext = toMinutes(stop.arriveTime) + stop.stayMinutes + (stop.nextMinutes ?? 0);
  return toMinutes(next.arriveTime) - arriveNext;
}

/** '5곳 · 이동 64분' */
export function daySummary(stops: Stop[]): string {
  if (stops.length === 0) return '아직 넣은 곳이 없어요';
  const moving = stops.reduce((sum, stop) => sum + (stop.nextMinutes ?? 0), 0);
  return moving > 0 ? `${stops.length}곳 · 이동 ${formatDuration(moving)}` : `${stops.length}곳`;
}

/** 일정 한 칸 아래에 쓸 설명: 1시간 30분 · 메모 */
export function stopLine(stop: Stop): string {
  return [stop.stayMinutes ? formatDuration(stop.stayMinutes) : '', stop.memo]
    .filter(Boolean)
    .join(' · ');
}
