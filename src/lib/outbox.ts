/**
 * 인터넷이 안 될 때 한 일을 폰에 줄 세워 뒀다가, 연결되면 순서대로 서버에 올린다.
 *
 * 줄에 서는 것: 할 일 체크, 짐 체크, 새 지출, 내 후기. (여행 만들기·참여, 일정 편집, 정산 체크,
 * 계정은 다른 메이트와 엇갈리기 쉬워서 인터넷이 될 때만 한다.)
 * 같은 것을 여러 번 바꾸면 마지막 것만 남긴다. 서버가 막은 것(지워진 항목, 보기만인 여행)은 버리고 알린다.
 * 까닭을 모르는 오류(로그인 연장이 늦은 때 등)는 버리지 않고 다음에 다시 보낸다. 여러 번 해도 안 되면 버린다.
 */
import { useSyncExternalStore } from 'react';

import { isOfflineError } from '@/lib/errors';
import { saveReview, type Plan, type Rating } from '@/lib/itinerary';
import { saveExpense, type ExpenseInput, type Money } from '@/lib/money';
import { setOnline } from '@/lib/net';
import { setPackingChecked, setTodoDone, type Prep } from '@/lib/prep';
import { readLocal, removeLocal, writeLocal } from '@/lib/storage';
import type { Topic } from '@/lib/trip-store';

type OpBody =
  | { kind: 'todoDone'; tripId: string; todoId: string; done: boolean }
  | { kind: 'packed'; tripId: string; itemId: string; userId: string; checked: boolean }
  | { kind: 'expense'; tripId: string; input: ExpenseInput; createdAt: string }
  | {
      kind: 'review';
      tripId: string;
      stopId: string;
      userId: string;
      rating: Rating;
      comment: string;
    };

export type Op = OpBody & { id: string; tries?: number };

/** 까닭을 모르는 오류로 이만큼 실패하면 그만 보낸다. */
const MAX_TRIES = 5;

/** 서버가 분명히 받지 않겠다고 한 것인지(다시 보내도 같다). */
function isRejected(error: unknown): boolean {
  const message = error instanceof Error ? error.message : '';
  return /보기만|방금 지워진|입력한 값|할 수 없는 일/.test(message);
}

const KEY = 'planus.outbox';
const PENDING = 'pending-';

let ops: Op[] | undefined;
let dropped: string | null = null;
let flushing = false;
let onQueued: (() => void) | null = null;
const listeners = new Set<() => void>();

type Snapshot = { count: number; dropped: string | null };
let snapshot: Snapshot = { count: 0, dropped: null };
const EMPTY: Snapshot = { count: 0, dropped: null };

function pending(): Op[] {
  if (ops === undefined) {
    ops = [];
    try {
      const saved = JSON.parse(readLocal(KEY) ?? '[]') as unknown;
      if (Array.isArray(saved)) ops = saved as Op[];
    } catch {
      // 깨졌으면 빈 줄로 시작한다.
    }
    snapshot = { count: ops.length, dropped };
  }
  return ops;
}

function commit(next: Op[]) {
  ops = next;
  if (next.length > 0) writeLocal(KEY, JSON.stringify(next));
  else removeLocal(KEY);
  snapshot = { count: next.length, dropped };
  listeners.forEach((listener) => listener());
}

function topicOf(op: OpBody): Topic {
  if (op.kind === 'expense') return 'money';
  if (op.kind === 'review') return 'plan';
  return 'prep';
}

/** 같은 것을 다시 바꾼 것인지(그러면 앞의 것을 버린다). 새 지출은 언제나 따로다. */
function sameTarget(a: OpBody, b: OpBody): boolean {
  if (a.kind === 'todoDone' && b.kind === 'todoDone') return a.todoId === b.todoId;
  if (a.kind === 'packed' && b.kind === 'packed') {
    return a.itemId === b.itemId && a.userId === b.userId;
  }
  if (a.kind === 'review' && b.kind === 'review') {
    return a.stopId === b.stopId && a.userId === b.userId;
  }
  return false;
}

function enqueue(body: OpBody) {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  commit([...pending().filter((op) => !sameTarget(op, body)), { ...body, id } as Op]);
  onQueued?.();
}

async function run(op: OpBody): Promise<void> {
  if (op.kind === 'todoDone') return setTodoDone(op.todoId, op.done);
  if (op.kind === 'packed') {
    return setPackingChecked({ id: op.itemId, tripId: op.tripId }, op.userId, op.checked);
  }
  if (op.kind === 'expense') {
    await saveExpense(op.tripId, null, op.input);
    return;
  }
  return saveReview({ id: op.stopId, tripId: op.tripId }, op.userId, op.rating, op.comment);
}

/**
 * 바로 서버에 보내 보고, 인터넷이 안 돼서 실패하면 줄에 세운다.
 * 이미 줄이 있으면 순서를 지키려고 그 뒤에 선다. 다른 오류는 그대로 던진다.
 */
export async function sendOrQueue(body: OpBody): Promise<'sent' | 'queued'> {
  if (pending().length > 0) {
    enqueue(body);
    return 'queued';
  }
  try {
    await run(body);
    setOnline(true);
    return 'sent';
  } catch (error) {
    if (!isOfflineError(error)) throw error;
    setOnline(false);
    enqueue(body);
    return 'queued';
  }
}

/** 줄에 선 것을 순서대로 올린다. 올라간 것이 어느 여행의 어느 부분인지 돌려준다. */
export async function flushOutbox(): Promise<{ tripId: string; topic: Topic }[]> {
  if (flushing) return [];
  flushing = true;
  const touched = new Map<string, { tripId: string; topic: Topic }>();
  try {
    while (pending().length > 0) {
      const op = pending()[0];
      try {
        await run(op);
        setOnline(true);
      } catch (error) {
        if (isOfflineError(error)) {
          setOnline(false);
          break;
        }
        const tries = (op.tries ?? 0) + 1;
        if (!isRejected(error) && tries < MAX_TRIES) {
          // 까닭을 모르는 오류: 줄에 그대로 두고 다음에 다시 보낸다.
          commit(pending().map((item) => (item.id === op.id ? { ...item, tries } : item)));
          break;
        }
        // 서버가 막았다(그 사이 지워졌거나 보기만인 여행). 다시 보내도 같으니 버리고 알린다.
        dropped = error instanceof Error ? error.message : '서버가 받지 않았어요.';
      }
      commit(pending().filter((item) => item.id !== op.id));
      const topic = topicOf(op);
      touched.set(`${op.tripId}:${topic}`, { tripId: op.tripId, topic });
    }
  } finally {
    flushing = false;
  }
  return [...touched.values()];
}

/** 줄에 새로 설 때마다 부를 함수(올리기를 바로 시도하려고). */
export function setQueuedListener(listener: (() => void) | null): void {
  onQueued = listener;
}

export function pendingCount(): number {
  return pending().length;
}

/** "올리지 못했어요" 안내를 닫는다. */
export function dismissDropped(): void {
  dropped = null;
  commit(pending());
}

/** 사용자가 바뀔 때 줄을 비운다. */
export function clearOutbox(): void {
  dropped = null;
  commit([]);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 줄에 선 개수와, 서버가 막아서 버린 것이 있으면 그 까닭 */
export function useOutbox(): Snapshot {
  return useSyncExternalStore(
    subscribe,
    () => {
      pending();
      return snapshot;
    },
    () => EMPTY,
  );
}

/** 아직 서버에 안 올라간 지출인지(번호가 임시다) */
export function isPendingId(id: string): boolean {
  return id.startsWith(PENDING);
}

// ---------------------------------------------------------------------------
// 덧씌우기: 서버에서 받은(또는 폰에 적어 둔) 내용 위에 줄에 선 것을 얹어 보여 준다.
// 몇 번을 얹어도 결과가 같다.
// ---------------------------------------------------------------------------

export function overlayPrep(tripId: string, prep: Prep): Prep {
  const mine = pending().filter((op) => op.tripId === tripId);
  if (!mine.some((op) => op.kind === 'todoDone' || op.kind === 'packed')) return prep;
  let { todos, items } = prep;
  for (const op of mine) {
    if (op.kind === 'todoDone') {
      todos = todos.map((todo) => (todo.id === op.todoId ? { ...todo, done: op.done } : todo));
    } else if (op.kind === 'packed') {
      items = items.map((item) => {
        if (item.id !== op.itemId) return item;
        const others = item.checkedBy.filter((id) => id !== op.userId);
        return { ...item, checkedBy: op.checked ? [...others, op.userId] : others };
      });
    }
  }
  return { ...prep, todos, items };
}

export function overlayMoney(tripId: string, money: Money): Money {
  const hadPending = money.expenses.some((expense) => isPendingId(expense.id));
  const mine = pending().filter((op) => op.tripId === tripId && op.kind === 'expense');
  if (!hadPending && mine.length === 0) return money;
  const expenses = money.expenses.filter((expense) => !isPendingId(expense.id));
  for (const op of mine) {
    if (op.kind !== 'expense') continue;
    expenses.push({
      ...op.input,
      title: op.input.title.trim(),
      memo: op.input.memo.trim(),
      id: PENDING + op.id,
      tripId,
      createdAt: op.createdAt,
    });
  }
  return { ...money, expenses };
}

export function overlayPlan(tripId: string, plan: Plan): Plan {
  const mine = pending().filter((op) => op.tripId === tripId && op.kind === 'review');
  if (mine.length === 0) return plan;
  let reviews = plan.reviews;
  for (const op of mine) {
    if (op.kind !== 'review') continue;
    reviews = [
      ...reviews.filter((review) => !(review.stopId === op.stopId && review.userId === op.userId)),
      {
        stopId: op.stopId,
        userId: op.userId,
        rating: op.rating,
        comment: op.comment.trim(),
        updatedAt: '',
      },
    ];
  }
  return { ...plan, reviews };
}
