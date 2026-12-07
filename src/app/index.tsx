import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConnectionNotice } from '@/components/connection-notice';
import { OfflineNotice } from '@/components/offline-notice';
import { DeadlineCard } from '@/components/deadline-card';
import { ErrorBox, SecondaryButton } from '@/components/form';
import { HomeMap } from '@/components/home-map';
import { HomeStart } from '@/components/home-start';
import { HomeTabs, type HomeTab } from '@/components/home-tabs';
import { MonthCalendar, type CalendarBar } from '@/components/month-calendar';
import { SettingsIcon } from '@/components/peanut';
import { PeanutNote } from '@/components/peanut-note';
import { TripCard } from '@/components/trip-card';
import { diffDays, parseKey, todayKey, tripPhase, type DateKey } from '@/lib/dates';
import { PEANUT_HELLO_KEY, REMINDERS_KEY, usePrefOn, usePrefValue } from '@/lib/prefs';
import { syncReminders, useReminderTap } from '@/lib/reminders';
import { planReminders } from '@/lib/reminders-plan';
import { nearestDeadline } from '@/lib/prep';
import { newMates, syncSeenTrips, useSeenMates } from '@/lib/seen-mates';
import { useSession } from '@/lib/session';
import type { Member, Trip } from '@/lib/trips';
import { useOpenTodos } from '@/lib/use-open-todos';
import { splitTrips, useTrips } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

/** 피넛 옆 말풍선에 넣을 두 줄 */
function greeting(
  upcoming: Trip[],
  today: DateKey,
  joined: { trip: Trip; mates: Member[] } | undefined,
): { title: string; detail: string } {
  // 메이트가 새로 들어왔으면 그 소식이 먼저다. 그 여행을 열면 다음부터는 안 나온다.
  if (joined) {
    const [first, ...rest] = joined.mates;
    const who =
      rest.length > 0 ? `${first.nickname} 님 외 ${rest.length}명` : `${first.nickname} 님`;
    return {
      title: `${who}이 들어왔어요`,
      detail: `${joined.trip.name} · 이제 같이 챙길 수 있어요.`,
    };
  }

  const next = upcoming.find((trip) => trip.startDate && trip.endDate);
  if (!next || !next.startDate || !next.endDate) {
    if (upcoming.length > 0) {
      return { title: '날짜를 정하면 달력에 표시돼요', detail: '여행을 열어 날짜를 넣어 보세요.' };
    }
    return { title: '다음 여행은 어디로 갈까요?', detail: '새 여행을 만들면 여기서 같이 챙겨요.' };
  }

  const detail =
    next.members.length > 1
      ? '준비할 것은 메이트와 여기서 같이 챙겨요.'
      : '메이트를 초대하면 같이 챙길 수 있어요.';

  if (tripPhase(next.startDate, next.endDate, today) === 'ongoing') {
    return { title: `${next.name} ${diffDays(next.startDate, today) + 1}일차예요`, detail };
  }
  const left = diffDays(today, next.startDate);
  return { title: `${next.name}까지 ${left}일 남았어요`, detail };
}

/**
 * 홈(시안 01, 24). 아래 메뉴로 시작 | 목록 | 지도를 오간다.
 * 여행이 없으면 "시작"이, 하나라도 있으면 "목록"(달력과 다가오는 여행)이 먼저 보인다.
 * 새 여행 만들기와 초대 코드 넣기는 "시작"에만 둔다.
 * 마감이 가까운 할 일이 있으면 달력 위에 카드 하나로 알린다.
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
      ? [
          {
            key: trip.id,
            label: trip.name,
            color: trip.color,
            start: trip.startDate,
            end: trip.endDate,
          },
        ]
      : [],
  );

  const connected = session.status === 'ready';
  const waiting = session.status === 'loading' || (connected && !loaded && status !== 'error');
  // 처음 불러오기부터 실패하면 여행이 없는지 알 수 없으니 "아직 여행이 없어요"를 보여 주지 않는다.
  const empty = trips.length === 0 && !(connected && status === 'error' && !loaded);
  const hasTrips = trips.length > 0;
  const helloOn = usePrefOn(PEANUT_HELLO_KEY);

  // 아래 메뉴. 직접 고르기 전에는 여행이 있으면 "목록", 없으면 "시작"을 보여 준다.
  const [pickedTab, setPickedTab] = useState<HomeTab | null>(null);
  const tab: HomeTab = pickedTab ?? (hasTrips || !empty ? 'trips' : 'start');
  // 여행이 있는지 아직 모를 때는 어느 쪽도 먼저 보여 주지 않고 기다린다.
  const deciding = waiting && pickedTab === null;

  // 새로 들어온 메이트: 내가 본 메이트는 폰에만 적어 둔다.
  const userId = session.status === 'ready' ? session.userId : null;
  const seen = useSeenMates();
  useEffect(() => {
    if (loaded) syncSeenTrips(trips);
  }, [loaded, trips]);
  const joined = upcoming
    .map((trip) => ({ trip, mates: newMates(seen, trip, userId) }))
    .find((entry) => entry.mates.length > 0);
  const message = greeting(upcoming, today, joined);

  // 마감이 가까운 할 일 하나(지난 여행의 것은 알리지 않는다)
  const openTodos = useOpenTodos(connected);
  const deadline = nearestDeadline(
    openTodos ?? [],
    new Map(upcoming.map((trip) => [trip.id, trip.startDate])),
    today,
  );
  const deadlineTrip = deadline && upcoming.find((trip) => trip.id === deadline.todo.tripId);

  // 폰 알림: 켜 둔 사람만, 할 일과 여행을 다 읽은 뒤에 예약을 맞춘다(폰 안에서만 예약한다).
  const remindersOn = usePrefValue(REMINDERS_KEY) === 'on';
  useReminderTap();
  useEffect(() => {
    if (!remindersOn || !loaded || !openTodos || !userId) return;
    syncReminders(planReminders(openTodos, upcoming, userId, new Date()));
  }, [remindersOn, loaded, openTodos, upcoming, userId]);

  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: theme.background }]}
      edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <Text style={styles.logo} accessibilityRole="header">
          planus
        </Text>
        <Link href="/settings" asChild>
          <Pressable style={styles.iconButton} accessibilityRole="button" accessibilityLabel="설정">
            <SettingsIcon color={base.ink} />
          </Pressable>
        </Link>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <ConnectionNotice />
        <View style={styles.offline}>
          <OfflineNotice />
        </View>

        {connected && status === 'error' && (
          <View style={styles.errorWrap}>
            <ErrorBox message={error} />
            <SecondaryButton label="다시 불러오기" onPress={refresh} />
          </View>
        )}

        {!deciding && tab === 'start' && <HomeStart hasTrips={hasTrips} />}
        {!deciding && tab === 'map' && <HomeMap trips={trips} today={today} />}

        {(deciding || tab === 'trips') && (
          <>
            {waiting && (
              <View style={styles.waiting}>
                <ActivityIndicator color={theme.accentText} />
                <Text style={styles.waitingLabel}>여행을 불러오는 중</Text>
              </View>
            )}

            {/* 피넛 인사말: 여행이 있든 없든 맨 위에 둔다. 설정에서 끌 수 있다. */}
            {!waiting && (hasTrips || empty) && helloOn && (
              <PeanutNote title={message.title} text={message.detail} />
            )}

            {!waiting && hasTrips && deadline && deadlineTrip && (
              <DeadlineCard deadline={deadline} tripName={deadlineTrip.name} />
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
                  오늘은 {parseKey(today).month + 1}월 {parseKey(today).day}일 · 여행을 만들면
                  여기에 색으로 표시돼요
                </Text>
              </View>
            )}

            {!waiting && empty && (
              <View style={styles.card}>
                <View>
                  <Text style={styles.cardTitle}>아직 여행이 없어요</Text>
                  <Text style={styles.cardText}>
                    여행을 만들거나 초대 코드로 참가하면 여기에 모여요.
                  </Text>
                </View>
                <SecondaryButton label="시작하러 가기" onPress={() => setPickedTab('start')} />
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
                    <View>
                      <Text style={styles.cardTitle}>다가오는 여행이 없어요</Text>
                      <Text style={styles.cardText}>
                        {'아래 "시작"에서 다음 여행을 만들거나 초대 코드로 참가해요.'}
                      </Text>
                    </View>
                    <SecondaryButton label="시작하러 가기" onPress={() => setPickedTab('start')} />
                  </View>
                )}
              </>
            )}
          </>
        )}
      </ScrollView>

      <HomeTabs current={tab} onChange={setPickedTab} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 10,
  },
  logo: { fontSize: 24, fontWeight: '700', color: base.ink },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 24, gap: 12 },
  offline: { borderRadius: 12, overflow: 'hidden' },
  errorWrap: { gap: 8 },
  waiting: { alignItems: 'center', gap: 8, paddingVertical: 40 },
  waitingLabel: { fontSize: 13, color: base.sub },
  card: { backgroundColor: base.card, borderRadius: 20, padding: 16, gap: 12 },
  cardTitle: { fontSize: 17, fontWeight: '700', color: base.ink },
  cardText: { marginTop: 2, fontSize: 13, color: base.sub },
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
});
