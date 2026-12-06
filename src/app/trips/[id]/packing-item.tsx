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
import { confirm } from '@/lib/dialogs';
import {
  addPackingItem,
  deletePackingItem,
  updatePackingItem,
  type PackingItem,
} from '@/lib/prep';
import { prepChanged, usePrep } from '@/lib/use-prep';
import { useTrip } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

const kinds = [
  { key: 'each', title: '모두 각자', detail: '사람마다 체크칸 하나씩' },
  { key: 'one', title: '한 명이', detail: '맡을 사람을 골라요' },
] as const;

/** 같이 볼 짐 추가와 고치기(시안 22). 나만 보는 짐은 목록에서 바로 넣는다. */
export default function PackingItemScreen() {
  const params = useLocalSearchParams<{ id: string; item?: string }>();
  const router = useRouter();
  const { theme } = useAppTheme();
  const { trip, me, loaded: tripLoaded } = useTrip(params.id);
  const prep = usePrep(params.id);
  const editing = params.item ? prep.items.find((i) => i.id === params.item) : undefined;
  const waitingForItem = !!params.item && !editing && !prep.loaded;

  if (!trip || !me || waitingForItem) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        {tripLoaded && !waitingForItem ? (
          <TripMissing />
        ) : (
          <ActivityIndicator color={theme.accentText} />
        )}
      </View>
    );
  }

  if (params.item && !editing) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Text style={styles.missing}>지워진 짐이에요</Text>
      </View>
    );
  }

  return (
    <>
      <Stack.Screen options={{ title: editing ? '짐 고치기' : '같이 볼 짐 추가' }} />
      <ItemForm
        key={editing?.id ?? 'new'}
        tripId={trip.id}
        members={trip.members}
        myId={me.userId}
        initial={editing}
        onDone={() => router.back()}
      />
    </>
  );
}

type FormProps = {
  tripId: string;
  members: { userId: string; nickname: string }[];
  myId: string;
  initial?: PackingItem;
  onDone: () => void;
};

function ItemForm({ tripId, members, myId, initial, onDone }: FormProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [kind, setKind] = useState<'each' | 'one'>(initial?.kind === 'one' ? 'one' : 'each');
  const [assigneeId, setAssigneeId] = useState<string>(initial?.assigneeId ?? myId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const assignee = members.find((m) => m.userId === assigneeId);

  const save = async () => {
    if (!name.trim()) return setError('무엇을 챙길지 적어 주세요.');
    if (kind === 'one' && !assignee) return setError('맡을 사람을 골라 주세요.');
    setError(null);
    setBusy(true);
    try {
      if (initial) {
        await updatePackingItem(initial.id, {
          name,
          assigneeId: initial.kind === 'one' ? assigneeId : null,
        });
      } else {
        await addPackingItem(tripId, { name, kind, assigneeId });
      }
      await prepChanged(tripId);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : '저장하지 못했어요. 다시 해 주세요.');
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!initial) return;
    const ok = await confirm(
      '짐을 지울까요?',
      `"${initial.name}" 항목이 모든 메이트의 목록에서 사라져요.`,
      '지우기',
    );
    if (!ok) return;
    setBusy(true);
    try {
      await deletePackingItem(initial.id);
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
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.intro}>같이 보는 목록에 올라가요 · 메이트 모두에게 보여요</Text>

        <Field
          label="무엇을"
          value={name}
          onChangeText={setName}
          placeholder="수영복"
          maxLength={40}
          autoFocus={!initial}
        />

        <View style={styles.group}>
          <Label>누가 챙기나요</Label>
          {initial ? (
            <Text style={styles.fixed}>
              {initial.kind === 'one' ? '한 명이 챙기기' : '모두 각자 챙기기'} · 만든 뒤에는 못 바꿔요
            </Text>
          ) : (
            <View style={styles.kinds} accessibilityRole="radiogroup">
              {kinds.map((option) => {
                const picked = option.key === kind;
                return (
                  <Pressable
                    key={option.key}
                    style={[styles.kind, picked && styles.kindPicked]}
                    onPress={() => setKind(option.key)}
                    accessibilityRole="radio"
                    accessibilityLabel={`${option.title}, ${option.detail}`}
                    accessibilityState={{ checked: picked }}>
                    <Text style={styles.kindTitle}>{option.title}</Text>
                    <Text style={styles.kindDetail}>{option.detail}</Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>

        {kind === 'one' && (
          <View style={styles.group}>
            <Label>맡을 사람</Label>
            <View style={styles.chips} accessibilityRole="radiogroup">
              {members.map((member) => (
                <Chip
                  key={member.userId}
                  label={member.nickname}
                  selected={assigneeId === member.userId}
                  onPress={() => setAssigneeId(member.userId)}
                />
              ))}
            </View>
          </View>
        )}

        <Text style={styles.preview}>
          {kind === 'each'
            ? `메이트 ${members.length}명에게 체크칸이 하나씩 생겨요`
            : `${assignee?.nickname ?? '맡을 사람'}만 체크할 수 있어요`}
        </Text>

        <ErrorBox message={error} />
        <PrimaryButton label={initial ? '저장' : '추가'} onPress={save} busy={busy} />

        {initial && (
          <Pressable
            style={[styles.delete, busy && styles.off]}
            onPress={remove}
            disabled={busy}
            accessibilityRole="button">
            <Text style={styles.deleteLabel}>짐 지우기</Text>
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
  intro: { fontSize: 13, color: base.sub },
  group: { gap: 8 },
  fixed: { fontSize: 14, color: base.ink },
  kinds: { flexDirection: 'row', gap: 8 },
  kind: {
    flex: 1,
    minHeight: 60,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: base.border,
    borderRadius: 12,
    backgroundColor: base.card,
    justifyContent: 'center',
  },
  kindPicked: { borderWidth: 2, borderColor: base.ink, paddingVertical: 7, paddingHorizontal: 11 },
  kindTitle: { fontSize: 14, fontWeight: '700', color: base.ink },
  kindDetail: { fontSize: 12, color: base.sub },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  preview: { fontSize: 13, color: base.sub },
  delete: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  deleteLabel: { fontSize: 14, fontWeight: '700', color: base.danger },
  off: { opacity: 0.45 },
});
