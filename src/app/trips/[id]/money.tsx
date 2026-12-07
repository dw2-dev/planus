import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Segmented } from '@/components/controls';
import { TripMissing } from '@/components/empty-state';
import { ErrorBox } from '@/components/form';
import { MoneyOverview } from '@/components/money-overview';
import { SettleList } from '@/components/settle-list';
import { WishList } from '@/components/wish-list';
import { TripTabs } from '@/components/trip-tabs';
import { useMoney } from '@/lib/use-money';
import { useTrip } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

type Tab = 'spend' | 'wish' | 'settle';

/** 예산(시안 12, 14, 20, 30, 31, 48). 가진 돈과 쓴 돈, 사고 싶은 것, 정산을 오간다. */
export default function MoneyScreen() {
  const params = useLocalSearchParams<{ id: string; tab?: string }>();
  const { theme } = useAppTheme();
  const { trip, me, loaded: tripLoaded } = useTrip(params.id);
  const money = useMoney(params.id);
  const [tab, setTab] = useState<Tab>(
    params.tab === 'wish' || params.tab === 'settle' ? params.tab : 'spend',
  );

  if (!trip || !me) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Stack.Screen options={{ title: '예산' }} />
        {tripLoaded ? <TripMissing /> : <ActivityIndicator color={theme.accentText} />}
      </View>
    );
  }

  const wishLeft = money.wishes.filter((w) => !w.bought).length;

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        <Stack.Screen options={{ title: '예산' }} />

        <Text style={styles.tripName} numberOfLines={1}>
          {trip.name} · {trip.moneyMode === 'pool' ? '공금 모아서' : '각자 내고 정산'}
        </Text>

        <Segmented<Tab>
          options={[
            { key: 'spend', label: '쓴 돈' },
            { key: 'wish', label: wishLeft > 0 ? `살 것 ${wishLeft}` : '살 것' },
            { key: 'settle', label: '정산' },
          ]}
          value={tab}
          onChange={setTab}
        />

        <ErrorBox message={money.status === 'error' ? money.error : null} />

        {!money.loaded && money.status !== 'error' ? (
          <View style={styles.waiting}>
            <ActivityIndicator color={theme.accentText} />
          </View>
        ) : tab === 'spend' ? (
          <MoneyOverview trip={trip} money={money} me={me} />
        ) : tab === 'wish' ? (
          <WishList trip={trip} money={money} me={me} />
        ) : (
          <SettleList trip={trip} money={money} me={me} />
        )}

        {!me.canEdit && (
          <Text style={styles.readOnly}>
            보기만 할 수 있는 여행이에요. 내 돈을 적어 두는 것과 내 정산 체크는 할 수 있어요.
          </Text>
        )}
      </ScrollView>
      <TripTabs trip={trip} current="money" />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  missing: { fontSize: 15, color: base.sub },
  screen: { flex: 1 },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 32, gap: 12 },
  tripName: { fontSize: 13, color: base.sub },
  waiting: { paddingVertical: 40, alignItems: 'center' },
  readOnly: { fontSize: 12, color: base.sub, textAlign: 'center' },
});
