import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { tripDateLine } from '@/components/trip-card';
import { parseKey, todayKey } from '@/lib/dates';
import { currencyOf, fetchMoney, formatMoney, settleStatus, type SettleStatus } from '@/lib/money';
import { useSession } from '@/lib/session';
import { memberNames, type Trip } from '@/lib/trips';
import { splitTrips, useTrips } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

/** 메이트가 있는 지난 여행마다 정산이 끝났는지 읽어 온다. 못 읽은 여행은 표시를 안 붙인다. */
function useSettleStatus(trips: Trip[], userId: string | null): Record<string, SettleStatus> {
  const [status, setStatus] = useState<Record<string, SettleStatus>>({});
  // 여행이 같으면 다시 읽지 않도록 번호만 이어 붙여 본다.
  const key = trips
    .filter((trip) => trip.members.length > 1)
    .map((trip) => `${trip.id}:${trip.currency}:${trip.members.map((m) => m.userId).join(',')}`)
    .join('|');

  useFocusEffect(
    useCallback(() => {
      if (!userId || !key) return;
      let cancelled = false;
      for (const part of key.split('|')) {
        const [tripId, currency, members] = part.split(':');
        fetchMoney(tripId)
          .then((money) => {
            if (cancelled) return;
            const next = settleStatus(
              money,
              members.split(','),
              userId,
              currencyOf(currency).decimals,
            );
            setStatus((before) => ({ ...before, [tripId]: next }));
          })
          .catch(() => {});
      }
      return () => {
        cancelled = true;
      };
    }, [key, userId]),
  );

  return status;
}

/** 정산 줄: 받을 돈 ¥3,200 · 보낼 돈 ¥1,000 */
function settleLine(status: SettleStatus, currency: string): string {
  return [
    status.receive > 0 ? `받을 돈 ${formatMoney(status.receive, currency)}` : '',
    status.send > 0 ? `보낼 돈 ${formatMoney(status.send, currency)}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

/** 지난 여행 목록(시안 49). 연도별로 묶고, 누르면 그 여행이 열린다. 정산이 남았으면 표시한다. */
export default function PastTripsScreen() {
  const { theme } = useAppTheme();
  const { session } = useSession();
  const { trips } = useTrips();
  const { past } = splitTrips(trips, todayKey());
  const settle = useSettleStatus(past, session.status === 'ready' ? session.userId : null);

  const years: { year: number; trips: Trip[] }[] = [];
  for (const trip of past) {
    const year = parseKey(trip.startDate as string).year;
    const group = years.find((g) => g.year === year);
    if (group) group.trips.push(trip);
    else years.push({ year, trips: [trip] });
  }

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={styles.content}>
      <Text style={styles.count}>
        {past.length > 0 ? `다녀온 여행 ${past.length}` : '아직 다녀온 여행이 없어요'}
      </Text>

      {years.map((group) => (
        <View key={group.year} style={styles.group}>
          <Text style={styles.year} accessibilityRole="header">
            {group.year}년
          </Text>
          {group.trips.map((trip) => {
            // 주고받을 것이 한 번도 없었던 여행에는 표시를 붙이지 않는다.
            const status = settle[trip.id]?.any ? settle[trip.id] : undefined;
            return (
              <Link
                key={trip.id}
                href={{ pathname: '/trips/[id]', params: { id: trip.id } }}
                asChild>
                <Pressable style={styles.card} accessibilityRole="button">
                  <View style={[styles.month, { backgroundColor: trip.color }]}>
                    <Text style={styles.monthLabel}>
                      {parseKey(trip.startDate as string).month + 1}월
                    </Text>
                  </View>
                  <View style={styles.text}>
                    <View style={styles.nameRow}>
                      <Text style={styles.name} numberOfLines={1}>
                        {trip.name}
                      </Text>
                      {status && (
                        <View
                          style={[
                            styles.badge,
                            {
                              backgroundColor: status.settled ? base.greenTint : base.warningTint,
                            },
                          ]}>
                          <Text
                            style={[
                              styles.badgeLabel,
                              {
                                color: status.settled ? base.green : base.warning,
                              },
                            ]}>
                            {status.settled ? '정산 끝' : '정산 남음'}
                          </Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.line} numberOfLines={1}>
                      {tripDateLine(trip)}
                    </Text>
                    <Text style={styles.small} numberOfLines={1}>
                      {[
                        trip.place,
                        memberNames(trip),
                        status && !status.settled ? settleLine(status, trip.currency) : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </View>
                  <Text style={styles.chevron}>›</Text>
                </Pressable>
              </Link>
            );
          })}
        </View>
      ))}

      <View style={[styles.info, { backgroundColor: theme.tint }]}>
        <Text style={styles.infoTitle}>지우기 전까지 그대로 남아요</Text>
        <Text style={styles.infoText}>여행이 끝난 다음 날 여기로 옮겨져요.</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 24, gap: 12 },
  count: { fontSize: 13, color: base.sub },
  group: { gap: 8 },
  year: { fontSize: 14, fontWeight: '700', color: base.sub },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: base.card,
  },
  month: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabel: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  text: { flex: 1, minWidth: 0 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { flexShrink: 1, fontSize: 16, fontWeight: '700', color: base.ink },
  badge: { paddingVertical: 2, paddingHorizontal: 8, borderRadius: 10 },
  badgeLabel: { fontSize: 11, fontWeight: '700' },
  line: { fontSize: 13, color: base.sub },
  small: { fontSize: 12, color: base.sub },
  chevron: { fontSize: 20, color: base.sub },
  info: {
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    gap: 2,
  },
  infoTitle: { fontSize: 14, fontWeight: '700', color: base.ink },
  infoText: { fontSize: 12, color: base.sub },
});
