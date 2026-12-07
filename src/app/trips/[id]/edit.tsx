import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { TripMissing } from '@/components/empty-state';
import { ErrorBox } from '@/components/form';
import { TripForm } from '@/components/trip-form';
import { confirm } from '@/lib/dialogs';
import { deleteTripDocs, docsSupported } from '@/lib/docs';
import { deleteTrip, updateTrip } from '@/lib/trips';
import { planChanged } from '@/lib/use-plan';
import { tripChanged, useTrip } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

/**
 * 여행 수정(시안 45). 이름, 장소, 날짜, 색, 돈 쓰는 방식을 고치고, 만든 사람은 여행을 지울 수 있다.
 * 날짜를 옮기면 일정은 일차 그대로 따라가고, 시간을 고정해 둔 일정에는 서버가 "날짜 확인" 표시를 붙인다.
 */
export default function EditTripScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { theme } = useAppTheme();
  const { trip, me, loaded } = useTrip(id);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  if (!trip) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        {loaded ? <TripMissing /> : <ActivityIndicator color={theme.accentText} />}
      </View>
    );
  }

  // 보기만 할 수 있는 메이트가 주소로 직접 들어온 경우. 서버도 막지만 화면에서 먼저 알려 준다.
  if (!me?.canEdit) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Text style={styles.missing}>보기만 할 수 있는 여행이라 고칠 수 없어요</Text>
      </View>
    );
  }

  // 서류는 폰에만 있어서, 여행을 지우면 이 폰의 서류도 같이 지운다.
  const docsNote = docsSupported ? ' 이 폰에 넣어 둔 이 여행의 서류도 지워져요.' : '';

  const remove = async () => {
    const ok = await confirm(
      '여행을 지울까요?',
      `"${trip.name}" 여행이 모든 메이트에게서 사라지고, 되돌릴 수 없어요.${docsNote}`,
      '지우기',
    );
    if (!ok) return;

    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteTrip(trip.id);
      deleteTripDocs(trip.id);
      await tripChanged(trip.id);
      router.dismissTo('/');
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : '지우지 못했어요. 다시 해 주세요.');
      setDeleting(false);
    }
  };

  return (
    <TripForm
      initial={{
        name: trip.name,
        place: trip.place,
        startDate: trip.startDate,
        endDate: trip.endDate,
        color: trip.color,
        moneyMode: trip.moneyMode,
        country: trip.country ?? null,
      }}
      submitLabel="저장"
      hint="날짜를 옮기면 일정은 일차 그대로 따라가고, 할 일 기한은 새 출발일로 다시 계산돼요. 기간을 줄이면 빠지는 날의 일정은 빠지고, 장소는 가고 싶은 곳에 남아요. 시간을 고정해 둔 일정(예약)에는 '날짜 확인' 표시가 붙어요."
      onSubmit={async ({ nickname: _nickname, currency: _currency, ...input }) => {
        await updateTrip(trip.id, input);
        // 날짜가 바뀌면 서버가 일정을 손본다(빠지는 날, 날짜 확인). 메이트 화면도 새로 읽게 알린다.
        if (input.startDate !== trip.startDate || input.endDate !== trip.endDate) {
          planChanged(trip.id);
        }
        await tripChanged(trip.id);
        router.back();
      }}>
      {me.isOwner && (
        <View style={styles.danger}>
          <ErrorBox message={deleteError} />
          <Pressable
            style={[styles.delete, deleting && styles.off]}
            onPress={remove}
            disabled={deleting}
            accessibilityRole="button">
            <Text style={styles.deleteLabel}>{deleting ? '지우는 중' : '여행 삭제'}</Text>
          </Pressable>
        </View>
      )}
    </TripForm>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  missing: { fontSize: 15, color: base.sub },
  danger: { gap: 8, marginTop: 8 },
  delete: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  deleteLabel: { fontSize: 14, fontWeight: '700', color: base.danger },
  off: { opacity: 0.45 },
});
