/**
 * 가능한 날짜 고르기: 날짜를 못 정한 여행에서 메이트마다 갈 수 있는 날을 고르고,
 * 가장 많이 겹치는 날을 후보로 뽑는다. 여기는 계산만 한다(서버를 부르는 것은 use-date-poll).
 */
import {
  addDays,
  diffDays,
  formatDateWithWeekday,
  parseKey,
  stayLabel,
  weekdayName,
  type DateKey,
} from '@/lib/dates';

export type FreeDay = { userId: string; day: DateKey };

export type DatePoll = {
  days: FreeDay[];
  /** 서버에 free_days 표가 아직 없으면 true(그 SQL을 실행하기 전) */
  missing: boolean;
};

export const emptyDatePoll: DatePoll = { days: [], missing: false };

/** 겹치는 날 후보: 이 기간 내내 userIds 모두가 갈 수 있다. */
export type Candidate = { start: DateKey; end: DateKey; userIds: string[] };

/** 한 사람의 날짜를 새로 고른 것으로 바꿔 끼운다(저장하기 전에 화면에 먼저 보여 주려고). */
export function withMyDays(days: FreeDay[], userId: string, mine: Iterable<DateKey>): FreeDay[] {
  return [
    ...days.filter((entry) => entry.userId !== userId),
    ...[...mine].map((day) => ({ userId, day })),
  ];
}

/** 그 사람이 고른 날(이른 날부터) */
export function daysOf(days: FreeDay[], userId: string): DateKey[] {
  return days
    .filter((entry) => entry.userId === userId)
    .map((entry) => entry.day)
    .sort();
}

/**
 * 날짜마다 갈 수 있는 사람들. 지금 메이트인 사람의, 오늘부터의 날짜만 센다
 * (나간 메이트와 이미 지난 날은 뺀다).
 */
export function peopleByDay(
  days: FreeDay[],
  memberIds: readonly string[],
  today: DateKey,
): Map<DateKey, Set<string>> {
  const byDay = new Map<DateKey, Set<string>>();
  for (const { userId, day } of days) {
    if (day < today || !memberIds.includes(userId)) continue;
    const set = byDay.get(day) ?? new Set<string>();
    set.add(userId);
    byDay.set(day, set);
  }
  return byDay;
}

/** 날짜를 하나라도 고른 메이트 */
export function answered(
  days: FreeDay[],
  memberIds: readonly string[],
  today: DateKey,
): Set<string> {
  const done = new Set<string>();
  for (const set of peopleByDay(days, memberIds, today).values()) {
    set.forEach((id) => done.add(id));
  }
  return done;
}

/**
 * 가장 많이 겹치는 기간부터 limit개. 사람 수가 많은 순, 같으면 긴 기간, 같으면 이른 날 순이다.
 * 메이트가 둘 이상이면 두 명 이상 겹치는 기간만 후보로 친다(혼자 가는 여행은 내 날짜가 곧 후보).
 *
 * 한 기간은 "그 기간 내내 같은 사람들이 모두 되는" 가장 긴 구간이다.
 * 예) 하·지·민이 11~13일, 하·지가 10~16일에 되면 [11~13 세 명]과 [10~16 두 명]이 따로 나온다.
 */
export function candidates(
  days: FreeDay[],
  memberIds: readonly string[],
  today: DateKey,
  limit = 3,
): Candidate[] {
  const byDay = peopleByDay(days, memberIds, today);
  const least = memberIds.length > 1 ? 2 : 1;
  const found: Candidate[] = [];

  for (const start of [...byDay.keys()].sort()) {
    const before = byDay.get(addDays(start, -1));
    let group = [...(byDay.get(start) ?? [])];
    let end = start;

    while (group.length >= least) {
      const next = byDay.get(addDays(end, 1));
      const kept = next ? group.filter((id) => next.has(id)) : [];
      if (kept.length === group.length) {
        end = addDays(end, 1);
        continue;
      }
      // 여기서 사람이 줄어든다. 하루 앞으로도 똑같이 늘릴 수 있는 구간이면 더 이른 시작에서 이미 나왔다.
      const sameFromEarlier = !!before && group.every((id) => before.has(id));
      if (!sameFromEarlier) found.push({ start, end, userIds: [...group].sort() });
      if (kept.length === 0) break;
      group = kept;
      end = addDays(end, 1);
    }
  }

  const length = (c: Candidate) => diffDays(c.start, c.end) + 1;
  return found
    .sort(
      (a, b) =>
        b.userIds.length - a.userIds.length ||
        length(b) - length(a) ||
        a.start.localeCompare(b.start),
    )
    .slice(0, limit);
}

/** 그 기간 내내 갈 수 있는 사람들(직접 고른 기간이 누구에게 되는지 보여 주려고) */
export function freeThroughout(
  byDay: ReadonlyMap<DateKey, ReadonlySet<string>>,
  start: DateKey,
  end: DateKey,
): string[] {
  let group = [...(byDay.get(start) ?? [])];
  for (let day = addDays(start, 1); day <= end && group.length > 0; day = addDays(day, 1)) {
    const set = byDay.get(day);
    group = set ? group.filter((id) => set.has(id)) : [];
  }
  return group.sort();
}

/** 달력의 날짜 아래에 붙일 글자: 그날 되는 사람 수. 모두 되는 날은 강조한다(혼자인 여행은 강조하지 않는다). */
export function dayNotes(
  byDay: ReadonlyMap<DateKey, ReadonlySet<string>>,
  total: number,
): Map<DateKey, { text: string; strong: boolean }> {
  const notes = new Map<DateKey, { text: string; strong: boolean }>();
  byDay.forEach((set, day) => {
    notes.set(day, { text: `${set.size}명`, strong: total > 1 && set.size === total });
  });
  return notes;
}

/** 2027. 2. 11 (목) – 2. 13 (토) · 2박 3일 */
export function rangeLine(start: DateKey, end: DateKey): string {
  if (start === end) return `${formatDateWithWeekday(start)} · 당일`;
  const a = parseKey(start);
  const b = parseKey(end);
  const tail =
    a.year === b.year
      ? `${b.month + 1}. ${b.day} (${weekdayName(end)})`
      : formatDateWithWeekday(end);
  return `${formatDateWithWeekday(start)} – ${tail} · ${stayLabel(start, end)}`;
}

/** 3명 모두 / 3명 중 2명 · 하, 지 */
export function peopleLine(
  userIds: readonly string[],
  members: readonly { userId: string; nickname: string }[],
): string {
  if (members.length <= 1) return '혼자 가는 여행';
  if (userIds.length >= members.length) return `${members.length}명 모두`;
  const names = members.filter((m) => userIds.includes(m.userId)).map((m) => m.nickname);
  return `${members.length}명 중 ${userIds.length}명 · ${names.join(', ')}`;
}
