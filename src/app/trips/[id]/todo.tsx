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
import { TripMissing } from '@/components/empty-state';
import { ErrorBox, Field, Label, PrimaryButton } from '@/components/form';
import { MonthCalendar } from '@/components/month-calendar';
import { diffDays, parseKey, todayKey, weekdayName, type DateKey } from '@/lib/dates';
import { confirm } from '@/lib/dialogs';
import { addTodo, deleteTodo, dueOptions, monthDay, todoDueDate, updateTodo } from '@/lib/prep';
import { prepChanged, usePrep } from '@/lib/use-prep';
import { useTrip } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

/** 언제까지: 출발 며칠 전(숫자), 날짜 고르기('date'), 기한 없음('none') */
type Due = number | 'date' | 'none';

/** 할 일 추가와 고치기(시안 25). 알림은 알림 기능을 만들 때 붙인다. */
export default function TodoScreen() {
  const params = useLocalSearchParams<{ id: string; todo?: string }>();
  const router = useRouter();
  const { theme } = useAppTheme();
  const { trip, me, loaded: tripLoaded } = useTrip(params.id);
  const prep = usePrep(params.id);
  const editing = params.todo ? prep.todos.find((t) => t.id === params.todo) : undefined;
  const waitingForTodo = !!params.todo && !editing && !prep.loaded;

  if (!trip || !me || waitingForTodo) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        {tripLoaded && !waitingForTodo ? (
          <TripMissing />
        ) : (
          <ActivityIndicator color={theme.accentText} />
        )}
      </View>
    );
  }

  if (params.todo && !editing) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Text style={styles.missing}>지워진 할 일이에요</Text>
      </View>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: editing ? '할 일 고치기' : '할 일 추가' }} />
      <TodoForm
        key={editing?.id ?? 'new'}
        tripId={trip.id}
        tripStart={trip.startDate}
        members={trip.members}
        initial={editing}
        onDone={() => router.back()}
      />
    </>
  );
}

type FormProps = {
  tripId: string;
  tripStart: DateKey | null;
  members: { userId: string; nickname: string }[];
  initial?: {
    id: string;
    title: string;
    memo: string;
    dueDaysBefore: number | null;
    dueDate: DateKey | null;
    assigneeId: string | null;
  };
  onDone: () => void;
};

function TodoForm({ tripId, tripStart, members, initial, onDone }: FormProps) {
  const { theme } = useAppTheme();
  const today = todayKey();
  const [title, setTitle] = useState(initial?.title ?? '');
  const [memo, setMemo] = useState(initial?.memo ?? '');
  const [due, setDue] = useState<Due>(
    initial ? (initial.dueDate ? 'date' : (initial.dueDaysBefore ?? 'none')) : 7,
  );
  const [date, setDate] = useState<DateKey | null>(initial?.dueDate ?? null);
  const [shown, setShown] = useState(() => {
    const { year, month } = parseKey(initial?.dueDate ?? today);
    return { year, month };
  });
  const [assigneeId, setAssigneeId] = useState<string | null>(initial?.assigneeId ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 여기 없는 "며칠 전"으로 저장된 할 일도 고칠 수 있게 그 값을 알약에 끼워 넣는다.
  const options: { days: number; label: string }[] = [...dueOptions];
  if (typeof due === 'number' && !options.some((o) => o.days === due)) {
    options.push({ days: due, label: `${due}일 전` });
    options.sort((a, b) => b.days - a.days);
  }

  const dueDaysBefore = typeof due === 'number' ? due : null;
  const dueDate = due === 'date' ? date : null;
  const actual = todoDueDate({ dueDaysBefore, dueDate }, tripStart);

  let dueLine: string;
  if (due === 'none') dueLine = '기한 없이 적어 둬요';
  else if (due === 'date' && !date) dueLine = '달력에서 날짜를 눌러 주세요';
  else if (!actual) dueLine = '여행 날짜를 정하면 마감 날짜가 계산돼요';
  else {
    const left = diffDays(today, actual);
    const when = left > 0 ? `오늘부터 ${left}일 남음` : left === 0 ? '오늘까지' : `${-left}일 지남`;
    dueLine = `${monthDay(actual)} (${weekdayName(actual)})까지 · ${when}`;
  }

  const save = async () => {
    if (!title.trim()) return setError('무엇을 할지 적어 주세요.');
    if (due === 'date' && !date) return setError('달력에서 날짜를 골라 주세요.');
    setError(null);
    setBusy(true);
    try {
      const input = { title, memo, dueDaysBefore, dueDate, assigneeId };
      if (initial) await updateTodo(initial.id, input);
      else await addTodo(tripId, input);
      await prepChanged(tripId);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : '저장하지 못했어요. 다시 해 주세요.');
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!initial) return;
    const ok = await confirm('할 일을 지울까요?', `"${initial.title}" 항목이 모든 메이트의 목록에서 사라져요.`, '지우기');
    if (!ok) return;
    setBusy(true);
    try {
      await deleteTodo(initial.id);
      // 먼저 화면을 닫는다. 목록을 새로 읽는 동안 "지워진 항목" 안내가 잠깐 보이지 않게.
      onDone();
      await prepChanged(tripId);
    } catch (e) {
      setError(e instanceof Error ? e.message : '지우지 못했어요. 다시 해 주세요.');
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Field
          label="무엇을"
          value={title}
          onChangeText={setTitle}
          placeholder="eSIM 구매"
          maxLength={60}
          autoFocus={!initial}
        />

        <View style={styles.group}>
          <Label>언제까지 · 출발일 기준</Label>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {options.map((option) => (
              <Chip
                key={option.days}
                label={option.label}
                selected={due === option.days}
                onPress={() => setDue(option.days)}
              />
            ))}
            <Chip label="날짜 고르기" selected={due === 'date'} onPress={() => setDue('date')} />
            <Chip label="기한 없음" selected={due === 'none'} onPress={() => setDue('none')} />
          </View>
          {due === 'date' && (
            <View style={styles.calendar}>
              <MonthCalendar
                year={shown.year}
                month={shown.month}
                onChangeMonth={(year, month) => setShown({ year, month })}
                today={today}
                selection={{ start: date, end: date }}
                onPressDay={setDate}
              />
            </View>
          )}
          <Text style={styles.dueLine}>{dueLine}</Text>
          {typeof due === 'number' && (
            <Text style={styles.hint}>출발일이 바뀌면 기한도 같이 옮겨져요</Text>
          )}
        </View>

        <View style={styles.group}>
          <Label>누가</Label>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {members.map((member) => (
              <Chip
                key={member.userId}
                label={member.nickname}
                selected={assigneeId === member.userId}
                onPress={() => setAssigneeId(member.userId)}
              />
            ))}
            <Chip label="같이" selected={assigneeId === null} onPress={() => setAssigneeId(null)} />
          </View>
        </View>

        <Field
          label="메모 · 링크"
          value={memo}
          onChangeText={setMemo}
          placeholder="공항 수령 말고 QR로 받기"
          maxLength={200}
        />

        <ErrorBox message={error} />
        <PrimaryButton label="저장" onPress={save} busy={busy} />

        {initial && (
          <Pressable
            style={[styles.delete, busy && styles.off]}
            onPress={remove}
            disabled={busy}
            accessibilityRole="button">
            <Text style={styles.deleteLabel}>할 일 지우기</Text>
          </Pressable>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  missing: { fontSize: 15, color: base.sub },
  screen: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32, gap: 16 },
  group: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  calendar: {
    paddingTop: 2,
    paddingHorizontal: 8,
    paddingBottom: 8,
    borderRadius: 16,
    backgroundColor: base.card,
  },
  dueLine: { fontSize: 13, fontWeight: '500', color: base.ink },
  hint: { fontSize: 12, color: base.sub },
  delete: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  deleteLabel: { fontSize: 14, fontWeight: '700', color: base.danger },
  off: { opacity: 0.45 },
});
