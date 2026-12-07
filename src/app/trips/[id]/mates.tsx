import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { TripMissing } from '@/components/empty-state';
import { ErrorBox, PrimaryButton, SecondaryButton } from '@/components/form';
import { confirm, copyText, shareText } from '@/lib/dialogs';
import { deleteTripDocs, docsSupported } from '@/lib/docs';
import { messageOf } from '@/lib/errors';
import { markMatesSeen } from '@/lib/seen-mates';
import {
  formatInviteCode,
  leaveTrip,
  removeMember,
  resetInviteCode,
  setMemberCanEdit,
  type Member,
} from '@/lib/trips';
import { tripChanged, useTrip } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

function roleText(member: Member): string {
  if (member.isOwner) return '여행을 만든 사람';
  return member.canEdit ? '함께 편집' : '보기만';
}

/**
 * 메이트 초대(시안 03). 초대 코드를 보낸다.
 * 만든 사람은 메이트를 "보기만"으로 바꾸거나 내보내고, 초대 코드를 새로 만들 수 있다.
 */
export default function MatesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { theme } = useAppTheme();
  const { trip, me, loaded } = useTrip(id);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyUser, setBusyUser] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [resetting, setResetting] = useState(false);

  // 이 화면을 열면 새로 들어온 메이트를 본 것으로 친다(홈의 피넛 인사말이 더 알리지 않게).
  useEffect(() => {
    if (trip) markMatesSeen(trip);
  }, [trip]);

  if (!trip) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        {loaded ? <TripMissing /> : <ActivityIndicator color={theme.accentText} />}
      </View>
    );
  }

  const code = formatInviteCode(trip.inviteCode);
  const link = Linking.createURL('/join', { queryParams: { code: trip.inviteCode } });
  const inviteMessage = `planus에서 "${trip.name}"에 초대했어요.\n초대 코드: ${code}\n${link}`;

  const copy = async () => {
    setError(null);
    setNotice((await copyText(code)) ? '초대 코드를 복사했어요' : null);
  };

  const share = async () => {
    setError(null);
    const result = await shareText(inviteMessage);
    if (result === 'copied') setNotice('초대 글을 복사했어요. 메신저에 붙여 넣어 보내 주세요.');
    else if (result === 'failed') setError('공유 창을 열지 못했어요. 코드를 복사해서 보내 주세요.');
    else setNotice(null);
  };

  const toggle = async (member: Member) => {
    setError(null);
    setNotice(null);
    setBusyUser(member.userId);
    try {
      await setMemberCanEdit(trip.id, member.userId, !member.canEdit);
      await tripChanged(trip.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : '바꾸지 못했어요. 다시 해 주세요.');
    } finally {
      setBusyUser(null);
    }
  };

  const remove = async (member: Member) => {
    const ok = await confirm(
      `${member.nickname} 님을 내보낼까요?`,
      '이 여행이 그 사람의 목록에서 사라져요. 다시 들어오지 못하게 초대 코드도 새로 만들어요. 그 사람이 적은 할 일과 지출은 그대로 남아요.',
      '내보내기',
    );
    if (!ok) return;

    setError(null);
    setNotice(null);
    setBusyUser(member.userId);
    try {
      await removeMember(trip.id, member.userId);
      await tripChanged(trip.id);
      setNotice('내보냈어요. 초대 코드도 새로 바뀌었어요.');
    } catch (e) {
      setError(messageOf(e, '내보내지 못했어요. 다시 해 주세요.'));
    } finally {
      setBusyUser(null);
    }
  };

  const resetCode = async () => {
    const ok = await confirm(
      '초대 코드를 새로 만들까요?',
      '지금 코드로는 더 들어올 수 없게 돼요. 이미 들어온 메이트는 그대로예요.',
      '새로 만들기',
    );
    if (!ok) return;

    setError(null);
    setNotice(null);
    setResetting(true);
    try {
      await resetInviteCode(trip.id);
      await tripChanged(trip.id);
      setNotice('초대 코드를 새로 만들었어요. 예전 코드는 더 쓸 수 없어요.');
    } catch (e) {
      setError(messageOf(e, '새로 만들지 못했어요. 다시 해 주세요.'));
    } finally {
      setResetting(false);
    }
  };

  const leave = async () => {
    if (!me) return;
    const ok = await confirm(
      '여행에서 나갈까요?',
      `"${trip.name}" 여행이 내 목록에서 사라져요. 초대 코드가 있으면 다시 들어올 수 있어요.${
        docsSupported ? ' 이 폰에 넣어 둔 이 여행의 서류는 지워져요.' : ''
      }`,
      '나가기',
    );
    if (!ok) return;

    setLeaving(true);
    setError(null);
    try {
      await leaveTrip(trip.id, me.userId);
      deleteTripDocs(trip.id);
      await tripChanged(trip.id);
      router.dismissTo('/');
    } catch (e) {
      setError(e instanceof Error ? e.message : '나가지 못했어요. 다시 해 주세요.');
      setLeaving(false);
    }
  };

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.cardLabel}>초대 코드</Text>
        <Text style={styles.code} selectable accessibilityLabel={`초대 코드 ${code}`}>
          {code}
        </Text>
        <View style={styles.buttons}>
          <View style={styles.button}>
            <SecondaryButton label="코드 복사" onPress={copy} />
          </View>
          <View style={styles.button}>
            <PrimaryButton label="메신저로 보내기" onPress={share} />
          </View>
        </View>
        {notice && (
          <Text style={[styles.notice, { color: theme.accentText }]} accessibilityRole="alert">
            {notice}
          </Text>
        )}
        <Text style={styles.hint}>
          {
            '받은 사람은 홈의 "초대 코드를 받았나요?"에 코드를 넣으면 돼요. 가입은 필요 없고 인원 제한도 없어요.'
          }
        </Text>
        <Text style={styles.hint}>
          코드를 아는 사람은 누구나 들어올 수 있으니 메이트에게만 보내 주세요.
        </Text>
        {me?.isOwner && (
          <Pressable
            style={[styles.reset, resetting && styles.off]}
            onPress={resetCode}
            disabled={resetting}
            accessibilityRole="button">
            <Text style={[styles.resetLabel, { color: theme.accentText }]}>
              {resetting ? '새로 만드는 중' : '초대 코드 새로 만들기'}
            </Text>
          </Pressable>
        )}
      </View>

      <ErrorBox message={error} />

      <Text style={styles.section} accessibilityRole="header">
        메이트 {trip.members.length}
      </Text>

      <View style={styles.list}>
        {trip.members.map((member) => {
          const mine = member.userId === me?.userId;
          const canToggle = !!me?.isOwner && !member.isOwner;
          return (
            <View key={member.userId} style={styles.row}>
              <Avatar name={member.nickname} />
              <View style={styles.rowText}>
                <Text style={styles.rowName} numberOfLines={1}>
                  {member.nickname}
                  {mine && <Text style={styles.me}> (나)</Text>}
                </Text>
                <Text style={styles.rowRole}>{roleText(member)}</Text>
              </View>
              {canToggle && (
                <Pressable
                  style={[styles.toggle, busyUser === member.userId && styles.off]}
                  onPress={() => toggle(member)}
                  disabled={busyUser === member.userId}
                  accessibilityRole="button"
                  accessibilityLabel={`${member.nickname} 님을 ${
                    member.canEdit ? '보기만으로' : '함께 편집으로'
                  } 바꾸기`}>
                  <Text style={styles.toggleLabel}>
                    {member.canEdit ? '보기만으로' : '편집 허용'}
                  </Text>
                </Pressable>
              )}
              {canToggle && (
                <Pressable
                  style={[styles.remove, busyUser === member.userId && styles.off]}
                  onPress={() => remove(member)}
                  disabled={busyUser === member.userId}
                  accessibilityRole="button"
                  accessibilityLabel={`${member.nickname} 님 내보내기`}>
                  <Text style={styles.removeLabel}>내보내기</Text>
                </Pressable>
              )}
            </View>
          );
        })}
      </View>

      {me && !me.isOwner && (
        <Pressable
          style={[styles.leave, leaving && styles.off]}
          onPress={leave}
          disabled={leaving}
          accessibilityRole="button">
          <Text style={styles.leaveLabel}>{leaving ? '나가는 중' : '여행에서 나가기'}</Text>
        </Pressable>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  missing: { fontSize: 15, color: base.sub },
  content: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 24, gap: 12 },
  card: { backgroundColor: base.card, borderRadius: 20, padding: 16, gap: 8 },
  cardLabel: { fontSize: 13, fontWeight: '500', color: base.sub },
  code: { fontSize: 28, fontWeight: '700', letterSpacing: 2, color: base.ink },
  buttons: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  button: { flex: 1 },
  notice: { fontSize: 13, fontWeight: '500' },
  hint: { fontSize: 12, color: base.sub },
  section: { fontSize: 14, fontWeight: '700', color: base.sub },
  list: { backgroundColor: base.card, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 60 },
  rowText: { flex: 1, minWidth: 0 },
  rowName: { fontSize: 15, fontWeight: '700', color: base.ink },
  me: { fontWeight: '400', color: base.sub },
  rowRole: { fontSize: 12, color: base.sub },
  toggle: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: base.border,
    justifyContent: 'center',
  },
  toggleLabel: { fontSize: 13, fontWeight: '500', color: base.ink },
  remove: { minHeight: 44, paddingHorizontal: 6, justifyContent: 'center' },
  removeLabel: { fontSize: 13, fontWeight: '500', color: base.danger },
  reset: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  resetLabel: { fontSize: 13, fontWeight: '500' },
  leave: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  leaveLabel: { fontSize: 14, fontWeight: '700', color: base.danger },
  off: { opacity: 0.45 },
});
