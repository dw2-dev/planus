import { Link, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Check, Chip } from '@/components/controls';
import { ErrorBox, Label, PrimaryButton } from '@/components/form';
import { formatRange, todayKey, tripPhase } from '@/lib/dates';
import { addPlace, fetchPlan, type Place } from '@/lib/itinerary';
import { addPackingItem, fetchPrep, type PackingItem } from '@/lib/prep';
import type { Trip } from '@/lib/trips';
import { planChanged, usePlan } from '@/lib/use-plan';
import { prepChanged, usePrep } from '@/lib/use-prep';
import { useTrip } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** 다음 여행에 가져가기(시안 21). 이 여행의 짐 목록과 못 간 곳을 다른 여행에 복사한다. */
export default function CarryScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { theme } = useAppTheme();
  const { trip, me, trips, loaded: tripLoaded } = useTrip(params.id);
  const prep = usePrep(params.id);
  const plan = usePlan(params.id);
  const today = todayKey();

  const center = (message: string | null) => (
    <View style={[styles.center, { backgroundColor: theme.background }]}>
      <Stack.Screen options={{ title: '다음 여행에 가져가기' }} />
      {message ? (
        <Text style={styles.missing}>{message}</Text>
      ) : (
        <ActivityIndicator color={theme.accentText} />
      )}
    </View>
  );

  if (!trip || !me) return center(tripLoaded ? '여행을 찾지 못했어요' : null);
  if ((!prep.loaded && prep.status !== 'error') || (!plan.loaded && plan.status !== 'error')) {
    return center(null);
  }

  // 아직 안 끝났고 내가 고칠 수 있는 다른 여행
  const targets = trips.filter(
    (t) =>
      t.id !== trip.id &&
      tripPhase(t.startDate, t.endDate, today) !== 'past' &&
      t.members.some((m) => m.userId === me.userId && m.canEdit),
  );
  const unvisited = plan.places.filter(
    (place) =>
      !plan.stops.some((s) => s.placeId === place.id) &&
      !plan.planBs.some((b) => b.placeId === place.id),
  );

  return (
    <>
      <Stack.Screen options={{ title: '다음 여행에 가져가기' }} />
      <CarryForm
        myId={me.userId}
        targets={targets}
        items={prep.items}
        places={unvisited}
        onDone={() => router.back()}
      />
    </>
  );
}

type FormProps = {
  myId: string;
  targets: Trip[];
  items: PackingItem[];
  places: Place[];
  onDone: () => void;
};

function CarryForm({ myId, targets, items, places, onDone }: FormProps) {
  const { theme } = useAppTheme();
  const [target, setTarget] = useState(targets[0]?.id ?? '');
  const [withItems, setWithItems] = useState(items.length > 0);
  const [withPlaces, setWithPlaces] = useState(places.length > 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);

  if (targets.length === 0) {
    return (
      <View style={styles.center}>
        <Text style={styles.missing}>
          가져갈 다음 여행이 아직 없어요.{'\n'}새 여행을 만든 뒤에 다시 와 주세요.
        </Text>
        <Link href="/trips/new" asChild>
          <Pressable style={styles.newTrip} accessibilityRole="button">
            <Text style={[styles.newTripLabel, { color: theme.accentText }]}>+ 새 여행 만들기</Text>
          </Pressable>
        </Link>
      </View>
    );
  }

  const carry = async () => {
    setError(null);
    setBusy(true);
    let addedItems = 0;
    let addedPlaces = 0;
    try {
      if (withItems) {
        const there = (await fetchPrep(target)).items;
        for (const item of items) {
          if (there.some((t) => t.kind === item.kind && same(t.name, item.name))) continue;
          // "한 명이" 챙기는 짐은 맡은 사람이 있어야 해서, 일단 나로 넣어 둔다.
          await addPackingItem(target, {
            name: item.name,
            kind: item.kind,
            assigneeId: item.kind === 'one' ? myId : null,
          });
          addedItems += 1;
        }
      }
      if (withPlaces) {
        const there = (await fetchPlan(target)).places;
        for (const place of places) {
          if (there.some((t) => same(t.name, place.name))) continue;
          await addPlace(target, {
            name: place.name,
            category: place.category,
            area: place.area,
            hoursNote: place.hoursNote,
            closedDays: place.closedDays,
          });
          addedPlaces += 1;
        }
      }
      setResult(
        addedItems === 0 && addedPlaces === 0
          ? '이미 모두 들어 있어서 새로 넣은 것이 없어요.'
          : [
              addedItems > 0 ? `짐 ${addedItems}개` : '',
              addedPlaces > 0 ? `가고 싶은 곳 ${addedPlaces}곳` : '',
            ]
              .filter(Boolean)
              .join(', ') + ' 넣었어요.',
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : '가져가지 못했어요. 다시 해 주세요.');
    }
    setBusy(false);
    if (addedItems > 0) await prepChanged(target);
    if (addedPlaces > 0) await planChanged(target);
  };

  const targetTrip = targets.find((t) => t.id === target);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.group}>
        <Label>어느 여행으로</Label>
        <View style={styles.chips} accessibilityRole="radiogroup">
          {targets.map((t) => (
            <Chip key={t.id} label={t.name} selected={target === t.id} onPress={() => setTarget(t.id)} />
          ))}
        </View>
        {targetTrip && (
          <Text style={styles.sub}>
            {targetTrip.startDate && targetTrip.endDate
              ? formatRange(targetTrip.startDate, targetTrip.endDate)
              : '날짜 정하는 중'}
          </Text>
        )}
      </View>

      <View style={styles.card}>
        <View style={styles.row}>
          <Check
            checked={withItems}
            onPress={items.length > 0 ? () => setWithItems((v) => !v) : undefined}
            label="짐 목록 가져가기"
          />
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>짐 목록 {items.length}개</Text>
            <Text style={styles.sub}>
              이름만 가져가요. 체크는 비워지고, 한 명이 챙기는 짐은 일단 내가 맡는 것으로 넣어요.
            </Text>
          </View>
        </View>
        <View style={styles.row}>
          <Check
            checked={withPlaces}
            onPress={places.length > 0 ? () => setWithPlaces((v) => !v) : undefined}
            label="못 간 곳 가져가기"
          />
          <View style={styles.rowText}>
            <Text style={styles.rowTitle}>못 간 곳 {places.length}곳</Text>
            <Text style={styles.sub}>
              {places.length > 0
                ? places
                    .slice(0, 3)
                    .map((p) => p.name)
                    .join(', ') + (places.length > 3 ? ' …' : '')
                : '일정에 못 넣은 곳이 없어요.'}
            </Text>
          </View>
        </View>
      </View>

      <Text style={styles.sub}>같은 이름이 이미 있으면 건너뛰어요. 이 여행의 목록은 그대로 남아요.</Text>

      <ErrorBox message={error} />
      {result && (
        <View style={styles.result} accessibilityRole="alert">
          <Text style={styles.resultText}>{result}</Text>
        </View>
      )}
      {result ? (
        <PrimaryButton label="돌아가기" onPress={onDone} />
      ) : (
        <PrimaryButton
          label="가져가기"
          onPress={carry}
          busy={busy}
          disabled={!withItems && !withPlaces}
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  missing: { fontSize: 15, color: base.sub, textAlign: 'center' },
  newTrip: { minHeight: 48, paddingHorizontal: 12, justifyContent: 'center' },
  newTripLabel: { fontSize: 14, fontWeight: '700' },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32, gap: 16 },
  group: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sub: { fontSize: 12, color: base.sub },
  card: { backgroundColor: base.card, borderRadius: 20, paddingVertical: 8, paddingHorizontal: 10, gap: 4 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6 },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  rowTitle: { fontSize: 15, fontWeight: '700', color: base.ink },
  result: { borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12, backgroundColor: base.greenTint },
  resultText: { fontSize: 13, color: base.green },
});
