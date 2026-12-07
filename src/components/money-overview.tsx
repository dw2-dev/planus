import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { tripDayLabel } from '@/components/day-field';
import { parseKey, weekdayName, type DateKey } from '@/lib/dates';
import {
  categoryLabel,
  expenseVerdict,
  currencyOf,
  expensesByDate,
  formatMoney,
  fundKindLabel,
  fundSpent,
  fundsSummary,
  myShareTotal,
  totalSpent,
  type Expense,
  type Fund,
  type Money,
} from '@/lib/money';
import { isPendingId } from '@/lib/outbox';
import { approxKrw, rateLine, useKrwRate } from '@/lib/rates';
import type { Member, Trip } from '@/lib/trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

type Props = { trip: Trip; money: Money; me: Member };

/** 누가 냈는지 한마디: 공금 / 내가 냄 / 지수 냄 */
export function payerLine(expense: Expense, trip: Trip, myId: string): string {
  if (!expense.payerId) return '공금';
  if (expense.payerId === myId) return '내가 냄';
  const payer = trip.members.find((m) => m.userId === expense.payerId);
  return `${payer?.nickname ?? '나간 메이트'} 냄`;
}

/** 누구 것인지 한마디: 모두 / 지수 것 / 2명 */
export function sharersLine(expense: Expense, trip: Trip, myId: string): string {
  const members = trip.members;
  if (members.length <= 1) return '';
  if (members.every((m) => expense.sharers.includes(m.userId))) return '모두';
  if (expense.sharers.length === 1) {
    if (expense.sharers[0] === myId) return '내 것';
    const one = members.find((m) => m.userId === expense.sharers[0]);
    return `${one?.nickname ?? '나간 메이트'} 것`;
  }
  return `${expense.sharers.length}명`;
}

/** 2. 12 금 */
function dayHead(date: DateKey): string {
  const { month, day } = parseKey(date);
  return `${month + 1}. ${day} ${weekdayName(date)}`;
}

/** 가진 돈과 쓴 돈(시안 12). 맨 위에 남은 공금, 그 아래 가진 돈 목록과 날짜별 지출 */
export function MoneyOverview({ trip, money, me }: Props) {
  const { theme } = useAppTheme();
  const code = trip.currency;
  const currency = currencyOf(code);
  // 원화로도 어림해 보여 준다(원화 여행이거나 설정에서 껐으면 null).
  const rate = useKrwRate(code);
  // 맨 위에는 공금을 둔다. 내 돈(나만 보는 돈)은 그 아래에 따로 보여 준다.
  const poolFunds = money.funds.filter((fund) => fund.ownerId === null);
  const myFunds = money.funds.filter((fund) => fund.ownerId !== null);
  const pool = fundsSummary(poolFunds, money.expenses);
  const own = fundsSummary(myFunds, money.expenses);
  const hasPool = poolFunds.length > 0;
  const hasOwn = myFunds.length > 0;
  const spent = totalSpent(money.expenses);
  const mine = myShareTotal(money.expenses, me.userId, currency.decimals);
  const days = expensesByDate(money.expenses);
  const hasFunds = money.funds.length > 0;
  /** 공금에 누가 얼마 넣었는지 한 줄: 하늘 ¥30,000 · 지수 ¥30,000 */
  const putsLine = (fund: Fund): string =>
    money.contributions
      .filter((c) => c.fundId === fund.id)
      .map((c) => {
        const name =
          c.userId === me.userId
            ? '나'
            : (trip.members.find((m) => m.userId === c.userId)?.nickname ?? '나간 메이트');
        return `${name} ${formatMoney(c.amount, code)}`;
      })
      .join(' · ');
  // 맨 위 큰 숫자: 공금이 있으면 공금, 없고 내 돈만 있으면 내 돈, 둘 다 없으면 쓴 돈
  const top = hasPool
    ? {
        label: '공금 남은 돈',
        amount: pool.left,
        detail: `모은 ${formatMoney(pool.prepared, code)} 중 ${formatMoney(pool.spent, code)} 썼어요`,
      }
    : hasOwn
      ? {
          label: '내 돈 남은 돈 · 나만 보여요',
          amount: own.left,
          detail: `준비한 ${formatMoney(own.prepared, code)} 중 ${formatMoney(own.spent, code)} 썼어요`,
        }
      : {
          label: '쓴 돈',
          amount: spent,
          detail:
            trip.moneyMode === 'pool'
              ? '모은 공금을 아래 "가진 돈"에 적어 두면 남은 공금이 여기에 보여요'
              : '가진 돈을 적어 두면 남은 돈이 보여요',
        };

  const settingsLine = `${currency.name}(${code}) · ${
    trip.dailyBudget === null ? '하루 예산 없음' : `하루 ${formatMoney(trip.dailyBudget, code)}`
  }`;

  return (
    <View style={styles.wrap}>
      <View style={styles.card}>
        <Text style={styles.small}>{top.label}</Text>
        <Text style={[styles.big, hasFunds && top.amount < 0 && { color: base.danger }]}>
          {formatMoney(top.amount, code)}
        </Text>
        {rate && top.amount !== 0 && <Text style={styles.krw}>{approxKrw(top.amount, rate)}</Text>}
        <Text style={styles.small}>{top.detail}</Text>
        {hasPool && hasOwn && (
          <View style={styles.ownLine}>
            <Text style={styles.small}>내 돈 남은 돈 · 나만 보여요</Text>
            <Text style={[styles.ownAmount, own.left < 0 && { color: base.danger }]}>
              {formatMoney(own.left, code)}
            </Text>
          </View>
        )}
        <View style={styles.stats}>
          <View style={styles.stat}>
            <Text style={styles.statNumber}>{formatMoney(spent, code)}</Text>
            <Text style={styles.small}>모두 쓴 돈</Text>
            {rate && spent > 0 && <Text style={styles.small}>{approxKrw(spent, rate)}</Text>}
          </View>
          <View style={styles.stat}>
            <Text style={styles.statNumber}>{formatMoney(mine, code)}</Text>
            <Text style={styles.small}>내 몫</Text>
            {rate && mine > 0 && <Text style={styles.small}>{approxKrw(mine, rate)}</Text>}
          </View>
        </View>
        {me.canEdit ? (
          <Link href={{ pathname: '/trips/[id]/money-settings', params: { id: trip.id } }} asChild>
            <Pressable
              style={styles.settings}
              accessibilityRole="button"
              accessibilityLabel="통화와 하루 예산 바꾸기">
              <Text style={styles.small}>{settingsLine}</Text>
              <Text style={[styles.action, { color: theme.accentText }]}>바꾸기 ›</Text>
            </Pressable>
          </Link>
        ) : (
          <Text style={styles.small}>{settingsLine}</Text>
        )}
        {rate && <Text style={styles.small}>{rateLine(code, rate)} · 참고용</Text>}
      </View>

      {/* 가진 돈을 먼저 적고 나서 지출을 적는 순서라, 가진 돈을 지출 입력보다 위에 둔다. */}
      <View style={styles.card}>
        <View style={styles.head}>
          <Text style={styles.title}>가진 돈</Text>
          <Link href={{ pathname: '/trips/[id]/fund', params: { id: trip.id } }} asChild>
            <Pressable
              style={styles.headLink}
              accessibilityRole="button"
              accessibilityLabel="가진 돈 추가">
              <Text style={[styles.action, { color: theme.accentText }]}>+ 추가</Text>
            </Pressable>
          </Link>
        </View>
        {!hasFunds && (
          <Text style={styles.small}>
            환전한 현금이나 여행 카드에 넣어 둔 돈을 적어 두세요. {'"내 돈"'}으로 적으면 나만 볼 수
            있어요.
          </Text>
        )}
        {money.funds.map((fund) => (
          <FundRow
            key={fund.id}
            trip={trip}
            fund={fund}
            spent={fundSpent(fund, money.expenses)}
            puts={putsLine(fund)}
            canOpen={fund.ownerId !== null || me.canEdit}
          />
        ))}
      </View>

      {me.canEdit && (
        <Link href={{ pathname: '/trips/[id]/expense', params: { id: trip.id } }} asChild>
          <Pressable
            style={StyleSheet.flatten([styles.addExpense, { backgroundColor: theme.accent }])}
            accessibilityRole="button"
            accessibilityLabel="지출 입력">
            <Text style={[styles.addExpenseLabel, { color: theme.onAccent }]}>+ 지출 입력</Text>
          </Pressable>
        </Link>
      )}

      {days.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.title}>아직 적은 지출이 없어요</Text>
          <Text style={styles.small}>
            쓴 돈을 적으면 날짜별로 모이고, 누가 누구에게 얼마를 줄지 정산에서 계산돼요.
          </Text>
        </View>
      ) : (
        days.map((day) => {
          const label = tripDayLabel(trip, day.date);
          const over = trip.dailyBudget !== null && day.total > trip.dailyBudget;
          return (
            <View key={day.date} style={styles.card}>
              <View style={styles.head}>
                <Text style={styles.title}>
                  {dayHead(day.date)}
                  {label ? <Text style={styles.dayLabel}>{`  ${label}`}</Text> : null}
                </Text>
                <Text style={[styles.dayTotal, over && { color: base.warning }]}>
                  {formatMoney(day.total, code)}
                  {trip.dailyBudget !== null && (
                    <Text
                      style={styles.dayBudget}>{` / ${formatMoney(trip.dailyBudget, code)}`}</Text>
                  )}
                </Text>
              </View>
              {over && trip.dailyBudget !== null && (
                <Text style={styles.over}>
                  하루 예산보다 {formatMoney(day.total - trip.dailyBudget, code)} 더 썼어요
                </Text>
              )}
              {day.expenses.map((expense) => (
                <ExpenseRow
                  key={expense.id}
                  trip={trip}
                  expense={expense}
                  myId={me.userId}
                  canEdit={me.canEdit}
                  verdict={expenseVerdict(
                    money.expenseReviews.filter((review) => review.expenseId === expense.id),
                    expense.category,
                  )}
                />
              ))}
            </View>
          );
        })
      )}
    </View>
  );
}

function FundRow({
  trip,
  fund,
  spent,
  puts,
  canOpen,
}: {
  trip: Trip;
  fund: Fund;
  spent: number;
  /** 누가 얼마 넣었는지(적어 둔 것이 없으면 빈 글자) */
  puts: string;
  canOpen: boolean;
}) {
  const code = trip.currency;
  const left = fund.amount - spent;

  const body = (
    <>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {fund.label}
        </Text>
        <Text style={styles.small} numberOfLines={1}>
          {fundKindLabel(fund.kind)} · {fund.ownerId ? '내 돈 · 나만 보여요' : '공금'}
        </Text>
        {puts ? (
          <Text style={styles.small} numberOfLines={2}>
            {puts}
          </Text>
        ) : null}
      </View>
      <View style={styles.rowRight}>
        <Text style={[styles.rowAmount, left < 0 && { color: base.danger }]}>
          {formatMoney(left, code)}
        </Text>
        <Text style={styles.small}>{formatMoney(fund.amount, code)} 중 남음</Text>
      </View>
    </>
  );

  if (!canOpen) return <View style={styles.row}>{body}</View>;

  return (
    <Link href={{ pathname: '/trips/[id]/fund', params: { id: trip.id, fund: fund.id } }} asChild>
      <Pressable
        style={styles.row}
        accessibilityRole="button"
        accessibilityLabel={`${fund.label} 고치기, ${formatMoney(left, code)} 남음`}>
        {body}
      </Pressable>
    </Link>
  );
}

function ExpenseRow({
  trip,
  expense,
  myId,
  canEdit,
  verdict,
}: {
  trip: Trip;
  expense: Expense;
  myId: string;
  canEdit: boolean;
  /** 이 지출에 남긴 후기 한마디. 없으면 빈 글자 */
  verdict: string;
}) {
  const { theme } = useAppTheme();
  const code = trip.currency;
  const line = [
    categoryLabel(expense.category),
    payerLine(expense, trip, myId),
    sharersLine(expense, trip, myId),
  ]
    .filter(Boolean)
    .join(' · ');

  // 인터넷이 없을 때 적은 지출: 아직 서버에 안 올라가서 고칠 수 없다.
  const waiting = isPendingId(expense.id);

  const body = (
    <>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {expense.title}
        </Text>
        <Text style={[styles.small, waiting && { color: base.warning }]} numberOfLines={1}>
          {waiting ? '폰에 적어 둠 · 연결되면 올려요' : line}
        </Text>
      </View>
      <Text style={styles.rowAmount}>{formatMoney(expense.amount, code)}</Text>
    </>
  );

  if (waiting) return <View style={styles.row}>{body}</View>;

  // 후기는 "보기만" 메이트도 남길 수 있어서, 지출을 고치는 자리와 따로 둔다.
  const reviewButton = (
    <Link
      href={{
        pathname: '/trips/[id]/expense-review',
        params: { id: trip.id, expense: expense.id },
      }}
      asChild>
      <Pressable
        style={StyleSheet.flatten([styles.reviewButton, { backgroundColor: theme.tint }])}
        accessibilityRole="button"
        accessibilityLabel={`${expense.title} 후기${verdict ? `, ${verdict}` : ' 남기기'}`}>
        <Text style={[styles.reviewLabel, { color: theme.accentText }]} numberOfLines={1}>
          {verdict || '후기'}
        </Text>
      </Pressable>
    </Link>
  );

  if (!canEdit) {
    return (
      <View style={styles.row}>
        {body}
        {reviewButton}
      </View>
    );
  }

  return (
    <View style={styles.row}>
      <Link
        href={{ pathname: '/trips/[id]/expense', params: { id: trip.id, expense: expense.id } }}
        asChild>
        <Pressable
          style={styles.rowMain}
          accessibilityRole="button"
          accessibilityLabel={`${expense.title} ${formatMoney(expense.amount, code)} 고치기`}>
          {body}
        </Pressable>
      </Link>
      {reviewButton}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  card: {
    backgroundColor: base.card,
    borderRadius: 20,
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 6,
  },
  small: { fontSize: 12, color: base.sub },
  big: { fontSize: 28, fontWeight: '700', color: base.ink },
  krw: { fontSize: 14, color: base.sub, marginTop: -4 },
  ownLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 4,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: base.line,
  },
  ownAmount: { fontSize: 15, fontWeight: '700', color: base.ink },
  stats: { flexDirection: 'row', gap: 8, marginTop: 6 },
  stat: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: base.chip,
    gap: 1,
  },
  statNumber: { fontSize: 16, fontWeight: '700', color: base.ink },
  settings: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  action: { fontSize: 13, fontWeight: '500' },
  addExpense: { minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  addExpenseLabel: { fontSize: 16, fontWeight: '700' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  headLink: { minHeight: 44, paddingHorizontal: 4, justifyContent: 'center' },
  title: { fontSize: 15, fontWeight: '700', color: base.ink },
  dayLabel: { fontSize: 12, fontWeight: '500', color: base.sub },
  dayTotal: { fontSize: 14, fontWeight: '700', color: base.ink },
  dayBudget: { fontSize: 12, fontWeight: '500', color: base.sub },
  over: { fontSize: 12, color: base.warning },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  rowText: { flex: 1, minWidth: 0, gap: 1 },
  rowTitle: { fontSize: 15, color: base.ink },
  rowRight: { alignItems: 'flex-end', gap: 1 },
  rowAmount: { fontSize: 15, fontWeight: '700', color: base.ink },
  rowMain: { flex: 1, minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 10 },
  reviewButton: {
    minHeight: 44,
    maxWidth: 96,
    paddingHorizontal: 10,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewLabel: { fontSize: 12, fontWeight: '700' },
});
