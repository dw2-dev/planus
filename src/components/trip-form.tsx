import { useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { DateRangeField, type DateRange } from '@/components/date-range-field';
import { ErrorBox, Field, Label, PrimaryButton } from '@/components/form';
import { SearchPicker } from '@/components/search-picker';
import {
  countryOf,
  currencyCountries,
  flagOf,
  guessCountry,
  langName,
  searchCountries,
  withRo,
  searchCurrencies,
} from '@/lib/countries';
import { currencyOf } from '@/lib/money-math';
import { nicknameProblem } from '@/lib/nickname';
import type { MoneyMode, TripInput } from '@/lib/trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';
import { defaultTripColor, tripColors } from '@/theme/trip-colors';

export type TripFormValues = TripInput & {
  nickname: string;
  /** 새 여행을 만들 때만 쓴다. 고칠 때의 통화는 "통화와 하루 예산"에서 바꾼다. */
  currency: string;
};

type Props = {
  initial?: Partial<TripFormValues>;
  /** 새 여행을 만들 때만 내 이름을 묻는다 */
  askNickname?: boolean;
  /** 새 여행을 만들 때만 돈을 적을 통화를 같이 정한다 */
  askCurrency?: boolean;
  submitLabel: string;
  hint?: string;
  onSubmit: (values: TripFormValues) => Promise<void>;
  /** 저장 버튼 아래에 더 넣을 것(여행 삭제 같은) */
  children?: ReactNode;
};

const moneyModes: { key: MoneyMode; title: string; detail: string }[] = [
  { key: 'pool', title: '공금 모아서', detail: '같이 모은 돈에서 쓰기' },
  { key: 'split', title: '각자 내고 정산', detail: '끝나고 차액만 보내기' },
];

/** 새 여행(시안 02)과 여행 수정(시안 45)이 함께 쓰는 입력 화면 */
export function TripForm({
  initial,
  askNickname,
  askCurrency,
  submitLabel,
  hint,
  onSubmit,
  children,
}: Props) {
  const { theme } = useAppTheme();
  const [name, setName] = useState(initial?.name ?? '');
  const [place, setPlace] = useState(initial?.place ?? '');
  // 직접 고른 나라. undefined면 여행지 이름으로 알아본 나라를 따른다.
  const [pickedCountry, setPickedCountry] = useState<string | undefined>(() => {
    const saved = initial?.country ?? null;
    return saved && saved !== guessCountry(initial?.place ?? '')?.code ? saved : undefined;
  });
  // 직접 고른 통화. undefined면 나라의 돈을 따른다.
  const [pickedCurrency, setPickedCurrency] = useState<string | undefined>(undefined);
  const [picker, setPicker] = useState<'country' | 'currency' | null>(null);
  const [dates, setDates] = useState<DateRange>({
    start: initial?.startDate ?? null,
    end: initial?.endDate ?? null,
  });
  // 고치는 중인 여행에 날짜가 없으면 "아직 못 정했어요"가 켜진 채로 시작한다.
  const [undecided, setUndecided] = useState(
    initial?.name !== undefined && !initial.startDate && !initial.endDate,
  );
  const [color, setColor] = useState(initial?.color ?? defaultTripColor);
  const [moneyMode, setMoneyMode] = useState<MoneyMode>(initial?.moneyMode ?? 'split');
  const [nickname, setNickname] = useState(initial?.nickname ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const country = pickedCountry !== undefined ? countryOf(pickedCountry) : guessCountry(place);
  const currency = pickedCurrency ?? country?.currency ?? 'KRW';

  const changePlace = (text: string) => {
    // 여행지를 다른 나라로 고쳐 적으면, 앞에서 직접 고른 나라와 통화는 잊고 새로 알아본다.
    const next = guessCountry(text);
    if (next && next.code !== guessCountry(place)?.code) {
      setPickedCountry(undefined);
      setPickedCurrency(undefined);
    }
    setPlace(text);
  };

  const submit = async () => {
    if (!name.trim()) return setError('여행 이름을 넣어 주세요.');
    if (!undecided && (!dates.start || !dates.end)) {
      return setError('가는 날과 오는 날을 골라 주세요. 못 정했으면 아래 칸에 체크해 주세요.');
    }
    const nameProblem = askNickname ? nicknameProblem(nickname) : null;
    if (nameProblem) return setError(nameProblem);

    setError(null);
    setBusy(true);
    try {
      await onSubmit({
        name: name.trim(),
        place: place.trim(),
        startDate: undecided ? null : dates.start,
        endDate: undecided ? null : dates.end,
        color,
        moneyMode,
        country: country?.code ?? null,
        currency,
        nickname: nickname.trim(),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : '저장하지 못했어요. 다시 해 주세요.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Field
          label="여행 이름"
          value={name}
          onChangeText={setName}
          placeholder="오사카 먹방 여행"
          maxLength={40}
          returnKeyType="next"
        />
        <Field
          label="어디로"
          value={place}
          onChangeText={changePlace}
          placeholder="일본 · 오사카"
          maxLength={60}
        />

        <View style={[styles.guess, { backgroundColor: theme.tint }]}>
          <View style={styles.guessRow}>
            <Text style={styles.guessText}>
              {country
                ? `${flagOf(country.code)} ${pickedCountry === undefined ? `${withRo(country.name)} 보여요` : country.name}`
                : place.trim()
                  ? '어느 나라인지 못 알아봤어요'
                  : '여행지를 적으면 나라를 알아봐요'}
            </Text>
            <Pressable
              style={styles.guessButton}
              onPress={() => setPicker('country')}
              accessibilityRole="button"
              accessibilityLabel={country ? '나라 바꾸기' : '나라 고르기'}>
              <Text style={[styles.guessButtonLabel, { color: theme.accentText }]}>
                {country ? '바꾸기' : '나라 고르기'}
              </Text>
            </Pressable>
          </View>
          {askCurrency ? (
            <View style={styles.guessRow}>
              <Text style={styles.guessText}>
                {`돈은 ${currencyOf(currency).name}(${currency})`}
                {country ? ` · 회화는 ${langName(country.lang)}` : ''}
              </Text>
              <Pressable
                style={styles.guessButton}
                onPress={() => setPicker('currency')}
                accessibilityRole="button"
                accessibilityLabel="통화 바꾸기">
                <Text style={[styles.guessButtonLabel, { color: theme.accentText }]}>바꾸기</Text>
              </Pressable>
            </View>
          ) : (
            <Text style={styles.hint}>
              돈을 적는 통화는 더보기의 &quot;통화와 하루 예산&quot;에서 바꿔요.
            </Text>
          )}
        </View>

        <DateRangeField
          value={dates}
          onChange={setDates}
          undecided={undecided}
          onChangeUndecided={setUndecided}
        />

        <View style={styles.group}>
          <Label>달력에 표시할 색</Label>
          <View style={styles.colors} accessibilityRole="radiogroup">
            {tripColors.map((item) => {
              const picked = item.hex === color;
              return (
                <Pressable
                  key={item.hex}
                  style={[styles.colorRing, picked && { borderColor: item.hex }]}
                  onPress={() => setColor(item.hex)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: picked }}
                  accessibilityLabel={item.name}>
                  <View style={[styles.colorDot, { backgroundColor: item.hex }]} />
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={styles.group}>
          <Label>돈은 어떻게 쓸까요</Label>
          <View style={styles.modes} accessibilityRole="radiogroup">
            {moneyModes.map((mode) => {
              const picked = mode.key === moneyMode;
              return (
                <Pressable
                  key={mode.key}
                  style={[styles.mode, picked && styles.modePicked]}
                  onPress={() => setMoneyMode(mode.key)}
                  accessibilityRole="radio"
                  accessibilityLabel={`${mode.title}, ${mode.detail}`}
                  accessibilityState={{ checked: picked }}>
                  <Text style={styles.modeTitle}>{mode.title}</Text>
                  <Text style={styles.modeDetail}>{mode.detail}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {askNickname && (
          <View style={styles.group}>
            <Field
              label="여기서 쓸 내 이름 (한 글자)"
              value={nickname}
              onChangeText={setNickname}
              placeholder="하"
              maxLength={1}
              selectTextOnFocus
            />
            <Text style={styles.hint}>
              메이트에게 보이는 이름이에요. 한 글자만 쓰고, 여행마다 다르게 쓸 수 있어요. 가입은
              필요 없어요.
            </Text>
          </View>
        )}

        <ErrorBox message={error} />

        <View style={styles.group}>
          <PrimaryButton label={submitLabel} onPress={submit} busy={busy} />
          {hint && <Text style={[styles.hint, styles.center]}>{hint}</Text>}
        </View>

        {children}
      </ScrollView>

      <SearchPicker
        visible={picker === 'country'}
        title="어느 나라로 가나요"
        placeholder="나라나 도시 이름으로 찾기"
        search={(query) =>
          searchCountries(query).map((item) => ({
            key: item.code,
            title: `${flagOf(item.code)} ${item.name}`,
            detail: `${currencyOf(item.currency).name}(${item.currency})`,
          }))
        }
        selected={country?.code ?? null}
        emptyText="목록에 없는 나라예요. 닫고 통화만 따로 골라 주세요."
        onClose={() => setPicker(null)}
        onPick={(code) => {
          setPickedCountry(code);
          setPickedCurrency(undefined);
          setPicker(null);
        }}
      />
      <SearchPicker
        visible={picker === 'currency'}
        title="돈을 적을 통화"
        placeholder="나라나 돈 이름으로 찾기"
        search={(query) =>
          searchCurrencies(query).map((item) => ({
            key: item.code,
            title: `${item.name} · ${item.code}`,
            detail: currencyCountries(item.code),
          }))
        }
        selected={currency}
        emptyText="목록에 없는 통화예요. 여행을 만든 뒤 통화와 하루 예산에서 코드로 적을 수 있어요."
        onClose={() => setPicker(null)}
        onPick={(code) => {
          setPickedCurrency(code);
          setPicker(null);
        }}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32, gap: 16 },
  group: { gap: 8 },
  guess: { marginTop: -8, paddingVertical: 4, paddingHorizontal: 14, borderRadius: 12 },
  guessRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 },
  guessText: { flex: 1, fontSize: 14, color: base.ink },
  guessButton: { minHeight: 44, justifyContent: 'center', paddingLeft: 8 },
  guessButtonLabel: { fontSize: 14, fontWeight: '700' },
  colors: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  colorRing: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorDot: { width: 34, height: 34, borderRadius: 17 },
  modes: { flexDirection: 'row', gap: 8 },
  mode: {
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
  // 고른 쪽은 테두리가 두꺼워지는 만큼 안쪽 여백을 줄여서 크기가 흔들리지 않게 한다.
  modePicked: { borderWidth: 2, borderColor: base.ink, paddingVertical: 7, paddingHorizontal: 11 },
  modeTitle: { fontSize: 14, fontWeight: '700', color: base.ink },
  modeDetail: { fontSize: 12, color: base.sub },
  hint: { fontSize: 12, color: base.sub },
  center: { textAlign: 'center' },
});
