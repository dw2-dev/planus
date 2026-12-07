import { Link } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Segmented } from '@/components/controls';
import { parseKey, todayKey, weekdayName } from '@/lib/dates';
import {
  closedWarning,
  dayCount,
  dayDate,
  daySummary,
  MAX_PLAN_DAYS,
  formatDuration,
  moveLabel,
  ratingLabel,
  shownPlace,
  slackToNext,
  stopLine,
  stopsOfDay,
  type Plan,
  type Stop,
} from '@/lib/itinerary';
import type { Member, Trip } from '@/lib/trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

type Props = {
  trip: Trip;
  plan: Plan;
  me: Member;
  day: number;
  /** 날짜를 못 정한 여행에서 내가 열어 둔 날 수(아직 아무것도 안 넣은 날 포함) */
  openDays?: number;
  onChangeDay: (day: number) => void;
  /** 하루를 플랜 B로 바꾸거나(true) 되돌린다(false) */
  onSetPlanB: (stopIds: string[], active: boolean) => void;
};

/** 하루 타임라인(시안 07, 08, 17). 날을 고르고, 그 날 갈 곳을 시각 순으로 본다. */
export function Timeline({ trip, plan, me, day, openDays = 0, onChangeDay, onSetPlanB }: Props) {
  const { theme } = useAppTheme();
  const today = todayKey();
  // 날짜를 못 정한 여행은 빈 날을 미리 만들어 두지 않는다. 처음에는 비어 있고,
  // 짜고 싶으면 1일차부터 직접 열어서 넣는다. 넣어 둔 날과 지금 열어 둔 날까지만 보인다.
  const undated = !trip.startDate || !trip.endDate;
  const filled = dayCount(trip, plan.stops);
  const days = undated ? Math.min(Math.max(filled, openDays), MAX_PLAN_DAYS) : filled;

  if (days === 0) {
    return (
      <View style={styles.wrap}>
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>아직 짜 둔 일정이 없어요</Text>
          <Text style={styles.emptyText}>
            {me.canEdit
              ? '날짜를 못 정해도 1일차, 2일차로 미리 짜 둘 수 있어요. 날짜를 정하면 1일차가 가는 날이 돼요.'
              : '함께 편집하는 메이트가 일정을 짜면 여기에 보여요.'}
          </Text>
        </View>
        {me.canEdit && (
          <Pressable
            style={styles.add}
            onPress={() => onChangeDay(1)}
            accessibilityRole="button"
            accessibilityLabel="1일차부터 짜기">
            <Text style={[styles.addLabel, { color: theme.accentText }]}>1일차부터 짜기</Text>
          </Pressable>
        )}
        <Link href={{ pathname: '/trips/[id]/dates', params: { id: trip.id } }} asChild>
          <Pressable style={styles.add} accessibilityRole="button" accessibilityLabel="날짜 정하기">
            <Text style={[styles.addLabel, { color: theme.accentText }]}>날짜 정하기</Text>
          </Pressable>
        </Link>
      </View>
    );
  }

  const shownDay = Math.min(Math.max(day, 1), days);
  const date = dayDate(trip, shownDay);
  const stops = stopsOfDay(plan.stops, shownDay);

  // 이 날 플랜 B를 정해 둔 일정들
  const withPlanB = stops.filter((stop) => plan.planBs.some((b) => b.stopId === stop.id));
  const planBOn = withPlanB.some((stop) => plan.planBs.find((b) => b.stopId === stop.id)?.active);
  // 다녀온 날(오늘 포함)에는 후기를 남길 수 있다.
  const visited = !!date && date <= today;

  return (
    <View style={styles.wrap}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.days}
        accessibilityRole="tablist">
        {Array.from({ length: days }, (_, index) => index + 1).map((number) => {
          const key = dayDate(trip, number);
          const selected = number === shownDay;
          const count = plan.stops.filter((stop) => stop.day === number).length;
          const sub = key
            ? key === today
              ? '오늘'
              : `${parseKey(key).day} ${weekdayName(key)}`
            : count > 0
              ? `${count}곳`
              : '비어 있음';
          return (
            <Pressable
              key={number}
              style={[
                styles.day,
                selected && { backgroundColor: theme.accent, borderColor: theme.accent },
              ]}
              onPress={() => onChangeDay(number)}
              accessibilityRole="tab"
              accessibilityLabel={`${number}일차 ${sub}`}
              accessibilityState={{ selected }}>
              <Text style={[styles.dayLabel, selected && { color: theme.onAccent }]}>
                {number}일차
              </Text>
              <Text style={[styles.daySub, selected && { color: theme.onAccent }]}>{sub}</Text>
            </Pressable>
          );
        })}
        {undated && me.canEdit && days < MAX_PLAN_DAYS && (
          <Pressable
            style={[styles.day, styles.dayMore]}
            onPress={() => onChangeDay(days + 1)}
            accessibilityRole="button"
            accessibilityLabel={`${days + 1}일차 더하기`}>
            <Text style={[styles.dayLabel, { color: theme.accentText }]}>+ 날 추가</Text>
            <Text style={styles.daySub}>{days + 1}일차</Text>
          </Pressable>
        )}
      </ScrollView>

      <View style={styles.head}>
        <Text style={styles.headTitle} accessibilityRole="header">
          {date
            ? `${parseKey(date).month + 1}월 ${parseKey(date).day}일 ${weekdayName(date)}요일`
            : `${shownDay}일차`}
        </Text>
        <Text style={styles.headSub}>{daySummary(stops)}</Text>
      </View>

      {withPlanB.length > 0 && (
        <View style={styles.planB}>
          {me.canEdit ? (
            <Segmented<'a' | 'b'>
              options={[
                { key: 'a', label: '플랜 A' },
                { key: 'b', label: '플랜 B' },
              ]}
              value={planBOn ? 'b' : 'a'}
              onChange={(key) =>
                onSetPlanB(
                  withPlanB.map((stop) => stop.id),
                  key === 'b',
                )
              }
            />
          ) : null}
          <Text style={styles.planBNote}>
            {planBOn
              ? `플랜 B로 바꿔 둔 날이에요 · ${withPlanB.length}곳이 대안으로 바뀌었고 메이트도 같이 봐요`
              : `못 가게 되면 플랜 B로 · 대안을 정해 둔 곳 ${withPlanB.length}곳`}
          </Text>
        </View>
      )}

      {stops.length === 0 && (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>이 날은 아직 비어 있어요</Text>
          <Text style={styles.emptyText}>
            {me.canEdit
              ? '갈 곳을 넣으면 시각 순으로 정리돼요.'
              : '함께 편집하는 메이트가 갈 곳을 넣으면 여기에 보여요.'}
          </Text>
        </View>
      )}

      {stops.map((stop, index) => (
        <StopCard
          key={stop.id}
          trip={trip}
          plan={plan}
          me={me}
          stop={stop}
          next={stops[index + 1]}
          warning={closedWarning(shownPlace(stop, plan).place, date)}
          visited={visited}
        />
      ))}

      {undated && (
        <Text style={styles.undatedNote}>
          날짜를 못 정한 여행이에요. 날짜를 정하면 1일차가 가는 날이 돼요.
        </Text>
      )}

      {me.canEdit && (
        <Link
          href={{ pathname: '/trips/[id]/stop', params: { id: trip.id, day: String(shownDay) } }}
          asChild>
          <Pressable
            style={styles.add}
            accessibilityRole="button"
            accessibilityLabel={`${shownDay}일차에 갈 곳 추가`}>
            <Text style={[styles.addLabel, { color: theme.accentText }]}>+ 이 날 갈 곳 추가</Text>
          </Pressable>
        </Link>
      )}
    </View>
  );
}

type CardProps = {
  trip: Trip;
  plan: Plan;
  me: Member;
  stop: Stop;
  next: Stop | undefined;
  warning: string | null;
  visited: boolean;
};

function StopCard({ trip, plan, me, stop, next, warning, visited }: CardProps) {
  const { theme } = useAppTheme();
  const shown = shownPlace(stop, plan);
  const name = shown.place?.name ?? '지워진 장소';
  const line = stopLine(stop);
  const reviews = plan.reviews.filter((review) => review.stopId === stop.id);
  const mine = reviews.find((review) => review.userId === me.userId);
  const slack = slackToNext(stop, next);

  const body = (
    <View style={styles.row}>
      <Text style={[styles.time, !stop.arriveTime && styles.timeUnset]}>
        {stop.arriveTime ?? '미정'}
      </Text>
      <View style={styles.rowText}>
        <View style={styles.nameRow}>
          <Text style={styles.name} numberOfLines={2}>
            {name}
          </Text>
          {stop.timeFixed && (
            <View style={styles.pill}>
              <Text style={styles.pillLabel}>시간 고정</Text>
            </View>
          )}
          {stop.dateCheck && (
            <View style={[styles.pill, { backgroundColor: base.warningTint }]}>
              <Text style={[styles.pillLabel, { color: base.warning }]}>날짜 확인</Text>
            </View>
          )}
          {shown.swapped && (
            <View style={[styles.pill, { backgroundColor: theme.tint }]}>
              <Text style={[styles.pillLabel, { color: theme.accentText }]}>바뀜</Text>
            </View>
          )}
        </View>
        {!!line && (
          <Text style={styles.line} numberOfLines={2}>
            {line}
          </Text>
        )}
        {shown.swapped && shown.original && (
          <Text style={styles.line} numberOfLines={1}>
            원래: {shown.original.name}
          </Text>
        )}
        {!shown.swapped && shown.alternative && (
          <Text style={styles.line} numberOfLines={1}>
            플랜 B: {shown.alternative.name}
          </Text>
        )}
        {warning && <Text style={styles.warning}>{warning}</Text>}
      </View>
    </View>
  );

  return (
    <View>
      <View style={styles.card}>
        {me.canEdit ? (
          <Link
            href={{ pathname: '/trips/[id]/stop', params: { id: trip.id, stop: stop.id } }}
            asChild>
            <Pressable accessibilityRole="button" accessibilityLabel={`${name} 고치기`}>
              {body}
            </Pressable>
          </Link>
        ) : (
          body
        )}

        {visited && (
          <View style={styles.reviews}>
            {reviews.map((review) => {
              const writer = trip.members.find((m) => m.userId === review.userId);
              return (
                <View key={review.userId} style={styles.review}>
                  <Avatar name={writer?.nickname ?? '?'} size={24} />
                  <Text style={styles.reviewRating}>{ratingLabel(review.rating)}</Text>
                  <Text style={styles.reviewComment} numberOfLines={2}>
                    {review.comment}
                  </Text>
                </View>
              );
            })}
            <Link
              href={{ pathname: '/trips/[id]/review', params: { id: trip.id, stop: stop.id } }}
              asChild>
              <Pressable
                style={styles.reviewLink}
                accessibilityRole="button"
                accessibilityLabel={`${name} ${mine ? '내 후기 고치기' : '내 후기 남기기'}`}>
                <Text style={[styles.reviewLinkLabel, { color: theme.accentText }]}>
                  {mine ? '내 후기 고치기' : '내 후기 남기기'}
                </Text>
              </Pressable>
            </Link>
          </View>
        )}
      </View>

      {next && (stop.nextMode || slack !== null) && (
        <View style={styles.move}>
          <Text style={styles.moveText}>
            {stop.nextMode
              ? `${moveLabel(stop.nextMode)}${stop.nextMinutes ? ` · ${formatDuration(stop.nextMinutes)}` : ''}`
              : '이동'}
          </Text>
          {slack !== null && slack < 0 && (
            <Text style={styles.moveLate}>다음 일정까지 {formatDuration(-slack)} 모자라요</Text>
          )}
          {slack !== null && slack >= 0 && next.timeFixed && (
            <Text style={styles.moveText}>여유 {formatDuration(slack)}</Text>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  days: { gap: 8, paddingRight: 4 },
  day: {
    minWidth: 64,
    minHeight: 52,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: base.border,
    borderRadius: 12,
    backgroundColor: base.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayLabel: { fontSize: 13, fontWeight: '700', color: base.ink },
  daySub: { fontSize: 12, color: base.sub },
  head: { paddingHorizontal: 4, gap: 1 },
  headTitle: { fontSize: 17, fontWeight: '700', color: base.ink },
  headSub: { fontSize: 13, color: base.sub },
  planB: { gap: 6 },
  planBNote: { fontSize: 12, color: base.sub, paddingHorizontal: 4 },
  empty: { backgroundColor: base.card, borderRadius: 20, padding: 16, gap: 2 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: base.ink },
  emptyText: { fontSize: 13, lineHeight: 19, color: base.sub },
  undatedNote: { fontSize: 12, color: base.sub, textAlign: 'center' },
  dayMore: { borderStyle: 'dashed' },
  card: { backgroundColor: base.card, borderRadius: 20, paddingHorizontal: 14 },
  row: { flexDirection: 'row', gap: 12, minHeight: 56, paddingVertical: 12 },
  time: { width: 46, fontSize: 15, fontWeight: '700', color: base.ink },
  timeUnset: { fontWeight: '400', color: base.sub },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  name: { flexShrink: 1, fontSize: 15, fontWeight: '700', color: base.ink },
  pill: {
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: base.chip,
  },
  pillLabel: { fontSize: 11, fontWeight: '700', color: base.sub },
  line: { fontSize: 13, color: base.sub },
  warning: { fontSize: 13, fontWeight: '500', color: base.warning },
  reviews: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: base.line,
    paddingTop: 8,
    paddingBottom: 4,
    gap: 6,
  },
  review: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  reviewRating: { fontSize: 13, fontWeight: '700', color: base.ink },
  reviewComment: { flex: 1, minWidth: 0, fontSize: 13, color: base.sub },
  reviewLink: { minHeight: 44, justifyContent: 'center' },
  reviewLinkLabel: { fontSize: 13, fontWeight: '700' },
  move: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingLeft: 72,
    paddingRight: 8,
    paddingTop: 8,
  },
  moveText: { fontSize: 12, color: base.sub },
  moveLate: { fontSize: 12, fontWeight: '700', color: base.danger },
  add: {
    minHeight: 52,
    borderRadius: 20,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: base.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addLabel: { fontSize: 15, fontWeight: '700' },
});
