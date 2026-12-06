import { Link } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Check } from '@/components/controls';
import { todayKey } from '@/lib/dates';
import { groupTodos, type Todo } from '@/lib/prep';
import type { Trip } from '@/lib/trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

type Props = {
  trip: Trip;
  todos: Todo[];
  canEdit: boolean;
  onToggle: (todo: Todo) => void;
};

/** 사전 할 일 목록(시안 05). 기한별로 묶어서 보여 준다. */
export function TodoList({ trip, todos, canEdit, onToggle }: Props) {
  const { theme } = useAppTheme();
  const groups = groupTodos(todos, trip.startDate, todayKey());

  return (
    <View style={styles.wrap}>
      {todos.length === 0 && (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>아직 할 일이 없어요</Text>
          <Text style={styles.emptyText}>
            항공권, 숙소, 환전처럼 출발 전에 끝내야 하는 일을 적어 두세요.
          </Text>
        </View>
      )}

      {groups.map((group) => (
        <View key={group.key} style={styles.group}>
          <View style={styles.groupHeader}>
            <Text style={styles.groupTitle} accessibilityRole="header">
              {group.title}
            </Text>
            {group.detail && (
              <Text style={[styles.groupDetail, group.overdue && { color: base.danger }]}>
                {group.detail}
              </Text>
            )}
          </View>

          <View style={styles.card}>
            {group.todos.map((todo, index) => {
              const assignee = trip.members.find((m) => m.userId === todo.assigneeId);
              const body = (
                <View style={styles.rowText}>
                  <Text style={[styles.title, todo.done && styles.titleDone]} numberOfLines={2}>
                    {todo.title}
                  </Text>
                  {!!todo.memo && (
                    <Text style={styles.memo} numberOfLines={1}>
                      {todo.memo}
                    </Text>
                  )}
                </View>
              );

              return (
                <View key={todo.id} style={[styles.row, index > 0 && styles.rowLine]}>
                  <Check
                    checked={todo.done}
                    onPress={canEdit ? () => onToggle(todo) : undefined}
                    label={`${todo.title} ${todo.done ? '끝냄' : '아직'}`}
                  />
                  {canEdit ? (
                    <Link
                      href={{
                        pathname: '/trips/[id]/todo',
                        params: { id: trip.id, todo: todo.id },
                      }}
                      asChild>
                      <Pressable
                        style={styles.rowPress}
                        accessibilityRole="button"
                        accessibilityLabel={`${todo.title} 고치기`}>
                        {body}
                      </Pressable>
                    </Link>
                  ) : (
                    <View style={styles.rowPress}>{body}</View>
                  )}
                  {assignee ? (
                    <Avatar name={assignee.nickname} size={28} />
                  ) : (
                    <View style={styles.together}>
                      <Text style={styles.togetherLabel}>같이</Text>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        </View>
      ))}

      {canEdit && (
        <Link href={{ pathname: '/trips/[id]/todo', params: { id: trip.id } }} asChild>
          <Pressable style={styles.add} accessibilityRole="button" accessibilityLabel="할 일 추가">
            <Text style={[styles.addLabel, { color: theme.accentText }]}>+ 할 일 추가</Text>
            <Text style={styles.addHint}>{'기한은 "출발 며칠 전"으로'}</Text>
          </Pressable>
        </Link>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  empty: { backgroundColor: base.card, borderRadius: 20, padding: 16, gap: 2 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: base.ink },
  emptyText: { fontSize: 13, color: base.sub },
  group: { gap: 6 },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  groupTitle: { fontSize: 14, fontWeight: '700', color: base.ink },
  groupDetail: { fontSize: 12, color: base.sub },
  card: { backgroundColor: base.card, borderRadius: 20, paddingLeft: 4, paddingRight: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 56 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: base.line },
  rowPress: { flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center', paddingVertical: 8 },
  rowText: { gap: 1 },
  title: { fontSize: 15, color: base.ink },
  titleDone: { color: base.sub, textDecorationLine: 'line-through' },
  memo: { fontSize: 12, color: base.sub },
  together: {
    height: 28,
    paddingHorizontal: 8,
    borderRadius: 14,
    backgroundColor: base.chip,
    justifyContent: 'center',
  },
  togetherLabel: { fontSize: 12, color: base.sub },
  add: {
    minHeight: 56,
    borderRadius: 20,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: base.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  addLabel: { fontSize: 15, fontWeight: '700' },
  addHint: { fontSize: 12, color: base.sub },
});
