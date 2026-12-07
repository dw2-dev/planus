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
  TextInput,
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
  setFundContributions,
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
        puts={editing ? money.contributions.filter((c) => c.fundId === editing.id) : []}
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
  /** 이 공금에 누가 얼마 넣었는지(적어 둔 것) */
  puts: { userId: string; amount: number }[];
  /** 이 돈에서 나간 금액과 지출 수 */
  spent: number;
  usedIn: number;
  onDone: () => void;
};

function FundForm({ trip, me, initial, puts, spent, usedIn, onDone }: FormProps) {
  const { theme } = useAppTheme();
  const code = trip.currency;
  const currency = currencyOf(code);
  // 보기만인 메이트는 내 돈만 적을 수 있다.
  const [isMine, setIsMine] = useState(
    initial ? initial.ownerId !== null : !me.canEdit || trip.moneyMode === 'split',
  );
  const [kind, setKind] = useState<FundKind>(initial?.kind ?? 'cash');
  const [label, setLabel] = useState(initial?.label ?? '');
  const [amount, setAmount] = useState(amountText(initial?.amount ?? null));
  // 공금에 누가 얼마 넣었는지(선택). 메이트마다 금액을 글자로 들고 있는다.
  const [putText, setPutText] = useState<Record<string, string>>(() =>
    Object.fromEntries(puts.map((p) => [p.userId, amountText(p.amount)])),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const value = parseAmount(amount);
  // 넣은 돈은 메이트가 둘 이상인 공금에서만 적는다.
  const canSplit = !isMine && trip.members.length > 1;
  const putRows = trip.members.map((member) => {
    const text = (putText[member.userId] ?? '').trim();
    return { member, text, amount: text ? parseAmount(text) : 0 };
  });
  const putBad = canSplit && putRows.some((row) => row.amount === null);
  const putSum = putRows.reduce((sum, row) => sum + (row.amount ?? 0), 0);
  const hadPuts = puts.length > 0;

  /** 금액을 사람 수로 똑같이 나눠 채운다. 나머지는 첫 사람에게 붙인다. */
  const splitEvenly = () => {
    if (value === null) return setError('먼저 얼마인지 숫자로 적어 주세요.');
    setError(null);
    const unit = 10 ** currency.decimals;
    const each = Math.floor((value * unit) / trip.members.length) / unit;
    const rest = Math.round((value - each * trip.members.length) * unit) / unit;
    setPutText(
      Object.fromEntries(
        trip.members.map((member, index) => [
          member.userId,
          amountText(index === 0 ? each + rest : each),
        ]),
      ),
    );
  };

  const save = async () => {
    if (value === null) return setError('얼마인지 숫자로 적어 주세요.');
    if (putBad) return setError('넣은 돈은 숫자로 적어 주세요.');
    setError(null);
    setBusy(true);
    try {
      // 이름을 안 적으면 "현금", "카드"로 둔다.
      const input = { kind, label: label.trim() || fundKindLabel(kind), amount: value };
      let fundId = initial?.id;
      if (fundId) await updateFund(fundId, input);
      else fundId = await addFund(trip.id, input, isMine ? me.userId : null);
      // 넣은 돈: 적은 것이 있거나, 전에 적어 둔 것을 지웠을 때만 서버에 보낸다.
      if (canSplit && (putSum > 0 || hadPuts)) {
        await setFundContributions(
          { id: fundId, tripId: trip.id },
          putRows.map((row) => ({ userId: row.member.userId, amount: row.amount ?? 0 })),
        );
      }
      onDone();
      await moneyChanged(trip.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : '저장하지 못했어요. 다시 해 주세요.');
      setBusy(false);
      // 가진 돈만 먼저 저장됐을 수 있으니 목록을 새로 읽어 둔다.
      moneyChanged(trip.id);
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

        {canSplit && (
          <View style={styles.group}>
            <View style={styles.putHead}>
              <Label>누가 얼마 넣었나요 (선택)</Label>
              <Pressable
                style={styles.putEven}
                onPress={splitEvenly}
                accessibilityRole="button"
                accessibilityLabel="똑같이 나눠 채우기">
                <Text style={[styles.putEvenLabel, { color: theme.accentText }]}>
                  똑같이 나누기
                </Text>
              </Pressable>
            </View>
            {putRows.map((row) => (
              <View key={row.member.userId} style={styles.putRow}>
                <Text style={styles.putName} numberOfLines={1}>
                  {row.member.nickname}
                  {row.member.userId === me.userId ? ' (나)' : ''}
                </Text>
                <TextInput
                  style={[styles.putInput, row.amount === null && { borderColor: base.danger }]}
                  value={putText[row.member.userId] ?? ''}
                  onChangeText={(text) =>
                    setPutText((before) => ({ ...before, [row.member.userId]: text }))
                  }
                  placeholder="0"
                  placeholderTextColor="#8A94A3"
                  keyboardType="decimal-pad"
                  maxLength={15}
                  accessibilityLabel={`${row.member.nickname} 님이 넣은 돈`}
                />
              </View>
            ))}
            <Text
              style={[
                styles.sub,
                putSum > 0 && value !== null && putSum !== value && { color: base.warning },
              ]}>
              {putSum > 0
                ? value !== null && putSum !== value
                  ? `넣은 돈을 더하면 ${formatMoney(putSum, code)}라서 위의 금액과 달라요. 그대로 저장할 수 있어요.`
                  : `넣은 돈을 더하면 ${formatMoney(putSum, code)}예요.`
                : '비워 두면 모두 똑같이 낸 것으로 봐요. 적어 두면 정산에서 누가 더 냈는지 알려 줘요.'}
            </Text>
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
  putHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  putEven: { minHeight: 44, justifyContent: 'center' },
  putEvenLabel: { fontSize: 13, fontWeight: '500' },
  putRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  putName: { flex: 1, minWidth: 0, fontSize: 15, color: base.ink },
  putInput: {
    width: 140,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: base.border,
    backgroundColor: base.card,
    fontSize: 16,
    color: base.ink,
    textAlign: 'right',
  },
  delete: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  deleteLabel: { fontSize: 14, fontWeight: '700', color: base.danger },
  off: { opacity: 0.45 },
});
