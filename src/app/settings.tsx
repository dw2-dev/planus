import { Link, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { ErrorBox, Field, SecondaryButton } from '@/components/form';
import { confirm } from '@/lib/dialogs';
import {
  countAllDocs,
  deleteAllDocs,
  docsSupported,
  isLockOn,
  setLockOn,
  unlock,
} from '@/lib/docs';
import { messageOf } from '@/lib/errors';
import {
  KRW_RATE_KEY,
  PEANUT_HELLO_KEY,
  REMINDERS_KEY,
  setPref,
  usePrefOn,
  usePrefValue,
} from '@/lib/prefs';
import { disableReminders, enableReminders, remindersSupported } from '@/lib/reminders';
import { useSession, type SessionState } from '@/lib/session';
import { firstLetter } from '@/lib/nickname';
import { NICKNAME_KEY, readLocal, writeLocal } from '@/lib/storage';
import { useAppTheme } from '@/theme/theme-context';
import { base, themeKeys, themes } from '@/theme/themes';

function connectionText(session: SessionState): { label: string; detail: string } {
  switch (session.status) {
    case 'ready':
      return { label: '연결됨', detail: `사용자 번호 ${session.userId.slice(0, 8)}` };
    case 'loading':
      return { label: '확인하는 중', detail: '서버에 연결하고 있어요' };
    case 'unconfigured':
      return { label: '연결 전', detail: '.env 파일에 Supabase 주소와 키를 넣어야 해요' };
    case 'error':
      return { label: '연결 실패', detail: session.message };
  }
}

/** 설정(시안 43). 테마 색, 닉네임, 피넛 인사말, 서류 잠금, 계정. 알림과 환율은 그 기능을 만들 때 붙인다. */
export default function SettingsScreen() {
  const { theme, themeKey, setThemeKey } = useAppTheme();
  const { session, retry } = useSession();
  const connection = connectionText(session);
  const email = session.status === 'ready' ? session.email : null;

  const [nickname, setNickname] = useState(() => firstLetter(readLocal(NICKNAME_KEY)));
  const helloOn = usePrefOn(PEANUT_HELLO_KEY);
  const krwOn = usePrefOn(KRW_RATE_KEY);
  const remindersOn = usePrefValue(REMINDERS_KEY) === 'on';
  const [reminderNote, setReminderNote] = useState<string | null>(null);

  const toggleReminders = async (on: boolean) => {
    setReminderNote(null);
    try {
      if (!on) return await disableReminders();
      const allowed = await enableReminders();
      if (!allowed) {
        setReminderNote('폰 설정에서 planus의 알림을 허용한 뒤 다시 켜 주세요.');
      }
    } catch {
      setReminderNote('알림을 켜지 못했어요. 다시 해 주세요.');
    }
  };

  const [lockOn, setLock] = useState(isLockOn);
  const [docCount, setDocCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  // 서류를 넣고 돌아왔을 때 장수를 다시 센다.
  useFocusEffect(
    useCallback(() => {
      if (docsSupported) setDocCount(countAllDocs());
    }, []),
  );

  const saveNickname = (text: string) => {
    setNickname(text);
    writeLocal(NICKNAME_KEY, text.trim());
  };

  /** 잠금을 끄거나 서류를 지우기 전에 본인인지 확인한다. */
  const checkOwner = async (): Promise<boolean> => {
    try {
      return (await unlock()) !== 'failed';
    } catch (e) {
      setError(messageOf(e, '잠금을 풀지 못했어요. 다시 해 주세요.'));
      return false;
    }
  };

  const toggleLock = async (on: boolean) => {
    setError(null);
    if (!on && !(await checkOwner())) return;
    setLockOn(on);
    setLock(on);
  };

  const removeDocs = async () => {
    setError(null);
    if (!(await checkOwner())) return;
    const ok = await confirm(
      '이 폰의 서류를 모두 지울까요?',
      `모든 여행의 서류 ${docCount}장이 이 폰에서 지워져요. 되돌릴 수 없어요.`,
      '모두 지우기',
    );
    if (!ok) return;
    try {
      deleteAllDocs();
      setDocCount(0);
    } catch (e) {
      setError(messageOf(e, '지우지 못했어요. 다시 해 주세요.'));
    }
  };

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled">
      <View style={styles.card}>
        <Text style={styles.cardTitle}>테마 색</Text>
        <View style={styles.swatches} accessibilityRole="radiogroup">
          {themeKeys.map((key) => {
            const item = themes[key];
            const picked = key === themeKey;
            return (
              <Pressable
                key={key}
                style={styles.swatch}
                onPress={() => setThemeKey(key)}
                accessibilityRole="radio"
                accessibilityState={{ checked: picked }}
                accessibilityLabel={item.name}>
                <View style={[styles.ring, picked && { borderColor: item.accentText }]}>
                  <View style={[styles.dot, { backgroundColor: item.accent }]} />
                </View>
                <Text style={[styles.swatchLabel, picked && styles.swatchLabelPicked]}>
                  {item.name}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View style={[styles.preview, { backgroundColor: theme.tint }]}>
          <Text style={[styles.previewLabel, { color: theme.accentText }]}>
            {theme.name} 테마를 쓰고 있어요
          </Text>
        </View>
      </View>

      <View style={styles.card}>
        <Field
          label="닉네임 (한 글자)"
          value={nickname}
          onChangeText={saveNickname}
          placeholder="하"
          maxLength={1}
          selectTextOnFocus
        />
        <Text style={styles.detail}>
          새 여행을 만들거나 초대받을 때 미리 채워져요. 이미 들어가 있는 여행의 이름은 바뀌지
          않아요. 같은 여행에서는 메이트끼리 다른 글자를 써야 해요.
        </Text>
      </View>

      <View style={styles.card}>
        <View style={styles.toggle}>
          <View style={styles.toggleText}>
            <Text style={styles.cardTitle}>피넛 인사말</Text>
            <Text style={styles.detail}>홈 맨 위 한마디</Text>
          </View>
          <Switch
            value={helloOn}
            onValueChange={(on) => setPref(PEANUT_HELLO_KEY, on ? 'on' : 'off')}
            trackColor={{ true: theme.accent }}
            accessibilityLabel="피넛 인사말"
          />
        </View>

        <View style={[styles.toggle, styles.divided]}>
          <View style={styles.toggleText}>
            <Text style={styles.cardTitle}>마감 알림</Text>
            <Text style={styles.detail}>
              {!remindersSupported
                ? '폰 앱에서만 쓸 수 있어요'
                : (reminderNote ??
                  '할 일 마감 전날과 당일, 출발 전날 아침 9시에 알려 줘요. 알림은 이 폰 안에서만 예약돼요.')}
            </Text>
          </View>
          <Switch
            value={remindersSupported && remindersOn}
            onValueChange={toggleReminders}
            disabled={!remindersSupported}
            trackColor={{ true: theme.accent }}
            accessibilityLabel="마감 알림"
          />
        </View>

        <View style={[styles.toggle, styles.divided]}>
          <View style={styles.toggleText}>
            <Text style={styles.cardTitle}>원화로도 보기</Text>
            <Text style={styles.detail}>
              예산에서 여행지 돈 옆에 원화 어림을 보여 줘요. 환율 표를 받아 올 때 내 정보나 금액은
              보내지 않아요.
            </Text>
          </View>
          <Switch
            value={krwOn}
            onValueChange={(on) => setPref(KRW_RATE_KEY, on ? 'on' : 'off')}
            trackColor={{ true: theme.accent }}
            accessibilityLabel="원화로도 보기"
          />
        </View>

        <View style={[styles.toggle, styles.divided]}>
          <View style={styles.toggleText}>
            <Text style={styles.cardTitle}>서류 보관함 잠금</Text>
            <Text style={styles.detail}>
              {!docsSupported
                ? '서류 보관함은 폰 앱에서만 쓸 수 있어요'
                : lockOn
                  ? '열 때 얼굴 인식, 지문, 폰 비밀번호로 확인해요'
                  : '꺼 두면 앱을 여는 누구나 서류를 볼 수 있어요'}
            </Text>
          </View>
          <Switch
            value={docsSupported && lockOn}
            onValueChange={toggleLock}
            disabled={!docsSupported}
            trackColor={{ true: theme.accent }}
            accessibilityLabel="서류 보관함 잠금"
          />
        </View>

        {docsSupported && docCount > 0 && (
          <View style={styles.divided}>
            <Text style={styles.detail}>이 폰에 서류 {docCount}장이 있어요. 서버에는 없어요.</Text>
            <View style={styles.inlineButton}>
              <SecondaryButton label="이 폰의 서류 모두 지우기" onPress={removeDocs} />
            </View>
          </View>
        )}
        <ErrorBox message={error} />
      </View>

      <Link href="/account" asChild>
        <Pressable style={styles.card} accessibilityRole="link" accessibilityLabel="계정">
          <View style={styles.row}>
            <Text style={styles.cardTitle}>계정</Text>
            <Text style={[styles.status, { color: theme.accentText }]}>
              {email ? '이메일 연결됨 ›' : '가입 없이 쓰는 중 ›'}
            </Text>
          </View>
          <Text style={styles.detail}>
            {email ? email : '이메일을 연결하면 폰을 바꿔도 여행이 이어져요. 비밀번호는 없어요.'}
          </Text>
        </Pressable>
      </Link>

      <View style={styles.card}>
        <View style={styles.row}>
          <Text style={styles.cardTitle}>서버 연결</Text>
          <Text style={styles.status}>{connection.label}</Text>
        </View>
        <Text style={styles.detail}>{connection.detail}</Text>
        {session.status === 'error' && (
          <Pressable
            style={[styles.retry, { backgroundColor: theme.accent }]}
            onPress={retry}
            accessibilityRole="button">
            <Text style={[styles.retryLabel, { color: theme.onAccent }]}>다시 시도</Text>
          </Pressable>
        )}
      </View>

      <Link href="/privacy" asChild>
        <Pressable style={styles.link} accessibilityRole="link">
          <Text style={[styles.linkLabel, { color: theme.accentText }]}>개인정보 처리방침 ›</Text>
        </Pressable>
      </Link>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 32, gap: 12 },
  card: { backgroundColor: base.card, borderRadius: 20, padding: 16, gap: 10 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: base.ink },
  swatches: { flexDirection: 'row', justifyContent: 'space-between' },
  swatch: { minWidth: 52, minHeight: 72, alignItems: 'center', gap: 4 },
  ring: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 36, height: 36, borderRadius: 18 },
  swatchLabel: { fontSize: 12, color: base.sub },
  swatchLabelPicked: { fontWeight: '700', color: base.ink },
  preview: { borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 },
  previewLabel: { fontSize: 13, fontWeight: '700' },
  toggle: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 },
  toggleText: { flex: 1, minWidth: 0, gap: 1 },
  divided: { borderTopWidth: 1, borderTopColor: base.line, paddingTop: 10, gap: 8 },
  inlineButton: { alignSelf: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  status: { fontSize: 13, fontWeight: '700', color: base.ink },
  detail: { fontSize: 12, lineHeight: 18, color: base.sub },
  retry: {
    alignSelf: 'flex-start',
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 12,
    justifyContent: 'center',
  },
  retryLabel: { fontSize: 13, fontWeight: '700' },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  linkLabel: { fontSize: 13, fontWeight: '500' },
});
