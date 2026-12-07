import { Stack, useLocalSearchParams } from 'expo-router';
import * as Speech from 'expo-speech';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Chip } from '@/components/controls';
import { DietPanel } from '@/components/diet-panel';
import { TripMissing } from '@/components/empty-state';
import { ErrorBox, Field, PrimaryButton } from '@/components/form';
import { tripCountry } from '@/lib/countries';
import { confirm } from '@/lib/dialogs';
import {
  MY_PHRASE_MAX,
  guessLang,
  localText,
  phraseCategories,
  phraseLangs,
  phrases,
  readLang,
  readMyPhrases,
  saveLang,
  saveMyPhrases,
  speechLang,
  type MyPhrase,
  type PhraseCategory,
  type PhraseLang,
} from '@/lib/phrases';
import { useTrip } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

/** 화면에 보여 줄 문장 하나(기본 문장과 내 문장을 같은 모양으로 맞춘 것) */
type Shown = {
  key: string;
  ko: string;
  text: string;
  sound: string | null;
  en: string | null;
  /** 내 문장이면 지울 수 있다 */
  mineId: string | null;
  /** 여러 문장이라 크게 띄울 때 글씨를 조금 줄인다(못 먹는 것 카드) */
  long?: boolean;
};

type Tab = PhraseCategory | 'mine' | 'diet';

/**
 * 회화(시안 16). 문장을 누르면 크게 띄워서 상대에게 보여 주고, "듣기"로 폰이 읽어 준다.
 * 내가 적은 문장은 이 폰에만 남는다.
 */
export default function PhrasesScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const { theme } = useAppTheme();
  const { trip, loaded: tripLoaded } = useTrip(params.id);

  if (!trip) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Stack.Screen options={{ title: '회화' }} />
        {tripLoaded ? <TripMissing /> : <ActivityIndicator color={theme.accentText} />}
      </View>
    );
  }

  const guess = tripCountry(trip)?.lang ?? guessLang(trip.currency);
  return <PhraseList key={trip.id} tripId={trip.id} guess={guess} />;
}

function PhraseList({ tripId, guess }: { tripId: string; guess: PhraseLang }) {
  const { theme } = useAppTheme();
  const [lang, setLang] = useState<PhraseLang>(() => readLang(tripId, guess));
  const [tab, setTab] = useState<Tab>('basic');
  const [big, setBig] = useState<Shown | null>(null);
  const [mine, setMine] = useState<MyPhrase[]>(readMyPhrases);
  const [ko, setKo] = useState('');
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  // 화면을 나가면 읽어 주던 소리를 멈춘다.
  useEffect(() => {
    return () => {
      Speech.stop().catch(() => {});
    };
  }, []);

  const pickLang = (next: PhraseLang) => {
    setLang(next);
    saveLang(tripId, next);
  };

  /** 폰에 들어 있는 읽어 주기 기능으로 들려준다. 조금 천천히 읽는다. */
  const speak = (phrase: Shown) => {
    Speech.stop().catch(() => {});
    Speech.speak(phrase.text, { language: speechLang(lang), rate: 0.85 });
  };

  const closeBig = () => {
    Speech.stop().catch(() => {});
    setBig(null);
  };

  const add = () => {
    const cleanText = text.trim();
    if (!cleanText) return setError('보여 줄 문장을 적어 주세요.');
    if (mine.length >= MY_PHRASE_MAX)
      return setError(`내 문장은 ${MY_PHRASE_MAX}개까지 적을 수 있어요.`);
    setError(null);
    const next: MyPhrase[] = [
      ...mine,
      { id: `${Date.now()}-${mine.length}`, lang, ko: ko.trim(), text: cleanText },
    ];
    setMine(next);
    saveMyPhrases(next);
    setKo('');
    setText('');
  };

  const remove = async (phrase: Shown) => {
    const ok = await confirm('이 문장을 지울까요?', `"${phrase.text}"`, '지우기');
    if (!ok) return;
    const next = mine.filter((item) => item.id !== phrase.mineId);
    setMine(next);
    saveMyPhrases(next);
  };

  const langLabel = phraseLangs.find((option) => option.key === lang)?.label ?? '';
  const shown: Shown[] =
    tab === 'diet'
      ? []
      : tab === 'mine'
        ? mine
            .filter((item) => item.lang === lang)
            .map((item) => ({
              key: item.id,
              ko: item.ko,
              text: item.text,
              sound: null,
              en: null,
              mineId: item.id,
            }))
        : phrases
            .filter((phrase) => phrase.category === tab)
            .map((phrase) => {
              const local = localText(phrase, lang);
              return {
                key: phrase.ko,
                ko: phrase.ko,
                text: local.text,
                sound: local.sound,
                en: lang !== 'en' ? phrase.en : null,
                mineId: null,
              };
            });

  return (
    <>
      <ScrollView
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        <Stack.Screen options={{ title: '회화' }} />

        <View style={styles.chips} accessibilityRole="radiogroup">
          {phraseLangs.map((option) => (
            <Chip
              key={option.key}
              label={option.label}
              selected={lang === option.key}
              onPress={() => pickLang(option.key)}
            />
          ))}
        </View>

        <View style={styles.chips} accessibilityRole="radiogroup">
          {phraseCategories.map((option) => (
            <Chip
              key={option.key}
              label={option.label}
              selected={tab === option.key}
              onPress={() => setTab(option.key)}
            />
          ))}
          <Chip label="내 문장" selected={tab === 'mine'} onPress={() => setTab('mine')} />
          <Chip label="못 먹는 것" selected={tab === 'diet'} onPress={() => setTab('diet')} />
        </View>

        {tab === 'diet' && (
          <DietPanel
            lang={lang}
            langLabel={langLabel}
            onShow={(card) =>
              setBig({
                key: 'diet',
                ko: card.ko,
                text: card.text,
                sound: null,
                en: null,
                mineId: null,
                long: true,
              })
            }
            onListen={(card) => {
              Speech.stop().catch(() => {});
              Speech.speak(card.text, { language: speechLang(lang), rate: 0.85 });
            }}
          />
        )}

        {shown.map((phrase) => (
          <View key={phrase.key} style={styles.card}>
            <Pressable
              style={styles.cardText}
              onPress={() => setBig(phrase)}
              accessibilityRole="button"
              accessibilityLabel={`${phrase.ko || phrase.text}, 크게 보여 주기`}>
              {!!phrase.ko && <Text style={styles.ko}>{phrase.ko}</Text>}
              <Text style={styles.local}>{phrase.text}</Text>
              {phrase.sound && <Text style={styles.sound}>{phrase.sound}</Text>}
              {phrase.en && <Text style={styles.en}>{phrase.en}</Text>}
            </Pressable>
            <View style={styles.cardButtons}>
              <Pressable
                style={[styles.listen, { backgroundColor: theme.tint }]}
                onPress={() => speak(phrase)}
                accessibilityRole="button"
                accessibilityLabel={`${phrase.ko || phrase.text}, 소리로 듣기`}>
                <Text style={[styles.listenLabel, { color: theme.accentText }]}>듣기</Text>
              </Pressable>
              {phrase.mineId && (
                <Pressable
                  style={styles.remove}
                  onPress={() => remove(phrase)}
                  accessibilityRole="button"
                  accessibilityLabel={`${phrase.ko || phrase.text}, 지우기`}>
                  <Text style={styles.removeLabel}>지우기</Text>
                </Pressable>
              )}
            </View>
          </View>
        ))}

        {tab === 'mine' && (
          <View style={styles.form}>
            <Text style={styles.formTitle}>문장 적어 두기 · {langLabel}</Text>
            <Field
              label="보여 줄 문장"
              value={text}
              onChangeText={setText}
              placeholder={
                lang === 'ja'
                  ? '卵アレルギーがあります'
                  : lang === 'zh'
                    ? '我对鸡蛋过敏'
                    : 'I am allergic to eggs.'
              }
              maxLength={200}
              autoCorrect={false}
            />
            <Field
              label="한국어 뜻 (선택)"
              value={ko}
              onChangeText={setKo}
              placeholder="달걀 알레르기가 있어요"
              maxLength={100}
            />
            <ErrorBox message={error} />
            <PrimaryButton label="내 문장에 넣기" onPress={add} />
            <Text style={styles.note}>
              내 문장은 이 폰에만 남아요. 서버에 올라가지 않고, 메이트에게도 보이지 않아요. 번역은
              해 주지 않으니 미리 찾아 둔 문장을 적어 주세요.
            </Text>
          </View>
        )}

        <Text style={styles.note}>
          문장을 누르면 크게 띄워서 보여 줄 수 있어요. 인터넷이 없어도 보여요. 듣기는 폰에 들어 있는
          읽어 주기 기능을 써서, 폰에 그 말의 목소리가 없으면 소리가 안 날 수 있어요.
          {lang === 'zh' ? ' 중국어는 간체자로 적었어요.' : ''}
        </Text>
      </ScrollView>

      <Modal visible={!!big} animationType="fade" onRequestClose={closeBig}>
        <View style={styles.bigScreen}>
          <Pressable
            style={styles.bigBody}
            onPress={closeBig}
            accessibilityRole="button"
            accessibilityLabel="닫기">
            {big && (
              <>
                <Text
                  style={[styles.bigLocal, big.long && styles.bigLong]}
                  adjustsFontSizeToFit
                  numberOfLines={big.long ? 14 : 5}>
                  {/* 여러 문장이면 문장 사이를 한 줄 띄워서 읽기 쉽게 한다. */}
                  {big.long ? big.text.split('\n').join('\n\n') : big.text}
                </Text>
                {big.en && <Text style={styles.bigEn}>{big.en}</Text>}
                {!!big.ko && <Text style={styles.bigKo}>{big.ko}</Text>}
                <Text style={styles.bigClose}>화면을 누르면 닫혀요</Text>
              </>
            )}
          </Pressable>
          {big && (
            <Pressable
              style={styles.bigListen}
              onPress={() => speak(big)}
              accessibilityRole="button"
              accessibilityLabel="소리로 듣기">
              <Text style={styles.bigListenLabel}>소리로 듣기</Text>
            </Pressable>
          )}
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  content: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 32, gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: {
    backgroundColor: base.card,
    borderRadius: 20,
    paddingVertical: 10,
    paddingLeft: 16,
    paddingRight: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardText: { flex: 1, minWidth: 0, minHeight: 48, justifyContent: 'center', gap: 3 },
  cardButtons: { alignItems: 'stretch', gap: 4 },
  ko: { fontSize: 13, color: base.sub },
  local: { fontSize: 20, fontWeight: '700', color: base.ink },
  sound: { fontSize: 14, color: base.ink },
  en: { fontSize: 13, color: base.sub },
  listen: {
    minWidth: 56,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listenLabel: { fontSize: 14, fontWeight: '700' },
  remove: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  removeLabel: { fontSize: 13, color: base.sub },
  form: { backgroundColor: base.card, borderRadius: 20, padding: 16, gap: 10 },
  formTitle: { fontSize: 15, fontWeight: '700', color: base.ink },
  note: { fontSize: 12, color: base.sub, textAlign: 'center' },
  bigScreen: { flex: 1, backgroundColor: '#FFFFFF', padding: 28 },
  bigBody: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  bigLocal: { fontSize: 44, fontWeight: '700', color: '#141C2B', textAlign: 'center' },
  bigLong: { fontSize: 28, lineHeight: 40 },
  bigEn: { fontSize: 20, color: '#141C2B', textAlign: 'center' },
  bigKo: { fontSize: 15, color: '#566173', textAlign: 'center' },
  bigClose: { fontSize: 12, color: '#566173', marginTop: 24 },
  bigListen: {
    minHeight: 52,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#C9D0DA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigListenLabel: { fontSize: 16, fontWeight: '700', color: '#141C2B' },
});
