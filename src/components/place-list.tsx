import { Link } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Chip } from '@/components/controls';
import { weekdayName } from '@/lib/dates';
import {
  closedWarning,
  dayDate,
  placeLine,
  wantersOf,
  type Place,
  type Plan,
  type Stop,
} from '@/lib/itinerary';
import type { Member, Trip } from '@/lib/trips';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

type Filter = 'all' | 'unplaced' | 'closed' | 'wanted';

/** 한 장소에 얼굴을 몇 명까지 보여 줄지. 넘으면 "+2"처럼 줄인다. */
const MAX_FACES = 5;

type Props = {
  trip: Trip;
  plan: Plan;
  me: Member;
  /** 내 "가고 싶어요"를 켜거나 끈다 */
  onWant: (place: Place, want: boolean) => void;
};

/** 가고 싶은 곳(시안 09). 일정에 넣기 전의 장소도, 넣은 장소도 여기 모인다. */
export function PlaceList({ trip, plan, me, onWant }: Props) {
  const { theme } = useAppTheme();
  const [filter, setFilter] = useState<Filter>('all');
  const canEdit = me.canEdit;

  const rows = plan.places.map((place) => {
    const stops = plan.stops
      .filter((stop) => stop.placeId === place.id)
      .sort((a, b) => a.day - b.day);
    // 넣어 둔 날 중에 쉬는 요일과 겹치는 날
    const closedOn = stops.filter((stop) => closedWarning(place, dayDate(trip, stop.day)));
    // 지금 메이트인 사람 중에 "가고 싶어요"를 누른 사람
    const wanters = wantersOf(place.id, plan.wants, trip.members);
    return { place, stops, closedOn, wanters };
  });

  const unplaced = rows.filter((row) => row.stops.length === 0);
  const closed = rows.filter((row) => row.closedOn.length > 0);
  const anyWant = rows.some((row) => row.wanters.length > 0);
  // 인기순: 많이 고른 곳이 위로. 같은 수면 적어 둔 순서 그대로다.
  const byWants = rows
    .map((row, index) => ({ row, index }))
    .sort((a, b) => b.row.wanters.length - a.row.wanters.length || a.index - b.index)
    .map((item) => item.row);
  // 표시가 다 꺼져서 "인기순" 칩이 사라졌으면 전체로 돌아간다.
  const picked: Filter = filter === 'wanted' && !anyWant ? 'all' : filter;
  const shown =
    picked === 'unplaced'
      ? unplaced
      : picked === 'closed'
        ? closed
        : picked === 'wanted'
          ? byWants
          : rows;

  return (
    <View style={styles.wrap}>
      {rows.length > 0 && (
        <View style={styles.filters} accessibilityRole="radiogroup">
          <Chip
            label={`전체 ${rows.length}`}
            selected={picked === 'all'}
            onPress={() => setFilter('all')}
          />
          <Chip
            label={`아직 안 넣음 ${unplaced.length}`}
            selected={picked === 'unplaced'}
            onPress={() => setFilter('unplaced')}
          />
          {closed.length > 0 && (
            <Chip
              label={`휴무 주의 ${closed.length}`}
              selected={picked === 'closed'}
              onPress={() => setFilter('closed')}
            />
          )}
          {anyWant && (
            <Chip
              label="인기순"
              selected={picked === 'wanted'}
              onPress={() => setFilter('wanted')}
            />
          )}
        </View>
      )}

      {rows.length === 0 && (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>가고 싶은 곳을 모아 두세요</Text>
          <Text style={styles.emptyText}>
            날짜를 정하기 전에 먼저 적어 두고, 나중에 일정에 넣을 수 있어요.
          </Text>
        </View>
      )}

      {rows.length > 0 && shown.length === 0 && (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>
            {picked === 'unplaced' ? '모두 일정에 넣었어요.' : '여기에 해당하는 곳이 없어요.'}
          </Text>
        </View>
      )}

      {shown.map(({ place, stops, closedOn, wanters }) => (
        <PlaceCard
          key={place.id}
          trip={trip}
          place={place}
          stops={stops}
          closedOn={closedOn}
          wanters={wanters}
          mine={wanters.some((m) => m.userId === me.userId)}
          canEdit={canEdit}
          onWant={onWant}
        />
      ))}

      {canEdit && (
        <Link href={{ pathname: '/trips/[id]/place', params: { id: trip.id } }} asChild>
          <Pressable
            style={styles.add}
            accessibilityRole="button"
            accessibilityLabel="가고 싶은 곳 추가">
            <Text style={[styles.addLabel, { color: theme.accentText }]}>+ 가고 싶은 곳 추가</Text>
            <Text style={styles.addHint}>영업시간과 쉬는 요일은 직접 적어요</Text>
          </Pressable>
        </Link>
      )}
    </View>
  );
}

type CardProps = {
  trip: Trip;
  place: Place;
  stops: Stop[];
  closedOn: Stop[];
  /** "가고 싶어요"를 누른 메이트 */
  wanters: Member[];
  /** 나도 눌렀는지 */
  mine: boolean;
  canEdit: boolean;
  onWant: (place: Place, want: boolean) => void;
};

function PlaceCard({ trip, place, stops, closedOn, wanters, mine, canEdit, onWant }: CardProps) {
  const { theme } = useAppTheme();
  const line = placeLine(place);

  const dayLabel = (stop: Stop) => {
    const date = dayDate(trip, stop.day);
    return date ? `${stop.day}일차 ${weekdayName(date)}` : `${stop.day}일차`;
  };

  const text = (
    <View style={styles.text}>
      <Text style={styles.name} numberOfLines={2}>
        {place.name}
      </Text>
      {!!line && (
        <Text style={styles.line} numberOfLines={2}>
          {line}
        </Text>
      )}
    </View>
  );

  return (
    <View style={styles.card}>
      <View style={styles.top}>
        {canEdit ? (
          <Link
            href={{ pathname: '/trips/[id]/place', params: { id: trip.id, place: place.id } }}
            asChild>
            <Pressable
              style={styles.press}
              accessibilityRole="button"
              accessibilityLabel={`${place.name} 고치기`}>
              {text}
            </Pressable>
          </Link>
        ) : (
          <View style={styles.press}>{text}</View>
        )}

        {stops.length > 0 ? (
          <View style={styles.tags}>
            {stops.map((stop) => (
              <View key={stop.id} style={[styles.tag, { backgroundColor: theme.tint }]}>
                <Text style={[styles.tagLabel, { color: theme.accentText }]}>{dayLabel(stop)}</Text>
              </View>
            ))}
          </View>
        ) : canEdit ? (
          <Link
            href={{ pathname: '/trips/[id]/stop', params: { id: trip.id, place: place.id } }}
            asChild>
            <Pressable
              style={styles.put}
              accessibilityRole="button"
              accessibilityLabel={`${place.name} 일정에 넣기`}>
              <Text style={[styles.putLabel, { color: theme.accentText }]}>일정에 넣기</Text>
            </Pressable>
          </Link>
        ) : (
          <Text style={styles.line}>아직 안 넣음</Text>
        )}
      </View>

      {closedOn.length > 0 && (
        <Text style={styles.warning}>
          넣어 둔 날({closedOn.map(dayLabel).join(', ')})이 쉬는 날이에요
        </Text>
      )}

      <View style={styles.wantRow}>
        <Pressable
          style={[styles.want, mine && { backgroundColor: theme.tint, borderColor: theme.tint }]}
          onPress={() => onWant(place, !mine)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: mine }}
          accessibilityLabel={`${place.name} 가고 싶어요`}>
          <Text style={[styles.wantLabel, mine && { color: theme.accentText }]}>
            {mine ? '♥ 가고 싶어요' : '♡ 가고 싶어요'}
          </Text>
        </Pressable>
        {wanters.length > 0 && (
          <View
            style={styles.faces}
            accessible
            accessibilityLabel={`${wanters.map((m) => m.nickname).join(', ')} ${wanters.length}명이 가고 싶어 해요`}>
            {wanters.slice(0, MAX_FACES).map((m) => (
              <Avatar key={m.userId} name={m.nickname} size={24} />
            ))}
            {wanters.length > MAX_FACES && (
              <Text style={styles.facesMore}>+{wanters.length - MAX_FACES}</Text>
            )}
            <Text style={styles.facesCount}>{wanters.length}명</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  empty: { backgroundColor: base.card, borderRadius: 20, padding: 16, gap: 2 },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: base.ink },
  emptyText: { fontSize: 13, color: base.sub },
  card: {
    backgroundColor: base.card,
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 14,
    gap: 2,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  press: { flex: 1, minWidth: 0, minHeight: 48, justifyContent: 'center', paddingVertical: 6 },
  text: { gap: 1 },
  name: { fontSize: 15, fontWeight: '700', color: base.ink },
  line: { fontSize: 13, color: base.sub },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 4,
    maxWidth: 130,
  },
  tag: { paddingVertical: 4, paddingHorizontal: 8, borderRadius: 10 },
  tagLabel: { fontSize: 12, fontWeight: '700' },
  put: { minHeight: 44, paddingHorizontal: 6, justifyContent: 'center' },
  putLabel: { fontSize: 13, fontWeight: '700' },
  warning: { fontSize: 13, fontWeight: '500', color: base.warning, paddingBottom: 4 },
  wantRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingBottom: 6,
  },
  want: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: base.border,
    justifyContent: 'center',
  },
  wantLabel: { fontSize: 13, fontWeight: '700', color: base.sub },
  faces: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  facesMore: { fontSize: 12, fontWeight: '700', color: base.sub },
  facesCount: { fontSize: 12, color: base.sub, marginLeft: 2 },
  add: {
    minHeight: 56,
    borderRadius: 20,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: base.border,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  addLabel: { fontSize: 15, fontWeight: '700' },
  addHint: { fontSize: 12, color: base.sub },
});
