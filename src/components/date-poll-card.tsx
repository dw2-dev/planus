import { Link } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MonthCalendar } from '@/components/month-calendar';
import {
  answered,
  candidates,
  dayNotes,
  daysOf,
  peopleByDay,
  peopleLine,
  rangeLine,
} from '@/lib/date-poll';
import { parseKey, todayKey } from '@/lib/dates';
import type { Trip } from '@/lib/trips';
import { useDatePoll } from '@/lib/use-date-poll';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

/**
 * 날짜를 못 정한 여행의 개요 맨 위에 두는 달력.
 * 메이트마다 고른 가능한 날짜가 몇 명씩 겹치는지 보여 주고, 누르면 날짜 정하기 화면으로 간다.
 */
export function DatePollCard({ trip, myId }: { trip: Trip; myId: string | undefined }) {
  const { theme } = useAppTheme();
  const poll = useDatePoll(trip.id);
  const today = todayKey();
  const memberIds = trip.members.map((m) => m.userId);

  const byDay = peopleByDay(poll.days, memberIds, today);
  const done = answered(poll.days, memberIds, today);
  const best = candidates(poll.days, memberIds, today, 1)[0];
  const mine = myId ? daysOf(poll.days, myId) : [];
  const iAnswered = !!myId && done.has(myId);

  // 직접 넘기기 전에는 누가 고른 가장 이른 날의 달(없으면 이번 달)을 보여 준다.
  const [pickedMonth, setPickedMonth] = useState<{ year: number; month: number } | null>(null);
  const anchor = parseKey([...byDay.keys()].sort()[0] ?? today);
  const shown = pickedMonth ?? { year: anchor.year, month: anchor.month };

  let line: string;
  if (!poll.loaded) line = poll.status === 'error' ? '날짜를 불러오지 못했어요' : '불러오는 중…';
  else if (done.size === 0) line = '갈 수 있는 날을 고르면 겹치는 날을 찾아 줘요';
  else if (best)
    line = `${rangeLine(best.start, best.end)} · ${peopleLine(best.userIds, trip.members)}`;
  else line = '아직 겹치는 날이 없어요';

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.title}>언제 갈까요?</Text>
        <Text style={styles.count}>
          {memberIds.length > 1
            ? `${memberIds.length}명 중 ${done.size}명이 골랐어요`
            : iAnswered
              ? `${mine.filter((day) => day >= today).length}일 골랐어요`
              : '아직 안 골랐어요'}
        </Text>
      </View>

      <MonthCalendar
        year={shown.year}
        month={shown.month}
        onChangeMonth={(year, month) => setPickedMonth({ year, month })}
        today={today}
        minDay={today}
        dayNotes={dayNotes(byDay, memberIds.length)}
        pickedDays={new Set(mine)}
      />

      <Text style={styles.line} numberOfLines={2}>
        {best && done.size > 0 ? '가장 많이 겹치는 날 · ' : ''}
        {line}
      </Text>

      <Link href={{ pathname: '/trips/[id]/dates', params: { id: trip.id } }} asChild>
        <Pressable
          style={StyleSheet.flatten([styles.button, { backgroundColor: theme.accent }])}
          accessibilityRole="button"
          accessibilityLabel={iAnswered ? '날짜 보고 정하기' : '내가 되는 날 고르기'}>
          <Text style={[styles.buttonLabel, { color: theme.onAccent }]}>
            {iAnswered ? '날짜 보고 정하기' : '내가 되는 날 고르기'}
          </Text>
        </Pressable>
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: base.card,
    borderRadius: 20,
    paddingTop: 14,
    paddingHorizontal: 12,
    paddingBottom: 12,
    gap: 8,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  title: { fontSize: 15, fontWeight: '700', color: base.ink },
  count: { fontSize: 12, color: base.sub },
  line: { paddingHorizontal: 4, fontSize: 13, lineHeight: 19, color: base.sub },
  button: { minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  buttonLabel: { fontSize: 15, fontWeight: '700' },
});
