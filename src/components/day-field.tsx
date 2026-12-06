import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Chip } from '@/components/controls';
import { Label } from '@/components/form';
import { MonthCalendar } from '@/components/month-calendar';
import {
  addDays,
  diffDays,
  formatDateWithWeekday,
  parseKey,
  todayKey,
  type DateKey,
} from '@/lib/dates';
import { base } from '@/theme/themes';

type Props = {
  label: string;
  value: DateKey;
  onChange: (date: DateKey) => void;
  trip: { startDate: DateKey | null; endDate: DateKey | null };
};

/** 여행 날짜 안이면 '2일차', 밖이면 '여행 전' / '여행 뒤'. 날짜를 안 정한 여행은 빈 글자 */
export function tripDayLabel(
  trip: { startDate: DateKey | null; endDate: DateKey | null },
  date: DateKey,
): string {
  if (!trip.startDate || !trip.endDate) return '';
  if (date < trip.startDate) return '여행 전';
  if (date > trip.endDate) return '여행 뒤';
  return `${diffDays(trip.startDate, date) + 1}일차`;
}

/** 2. 12 */
function monthDay(date: DateKey): string {
  const { month, day } = parseKey(date);
  return `${month + 1}. ${day}`;
}

/** 날짜 하나 고르기. 오늘과 여행 날들은 알약으로 바로 고르고, 다른 날은 달력에서 고른다. */
export function DayField({ label, value, onChange, trip }: Props) {
  const today = todayKey();

  const quick: { date: DateKey; label: string }[] = [];
  if (trip.startDate && trip.endDate) {
    const days = diffDays(trip.startDate, trip.endDate) + 1;
    // 긴 여행은 알약이 너무 많아지니 달력으로 고르게 한다.
    if (days <= 10) {
      for (let i = 0; i < days; i += 1) {
        const date = addDays(trip.startDate, i);
        quick.push({ date, label: `${i + 1}일차 ${monthDay(date)}` });
      }
    }
  }
  const todayInQuick = quick.find((q) => q.date === today);
  if (todayInQuick) todayInQuick.label = `오늘 · ${todayInQuick.label}`;
  else quick.unshift({ date: today, label: `오늘 ${monthDay(today)}` });

  const [calendar, setCalendar] = useState(() => !quick.some((q) => q.date === value));
  const [shown, setShown] = useState(() => {
    const { year, month } = parseKey(value);
    return { year, month };
  });

  const dayLabel = tripDayLabel(trip, value);

  return (
    <View style={styles.group}>
      <Label>{label}</Label>
      <View style={styles.chips} accessibilityRole="radiogroup">
        {quick.map((q) => (
          <Chip
            key={q.date}
            label={q.label}
            selected={!calendar && value === q.date}
            onPress={() => {
              setCalendar(false);
              onChange(q.date);
            }}
          />
        ))}
        <Chip label="다른 날" selected={calendar} onPress={() => setCalendar(true)} />
      </View>
      {calendar && (
        <View style={styles.calendar}>
          <MonthCalendar
            year={shown.year}
            month={shown.month}
            onChangeMonth={(year, month) => setShown({ year, month })}
            today={today}
            selection={{ start: value, end: value }}
            onPressDay={onChange}
          />
        </View>
      )}
      <Text style={styles.line}>
        {formatDateWithWeekday(value)}
        {dayLabel ? ` · ${dayLabel}` : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  calendar: { backgroundColor: base.card, borderRadius: 16, padding: 12 },
  line: { fontSize: 12, color: base.sub },
});
