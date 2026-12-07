import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Segmented } from '@/components/controls';
import { TripMissing } from '@/components/empty-state';
import { ErrorBox } from '@/components/form';
import { PackingList } from '@/components/packing-list';
import { PeanutNote } from '@/components/peanut-note';
import { TodoList } from '@/components/todo-list';
import { TripTabs } from '@/components/trip-tabs';
import { confirm } from '@/lib/dialogs';
import {
  addPackingItem,
  deletePackingItem,
  isPacked,
  myPacking,
  todoProgress,
  type PackingItem,
  type Todo,
} from '@/lib/prep';
import { sendOrQueue } from '@/lib/outbox';
import { patchPrep, prepChanged, usePrep } from '@/lib/use-prep';
import { useTrip } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

type Tab = 'todos' | 'packing';

/** 준비(시안 05, 06). 사전 할 일과 짐 목록을 오간다. 체크는 누르는 즉시 화면에 반영한다. */
export default function PrepScreen() {
  const params = useLocalSearchParams<{ id: string; tab?: string }>();
  const { theme } = useAppTheme();
  const { trip, me, loaded: tripLoaded } = useTrip(params.id);
  const prep = usePrep(params.id);
  const [tab, setTab] = useState<Tab>(params.tab === 'packing' ? 'packing' : 'todos');
  const [error, setError] = useState<string | null>(null);

  if (!trip || !me) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Stack.Screen options={{ title: '준비' }} />
        {tripLoaded ? <TripMissing /> : <ActivityIndicator color={theme.accentText} />}
      </View>
    );
  }

  const tripId = trip.id;
  const todos = todoProgress(prep.todos);
  const packing = myPacking(prep.items, me.userId);

  /** 화면부터 바꾸고 서버에 보낸다. 실패하면 서버 값으로 되돌아간다. */
  const run = async (optimistic: () => void, save: () => Promise<void>) => {
    setError(null);
    optimistic();
    try {
      await save();
    } catch (e) {
      setError(e instanceof Error ? e.message : '바꾸지 못했어요. 다시 해 주세요.');
    }
    await prepChanged(tripId);
  };

  const toggleTodo = (todo: Todo) =>
    run(
      () =>
        patchPrep(tripId, (p) => ({
          ...p,
          todos: p.todos.map((t) => (t.id === todo.id ? { ...t, done: !todo.done } : t)),
        })),
      async () => {
        await sendOrQueue({ kind: 'todoDone', tripId, todoId: todo.id, done: !todo.done });
      },
    );

  const togglePacked = (item: PackingItem) => {
    const next = !isPacked(item, me.userId);
    return run(
      () =>
        patchPrep(tripId, (p) => ({
          ...p,
          items: p.items.map((i) =>
            i.id === item.id
              ? {
                  ...i,
                  checkedBy: next
                    ? [...i.checkedBy, me.userId]
                    : i.checkedBy.filter((id) => id !== me.userId),
                }
              : i,
          ),
        })),
      async () => {
        await sendOrQueue({
          kind: 'packed',
          tripId,
          itemId: item.id,
          userId: me.userId,
          checked: next,
        });
      },
    );
  };

  const addPrivate = (name: string) =>
    run(
      () => {},
      () => addPackingItem(tripId, { name, kind: 'private', assigneeId: null }),
    );

  const removeItem = async (item: PackingItem) => {
    const ok = await confirm(
      '짐을 지울까요?',
      `나만 보는 목록에서 "${item.name}" 항목을 지워요.`,
      '지우기',
    );
    if (!ok) return;
    await run(
      () => patchPrep(tripId, (p) => ({ ...p, items: p.items.filter((i) => i.id !== item.id) })),
      () => deletePackingItem(item.id),
    );
  };

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        <Stack.Screen options={{ title: '준비' }} />

        <Text style={styles.tripName} numberOfLines={1}>
          {trip.name}
        </Text>

        <Segmented<Tab>
          options={[
            { key: 'todos', label: `할 일 ${todos.done}/${todos.total}` },
            { key: 'packing', label: `짐 목록 ${packing.done}/${packing.total}` },
          ]}
          value={tab}
          onChange={setTab}
        />

        <ErrorBox message={error ?? (prep.status === 'error' ? prep.error : null)} />

        {/* 다 했을 때만 피넛이 한마디 한다. */}
        {prep.loaded && tab === 'todos' && todos.total > 0 && todos.done === todos.total && (
          <PeanutNote title="할 일을 다 끝냈어요" text="이제 떠날 날만 기다리면 돼요." />
        )}
        {prep.loaded &&
          tab === 'packing' &&
          packing.total > 0 &&
          packing.done === packing.total && (
            <PeanutNote title="짐을 다 챙겼어요" text="빠진 것이 떠오르면 언제든 더 적어 두세요." />
          )}

        {!prep.loaded && prep.status !== 'error' ? (
          <View style={styles.waiting}>
            <ActivityIndicator color={theme.accentText} />
          </View>
        ) : tab === 'todos' ? (
          <TodoList trip={trip} todos={prep.todos} canEdit={me.canEdit} onToggle={toggleTodo} />
        ) : (
          <PackingList
            trip={trip}
            items={prep.items}
            me={me}
            onToggle={togglePacked}
            onAddPrivate={addPrivate}
            onDelete={removeItem}
          />
        )}

        {!me.canEdit && (
          <Text style={styles.readOnly}>
            보기만 할 수 있는 여행이에요. 내 짐 체크와 나만 보는 목록은 쓸 수 있어요.
          </Text>
        )}
      </ScrollView>
      <TripTabs trip={trip} current="prep" />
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
