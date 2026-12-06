import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { diffDays, parseKey, todayKey, weekdayName } from '@/lib/dates';
import {
  dayCount,
  formatDuration,
  moveLabel,
  shownPlace,
  stopsOfDay,
  toMinutes,
  type Stop,
} from '@/lib/itinerary';
import { formatMoney } from '@/lib/money';
import { findNext, nowMinutes } from '@/lib/today';
import type { Member, Trip } from '@/lib/trips';
import type { MoneyState } from '@/lib/use-money';
import type { PlanState } from '@/lib/use-plan';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

type Props = { trip: Trip; plan: PlanState; money: MoneyState; me: Member };

/** 지금 시각(분). 30초마다 다시 본다. */
function useNow(): number {
  const [now, setNow] = useState(nowMinutes);
  useEffect(() => {
    const timer = setInterval(() => setNow(nowMinutes()), 30000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/**
 * 여행 중 오늘(시안 19). 다음에 갈 곳과 언제 출발할지, 오늘 일정, 오늘 쓴 돈,
 * 그리고 어제 안 쓴 후기를 한 화면에 모은다. 지도와 "도착했어요"는 뒤에 붙인다.
 */
export function TodayPanel({ trip, plan, money, me }: Props) {
  const { theme } = useAppTheme();
  const now = useNow();
  const today = todayKey();
  const code = trip.currency;
  const day = trip.startDate ? diffDays(trip.startDate, today) + 1 : 1;
  const days = dayCount(trip, plan.stops);
  const { month, day: date } = parseKey(today);

  const stops = stopsOfDay(plan.stops, day);
  const up = findNext(stops, now);
  const nameOf = (stop: Stop) => shownPlace(stop, plan).place?.name ?? '지워진 장소';
  const hasMyReview = (stop: Stop) =>
    plan.reviews.some((r) => r.stopId === stop.id && r.userId === me.userId);

  const spentToday = money.expenses
    .filter((e) => e.spentOn === today)
    .reduce((sum, e) => sum + e.amount, 0);

  // 어제 다녀온 곳 가운데 내 후기가 없는 곳
  const yesterday = day > 1 ? stopsOfDay(plan.stops, day - 1).filter((s) => !hasMyReview(s)) : [];

  let headline: string;
  let warn = false;
  if (!plan.loaded) headline = plan.status === 'error' ? '일정을 불러오지 못했어요' : '불러오는 중…';
  else if (stops.length === 0) headline = '오늘은 넣어 둔 일정이 없어요';
  else if (up.next && up.shouldHaveLeft) {
    headline = '다음 일정 · 출발할 시간이 지났어요';
    warn = true;
  } else if (up.next && up.minutesLeft !== null) {
    headline = `다음 일정 · ${formatDuration(up.minutesLeft)} 뒤`;
  } else if (up.current) headline = '오늘의 마지막 일정';
  else headline = '시각을 정한 일정이 없어요';

  const main = up.next ?? up.current;
  const moveLine =
    up.next && up.current?.nextMode && up.current.nextMinutes !== null && up.leaveAt
      ? `${moveLabel(up.current.nextMode)} ${formatDuration(up.current.nextMinutes)} · ${up.leaveAt}쯤 출발`
      : null;
  // 방금 시작 시각이 지난 일정에 아직 못 갔을 수 있다.
  const maybeLateForCurrent =
    !!up.next && !!up.current && up.sinceCurrent !== null && up.sinceCurrent <= 30;

  return (
    <View style={styles.wrap}>
      <View style={styles.card}>
        <View style={styles.head}>
          <Text style={styles.small}>
            오늘 · {month + 1}월 {date}일 {weekdayName(today)}
          </Text>
          <Text style={styles.small}>
            {day} / {days}일
          </Text>
        </View>

        <Text style={[styles.headline, warn && { color: base.warning }]}>{headline}</Text>
        {main && (
          <Text style={styles.big} numberOfLines={2}>
            {main.arriveTime} {nameOf(main)}
          </Text>
        )}
        {moveLine && <Text style={styles.small}>{moveLine}</Text>}
        {up.next && up.current && (
          <Text style={styles.small} numberOfLines={1}>
            지금 · {up.current.arriveTime} {nameOf(up.current)}
          </Text>
        )}

        <View style={styles.buttons}>
          {me.canEdit && main && (
            <Link
              href={{ pathname: '/trips/[id]/late', params: { id: trip.id, stop: main.id } }}
              asChild>
              <Pressable style={styles.button} accessibilityRole="button" accessibilityLabel="늦어졌어요">
                <Text style={styles.buttonLabel}>늦어졌어요</Text>
              </Pressable>
            </Link>
          )}
          <Link
            href={{ pathname: '/trips/[id]/plan', params: { id: trip.id, day: String(day) } }}
            asChild>
            <Pressable
              style={styles.button}
              accessibilityRole="button"
              accessibilityLabel="오늘 일정 자세히">
              <Text style={styles.buttonLabel}>오늘 일정 자세히</Text>
            </Pressable>
          </Link>
        </View>
        {me.canEdit && maybeLateForCurrent && up.current && (
          <Link
            href={{ pathname: '/trips/[id]/late', params: { id: trip.id, stop: up.current.id } }}
            asChild>
            <Pressable style={styles.textLink} accessibilityRole="button">
              <Text style={[styles.textLinkLabel, { color: theme.accentText }]} numberOfLines={1}>
                아직 {nameOf(up.current)}에 못 갔어요 ›
              </Text>
            </Pressable>
          </Link>
        )}
      </View>

      {stops.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.title}>오늘 일정 {stops.length}곳</Text>
          {stops.map((stop) => {
            const passed = !!stop.arriveTime && toMinutes(stop.arriveTime) <= now;
            const reviews = plan.reviews.filter((r) => r.stopId === stop.id).length;
            const swapped = shownPlace(stop, plan).swapped;
            let tag: string | null = null;
            if (stop.id === up.next?.id) tag = '다음';
            else if (passed) tag = hasMyReview(stop) ? `후기 ${reviews}개` : '후기 쓰기';
            else if (swapped) tag = '플랜 B';
            else if (stop.timeFixed) tag = '시간 고정';

            const body = (
              <>
                <Text style={[styles.time, !stop.arriveTime && styles.timeUnset]}>
                  {stop.arriveTime ?? '미정'}
                </Text>
                <Text style={[styles.rowName, passed && stop.id !== up.current?.id && styles.dim]} numberOfLines={1}>
                  {nameOf(stop)}
                </Text>
                {tag && (
                  <Text
                    style={[
                      styles.tag,
                      (tag === '다음' || tag === '후기 쓰기') && {
                        color: theme.accentText,
                        backgroundColor: theme.tint,
                      },
                    ]}>
                    {tag}
                  </Text>
                )}
              </>
            );

            return passed ? (
              <Link
                key={stop.id}
                href={{ pathname: '/trips/[id]/review', params: { id: trip.id, stop: stop.id } }}
                asChild>
                <Pressable
                  style={styles.row}
                  accessibilityRole="button"
                  accessibilityLabel={`${nameOf(stop)} 후기`}>
                  {body}
                </Pressable>
              </Link>
            ) : (
              <View key={stop.id} style={styles.row}>
                {body}
              </View>
            );
          })}
        </View>
      )}

      <Link href={{ pathname: '/trips/[id]/money', params: { id: trip.id } }} asChild>
        <Pressable style={styles.card} accessibilityRole="button" accessibilityLabel="오늘 쓴 돈, 예산 열기">
          <View style={styles.head}>
            <Text style={styles.small}>{trip.dailyBudget !== null ? '오늘 남은 돈' : '오늘 쓴 돈'}</Text>
            <Text style={[styles.action, { color: theme.accentText }]}>예산 ›</Text>
          </View>
          <Text
            style={[
              styles.big,
              trip.dailyBudget !== null && spentToday > trip.dailyBudget && { color: base.danger },
            ]}>
            {formatMoney(
              trip.dailyBudget !== null ? trip.dailyBudget - spentToday : spentToday,
              code,
            )}
          </Text>
          <Text style={styles.small}>
            {trip.dailyBudget !== null
              ? `오늘 예산 ${formatMoney(trip.dailyBudget, code)} 중 ${formatMoney(spentToday, code)} 썼어요`
              : '하루 예산을 정하면 오늘 남은 돈이 보여요'}
          </Text>
        </Pressable>
      </Link>

      {yesterday.length > 0 && (
        <Link
          href={{ pathname: '/trips/[id]/review', params: { id: trip.id, stop: yesterday[0].id } }}
          asChild>
          <Pressable
            style={styles.nudge}
            accessibilityRole="button"
            accessibilityLabel={`어제 후기 ${yesterday.length}개 남음, ${nameOf(yesterday[0])} 후기 쓰기`}>
            <Text style={styles.nudgeText} numberOfLines={1}>
              어제 후기가 {yesterday.length}개 남았어요 · {nameOf(yesterday[0])}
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
  card: { backgroundColor: base.card, borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16, gap: 6 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  small: { fontSize: 12, color: base.sub },
  headline: { fontSize: 13, fontWeight: '700', color: base.ink, marginTop: 4 },
  big: { fontSize: 24, fontWeight: '700', color: base.ink },
  title: { fontSize: 15, fontWeight: '700', color: base.ink },
  action: { fontSize: 13, fontWeight: '500' },
  buttons: { flexDirection: 'row', gap: 8, marginTop: 6 },
  button: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: base.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  buttonLabel: { fontSize: 14, fontWeight: '700', color: base.ink },
  textLink: { minHeight: 44, justifyContent: 'center' },
  textLinkLabel: { fontSize: 13, fontWeight: '500' },
  row: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 },
  time: { width: 48, fontSize: 14, fontWeight: '700', color: base.ink },
  timeUnset: { fontWeight: '500', color: base.sub },
  rowName: { flex: 1, minWidth: 0, fontSize: 15, color: base.ink },
  dim: { color: base.sub },
  tag: {
    fontSize: 11,
    fontWeight: '700',
    color: base.sub,
    backgroundColor: base.chip,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 9,
    overflow: 'hidden',
  },
  nudge: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: base.card,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  nudgeText: { flex: 1, minWidth: 0, fontSize: 13, color: base.ink },
});
