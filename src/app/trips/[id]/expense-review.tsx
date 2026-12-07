import { useLocalSearchParams, useRouter } from 'expo-router';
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
  categoryLabel,
  deleteExpenseReview,
  expenseRatingLabel,
  expenseRatings,
  formatMoney,
  saveExpenseReview,
  type Expense,
  type ExpenseRating,
  type ExpenseReview,
} from '@/lib/money';
import { isPendingId } from '@/lib/outbox';
import type { Member } from '@/lib/trips';
import { moneyChanged, useMoney } from '@/lib/use-money';
import { useTrip } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

/** 지출 후기. 먹은 것, 산 것마다 각자 한마디를 남긴다. 메이트끼리만 본다. 사진은 넣지 않는다. */
export default function ExpenseReviewScreen() {
  const params = useLocalSearchParams<{ id: string; expense: string }>();
  const router = useRouter();
  const { theme } = useAppTheme();
  const { trip, me, loaded: tripLoaded } = useTrip(params.id);
  const money = useMoney(params.id);
  const expense = money.expenses.find((e) => e.id === params.expense);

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
  if (!expense)
    return center(money.loaded || money.status === 'error' ? '지워진 지출이에요' : null);
  if (isPendingId(expense.id)) {
    return center('아직 서버에 올라가지 않은 지출이에요. 인터넷에 연결된 뒤에 후기를 남겨 주세요.');
  }

  const reviews = money.expenseReviews.filter((review) => review.expenseId === expense.id);
  const date = parseKey(expense.spentOn);

  return (
    <ReviewForm
      key={expense.id}
      expense={expense}
      detail={[
        `${date.month + 1}월 ${date.day}일 ${weekdayName(expense.spentOn)}`,
        categoryLabel(expense.category),
        formatMoney(expense.amount, trip.currency),
      ].join(' · ')}
      members={trip.members}
      me={me}
      mine={reviews.find((review) => review.userId === me.userId)}
      others={reviews.filter((review) => review.userId !== me.userId)}
      onDone={() => router.back()}
    />
  );
}

type FormProps = {
  expense: Expense;
  detail: string;
  members: Member[];
  me: Member;
  mine?: ExpenseReview;
  others: ExpenseReview[];
  onDone: () => void;
};

function ReviewForm({ expense, detail, members, me, mine, others, onDone }: FormProps) {
  const options = expenseRatings(expense.category);
  const [rating, setRating] = useState<ExpenseRating | null>(mine?.rating ?? null);
  const [comment, setComment] = useState(mine?.comment ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!rating) {
      return setError(`${options.map((o) => o.label).join(', ')} 중에 하나를 골라 주세요.`);
    }
    setError(null);
    setBusy(true);
    try {
      await saveExpenseReview(expense, me.userId, rating, comment);
      onDone();
      await moneyChanged(expense.tripId);
    } catch (e) {
      setError(e instanceof Error ? e.message : '저장하지 못했어요. 다시 해 주세요.');
      setBusy(false);
    }
  };

  const remove = async () => {
    const ok = await confirm(
      '내 후기를 지울까요?',
      `"${expense.title}"에 남긴 내 후기를 지워요.`,
      '지우기',
    );
    if (!ok) return;
    setBusy(true);
    try {
      await deleteExpenseReview(expense.id, me.userId);
      onDone();
      await moneyChanged(expense.tripId);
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
            {expense.title}
          </Text>
          <Text style={styles.sub}>{detail}</Text>
        </View>

        {others.map((review) => {
          const writer = members.find((m) => m.userId === review.userId);
          return (
            <View key={review.userId} style={styles.other}>
              <Avatar name={writer?.nickname ?? '?'} size={32} />
              <View style={styles.otherText}>
                <Text style={styles.otherTitle}>
                  {writer?.nickname ?? '나간 메이트'} ·{' '}
                  {expenseRatingLabel(review.rating, expense.category)}
                </Text>
                {!!review.comment && <Text style={styles.otherComment}>{review.comment}</Text>}
              </View>
            </View>
          );
        })}

        <View style={styles.group}>
          <Label>내 후기</Label>
          <View style={styles.chips} accessibilityRole="radiogroup">
            {options.map((option) => (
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
          placeholder={
            expense.category === 'food' ? '국물이 진해서 또 오고 싶은 집' : '값에 비해 괜찮았음'
          }
          maxLength={200}
          multiline
          style={styles.comment}
        />

        <Text style={styles.sub}>후기는 메이트끼리만 봐요. 여행이 끝나면 돌아보기에 모여요.</Text>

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
