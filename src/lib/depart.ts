/**
 * 출발 전날과 출발하는 날에 여행 개요 맨 위에 띄우는 "출발 카드"의 계산.
 * 아직 안 챙긴 내 짐, 안 끝난 할 일, 첫 일정을 뽑는다. 서류의 이름은 다루지 않는다
 * (서류 보관함은 잠금을 풀어야 열리니, 카드에는 여는 버튼만 둔다).
 */
import { diffDays, type DateKey } from '@/lib/dates';
import { isPacked, type PackingItem, type Todo } from '@/lib/prep';
import { readLocal, removeLocal, writeLocal } from '@/lib/storage';

/** eve: 출발 전날, day: 출발하는 날, null: 카드를 띄우지 않는 날 */
export type DepartWhen = 'eve' | 'day' | null;

export function departWhen(start: DateKey | null, today: DateKey): DepartWhen {
  if (!start) return null;
  const left = diffDays(today, start);
  if (left === 1) return 'eve';
  if (left === 0) return 'day';
  return null;
}

/** 내가 챙겨야 하는데 아직 안 챙긴 짐: 모두 각자 챙기는 것, 내가 맡은 것, 나만 보는 것 */
export function myUnpacked(items: PackingItem[], userId: string): PackingItem[] {
  return items.filter(
    (item) => (item.kind !== 'one' || item.assigneeId === userId) && !isPacked(item, userId),
  );
}

/**
 * 안 끝난 할 일을 내 것(내가 맡았거나 "같이")과 메이트가 맡은 것으로 나눈다.
 * 내 것은 화면에 하나씩 보여 주고, 메이트가 맡은 것은 몇 개인지만 알린다.
 */
export function openTodos(todos: Todo[], userId: string): { mine: Todo[]; others: number } {
  const open = todos.filter((todo) => !todo.done);
  const mine = open.filter((todo) => todo.assigneeId === null || todo.assigneeId === userId);
  return { mine, others: open.length - mine.length };
}

// ---------------------------------------------------------------------------
// 접어 두기: 출발하는 날 "출발했어요"를 누르면 그 여행의 카드를 접는다. 이 폰에만 남는다.
// ---------------------------------------------------------------------------

const key = (tripId: string) => `planus.departDone.${tripId}`;

/** 접어 뒀는지. 출발일이 바뀌면(접을 때 적어 둔 날짜와 다르면) 다시 보여 준다. */
export function isDepartDone(tripId: string, start: DateKey): boolean {
  return readLocal(key(tripId)) === start;
}

export function setDepartDone(tripId: string, start: DateKey, done: boolean): void {
  if (done) writeLocal(key(tripId), start);
  else removeLocal(key(tripId));
}
