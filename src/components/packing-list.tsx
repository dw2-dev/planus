import { Link } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Check, Segmented } from '@/components/controls';
import { isItemDone, isPacked, myPacking, type PackingItem } from '@/lib/prep';
import type { Member, Trip } from '@/lib/trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

type Props = {
  trip: Trip;
  items: PackingItem[];
  me: Member;
  onToggle: (item: PackingItem) => void;
  onAddPrivate: (name: string) => Promise<void>;
  onDelete: (item: PackingItem) => void;
};

/** 한 줄에 사람별 체크 칸을 그릴 수 있는 인원. 넘으면 내 칸과 "몇 명 챙김"만 보여 주고 펼친다. */
const MAX_COLUMNS = 5;

/** 짐 목록(시안 06, 23, 26, 46). 같이 보는 목록과 나만 보는 목록을 오간다. */
export function PackingList({ trip, items, me, onToggle, onAddPrivate, onDelete }: Props) {
  const { theme } = useAppTheme();
  const [list, setList] = useState<'shared' | 'private'>('shared');
  const [open, setOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [adding, setAdding] = useState(false);

  const each = items.filter((item) => item.kind === 'each');
  const one = items.filter((item) => item.kind === 'one');
  const mine = items.filter((item) => item.kind === 'private');
  const progress = myPacking(items, me.userId);
  const left = progress.total - progress.done;
  const wide = trip.members.length > MAX_COLUMNS;
  const nameOf = (userId: string | null) =>
    trip.members.find((m) => m.userId === userId)?.nickname ?? '나간 메이트';

  const addPrivate = async () => {
    const name = draft.trim();
    if (!name || adding) return;
    setAdding(true);
    try {
      await onAddPrivate(name);
      setDraft('');
    } finally {
      setAdding(false);
    }
  };

  /** 이름을 누르면 고치는 화면으로 간다(함께 편집인 메이트만). */
  const nameLink = (item: PackingItem, children: ReactNode) =>
    me.canEdit ? (
      <Link
        href={{ pathname: '/trips/[id]/packing-item', params: { id: trip.id, item: item.id } }}
        asChild>
        <Pressable
          style={styles.namePress}
          accessibilityRole="button"
          accessibilityLabel={`${item.name} 고치기`}>
          {children}
        </Pressable>
      </Link>
    ) : (
      <View style={styles.namePress}>{children}</View>
    );

  return (
    <View style={styles.wrap}>
      <View style={[styles.summary, { backgroundColor: theme.tint }]}>
        <Text style={styles.summaryText}>
          내가 챙길 것 {progress.total}개 중 {progress.done}개
          {progress.total > 0 && (
            <Text style={styles.summarySub}>
              {left > 0 ? ` · ${left}개 남았어요` : ' · 다 챙겼어요'}
            </Text>
          )}
        </Text>
      </View>

      <Segmented
        options={[
          { key: 'shared', label: `같이 보는 목록 ${each.length + one.length}` },
          { key: 'private', label: `나만 보는 목록 ${mine.length}` },
        ]}
        value={list}
        onChange={setList}
      />

      {list === 'shared' && (
        <>
          {each.length + one.length === 0 && (
            <View style={styles.card}>
              <Text style={styles.emptyTitle}>아직 같이 볼 짐이 없어요</Text>
              <Text style={styles.emptyText}>
                여권처럼 모두 챙길 것과 어댑터처럼 한 명만 챙기면 되는 것을 나눠 적어요.
              </Text>
            </View>
          )}

          {each.length > 0 && (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle} accessibilityRole="header">
                  모두 각자 챙기기
                </Text>
                {wide ? (
                  <Text style={styles.sectionHint}>왼쪽 칸이 내 것 · 누르면 펼쳐져요</Text>
                ) : (
                  <View style={styles.columns}>
                    {trip.members.map((member) => (
                      <Text
                        key={member.userId}
                        style={[
                          styles.columnHead,
                          member.userId === me.userId && { color: theme.accentText },
                        ]}
                        numberOfLines={1}>
                        {Array.from(member.nickname)[0]}
                      </Text>
                    ))}
                  </View>
                )}
              </View>

              <View style={styles.card}>
                {each.map((item, index) => {
                  const packedCount = trip.members.filter((m) => isPacked(item, m.userId)).length;
                  const expanded = open === item.id;

                  if (!wide) {
                    return (
                      <View key={item.id} style={[styles.row, index > 0 && styles.rowLine]}>
                        {nameLink(
                          item,
                          <Text style={styles.name} numberOfLines={2}>
                            {item.name}
                          </Text>,
                        )}
                        <View style={styles.columns}>
                          {trip.members.map((member) => (
                            <Check
                              key={member.userId}
                              checked={isPacked(item, member.userId)}
                              onPress={member.userId === me.userId ? () => onToggle(item) : undefined}
                              label={`${item.name}, ${member.nickname}`}
                            />
                          ))}
                        </View>
                      </View>
                    );
                  }

                  return (
                    <View key={item.id} style={index > 0 && styles.rowLine}>
                      <View style={styles.row}>
                        <Check
                          checked={isPacked(item, me.userId)}
                          onPress={() => onToggle(item)}
                          label={`${item.name}, 내 것`}
                        />
                        {nameLink(
                          item,
                          <Text style={styles.name} numberOfLines={2}>
                            {item.name}
                          </Text>,
                        )}
                        <Pressable
                          style={styles.count}
                          onPress={() => setOpen(expanded ? null : item.id)}
                          accessibilityRole="button"
                          accessibilityLabel={`${item.name} 챙긴 사람 ${packedCount}명, ${
                            expanded ? '접기' : '펼치기'
                          }`}
                          accessibilityState={{ expanded }}>
                          <Text style={styles.countLabel}>
                            {packedCount}/{trip.members.length}명 {expanded ? '⌃' : '⌄'}
                          </Text>
                        </Pressable>
                      </View>
                      {expanded && (
                        <View style={styles.people}>
                          {trip.members.map((member) => {
                            const packed = isPacked(item, member.userId);
                            return (
                              <View
                                key={member.userId}
                                style={[styles.person, packed && { backgroundColor: theme.tint }]}>
                                <Text style={[styles.personLabel, packed && styles.personOn]}>
                                  {packed ? '✓ ' : ''}
                                  {member.nickname}
                                </Text>
                              </View>
                            );
                          })}
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            </View>
          )}

          {one.length > 0 && (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, styles.sectionAlone]} accessibilityRole="header">
                한 명이 챙기기
              </Text>
              <View style={styles.card}>
                {one.map((item, index) => {
                  const isMine = item.assigneeId === me.userId;
                  return (
                    <View key={item.id} style={[styles.row, index > 0 && styles.rowLine]}>
                      <Check
                        checked={isItemDone(item)}
                        onPress={isMine ? () => onToggle(item) : undefined}
                        label={`${item.name}, ${nameOf(item.assigneeId)}`}
                      />
                      {nameLink(
                        item,
                        <Text style={styles.name} numberOfLines={2}>
                          {item.name}
                        </Text>,
                      )}
                      <Text style={[styles.assignee, isMine && { color: theme.accentText }]}>
                        {isMine ? '나' : nameOf(item.assigneeId)}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>
          )}

          {me.canEdit && (
            <Link href={{ pathname: '/trips/[id]/packing-item', params: { id: trip.id } }} asChild>
              <Pressable
                style={styles.add}
                accessibilityRole="button"
                accessibilityLabel="같이 볼 것 추가">
                <Text style={[styles.addLabel, { color: theme.accentText }]}>+ 같이 볼 것 추가</Text>
              </Pressable>
            </Link>
          )}
        </>
      )}

      {list === 'private' && (
        <>
          <Text style={styles.note}>이 목록은 나만 봐요. 메이트에게는 안 보여요.</Text>

          {mine.length > 0 && (
            <View style={styles.card}>
              {mine.map((item, index) => (
                <View key={item.id} style={[styles.row, index > 0 && styles.rowLine]}>
                  <Check
                    checked={isPacked(item, me.userId)}
                    onPress={() => onToggle(item)}
                    label={item.name}
                  />
                  <View style={styles.namePress}>
                    <Text style={styles.name} numberOfLines={2}>
                      {item.name}
                    </Text>
                  </View>
                  <Pressable
                    style={styles.remove}
                    onPress={() => onDelete(item)}
                    accessibilityRole="button"
                    accessibilityLabel={`${item.name} 지우기`}>
                    <Text style={styles.removeLabel}>×</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          )}

          <View style={styles.addRow}>
            <TextInput
              style={styles.input}
              value={draft}
              onChangeText={setDraft}
              placeholder="나만 볼 것 추가"
              placeholderTextColor="#8A94A3"
              maxLength={40}
              returnKeyType="done"
              onSubmitEditing={addPrivate}
              accessibilityLabel="나만 볼 것 추가"
            />
            <Pressable
              style={[
                styles.addButton,
                { backgroundColor: theme.accent },
                (!draft.trim() || adding) && styles.off,
              ]}
              onPress={addPrivate}
              disabled={!draft.trim() || adding}
              accessibilityRole="button"
              accessibilityLabel="추가">
              <Text style={[styles.addButtonLabel, { color: theme.onAccent }]}>추가</Text>
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  summary: { borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14 },
  summaryText: { fontSize: 14, fontWeight: '700', color: base.ink },
  summarySub: { fontWeight: '400', color: base.sub },
  card: { backgroundColor: base.card, borderRadius: 20, paddingLeft: 4, paddingRight: 8 },
  emptyTitle: { paddingTop: 14, paddingHorizontal: 12, fontSize: 15, fontWeight: '700', color: base.ink },
  emptyText: { paddingBottom: 14, paddingHorizontal: 12, fontSize: 13, color: base.sub },
  section: { gap: 6 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 4,
    paddingRight: 8,
    minHeight: 24,
  },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: base.ink },
  sectionAlone: { paddingLeft: 4 },
  sectionHint: { fontSize: 12, color: base.sub },
  columns: { flexDirection: 'row' },
  columnHead: { width: 44, textAlign: 'center', fontSize: 12, fontWeight: '700', color: base.sub },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 52 },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: base.line },
  namePress: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    justifyContent: 'center',
    paddingLeft: 8,
    paddingVertical: 6,
  },
  name: { fontSize: 15, color: base.ink },
  assignee: { paddingHorizontal: 8, fontSize: 13, color: base.sub },
  count: { minHeight: 44, paddingHorizontal: 8, justifyContent: 'center' },
  countLabel: { fontSize: 13, color: base.sub },
  people: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingLeft: 12, paddingBottom: 10 },
  person: { paddingVertical: 4, paddingHorizontal: 10, borderRadius: 12, backgroundColor: base.chip },
  personLabel: { fontSize: 12, color: base.sub },
  personOn: { color: base.ink, fontWeight: '700' },
  add: {
    minHeight: 52,
    borderRadius: 20,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: base.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addLabel: { fontSize: 15, fontWeight: '700' },
  note: { fontSize: 13, color: base.sub },
  remove: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  removeLabel: { fontSize: 20, color: base.sub },
  addRow: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    height: 48,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: base.border,
    borderRadius: 12,
    backgroundColor: base.card,
    fontSize: 15,
    color: base.ink,
  },
  addButton: { height: 48, paddingHorizontal: 16, borderRadius: 12, justifyContent: 'center' },
  addButtonLabel: { fontSize: 14, fontWeight: '700' },
  off: { opacity: 0.45 },
});
