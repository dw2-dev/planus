/**
 * 준비(사전 할 일과 짐 목록)를 서버에서 읽고 쓴다.
 * 누가 무엇을 보고 고칠 수 있는지는 서버 규칙(supabase/migrations)이 정한다.
 */
import { addDays, diffDays, parseKey, type DateKey } from '@/lib/dates';
import { explainServerError, type ServerError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

export type Todo = {
  id: string;
  tripId: string;
  title: string;
  memo: string;
  /** 출발 며칠 전까지인지. 날짜를 직접 골랐거나 기한이 없으면 null */
  dueDaysBefore: number | null;
  /** 직접 고른 날짜. 아니면 null */
  dueDate: DateKey | null;
  /** 담당. null이면 "같이" */
  assigneeId: string | null;
  done: boolean;
  createdAt: string;
};

export type TodoInput = Pick<Todo, 'title' | 'memo' | 'dueDaysBefore' | 'dueDate' | 'assigneeId'>;

/** each: 모두 각자, one: 한 명이, private: 나만 보는 목록 */
export type PackingKind = 'each' | 'one' | 'private';

export type PackingItem = {
  id: string;
  tripId: string;
  name: string;
  kind: PackingKind;
  /** one일 때 맡은 사람 */
  assigneeId: string | null;
  createdBy: string;
  createdAt: string;
  /** 챙겼다고 체크한 사람들 */
  checkedBy: string[];
};

export type Prep = { todos: Todo[]; items: PackingItem[] };

function client() {
  if (!supabase) throw new Error('서버에 연결되지 않았어요');
  return supabase;
}

/** 서버가 준 오류를 사람이 읽을 말로 바꾼다. */
function explain(error: ServerError): Error {
  return explainServerError(error, '준비');
}

/** 규칙에 막히면 오류 없이 0줄이 돌아온다. 그때 알려 줄 말 */
const READ_ONLY = '보기만 할 수 있는 여행이라 바꿀 수 없어요.';

type TodoRow = {
  id: string;
  trip_id: string;
  title: string;
  memo: string;
  due_days_before: number | null;
  due_date: string | null;
  assignee_id: string | null;
  done: boolean;
  created_at: string;
};

const TODO_COLUMNS =
  'id, trip_id, title, memo, due_days_before, due_date, assignee_id, done, created_at';

function toTodo(row: TodoRow): Todo {
  return {
    id: row.id,
    tripId: row.trip_id,
    title: row.title,
    memo: row.memo,
    dueDaysBefore: row.due_days_before,
    dueDate: row.due_date,
    assigneeId: row.assignee_id,
    done: row.done,
    createdAt: row.created_at,
  };
}

type ItemRow = {
  id: string;
  trip_id: string;
  name: string;
  kind: PackingKind;
  assignee_id: string | null;
  created_by: string;
  created_at: string;
};

export async function fetchPrep(tripId: string): Promise<Prep> {
  const db = client();
  const [todos, items, checks] = await Promise.all([
    db.from('todos').select(TODO_COLUMNS).eq('trip_id', tripId).order('created_at'),
    db
      .from('packing_items')
      .select('id, trip_id, name, kind, assignee_id, created_by, created_at')
      .eq('trip_id', tripId)
      .order('created_at'),
    db.from('packing_checks').select('item_id, user_id').eq('trip_id', tripId),
  ]);
  if (todos.error) throw explain(todos.error);
  if (items.error) throw explain(items.error);
  if (checks.error) throw explain(checks.error);

  const checkedBy = new Map<string, string[]>();
  for (const check of checks.data as { item_id: string; user_id: string }[]) {
    const list = checkedBy.get(check.item_id) ?? [];
    list.push(check.user_id);
    checkedBy.set(check.item_id, list);
  }

  return {
    todos: (todos.data as TodoRow[]).map(toTodo),
    items: (items.data as ItemRow[]).map((row) => ({
      id: row.id,
      tripId: row.trip_id,
      name: row.name,
      kind: row.kind,
      assigneeId: row.assignee_id,
      createdBy: row.created_by,
      createdAt: row.created_at,
      checkedBy: checkedBy.get(row.id) ?? [],
    })),
  };
}

/** 내가 참여한 모든 여행의 아직 안 끝난 할 일(홈의 알림 카드용) */
export async function listOpenTodos(): Promise<Todo[]> {
  const { data, error } = await client().from('todos').select(TODO_COLUMNS).eq('done', false);
  if (error) throw explain(error);
  return (data as TodoRow[]).map(toTodo);
}

function todoColumns(input: TodoInput) {
  return {
    title: input.title.trim(),
    memo: input.memo.trim(),
    due_days_before: input.dueDaysBefore,
    due_date: input.dueDate,
    assignee_id: input.assigneeId,
  };
}

export async function addTodo(tripId: string, input: TodoInput): Promise<void> {
  const { error } = await client()
    .from('todos')
    .insert({ trip_id: tripId, ...todoColumns(input) });
  if (error) throw explain(error);
}

export async function updateTodo(id: string, input: TodoInput): Promise<void> {
  const { data, error } = await client()
    .from('todos')
    .update(todoColumns(input))
    .eq('id', id)
    .select('id');
  if (error) throw explain(error);
  if (!data || data.length === 0) throw new Error(READ_ONLY);
}

export async function setTodoDone(id: string, done: boolean): Promise<void> {
  const { data, error } = await client().from('todos').update({ done }).eq('id', id).select('id');
  if (error) throw explain(error);
  if (!data || data.length === 0) throw new Error(READ_ONLY);
}

export async function deleteTodo(id: string): Promise<void> {
  const { data, error } = await client().from('todos').delete().eq('id', id).select('id');
  if (error) throw explain(error);
  if (!data || data.length === 0) throw new Error(READ_ONLY);
}

export async function addPackingItem(
  tripId: string,
  input: { name: string; kind: PackingKind; assigneeId: string | null },
): Promise<void> {
  const { error } = await client()
    .from('packing_items')
    .insert({
      trip_id: tripId,
      name: input.name.trim(),
      kind: input.kind,
      assignee_id: input.kind === 'one' ? input.assigneeId : null,
    });
  if (error) throw explain(error);
}

/** 이름과 맡은 사람만 고칠 수 있다. 종류는 만든 뒤에 못 바꾼다. */
export async function updatePackingItem(
  id: string,
  input: { name: string; assigneeId: string | null },
): Promise<void> {
  const { data, error } = await client()
    .from('packing_items')
    .update({ name: input.name.trim(), assignee_id: input.assigneeId })
    .eq('id', id)
    .select('id');
  if (error) throw explain(error);
  if (!data || data.length === 0) throw new Error(READ_ONLY);
}

export async function deletePackingItem(id: string): Promise<void> {
  const { data, error } = await client().from('packing_items').delete().eq('id', id).select('id');
  if (error) throw explain(error);
  if (!data || data.length === 0) throw new Error(READ_ONLY);
}

/** 내 체크를 넣거나 뺀다. 남의 체크는 서버가 막는다. */
export async function setPackingChecked(
  item: Pick<PackingItem, 'id' | 'tripId'>,
  userId: string,
  checked: boolean,
): Promise<void> {
  const db = client();
  if (checked) {
    const { error } = await db
      .from('packing_checks')
      .insert({ item_id: item.id, trip_id: item.tripId });
    // 이미 체크돼 있으면(23505) 그대로 둔다.
    if (error && error.code !== '23505') throw explain(error);
    return;
  }
  const { error } = await db
    .from('packing_checks')
    .delete()
    .eq('item_id', item.id)
    .eq('user_id', userId);
  if (error) throw explain(error);
}

// ---------------------------------------------------------------------------
// 계산: 기한과 개수
// ---------------------------------------------------------------------------

/** "언제까지"에서 고르는 출발 기준 기한 */
export const dueOptions = [
  { days: 60, label: '2달 전' },
  { days: 30, label: '1달 전' },
  { days: 14, label: '2주 전' },
  { days: 7, label: '1주 전' },
  { days: 1, label: '전날' },
] as const;

/** 할 일의 실제 마감 날짜. 출발일이 없어서 계산할 수 없거나 기한이 없으면 null */
export function todoDueDate(
  todo: Pick<Todo, 'dueDaysBefore' | 'dueDate'>,
  tripStart: DateKey | null,
): DateKey | null {
  if (todo.dueDate) return todo.dueDate;
  if (todo.dueDaysBefore !== null && tripStart) return addDays(tripStart, -todo.dueDaysBefore);
  return null;
}

/** 12월 11일 */
export function monthDay(key: DateKey): string {
  const { month, day } = parseKey(key);
  return `${month + 1}월 ${day}일`;
}

/** 마감까지 남은 날: D-6, 오늘까지, 3일 지남 */
export function dueLeftLabel(due: DateKey, today: DateKey): string {
  const left = diffDays(today, due);
  if (left > 0) return `D-${left}`;
  if (left === 0) return '오늘까지';
  return `${-left}일 지남`;
}

/** 기한을 말로: 출발 2달 전 / 12월 11일까지 / 기한 없음 */
export function dueTitle(todo: Pick<Todo, 'dueDaysBefore' | 'dueDate'>): string {
  if (todo.dueDaysBefore !== null) {
    const option = dueOptions.find((o) => o.days === todo.dueDaysBefore);
    return option ? `출발 ${option.label}` : `출발 ${todo.dueDaysBefore}일 전`;
  }
  if (todo.dueDate) return `${monthDay(todo.dueDate)}까지`;
  return '기한 없음';
}

/** 홈의 마감 카드에 띄울 할 일 하나 */
export type Deadline = {
  todo: Todo;
  due: DateKey;
  /** D-6, 오늘까지, 3일 지남 */
  left: string;
  /** 출발 2달 전 · 12월 11일까지 / 12월 11일까지 */
  line: string;
  overdue: boolean;
};

/** 마감이 이만큼 안으로 들어온 할 일부터 홈에 알린다. */
export const DEADLINE_SOON_DAYS = 14;

/**
 * 아직 안 끝난 할 일 중 마감이 가장 가까운 것 하나. 지난 것이 있으면 가장 오래 지난 것.
 * tripStarts에는 알릴 여행(지나지 않은 여행)의 출발일만 넣는다. 거기 없는 여행의 할 일은 건너뛴다.
 */
export function nearestDeadline(
  todos: readonly Todo[],
  tripStarts: ReadonlyMap<string, DateKey | null>,
  today: DateKey,
): Deadline | null {
  let best: { todo: Todo; due: DateKey } | null = null;
  for (const todo of todos) {
    if (todo.done || !tripStarts.has(todo.tripId)) continue;
    const due = todoDueDate(todo, tripStarts.get(todo.tripId) ?? null);
    if (!due || diffDays(today, due) > DEADLINE_SOON_DAYS) continue;
    if (!best || due < best.due || (due === best.due && todo.createdAt < best.todo.createdAt)) {
      best = { todo, due };
    }
  }
  if (!best) return null;
  const { todo, due } = best;
  return {
    todo,
    due,
    left: dueLeftLabel(due, today),
    line: todo.dueDate ? dueTitle(todo) : `${dueTitle(todo)} · ${monthDay(due)}까지`,
    overdue: due < today,
  };
}

export type TodoGroup = {
  key: string;
  /** 출발 2달 전, 12월 11일까지, 기한 없음 */
  title: string;
  /** 12월 11일까지 · D-6 (날짜를 알 때만) */
  detail: string | null;
  due: DateKey | null;
  overdue: boolean;
  todos: Todo[];
};

/** 할 일을 기한별로 묶는다. 마감이 빠른 묶음이 위, 기한 없는 것은 맨 아래. */
export function groupTodos(todos: Todo[], tripStart: DateKey | null, today: DateKey): TodoGroup[] {
  const groups = new Map<string, TodoGroup>();

  for (const todo of todos) {
    const due = todoDueDate(todo, tripStart);
    const title = dueTitle(todo);
    const key =
      todo.dueDaysBefore !== null
        ? `before:${todo.dueDaysBefore}`
        : todo.dueDate
          ? `date:${todo.dueDate}`
          : 'none';

    let group = groups.get(key);
    if (!group) {
      const detail = !due
        ? null
        : todo.dueDate
          ? dueLeftLabel(due, today)
          : `${monthDay(due)}까지 · ${dueLeftLabel(due, today)}`;
      group = { key, title, detail, due, overdue: false, todos: [] };
      groups.set(key, group);
    }
    group.todos.push(todo);
  }

  const list = [...groups.values()];
  for (const group of list) {
    group.overdue = !!group.due && group.due < today && group.todos.some((t) => !t.done);
  }

  const rank = (group: TodoGroup) => (group.key === 'none' ? 2 : group.due ? 0 : 1);
  return list.sort((a, b) => {
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    if (a.due && b.due) return a.due.localeCompare(b.due);
    // 출발일이 없어 날짜를 모를 때는 "며칠 전"이 큰 것(먼저 해야 하는 것)이 위
    return Number(b.key.split(':')[1] ?? 0) - Number(a.key.split(':')[1] ?? 0);
  });
}

/** 이 짐을 그 사람이 챙겼는지 */
export function isPacked(item: PackingItem, userId: string): boolean {
  return item.checkedBy.includes(userId);
}

/** 한 명이 챙기는 짐이나 나만 보는 짐이 끝났는지(맡은 사람이 체크했는지) */
export function isItemDone(item: PackingItem): boolean {
  const owner = item.kind === 'one' ? item.assigneeId : item.createdBy;
  return !!owner && item.checkedBy.includes(owner);
}

/** 내가 챙겨야 하는 짐: 모두 각자 챙기는 것, 내가 맡은 것, 나만 보는 것 */
export function myPacking(items: PackingItem[], userId: string | null) {
  if (!userId) return { total: 0, done: 0 };
  const mine = items.filter((item) => item.kind !== 'one' || item.assigneeId === userId);
  return { total: mine.length, done: mine.filter((item) => isPacked(item, userId)).length };
}

export function todoProgress(todos: Todo[]) {
  return { total: todos.length, done: todos.filter((t) => t.done).length };
}
