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
import { DayField } from '@/components/day-field';
import { ErrorBox, Field, Label, PrimaryButton } from '@/components/form';
import { todayKey, type DateKey } from '@/lib/dates';
import { confirm } from '@/lib/dialogs';
import {
  amountText,
  currencyOf,
  deleteExpense,
  expenseCategories,
  formatMoney,
  parseAmount,
  roundTo,
  saveExpense,
  type Expense,
  type ExpenseCategory,
  type Fund,
} from '@/lib/money';
import { sendOrQueue } from '@/lib/outbox';
import { approxKrw, useKrwRate } from '@/lib/rates';
import type { Member, Trip } from '@/lib/trips';
import { moneyChanged, useMoney } from '@/lib/use-money';
import { useTrip } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

/** 지출 입력과 고치기(시안 28, 47). 무엇으로 냈는지와 누구 것인지를 같이 적는다. */
export default function ExpenseScreen() {
  const params = useLocalSearchParams<{ id: string; expense?: string }>();
  const router = useRouter();
  const { theme } = useAppTheme();
  const { trip, me, loaded: tripLoaded } = useTrip(params.id);
  const money = useMoney(params.id);
  const editing = params.expense ? money.expenses.find((e) => e.id === params.expense) : undefined;
  // 무엇으로 냈는지 고르려면 가진 돈 목록이 있어야 해서, 새로 넣을 때도 한 번은 기다린다.
  const waiting = !money.loaded && money.status !== 'error';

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
  if (!me.canEdit) return center('보기만 할 수 있는 여행이라 지출을 바꿀 수 없어요');
  if (params.expense && !editing) return center('지워진 지출이에요');

  return (
    <>
      <Stack.Screen options={{ title: editing ? '지출 고치기' : '지출 입력' }} />
      <ExpenseForm
        key={editing?.id ?? 'new'}
        trip={trip}
        me={me}
        funds={money.funds}
        initial={editing}
        onDone={() => router.back()}
      />
    </>
  );
}

/** 무엇으로 냈는지 고르는 한 칸 */
type Source = { key: string; label: string; fundId: string | null; payerId: string | null };

function sourceKey(fundId: string | null, payerId: string | null): string {
  if (fundId) return `f:${fundId}`;
  return payerId ? `p:${payerId}` : 'pool';
}

/** 여행 날짜 안이면 오늘, 여행이 끝났으면 마지막 날, 그 밖에는 오늘 */
function defaultDate(trip: Trip): DateKey {
  const today = todayKey();
  if (trip.endDate && today > trip.endDate) return trip.endDate;
  return today;
}

type FormProps = {
  trip: Trip;
  me: Member;
  funds: Fund[];
  initial?: Expense;
  onDone: () => void;
};

function ExpenseForm({ trip, me, funds, initial, onDone }: FormProps) {
  const code = trip.currency;
  const currency = currencyOf(code);
  const members = trip.members;

  // 공금이 먼저, 그다음 내 돈, 마지막에 다른 메이트가 낸 경우
  const sources: Source[] = [];
  const shared = funds.filter((f) => f.ownerId === null);
  const mine = funds.filter((f) => f.ownerId === me.userId);
  for (const fund of shared) {
    sources.push({
      key: `f:${fund.id}`,
      label: `공금 ${fund.label}`,
      fundId: fund.id,
      payerId: null,
    });
  }
  if (shared.length === 0 && trip.moneyMode === 'pool') {
    sources.push({ key: 'pool', label: '공금', fundId: null, payerId: null });
  }
  for (const fund of mine) {
    sources.push({
      key: `f:${fund.id}`,
      label: `내 ${fund.label}`,
      fundId: fund.id,
      payerId: me.userId,
    });
  }
  if (mine.length === 0) {
    sources.push({ key: `p:${me.userId}`, label: '내 돈', fundId: null, payerId: me.userId });
  }
  for (const member of members) {
    if (member.userId === me.userId) continue;
    sources.push({
      key: `p:${member.userId}`,
      label: `${member.nickname} 돈`,
      fundId: null,
      payerId: member.userId,
    });
  }
  // 고치는 지출이 위에 없는 것으로 낸 것이면(다른 메이트의 "내 돈"처럼) 그대로 둘 수 있게 끼워 넣는다.
  if (initial) {
    const key = sourceKey(initial.fundId, initial.payerId);
    if (!sources.some((s) => s.key === key)) {
      const payer = members.find((m) => m.userId === initial.payerId);
      sources.push({
        key,
        label: initial.payerId
          ? `${payer?.nickname ?? '나간 메이트'} 돈(원래대로)`
          : '공금(원래대로)',
        fundId: initial.fundId,
        payerId: initial.payerId,
      });
    }
  }

  const firstSource =
    (trip.moneyMode === 'split' ? sources.find((s) => s.payerId === me.userId) : undefined) ??
    sources[0];

  const [amount, setAmount] = useState(amountText(initial?.amount ?? null));
  const [title, setTitle] = useState(initial?.title ?? '');
  const [category, setCategory] = useState<ExpenseCategory>(initial?.category ?? 'food');
  const [source, setSource] = useState(
    initial ? sourceKey(initial.fundId, initial.payerId) : firstSource.key,
  );
  const [sharers, setSharers] = useState<string[]>(() => {
    const all = members.map((m) => m.userId);
    // 나간 메이트는 뺀다(서버가 메이트만 받는다).
    return initial ? initial.sharers.filter((id) => all.includes(id)) : all;
  });
  const [spentOn, setSpentOn] = useState<DateKey>(initial?.spentOn ?? defaultDate(trip));
  const [memo, setMemo] = useState(initial?.memo ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const value = parseAmount(amount);
  const rate = useKrwRate(code);
  const each =
    value !== null && sharers.length > 0
      ? roundTo(value / sharers.length, currency.decimals)
      : null;
  const everyone = sharers.length === members.length;

  const toggleSharer = (userId: string) =>
    setSharers((list) =>
      list.includes(userId) ? list.filter((id) => id !== userId) : [...list, userId],
    );

  let shareLine: string;
  if (sharers.length === 0) shareLine = '누구 것인지 한 명 이상 골라 주세요';
  else if (each === null)
    shareLine = everyone ? '모두 똑같이 나눠요' : `${sharers.length}명이 똑같이 나눠요`;
  else if (sharers.length === 1) shareLine = `한 사람이 ${formatMoney(each, code)} 전부`;
  else shareLine = `${sharers.length}명이 한 사람에 ${formatMoney(each, code)}`;

  const save = async () => {
    if (value === null || value <= 0) return setError('얼마를 썼는지 숫자로 적어 주세요.');
    if (!title.trim()) return setError('어디서 썼는지 적어 주세요.');
    if (sharers.length === 0) return setError('누구 것인지 한 명 이상 골라 주세요.');
    const chosen = sources.find((s) => s.key === source) ?? firstSource;
    setError(null);
    setBusy(true);
    try {
      const input = {
        amount: value,
        title,
        category,
        fundId: chosen.fundId,
        payerId: chosen.payerId,
        spentOn,
        memo,
        sharers,
      };
      // 새 지출은 인터넷이 안 되면 폰에 적어 뒀다가 연결되면 올린다. 고치기는 연결돼 있을 때만.
      if (initial) await saveExpense(trip.id, initial.id, input);
      else {
        await sendOrQueue({
          kind: 'expense',
          tripId: trip.id,
          input,
          createdAt: new Date().toISOString(),
        });
      }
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
      '지출을 지울까요?',
      `"${initial.title}" ${formatMoney(initial.amount, code)} 지출과 이 항목의 정산 체크가 모든 메이트에게서 사라져요.`,
      '지우기',
    );
    if (!ok) return;
    setBusy(true);
    try {
      await deleteExpense(initial.id);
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
          label={`얼마 · ${currency.name}(${code})`}
          value={amount}
          onChangeText={setAmount}
          placeholder="6400"
          keyboardType="decimal-pad"
          maxLength={15}
          autoFocus={!initial}
          style={styles.amount}
        />
        {rate && value !== null && value > 0 && (
          <Text style={styles.krw}>{approxKrw(value, rate)}</Text>
        )}

        <Field
          label="어디서"
          value={title}
          onChangeText={setTitle}
          placeholder="스시 긴노하나"
          maxLength={60}
        />

        <View style={styles.group}>
          <Label>분류</Label>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {expenseCategories.map((option) => (
              <Chip
                key={option.key}
                label={option.label}
                selected={category === option.key}
                onPress={() => setCategory(option.key)}
              />
            ))}
          </View>
        </View>

        <View style={styles.group}>
          <Label>무엇으로 냈나요</Label>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {sources.map((option) => (
              <Chip
                key={option.key}
                label={option.label}
                selected={source === option.key}
                onPress={() => setSource(option.key)}
              />
            ))}
          </View>
          <Text style={styles.sub}>
            누가 자기 돈으로 냈으면, 같이 쓴 사람들이 그 사람에게 줄 돈이 정산에 생겨요.
          </Text>
        </View>

        {members.length > 1 && (
          <View style={styles.group}>
            <Label>누구 것</Label>
            <View style={styles.chips}>
              <Chip
                multi
                label="모두"
                selected={everyone}
                onPress={() => setSharers(everyone ? [] : members.map((m) => m.userId))}
              />
              {members.map((member) => (
                <Chip
                  key={member.userId}
                  multi
                  label={member.userId === me.userId ? `${member.nickname}(나)` : member.nickname}
                  selected={sharers.includes(member.userId)}
                  onPress={() => toggleSharer(member.userId)}
                />
              ))}
            </View>
            <Text style={[styles.sub, sharers.length === 0 && { color: base.danger }]}>
              {shareLine}
            </Text>
          </View>
        )}

        <DayField label="언제" value={spentOn} onChange={setSpentOn} trip={trip} />

        <Field
          label="메모"
          value={memo}
          onChangeText={setMemo}
          placeholder="안 적어도 돼요"
          maxLength={200}
        />

        <ErrorBox message={error} />
        <PrimaryButton label={initial ? '저장' : '입력'} onPress={save} busy={busy} />

        {initial && (
          <Pressable
            style={[styles.delete, busy && styles.off]}
            onPress={remove}
            disabled={busy}
            accessibilityRole="button">
            <Text style={styles.deleteLabel}>지출 지우기</Text>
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
  amount: { height: 56, fontSize: 22, fontWeight: '700' },
  krw: { fontSize: 13, color: base.sub, marginTop: -6 },
  group: { gap: 8 },
  sub: { fontSize: 12, color: base.sub },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  delete: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  deleteLabel: { fontSize: 14, fontWeight: '700', color: base.danger },
  off: { opacity: 0.45 },
});
