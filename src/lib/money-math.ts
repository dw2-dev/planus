/**
 * 돈 계산: 통화 표시, 남은 돈, 누가 누구에게 얼마를 줘야 하는지.
 * 화면도 서버도 모르는 계산만 둔다. 그래서 이 파일만 따로 돌려 검사할 수 있다.
 */
import type { DateKey } from '@/lib/dates';

export type FundKind = 'cash' | 'card';

export type Fund = {
  id: string;
  tripId: string;
  kind: FundKind;
  label: string;
  amount: number;
  /** null이면 공금(메이트 모두가 본다). 있으면 그 사람만 보는 "내 돈" */
  ownerId: string | null;
  createdAt: string;
};

export type ExpenseCategory = 'food' | 'transport' | 'shopping' | 'ticket' | 'stay' | 'etc';

export type Expense = {
  id: string;
  tripId: string;
  amount: number;
  title: string;
  category: ExpenseCategory;
  /** 어느 가진 돈에서 냈는지. 안 적었거나 내가 볼 수 없는 돈이면 화면에는 안 나온다. */
  fundId: string | null;
  /** 자기 돈으로 낸 사람. null이면 공금으로 낸 것 */
  payerId: string | null;
  spentOn: DateKey;
  memo: string;
  /** 이 지출을 나누는 사람들. 사람 수로 똑같이 나눈다. */
  sharers: string[];
  createdAt: string;
};

export type Settlement = {
  id: string;
  tripId: string;
  /** 돈을 보낸 사람과 받은 사람 */
  fromUser: string;
  toUser: string;
  /** 어느 지출의 몫인지. null이면 금액만 따로 적은 것 */
  expenseId: string | null;
  amount: number;
  memo: string;
  settledOn: DateKey;
  checkedBy: string;
  createdAt: string;
};

export type WishItem = {
  id: string;
  tripId: string;
  name: string;
  price: number | null;
  note: string;
  /** 누가 사고 싶은지. null이면 같이 */
  ownerId: string | null;
  bought: boolean;
  createdAt: string;
};

export type Money = {
  funds: Fund[];
  expenses: Expense[];
  settlements: Settlement[];
  wishes: WishItem[];
};

export const emptyMoney: Money = { funds: [], expenses: [], settlements: [], wishes: [] };

// ---------------------------------------------------------------------------
// 통화
// ---------------------------------------------------------------------------

export type Currency = {
  code: string;
  name: string;
  /** 금액 앞에 붙이는 기호. 없으면 뒤에 단위를 붙인다. */
  symbol: string | null;
  /** 금액 뒤에 붙이는 단위(원) */
  unit: string | null;
  /** 소수점 아래 자리 수 */
  decimals: number;
};

export const currencies: Currency[] = [
  { code: 'KRW', name: '원', symbol: null, unit: '원', decimals: 0 },
  { code: 'JPY', name: '엔', symbol: '¥', unit: null, decimals: 0 },
  { code: 'USD', name: '달러', symbol: '$', unit: null, decimals: 2 },
  { code: 'EUR', name: '유로', symbol: '€', unit: null, decimals: 2 },
  { code: 'CNY', name: '위안', symbol: null, unit: '위안', decimals: 2 },
  { code: 'TWD', name: '대만 달러', symbol: 'NT$', unit: null, decimals: 0 },
  { code: 'THB', name: '바트', symbol: '฿', unit: null, decimals: 2 },
  { code: 'VND', name: '동', symbol: '₫', unit: null, decimals: 0 },
  { code: 'HKD', name: '홍콩 달러', symbol: 'HK$', unit: null, decimals: 2 },
  { code: 'SGD', name: '싱가포르 달러', symbol: 'S$', unit: null, decimals: 2 },
  { code: 'GBP', name: '파운드', symbol: '£', unit: null, decimals: 2 },
  { code: 'PHP', name: '페소', symbol: '₱', unit: null, decimals: 2 },
];

/** 목록에 없는 통화는 코드를 단위로 쓴다(1,200 AUD). */
export function currencyOf(code: string): Currency {
  return (
    currencies.find((c) => c.code === code) ?? {
      code,
      name: code,
      symbol: null,
      unit: ` ${code}`,
      decimals: 2,
    }
  );
}

export function roundTo(amount: number, decimals: number): number {
  const factor = 10 ** decimals;
  // 1.005 같은 값이 아래로 깎이지 않게 아주 작은 값을 더한다.
  return Math.round((amount + Number.EPSILON * Math.sign(amount)) * factor) / factor;
}

function withCommas(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

/** 1980 → '¥1,980', 12000 → '12,000원', 12.5 → '$12.50'. 음수는 앞에 −를 붙인다. */
export function formatMoney(amount: number, code: string): string {
  const currency = currencyOf(code);
  const rounded = roundTo(Math.abs(amount), currency.decimals);
  const whole = Math.floor(rounded);
  const cents = Math.round((rounded - whole) * 10 ** currency.decimals);
  let text = withCommas(String(whole));
  // 딱 떨어지는 금액에는 .00을 붙이지 않는다.
  if (currency.decimals > 0 && cents > 0) {
    text += `.${String(cents).padStart(currency.decimals, '0')}`;
  }
  const sign = amount < 0 && rounded > 0 ? '−' : '';
  return `${sign}${currency.symbol ?? ''}${text}${currency.unit ?? ''}`;
}

/** 사람이 친 금액을 숫자로. '6,400', '6400엔', '12.5' 모두 받는다. 못 읽으면 null */
export function parseAmount(text: string): number | null {
  const cleaned = text.replace(/[^0-9.]/g, '');
  if (cleaned === '' || cleaned === '.' || cleaned.split('.').length > 2) return null;
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value > 999999999999) return null;
  return Math.round(value * 100) / 100;
}

/** 입력 칸에 다시 넣을 글자: 6400 → '6400', 12.5 → '12.5' */
export function amountText(amount: number | null): string {
  return amount === null ? '' : String(amount);
}

// ---------------------------------------------------------------------------
// 분류
// ---------------------------------------------------------------------------

export const expenseCategories: { key: ExpenseCategory; label: string }[] = [
  { key: 'food', label: '식비' },
  { key: 'transport', label: '교통' },
  { key: 'shopping', label: '쇼핑' },
  { key: 'ticket', label: '입장' },
  { key: 'stay', label: '숙소' },
  { key: 'etc', label: '기타' },
];

export function categoryLabel(category: ExpenseCategory): string {
  return expenseCategories.find((c) => c.key === category)?.label ?? '기타';
}

export function fundKindLabel(kind: FundKind): string {
  return kind === 'cash' ? '현금' : '카드';
}

// ---------------------------------------------------------------------------
// 가진 돈과 쓴 돈
// ---------------------------------------------------------------------------

/** 그 가진 돈에서 나간 금액 */
export function fundSpent(fund: Pick<Fund, 'id'>, expenses: Expense[]): number {
  return expenses.reduce((sum, e) => (e.fundId === fund.id ? sum + e.amount : sum), 0);
}

/** 내가 볼 수 있는 가진 돈 전체: 준비한 돈, 거기서 쓴 돈, 남은 돈 */
export function fundsSummary(funds: Fund[], expenses: Expense[]) {
  const ids = new Set(funds.map((f) => f.id));
  const prepared = funds.reduce((sum, f) => sum + f.amount, 0);
  const spent = expenses.reduce((sum, e) => (e.fundId && ids.has(e.fundId) ? sum + e.amount : sum), 0);
  return { prepared, spent, left: prepared - spent };
}

export function totalSpent(expenses: Expense[]): number {
  return expenses.reduce((sum, e) => sum + e.amount, 0);
}

/** 한 사람 몫. 나누는 사람이 없으면(있을 수 없지만) 전체 금액 */
export function shareOf(expense: Pick<Expense, 'amount' | 'sharers'>, decimals: number): number {
  return roundTo(expense.amount / Math.max(expense.sharers.length, 1), decimals);
}

/** 지출 가운데 내 몫을 모두 더한 것 */
export function myShareTotal(expenses: Expense[], me: string, decimals: number): number {
  return expenses.reduce(
    (sum, e) => (e.sharers.includes(me) ? sum + shareOf(e, decimals) : sum),
    0,
  );
}

export type ExpenseDay = { date: DateKey; expenses: Expense[]; total: number };

/** 지출을 날짜별로 묶는다. 최근 날짜가 위, 같은 날 안에서는 나중에 적은 것이 위 */
export function expensesByDate(expenses: Expense[]): ExpenseDay[] {
  const days = new Map<DateKey, Expense[]>();
  for (const expense of expenses) {
    const list = days.get(expense.spentOn) ?? [];
    list.push(expense);
    days.set(expense.spentOn, list);
  }
  return [...days.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([date, list]) => ({
      date,
      expenses: list.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)),
      total: totalSpent(list),
    }));
}

// ---------------------------------------------------------------------------
// 정산
// ---------------------------------------------------------------------------

/** 지출 하나에서 생기는 "누가 누구에게 얼마" */
export type Due = { expenseId: string; from: string; to: string; amount: number };

/**
 * 지출 하나를 "누가 누구에게 얼마를 줘야 하는지"로 푼다.
 *
 * - 누가 자기 돈으로 냈으면: 나누는 사람마다 한 사람 몫을 낸 사람에게 준다.
 * - 공금으로 냈으면: 공금은 모두가 똑같이 낸 돈이라고 본다. 모두가 나누면 줄 것이 없고,
 *   일부만 썼다면 쓴 사람들이 안 쓴 사람들에게 그 사람이 낸 만큼(금액 ÷ 인원)을 돌려준다.
 */
export function duesOf(expense: Expense, memberIds: string[], decimals: number): Due[] {
  const sharers = [...new Set(expense.sharers)];
  if (sharers.length === 0) return [];

  if (expense.payerId) {
    const share = roundTo(expense.amount / sharers.length, decimals);
    return sharers
      .filter((user) => user !== expense.payerId)
      .map((user) => ({
        expenseId: expense.id,
        from: user,
        to: expense.payerId as string,
        amount: share,
      }));
  }

  const everyone = new Set([...memberIds, ...sharers]);
  const others = [...everyone].filter((user) => !sharers.includes(user));
  if (others.length === 0) return [];
  const each = roundTo(expense.amount / (everyone.size * sharers.length), decimals);
  if (each <= 0) return [];
  return sharers.flatMap((from) =>
    others.map((to) => ({ expenseId: expense.id, from, to, amount: each })),
  );
}

export type DueItem = Due & {
  expense: Expense;
  /** 이미 주고받았다고 체크한 기록 */
  settled: Settlement | undefined;
};

export type PersonBalance = {
  userId: string;
  /** 이 사람과 나 사이의 항목들(최근 지출이 위) */
  items: DueItem[];
  /** 항목과 상관없이 금액만 적은 기록들 */
  lumps: Settlement[];
  /** 양수면 내가 받을 돈, 음수면 내가 보낼 돈 */
  net: number;
  /** 주고받을 것이 하나라도 있었는지 */
  hasAny: boolean;
  /** 더 주고받을 것이 없는지 */
  done: boolean;
};

/** 보는 사람(me) 기준으로, 메이트 한 사람 한 사람과 주고받을 돈 */
export function balances(
  money: Pick<Money, 'expenses' | 'settlements'>,
  memberIds: string[],
  me: string,
  decimals: number,
): PersonBalance[] {
  const byPerson = new Map<string, PersonBalance>();
  const entry = (userId: string) => {
    let found = byPerson.get(userId);
    if (!found) {
      found = { userId, items: [], lumps: [], net: 0, hasAny: false, done: true };
      byPerson.set(userId, found);
    }
    return found;
  };
  // 메이트 순서를 지키려고 먼저 자리를 만든다.
  memberIds.filter((id) => id !== me).forEach(entry);

  for (const expense of money.expenses) {
    for (const due of duesOf(expense, memberIds, decimals)) {
      if (due.from !== me && due.to !== me) continue;
      const other = due.from === me ? due.to : due.from;
      const settled = money.settlements.find(
        (s) => s.expenseId === due.expenseId && s.fromUser === due.from && s.toUser === due.to,
      );
      const person = entry(other);
      person.items.push({ ...due, expense, settled });
      if (!settled) person.net += due.to === me ? due.amount : -due.amount;
    }
  }

  for (const s of money.settlements) {
    if (s.expenseId !== null) continue;
    if (s.fromUser !== me && s.toUser !== me) continue;
    const person = entry(s.fromUser === me ? s.toUser : s.fromUser);
    person.lumps.push(s);
    // 상대가 나에게 보냈으면 받을 돈이 줄고, 내가 보냈으면 보낼 돈이 준다.
    person.net += s.fromUser === me ? s.amount : -s.amount;
  }

  const tiny = 0.5 / 10 ** decimals;
  for (const person of byPerson.values()) {
    person.net = roundTo(person.net, decimals);
    if (Math.abs(person.net) < tiny) person.net = 0;
    person.hasAny = person.items.length > 0 || person.lumps.length > 0;
    person.done = person.net === 0;
    person.items.sort((a, b) =>
      a.expense.spentOn === b.expense.spentOn
        ? a.expense.createdAt < b.expense.createdAt
          ? 1
          : -1
        : a.expense.spentOn < b.expense.spentOn
          ? 1
          : -1,
    );
    person.lumps.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }

  return [...byPerson.values()];
}

/** 받을 돈과 보낼 돈을 각각 더한 것 */
export function balanceTotals(people: PersonBalance[]) {
  let receive = 0;
  let send = 0;
  for (const person of people) {
    if (person.net > 0) receive += person.net;
    else send -= person.net;
  }
  return { receive, send };
}

// ---------------------------------------------------------------------------
// 사고 싶은 것
// ---------------------------------------------------------------------------

/** 아직 안 산 것의 개수와 예상 금액 */
export function wishSummary(wishes: WishItem[]) {
  const left = wishes.filter((w) => !w.bought);
  return {
    total: wishes.length,
    left: left.length,
    leftPrice: left.reduce((sum, w) => sum + (w.price ?? 0), 0),
    unpriced: left.filter((w) => w.price === null).length,
  };
}
