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
  addFund,
  amountText,
  currencyOf,
  deleteFund,
  formatMoney,
  fundKindLabel,
  fundSpent,
  parseAmount,
  updateFund,
  type Fund,
  type FundKind,
} from '@/lib/money';
import type { Member, Trip } from '@/lib/trips';
import { moneyChanged, useMoney } from '@/lib/use-money';
import { useTrip } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

/** 가진 돈 추가와 고치기(시안 12). 공금은 메이트 모두가 보고, 내 돈은 나만 본다. */
export default function FundScreen() {
  const params = useLocalSearchParams<{ id: string; fund?: string }>();
  const router = useRouter();
  const { theme } = useAppTheme();
  const { trip, me, loaded: tripLoaded } = useTrip(params.id);
  const money = useMoney(params.id);
  const editing = params.fund ? money.funds.find((f) => f.id === params.fund) : undefined;
  const waiting = !!params.fund && !editing && !money.loaded && money.status !== 'error';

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
  if (params.fund && !editing) return center('지워진 돈이에요');
  if (editing && editing.ownerId === null && !me.canEdit) {
    return center('보기만 할 수 있는 여행이라 공금을 바꿀 수 없어요');
  }

  return (
    <>
      <Stack.Screen options={{ title: editing ? '가진 돈 고치기' : '가진 돈 추가' }} />
      <FundForm
        key={editing?.id ?? 'new'}
        trip={trip}
        me={me}
        initial={editing}
        spent={editing ? fundSpent(editing, money.expenses) : 0}
        usedIn={editing ? money.expenses.filter((e) => e.fundId === editing.id).length : 0}
        onDone={() => router.back()}
      />
    </>
  );
}

type FormProps = {
  trip: Trip;
  me: Member;
  initial?: Fund;
  /** 이 돈에서 나간 금액과 지출 수 */
  spent: number;
  usedIn: number;
  onDone: () => void;
};

function FundForm({ trip, me, initial, spent, usedIn, onDone }: FormProps) {
  const code = trip.currency;
  const currency = currencyOf(code);
  // 보기만인 메이트는 내 돈만 적을 수 있다.
  const [isMine, setIsMine] = useState(
    initial ? initial.ownerId !== null : !me.canEdit || trip.moneyMode === 'split',
  );
  const [kind, setKind] = useState<FundKind>(initial?.kind ?? 'cash');
  const [label, setLabel] = useState(initial?.label ?? '');
  const [amount, setAmount] = useState(amountText(initial?.amount ?? null));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const value = parseAmount(amount);

  const save = async () => {
    if (value === null) return setError('얼마인지 숫자로 적어 주세요.');
    setError(null);
    setBusy(true);
    try {
      // 이름을 안 적으면 "현금", "카드"로 둔다.
      const input = { kind, label: label.trim() || fundKindLabel(kind), amount: value };
      if (initial) await updateFund(initial.id, input);
      else await addFund(trip.id, input, isMine ? me.userId : null);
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
      '가진 돈을 지울까요?',
      usedIn > 0
        ? `"${initial.label}"에서 낸 지출 ${usedIn}개는 남고, 어디서 냈는지만 비워져요.`
        : `"${initial.label}" 항목이 목록에서 사라져요.`,
      '지우기',
    );
    if (!ok) return;
    setBusy(true);
    try {
      await deleteFund(initial.id);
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
        <View style={styles.group}>
          <Label>누구 돈</Label>
          {initial ? (
            <Text style={styles.fixed}>
              {initial.ownerId ? '내 돈 · 나만 보여요' : '공금 · 메이트 모두가 봐요'}
            </Text>
          ) : (
            <View style={styles.chips} accessibilityRole="radiogroup">
              {me.canEdit && (
                <Chip label="공금" selected={!isMine} onPress={() => setIsMine(false)} />
              )}
              <Chip label="내 돈" selected={isMine} onPress={() => setIsMine(true)} />
            </View>
          )}
          <Text style={styles.sub}>
            {initial
              ? '공금인지 내 돈인지는 만든 뒤에 바꿀 수 없어요.'
              : isMine
                ? '나만 볼 수 있어요. 다른 메이트에게도, 여행을 만든 사람에게도 안 보여요.'
                : '메이트 모두가 보고, 함께 편집하는 메이트가 고칠 수 있어요.'}
          </Text>
        </View>

        <View style={styles.group}>
          <Label>종류</Label>
          <View style={styles.chips} accessibilityRole="radiogroup">
            <Chip label="현금" selected={kind === 'cash'} onPress={() => setKind('cash')} />
            <Chip label="카드" selected={kind === 'card'} onPress={() => setKind('card')} />
          </View>
        </View>

        <Field
          label="이름"
          value={label}
          onChangeText={setLabel}
          placeholder={kind === 'cash' ? '환전한 현금' : '트래블 카드'}
          maxLength={20}
        />

        <Field
          label={`얼마 · ${currency.name}(${code})`}
          value={amount}
          onChangeText={setAmount}
          placeholder="60000"
          keyboardType="decimal-pad"
          maxLength={15}
          autoFocus={!initial}
        />
        {initial && value !== null && (
          <Text style={styles.sub}>
            여기서 {formatMoney(spent, code)} 썼고, {formatMoney(value - spent, code)} 남아요.
          </Text>
        )}

        <ErrorBox message={error} />
        <PrimaryButton label={initial ? '저장' : '추가'} onPress={save} busy={busy} />

        {initial && (
          <Pressable
            style={[styles.delete, busy && styles.off]}
            onPress={remove}
            disabled={busy}
            accessibilityRole="button">
            <Text style={styles.deleteLabel}>가진 돈 지우기</Text>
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
  fixed: { fontSize: 15, color: base.ink },
  sub: { fontSize: 12, color: base.sub },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  delete: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  deleteLabel: { fontSize: 14, fontWeight: '700', color: base.danger },
  off: { opacity: 0.45 },
});
