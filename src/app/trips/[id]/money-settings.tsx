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
import { SearchPicker } from '@/components/search-picker';
import { currencyCountries, flagOf, searchCurrencies, tripCountry, withRo } from '@/lib/countries';
import { amountText, currencies, currencyOf, formatMoney, parseAmount } from '@/lib/money';
import { updateTripMoney, type Trip } from '@/lib/trips';
import { tripChanged, useTrip } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

/** 통화와 하루 예산. 통화는 나라나 돈 이름으로 찾아서 고른다. */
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
  const { theme } = useAppTheme();
  const [picking, setPicking] = useState(false);
  const listed = currencies.some((c) => c.code === trip.currency);
  const [code, setCode] = useState(trip.currency);
  const [custom, setCustom] = useState(!listed);
  const [daily, setDaily] = useState(amountText(trip.dailyBudget));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cleanCode = code.trim().toUpperCase();
  const validCode = /^[A-Z]{3}$/.test(cleanCode);
  const dailyValue = daily.trim() === '' ? null : parseAmount(daily);
  // 여행지의 나라가 쓰는 돈과 다르면 바꾸기를 권한다.
  const country = tripCountry(trip);
  const suggest = country && country.currency !== cleanCode ? country : null;

  const save = async () => {
    if (!validCode) return setError('통화 코드는 영문 3글자로 적어 주세요. 예: FJD');
    if (daily.trim() !== '' && dailyValue === null)
      return setError('하루 예산은 숫자로 적어 주세요.');
    setError(null);
    setBusy(true);
    try {
      await updateTripMoney(trip.id, { currency: cleanCode, dailyBudget: dailyValue });
      onDone();
      await tripChanged(trip.id);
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
          {!custom && (
            <Pressable
              style={styles.current}
              onPress={() => setPicking(true)}
              accessibilityRole="button"
              accessibilityLabel={`${currencyOf(cleanCode).name} ${cleanCode}, 통화 바꾸기`}>
              <View style={styles.currentText}>
                <Text
                  style={
                    styles.currentTitle
                  }>{`${currencyOf(cleanCode).name} · ${cleanCode}`}</Text>
                <Text style={styles.sub}>{currencyCountries(cleanCode)}</Text>
              </View>
              <Text style={[styles.change, { color: theme.accentText }]}>바꾸기</Text>
            </Pressable>
          )}
          {suggest && (
            <Pressable
              style={[styles.suggest, { backgroundColor: theme.tint }]}
              onPress={() => {
                setCustom(false);
                setCode(suggest.currency);
              }}
              accessibilityRole="button"
              accessibilityLabel={`${currencyOf(suggest.currency).name} ${suggest.currency} 쓰기`}>
              <Text style={styles.suggestText}>
                {`${flagOf(suggest.code)} 여행지가 ${withRo(suggest.name)} 보여요. `}
                <Text style={[styles.suggestAction, { color: theme.accentText }]}>
                  {`${currencyOf(suggest.currency).name}(${suggest.currency}) 쓰기`}
                </Text>
              </Text>
            </Pressable>
          )}
          <View style={styles.chips}>
            <Chip
              label="목록에 없는 통화"
              selected={custom}
              multi
              onPress={() => {
                if (custom) {
                  setCustom(false);
                  setCode(trip.currency);
                } else {
                  setCustom(true);
                  setCode('');
                }
              }}
            />
          </View>
          {custom && (
            <Field
              label="통화 코드 · 영문 3글자"
              value={code}
              onChangeText={setCode}
              placeholder="FJD"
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

      <SearchPicker
        visible={picking}
        title="돈을 적을 통화"
        placeholder="나라나 돈 이름으로 찾기"
        search={(query) =>
          searchCurrencies(query).map((item) => ({
            key: item.code,
            title: `${item.name} · ${item.code}`,
            detail: currencyCountries(item.code),
          }))
        }
        selected={cleanCode}
        emptyText='목록에 없는 통화예요. 닫고 "목록에 없는 통화"를 눌러 코드로 적어 주세요.'
        onClose={() => setPicking(false)}
        onPick={(picked) => {
          setCode(picked);
          setPicking(false);
        }}
      />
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
  current: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: base.border,
    borderRadius: 12,
    backgroundColor: base.card,
  },
  currentText: { flex: 1, gap: 2 },
  currentTitle: { fontSize: 15, fontWeight: '700', color: base.ink },
  change: { fontSize: 14, fontWeight: '700' },
  suggest: {
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  suggestText: { fontSize: 13, color: base.ink },
  suggestAction: { fontWeight: '700' },
});
