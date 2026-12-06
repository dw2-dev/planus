import { Image } from 'expo-image';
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
import { ErrorBox, Field, Label, PrimaryButton, SecondaryButton } from '@/components/form';
import { confirm } from '@/lib/dialogs';
import {
  addDoc,
  deleteDoc,
  docCategories,
  docKindLabel,
  docUri,
  docsSupported,
  isImage,
  isUnlocked,
  listDocs,
  openDoc,
  sendDoc,
  updateDoc,
  type DocCategory,
  type Picked,
  type TripDoc,
} from '@/lib/docs';
import { dayCount } from '@/lib/itinerary';
import type { Trip } from '@/lib/trips';
import { useTrip } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

/** 서류 한 장: 새로 넣거나, 열어 보고 메신저로 보내거나, 이름을 고친다(시안 15). */
export default function DocScreen() {
  const params = useLocalSearchParams<{
    id: string;
    doc?: string;
    uri?: string;
    name?: string;
    mime?: string;
  }>();
  const router = useRouter();
  const { theme } = useAppTheme();
  const { trip, loaded: tripLoaded } = useTrip(params.id);

  const center = (message: string | null) => (
    <View style={[styles.center, { backgroundColor: theme.background }]}>
      <Stack.Screen options={{ title: '서류' }} />
      {message ? (
        <Text style={styles.missing}>{message}</Text>
      ) : (
        <ActivityIndicator color={theme.accentText} />
      )}
    </View>
  );

  if (!trip) return center(tripLoaded ? '여행을 찾지 못했어요' : null);
  if (!docsSupported) return center('서류 보관함은 폰 앱에서만 쓸 수 있어요');
  if (!isUnlocked()) return center('서류 보관함에서 잠금을 먼저 풀어 주세요');

  const existing = params.doc ? listDocs(trip.id).find((d) => d.id === params.doc) : undefined;
  const picked: Picked | undefined =
    !params.doc && params.uri
      ? { uri: params.uri, name: params.name ?? 'file', mime: params.mime ?? 'image/jpeg' }
      : undefined;

  if (params.doc && !existing) return center('지워진 서류예요');
  if (!existing && !picked) return center('넣을 파일을 먼저 골라 주세요');

  return (
    <>
      <Stack.Screen options={{ title: existing ? '서류' : '서류 넣기' }} />
      <DocForm
        key={existing?.id ?? picked?.uri}
        trip={trip}
        existing={existing}
        picked={picked}
        onDone={() => router.back()}
      />
    </>
  );
}

type FormProps = { trip: Trip; existing?: TripDoc; picked?: Picked; onDone: () => void };

/** 파일 이름에서 확장자를 뗀 것을 처음 이름으로 쓴다. */
function titleFrom(name: string): string {
  const title = name.replace(/\.[a-zA-Z0-9]{1,5}$/, '');
  // 카메라가 붙인 뜻 없는 이름은 비워 둔다.
  return /^[0-9a-fA-F-]{16,}$|^photo$|^IMG_|^image/i.test(title) ? '' : title.slice(0, 40);
}

function DocForm({ trip, existing, picked, onDone }: FormProps) {
  const [title, setTitle] = useState(existing?.title ?? (picked ? titleFrom(picked.name) : ''));
  const [category, setCategory] = useState<DocCategory>(existing?.category ?? 'flight');
  const [note, setNote] = useState(existing?.note ?? '');
  const [day, setDay] = useState<number | null>(existing?.day ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const mime = existing?.mime ?? picked?.mime ?? '';
  const preview = existing ? docUri(trip.id, existing) : picked?.uri;
  const days = Math.min(dayCount(trip, []), 10);

  const run = async (work: () => Promise<void> | void, fallback: string, back: boolean) => {
    setError(null);
    setBusy(true);
    try {
      await work();
      if (back) return onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : fallback);
    }
    setBusy(false);
  };

  const save = () => {
    if (!title.trim()) return setError('서류 이름을 적어 주세요. 예: 가는 편 항공권');
    const meta = { title, category, note, day };
    return run(
      async () => {
        if (existing) updateDoc(trip.id, existing.id, meta);
        else if (picked) await addDoc(trip.id, picked, meta);
      },
      '저장하지 못했어요. 다시 해 주세요.',
      true,
    );
  };

  const remove = async () => {
    if (!existing) return;
    const ok = await confirm(
      '서류를 지울까요?',
      `"${existing.title}" 파일이 이 폰에서 지워져요. 되돌릴 수 없어요.`,
      '지우기',
    );
    if (!ok) return;
    await run(() => deleteDoc(trip.id, existing.id), '지우지 못했어요. 다시 해 주세요.', true);
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {isImage(mime) && preview ? (
          <Image
            source={{ uri: preview }}
            style={styles.image}
            contentFit="contain"
            accessibilityLabel={title || '고른 사진'}
          />
        ) : (
          <View style={styles.file}>
            <Text style={styles.fileKind}>{docKindLabel(mime)}</Text>
            <Text style={styles.sub} numberOfLines={1}>
              {existing ? '열기를 누르면 내용이 보여요' : (picked?.name ?? '')}
            </Text>
          </View>
        )}

        {existing && (
          <View style={styles.actions}>
            <View style={styles.action}>
              <SecondaryButton
                label="열기"
                onPress={() =>
                  run(() => openDoc(trip.id, existing), '열지 못했어요. 다시 해 주세요.', false)
                }
                disabled={busy}
              />
            </View>
            <View style={styles.action}>
              <SecondaryButton
                label="메신저로 보내기"
                onPress={() =>
                  run(() => sendDoc(trip.id, existing), '보내지 못했어요. 다시 해 주세요.', false)
                }
                disabled={busy}
              />
            </View>
          </View>
        )}

        <Field
          label="서류 이름"
          value={title}
          onChangeText={setTitle}
          placeholder="가는 편 항공권"
          maxLength={40}
        />

        <View style={styles.group}>
          <Label>분류</Label>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {docCategories.map((option) => (
              <Chip
                key={option.key}
                label={option.label}
                selected={category === option.key}
                onPress={() => setCategory(option.key)}
              />
            ))}
          </View>
        </View>

        <Field
          label="메모"
          value={note}
          onChangeText={setNote}
          placeholder="2.11 목 08:40 · 김포 → 간사이"
          maxLength={80}
        />

        <View style={styles.group}>
          <Label>언제 쓰나요</Label>
          <View style={styles.chips} accessibilityRole="radiogroup">
            <Chip label="정하지 않음" selected={day === null} onPress={() => setDay(null)} />
            {Array.from({ length: days }, (_, i) => i + 1).map((n) => (
              <Chip key={n} label={`${n}일차`} selected={day === n} onPress={() => setDay(n)} />
            ))}
          </View>
        </View>

        <Text style={styles.sub}>
          이름과 메모도 이 폰에만 남아요. 서버에도, 메이트에게도 가지 않아요.
        </Text>

        <ErrorBox message={error} />
        <PrimaryButton label={existing ? '저장' : '보관함에 넣기'} onPress={save} busy={busy} />

        {existing && (
          <Pressable
            style={[styles.delete, busy && styles.off]}
            onPress={remove}
            disabled={busy}
            accessibilityRole="button">
            <Text style={styles.deleteLabel}>서류 지우기</Text>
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
  image: { width: '100%', height: 260, borderRadius: 16, backgroundColor: base.chip },
  file: {
    height: 96,
    borderRadius: 16,
    backgroundColor: base.card,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 16,
  },
  fileKind: { fontSize: 18, fontWeight: '700', color: base.ink },
  actions: { flexDirection: 'row', gap: 8 },
  action: { flex: 1 },
  group: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sub: { fontSize: 12, color: base.sub },
  delete: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  deleteLabel: { fontSize: 14, fontWeight: '700', color: base.danger },
  off: { opacity: 0.45 },
});
