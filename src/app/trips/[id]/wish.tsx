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
  addWish,
  amountText,
  currencyOf,
  deleteWish,
  parseAmount,
  updateWish,
  type WishItem,
} from '@/lib/money';
import type { Member, Trip } from '@/lib/trips';
import { moneyChanged, useMoney } from '@/lib/use-money';
import { useTrip } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

/** 사고 싶은 것 추가와 고치기(시안 14). 가격은 몰라도 적어 둘 수 있다. */
export default function WishScreen() {
  const params = useLocalSearchParams<{ id: string; wish?: string }>();
  const router = useRouter();
  const { theme } = useAppTheme();
  const { trip, me, loaded: tripLoaded } = useTrip(params.id);
  const money = useMoney(params.id);
  const editing = params.wish ? money.wishes.find((w) => w.id === params.wish) : undefined;
  const waiting = !!params.wish && !editing && !money.loaded && money.status !== 'error';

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
  if (!me.canEdit) return center('보기만 할 수 있는 여행이라 목록을 바꿀 수 없어요');
  if (params.wish && !editing) return center('지워진 항목이에요');

  return (
    <>
      <Stack.Screen options={{ title: editing ? '사고 싶은 것 고치기' : '사고 싶은 것 추가' }} />
      <WishForm
        key={editing?.id ?? 'new'}
        trip={trip}
        me={me}
        initial={editing}
        onDone={() => router.back()}
      />
    </>
  );
}

type FormProps = { trip: Trip; me: Member; initial?: WishItem; onDone: () => void };

function WishForm({ trip, me, initial, onDone }: FormProps) {
  const code = trip.currency;
  const currency = currencyOf(code);
  const members = trip.members;

  const [name, setName] = useState(initial?.name ?? '');
  const [price, setPrice] = useState(amountText(initial?.price ?? null));
  const [note, setNote] = useState(initial?.note ?? '');
  const [ownerId, setOwnerId] = useState<string | null>(() => {
    if (initial) return members.some((m) => m.userId === initial.ownerId) ? initial.ownerId : null;
    // 혼자 가는 여행이면 물어볼 것이 없다.
    return members.length > 1 ? me.userId : null;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!name.trim()) return setError('무엇을 사고 싶은지 적어 주세요.');
    const value = price.trim() === '' ? null : parseAmount(price);
    if (price.trim() !== '' && value === null) return setError('가격은 숫자로 적어 주세요.');
    setError(null);
    setBusy(true);
    try {
      const input = { name, price: value, note, ownerId };
      if (initial) await updateWish(initial.id, input);
      else await addWish(trip.id, input);
      onDone();
      await moneyChanged(trip.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : '저장하지 못했어요. 다시 해 주세요.');
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!initial) return;
    const ok = await confirm(
      '목록에서 지울까요?',
      `"${initial.name}" 항목이 모든 메이트의 목록에서 사라져요.`,
      '지우기',
    );
    if (!ok) return;
    setBusy(true);
    try {
      await deleteWish(initial.id);
      onDone();
      await moneyChanged(trip.id);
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
          label="무엇을"
          value={name}
          onChangeText={setName}
          placeholder="동전 파스"
          maxLength={40}
          autoFocus={!initial}
        />

        <Field
          label={`예상 가격 · ${currency.name}(${code})`}
          value={price}
          onChangeText={setPrice}
          placeholder="몰라도 돼요"
          keyboardType="decimal-pad"
          maxLength={15}
        />

        <Field
          label="어디서 · 메모"
          value={note}
          onChangeText={setNote}
          placeholder="돈키호테"
          maxLength={60}
        />

        {members.length > 1 && (
          <View style={styles.group}>
            <Label>누구 것</Label>
            <View style={styles.chips} accessibilityRole="radiogroup">
              {members.map((member) => (
                <Chip
                  key={member.userId}
                  label={member.userId === me.userId ? `${member.nickname}(나)` : member.nickname}
                  selected={ownerId === member.userId}
                  onPress={() => setOwnerId(member.userId)}
                />
              ))}
              <Chip label="같이" selected={ownerId === null} onPress={() => setOwnerId(null)} />
            </View>
          </View>
        )}

        <ErrorBox message={error} />
        <PrimaryButton label={initial ? '저장' : '추가'} onPress={save} busy={busy} />

        {initial && (
          <Pressable
            style={[styles.delete, busy && styles.off]}
            onPress={remove}
            disabled={busy}
            accessibilityRole="button">
            <Text style={styles.deleteLabel}>목록에서 지우기</Text>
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  delete: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  deleteLabel: { fontSize: 14, fontWeight: '700', color: base.danger },
  off: { opacity: 0.45 },
});
