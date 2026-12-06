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

import { Chip } from '@/components/controls';
import { ErrorBox, Field, Label, PrimaryButton } from '@/components/form';
import { amountText, currencies, currencyOf, formatMoney, parseAmount } from '@/lib/money';
import { updateTripMoney, type Trip } from '@/lib/trips';
import { refreshTrips, useTrip } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

/** 통화와 하루 예산. 환율과 원화 표시는 뒤에 붙인다. */
export default function MoneySettingsScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { theme } = useAppTheme();
  const { trip, me, loaded: tripLoaded } = useTrip(params.id);

  const center = (message: string | null) => (
    <View style={[styles.center, { backgroundColor: theme.background }]}>
      <Stack.Screen options={{ title: '통화와 하루 예산' }} />
      {message ? (
        <Text style={styles.missing}>{message}</Text>
      ) : (
        <ActivityIndicator color={theme.accentText} />
      )}
    </View>
  );

  if (!trip || !me) return center(tripLoaded ? '여행을 찾지 못했어요' : null);
  if (!me.canEdit) return center('보기만 할 수 있는 여행이라 바꿀 수 없어요');

  return (
    <>
      <Stack.Screen options={{ title: '통화와 하루 예산' }} />
      <SettingsForm trip={trip} onDone={() => router.back()} />
    </>
  );
}

function SettingsForm({ trip, onDone }: { trip: Trip; onDone: () => void }) {
  const listed = currencies.some((c) => c.code === trip.currency);
  const [code, setCode] = useState(trip.currency);
  const [custom, setCustom] = useState(!listed);
  const [daily, setDaily] = useState(amountText(trip.dailyBudget));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cleanCode = code.trim().toUpperCase();
  const validCode = /^[A-Z]{3}$/.test(cleanCode);
  const dailyValue = daily.trim() === '' ? null : parseAmount(daily);

  const save = async () => {
    if (!validCode) return setError('통화 코드는 영문 3글자로 적어 주세요. 예: AUD');
    if (daily.trim() !== '' && dailyValue === null) return setError('하루 예산은 숫자로 적어 주세요.');
    setError(null);
    setBusy(true);
    try {
      await updateTripMoney(trip.id, { currency: cleanCode, dailyBudget: dailyValue });
      onDone();
      await refreshTrips();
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
        <View style={styles.group}>
          <Label>돈을 적을 통화</Label>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {currencies.map((currency) => (
              <Chip
                key={currency.code}
                label={`${currency.name} ${currency.code}`}
                selected={!custom && code === currency.code}
                onPress={() => {
                  setCustom(false);
                  setCode(currency.code);
                }}
              />
            ))}
            <Chip
              label="다른 통화"
              selected={custom}
              onPress={() => {
                setCustom(true);
                if (currencies.some((c) => c.code === code)) setCode('');
              }}
            />
          </View>
          {custom && (
            <Field
              label="통화 코드 · 영문 3글자"
              value={code}
              onChangeText={setCode}
              placeholder="AUD"
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={3}
            />
          )}
          <Text style={styles.sub}>
            여행지에서 쓰는 돈으로 적어요. 통화를 바꿔도 이미 적은 숫자는 그대로예요.
          </Text>
        </View>

        <View style={styles.group}>
          <Field
            label="하루 예산"
            value={daily}
            onChangeText={setDaily}
            placeholder="안 정해도 돼요"
            keyboardType="decimal-pad"
            maxLength={15}
          />
          <Text style={styles.sub}>
            {dailyValue !== null && validCode
              ? `하루에 ${formatMoney(dailyValue, cleanCode)}. 넘긴 날은 지출 목록에 표시돼요.`
              : `정해 두면 날짜마다 얼마나 썼는지 견줘 볼 수 있어요.${validCode ? ` 단위는 ${currencyOf(cleanCode).name}.` : ''}`}
          </Text>
        </View>

        <ErrorBox message={error} />
        <PrimaryButton label="저장" onPress={save} busy={busy} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  missing: { fontSize: 15, color: base.sub, textAlign: 'center' },
  screen: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32, gap: 20 },
  group: { gap: 8 },
  sub: { fontSize: 12, color: base.sub },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
