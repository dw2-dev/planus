import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';

import { Chip } from '@/components/controls';
import { ErrorBox, Field, Label, PrimaryButton } from '@/components/form';
import { parseKey, weekdayName } from '@/lib/dates';
import { confirm } from '@/lib/dialogs';
import {
  addPlace,
  addStop,
  closedWarning,
  dayCount,
  dayDate,
  deleteStop,
  formatDuration,
  fromMinutes,
  moveModes,
  parseTimeInput,
  placeLine,
  setPlanB,
  slackToNext,
  stopsOfDay,
  toMinutes,
  updateStop,
  type MoveMode,
  type Plan,
  type Stop,
} from '@/lib/itinerary';
import type { Trip } from '@/lib/trips';
import { planChanged, usePlan } from '@/lib/use-plan';
import { useTrip } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

const stayOptions = [30, 60, 90, 120, 180];

/** 일정에 장소를 넣거나 고친다(시안 27). 이동수단과 걸리는 시간은 직접 적는다. */
export default function StopScreen() {
  const params = useLocalSearchParams<{ id: string; stop?: string; day?: string; place?: string }>();
  const router = useRouter();
  const { theme } = useAppTheme();
  const { trip, me, loaded: tripLoaded } = useTrip(params.id);
  const plan = usePlan(params.id);
  const editing = params.stop ? plan.stops.find((s) => s.id === params.stop) : undefined;
  const waiting = !plan.loaded && plan.status !== 'error';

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
  if (!me.canEdit) return center('보기만 할 수 있는 여행이라 일정을 바꿀 수 없어요');
  if (params.stop && !editing) return center('지워진 일정이에요');

  return (
    <>
      <Stack.Screen options={{ title: editing ? '장소와 이동' : '갈 곳 추가' }} />
      <StopForm
        key={editing?.id ?? 'new'}
        trip={trip}
        plan={plan}
        initial={editing}
        defaultDay={Number(params.day) || 1}
        defaultPlaceId={plan.places.some((p) => p.id === params.place) ? params.place : undefined}
        onDone={() => router.back()}
      />
    </>
  );
}

type FormProps = {
  trip: Trip;
  plan: Plan;
  initial?: Stop;
  defaultDay: number;
  defaultPlaceId?: string;
  onDone: () => void;
};

function StopForm({ trip, plan, initial, defaultDay, defaultPlaceId, onDone }: FormProps) {
  const { theme } = useAppTheme();
  const days = dayCount(trip, plan.stops);
  const initialPlanB = initial ? plan.planBs.find((b) => b.stopId === initial.id) : undefined;

  const [placeId, setPlaceId] = useState<string | null>(initial?.placeId ?? defaultPlaceId ?? null);
  const [placeName, setPlaceName] = useState('');
  const [day, setDay] = useState(Math.min(Math.max(initial?.day ?? defaultDay, 1), days));
  const [time, setTime] = useState(initial?.arriveTime ?? '');
  const [stay, setStay] = useState<number | null>(initial ? initial.stayMinutes : 60);
  const [timeFixed, setTimeFixed] = useState(initial?.timeFixed ?? false);
  const [mode, setMode] = useState<MoveMode | null>(initial?.nextMode ?? null);
  const [minutes, setMinutes] = useState(
    initial?.nextMinutes !== null && initial?.nextMinutes !== undefined
      ? String(initial.nextMinutes)
      : '',
  );
  const [memo, setMemo] = useState(initial?.memo ?? '');
  const [altId, setAltId] = useState<string | null>(initialPlanB?.placeId ?? null);
  const [altName, setAltName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const place = plan.places.find((p) => p.id === placeId);
  const date = dayDate(trip, day);
  const closed = closedWarning(place, date);

  // 이름을 치면 가고 싶은 곳 중에서 맞는 것을 먼저 보여 준다.
  const typed = placeName.trim();
  const suggestions = plan.places.filter((p) => !typed || p.name.includes(typed)).slice(0, 8);

  const arrive = time.trim() ? parseTimeInput(time) : null;
  const timeInvalid = !!time.trim() && !arrive;
  const moveMinutes = mode && minutes.trim() ? Number(minutes.replace(/[^0-9]/g, '')) : null;

  // 같은 날, 이 일정 바로 다음에 가는 곳
  const next = arrive
    ? stopsOfDay(plan.stops, day).find(
        (s) => s.id !== initial?.id && !!s.arriveTime && s.arriveTime > arrive,
      )
    : undefined;
  const nextPlace = next ? plan.places.find((p) => p.id === next.placeId) : undefined;
  const slack = slackToNext({ arriveTime: arrive, stayMinutes: stay, nextMinutes: moveMinutes }, next);

  const stays = [...stayOptions];
  if (stay !== null && !stays.includes(stay)) stays.push(stay);
  stays.sort((a, b) => a - b);

  const alternatives = plan.places.filter((p) => p.id !== placeId);

  const save = async () => {
    if (!placeId && !typed) return setError('어디로 갈지 적어 주세요.');
    if (timeInvalid) return setError('도착 시각을 09:30처럼 적어 주세요.');
    if (moveMinutes !== null && (!Number.isInteger(moveMinutes) || moveMinutes > 1440)) {
      return setError('걸리는 시간은 분으로 적어 주세요.');
    }
    setError(null);
    setBusy(true);
    try {
      const empty = { category: '', area: '', hoursNote: '', closedDays: [] };
      const mainPlaceId = placeId ?? (await addPlace(trip.id, { name: typed, ...empty }));
      const input = {
        placeId: mainPlaceId,
        day,
        arriveTime: arrive,
        stayMinutes: stay,
        timeFixed,
        memo,
        nextMode: mode,
        nextMinutes: moveMinutes,
      };
      let stopId = initial?.id;
      if (stopId) await updateStop(stopId, input);
      else stopId = await addStop(trip.id, input);

      // 플랜 B: 새 이름을 적었으면 그 장소를 만들어서 쓴다.
      const wantedAlt = altName.trim()
        ? await addPlace(trip.id, { name: altName.trim(), ...empty })
        : altId === mainPlaceId
          ? null
          : altId;
      if (wantedAlt !== (initialPlanB?.placeId ?? null)) {
        await setPlanB({ id: stopId, tripId: trip.id }, wantedAlt);
      }
      onDone();
      await planChanged(trip.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : '저장하지 못했어요. 다시 해 주세요.');
      setBusy(false);
      // 장소만 먼저 만들어졌을 수 있으니 목록을 새로 읽어 둔다.
      planChanged(trip.id);
    }
  };

  const remove = async () => {
    if (!initial) return;
    const ok = await confirm(
      '일정에서 뺄까요?',
      `"${place?.name ?? '이 장소'}" 일정을 ${initial.day}일차에서 빼요. 장소는 가고 싶은 곳에 남아요.`,
      '빼기',
    );
    if (!ok) return;
    setBusy(true);
    try {
      await deleteStop(initial.id);
      onDone();
      await planChanged(trip.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : '빼지 못했어요. 다시 해 주세요.');
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {place ? (
          <View style={styles.placeCard}>
            <View style={styles.placeText}>
              <Text style={styles.placeName}>{place.name}</Text>
              {!!placeLine(place) && <Text style={styles.sub}>{placeLine(place)}</Text>}
            </View>
            <Pressable
              style={styles.textButton}
              onPress={() => setPlaceId(null)}
              accessibilityRole="button"
              accessibilityLabel="장소 바꾸기">
              <Text style={[styles.textButtonLabel, { color: theme.accentText }]}>장소 바꾸기</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.group}>
            <Field
              label="어디로"
              value={placeName}
              onChangeText={setPlaceName}
              placeholder="오사카성 천수각"
              maxLength={60}
              autoFocus={!initial && plan.places.length === 0}
            />
            {suggestions.length > 0 && (
              <>
                <Text style={styles.sub}>가고 싶은 곳에서 고르기</Text>
                <View style={styles.chips} accessibilityRole="radiogroup">
                  {suggestions.map((p) => (
                    <Chip
                      key={p.id}
                      label={p.name}
                      selected={false}
                      onPress={() => {
                        setPlaceId(p.id);
                        setPlaceName('');
                      }}
                    />
                  ))}
                </View>
              </>
            )}
            {!!typed && !plan.places.some((p) => p.name === typed) && (
              <Text style={styles.sub}>{`"${typed}" 장소를 새로 만들어서 넣어요`}</Text>
            )}
          </View>
        )}

        <View style={styles.group}>
          <Label>언제</Label>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.dayChips}
            accessibilityRole="radiogroup">
            {Array.from({ length: days }, (_, index) => index + 1).map((number) => {
              const key = dayDate(trip, number);
              return (
                <Chip
                  key={number}
                  label={
                    key
                      ? `${number}일차 · ${parseKey(key).day} ${weekdayName(key)}`
                      : `${number}일차`
                  }
                  selected={day === number}
                  onPress={() => setDay(number)}
                />
              );
            })}
          </ScrollView>
          {closed && <Text style={styles.warning}>{closed} · 다른 날로 옮기거나 플랜 B를 정해 두세요</Text>}
        </View>

        <View style={styles.timeRow}>
          <View style={styles.timeField}>
            <Field
              label="도착"
              value={time}
              onChangeText={setTime}
              placeholder="09:30"
              maxLength={8}
              keyboardType="numbers-and-punctuation"
            />
          </View>
          <Text style={[styles.timeNote, timeInvalid && { color: base.danger }]}>
            {timeInvalid
              ? '09:30이나 0930처럼 적어 주세요'
              : arrive && stay !== null
                ? `${fromMinutes(toMinutes(arrive) + stay)}에 다음 장소로 출발`
                : arrive
                  ? `${arrive} 도착`
                  : '비워 두면 시간 미정으로 들어가요'}
          </Text>
        </View>

        <View style={styles.group}>
          <Label>머무는 시간</Label>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {stays.map((value) => (
              <Chip
                key={value}
                label={formatDuration(value)}
                selected={stay === value}
                onPress={() => setStay(value)}
              />
            ))}
            <Chip label="정하지 않음" selected={stay === null} onPress={() => setStay(null)} />
          </View>
        </View>

        <View style={styles.switchRow}>
          <View style={styles.switchText}>
            <Text style={styles.switchTitle}>시간 고정</Text>
            <Text style={styles.sub}>예약·입장 시간이 있는 곳이에요</Text>
          </View>
          <Switch
            value={timeFixed}
            onValueChange={setTimeFixed}
            trackColor={{ true: theme.accent, false: base.border }}
            accessibilityLabel="시간 고정"
          />
        </View>

        <View style={styles.group}>
          <Label>{nextPlace ? `다음 장소 ${nextPlace.name}까지 어떻게 갈까요` : '다음 장소까지 어떻게 갈까요'}</Label>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {moveModes.map((option) => (
              <Chip
                key={option.key}
                label={option.label}
                selected={mode === option.key}
                onPress={() => setMode(option.key)}
              />
            ))}
            <Chip label="정하지 않음" selected={mode === null} onPress={() => setMode(null)} />
          </View>
          {mode && (
            <Field
              label="걸리는 시간(분)"
              value={minutes}
              onChangeText={setMinutes}
              placeholder="20"
              maxLength={4}
              keyboardType="number-pad"
            />
          )}
          {next && slack !== null && (
            <Text style={[styles.sub, slack < 0 && styles.late]}>
              {slack < 0
                ? `${next.arriveTime} 일정까지 ${formatDuration(-slack)} 모자라요`
                : `${next.arriveTime} 일정까지 ${formatDuration(slack)} 여유`}
            </Text>
          )}
        </View>

        <Field
          label="메모"
          value={memo}
          onChangeText={setMemo}
          placeholder="점심 · 예약 필요"
          maxLength={200}
        />

        <View style={styles.group}>
          <Label>못 가게 되면 · 플랜 B로 갈 곳</Label>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {alternatives.map((p) => (
              <Chip
                key={p.id}
                label={p.name}
                selected={!altName.trim() && altId === p.id}
                onPress={() => {
                  setAltId(p.id);
                  setAltName('');
                }}
              />
            ))}
            <Chip
              label="없음"
              selected={!altName.trim() && (altId === null || altId === placeId)}
              onPress={() => {
                setAltId(null);
                setAltName('');
              }}
            />
          </View>
          <Field
            label="새 장소로 정하기"
            value={altName}
            onChangeText={setAltName}
            placeholder="오사카 역사박물관"
            maxLength={60}
          />
        </View>

        <ErrorBox message={error} />
        <PrimaryButton label="저장" onPress={save} busy={busy} />

        {initial && (
          <Pressable
            style={[styles.delete, busy && styles.off]}
            onPress={remove}
            disabled={busy}
            accessibilityRole="button">
            <Text style={styles.deleteLabel}>일정에서 빼기</Text>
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
  late: { fontWeight: '700', color: base.danger },
  warning: { fontSize: 13, fontWeight: '500', color: base.warning },
  placeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: base.card,
  },
  placeText: { flex: 1, minWidth: 0, gap: 1 },
  placeName: { fontSize: 17, fontWeight: '700', color: base.ink },
  textButton: { minHeight: 44, paddingHorizontal: 4, justifyContent: 'center' },
  textButtonLabel: { fontSize: 13, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dayChips: { gap: 8, paddingRight: 4 },
  timeRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  timeField: { width: 120 },
  timeNote: { flex: 1, minWidth: 0, fontSize: 13, color: base.sub, paddingBottom: 14 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: base.card,
  },
  switchText: { flex: 1, minWidth: 0, gap: 1 },
  switchTitle: { fontSize: 15, fontWeight: '700', color: base.ink },
  delete: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  deleteLabel: { fontSize: 14, fontWeight: '700', color: base.danger },
  off: { opacity: 0.45 },
});
