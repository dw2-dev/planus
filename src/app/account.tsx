import { Link } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ConnectionNotice } from '@/components/connection-notice';
import { Segmented } from '@/components/controls';
import { ErrorBox, Field, PrimaryButton, SecondaryButton } from '@/components/form';
import {
  cleanCode,
  cleanEmail,
  confirmLinkCode,
  confirmSignInCode,
  deleteAccount,
  isCode,
  isEmail,
  sendLinkCode,
  sendSignInCode,
  signOutEverywhere,
} from '@/lib/account';
import { confirm } from '@/lib/dialogs';
import { deleteAllDocs, docsSupported } from '@/lib/docs';
import { messageOf } from '@/lib/errors';
import { useSession } from '@/lib/session';
import { resetTrips, useTrips } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

type Mode = 'link' | 'signin';

const modes: { key: Mode; label: string }[] = [
  { key: 'link', label: '이메일 연결' },
  { key: 'signin', label: '쓰던 계정 불러오기' },
];

/**
 * 계정. 가입 없이 쓰는 것이 기본이고, 원하는 사람만 이메일을 연결한다.
 * 비밀번호는 받지 않고 메일로 온 코드로 확인한다.
 */
export default function AccountScreen() {
  const { theme } = useAppTheme();
  const { session } = useSession();
  const { trips } = useTrips();

  const userId = session.status === 'ready' ? session.userId : null;
  const email = session.status === 'ready' ? session.email : null;
  const owned = trips.filter((trip) => trip.members.some((m) => m.userId === userId && m.isOwner));

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const run = async (work: () => Promise<void>, fallback: string) => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await work();
    } catch (e) {
      setError(messageOf(e, fallback));
    }
    setBusy(false);
  };

  const signOut = async () => {
    const ok = await confirm(
      '모든 기기에서 로그아웃할까요?',
      '이 계정으로 들어와 있는 모든 폰에서 로그아웃돼요. 이 폰도 빈 상태로 돌아가요. 여행은 서버에 그대로 있어서, 같은 이메일로 다시 들어오면 보여요.',
      '로그아웃',
    );
    if (!ok) return;
    await run(async () => {
      await signOutEverywhere();
      resetTrips();
    }, '로그아웃하지 못했어요. 다시 해 주세요.');
  };

  const remove = async () => {
    const lines = [
      email ? '서버에서 내 계정과 이메일 주소가 지워져요.' : '서버에서 내 계정이 지워져요.',
      owned.length > 0
        ? `내가 만든 여행 ${owned.length}개는 메이트에게서도 사라져요.`
        : '내가 만든 여행이 있으면 메이트에게서도 사라져요.',
      '다른 사람의 여행에서는 내가 빠지고, 내가 적은 할 일·일정·지출도 지워져요.',
      docsSupported ? '이 폰에 넣어 둔 서류도 모두 지워져요.' : '',
      '되돌릴 수 없어요.',
    ];
    const ok = await confirm('계정을 지울까요?', lines.filter(Boolean).join('\n'), '계정 지우기');
    if (!ok) return;
    await run(async () => {
      await deleteAccount();
      resetTrips();
      try {
        deleteAllDocs();
      } catch {
        // 서류를 못 지웠으면 설정의 "이 폰의 서류 모두 지우기"로 지울 수 있다.
      }
      setNotice('계정을 지웠어요. 이 폰은 처음 상태로 돌아갔어요.');
    }, '계정을 지우지 못했어요. 다시 해 주세요.');
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}>
      <ScrollView
        style={{ backgroundColor: theme.background }}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        <ConnectionNotice />

        {session.status === 'ready' && email && (
          <View style={styles.card}>
            <View style={styles.row}>
              <Text style={styles.cardTitle}>이메일 연결됨</Text>
              <Text style={[styles.badge, { backgroundColor: base.greenTint, color: base.green }]}>
                연결됨
              </Text>
            </View>
            <Text style={styles.email} selectable>
              {email}
            </Text>
            <Text style={styles.text}>
              {'새 폰에서는 설정 > 계정 > "쓰던 계정 불러오기"에 이 이메일을 넣으면 여행이 이어져요. 서류는 폰에만 있어서 따라가지 않아요.'}
            </Text>
            <SecondaryButton label="모든 기기에서 로그아웃" onPress={signOut} disabled={busy} />
          </View>
        )}

        {session.status === 'ready' && !email && (
          <LinkCard
            key={session.userId}
            tripCount={trips.length}
            onDone={(message) => {
              setError(null);
              setNotice(message);
            }}
          />
        )}

        {!!notice && (
          <View style={[styles.notice, { backgroundColor: base.greenTint }]} accessibilityRole="alert">
            <Text style={[styles.noticeText, { color: base.green }]}>{notice}</Text>
          </View>
        )}
        <ErrorBox message={error} />

        {session.status === 'ready' && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>계정 지우기</Text>
            <Text style={styles.text}>
              서버에 있는 내 계정과 내가 만든 것을 모두 지워요. 내가 만든 여행은 메이트에게서도
              사라지니, 남겨야 하는 여행이 있으면 먼저 메이트와 이야기해 주세요.
            </Text>
            <Pressable
              style={[styles.danger, busy && styles.off]}
              onPress={remove}
              disabled={busy}
              accessibilityRole="button">
              <Text style={styles.dangerLabel}>계정 지우기</Text>
            </Pressable>
          </View>
        )}

        <Link href="/privacy" asChild>
          <Pressable style={styles.link} accessibilityRole="link">
            <Text style={[styles.linkLabel, { color: theme.accentText }]}>개인정보 처리방침 ›</Text>
          </Pressable>
        </Link>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** 이메일을 연결하거나, 전에 연결해 둔 계정으로 들어가는 칸 */
function LinkCard({ tripCount, onDone }: { tripCount: number; onDone: (message: string) => void }) {
  const [mode, setMode] = useState<Mode>('link');
  const [emailText, setEmailText] = useState('');
  // 코드를 보낸 주소. 있으면 코드 넣는 칸을 보여 준다.
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const changeMode = (next: Mode) => {
    setMode(next);
    setSentTo(null);
    setCode('');
    setError(null);
  };

  const send = async () => {
    if (!isEmail(emailText)) return setError('이메일 주소를 다시 확인해 주세요. 예: name@example.com');
    const address = cleanEmail(emailText);
    setError(null);
    setBusy(true);
    try {
      if (mode === 'link') await sendLinkCode(address);
      else await sendSignInCode(address);
      setSentTo(address);
      setCode('');
    } catch (e) {
      setError(messageOf(e, '코드를 보내지 못했어요. 다시 해 주세요.'));
    }
    setBusy(false);
  };

  const verify = async () => {
    if (!sentTo) return;
    if (!isCode(code)) return setError('메일에 온 숫자 코드를 그대로 넣어 주세요.');
    if (mode === 'signin' && tripCount > 0) {
      const ok = await confirm(
        '이 폰의 여행을 두고 갈까요?',
        `지금 이 폰에 보이는 여행 ${tripCount}개는 가입 없이 만든 것이라, 다른 계정으로 들어가면 다시 볼 수 없어요. 남기려면 취소하고 "이메일 연결"을 써 주세요.`,
        '그래도 들어가기',
      );
      if (!ok) return;
    }
    setError(null);
    setBusy(true);
    try {
      if (mode === 'link') {
        await confirmLinkCode(sentTo, code);
        onDone('이메일을 연결했어요. 이제 폰을 바꿔도 여행이 이어져요.');
      } else {
        await confirmSignInCode(sentTo, code);
        resetTrips();
        onDone('쓰던 계정으로 들어왔어요.');
      }
      // 성공하면 로그인 상태가 바뀌면서 이 칸이 사라진다.
    } catch (e) {
      setError(messageOf(e, '확인하지 못했어요. 다시 해 주세요.'));
      setBusy(false);
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>가입 없이 쓰고 있어요</Text>
      <Text style={styles.text}>
        지금은 이 폰에만 계정이 있어요. 앱을 지우거나 폰을 바꾸면 여행을 다시 볼 수 없어요. 이메일을
        연결해 두면 새 폰에서도 이어서 쓸 수 있어요.
      </Text>
      <View style={styles.points}>
        <Text style={styles.point}>· 비밀번호는 없어요. 메일로 온 코드로 확인해요.</Text>
        <Text style={styles.point}>· 서버에 남는 개인정보는 이메일 주소 하나예요. 메이트에게는 안 보여요.</Text>
        <Text style={styles.point}>· 연결하지 않아도 지금처럼 계속 쓸 수 있어요.</Text>
      </View>

      <Segmented options={modes} value={mode} onChange={changeMode} />
      {mode === 'signin' && (
        <Text style={styles.text}>
          다른 폰에서 이메일을 연결해 둔 적이 있을 때 써요. 그 이메일로 코드를 받아서 들어가요.
        </Text>
      )}

      <Field
        label="이메일"
        value={emailText}
        onChangeText={(text) => {
          setEmailText(text);
          if (sentTo) setSentTo(null);
        }}
        placeholder="name@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        maxLength={120}
      />

      {!sentTo && <PrimaryButton label="코드 받기" onPress={send} busy={busy} />}

      {sentTo && (
        <>
          <Text style={styles.text}>
            코드를 보냈어요. 받는 주소는 {sentTo}. 메일이 안 보이면 스팸함도 확인해 주세요.
          </Text>
          <Field
            label="메일로 온 코드"
            value={code}
            onChangeText={(text) => setCode(cleanCode(text))}
            placeholder="숫자 코드"
            keyboardType="number-pad"
            autoComplete="one-time-code"
            maxLength={10}
          />
          <PrimaryButton
            label={mode === 'link' ? '연결하기' : '이 계정으로 들어가기'}
            onPress={verify}
            busy={busy}
          />
          <SecondaryButton label="코드 다시 받기" onPress={send} disabled={busy} />
        </>
      )}

      <ErrorBox message={error} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 20, paddingBottom: 32, gap: 12 },
  card: { backgroundColor: base.card, borderRadius: 20, padding: 16, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardTitle: { fontSize: 15, fontWeight: '700', color: base.ink },
  badge: {
    fontSize: 12,
    fontWeight: '700',
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 8,
    overflow: 'hidden',
  },
  email: { fontSize: 16, fontWeight: '700', color: base.ink },
  text: { fontSize: 13, lineHeight: 20, color: base.sub },
  points: { gap: 2 },
  point: { fontSize: 13, lineHeight: 20, color: base.ink },
  notice: { borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 },
  noticeText: { fontSize: 13, fontWeight: '500' },
  danger: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: base.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerLabel: { fontSize: 14, fontWeight: '700', color: base.danger },
  off: { opacity: 0.45 },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  linkLabel: { fontSize: 13, fontWeight: '500' },
});
