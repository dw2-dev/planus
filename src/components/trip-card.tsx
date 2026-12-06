import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ddayLabel, formatRange, stayLabel, type DateKey } from '@/lib/dates';
import { memberNames, type Trip } from '@/lib/trips';
import { base } from '@/theme/themes';

/** 여행의 날짜 줄: 2027. 2. 11 – 2. 15 · 4박 5일 */
export function tripDateLine(trip: Pick<Trip, 'startDate' | 'endDate'>): string {
  if (!trip.startDate || !trip.endDate) return '날짜 정하는 중';
  return `${formatRange(trip.startDate, trip.endDate)} · ${stayLabel(trip.startDate, trip.endDate)}`;
}

/** 홈과 지난 여행 목록의 여행 한 줄. 누르면 그 여행이 열린다. */
export function TripCard({ trip, today }: { trip: Trip; today: DateKey }) {
  const badge = ddayLabel(trip.startDate, trip.endDate, today);

  return (
    <Link href={{ pathname: '/trips/[id]', params: { id: trip.id } }} asChild>
      <Pressable style={styles.card} accessibilityRole="button">
        <View style={[styles.badge, { backgroundColor: trip.color }]}>
          <Text
            style={[
              styles.badgeLabel,
              (badge.length > 4 || badge.includes(' ')) && styles.badgeLabelSmall,
            ]}
            numberOfLines={1}>
            {badge}
          </Text>
        </View>
        <View style={styles.text}>
          <Text style={styles.name} numberOfLines={1}>
            {trip.name}
          </Text>
          <Text style={styles.dates} numberOfLines={1}>
            {tripDateLine(trip)}
          </Text>
          <Text style={styles.mates} numberOfLines={1}>
            {[trip.place, memberNames(trip)].filter(Boolean).join(' · ')}
          </Text>
        </View>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: base.card,
  },
  badge: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeLabel: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  badgeLabelSmall: { fontSize: 13 },
  text: { flex: 1, minWidth: 0 },
  name: { fontSize: 16, fontWeight: '700', color: base.ink },
  dates: { fontSize: 13, color: base.sub },
  mates: { fontSize: 12, color: base.sub },
});
