import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Chip, Segmented } from '@/components/controls';
import { DayField } from '@/components/day-field';
import { ErrorBox, Field, Label, PrimaryButton } from '@/components/form';
import { todayKey, type DateKey } from '@/lib/dates';
import {
  addSettlement,
  amountText,
  balances,
  currencyOf,
  formatMoney,
  parseAmount,
  type PersonBalance,
} from '@/lib/money';
import type { Member, Trip } from '@/lib/trips';
import { moneyChanged, useMoney } from '@/lib/use-money';
import { useTrip } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

type Direction = 'sent' | 'received';

/** 금액만 따로 적기(시안 29). 항목과 상관없이 주고받은 돈을 적으면 남은 금액에서 빠진다. */
export default function SettleSendScreen() {
  const params = useLocalSearchParams<{ id: string; with?: string }>();
  const router = useRouter();
  const { theme } = useAppTheme();
  const { trip, me, loaded: tripLoaded } = useTrip(params.id);
  const money = useMoney(params.id);
  const waiting = !money.loaded && money.status !== 'error';

  const center = (message: string | null) => (
    <View style={[styles.center, { backgroundColor: theme.background }]}>
      <Stack.Screen options={{ title: '금액만 따로 적기' }} />
      {message ? (
        <Text style={styles.missing}>{message}</Text>
      ) : (
        <ActivityIndicator color={theme.accentText} />
      )}
    </View>
  );

  if (!trip || !me) return center(tripLoaded ? '여행을 찾지 못했어요' : null);
  if (waiting) return center(null);
  if (trip.members.length <= 1) return center('메이트가 들어오면 주고받은 돈을 적을 수 있어요');

  const people = balances(
    money,
    trip.members.map((m) => m.userId),
    me.userId,
    currencyOf(trip.currency).decimals,
  );

  return (
    <>
      <Stack.Screen options={{ title: '금액만 따로 적기' }} />
      <SendForm
        trip={trip}
        me={me}
        people={people}
        initialWith={params.with}
        onDone={() => router.back()}
      />
    </>
  );
}

type FormProps = {
  trip: Trip;
  me: Member;
  people: PersonBalance[];
  initialWith: string | undefined;
  onDone: () => void;
};

function SendForm({ trip, me, people, initialWith, onDone }: FormProps) {
  const code = trip.currency;
  const others = trip.members.filter((m) => m.userId !== me.userId);
  const netWith = (userId: string) => people.find((p) => p.userId === userId)?.net ?? 0;

  const first = others.find((m) => m.userId === initialWith) ?? others[0];
  const firstNet = netWith(first.userId);

  const [other, setOther] = useState(first.userId);
  // 내가 줄 돈이 남아 있으면 "보냈어요", 아니면 "받았어요"부터
  const [direction, setDirection] = useState<Direction>(firstNet < 0 ? 'sent' : 'received');
  const [amount, setAmount] = useState(firstNet === 0 ? '' : amountText(Math.abs(firstNet)));
  const [settledOn, setSettledOn] = useState<DateKey>(todayKey());
  const [memo, setMemo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const name = others.find((m) => m.userId === other)?.nickname ?? '';
  const net = netWith(other);
  const value = parseAmount(amount);

  let before: string;
  if (net > 0) before = `지금 ${name}에게 받을 돈 ${formatMoney(net, code)}`;
  else if (net < 0) before = `지금 ${name}에게 보낼 돈 ${formatMoney(-net, code)}`;
  else before = `지금 ${name}에게 주고받을 돈이 없어요`;

  let after: string | null = null;
  if (value !== null && value > 0) {
    const left = net + (direction === 'sent' ? value : -value);
    const tiny = 0.5 / 10 ** currencyOf(code).decimals;
    if (Math.abs(left) < tiny) after = '저장하면 정산이 끝나요';
    else if (left > 0) after = `저장하면 받을 돈이 ${formatMoney(left, code)} 남아요`;
    else after = `저장하면 보낼 돈이 ${formatMoney(-left, code)} 남아요`;
  }

  const save = async () => {
    if (value === null || value <= 0) return setError('얼마인지 숫자로 적어 주세요.');
    setError(null);
    setBusy(true);
    try {
      await addSettlement(trip.id, {
        fromUser: direction === 'sent' ? me.userId : other,
        toUser: direction === 'sent' ? other : me.userId,
        expenseId: null,
        amount: value,
        memo,
        settledOn,
      });
      onDone();
      await moneyChanged(trip.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : '저장하지 못했어요. 다시 해 주세요.');
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Segmented<Direction>
          options={[
            { key: 'sent', label: '내가 보냈어요' },
            { key: 'received', label: '내가 받았어요' },
          ]}
          value={direction}
          onChange={setDirection}
        />

        {others.length > 1 && (
          <View style={styles.group}>
            <Label>{direction === 'sent' ? '누구에게' : '누구에게서'}</Label>
            <View style={styles.chips} accessibilityRole="radiogroup">
              {others.map((member) => (
                <Chip
                  key={member.userId}
                  label={member.nickname}
                  selected={other === member.userId}
                  onPress={() => setOther(member.userId)}
                />
              ))}
            </View>
          </View>
        )}

        <View style={styles.group}>
          <Field
            label={`얼마 · ${currencyOf(code).name}(${code})`}
            value={amount}
            onChangeText={setAmount}
            placeholder="500"
            keyboardType="decimal-pad"
            maxLength={15}
            style={styles.amount}
          />
          <Text style={styles.sub}>{before}</Text>
          {after && <Text style={styles.after}>{after}</Text>}
        </View>

        <DayField label="언제" value={settledOn} onChange={setSettledOn} trip={trip} />

        <Field
          label="메모"
          value={memo}
          onChangeText={setMemo}
          placeholder="카페에서 현금으로"
          maxLength={100}
        />

        <Text style={styles.sub}>
          {name}에게도 바로 보이고, 내가 적었다는 것과 적은 날이 함께 남아요.
        </Text>

        <ErrorBox message={error} />
        <PrimaryButton label="적어 두기" onPress={save} busy={busy} />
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
  group: { gap: 8 },
  sub: { fontSize: 12, color: base.sub },
  after: { fontSize: 13, fontWeight: '700', color: base.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
