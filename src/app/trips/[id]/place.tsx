import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Chip } from '@/components/controls';
import { ErrorBox, Field, Label, PrimaryButton } from '@/components/form';
import { confirm } from '@/lib/dialogs';
import {
  addPlace,
  closedDaysLabel,
  deletePlace,
  placeCategories,
  updatePlace,
  weekdayLetters,
  type Place,
} from '@/lib/itinerary';
import { planChanged, usePlan } from '@/lib/use-plan';
import { useTrip } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

/** 가고 싶은 곳 추가와 고치기(시안 09). 영업시간과 쉬는 요일은 직접 적는다. */
export default function PlaceScreen() {
  const params = useLocalSearchParams<{ id: string; place?: string }>();
  const router = useRouter();
  const { theme } = useAppTheme();
  const { trip, me, loaded: tripLoaded } = useTrip(params.id);
  const plan = usePlan(params.id);
  const editing = params.place ? plan.places.find((p) => p.id === params.place) : undefined;
  const waiting = !!params.place && !editing && !plan.loaded && plan.status !== 'error';

  const center = (message: string | null) => (
    <View style={[styles.center, { backgroundColor: theme.background }]}>
      {message ? (
        <Text style={styles.missing}>{message}</Text>
      ) : (
        <ActivityIndicator color={theme.accentText} />
      )}
    </View>
  );

  if (!trip || !me) return center(tripLoaded ? '여행을 찾지 못했어요' : null);
  if (waiting) return center(null);
  if (!me.canEdit) return center('보기만 할 수 있는 여행이라 장소를 바꿀 수 없어요');
  if (params.place && !editing) return center('지워진 장소예요');

  return (
    <>
      <Stack.Screen options={{ title: editing ? '장소 고치기' : '가고 싶은 곳 추가' }} />
      <PlaceForm
        key={editing?.id ?? 'new'}
        tripId={trip.id}
        initial={editing}
        usedIn={editing ? plan.stops.filter((s) => s.placeId === editing.id).length : 0}
        onDone={() => router.back()}
      />
    </>
  );
}

type FormProps = {
  tripId: string;
  initial?: Place;
  /** 이 장소가 들어간 일정 수 */
  usedIn: number;
  onDone: () => void;
};

function PlaceForm({ tripId, initial, usedIn, onDone }: FormProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [category, setCategory] = useState(initial?.category ?? '');
  const [area, setArea] = useState(initial?.area ?? '');
  const [hoursNote, setHoursNote] = useState(initial?.hoursNote ?? '');
  const [closedDays, setClosedDays] = useState<number[]>(initial?.closedDays ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const categories = [...placeCategories];
  if (category && !categories.includes(category)) categories.push(category);

  const toggleDay = (weekday: number) =>
    setClosedDays((days) =>
      days.includes(weekday) ? days.filter((d) => d !== weekday) : [...days, weekday],
    );

  const save = async () => {
    if (!name.trim()) return setError('장소 이름을 적어 주세요.');
    setError(null);
    setBusy(true);
    try {
      const input = { name, category, area, hoursNote, closedDays };
      if (initial) await updatePlace(initial.id, input);
      else await addPlace(tripId, input);
      onDone();
      await planChanged(tripId);
    } catch (e) {
      setError(e instanceof Error ? e.message : '저장하지 못했어요. 다시 해 주세요.');
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!initial) return;
    const ok = await confirm(
      '장소를 지울까요?',
      usedIn > 0
        ? `"${initial.name}" 장소와 이 장소가 들어간 일정 ${usedIn}개가 같이 지워져요.`
        : `"${initial.name}" 장소가 모든 메이트의 목록에서 사라져요.`,
      '지우기',
    );
    if (!ok) return;
    setBusy(true);
    try {
      await deletePlace(initial.id);
      onDone();
      await planChanged(tripId);
    } catch (e) {
      setError(e instanceof Error ? e.message : '지우지 못했어요. 다시 해 주세요.');
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Field
          label="어디"
          value={name}
          onChangeText={setName}
          placeholder="킷사 모쿠렌"
          maxLength={60}
          autoFocus={!initial}
        />

        <View style={styles.group}>
          <Label>분류</Label>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {categories.map((option) => (
              <Chip
                key={option}
                label={option}
                selected={category === option}
                onPress={() => setCategory(option)}
              />
            ))}
            <Chip label="없음" selected={category === ''} onPress={() => setCategory('')} />
          </View>
        </View>

        <Field
          label="동네"
          value={area}
          onChangeText={setArea}
          placeholder="니혼바시"
          maxLength={40}
        />

        <Field
          label="영업시간"
          value={hoursNote}
          onChangeText={setHoursNote}
          placeholder="11:00–18:00"
          maxLength={100}
        />

        <View style={styles.group}>
          <Label>쉬는 요일</Label>
          <View style={styles.chips}>
            {weekdayLetters.map((letter, weekday) => (
              <Chip
                key={letter}
                multi
                label={letter}
                selected={closedDays.includes(weekday)}
                onPress={() => toggleDay(weekday)}
              />
            ))}
          </View>
          <Text style={styles.sub}>
            {closedDays.length > 0
              ? `${closedDaysLabel(closedDays)} · 쉬는 날에 일정을 넣으면 알려 드려요`
              : '쉬는 날이 없으면 그대로 두세요'}
          </Text>
        </View>

        <ErrorBox message={error} />
        <PrimaryButton label={initial ? '저장' : '추가'} onPress={save} busy={busy} />

        {initial && (
          <Pressable
            style={[styles.delete, busy && styles.off]}
            onPress={remove}
            disabled={busy}
            accessibilityRole="button">
            <Text style={styles.deleteLabel}>장소 지우기</Text>
          </Pressable>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  missing: { fontSize: 15, color: base.sub, textAlign: 'center' },
  screen: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32, gap: 16 },
  group: { gap: 8 },
  sub: { fontSize: 12, color: base.sub },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  delete: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  deleteLabel: { fontSize: 14, fontWeight: '700', color: base.danger },
  off: { opacity: 0.45 },
});
