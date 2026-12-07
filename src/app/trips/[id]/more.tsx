import { Link, Stack, useLocalSearchParams, type Href } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { TripMissing } from '@/components/empty-state';
import { TripTabs } from '@/components/trip-tabs';
import { memberNames } from '@/lib/trips';
import { useTrip } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

type Row = { title: string; text: string; href: Href };

/** 더보기: 메이트, 서류, 회화처럼 가끔 여는 것과 이 여행의 설정을 모아 둔다. 앱 설정은 홈에만 있다. */
export default function MoreScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme } = useAppTheme();
  const { trip, me, loaded } = useTrip(id);

  if (!trip || !me) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Stack.Screen options={{ title: '더보기' }} />
        {loaded ? <TripMissing /> : <ActivityIndicator color={theme.accentText} />}
      </View>
    );
  }

  const params = { id: trip.id };
  const rows: Row[] = [
    {
      title: '메이트',
      text: `${memberNames(trip)} · 초대 코드 보내기`,
      href: { pathname: '/trips/[id]/mates', params },
    },
    {
      title: '서류',
      text: '항공권, 바우처 · 내 폰에만 저장',
      href: { pathname: '/trips/[id]/docs', params },
    },
    {
      title: '회화',
      text: '보여 주고 들려주는 문장',
      href: { pathname: '/trips/[id]/phrases', params },
    },
  ];
  const settings: Row[] = [];
  if (me.canEdit) {
    settings.push(
      {
        title: '통화와 하루 예산',
        text: trip.currency,
        href: { pathname: '/trips/[id]/money-settings', params },
      },
      {
        title: '여행 수정',
        text: '이름, 날짜, 색',
        href: { pathname: '/trips/[id]/edit', params },
      },
    );
  }

  const list = (items: Row[]) => (
    <View style={styles.card}>
      {items.map((row, index) => (
        <Link key={row.title} href={row.href} asChild>
          <Pressable
            style={StyleSheet.flatten([styles.row, index > 0 && styles.rowLine])}
            accessibilityRole="button"
            accessibilityLabel={`${row.title} 열기`}>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>{row.title}</Text>
              <Text style={styles.small} numberOfLines={1}>
                {row.text}
              </Text>
            </View>
            <Text style={[styles.arrow, { color: theme.accentText }]}>›</Text>
          </Pressable>
        </Link>
      ))}
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <Stack.Screen options={{ title: '더보기' }} />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <Text style={styles.tripName} numberOfLines={1}>
          {trip.name}
        </Text>
        {list(rows)}
        {settings.length > 0 && list(settings)}
      </ScrollView>
      <TripTabs trip={trip} current="more" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  content: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 24, gap: 12 },
  tripName: { fontSize: 13, color: base.sub },
  card: { backgroundColor: base.card, borderRadius: 20, paddingHorizontal: 16 },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowLine: { borderTopWidth: 1, borderTopColor: base.line },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  rowTitle: { fontSize: 16, fontWeight: '700', color: base.ink },
  small: { fontSize: 12, color: base.sub },
  arrow: { fontSize: 20 },
});
