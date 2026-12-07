import { Link } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Check } from '@/components/controls';
import { ErrorBox } from '@/components/form';
import { formatDateWithWeekday } from '@/lib/dates';
import { isDepartDone, myUnpacked, openTodos, setDepartDone, type DepartWhen } from '@/lib/depart';
import { messageOf } from '@/lib/errors';
import { shownPlace, stopsOfDay } from '@/lib/itinerary';
import { sendOrQueue } from '@/lib/outbox';
import { myPacking, type PackingItem, type Todo } from '@/lib/prep';
import type { Member, Trip } from '@/lib/trips';
import type { PlanState } from '@/lib/use-plan';
import { patchPrep, prepChanged, type PrepState } from '@/lib/use-prep';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

/** 카드에 하나씩 보여 주는 줄 수. 넘는 것은 "외 3개"로 줄이고 준비 화면에서 본다. */
const MAX_ROWS = 6;

type Props = {
  trip: Trip;
  /** 출발 전날인지 출발하는 날인지 */
  when: Exclude<DepartWhen, null>;
  prep: PrepState;
  plan: PlanState;
  me: Member;
};

/**
 * 출발 카드. 출발 전날과 출발하는 날에 여행 개요 맨 위에 뜬다.
 * 아직 안 챙긴 내 짐과 안 끝난 할 일을 그 자리에서 체크하고, 서류 보관함과 첫 일정으로 바로 간다.
 * 서류의 이름은 여기에 보이지 않는다(보관함은 잠금을 풀어야 열린다).
 */
export function DepartPanel({ trip, when, prep, plan, me }: Props) {
  const { theme } = useAppTheme();
  const start = trip.startDate ?? '';
  const [folded, setFolded] = useState(() => isDepartDone(trip.id, start));
  const [error, setError] = useState<string | null>(null);
  // 방금 체크한 것은 줄을 바로 없애지 않고 체크된 모습으로 남겨 둔다(잘못 눌렀을 때 되돌리게).
  const [justPacked, setJustPacked] = useState<string[]>([]);
  const [justDone, setJustDone] = useState<string[]>([]);

  const tripId = trip.id;
  const userId = me.userId;
  const title = when === 'eve' ? '내일 출발이에요' : '오늘 출발이에요';

  const fold = (next: boolean) => {
    setFolded(next);
    setDepartDone(tripId, start, next);
  };

  if (folded) {
    return (
      <Pressable
        style={styles.folded}
        onPress={() => fold(false)}
        accessibilityRole="button"
        accessibilityLabel="출발 카드 다시 펴기">
        <Text style={styles.foldedText}>출발 카드를 접어 뒀어요</Text>
        <Text style={[styles.action, { color: theme.accentText }]}>다시 펴기</Text>
      </Pressable>
    );
  }

  /** 화면부터 바꾸고 서버에 보낸다. 인터넷이 없으면 폰에 적어 뒀다가 나중에 올린다. */
  const run = async (optimistic: () => void, save: () => Promise<void>) => {
    setError(null);
    optimistic();
    try {
      await save();
    } catch (e) {
      setError(messageOf(e, '바꾸지 못했어요. 다시 해 주세요.'));
    }
    await prepChanged(tripId);
  };

  const togglePacked = (item: PackingItem) => {
    const next = !item.checkedBy.includes(userId);
    setJustPacked((list) => (next ? [...list, item.id] : list));
    return run(
      () =>
        patchPrep(tripId, (p) => ({
          ...p,
          items: p.items.map((i) =>
            i.id === item.id
              ? {
                  ...i,
                  checkedBy: next
                    ? [...i.checkedBy, userId]
                    : i.checkedBy.filter((id) => id !== userId),
                }
              : i,
          ),
        })),
      async () => {
        await sendOrQueue({ kind: 'packed', tripId, itemId: item.id, userId, checked: next });
      },
    );
  };

  const toggleTodo = (todo: Todo) => {
    const next = !todo.done;
    setJustDone((list) => (next ? [...list, todo.id] : list));
    return run(
      () =>
        patchPrep(tripId, (p) => ({
          ...p,
          todos: p.todos.map((t) => (t.id === todo.id ? { ...t, done: next } : t)),
        })),
      async () => {
        await sendOrQueue({ kind: 'todoDone', tripId, todoId: todo.id, done: next });
      },
    );
  };

  const packing = myPacking(prep.items, userId);
  const unpacked = myUnpacked(prep.items, userId);
  // 안 챙긴 것 + 이 카드에서 방금 챙긴 것. 목록의 순서는 그대로 둔다.
  const packRows = prep.items.filter(
    (item) => unpacked.includes(item) || justPacked.includes(item.id),
  );
  const todos = openTodos(prep.todos, userId);
  const todoRows = prep.todos.filter(
    (todo) => todos.mine.includes(todo) || justDone.includes(todo.id),
  );

  const first = stopsOfDay(plan.stops, 1)[0];
  const firstName = first ? (shownPlace(first, plan).place?.name ?? '지워진 장소') : null;

  const prepLoading = !prep.loaded;

  return (
    <View style={[styles.card, { borderColor: theme.accent }]}>
      <View style={styles.head}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        <Text style={styles.small}>{formatDateWithWeekday(start)}</Text>
      </View>

      <ErrorBox message={error} />

      <View style={styles.section}>
        <View style={styles.head}>
          <Text style={styles.sectionTitle}>
            내 짐 {packing.done}/{packing.total}
          </Text>
          <Link
            href={{ pathname: '/trips/[id]/prep', params: { id: tripId, tab: 'packing' } }}
            asChild>
            <Pressable style={styles.link} accessibilityRole="button" accessibilityLabel="짐 목록">
              <Text style={[styles.action, { color: theme.accentText }]}>짐 목록 ›</Text>
            </Pressable>
          </Link>
        </View>
        {prepLoading ? (
          <Text style={styles.small}>불러오는 중…</Text>
        ) : packing.total === 0 ? (
          <Text style={styles.small}>짐 목록이 비어 있어요.</Text>
        ) : unpacked.length === 0 ? (
          <Text style={[styles.done, { color: theme.accentText }]}>내 짐을 모두 챙겼어요</Text>
        ) : null}
        {!prepLoading &&
          packRows.slice(0, MAX_ROWS).map((item) => {
            const packed = item.checkedBy.includes(userId);
            return (
              <View key={item.id} style={styles.row}>
                <Check
                  checked={packed}
                  onPress={() => togglePacked(item)}
                  label={`${item.name} 챙김`}
                />
                <Text style={[styles.rowName, packed && styles.rowDone]} numberOfLines={1}>
                  {item.name}
                </Text>
              </View>
            );
          })}
        {!prepLoading && packRows.length > MAX_ROWS && (
          <Text style={styles.small}>외 {packRows.length - MAX_ROWS}개는 짐 목록에서 봐요.</Text>
        )}
      </View>

      <View style={styles.section}>
        <View style={styles.head}>
          <Text style={styles.sectionTitle}>남은 할 일 {todos.mine.length + todos.others}</Text>
          <Link href={{ pathname: '/trips/[id]/prep', params: { id: tripId } }} asChild>
            <Pressable style={styles.link} accessibilityRole="button" accessibilityLabel="할 일">
              <Text style={[styles.action, { color: theme.accentText }]}>할 일 ›</Text>
            </Pressable>
          </Link>
        </View>
        {prepLoading ? (
          <Text style={styles.small}>불러오는 중…</Text>
        ) : prep.todos.length === 0 ? (
          <Text style={styles.small}>적어 둔 할 일이 없어요.</Text>
        ) : todos.mine.length + todos.others === 0 ? (
          <Text style={[styles.done, { color: theme.accentText }]}>할 일을 모두 끝냈어요</Text>
        ) : null}
        {!prepLoading &&
          todoRows.slice(0, MAX_ROWS).map((todo) => (
            <View key={todo.id} style={styles.row}>
              <Check
                checked={todo.done}
                onPress={me.canEdit ? () => toggleTodo(todo) : undefined}
                label={`${todo.title} 끝냄`}
              />
              <Text style={[styles.rowName, todo.done && styles.rowDone]} numberOfLines={1}>
                {todo.title}
              </Text>
            </View>
          ))}
        {!prepLoading && todoRows.length > MAX_ROWS && (
          <Text style={styles.small}>외 {todoRows.length - MAX_ROWS}개는 할 일에서 봐요.</Text>
        )}
        {!prepLoading && todos.others > 0 && (
          <Text style={styles.small}>메이트가 맡은 일 {todos.others}개가 남아 있어요.</Text>
        )}
      </View>

      <Link href={{ pathname: '/trips/[id]/plan', params: { id: tripId, day: '1' } }} asChild>
        <Pressable
          style={styles.first}
          accessibilityRole="button"
          accessibilityLabel="1일차 일정 열기">
          <Text style={styles.small}>첫 일정</Text>
          <Text style={styles.firstName} numberOfLines={1}>
            {!plan.loaded
              ? '불러오는 중…'
              : first
                ? `${first.arriveTime ?? '시간 미정'} ${firstName}`
                : '1일차에 넣어 둔 일정이 없어요'}
          </Text>
        </Pressable>
      </Link>

      <View style={styles.buttons}>
        <Link href={{ pathname: '/trips/[id]/docs', params: { id: tripId } }} asChild>
          <Pressable
            style={styles.button}
            accessibilityRole="button"
            accessibilityLabel="서류 보관함 열기">
            <Text style={styles.buttonLabel}>서류 보관함</Text>
          </Pressable>
        </Link>
        <Link href={{ pathname: '/trips/[id]/phrases', params: { id: tripId } }} asChild>
          <Pressable
            style={styles.button}
            accessibilityRole="button"
            accessibilityLabel="회화 열기">
            <Text style={styles.buttonLabel}>회화</Text>
          </Pressable>
        </Link>
      </View>

      {when === 'day' && (
        <Pressable
          style={styles.fold}
          onPress={() => fold(true)}
          accessibilityRole="button"
          accessibilityLabel="출발했어요, 카드 접기">
          <Text style={styles.foldLabel}>출발했어요 · 카드 접기</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: base.card,
    borderRadius: 20,
    borderWidth: 1.5,
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 12,
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { fontSize: 18, fontWeight: '700', color: base.ink },
  small: { fontSize: 13, color: base.sub },
  section: { gap: 2 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: base.ink },
  link: { minHeight: 44, justifyContent: 'center', paddingLeft: 8 },
  action: { fontSize: 13, fontWeight: '500' },
  done: { fontSize: 14, fontWeight: '700' },
  row: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: -10 },
  rowName: { flex: 1, minWidth: 0, fontSize: 15, color: base.ink },
  rowDone: { color: base.sub, textDecorationLine: 'line-through' },
  first: {
    minHeight: 56,
    borderRadius: 14,
    backgroundColor: base.chip,
    paddingVertical: 10,
    paddingHorizontal: 12,
    justifyContent: 'center',
    gap: 1,
  },
  firstName: { fontSize: 16, fontWeight: '700', color: base.ink },
  buttons: { flexDirection: 'row', gap: 8 },
  button: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: base.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  buttonLabel: { fontSize: 14, fontWeight: '700', color: base.ink },
  fold: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  foldLabel: { fontSize: 13, color: base.sub },
  folded: {
    minHeight: 48,
    borderRadius: 20,
    backgroundColor: base.card,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  foldedText: { fontSize: 13, color: base.sub },
});
