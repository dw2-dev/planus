import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OfflineNotice } from '@/components/offline-notice';
import { todayKey, tripPhase } from '@/lib/dates';
import type { Trip } from '@/lib/trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

export type TripTab = 'home' | 'prep' | 'plan' | 'money' | 'more';

const PATHS = {
  home: '/trips/[id]',
  prep: '/trips/[id]/prep',
  plan: '/trips/[id]/plan',
  money: '/trips/[id]/money',
  more: '/trips/[id]/more',
} as const;

const ORDER: TripTab[] = ['home', 'prep', 'plan', 'money', 'more'];

/**
 * 여행 화면 아래 메뉴: 개요 | 준비 | 일정 | 예산 | 더보기. 여행 중에는 개요가 "오늘"로 바뀐다.
 * 메뉴끼리는 화면을 쌓지 않고 바꿔 끼워서, 뒤로 가면 언제나 홈으로 나간다.
 */
export function TripTabs({ trip, current }: { trip: Trip; current: TripTab }) {
  const router = useRouter();
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const ongoing = tripPhase(trip.startDate, trip.endDate, todayKey()) === 'ongoing';

  const labels: Record<TripTab, string> = {
    home: ongoing ? '오늘' : '개요',
    prep: '준비',
    plan: '일정',
    money: '예산',
    more: '더보기',
  };

  return (
    <View>
      <OfflineNotice />
      <View
        style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 6) }]}
        accessibilityRole="tablist">
        {ORDER.map((tab) => {
          const active = tab === current;
          return (
            <Pressable
              key={tab}
              style={styles.item}
              onPress={() => {
                if (active) return;
                // nav 값이 있으면 화면이 미끄러지는 효과 없이 바로 바뀐다(_layout에서 본다).
                router.replace({ pathname: PATHS[tab], params: { id: trip.id, nav: 'tab' } });
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${labels[tab]} 메뉴`}>
              <View style={[styles.mark, active && { backgroundColor: theme.accent }]} />
              <Text
                style={[styles.label, active && { color: theme.accentText, fontWeight: '700' }]}>
                {labels[tab]}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: base.card,
    borderTopWidth: 1,
    borderTopColor: base.line,
    paddingHorizontal: 8,
  },
  item: { flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 5 },
  mark: { width: 20, height: 3, borderRadius: 2, backgroundColor: 'transparent' },
  label: { fontSize: 13, color: base.sub },
});
