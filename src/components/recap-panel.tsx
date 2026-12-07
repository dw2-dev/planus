import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ratingLabel, shownPlace, type Review, type Stop } from '@/lib/itinerary';
import {
  balanceTotals,
  balances,
  currencyOf,
  expenseCategories,
  expenseVerdict,
  formatMoney,
  fundsSummary,
  totalSpent,
} from '@/lib/money';
import type { Member, Trip } from '@/lib/trips';
import type { MoneyState } from '@/lib/use-money';
import type { PlanState } from '@/lib/use-plan';
import type { PrepState } from '@/lib/use-prep';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

type Props = { trip: Trip; plan: PlanState; money: MoneyState; prep: PrepState; me: Member };

/** 한 곳의 후기를 한마디로: 2명 또 갈래 / 의견 갈림 / 괜찮았어 */
function verdict(reviews: Review[]): string {
  const kinds = new Set(reviews.map((r) => r.rating));
  if (kinds.size > 1) return '의견 갈림';
  const label = ratingLabel(reviews[0].rating);
  return reviews.length > 1 ? `${reviews.length}명 ${label}` : label;
}

/** 여행 끝난 뒤 돌아보기(시안 21). 다녀온 곳, 쓴 돈, 후기, 정산, 다음 여행에 가져갈 것 */
export function RecapPanel({ trip, plan, money, prep, me }: Props) {
  const { theme } = useAppTheme();
  const code = trip.currency;
  const decimals = currencyOf(code).decimals;

  const spent = totalSpent(money.expenses);
  const funds = fundsSummary(money.funds, money.expenses);
  const byCategory = expenseCategories
    .map((category) => ({
      ...category,
      amount: money.expenses.reduce((sum, e) => (e.category === category.key ? sum + e.amount : sum), 0),
    }))
    .filter((c) => c.amount > 0)
    .sort((a, b) => b.amount - a.amount);
  const top = byCategory[0]?.amount ?? 0;

  const swapped = plan.planBs.filter((b) => b.active).length;
  const nameOf = (stop: Stop) => shownPlace(stop, plan).place?.name ?? '지워진 장소';
  const reviewed = plan.stops
    .map((stop) => ({ stop, reviews: plan.reviews.filter((r) => r.stopId === stop.id) }))
    .filter((entry) => entry.reviews.length > 0)
    // 다시 가고 싶은 곳이 위로
    .sort((a, b) => {
      const score = (list: Review[]) => list.filter((r) => r.rating === 'again').length / list.length;
      return score(b.reviews) - score(a.reviews) || a.stop.day - b.stop.day;
    });
  // 지출에 남긴 후기(먹은 것, 산 것). 또 하고 싶은 것이 위로 온다.
  const spentReviewed = money.expenses
    .map((expense) => ({
      expense,
      reviews: money.expenseReviews.filter((r) => r.expenseId === expense.id),
    }))
    .filter((entry) => entry.reviews.length > 0)
    .sort((a, b) => {
      const score = (entry: typeof a) =>
        entry.reviews.filter((r) => r.rating === 'again').length / entry.reviews.length;
      return score(b) - score(a) || (a.expense.spentOn < b.expense.spentOn ? -1 : 1);
    });
  const mineMissing = plan.stops.filter(
    (stop) => !plan.reviews.some((r) => r.stopId === stop.id && r.userId === me.userId),
  );

  const totals = balanceTotals(
    balances(
      money,
      trip.members.map((m) => m.userId),
      me.userId,
      decimals,
    ),
  );
  const settled = totals.receive === 0 && totals.send === 0;

  const unvisited = plan.places.filter((place) => {
    const used = plan.stops.some((s) => s.placeId === place.id);
    const asPlanB = plan.planBs.some((b) => b.placeId === place.id);
    return !used && !asPlanB;
  }).length;
  const packing = prep.items.length;

  return (
    <View style={styles.wrap}>
      <View style={styles.card}>
        <Text style={styles.title}>돌아보기</Text>
        <View style={styles.stats}>
          <View style={styles.stat}>
            <Text style={styles.statNumber}>
              {plan.stops.length}
              <Text style={styles.statUnit}>곳</Text>
            </Text>
            <Text style={styles.small}>다녀온 곳</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statNumber} numberOfLines={1} adjustsFontSizeToFit>
              {formatMoney(spent, code)}
            </Text>
            <Text style={styles.small}>쓴 돈</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statNumber}>
              {swapped}
              <Text style={styles.statUnit}>번</Text>
            </Text>
            <Text style={styles.small}>플랜 B</Text>
          </View>
        </View>
      </View>

      {byCategory.length > 0 && (
        <Link href={{ pathname: '/trips/[id]/money', params: { id: trip.id } }} asChild>
          <Pressable style={styles.card} accessibilityRole="button" accessibilityLabel="어디에 썼나, 예산 열기">
            <View style={styles.head}>
              <Text style={styles.title}>어디에 썼나</Text>
              <Text style={[styles.action, { color: theme.accentText }]}>예산 ›</Text>
            </View>
            {money.funds.length > 0 && (
              <Text style={styles.small}>
                준비한 {formatMoney(funds.prepared, code)} 중 {formatMoney(funds.left, code)} 남음
              </Text>
            )}
            {byCategory.map((category) => (
              <View key={category.key} style={styles.barRow}>
                <Text style={styles.barLabel}>{category.label}</Text>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.bar,
                      { width: `${Math.max((category.amount / top) * 100, 4)}%`, backgroundColor: theme.accent },
                    ]}
                  />
                </View>
                <Text style={styles.barAmount}>{formatMoney(category.amount, code)}</Text>
              </View>
            ))}
          </Pressable>
        </Link>
      )}

      <Link href={{ pathname: '/trips/[id]/plan', params: { id: trip.id } }} asChild>
        <Pressable style={styles.card} accessibilityRole="button" accessibilityLabel="후기 모아 보기, 일정 열기">
          <View style={styles.head}>
            <Text style={styles.title}>후기 모아 보기</Text>
            <Text style={[styles.action, { color: theme.accentText }]}>
              {plan.reviews.length}개 전체 ›
            </Text>
          </View>
          {reviewed.length === 0 && <Text style={styles.small}>아직 남긴 후기가 없어요.</Text>}
          {reviewed.slice(0, 5).map(({ stop, reviews }) => (
            <View key={stop.id} style={styles.reviewRow}>
              <Text style={styles.reviewName} numberOfLines={1}>
                {nameOf(stop)}
              </Text>
              <Text style={styles.small}>{verdict(reviews)}</Text>
            </View>
          ))}
          {mineMissing.length > 0 && (
            <Text style={styles.small}>내 후기를 안 남긴 곳이 {mineMissing.length}곳 있어요.</Text>
          )}
        </Pressable>
      </Link>

      {spentReviewed.length > 0 && (
        <Link href={{ pathname: '/trips/[id]/money', params: { id: trip.id } }} asChild>
          <Pressable
            style={styles.card}
            accessibilityRole="button"
            accessibilityLabel="먹은 것과 산 것 후기, 예산 열기">
            <View style={styles.head}>
              <Text style={styles.title}>먹은 것 · 산 것 후기</Text>
              <Text style={[styles.action, { color: theme.accentText }]}>
                {spentReviewed.length}개 ›
              </Text>
            </View>
            {spentReviewed.slice(0, 5).map(({ expense, reviews }) => (
              <View key={expense.id} style={styles.reviewRow}>
                <Text style={styles.reviewName} numberOfLines={1}>
                  {expense.title}
                </Text>
                <Text style={styles.small}>{expenseVerdict(reviews, expense.category)}</Text>
              </View>
            ))}
          </Pressable>
        </Link>
      )}

      {trip.members.length > 1 && (
        <Link href={{ pathname: '/trips/[id]/money', params: { id: trip.id, tab: 'settle' } }} asChild>
          <Pressable style={styles.line} accessibilityRole="button" accessibilityLabel="정산 열기">
            <Text style={[styles.lineTitle, !settled && { color: base.warning }]}>
              {settled ? '정산 끝' : '정산이 남았어요'}
            </Text>
            <Text style={styles.lineText} numberOfLines={1}>
              {settled
                ? '주고받을 돈이 없어요'
                : [
                    totals.receive > 0 ? `받을 돈 ${formatMoney(totals.receive, code)}` : '',
                    totals.send > 0 ? `보낼 돈 ${formatMoney(totals.send, code)}` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
            </Text>
            <Text style={[styles.action, { color: theme.accentText }]}>›</Text>
          </Pressable>
        </Link>
      )}

      {(packing > 0 || unvisited > 0) && (
        <Link href={{ pathname: '/trips/[id]/carry', params: { id: trip.id } }} asChild>
          <Pressable style={styles.line} accessibilityRole="button" accessibilityLabel="다음 여행에 가져가기">
            <Text style={styles.lineTitle}>다음 여행에 가져가기</Text>
            <Text style={styles.lineText} numberOfLines={1}>
              {[packing > 0 ? `짐 ${packing}개` : '', unvisited > 0 ? `못 간 곳 ${unvisited}곳` : '']
                .filter(Boolean)
                .join(' · ')}
            </Text>
            <Text style={[styles.action, { color: theme.accentText }]}>›</Text>
          </Pressable>
        </Link>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  card: { backgroundColor: base.card, borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16, gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { fontSize: 15, fontWeight: '700', color: base.ink },
  small: { fontSize: 12, color: base.sub },
  action: { fontSize: 13, fontWeight: '500' },
  stats: { flexDirection: 'row', gap: 8 },
  stat: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: base.chip,
    gap: 1,
  },
  statNumber: { fontSize: 18, fontWeight: '700', color: base.ink },
  statUnit: { fontSize: 13, fontWeight: '500', color: base.sub },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 28 },
  barLabel: { width: 36, fontSize: 13, color: base.ink },
  barTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: base.chip, overflow: 'hidden' },
  bar: { height: 8, borderRadius: 4 },
  barAmount: { minWidth: 72, textAlign: 'right', fontSize: 13, fontWeight: '700', color: base.ink },
  reviewRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, minHeight: 28 },
  reviewName: { flex: 1, minWidth: 0, fontSize: 14, color: base.ink },
  line: {
    minHeight: 52,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: base.card,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  lineTitle: { fontSize: 14, fontWeight: '700', color: base.ink },
  lineText: { flex: 1, minWidth: 0, fontSize: 12, color: base.sub },
});
