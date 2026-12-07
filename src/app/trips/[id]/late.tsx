import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ErrorBox, PrimaryButton } from '@/components/form';
import {
  deleteStop,
  formatDuration,
  shownPlace,
  stopsOfDay,
  updateStop,
  type Plan,
  type Stop,
} from '@/lib/itinerary';
import { canShorten, nowMinutes, planLate, suggestLate, type LateMode } from '@/lib/today';
import { planChanged, usePlan } from '@/lib/use-plan';
import { useTrip } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

/** 만회하는 방법. skip은 이 일정을 빼고 다음 장소로 바로 간다. */
type Choice = LateMode | 'skip';

/** 늦어졌어요(시안 44). 얼마나 늦는지 정하고, 뒤 일정을 미루거나 머무는 시간을 줄이거나 한 곳을 건너뛴다. */
export default function LateScreen() {
  const params = useLocalSearchParams<{ id: string; stop?: string }>();
  const router = useRouter();
  const { theme } = useAppTheme();
  const { trip, me, loaded: tripLoaded } = useTrip(params.id);
  const plan = usePlan(params.id);
  const stop = plan.stops.find((s) => s.id === params.stop);
  const waiting = !stop && !plan.loaded && plan.status !== 'error';

  const center = (message: string | null) => (
    <View style={[styles.center, { backgroundColor: theme.background }]}>
      <Stack.Screen options={{ title: '늦어졌어요' }} />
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
  if (!stop) return center('지워진 일정이에요');
  if (!stop.arriveTime) return center('시각을 정한 일정만 미룰 수 있어요');

  return (
    <>
      <Stack.Screen options={{ title: '늦어졌어요' }} />
      <LateForm
        key={stop.id}
        tripId={trip.id}
        plan={plan}
        stop={stop}
        onDone={() => router.back()}
      />
    </>
  );
}

type FormProps = { tripId: string; plan: Plan; stop: Stop; onDone: () => void };

function LateForm({ tripId, plan, stop, onDone }: FormProps) {
  const { theme } = useAppTheme();
  const stops = stopsOfDay(plan.stops, stop.day);
  const index = stops.findIndex((s) => s.id === stop.id);
  const previous = index > 0 ? stops[index - 1] : undefined;
  const nameOf = (s: Stop) => shownPlace(s, plan).place?.name ?? '지워진 장소';

  // 지금 출발하면 얼마나 늦는지로 처음 값을 넣어 둔다. 늦지 않으면 10분부터.
  const [suggested] = useState(() => suggestLate(stop, previous, nowMinutes()));
  const [minutes, setMinutes] = useState(suggested > 0 ? Math.min(suggested, 180) : 10);
  const [mode, setMode] = useState<Choice>('push');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const shortenOk = canShorten(stop, minutes);
  const actual: Choice = mode === 'shorten' && !shortenOk ? 'push' : mode;
  const skipping = actual === 'skip';
  const next = index >= 0 ? stops[index + 1] : undefined;
  // 건너뛸 때는 시각을 하나도 안 바꾼다(늦은 분을 0으로 두고 계산해서 그대로 보여 준다).
  const changes = planLate(stops, stop.id, skipping ? 0 : minutes, skipping ? 'push' : actual);
  const changed = changes.filter((c) => c.changed);
  const short = skipping ? [] : changes.filter((c) => c.shortBy > 0);

  const step = (delta: number) => setMinutes((m) => Math.min(Math.max(m + delta, 5), 180));

  const save = async () => {
    setError(null);
    setBusy(true);
    try {
      if (skipping) await deleteStop(stop.id);
      for (const change of skipping ? [] : changed) {
        const s = change.stop;
        await updateStop(s.id, {
          placeId: s.placeId,
          day: s.day,
          arriveTime: change.arriveTime,
          stayMinutes: change.stayMinutes,
          timeFixed: s.timeFixed,
          memo: s.memo,
          nextMode: s.nextMode,
          nextMinutes: s.nextMinutes,
        });
      }
      onDone();
      await planChanged(tripId);
    } catch (e) {
      setError(e instanceof Error ? e.message : '바꾸지 못했어요. 다시 해 주세요.');
      setBusy(false);
      // 일부만 바뀌었을 수 있으니 새로 읽는다.
      await planChanged(tripId);
    }
  };

  const options: { key: Choice; title: string; detail: string; off?: boolean }[] = [
    {
      key: 'push',
      title: '뒤 일정을 모두 미루기',
      detail: `${nameOf(stop)}부터 오늘 남은 일정을 ${formatDuration(minutes)}씩 미뤄요.`,
    },
    {
      key: 'shorten',
      title: '여기서 머무는 시간 줄이기',
      detail: shortenOk
        ? `${nameOf(stop)}에서 ${formatDuration((stop.stayMinutes ?? 0) - minutes)}만 머물고, 뒤 일정은 그대로 둬요.`
        : stop.stayMinutes === null
          ? '머무는 시간을 적어 둔 일정에서만 쓸 수 있어요.'
          : '머무는 시간이 너무 짧아져서 쓸 수 없어요.',
      off: !shortenOk,
    },
    {
      key: 'skip',
      title: '한 곳 건너뛰기',
      detail: next
        ? `"${nameOf(stop)}" 일정을 빼고 "${nameOf(next)}" 일정으로 바로 가요. 장소는 가고 싶은 곳에 남아요.`
        : `"${nameOf(stop)}" 일정을 빼요. 장소는 가고 싶은 곳에 남아요.`,
    },
  ];

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.small}>늦는 일정</Text>
        <Text style={styles.big} numberOfLines={2}>
          {stop.arriveTime} {nameOf(stop)}
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>얼마나 늦을 것 같나요</Text>
        <View style={styles.stepper}>
          <Pressable
            style={styles.stepButton}
            onPress={() => step(-5)}
            accessibilityRole="button"
            accessibilityLabel="5분 줄이기">
            <Text style={styles.stepLabel}>− 5분</Text>
          </Pressable>
          <Text style={styles.minutes} accessibilityLiveRegion="polite">
            {formatDuration(minutes)}
          </Text>
          <Pressable
            style={styles.stepButton}
            onPress={() => step(5)}
            accessibilityRole="button"
            accessibilityLabel="5분 늘리기">
            <Text style={styles.stepLabel}>+ 5분</Text>
          </Pressable>
        </View>
        <Text style={styles.small}>
          {suggested > 0
            ? `지금 출발하면 ${formatDuration(suggested)}쯤 늦어서 그렇게 넣어 뒀어요. 5분씩 바꿀 수 있어요.`
            : '5분씩 바꿀 수 있어요.'}
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>어떻게 만회할까요</Text>
        <View accessibilityRole="radiogroup" style={styles.options}>
          {options.map((option) => {
            const selected = actual === option.key;
            return (
              <Pressable
                key={option.key}
                style={[
                  styles.option,
                  selected && { borderColor: theme.accent, backgroundColor: theme.tint },
                  option.off && styles.off,
                ]}
                onPress={() => setMode(option.key)}
                disabled={option.off}
                accessibilityRole="radio"
                accessibilityLabel={option.title}
                accessibilityState={{ checked: selected, disabled: !!option.off }}>
                <Text style={styles.optionTitle}>{option.title}</Text>
                <Text style={styles.small}>{option.detail}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>이렇게 바뀌어요</Text>
        {changes
          .filter((c) => c.stop.arriveTime)
          .map((change) => {
            const skipped = skipping && change.stop.id === stop.id;
            return (
              <View key={change.stop.id} style={styles.row}>
                <View style={styles.times}>
                  {change.changed && change.arriveTime !== change.stop.arriveTime && (
                    <Text style={styles.oldTime}>{change.stop.arriveTime}</Text>
                  )}
                  <Text
                    style={[
                      styles.time,
                      change.changed && { color: theme.accentText },
                      skipped && styles.skipped,
                    ]}>
                    {change.arriveTime}
                  </Text>
                </View>
                <View style={styles.rowText}>
                  <Text style={[styles.rowName, skipped && styles.skipped]} numberOfLines={1}>
                    {nameOf(change.stop)}
                  </Text>
                  {skipped && <Text style={styles.small}>일정에서 빠져요</Text>}
                  {!skipped && change.fixed && (
                    <Text style={[styles.small, change.shortBy > 0 && { color: base.warning }]}>
                      {change.shortBy > 0
                        ? `시간 고정 · 이대로면 ${formatDuration(change.shortBy)} 모자라요`
                        : '시간 고정이라 그대로예요'}
                    </Text>
                  )}
                  {!change.fixed && change.stayMinutes !== change.stop.stayMinutes && (
                    <Text style={styles.small}>
                      머무는 시간 {formatDuration(change.stop.stayMinutes ?? 0)} →{' '}
                      {formatDuration(change.stayMinutes ?? 0)}
                    </Text>
                  )}
                </View>
              </View>
            );
          })}
        {short.length > 0 && (
          <Text style={styles.warning}>
            시간을 고정한 일정에 못 맞춰요. 앞 일정에서 머무는 시간을 줄이거나, 일정에서 직접 고쳐
            주세요.
          </Text>
        )}
      </View>

      <Text style={styles.note}>바꾼 일정은 메이트 모두에게 같이 바뀌어요.</Text>

      <ErrorBox message={error} />
      <PrimaryButton
        label={skipping ? '이 일정 빼기' : `일정 ${changed.length}개 이렇게 바꾸기`}
        onPress={save}
        busy={busy}
        disabled={!skipping && changed.length === 0}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  missing: { fontSize: 15, color: base.sub, textAlign: 'center' },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32, gap: 12 },
  card: {
    backgroundColor: base.card,
    borderRadius: 20,
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 8,
  },
  small: { fontSize: 12, color: base.sub },
  big: { fontSize: 22, fontWeight: '700', color: base.ink },
  title: { fontSize: 15, fontWeight: '700', color: base.ink },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  stepButton: {
    minWidth: 76,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: base.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLabel: { fontSize: 14, fontWeight: '700', color: base.ink },
  minutes: { fontSize: 26, fontWeight: '700', color: base.ink },
  options: { gap: 8 },
  option: {
    minHeight: 56,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: base.line,
    gap: 2,
  },
  optionTitle: { fontSize: 14, fontWeight: '700', color: base.ink },
  off: { opacity: 0.5 },
  row: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 },
  times: { width: 56 },
  oldTime: { fontSize: 11, color: base.sub, textDecorationLine: 'line-through' },
  time: { fontSize: 14, fontWeight: '700', color: base.ink },
  rowText: { flex: 1, minWidth: 0, gap: 1 },
  rowName: { fontSize: 15, color: base.ink },
  skipped: { color: base.sub, textDecorationLine: 'line-through' },
  warning: { fontSize: 12, color: base.warning },
  note: { fontSize: 12, color: base.sub, textAlign: 'center' },
});
