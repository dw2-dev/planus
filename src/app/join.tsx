import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ErrorBox, Field, PrimaryButton, SecondaryButton } from '@/components/form';
import { tripDateLine } from '@/components/trip-card';
import { firstLetter, nicknameProblem } from '@/lib/nickname';
import { useSession } from '@/lib/session';
import { NICKNAME_KEY, readLocal, writeLocal } from '@/lib/storage';
import { findTripByCode, joinTrip, type TripPreview } from '@/lib/trips';
import { refreshTrips } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

/**
 * 초대받은 여행에 참여(시안 03의 "친구가 링크를 열면").
 * 코드를 넣으면 어떤 여행인지 먼저 보여 주고, 닉네임(한 글자)을 넣으면 참여한다.
 * 초대 링크로 열면 코드가 채워진 채로 시작한다.
 */
export default function JoinScreen() {
  const params = useLocalSearchParams<{ code?: string }>();
  const router = useRouter();
  const { theme } = useAppTheme();
  const { session } = useSession();
  const ready = session.status === 'ready';

  const [code, setCode] = useState(params.code ?? '');
  const [nickname, setNickname] = useState(() => firstLetter(readLocal(NICKNAME_KEY)));
  const [preview, setPreview] = useState<TripPreview | null>(null);
  // 초대 링크로 들어왔으면 처음부터 "찾는 중"으로 시작한다.
  const [busy, setBusy] = useState(!!params.code);
  const [error, setError] = useState<string | null>(null);

  const find = async (value: string) => {
    if (!value.trim()) return setError('초대 코드를 넣어 주세요.');
    setError(null);
    setBusy(true);
    try {
      const found = await findTripByCode(value);
      if (!found) setError('초대 코드를 찾지 못했어요. 다시 확인해 주세요.');
      setPreview(found);
    } catch (e) {
      setError(e instanceof Error ? e.message : '찾지 못했어요. 다시 해 주세요.');
    } finally {
      setBusy(false);
    }
  };

  // 초대 링크로 들어왔으면 서버에 연결되자마자 바로 찾는다.
  const linkedCode = params.code;
  useEffect(() => {
    if (!ready || !linkedCode) return;
    let cancelled = false;
    findTripByCode(linkedCode)
      .then((found) => {
        if (cancelled) return;
        setPreview(found);
        setError(found ? null : '초대 코드를 찾지 못했어요. 다시 확인해 주세요.');
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : '찾지 못했어요. 다시 해 주세요.');
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [ready, linkedCode]);

  const open = (id: string) => router.replace({ pathname: '/trips/[id]', params: { id } });

  const join = async () => {
    if (!preview) return;
    const nameProblem = nicknameProblem(nickname);
    if (nameProblem) return setError(nameProblem);
    setError(null);
    setBusy(true);
    try {
      const id = await joinTrip(code, nickname.trim());
      writeLocal(NICKNAME_KEY, nickname.trim());
      await refreshTrips();
      open(id);
    } catch (e) {
      setError(e instanceof Error ? e.message : '참여하지 못했어요. 다시 해 주세요.');
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {!preview && (
          <>
            <Field
              label="초대 코드"
              value={code}
              onChangeText={setCode}
              placeholder="ABCD-2345"
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={20}
              returnKeyType="search"
              onSubmitEditing={() => find(code)}
            />
            <Text style={styles.hint}>메이트가 보내 준 8자 코드예요. 줄표는 빼도 돼요.</Text>
            <ErrorBox message={error} />
            <PrimaryButton
              label="여행 찾기"
              onPress={() => find(code)}
              busy={busy}
              disabled={!ready}
            />
            {!ready && <Text style={styles.hint}>서버에 연결되면 찾을 수 있어요.</Text>}
          </>
        )}

        {preview && (
          <>
            <View style={styles.card}>
              <Text style={styles.invitedBy}>
                {preview.ownerNickname
                  ? `${preview.ownerNickname} 님이 초대했어요`
                  : '초대받은 여행'}
              </Text>
              <View style={styles.tripRow}>
                <View style={[styles.dot, { backgroundColor: preview.color }]} />
                <Text style={styles.tripName}>{preview.name}</Text>
              </View>
              <Text style={styles.tripLine}>{tripDateLine(preview)}</Text>
              <Text style={styles.tripLine}>
                {[preview.place, `메이트 ${preview.memberCount}명`].filter(Boolean).join(' · ')}
              </Text>
            </View>

            {preview.alreadyMember ? (
              <>
                <Text style={styles.hint}>이미 참여한 여행이에요.</Text>
                <PrimaryButton label="여행 열기" onPress={() => open(preview.id)} />
              </>
            ) : (
              <>
                <Field
                  label="여기서 쓸 이름 (한 글자)"
                  value={nickname}
                  onChangeText={setNickname}
                  placeholder="하"
                  maxLength={1}
                  selectTextOnFocus
                  returnKeyType="done"
                  onSubmitEditing={join}
                />
                <Text style={styles.hint}>
                  메이트에게 보이는 이름이에요. 이 여행에 같은 글자를 쓰는 메이트가 있으면 다른
                  글자로 넣어야 해요.
                </Text>
                <ErrorBox message={error} />
                <PrimaryButton label="참여하기" onPress={join} busy={busy} />
                <Text style={[styles.hint, styles.centerText]}>
                  아이디와 비밀번호는 필요 없어요
                </Text>
              </>
            )}

            <SecondaryButton
              label="다른 코드 넣기"
              onPress={() => {
                setPreview(null);
                setError(null);
              }}
            />
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32, gap: 12 },
  hint: { fontSize: 12, color: base.sub },
  centerText: { textAlign: 'center' },
  card: { backgroundColor: base.card, borderRadius: 20, padding: 16, gap: 4 },
  invitedBy: { fontSize: 13, color: base.sub },
  tripRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  tripName: { flex: 1, fontSize: 18, fontWeight: '700', color: base.ink },
  tripLine: { fontSize: 13, color: base.sub },
});
