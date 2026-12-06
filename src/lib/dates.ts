/**
 * 날짜는 시각 없이 'YYYY-MM-DD' 글자(DateKey)로만 다룬다.
 * 시각이 붙으면 시간대에 따라 하루가 밀릴 수 있어서, 계산할 때만 잠깐 UTC 자정으로 바꾼다.
 */
export type DateKey = string;

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'] as const;
const DAY_MS = 24 * 60 * 60 * 1000;

const pad = (n: number) => String(n).padStart(2, '0');

export function toKey(year: number, month: number, day: number): DateKey {
  // month는 0부터(1월이 0). 넘치는 값(32일, 13월)은 Date가 알아서 넘겨 준다.
  const date = new Date(Date.UTC(year, month, day));
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** 이 폰의 오늘 날짜 */
export function todayKey(): DateKey {
  const now = new Date();
  return toKey(now.getFullYear(), now.getMonth(), now.getDate());
}

export function parseKey(key: DateKey): { year: number; month: number; day: number } {
  const [year, month, day] = key.split('-').map(Number);
  return { year, month: month - 1, day };
}

function toUtc(key: DateKey): number {
  const { year, month, day } = parseKey(key);
  return Date.UTC(year, month, day);
}

/** from에서 to까지 며칠인지. to가 더 뒤면 양수 */
export function diffDays(from: DateKey, to: DateKey): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}

export function addDays(key: DateKey, days: number): DateKey {
  const { year, month, day } = parseKey(key);
  return toKey(year, month, day + days);
}

/** 0이 일요일 */
export function weekdayOf(key: DateKey): number {
  return new Date(toUtc(key)).getUTCDay();
}

export function weekdayName(key: DateKey): string {
  return WEEKDAYS[weekdayOf(key)];
}

/** 2027. 2. 11 */
export function formatDate(key: DateKey): string {
  const { year, month, day } = parseKey(key);
  return `${year}. ${month + 1}. ${day}`;
}

/** 2027. 2. 11 (목) */
export function formatDateWithWeekday(key: DateKey): string {
  return `${formatDate(key)} (${weekdayName(key)})`;
}

/** 2027. 2. 11 – 2. 15 (해가 바뀌면 뒤에도 연도를 쓴다) */
export function formatRange(start: DateKey, end: DateKey): string {
  const a = parseKey(start);
  const b = parseKey(end);
  if (start === end) return formatDate(start);
  const tail = a.year === b.year ? `${b.month + 1}. ${b.day}` : formatDate(end);
  return `${formatDate(start)} – ${tail}`;
}

/** 2.11–15 (달력 아래 범례용. 달이 바뀌면 2.26–3.1) */
export function formatShortRange(start: DateKey, end: DateKey): string {
  const a = parseKey(start);
  const b = parseKey(end);
  if (start === end) return `${a.month + 1}.${a.day}`;
  const tail = a.month === b.month && a.year === b.year ? `${b.day}` : `${b.month + 1}.${b.day}`;
  return `${a.month + 1}.${a.day}–${tail}`;
}

/** 4박 5일, 당일 */
export function stayLabel(start: DateKey, end: DateKey): string {
  const nights = diffDays(start, end);
  return nights === 0 ? '당일' : `${nights}박 ${nights + 1}일`;
}

export type TripPhase = 'undated' | 'upcoming' | 'ongoing' | 'past';

/** 여행이 지금 어느 때인지. 오는 날 다음 날부터 지난 여행이다. */
export function tripPhase(start: DateKey | null, end: DateKey | null, today: DateKey): TripPhase {
  if (!start || !end) return 'undated';
  if (today < start) return 'upcoming';
  if (today <= end) return 'ongoing';
  return 'past';
}

/** 여행 카드의 네모 안에 넣는 짧은 글자: D-68, 여행 중, 미정, 다녀옴 */
export function ddayLabel(start: DateKey | null, end: DateKey | null, today: DateKey): string {
  switch (tripPhase(start, end, today)) {
    case 'undated':
      return '미정';
    case 'upcoming':
      return `D-${diffDays(today, start as DateKey)}`;
    case 'ongoing':
      return '여행 중';
    case 'past':
      return '다녀옴';
  }
}
