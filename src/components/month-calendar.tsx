import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatShortRange, parseKey, toKey, type DateKey } from '@/lib/dates';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

export type CalendarBar = {
  key: string;
  label: string;
  color: string;
  start: DateKey;
  end: DateKey;
};

type Props = {
  year: number;
  /** 0부터(1월이 0) */
  month: number;
  onChangeMonth: (year: number, month: number) => void;
  today: DateKey;
  /** 여행 기간 막대(홈 달력) */
  bars?: CalendarBar[];
  /** 고른 기간(날짜 고르기) */
  selection?: { start: DateKey | null; end: DateKey | null };
  /** 주면 날짜를 누를 수 있다 */
  onPressDay?: (key: DateKey) => void;
  /** 하루씩 따로 고른 날(가능한 날짜 고르기). 동그라미로 칠한다. */
  pickedDays?: ReadonlySet<DateKey>;
  /** 날짜 아래에 붙이는 작은 글자(그날 되는 사람 수). strong이면 칸을 옅게 칠한다(모두 되는 날). */
  dayNotes?: ReadonlyMap<DateKey, { text: string; strong?: boolean }>;
  /** 이 날보다 앞은 흐리게 보이고 누를 수 없다 */
  minDay?: DateKey;
};

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/**
 * 한 달 달력. 홈에서는 여행 기간을 막대로 보여 주고, 날짜 고르기에서는 누른 기간을 칠한다.
 * 가능한 날짜 고르기에서는 하루씩 고른 날과 그날 되는 사람 수를 같이 보여 준다.
 */
export function MonthCalendar({
  year,
  month,
  onChangeMonth,
  today,
  bars = [],
  selection,
  onPressDay,
  pickedDays,
  dayNotes,
  minDay,
}: Props) {
  const { theme } = useAppTheme();

  const firstWeekday = new Date(Date.UTC(year, month, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const cells: (number | null)[] = [
    ...Array<null>(firstWeekday).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));

  const monthStart = toKey(year, month, 1);
  const monthEnd = toKey(year, month, daysInMonth);
  const visibleBars = bars.filter((bar) => bar.start <= monthEnd && bar.end >= monthStart);

  const step = (delta: number) => {
    const next = parseKey(toKey(year, month + delta, 1));
    onChangeMonth(next.year, next.month);
  };

  // 날짜 아래에 글자를 붙일 때는 그만큼 칸을 키운다.
  const cellHeight = dayNotes ? 48 : onPressDay ? 44 : 40;

  return (
    <View>
      <View style={styles.header}>
        <Pressable
          style={styles.arrow}
          onPress={() => step(-1)}
          accessibilityRole="button"
          accessibilityLabel="이전 달">
          <Text style={styles.arrowLabel}>‹</Text>
        </Pressable>
        <Text style={styles.title} accessibilityRole="header">
          {year}년 {month + 1}월
        </Text>
        <Pressable
          style={styles.arrow}
          onPress={() => step(1)}
          accessibilityRole="button"
          accessibilityLabel="다음 달">
          <Text style={styles.arrowLabel}>›</Text>
        </Pressable>
      </View>

      <View style={styles.week}>
        {WEEKDAYS.map((name, index) => (
          <Text key={name} style={[styles.weekday, index === 0 && styles.sunday]}>
            {name}
          </Text>
        ))}
      </View>

      {weeks.map((week, weekIndex) => (
        <View key={weekIndex} style={styles.week}>
          {week.map((day, column) => {
            if (day === null) return <View key={column} style={{ flex: 1, height: cellHeight }} />;

            const key = toKey(year, month, day);
            const dayBars = visibleBars.filter((bar) => bar.start <= key && key <= bar.end);
            const isStart = selection?.start === key;
            const isEnd = selection?.end === key;
            const picked = isStart || isEnd || !!pickedDays?.has(key);
            const note = dayNotes?.get(key);
            const tooEarly = !!minDay && key < minDay;
            const between =
              !!selection?.start && !!selection.end && selection.start < key && key < selection.end;
            const isToday = key === today;

            const number = (
              <View
                style={[
                  styles.numberWrap,
                  isToday && !picked && { backgroundColor: theme.tint },
                  picked && { backgroundColor: theme.accent },
                ]}>
                <Text
                  style={[
                    styles.number,
                    column === 0 && styles.sunday,
                    (dayBars.length > 0 || isToday) && styles.bold,
                    picked && { color: theme.onAccent, fontWeight: '700' },
                    tooEarly && !picked && styles.faded,
                  ]}>
                  {day}
                </Text>
              </View>
            );

            const noteLine = dayNotes && (
              <Text
                style={[
                  styles.note,
                  note?.strong && { color: theme.accentText, fontWeight: '700' },
                ]}
                numberOfLines={1}>
                {note?.text ?? ' '}
              </Text>
            );

            const marks = (
              <View style={styles.bars}>
                {dayBars.slice(0, 2).map((bar) => (
                  <View
                    key={bar.key}
                    style={[
                      dayBars.length > 1 ? styles.barThin : styles.bar,
                      { backgroundColor: bar.color },
                      bar.start === key && styles.barStart,
                      bar.end === key && styles.barEnd,
                    ]}
                  />
                ))}
              </View>
            );

            const cellStyle = [
              styles.cell,
              { height: cellHeight },
              (between || note?.strong) && { backgroundColor: theme.tint },
              note?.strong && !between && styles.strongCell,
            ];

            if (!onPressDay) {
              return (
                <View key={column} style={[cellStyle, dayNotes && styles.pressCell]}>
                  {number}
                  {noteLine}
                  {!dayNotes && marks}
                </View>
              );
            }

            return (
              <Pressable
                key={column}
                style={[cellStyle, styles.pressCell]}
                onPress={() => onPressDay(key)}
                disabled={tooEarly}
                accessibilityRole="button"
                accessibilityLabel={`${month + 1}월 ${day}일${note ? `, ${note.text}` : ''}`}
                accessibilityState={{ selected: picked, disabled: tooEarly }}>
                {number}
                {noteLine}
              </Pressable>
            );
          })}
        </View>
      ))}

      {visibleBars.length > 0 && (
        <View style={styles.legend}>
          {visibleBars.map((bar) => (
            <View key={bar.key} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: bar.color }]} />
              <Text style={styles.legendLabel} numberOfLines={1}>
                {bar.label} {formatShortRange(bar.start, bar.end)}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  arrowLabel: { fontSize: 22, color: base.sub },
  title: { fontSize: 16, fontWeight: '700', color: base.ink },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', fontSize: 12, color: base.sub, paddingBottom: 4 },
  sunday: { color: base.danger },
  cell: { flex: 1, alignItems: 'stretch', paddingTop: 3 },
  pressCell: { justifyContent: 'center', paddingTop: 0 },
  numberWrap: {
    alignSelf: 'center',
    minWidth: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  number: { fontSize: 14, color: base.ink },
  bold: { fontWeight: '700' },
  faded: { color: '#B6BDC8' },
  note: { fontSize: 10, lineHeight: 13, textAlign: 'center', color: base.sub },
  strongCell: { borderRadius: 10 },
  bars: { marginTop: 1, gap: 1 },
  bar: { height: 6 },
  barThin: { height: 3 },
  barStart: { borderTopLeftRadius: 3, borderBottomLeftRadius: 3 },
  barEnd: { borderTopRightRadius: 3, borderBottomRightRadius: 3 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, rowGap: 4, paddingTop: 6 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6, maxWidth: '100%' },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendLabel: { fontSize: 12, color: base.sub, flexShrink: 1 },
});
