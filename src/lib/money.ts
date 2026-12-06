/** 예산: 가진 돈, 지출, 정산, 사고 싶은 것을 서버에서 읽고 쓴다. 계산은 money-math에 있다. */
import type { DateKey } from '@/lib/dates';
import type {
  Expense,
  ExpenseCategory,
  Fund,
  FundKind,
  Money,
  WishItem,
} from '@/lib/money-math';
import { explainServerError, type ServerError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

export * from '@/lib/money-math';


function client() {
  if (!supabase) throw new Error('서버에 연결되지 않았어요');
  return supabase;
}

/** 서버가 준 오류를 사람이 읽을 말로 바꾼다. */
function explain(error: ServerError): Error {
  if (error.code === '23505') return new Error('이미 체크한 항목이에요.');
  return explainServerError(error, '예산');
}

/** 규칙에 막히면 오류 없이 0줄이 돌아온다. 그때 알려 줄 말 */
const READ_ONLY = '보기만 할 수 있는 여행이라 바꿀 수 없어요.';

type FundRow = {
  id: string;
  trip_id: string;
  kind: FundKind;
  label: string;
  amount: number | string;
  owner_id: string | null;
  created_at: string;
};

type ExpenseRow = {
  id: string;
  trip_id: string;
  amount: number | string;
  title: string;
  category: ExpenseCategory;
  fund_id: string | null;
  payer_id: string | null;
  spent_on: string;
  memo: string;
  created_at: string;
};

type SettlementRow = {
  id: string;
  trip_id: string;
  from_user: string;
  to_user: string;
  expense_id: string | null;
  amount: number | string;
  memo: string;
  settled_on: string;
  checked_by: string;
  created_at: string;
};

type WishRow = {
  id: string;
  trip_id: string;
  name: string;
  price: number | string | null;
  note: string;
  owner_id: string | null;
  bought: boolean;
  created_at: string;
};

export async function fetchMoney(tripId: string): Promise<Money> {
  const db = client();
  const [funds, expenses, shares, settlements, wishes] = await Promise.all([
    db
      .from('funds')
      .select('id, trip_id, kind, label, amount, owner_id, created_at')
      .eq('trip_id', tripId)
      .order('created_at'),
    db
      .from('expenses')
      .select('id, trip_id, amount, title, category, fund_id, payer_id, spent_on, memo, created_at')
      .eq('trip_id', tripId)
      .order('created_at'),
    db.from('expense_shares').select('expense_id, user_id').eq('trip_id', tripId),
    db
      .from('settlements')
      .select(
        'id, trip_id, from_user, to_user, expense_id, amount, memo, settled_on, checked_by, created_at',
      )
      .eq('trip_id', tripId)
      .order('created_at'),
    db
      .from('wishlist_items')
      .select('id, trip_id, name, price, note, owner_id, bought, created_at')
      .eq('trip_id', tripId)
      .order('created_at'),
  ]);
  if (funds.error) throw explain(funds.error);
  if (expenses.error) throw explain(expenses.error);
  if (shares.error) throw explain(shares.error);
  if (settlements.error) throw explain(settlements.error);
  if (wishes.error) throw explain(wishes.error);

  const sharers = new Map<string, string[]>();
  for (const row of shares.data as { expense_id: string; user_id: string }[]) {
    const list = sharers.get(row.expense_id) ?? [];
    list.push(row.user_id);
    sharers.set(row.expense_id, list);
  }

  return {
    funds: (funds.data as FundRow[]).map((row) => ({
      id: row.id,
      tripId: row.trip_id,
      kind: row.kind,
      label: row.label,
      amount: Number(row.amount),
      ownerId: row.owner_id,
      createdAt: row.created_at,
    })),
    expenses: (expenses.data as ExpenseRow[]).map((row) => ({
      id: row.id,
      tripId: row.trip_id,
      amount: Number(row.amount),
      title: row.title,
      category: row.category,
      fundId: row.fund_id,
      payerId: row.payer_id,
      spentOn: row.spent_on,
      memo: row.memo,
      sharers: sharers.get(row.id) ?? [],
      createdAt: row.created_at,
    })),
    settlements: (settlements.data as SettlementRow[]).map((row) => ({
      id: row.id,
      tripId: row.trip_id,
      fromUser: row.from_user,
      toUser: row.to_user,
      expenseId: row.expense_id,
      amount: Number(row.amount),
      memo: row.memo,
      settledOn: row.settled_on,
      checkedBy: row.checked_by,
      createdAt: row.created_at,
    })),
    wishes: (wishes.data as WishRow[]).map((row) => ({
      id: row.id,
      tripId: row.trip_id,
      name: row.name,
      price: row.price === null ? null : Number(row.price),
      note: row.note,
      ownerId: row.owner_id,
      bought: row.bought,
      createdAt: row.created_at,
    })),
  };
}

// ---------------------------------------------------------------------------
// 가진 돈
// ---------------------------------------------------------------------------

export type FundInput = Pick<Fund, 'kind' | 'label' | 'amount'>;

/** ownerId를 주면 나만 보는 "내 돈", 안 주면 공금으로 넣는다. */
export async function addFund(
  tripId: string,
  input: FundInput,
  ownerId: string | null,
): Promise<void> {
  const { error } = await client().from('funds').insert({
    trip_id: tripId,
    kind: input.kind,
    label: input.label.trim(),
    amount: input.amount,
    owner_id: ownerId,
  });
  if (error) throw explain(error);
}

export async function updateFund(id: string, input: FundInput): Promise<void> {
  const { data, error } = await client()
    .from('funds')
    .update({ kind: input.kind, label: input.label.trim(), amount: input.amount })
    .eq('id', id)
    .select('id');
  if (error) throw explain(error);
  if (!data || data.length === 0) throw new Error(READ_ONLY);
}

/** 가진 돈을 지워도 거기서 낸 지출은 남는다. */
export async function deleteFund(id: string): Promise<void> {
  const { data, error } = await client().from('funds').delete().eq('id', id).select('id');
  if (error) throw explain(error);
  if (!data || data.length === 0) throw new Error(READ_ONLY);
}

// ---------------------------------------------------------------------------
// 지출
// ---------------------------------------------------------------------------

export type ExpenseInput = Pick<
  Expense,
  'amount' | 'title' | 'category' | 'fundId' | 'payerId' | 'spentOn' | 'memo' | 'sharers'
>;

/** 지출과 나눌 사람을 한 번에 저장한다. id가 없으면 새로 넣고 그 번호를 돌려준다. */
export async function saveExpense(
  tripId: string,
  id: string | null,
  input: ExpenseInput,
): Promise<string> {
  const { data, error } = await client().rpc('save_expense', {
    p_id: id,
    p_trip: tripId,
    p_amount: input.amount,
    p_title: input.title.trim(),
    p_category: input.category,
    p_fund: input.fundId,
    p_payer: input.payerId,
    p_spent_on: input.spentOn,
    p_memo: input.memo.trim(),
    p_sharers: input.sharers,
  });
  if (error) throw explain(error);
  return data as string;
}

/** 지출을 지우면 나눌 사람과 그 항목의 정산 체크도 서버에서 같이 지워진다. */
export async function deleteExpense(id: string): Promise<void> {
  const { data, error } = await client().from('expenses').delete().eq('id', id).select('id');
  if (error) throw explain(error);
  if (!data || data.length === 0) throw new Error(READ_ONLY);
}

// ---------------------------------------------------------------------------
// 정산
// ---------------------------------------------------------------------------

export type SettlementInput = {
  fromUser: string;
  toUser: string;
  /** 어느 지출의 몫인지. 금액만 적는 것이면 null */
  expenseId: string | null;
  amount: number;
  memo?: string;
  settledOn?: DateKey;
};

/** 주고받았다고 적는다. 누가 언제 체크했는지는 서버가 적는다. */
export async function addSettlement(tripId: string, input: SettlementInput): Promise<void> {
  const { error } = await client()
    .from('settlements')
    .insert({
      trip_id: tripId,
      from_user: input.fromUser,
      to_user: input.toUser,
      expense_id: input.expenseId,
      amount: input.amount,
      memo: (input.memo ?? '').trim(),
      ...(input.settledOn ? { settled_on: input.settledOn } : {}),
    });
  if (error) {
    if (error.code === '42501') throw new Error('주고받는 두 사람만 체크할 수 있어요.');
    throw explain(error);
  }
}

export async function deleteSettlement(id: string): Promise<void> {
  const { data, error } = await client().from('settlements').delete().eq('id', id).select('id');
  if (error) throw explain(error);
  if (!data || data.length === 0) throw new Error('주고받는 두 사람만 체크를 뺄 수 있어요.');
}

// ---------------------------------------------------------------------------
// 사고 싶은 것
// ---------------------------------------------------------------------------

export type WishInput = Pick<WishItem, 'name' | 'price' | 'note' | 'ownerId'>;

function wishColumns(input: WishInput) {
  return {
    name: input.name.trim(),
    price: input.price,
    note: input.note.trim(),
    owner_id: input.ownerId,
  };
}

export async function addWish(tripId: string, input: WishInput): Promise<void> {
  const { error } = await client()
    .from('wishlist_items')
    .insert({ trip_id: tripId, ...wishColumns(input) });
  if (error) throw explain(error);
}

export async function updateWish(id: string, input: WishInput): Promise<void> {
  const { data, error } = await client()
    .from('wishlist_items')
    .update(wishColumns(input))
    .eq('id', id)
    .select('id');
  if (error) throw explain(error);
  if (!data || data.length === 0) throw new Error(READ_ONLY);
}

export async function setWishBought(id: string, bought: boolean): Promise<void> {
  const { data, error } = await client()
    .from('wishlist_items')
    .update({ bought })
    .eq('id', id)
    .select('id');
  if (error) throw explain(error);
  if (!data || data.length === 0) throw new Error(READ_ONLY);
}

export async function deleteWish(id: string): Promise<void> {
  const { data, error } = await client().from('wishlist_items').delete().eq('id', id).select('id');
  if (error) throw explain(error);
  if (!data || data.length === 0) throw new Error(READ_ONLY);
}
