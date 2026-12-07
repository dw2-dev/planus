import { Link, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { DatePollCard } from '@/components/date-poll-card';
import { DepartPanel } from '@/components/depart-panel';
import { TripMissing } from '@/components/empty-state';
import { ErrorBox } from '@/components/form';
import { RecapPanel } from '@/components/recap-panel';
import { TodayPanel } from '@/components/today-panel';
import { TripTabs } from '@/components/trip-tabs';
import {
  ddayLabel,
  formatDate,
  parseKey,
  stayLabel,
  todayKey,
  tripPhase,
  weekdayName,
  type DateKey,
} from '@/lib/dates';
import { departWhen } from '@/lib/depart';
import { closedWarning, dayCount, dayDate, shownPlace } from '@/lib/itinerary';
import {
  balanceTotals,
  balances,
  currencyOf,
  formatMoney,
  fundsSummary,
  myShareTotal,
  totalSpent,
} from '@/lib/money';
import { dueLeftLabel, myPacking, todoDueDate, todoProgress, type Todo } from '@/lib/prep';
import { markMatesSeen } from '@/lib/seen-mates';
import { memberNames, type Trip } from '@/lib/trips';
import { useMoney, type MoneyState } from '@/lib/use-money';
import { usePlan, type PlanState } from '@/lib/use-plan';
import { usePrep, type PrepState } from '@/lib/use-prep';
import { useTrip } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

/** 2027. 2. 11 목 – 2. 15 월 · 4박 5일 */
function longDateLine(start: DateKey, end: DateKey): string {
  const a = parseKey(start);
  const b = parseKey(end);
  const head = `${formatDate(start)} ${weekdayName(start)}`;
  if (start === end) return `${head} · 당일`;
  const tail = a.year === b.year ? `${b.month + 1}. ${b.day}` : formatDate(end);
  return `${head} – ${tail} ${weekdayName(end)} · ${stayLabel(start, end)}`;
}

/**
 * 여행 개요(시안 04). 날짜와 메이트, 그리고 준비·일정·예산이 어디까지 됐는지 보여 준다.
 * 여행 중에는 맨 위에 "오늘"(시안 19)이, 다녀온 뒤에는 "돌아보기"(시안 21)가 먼저 나온다.
 * 출발 전날과 출발하는 날에는 그보다 위에 "출발 카드"(안 챙긴 짐, 남은 할 일, 첫 일정)가 뜬다.
 * 날짜를 못 정한 여행은 맨 위에 달력을 두고, 메이트마다 되는 날을 골라 겹치는 날로 정하게 한다.
 */
export default function TripScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme } = useAppTheme();
  const { trip, me, status, error, loaded } = useTrip(id);
  const prep = usePrep(id);
  const plan = usePlan(id);
  const money = useMoney(id);
  const today = todayKey();

  // 여행을 열면 새로 들어온 메이트를 본 것으로 친다(홈의 피넛 인사말이 더 알리지 않게).
  useEffect(() => {
    if (trip) markMatesSeen(trip);
  }, [trip]);

  if (!trip) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Stack.Screen options={{ title: '여행' }} />
        {status === 'error' ? (
          <ErrorBox message={error} />
        ) : !loaded ? (
          <ActivityIndicator color={theme.accentText} />
        ) : (
          <TripMissing />
        )}
      </View>
    );
  }

  const phase = tripPhase(trip.startDate, trip.endDate, today);
  const depart = departWhen(trip.startDate, today);

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <Stack.Screen
          options={{
            title: '여행',
            headerRight: me?.canEdit
              ? () => (
                  <Link href={{ pathname: '/trips/[id]/edit', params: { id: trip.id } }} asChild>
                    <Pressable style={styles.headerLink} accessibilityRole="button">
                      <Text style={[styles.headerLinkLabel, { color: theme.accentText }]}>
                        여행 수정
                      </Text>
                    </Pressable>
                  </Link>
                )
              : undefined,
          }}
        />

        <View style={styles.top}>
          <View style={styles.topText}>
            <Text style={styles.name} accessibilityRole="header">
              {trip.name}
            </Text>
            <Text style={styles.dates}>
              {trip.startDate && trip.endDate
                ? longDateLine(trip.startDate, trip.endDate)
                : '날짜 정하는 중'}
            </Text>
            {!!trip.place && <Text style={styles.dates}>{trip.place}</Text>}
          </View>
          <View style={[styles.badge, { backgroundColor: trip.color }]}>
            <Text style={styles.badgeLabel}>{ddayLabel(trip.startDate, trip.endDate, today)}</Text>
          </View>
        </View>

        {phase === 'undated' && <DatePollCard trip={trip} myId={me?.userId} />}

        {me && depart && (
          <DepartPanel key={trip.id} trip={trip} when={depart} prep={prep} plan={plan} me={me} />
        )}

        <Link href={{ pathname: '/trips/[id]/mates', params: { id: trip.id } }} asChild>
          <Pressable style={styles.mates} accessibilityRole="button">
            <View style={styles.avatars}>
              {trip.members.slice(0, 4).map((member, index) => (
                <View key={member.userId} style={[styles.avatarRing, index > 0 && styles.overlap]}>
                  <Avatar name={member.nickname} size={32} />
                </View>
              ))}
            </View>
            <Text style={styles.matesLabel} numberOfLines={1}>
              {memberNames(trip)}
            </Text>
            <Text style={[styles.matesAction, { color: theme.accentText }]}>메이트 초대 ›</Text>
          </Pressable>
        </Link>

        {me && phase === 'ongoing' && <TodayPanel trip={trip} plan={plan} money={money} me={me} />}
        {me && phase === 'past' && (
          <RecapPanel trip={trip} plan={plan} money={money} prep={prep} me={me} />
        )}

        <PrepCard tripId={trip.id} tripStart={trip.startDate} prep={prep} myId={me?.userId} />

        <PlanCard trip={trip} plan={plan} />

        <MoneyCard trip={trip} money={money} myId={me?.userId} />
      </ScrollView>
      <TripTabs trip={trip} current="home" />
    </View>
  );
}

type PrepCardProps = {
  tripId: string;
  tripStart: DateKey | null;
  prep: PrepState;
  myId: string | undefined;
};

/** 준비가 얼마나 됐는지와, 가장 급한 할 일 하나를 보여 준다. 누르면 준비 화면으로 간다. */
function PrepCard({ tripId, tripStart, prep, myId }: PrepCardProps) {
  const { theme } = useAppTheme();
  const today = todayKey();
  const todos = todoProgress(prep.todos);
  const packing = myPacking(prep.items, myId ?? '');

  // 기한이 가장 가까운(또는 가장 많이 지난) 안 끝난 할 일
  const next = prep.todos
    .filter((todo) => !todo.done)
    .map((todo) => ({ todo, due: todoDueDate(todo, tripStart) }))
    .filter((entry): entry is { todo: Todo; due: DateKey } => entry.due !== null)
    .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0))[0];

  let line: string;
  if (!prep.loaded) line = prep.status === 'error' ? '준비를 불러오지 못했어요' : '불러오는 중…';
  else if (todos.total === 0 && packing.total === 0) line = '할 일과 짐 목록을 적어 두세요';
  else if (next) line = `${next.todo.title} · ${dueLeftLabel(next.due, today)}`;
  else if (todos.total > 0 && todos.done === todos.total) line = '할 일을 모두 끝냈어요';
  else if (todos.total === 0) {
    line = packing.done === packing.total ? '내 짐을 모두 챙겼어요' : '아직 안 챙긴 짐이 있어요';
  } else line = '기한 없는 할 일이 남아 있어요';

  const late = !!next && next.due < today;

  return (
    <Link href={{ pathname: '/trips/[id]/prep', params: { id: tripId } }} asChild>
      <Pressable style={styles.card} accessibilityRole="button" accessibilityLabel="준비 열기">
        <View style={styles.prepHead}>
          <Text style={styles.cardTitle}>준비</Text>
          <Text style={[styles.matesAction, { color: theme.accentText }]}>열기 ›</Text>
        </View>
        <View style={styles.prepCounts}>
          <View style={styles.prepCount}>
            <Text style={styles.prepNumber}>
              {todos.done}
              <Text style={styles.prepTotal}>/{todos.total}</Text>
            </Text>
            <Text style={styles.prepLabel}>할 일</Text>
          </View>
          <View style={styles.prepCount}>
            <Text style={styles.prepNumber}>
              {packing.done}
              <Text style={styles.prepTotal}>/{packing.total}</Text>
            </Text>
            <Text style={styles.prepLabel}>내 짐</Text>
          </View>
        </View>
        <Text style={[styles.prepLine, late && { color: base.danger }]} numberOfLines={1}>
          {line}
        </Text>
      </Pressable>
    </Link>
  );
}

/** 일정을 며칠이나 채웠는지와, 쉬는 날에 넣어 둔 곳이 있는지 보여 준다. */
function PlanCard({ trip, plan }: { trip: Trip; plan: PlanState }) {
  const { theme } = useAppTheme();
  const days = dayCount(trip, plan.stops);
  const filled = new Set(plan.stops.map((stop) => stop.day)).size;
  const unplaced = plan.places.filter(
    (place) => !plan.stops.some((stop) => stop.placeId === place.id),
  ).length;
  const closed = plan.stops.filter((stop) =>
    closedWarning(shownPlace(stop, plan).place, dayDate(trip, stop.day)),
  ).length;

  let line: string;
  if (!plan.loaded) line = plan.status === 'error' ? '일정을 불러오지 못했어요' : '불러오는 중…';
  else if (plan.places.length === 0) line = '가고 싶은 곳부터 모아 보세요';
  else if (closed > 0) line = `쉬는 날에 넣어 둔 곳이 ${closed}곳 있어요`;
  else if (unplaced > 0) line = `아직 일정에 안 넣은 곳 ${unplaced}곳`;
  else line = '가고 싶은 곳을 모두 일정에 넣었어요';

  return (
    <Link href={{ pathname: '/trips/[id]/plan', params: { id: trip.id } }} asChild>
      <Pressable style={styles.card} accessibilityRole="button" accessibilityLabel="일정 열기">
        <View style={styles.prepHead}>
          <Text style={styles.cardTitle}>일정</Text>
          <Text style={[styles.matesAction, { color: theme.accentText }]}>열기 ›</Text>
        </View>
        <View style={styles.prepCounts}>
          <View style={styles.prepCount}>
            <Text style={styles.prepNumber}>
              {plan.stops.length}
              <Text style={styles.prepTotal}>곳</Text>
            </Text>
            <Text style={styles.prepLabel}>일정에 넣은 곳</Text>
          </View>
          <View style={styles.prepCount}>
            <Text style={styles.prepNumber}>
              {filled}
              <Text style={styles.prepTotal}>{trip.startDate ? `/${days}일` : '일'}</Text>
            </Text>
            <Text style={styles.prepLabel}>채운 날</Text>
          </View>
        </View>
        <Text style={[styles.prepLine, closed > 0 && { color: base.warning }]} numberOfLines={1}>
          {line}
        </Text>
      </Pressable>
    </Link>
  );
}

/** 쓴 돈과 남은 돈, 그리고 주고받을 돈이 남았는지 보여 준다. */
function MoneyCard({
  trip,
  money,
  myId,
}: {
  trip: Trip;
  money: MoneyState;
  myId: string | undefined;
}) {
  const { theme } = useAppTheme();
  const code = trip.currency;
  const decimals = currencyOf(code).decimals;
  const spent = totalSpent(money.expenses);
  // 공금이 있으면 남은 공금을, 없으면 내가 볼 수 있는 가진 돈 전체를 보여 준다(예산 화면 맨 위와 같게).
  const poolFunds = money.funds.filter((fund) => fund.ownerId === null);
  const hasPool = poolFunds.length > 0;
  const funds = fundsSummary(hasPool ? poolFunds : money.funds, money.expenses);
  const hasFunds = money.funds.length > 0;
  const totals = balanceTotals(
    balances(
      money,
      trip.members.map((m) => m.userId),
      myId ?? '',
      decimals,
    ),
  );

  let line: string;
  if (!money.loaded) line = money.status === 'error' ? '예산을 불러오지 못했어요' : '불러오는 중…';
  else if (money.expenses.length === 0 && !hasFunds) line = '가진 돈과 쓴 돈을 적어 보세요';
  else if (totals.receive > 0 || totals.send > 0) {
    line = [
      totals.receive > 0 ? `받을 돈 ${formatMoney(totals.receive, code)}` : '',
      totals.send > 0 ? `보낼 돈 ${formatMoney(totals.send, code)}` : '',
    ]
      .filter(Boolean)
      .join(' · ');
  } else if (trip.members.length > 1) line = '주고받을 돈이 없어요';
  else line = `지출 ${money.expenses.length}개를 적었어요`;

  return (
    <Link href={{ pathname: '/trips/[id]/money', params: { id: trip.id } }} asChild>
      <Pressable style={styles.card} accessibilityRole="button" accessibilityLabel="예산 열기">
        <View style={styles.prepHead}>
          <Text style={styles.cardTitle}>예산</Text>
          <Text style={[styles.matesAction, { color: theme.accentText }]}>열기 ›</Text>
        </View>
        <View style={styles.prepCounts}>
          <View style={styles.prepCount}>
            <Text style={styles.prepNumber}>{formatMoney(spent, code)}</Text>
            <Text style={styles.prepLabel}>쓴 돈</Text>
          </View>
          <View style={styles.prepCount}>
            <Text style={[styles.prepNumber, hasFunds && funds.left < 0 && { color: base.danger }]}>
              {formatMoney(
                hasFunds ? funds.left : myShareTotal(money.expenses, myId ?? '', decimals),
                code,
              )}
            </Text>
            <Text style={styles.prepLabel}>
              {hasPool ? '공금 남은 돈' : hasFunds ? '남은 돈' : '내 몫'}
            </Text>
          </View>
        </View>
        <Text style={styles.prepLine} numberOfLines={1}>
          {line}
        </Text>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  prepHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  prepCounts: { flexDirection: 'row', gap: 8 },
  prepCount: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: base.chip,
    gap: 1,
  },
  prepNumber: { fontSize: 20, fontWeight: '700', color: base.ink },
  prepTotal: { fontSize: 14, fontWeight: '500', color: base.sub },
  prepLabel: { fontSize: 12, color: base.sub },
  prepLine: { fontSize: 13, color: base.sub },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 4 },
  screen: { flex: 1 },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 24, gap: 12 },
  headerLink: { minHeight: 44, paddingHorizontal: 8, justifyContent: 'center' },
  headerLinkLabel: { fontSize: 14, fontWeight: '500' },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  topText: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontSize: 22, fontWeight: '700', color: base.ink },
  dates: { fontSize: 13, color: base.sub },
  badge: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 14 },
  badgeLabel: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  mates: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 56,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: base.card,
  },
  avatars: { flexDirection: 'row' },
  // 겹쳐 놓은 동그라미가 한 덩어리로 보이지 않게 흰 테두리를 두른다.
  avatarRing: { borderRadius: 18, borderWidth: 2, borderColor: base.card },
  overlap: { marginLeft: -10 },
  matesLabel: { flex: 1, minWidth: 0, fontSize: 14, color: base.ink },
  matesAction: { fontSize: 13, fontWeight: '500' },
  card: { backgroundColor: base.card, borderRadius: 20, padding: 16, gap: 10 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: base.ink },
});
