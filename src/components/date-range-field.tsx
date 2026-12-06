import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Label } from '@/components/form';
import { MonthCalendar } from '@/components/month-calendar';
import {
  diffDays,
  formatDateWithWeekday,
  parseKey,
  stayLabel,
  todayKey,
  type DateKey,
} from '@/lib/dates';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

export type DateRange = { start: DateKey | null; end: DateKey | null };

type Props = {
  value: DateRange;
  onChange: (next: DateRange) => void;
  /** 날짜를 아직 못 정했다고 표시했는지 */
  undecided: boolean;
  onChangeUndecided: (next: boolean) => void;
};

/** 가는 날과 오는 날. 칸을 누르면 달력이 펼쳐지고, 가는 날 다음에 오는 날을 누른다. */
export function DateRangeField({ value, onChange, undecided, onChangeUndecided }: Props) {
  const { theme } = useAppTheme();
  const today = todayKey();
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(() => {
    const { year, month } = parseKey(value.start ?? today);
    return { year, month };
  });

  const pick = (key: DateKey) => {
    // 처음이거나 이미 둘 다 골랐으면 가는 날부터 다시 고른다.
    if (!value.start || value.end || key < value.start) {
      onChange({ start: key, end: null });
      return;
    }
    onChange({ start: value.start, end: key });
    setOpen(false);
  };

  const waitingFor = !value.start || value.end ? 'start' : 'end';

  let summary: string | null = null;
  if (value.start && value.end) {
    const left = diffDays(today, value.start);
    const when = left > 0 ? `오늘부터 ${left}일 남음` : left === 0 ? '오늘 출발' : '이미 지난 날짜';
    summary = `${stayLabel(value.start, value.end)} · ${when}`;
  } else if (value.start) {
    summary = '오는 날을 눌러 주세요 (당일이면 같은 날을 한 번 더)';
  }

  return (
    <View style={styles.wrap}>
      {!undecided && (
        <>
          <View style={styles.row}>
            <View style={styles.half}>
              <Label>가는 날</Label>
              <Pressable
                style={[
                  styles.box,
                  open && waitingFor === 'start' && { borderColor: theme.accent, borderWidth: 2 },
                ]}
                onPress={() => setOpen((v) => !v)}
                accessibilityRole="button"
                accessibilityLabel={`가는 날 ${value.start ? formatDateWithWeekday(value.start) : '고르기'}`}>
                <Text style={[styles.boxText, !value.start && styles.placeholder]}>
                  {value.start ? formatDateWithWeekday(value.start) : '고르기'}
                </Text>
              </Pressable>
            </View>
            <View style={styles.half}>
              <Label>오는 날</Label>
              <Pressable
                style={[
                  styles.box,
                  open && waitingFor === 'end' && { borderColor: theme.accent, borderWidth: 2 },
                ]}
                onPress={() => setOpen((v) => !v)}
                accessibilityRole="button"
                accessibilityLabel={`오는 날 ${value.end ? formatDateWithWeekday(value.end) : '고르기'}`}>
                <Text style={[styles.boxText, !value.end && styles.placeholder]}>
                  {value.end ? formatDateWithWeekday(value.end) : '고르기'}
                </Text>
              </Pressable>
            </View>
          </View>

          {summary && <Text style={styles.summary}>{summary}</Text>}

          {open && (
            <View style={styles.calendar}>
              <MonthCalendar
                year={shown.year}
                month={shown.month}
                onChangeMonth={(year, month) => setShown({ year, month })}
                today={today}
                selection={value}
                onPressDay={pick}
              />
            </View>
          )}
        </>
      )}

      <Pressable
        style={styles.check}
        onPress={() => {
          const next = !undecided;
          onChangeUndecided(next);
          if (next) setOpen(false);
        }}
        accessibilityRole="checkbox"
        accessibilityLabel="날짜는 아직 못 정했어요"
        accessibilityState={{ checked: undecided }}>
        <View
          style={[
            styles.checkBox,
            undecided && { backgroundColor: theme.accent, borderColor: theme.accent },
          ]}>
          {undecided && <Text style={[styles.checkMark, { color: theme.onAccent }]}>✓</Text>}
        </View>
        <Text style={styles.checkLabel}>날짜는 아직 못 정했어요</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  row: { flexDirection: 'row', gap: 12 },
  half: { flex: 1, gap: 6 },
  box: {
    height: 48,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: base.border,
    borderRadius: 12,
    backgroundColor: base.card,
    justifyContent: 'center',
  },
  boxText: { fontSize: 14, color: base.ink },
  placeholder: { color: '#8A94A3' },
  summary: { fontSize: 13, color: base.sub },
  calendar: {
    paddingTop: 2,
    paddingHorizontal: 8,
    paddingBottom: 8,
    borderRadius: 16,
    backgroundColor: base.card,
  },
  check: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  checkBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: base.border,
    backgroundColor: base.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: { fontSize: 14, fontWeight: '700', lineHeight: 18 },
  checkLabel: { fontSize: 14, color: base.ink },
});
