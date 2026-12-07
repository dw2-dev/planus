/**
 * 폰 알림을 언제 무엇으로 띄울지 정한다(계산만 한다. 예약은 reminders에서).
 *
 * - 내가 맡았거나 "같이"인 할 일: 마감 전날과 마감 날 아침 9시
 * - 다가오는 여행: 출발 전날 아침 9시
 * 이미 지난 시각은 뺀다. 폰이 받아 주는 개수에 한도가 있어 가까운 것부터 40개만 잡는다.
 */
import { addDays, parseKey, type DateKey } from '@/lib/dates';
import { todoDueDate, type Todo } from '@/lib/prep';

export type Reminder = {
  /** 같은 알림인지 알아보는 이름 */
  key: string;
  at: Date;
  title: string;
  body: string;
  tripId: string;
};

export type ReminderTrip = { id: string; name: string; startDate: DateKey | null };

export const REMINDER_HOUR = 9;
export const REMINDER_MAX = 40;

/** 그 날짜의 아침 9시(폰의 시간대 기준) */
function morning(key: DateKey): Date {
  const { year, month, day } = parseKey(key);
  return new Date(year, month, day, REMINDER_HOUR, 0, 0, 0);
}

export function planReminders(
  todos: readonly Todo[],
  trips: readonly ReminderTrip[],
  myId: string,
  now: Date,
): Reminder[] {
  const byId = new Map(trips.map((trip) => [trip.id, trip]));
  const list: Reminder[] = [];

  for (const todo of todos) {
    const trip = byId.get(todo.tripId);
    if (!trip || todo.done) continue;
    if (todo.assigneeId !== null && todo.assigneeId !== myId) continue;
    const due = todoDueDate(todo, trip.startDate);
    if (!due) continue;
    list.push(
      {
        key: `todo:${todo.id}:1`,
        at: morning(addDays(due, -1)),
        title: `${todo.title} · 내일까지예요`,
        body: trip.name,
        tripId: trip.id,
      },
      {
        key: `todo:${todo.id}:0`,
        at: morning(due),
        title: `${todo.title} · 오늘까지예요`,
        body: trip.name,
        tripId: trip.id,
      },
    );
  }

  for (const trip of trips) {
    if (!trip.startDate) continue;
    list.push({
      key: `trip:${trip.id}`,
      at: morning(addDays(trip.startDate, -1)),
      title: `${trip.name} · 내일 출발해요`,
      body: '짐과 서류를 한 번 더 확인해 보세요.',
      tripId: trip.id,
    });
  }

  return list
    .filter((item) => item.at.getTime() > now.getTime())
    .sort((a, b) => a.at.getTime() - b.at.getTime() || a.key.localeCompare(b.key))
    .slice(0, REMINDER_MAX);
}

/** 예약해 둔 것과 같은지 견줄 때 쓰는 한 줄 */
export function reminderSignature(list: readonly Reminder[]): string {
  return list
    .map((item) => `${item.key}@${item.at.getTime()}|${item.title}|${item.body}`)
    .join('\n');
}
