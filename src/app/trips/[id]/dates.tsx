import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Segmented } from '@/components/controls';
import { TripMissing } from '@/components/empty-state';
import { ErrorBox, PrimaryButton } from '@/components/form';
import { MonthCalendar } from '@/components/month-calendar';
import {
  answered,
  candidates,
  dayNotes,
  daysOf,
  freeThroughout,
  peopleByDay,
  peopleLine,
  rangeLine,
  withMyDays,
} from '@/lib/date-poll';
import { diffDays, parseKey, todayKey, type DateKey } from '@/lib/dates';
import { confirm } from '@/lib/dialogs';
import { messageOf } from '@/lib/errors';
import { updateTrip, type Member, type Trip } from '@/lib/trips';
import {
  datePollChanged,
  saveMyFreeDays,
  useDatePoll,
  type DatePollState,
} from '@/lib/use-date-poll';
import { planChanged, usePlan } from '@/lib/use-plan';
import { tripChanged, useTrip } from '@/lib/use-trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

type Mode = 'mine' | 'trip';

/**
 * 날짜 정하기. 날짜를 못 정한 여행에서 메이트마다 갈 수 있는 날을 여러 개 고르면,
 * 가장 많이 겹치는 날을 후보로 보여 주고 여기서 바로 여행 날짜로 정한다
 * (후보를 누르거나, "여행 날짜 정하기"에서 달력으로 직접 고른다).
 * 저장하는 것은 날짜뿐이고 메이트끼리만 본다. 인터넷이 될 때만 저장한다.
 */
export default function TripDatesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { theme } = useAppTheme();
  const { trip, me, loaded } = useTrip(id);
  const poll = useDatePoll(id);

  if (!trip || !me) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        {loaded ? <TripMissing /> : <ActivityIndicator color={theme.accentText} />}
      </View>
    );
  }
  if (!poll.loaded && poll.status !== 'error') {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.accentText} />
      </View>
    );
  }

  return <DatesForm trip={trip} me={me} poll={poll} onDone={() => router.back()} />;
}

type FormProps = { trip: Trip; me: Member; poll: DatePollState; onDone: () => void };

function DatesForm({ trip, me, poll, onDone }: FormProps) {
  const { theme } = useAppTheme();
  const today = todayKey();
  const memberIds = trip.members.map((m) => m.userId);
  // 미리 짜 둔 일정. 정하는 기간보다 뒤의 날에 넣어 둔 것은 서버가 빼므로 정하기 전에 알린다.
  const plan = usePlan(trip.id);

  // 저장하기 전의 내 날짜. null이면 서버에 있는 것을 그대로 따른다.
  const [draft, setDraft] = useState<DateKey[] | null>(null);
  const [mode, setMode] = useState<Mode>('mine');
  const [range, setRange] = useState<{ start: DateKey | null; end: DateKey | null }>({
    start: null,
    end: null,
  });
  const [pickedMonth, setPickedMonth] = useState<{ year: number; month: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const saved = daysOf(poll.days, me.userId);
  const mine = draft ?? saved;
  const dirty = draft !== null && [...draft].sort().join() !== saved.join();

  // 아직 저장 안 한 내 날짜도 얹어서, 누르는 대로 겹치는 날이 바뀌어 보이게 한다.
  const shownDays = withMyDays(poll.days, me.userId, mine);
  const byDay = peopleByDay(shownDays, memberIds, today);
  const done = answered(shownDays, memberIds, today);
  const waiting = trip.members.filter((m) => !done.has(m.userId));
  const found = candidates(shownDays, memberIds, today);

  // 달력이 보여 주는 달: 직접 넘기기 전에는 누가 고른 가장 이른 날의 달(없으면 이번 달)
  const firstDay = [...byDay.keys()].sort()[0];
  const anchor = parseKey(firstDay ?? today);
  const shown = pickedMonth ?? { year: anchor.year, month: anchor.month };

  const toggleMine = (day: DateKey) => {
    setError(null);
    // 빠르게 여러 날을 눌러도 하나씩 쌓이게, 바로 앞의 값에서 이어서 바꾼다.
    setDraft((current) => {
      const now = current ?? saved;
      return now.includes(day) ? now.filter((x) => x !== day) : [...now, day];
    });
  };

  const pickRange = (day: DateKey) => {
    setError(null);
    // 처음이거나 이미 둘 다 골랐으면 가는 날부터 다시 고른다.
    if (!range.start || range.end || day < range.start) setRange({ start: day, end: null });
    else setRange({ start: range.start, end: day });
  };

  const saveMine = async () => {
    if (draft === null) return;
    setError(null);
    setBusy(true);
    try {
      await saveMyFreeDays(trip.id, me.userId, saved, draft);
      await datePollChanged(trip.id);
      setDraft(null);
    } catch (e) {
      setError(messageOf(e, '저장하지 못했어요. 다시 해 주세요.'));
    } finally {
      setBusy(false);
    }
  };

  /** 여행 날짜를 정한다. 후보를 눌렀을 때도, 달력에서 직접 골랐을 때도 여기로 온다. */
  const setTripDates = async (start: DateKey | null, end: DateKey | null) => {
    if (!start || !end) return;
    const length = diffDays(start, end) + 1;
    const cut = plan.stops.filter((stop) => stop.day > length).length;
    const planNote =
      cut > 0
        ? `\n미리 짜 둔 일정 중 ${length + 1}일차부터의 ${cut}곳은 빠져요. 장소는 가고 싶은 곳에 남아요.`
        : plan.stops.length > 0
          ? '\n미리 짜 둔 1일차가 가는 날이 돼요.'
          : '';
    const ok = await confirm(
      '이 날짜로 정할까요?',
      `${rangeLine(start, end)}${planNote}\n정한 뒤에도 "여행 수정"에서 바꿀 수 있어요.`,
      '정하기',
    );
    if (!ok) return;
    setError(null);
    setBusy(true);
    try {
      await updateTrip(trip.id, {
        name: trip.name,
        place: trip.place,
        startDate: start,
        endDate: end,
        color: trip.color,
        moneyMode: trip.moneyMode,
        country: trip.country,
      });
      // 날짜가 생기면 서버가 일정을 손본다(기간 밖의 날). 일정 화면도 새로 읽게 알린다.
      planChanged(trip.id);
      await tripChanged(trip.id);
      onDone();
    } catch (e) {
      setError(messageOf(e, '정하지 못했어요. 다시 해 주세요.'));
      setBusy(false);
    }
  };

  const rangePeople = range.start && range.end ? freeThroughout(byDay, range.start, range.end) : [];
  const allAnswered = waiting.length === 0;

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={styles.content}>
      <View style={styles.head}>
        <Text style={styles.name} accessibilityRole="header">
          언제 갈까요?
        </Text>
        <Text style={styles.sub}>
          {trip.name} ·{' '}
          {trip.startDate && trip.endDate
            ? `지금 정해진 날짜 ${rangeLine(trip.startDate, trip.endDate)}`
            : '날짜 정하는 중'}
        </Text>
      </View>

      {poll.missing && (
        <View style={styles.notice}>
          <Text style={styles.noticeText}>
            서버에 이 기능이 아직 없어서 저장되지 않아요. supabase/migrations의 free_days SQL을
            Supabase에서 실행해 주세요.
          </Text>
        </View>
      )}

      <View style={styles.mates}>
        {trip.members.map((member) => {
          const count = daysOf(shownDays, member.userId).filter((day) => day >= today).length;
          return (
            <View
              key={member.userId}
              style={styles.mate}
              accessible
              accessibilityLabel={`${member.nickname}, ${count > 0 ? `${count}일 골랐어요` : '아직 안 골랐어요'}`}>
              <Avatar name={member.nickname} size={28} />
              <Text style={styles.mateName}>{member.nickname}</Text>
              <Text style={[styles.mateState, count > 0 && { color: base.green }]}>
                {count > 0 ? `${count}일` : '아직'}
              </Text>
            </View>
          );
        })}
      </View>

      {me.canEdit && (
        <Segmented<Mode>
          options={[
            { key: 'mine', label: '내가 되는 날' },
            { key: 'trip', label: '여행 날짜 정하기' },
          ]}
          value={mode}
          onChange={(next) => {
            setError(null);
            setMode(next);
          }}
        />
      )}

      <Text style={styles.sub}>
        {mode === 'mine'
          ? '갈 수 있는 날을 모두 눌러 주세요. 다시 누르면 빠져요.'
          : '가는 날을 누르고, 이어서 오는 날을 눌러 주세요. 당일이면 같은 날을 한 번 더 눌러요.'}
      </Text>

      <View style={styles.calendar}>
        <MonthCalendar
          year={shown.year}
          month={shown.month}
          onChangeMonth={(year, month) => setPickedMonth({ year, month })}
          today={today}
          minDay={today}
          dayNotes={dayNotes(byDay, memberIds.length)}
          pickedDays={mode === 'mine' ? new Set(mine) : undefined}
          selection={mode === 'trip' ? range : undefined}
          onPressDay={mode === 'mine' ? toggleMine : pickRange}
        />
        <Text style={styles.legend}>
          {mode === 'mine' ? '색 동그라미는 내가 고른 날 · ' : ''}숫자는 그날 되는 사람 수
          {memberIds.length > 1 ? ' · 색칠된 칸은 모두 되는 날' : ''}
        </Text>
      </View>

      <ErrorBox message={error} />

      {mode === 'mine' && (
        <>
          <PrimaryButton
            label={dirty ? `내 날짜 저장 (${mine.length}일)` : '내 날짜 저장'}
            onPress={saveMine}
            busy={busy}
            disabled={!dirty}
          />
          {!dirty && (
            <Text style={[styles.sub, styles.centerText]}>
              {saved.length > 0
                ? `고른 날 ${saved.length}일이 저장돼 있어요.`
                : '날짜를 누르면 저장할 수 있어요.'}
            </Text>
          )}
        </>
      )}

      {mode === 'trip' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>
            {range.start && range.end
              ? rangeLine(range.start, range.end)
              : range.start
                ? '오는 날을 눌러 주세요'
                : '달력에서 가는 날을 눌러 주세요'}
          </Text>
          {range.start && range.end && (
            <Text style={styles.sub}>
              {memberIds.length > 1
                ? rangePeople.length > 0
                  ? `이 기간에 되는 사람: ${peopleLine(rangePeople, trip.members)}`
                  : '이 기간 내내 된다고 고른 사람이 아직 없어요.'
                : '정한 뒤에도 "여행 수정"에서 바꿀 수 있어요.'}
            </Text>
          )}
          <PrimaryButton
            label="이 날짜로 정하기"
            onPress={() => setTripDates(range.start, range.end)}
            busy={busy}
            disabled={!range.start || !range.end}
          />
        </View>
      )}

      <View style={styles.section}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          {memberIds.length > 1 ? '가장 많이 겹치는 날' : '내가 되는 날'}
        </Text>
        <Text style={styles.sub}>
          {allAnswered
            ? memberIds.length > 1
              ? '모두 골랐어요.'
              : '메이트를 초대하면 서로 되는 날을 맞춰 볼 수 있어요.'
            : `아직 안 고른 메이트: ${waiting.map((m) => m.nickname).join(', ')} · 지금까지 고른 것으로 본 후보예요.`}
        </Text>

        {found.length === 0 && (
          <View style={styles.card}>
            <Text style={styles.sub}>
              {done.size === 0
                ? '아직 아무도 날짜를 고르지 않았어요.'
                : '아직 두 명 이상 겹치는 날이 없어요.'}
            </Text>
          </View>
        )}

        {found.map((candidate, index) => {
          return (
            <View
              key={`${candidate.start}-${candidate.end}-${candidate.userIds.join()}`}
              style={styles.card}>
              <View style={styles.candidateHead}>
                {index === 0 && (
                  <View style={[styles.best, { backgroundColor: theme.tint }]}>
                    <Text style={[styles.bestLabel, { color: theme.accentText }]}>1순위</Text>
                  </View>
                )}
                <Text style={styles.cardTitle}>{rangeLine(candidate.start, candidate.end)}</Text>
              </View>
              <Text style={styles.sub}>{peopleLine(candidate.userIds, trip.members)}</Text>
              {me.canEdit && (
                <Pressable
                  style={[styles.pick, { borderColor: theme.accent }, busy && styles.off]}
                  onPress={() => setTripDates(candidate.start, candidate.end)}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityLabel={`${rangeLine(candidate.start, candidate.end)} 이 날짜로 정하기`}>
                  <Text style={[styles.pickLabel, { color: theme.accentText }]}>
                    이 날짜로 정하기
                  </Text>
                </Pressable>
              )}
            </View>
          );
        })}

        <Text style={styles.sub}>
          {me.canEdit
            ? '후보와 다른 날로 가려면 위의 "여행 날짜 정하기"에서 달력으로 골라요.'
            : '여행 날짜는 "함께 편집"인 메이트가 정해요.'}
        </Text>
      </View>

      <Text style={[styles.sub, styles.centerText]}>고른 날짜는 이 여행의 메이트끼리만 봐요.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32, gap: 12 },
  head: { gap: 2 },
  name: { fontSize: 22, fontWeight: '700', color: base.ink },
  sub: { fontSize: 13, lineHeight: 19, color: base.sub },
  centerText: { textAlign: 'center' },
  notice: {
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: base.warningTint,
  },
  noticeText: { fontSize: 13, lineHeight: 19, color: base.warning },
  mates: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  mate: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    paddingLeft: 4,
    paddingRight: 10,
    borderRadius: 18,
    backgroundColor: base.card,
  },
  mateName: { fontSize: 13, fontWeight: '700', color: base.ink },
  mateState: { fontSize: 12, color: base.sub },
  calendar: {
    paddingTop: 2,
    paddingHorizontal: 8,
    paddingBottom: 10,
    borderRadius: 20,
    backgroundColor: base.card,
  },
  legend: { paddingTop: 6, paddingHorizontal: 4, fontSize: 12, color: base.sub },
  section: { gap: 8, marginTop: 4 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: base.ink },
  card: {
    backgroundColor: base.card,
    borderRadius: 16,
    padding: 14,
    gap: 8,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  cardTitle: { flexShrink: 1, fontSize: 15, fontWeight: '700', color: base.ink },
  candidateHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  best: { paddingVertical: 2, paddingHorizontal: 8, borderRadius: 8 },
  bestLabel: { fontSize: 12, fontWeight: '700' },
  pick: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickLabel: { fontSize: 14, fontWeight: '700' },
  off: { opacity: 0.45 },
});
