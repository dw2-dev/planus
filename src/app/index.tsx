import { Link } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConnectionNotice } from '@/components/connection-notice';
import { ErrorBox, SecondaryButton } from '@/components/form';
import { MonthCalendar, type CalendarBar } from '@/components/month-calendar';
import { Peanut, SettingsIcon } from '@/components/peanut';
import { TripCard } from '@/components/trip-card';
import { diffDays, parseKey, todayKey, tripPhase, type DateKey } from '@/lib/dates';
import { PEANUT_HELLO_KEY, usePrefOn } from '@/lib/prefs';
import { useSession } from '@/lib/session';
import type { Trip } from '@/lib/trips';
import { splitTrips, useTrips } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

const steps = [
  { title: '여행 만들기', detail: '이름 · 날짜 · 달력 색' },
  { title: '메이트 초대', detail: '코드만 보내면 가입 없이 참여' },
  { title: '같이 체크', detail: '할 일 · 짐 · 일정 · 정산' },
];

/** 피넛 옆 말풍선에 넣을 두 줄 */
function greeting(upcoming: Trip[], today: DateKey): { title: string; detail: string } {
  const next = upcoming.find((trip) => trip.startDate && trip.endDate);
  if (!next || !next.startDate || !next.endDate) {
    if (upcoming.length > 0) {
      return { title: '날짜를 정하면 달력에 표시돼요', detail: '여행을 열어 날짜를 넣어 보세요.' };
    }
    return { title: '다음 여행은 어디로 갈까요?', detail: '새 여행을 만들면 여기서 같이 챙겨요.' };
  }

  const detail =
    next.members.length > 1 ? '준비할 것은 메이트와 여기서 같이 챙겨요.' : '메이트를 초대하면 같이 챙길 수 있어요.';

  if (tripPhase(next.startDate, next.endDate, today) === 'ongoing') {
    return { title: `${next.name} ${diffDays(next.startDate, today) + 1}일차예요`, detail };
  }
  const left = diffDays(today, next.startDate);
  return { title: `${next.name}까지 ${left}일 남았어요`, detail };
}

/**
 * 홈(시안 01, 24). 여행이 없으면 시작 안내를, 있으면 달력과 다가오는 여행 목록을 보여 준다.
 * 할 일 알림 카드는 할 일을 만드는 단계에서 붙인다.
 */
export default function HomeScreen() {
  const { theme } = useAppTheme();
  const { session } = useSession();
  const { trips, status, error, loaded, refresh } = useTrips();
  const today = todayKey();
  const { upcoming, past } = splitTrips(trips, today);

  // 달력이 보여 주는 달. 직접 넘기기 전에는 가장 가까운 여행의 달(없으면 이번 달)을 따른다.
  const [picked, setPicked] = useState<{ year: number; month: number } | null>(null);
  const nearest = upcoming.find((trip) => trip.startDate);
  const anchor = parseKey(
    nearest?.startDate && nearest.startDate > today ? nearest.startDate : today,
  );
  const shown = picked ?? { year: anchor.year, month: anchor.month };

  const bars: CalendarBar[] = trips.flatMap((trip) =>
    trip.startDate && trip.endDate
      ? [{ key: trip.id, label: trip.name, color: trip.color, start: trip.startDate, end: trip.endDate }]
      : [],
  );

  const connected = session.status === 'ready';
  const waiting = session.status === 'loading' || (connected && !loaded && status !== 'error');
  // 처음 불러오기부터 실패하면 여행이 없는지 알 수 없으니 "아직 여행이 없어요"를 보여 주지 않는다.
  const empty = trips.length === 0 && !(connected && status === 'error' && !loaded);
  const hasTrips = trips.length > 0;
  const message = greeting(upcoming, today);
  const helloOn = usePrefOn(PEANUT_HELLO_KEY);

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Text style={styles.logo} accessibilityRole="header">
          planus
        </Text>
        <View style={styles.headerActions}>
          <Link href="/settings" asChild>
            <Pressable style={styles.iconButton} accessibilityRole="button" accessibilityLabel="설정">
              <SettingsIcon color={base.ink} />
            </Pressable>
          </Link>
          <Link href="/trips/new" asChild>
            <Pressable
              style={StyleSheet.flatten([styles.pill, { backgroundColor: theme.accent }])}
              accessibilityRole="button">
              <Text style={[styles.pillLabel, { color: theme.onAccent }]}>+ 새 여행</Text>
            </Pressable>
          </Link>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <ConnectionNotice />

        {connected && status === 'error' && (
          <View style={styles.errorWrap}>
            <ErrorBox message={error} />
            <SecondaryButton label="다시 불러오기" onPress={refresh} />
          </View>
        )}

        {waiting && (
          <View style={styles.waiting}>
            <ActivityIndicator color={theme.accentText} />
            <Text style={styles.waitingLabel}>여행을 불러오는 중</Text>
          </View>
        )}

        {/* 피넛 인사말: 여행이 있든 없든 맨 위에 둔다. 설정에서 끌 수 있다. */}
        {!waiting && (hasTrips || empty) && helloOn && (
          <View style={styles.hello}>
            <Peanut />
            <View style={[styles.bubble, { backgroundColor: theme.tint }]}>
              <View style={[styles.bubbleTail, { backgroundColor: theme.tint }]} />
              <Text style={styles.bubbleTitle}>{message.title}</Text>
              <Text style={styles.bubbleDetail}>{message.detail}</Text>
            </View>
          </View>
        )}

        {!waiting && empty && (
          <View style={styles.calendar}>
            <MonthCalendar
              year={shown.year}
              month={shown.month}
              onChangeMonth={(year, month) => setPicked({ year, month })}
              today={today}
            />
            <Text style={styles.calendarNote}>
              오늘은 {parseKey(today).month + 1}월 {parseKey(today).day}일 · 여행을 만들면 여기에 색으로
              표시돼요
            </Text>
          </View>
        )}

        {!waiting && empty && (
          <View style={styles.card}>
            <View>
              <Text style={styles.cardTitle}>아직 여행이 없어요</Text>
              <Text style={styles.cardText}>
                준비할 것, 일정, 쓴 돈을 메이트와 한곳에서 챙겨요.
              </Text>
            </View>

            <View style={styles.steps}>
              {steps.map((step, index) => (
                <View key={step.title} style={styles.step}>
                  <View style={[styles.stepNumber, { backgroundColor: theme.tint }]}>
                    <Text style={[styles.stepNumberLabel, { color: theme.accentText }]}>
                      {index + 1}
                    </Text>
                  </View>
                  <Text style={styles.stepTitle}>
                    {step.title} <Text style={styles.stepDetail}>{step.detail}</Text>
                  </Text>
                </View>
              ))}
            </View>

            <Link href="/trips/new" asChild>
              <Pressable
                style={StyleSheet.flatten([styles.primary, { backgroundColor: theme.accent }])}
                accessibilityRole="button">
                <Text style={[styles.primaryLabel, { color: theme.onAccent }]}>첫 여행 만들기</Text>
              </Pressable>
            </Link>
          </View>
        )}

        {!waiting && hasTrips && (
          <>
            <View style={styles.calendar}>
              <MonthCalendar
                year={shown.year}
                month={shown.month}
                onChangeMonth={(year, month) => setPicked({ year, month })}
                today={today}
                bars={bars}
              />
            </View>

            <View style={styles.listHeader}>
              <Text style={styles.listTitle} accessibilityRole="header">
                다가오는 여행 {upcoming.length}
              </Text>
              {past.length > 0 && (
                <Link href="/trips/past" asChild>
                  <Pressable style={styles.pastLink} accessibilityRole="button">
                    <Text style={[styles.pastLinkLabel, { color: theme.accentText }]}>
                      지난 여행 {past.length} ›
                    </Text>
                  </Pressable>
                </Link>
              )}
            </View>

            {upcoming.map((trip) => (
              <TripCard key={trip.id} trip={trip} today={today} />
            ))}

            {upcoming.length === 0 && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>다가오는 여행이 없어요</Text>
                <Text style={styles.cardText}>
                  {'위의 "+ 새 여행"으로 다음 여행을 만들어 보세요.'}
                </Text>
              </View>
            )}
          </>
        )}

        <Link href="/join" asChild>
          <Pressable
            style={StyleSheet.flatten([styles.invite, { backgroundColor: theme.tint }])}
            accessibilityRole="button">
            <View style={styles.inviteText}>
              <Text style={styles.inviteTitle}>초대 코드를 받았나요?</Text>
              <Text style={styles.inviteDetail}>코드와 닉네임만 넣으면 바로 함께해요</Text>
            </View>
            <Text style={[styles.chevron, { color: theme.accentText }]}>›</Text>
          </Pressable>
        </Link>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 10,
  },
  logo: { fontSize: 24, fontWeight: '700', color: base.ink },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pill: { minHeight: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center' },
  pillLabel: { fontSize: 14, fontWeight: '500' },
  content: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 24, gap: 12 },
  errorWrap: { gap: 8 },
  waiting: { alignItems: 'center', gap: 8, paddingVertical: 40 },
  waitingLabel: { fontSize: 13, color: base.sub },
  card: { backgroundColor: base.card, borderRadius: 20, padding: 16, gap: 12 },
  cardTitle: { fontSize: 17, fontWeight: '700', color: base.ink },
  cardText: { marginTop: 2, fontSize: 13, color: base.sub },
  steps: { gap: 8 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepNumber: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumberLabel: { fontSize: 13, fontWeight: '700' },
  stepTitle: { flex: 1, fontSize: 14, fontWeight: '700', color: base.ink },
  stepDetail: { fontSize: 12, fontWeight: '400', color: base.sub },
  primary: { minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  primaryLabel: { fontSize: 16, fontWeight: '700' },
  hello: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bubble: { flex: 1, minWidth: 0, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 16 },
  bubbleTail: {
    position: 'absolute',
    left: -5,
    top: '50%',
    width: 12,
    height: 12,
    marginTop: -6,
    borderRadius: 2,
    transform: [{ rotate: '45deg' }],
  },
  bubbleTitle: { fontSize: 14, fontWeight: '700', color: base.ink },
  bubbleDetail: { fontSize: 12, color: base.sub },
  calendar: {
    paddingTop: 6,
    paddingHorizontal: 12,
    paddingBottom: 12,
    borderRadius: 20,
    backgroundColor: base.card,
  },
  calendarNote: { paddingTop: 6, fontSize: 12, color: base.sub },
  listHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
    marginVertical: -8,
  },
  listTitle: { fontSize: 14, fontWeight: '700', color: base.sub },
  pastLink: { minHeight: 44, justifyContent: 'center' },
  pastLinkLabel: { fontSize: 13, fontWeight: '500' },
  invite: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
  },
  inviteText: { flex: 1 },
  inviteTitle: { fontSize: 14, fontWeight: '700', color: base.ink },
  inviteDetail: { fontSize: 12, color: base.sub },
  chevron: { fontSize: 20 },
});
