import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Segmented } from '@/components/controls';
import { TripMissing } from '@/components/empty-state';
import { ErrorBox } from '@/components/form';
import { PlaceList } from '@/components/place-list';
import { Timeline } from '@/components/timeline';
import { TripTabs } from '@/components/trip-tabs';
import { diffDays, todayKey } from '@/lib/dates';
import { messageOf } from '@/lib/errors';
import { dayCount, setPlanBActive, setWant, type Place } from '@/lib/itinerary';
import { patchPlan, planChanged, usePlan } from '@/lib/use-plan';
import { useTrip } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

type Tab = 'timeline' | 'places';

/** 일정(시안 07, 08, 09, 17). 하루 타임라인과 가고 싶은 곳을 오간다. 지도는 뒤에 붙인다. */
export default function PlanScreen() {
  const params = useLocalSearchParams<{ id: string; tab?: string; day?: string }>();
  const { theme } = useAppTheme();
  const { trip, me, loaded: tripLoaded } = useTrip(params.id);
  const plan = usePlan(params.id);
  const [tab, setTab] = useState<Tab>(params.tab === 'places' ? 'places' : 'timeline');
  const [picked, setPicked] = useState<number | null>(
    params.day ? Number(params.day) || null : null,
  );
  // 날짜를 못 정한 여행에서 내가 열어 본 가장 뒤의 날. 아직 비어 있는 날도 탭으로 남겨 둔다.
  const [reach, setReach] = useState(Number(params.day) || 0);
  const [error, setError] = useState<string | null>(null);

  const changeDay = (next: number) => {
    setPicked(next);
    setReach((current) => Math.max(current, next));
  };

  if (!trip || !me) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Stack.Screen options={{ title: '일정' }} />
        {tripLoaded ? <TripMissing /> : <ActivityIndicator color={theme.accentText} />}
      </View>
    );
  }

  const tripId = trip.id;
  const days = dayCount(trip, plan.stops);

  // 고른 날이 없으면: 여행 중에는 오늘, 아니면 1일차
  let day = picked ?? 1;
  if (picked === null && trip.startDate) {
    const sinceStart = diffDays(trip.startDate, todayKey()) + 1;
    if (sinceStart >= 1 && sinceStart <= days) day = sinceStart;
  }

  const setPlanB = async (stopIds: string[], active: boolean) => {
    setError(null);
    patchPlan(tripId, (p) => ({
      ...p,
      planBs: p.planBs.map((b) => (stopIds.includes(b.stopId) ? { ...b, active } : b)),
    }));
    try {
      await setPlanBActive(stopIds, active);
    } catch (e) {
      setError(e instanceof Error ? e.message : '바꾸지 못했어요. 다시 해 주세요.');
    }
    await planChanged(tripId);
  };

  const userId = me.userId;
  const toggleWant = async (place: Place, want: boolean) => {
    setError(null);
    // 화면부터 바꾸고 서버에 올린다. 안 되면 새로 읽을 때 원래대로 돌아온다.
    patchPlan(tripId, (p) => ({
      ...p,
      wants: want
        ? [
            ...p.wants.filter((w) => !(w.placeId === place.id && w.userId === userId)),
            { placeId: place.id, userId },
          ]
        : p.wants.filter((w) => !(w.placeId === place.id && w.userId === userId)),
    }));
    try {
      await setWant(place, userId, want);
    } catch (e) {
      setError(messageOf(e, '표시하지 못했어요. 다시 해 주세요.'));
    }
    await planChanged(tripId);
  };

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        <Stack.Screen options={{ title: '일정' }} />

        <Text style={styles.tripName} numberOfLines={1}>
          {trip.name}
        </Text>

        <Segmented<Tab>
          options={[
            { key: 'timeline', label: '타임라인' },
            { key: 'places', label: `가고 싶은 곳 ${plan.places.length}` },
          ]}
          value={tab}
          onChange={setTab}
        />

        <ErrorBox message={error ?? (plan.status === 'error' ? plan.error : null)} />

        {!plan.loaded && plan.status !== 'error' ? (
          <View style={styles.waiting}>
            <ActivityIndicator color={theme.accentText} />
          </View>
        ) : tab === 'timeline' ? (
          <Timeline
            trip={trip}
            plan={plan}
            me={me}
            day={day}
            openDays={reach}
            onChangeDay={changeDay}
            onSetPlanB={setPlanB}
          />
        ) : (
          <PlaceList trip={trip} plan={plan} me={me} onWant={toggleWant} />
        )}

        {!me.canEdit && (
          <Text style={styles.readOnly}>
            보기만 할 수 있는 여행이에요. 가고 싶어요 표시와 다녀온 곳의 내 후기는 남길 수 있어요.
          </Text>
        )}
      </ScrollView>
      <TripTabs trip={trip} current="plan" />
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
