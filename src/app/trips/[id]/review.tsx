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

import { Avatar } from '@/components/avatar';
import { Chip } from '@/components/controls';
import { ErrorBox, Field, Label, PrimaryButton } from '@/components/form';
import { parseKey, weekdayName } from '@/lib/dates';
import { confirm } from '@/lib/dialogs';
import {
  dayDate,
  deleteReview,
  ratingLabel,
  ratings,
  shownPlace,
  type Rating,
  type Review,
  type Stop,
} from '@/lib/itinerary';
import { sendOrQueue } from '@/lib/outbox';
import type { Member } from '@/lib/trips';
import { planChanged, usePlan } from '@/lib/use-plan';
import { useTrip } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

/** 후기 남기기(시안 18). 다녀온 일정마다 각자 남긴다. 사진은 뒤에 붙인다. */
export default function ReviewScreen() {
  const params = useLocalSearchParams<{ id: string; stop: string }>();
  const router = useRouter();
  const { theme } = useAppTheme();
  const { trip, me, loaded: tripLoaded } = useTrip(params.id);
  const plan = usePlan(params.id);
  const stop = plan.stops.find((s) => s.id === params.stop);

  const center = (message: string | null) => (
    <View style={[styles.center, { backgroundColor: theme.background }]}>
      {message ? (
        <Text style={styles.missing}>{message}</Text>
      ) : (
        <ActivityIndicator color={theme.accentText} />
      )}
    </View>
  );

  if (!trip || !me) return center(tripLoaded ? '여행을 찾지 못했어요' : null);
  if (!stop) return center(plan.loaded || plan.status === 'error' ? '지워진 일정이에요' : null);

  const place = shownPlace(stop, plan).place;
  const date = dayDate(trip, stop.day);
  const when = [
    `${stop.day}일차`,
    date ? `${parseKey(date).month + 1}월 ${parseKey(date).day}일 ${weekdayName(date)}` : '',
    stop.arriveTime ?? '',
  ]
    .filter(Boolean)
    .join(' · ');
  const reviews = plan.reviews.filter((review) => review.stopId === stop.id);

  return (
    <>
      <Stack.Screen options={{ title: '후기 남기기' }} />
      <ReviewForm
        key={stop.id}
        stop={stop}
        placeName={place?.name ?? '지워진 장소'}
        when={when}
        members={trip.members}
        me={me}
        mine={reviews.find((review) => review.userId === me.userId)}
        others={reviews.filter((review) => review.userId !== me.userId)}
        onDone={() => router.back()}
      />
    </>
  );
}

type FormProps = {
  stop: Stop;
  placeName: string;
  when: string;
  members: Member[];
  me: Member;
  mine?: Review;
  others: Review[];
  onDone: () => void;
};

function ReviewForm({ stop, placeName, when, members, me, mine, others, onDone }: FormProps) {
  const [rating, setRating] = useState<Rating | null>(mine?.rating ?? null);
  const [comment, setComment] = useState(mine?.comment ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!rating) return setError('또 갈래, 괜찮았어, 별로 중에 하나를 골라 주세요.');
    setError(null);
    setBusy(true);
    try {
      await sendOrQueue({
        kind: 'review',
        tripId: stop.tripId,
        stopId: stop.id,
        userId: me.userId,
        rating,
        comment,
      });
      onDone();
      await planChanged(stop.tripId);
    } catch (e) {
      setError(e instanceof Error ? e.message : '저장하지 못했어요. 다시 해 주세요.');
      setBusy(false);
    }
  };

  const remove = async () => {
    const ok = await confirm(
      '내 후기를 지울까요?',
      `"${placeName}"에 남긴 내 후기를 지워요.`,
      '지우기',
    );
    if (!ok) return;
    setBusy(true);
    try {
      await deleteReview(stop.id, me.userId);
      onDone();
      await planChanged(stop.tripId);
    } catch (e) {
      setError(e instanceof Error ? e.message : '지우지 못했어요. 다시 해 주세요.');
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.head}>
          <Text style={styles.name} accessibilityRole="header">
            {placeName}
          </Text>
          <Text style={styles.sub}>{when}</Text>
        </View>

        {others.map((review) => {
          const writer = members.find((m) => m.userId === review.userId);
          return (
            <View key={review.userId} style={styles.other}>
              <Avatar name={writer?.nickname ?? '?'} size={32} />
              <View style={styles.otherText}>
                <Text style={styles.otherTitle}>
                  {writer?.nickname ?? '나간 메이트'} · {ratingLabel(review.rating)}
                </Text>
                {!!review.comment && <Text style={styles.otherComment}>{review.comment}</Text>}
              </View>
            </View>
          );
        })}

        <View style={styles.group}>
          <Label>내 후기</Label>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {ratings.map((option) => (
              <Chip
                key={option.key}
                label={option.label}
                selected={rating === option.key}
                onPress={() => setRating(option.key)}
              />
            ))}
          </View>
        </View>

        <Field
          label="한마디"
          value={comment}
          onChangeText={setComment}
          placeholder="줄이 길어서 다음엔 예약하고 오기"
          maxLength={200}
          multiline
          style={styles.comment}
        />

        <Text style={styles.sub}>
          후기는 메이트끼리만 봐요. 여행이 끝나면 한곳에 모아 볼 수 있어요.
        </Text>

        <ErrorBox message={error} />
        <PrimaryButton label="후기 저장" onPress={save} busy={busy} />

        {mine && (
          <Pressable
            style={[styles.delete, busy && styles.off]}
            onPress={remove}
            disabled={busy}
            accessibilityRole="button">
            <Text style={styles.deleteLabel}>내 후기 지우기</Text>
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
  head: { gap: 2 },
  name: { fontSize: 22, fontWeight: '700', color: base.ink },
  sub: { fontSize: 13, color: base.sub },
  other: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: base.card,
  },
  otherText: { flex: 1, minWidth: 0, gap: 2 },
  otherTitle: { fontSize: 14, fontWeight: '700', color: base.ink },
  otherComment: { fontSize: 14, color: base.ink },
  group: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  comment: { minHeight: 88, paddingTop: 12, textAlignVertical: 'top' },
  delete: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  deleteLabel: { fontSize: 14, fontWeight: '700', color: base.danger },
  off: { opacity: 0.45 },
});
