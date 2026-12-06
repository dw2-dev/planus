import { Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Chip } from '@/components/controls';
import { TripMissing } from '@/components/empty-state';
import {
  localText,
  phraseCategories,
  phraseLangs,
  phrases,
  readLang,
  saveLang,
  type Phrase,
  type PhraseCategory,
  type PhraseLang,
} from '@/lib/phrases';
import { useTrip } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

/** 회화(시안 16). 문장을 누르면 크게 띄워서 상대에게 보여 줄 수 있다. 소리로 듣기는 뒤에 붙인다. */
export default function PhrasesScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const { theme } = useAppTheme();
  const { trip, loaded: tripLoaded } = useTrip(params.id);

  if (!trip) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Stack.Screen options={{ title: '회화' }} />
        {tripLoaded ? (
          <TripMissing />
        ) : (
          <ActivityIndicator color={theme.accentText} />
        )}
      </View>
    );
  }

  return <PhraseList key={trip.id} tripId={trip.id} currency={trip.currency} />;
}

function PhraseList({ tripId, currency }: { tripId: string; currency: string }) {
  const { theme } = useAppTheme();
  const [lang, setLang] = useState<PhraseLang>(() => readLang(tripId, currency));
  const [category, setCategory] = useState<PhraseCategory>('basic');
  const [big, setBig] = useState<Phrase | null>(null);

  const pickLang = (next: PhraseLang) => {
    setLang(next);
    saveLang(tripId, next);
  };

  const shown = phrases.filter((phrase) => phrase.category === category);
  const bigText = big ? localText(big, lang) : null;

  return (
    <>
      <ScrollView style={{ backgroundColor: theme.background }} contentContainerStyle={styles.content}>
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
              selected={category === option.key}
              onPress={() => setCategory(option.key)}
            />
          ))}
        </View>

        {shown.map((phrase) => {
          const local = localText(phrase, lang);
          return (
            <Pressable
              key={phrase.ko}
              style={styles.card}
              onPress={() => setBig(phrase)}
              accessibilityRole="button"
              accessibilityLabel={`${phrase.ko}, 크게 보여 주기`}>
              <Text style={styles.ko}>{phrase.ko}</Text>
              <Text style={styles.local}>{local.text}</Text>
              {local.sound && <Text style={styles.sound}>{local.sound}</Text>}
              {lang !== 'en' && <Text style={styles.en}>{phrase.en}</Text>}
            </Pressable>
          );
        })}

        <Text style={styles.note}>
          문장을 누르면 크게 띄워서 보여 줄 수 있어요. 인터넷이 없어도 보여요.
          {lang === 'zh' ? ' 중국어는 간체자로 적었어요.' : ''}
        </Text>
      </ScrollView>

      <Modal visible={!!big} animationType="fade" onRequestClose={() => setBig(null)}>
        <Pressable
          style={styles.bigScreen}
          onPress={() => setBig(null)}
          accessibilityRole="button"
          accessibilityLabel="닫기">
          {big && bigText && (
            <>
              <Text style={styles.bigLocal} adjustsFontSizeToFit numberOfLines={5}>
                {bigText.text}
              </Text>
              {lang !== 'en' && <Text style={styles.bigEn}>{big.en}</Text>}
              <Text style={styles.bigKo}>{big.ko}</Text>
              <Text style={styles.bigClose}>화면을 누르면 닫혀요</Text>
            </>
          )}
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  missing: { fontSize: 15, color: base.sub },
  content: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 32, gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: { backgroundColor: base.card, borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16, gap: 3 },
  ko: { fontSize: 13, color: base.sub },
  local: { fontSize: 20, fontWeight: '700', color: base.ink },
  sound: { fontSize: 14, color: base.ink },
  en: { fontSize: 13, color: base.sub },
  note: { fontSize: 12, color: base.sub, textAlign: 'center' },
  bigScreen: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 16,
  },
  bigLocal: { fontSize: 44, fontWeight: '700', color: '#141C2B', textAlign: 'center' },
  bigEn: { fontSize: 20, color: '#141C2B', textAlign: 'center' },
  bigKo: { fontSize: 15, color: '#566173', textAlign: 'center' },
  bigClose: { fontSize: 12, color: '#566173', marginTop: 24 },
});
