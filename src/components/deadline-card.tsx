import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Deadline } from '@/lib/prep';
import { base } from '@/theme/themes';

/** 홈의 마감 카드(시안 01). 마감이 가장 가까운 할 일 하나. 누르면 그 여행의 할 일이 열린다. */
export function DeadlineCard({ deadline, tripName }: { deadline: Deadline; tripName: string }) {
  const { todo, left, line, overdue } = deadline;
  const color = overdue ? base.danger : base.warning;

  return (
    <Link href={{ pathname: '/trips/[id]/prep', params: { id: todo.tripId } }} asChild>
      <Pressable
        style={styles.card}
        accessibilityRole="button"
        accessibilityLabel={`마감 ${left}, ${todo.title}, ${tripName}, ${line}`}>
        <View
          style={[styles.badge, { backgroundColor: overdue ? base.dangerTint : base.warningTint }]}>
          <Text style={[styles.badgeLabel, { color }, left.length > 4 && styles.badgeLabelSmall]}>
            {left}
          </Text>
        </View>
        <View style={styles.text}>
          <Text style={styles.title} numberOfLines={1}>
            {todo.title}
          </Text>
          <Text style={styles.line} numberOfLines={1}>
            {tripName} · {line}
          </Text>
        </View>
        <Text style={[styles.chevron, { color }]}>›</Text>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
    backgroundColor: base.card,
  },
  badge: {
    minWidth: 56,
    height: 40,
    paddingHorizontal: 8,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeLabel: { fontSize: 15, fontWeight: '700' },
  badgeLabelSmall: { fontSize: 12 },
  text: { flex: 1, minWidth: 0 },
  title: { fontSize: 15, fontWeight: '700', color: base.ink },
  line: { fontSize: 12, color: base.sub },
  chevron: { fontSize: 20 },
});
