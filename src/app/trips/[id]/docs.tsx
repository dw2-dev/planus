import { Stack, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { Chip } from '@/components/controls';
import { TripMissing } from '@/components/empty-state';
import { ErrorBox, PrimaryButton, SecondaryButton } from '@/components/form';
import {
  docCategories,
  docKindLabel,
  docsSupported,
  isLockOn,
  isUnlocked,
  listDocs,
  lockNow,
  pickFile,
  pickPhoto,
  setLockOn,
  takePhoto,
  unlock,
  type DocCategory,
  type Picked,
  type TripDoc,
} from '@/lib/docs';
import { useTrip } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

type Filter = 'all' | DocCategory;

/**
 * 서류 보관함(시안 15). 서류는 이 폰에만 저장하고 서버에 올리지 않는다.
 * 열 때 얼굴 인식이나 지문으로 잠금을 풀고, 메이트에게는 메신저로 직접 보낸다.
 */
export default function DocsScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { theme } = useAppTheme();
  const { trip, loaded: tripLoaded } = useTrip(params.id);
  const tripId = trip?.id;

  const [unlocked, setUnlocked] = useState(isUnlocked);
  const [noLock, setNoLock] = useState(false);
  const [lockOn, setLock] = useState(isLockOn);
  const [docs, setDocs] = useState<TripDoc[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const tryUnlock = useCallback(async () => {
    setError(null);
    try {
      const result = await unlock();
      if (result === 'failed') return;
      setNoLock(result === 'no-lock');
      setUnlocked(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : '잠금을 풀지 못했어요. 다시 해 주세요.');
    }
  }, []);

  // 화면에 들어오면 바로 잠금 풀기를 묻는다.
  useEffect(() => {
    if (!docsSupported || isUnlocked()) return;
    let alive = true;
    unlock()
      .then((result) => {
        if (!alive || result === 'failed') return;
        setNoLock(result === 'no-lock');
        setUnlocked(true);
      })
      // 실패하면 "잠금 풀기" 버튼으로 다시 할 수 있다.
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // 서류를 넣거나 고치고 돌아오면 목록을 다시 읽는다.
  useFocusEffect(
    useCallback(() => {
      if (docsSupported && tripId && unlocked) setDocs(listDocs(tripId));
    }, [tripId, unlocked]),
  );

  if (!trip) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Stack.Screen options={{ title: '서류' }} />
        {tripLoaded ? (
          <TripMissing />
        ) : (
          <ActivityIndicator color={theme.accentText} />
        )}
      </View>
    );
  }

  if (!docsSupported) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Stack.Screen options={{ title: '서류' }} />
        <Text style={styles.lockTitle}>폰 앱에서만 쓸 수 있어요</Text>
        <Text style={styles.missing}>
          항공권, 바우처, 여권 사본은 서버에 올리지 않고 폰 안에만 저장해요.{'\n'}그래서 브라우저에서는
          서류 보관함이 열리지 않아요.
        </Text>
      </View>
    );
  }

  if (!unlocked) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Stack.Screen options={{ title: '서류' }} />
        <Text style={styles.lockTitle}>서류 보관함이 잠겨 있어요</Text>
        <Text style={styles.missing}>얼굴 인식, 지문, 또는 폰 비밀번호로 열어요.</Text>
        <ErrorBox message={error} />
        <View style={styles.unlock}>
          <PrimaryButton label="잠금 풀기" onPress={tryUnlock} />
        </View>
      </View>
    );
  }

  const add = async (pick: () => Promise<Picked | null>) => {
    setError(null);
    setBusy(true);
    try {
      const picked = await pick();
      if (picked) {
        router.push({
          pathname: '/trips/[id]/doc',
          params: { id: trip.id, uri: picked.uri, name: picked.name, mime: picked.mime },
        });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : '파일을 가져오지 못했어요. 다시 해 주세요.');
    }
    setBusy(false);
  };

  const toggleLock = (on: boolean) => {
    setLockOn(on);
    setLock(on);
    if (on) setNoLock(false);
  };

  const count = (category: DocCategory) => docs.filter((d) => d.category === category).length;
  const shown = filter === 'all' ? docs : docs.filter((d) => d.category === filter);

  return (
    <ScrollView style={{ backgroundColor: theme.background }} contentContainerStyle={styles.content}>
      <Stack.Screen
        options={{
          title: '서류',
          headerRight: lockOn
            ? () => (
                <Pressable
                  style={styles.headerLink}
                  onPress={() => {
                    lockNow();
                    setUnlocked(false);
                  }}
                  accessibilityRole="button">
                  <Text style={[styles.headerLinkLabel, { color: theme.accentText }]}>잠그기</Text>
                </Pressable>
              )
            : undefined,
        }}
      />

      <View style={styles.card}>
        <Text style={styles.title}>서류는 내 폰에만 저장돼요</Text>
        <Text style={styles.small}>
          서버에 올리지 않아서 메이트에게도 안 보여요. 보여 주려면 서류를 열고 메신저로 보내요. 인터넷이
          안 될 때도 열려요.
        </Text>
        <View style={styles.lockRow}>
          <View style={styles.lockText}>
            <Text style={styles.lockLabel}>열 때 잠금</Text>
            <Text style={styles.small}>
              {noLock
                ? '이 폰에 화면 잠금이 없어서 잠금 없이 열려요. 폰 설정에서 화면 잠금을 켜 주세요.'
                : lockOn
                  ? '얼굴 인식, 지문, 폰 비밀번호로 열어요'
                  : '꺼 두면 앱을 여는 누구나 볼 수 있어요'}
            </Text>
          </View>
          <Switch
            value={lockOn}
            onValueChange={toggleLock}
            trackColor={{ true: theme.accent }}
            accessibilityLabel="열 때 잠금"
          />
        </View>
      </View>

      {docs.length > 0 && (
        <View style={styles.filters} accessibilityRole="radiogroup">
          <Chip label={`전체 ${docs.length}`} selected={filter === 'all'} onPress={() => setFilter('all')} />
          {docCategories.map((category) => (
            <Chip
              key={category.key}
              label={count(category.key) > 0 ? `${category.label} ${count(category.key)}` : category.label}
              selected={filter === category.key}
              onPress={() => setFilter(category.key)}
            />
          ))}
        </View>
      )}

      {docs.length === 0 && (
        <View style={styles.card}>
          <Text style={styles.title}>아직 넣은 서류가 없어요</Text>
          <Text style={styles.small}>
            항공권, 숙소 바우처, 입장권, 여권 사본을 사진이나 PDF로 넣어 두세요.
          </Text>
        </View>
      )}
      {docs.length > 0 && shown.length === 0 && (
        <View style={styles.card}>
          <Text style={styles.small}>이 분류에는 넣은 서류가 없어요.</Text>
        </View>
      )}

      {shown.map((doc) => (
        <Pressable
          key={doc.id}
          style={styles.row}
          onPress={() =>
            router.push({ pathname: '/trips/[id]/doc', params: { id: trip.id, doc: doc.id } })
          }
          accessibilityRole="button"
          accessibilityLabel={`${doc.title} 열기`}>
          <Text style={styles.kind}>{docKindLabel(doc.mime)}</Text>
          <View style={styles.rowText}>
            <Text style={styles.rowTitle} numberOfLines={1}>
              {doc.title}
            </Text>
            {!!doc.note && (
              <Text style={styles.small} numberOfLines={1}>
                {doc.note}
              </Text>
            )}
          </View>
          {doc.day !== null && <Text style={styles.day}>{doc.day}일차</Text>}
        </Pressable>
      ))}

      <ErrorBox message={error} />

      <View style={styles.buttons}>
        <View style={styles.button}>
          <SecondaryButton label="사진 고르기" onPress={() => add(pickPhoto)} disabled={busy} />
        </View>
        <View style={styles.button}>
          <SecondaryButton label="사진 찍기" onPress={() => add(takePhoto)} disabled={busy} />
        </View>
        <View style={styles.button}>
          <SecondaryButton label="PDF 넣기" onPress={() => add(pickFile)} disabled={busy} />
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 8 },
  missing: { fontSize: 14, color: base.sub, textAlign: 'center', lineHeight: 21 },
  lockTitle: { fontSize: 17, fontWeight: '700', color: base.ink },
  unlock: { alignSelf: 'stretch', marginTop: 12 },
  content: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 32, gap: 12 },
  headerLink: { minHeight: 44, paddingHorizontal: 8, justifyContent: 'center' },
  headerLinkLabel: { fontSize: 14, fontWeight: '500' },
  card: { backgroundColor: base.card, borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16, gap: 6 },
  title: { fontSize: 15, fontWeight: '700', color: base.ink },
  small: { fontSize: 12, color: base.sub },
  lockRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderTopWidth: 1,
    borderTopColor: base.line,
    paddingTop: 8,
    marginTop: 4,
  },
  lockText: { flex: 1, minWidth: 0, gap: 1 },
  lockLabel: { fontSize: 14, fontWeight: '700', color: base.ink },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: {
    minHeight: 60,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: base.card,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  kind: {
    minWidth: 40,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    color: base.sub,
    backgroundColor: base.chip,
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderRadius: 8,
    overflow: 'hidden',
  },
  rowText: { flex: 1, minWidth: 0, gap: 1 },
  rowTitle: { fontSize: 15, color: base.ink },
  day: { fontSize: 12, fontWeight: '700', color: base.sub },
  buttons: { flexDirection: 'row', gap: 8 },
  button: { flex: 1 },
});
