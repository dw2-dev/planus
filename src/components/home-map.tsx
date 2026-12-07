import { Link } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { SecondaryButton } from '@/components/form';
import { SearchPicker } from '@/components/search-picker';
import { flagOf, searchCountries } from '@/lib/countries';
import { tripPhase, type DateKey } from '@/lib/dates';
import { readLocal, writeLocal } from '@/lib/storage';
import type { Trip } from '@/lib/trips';
import { countryVisits, parseManual, type CountryVisit, type VisitTrip } from '@/lib/visited';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

/** 앱을 쓰기 전에 다녀온 나라. 이 폰에만 남고 서버에는 올리지 않는다. */
const MANUAL_KEY = 'planus.visitedCountries';

/**
 * 홈의 "지도" 탭. 다녀온 나라와 갈 나라를 여행 목록에서 뽑아 보여 준다.
 * 나라를 누르면 그 나라의 여행이 펼쳐진다.
 */
export function HomeMap({ trips, today }: { trips: Trip[]; today: DateKey }) {
  const { theme } = useAppTheme();
  const [manual, setManual] = useState<string[]>(() => parseManual(readLocal(MANUAL_KEY)));
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const { visited, planned, unknown } = countryVisits(trips, today, manual);

  const saveManual = (next: string[]) => {
    setManual(next);
    writeLocal(MANUAL_KEY, JSON.stringify(next));
  };

  const row = (visit: CountryVisit) => {
    const code = visit.country.code;
    const tripsOf = [...visit.went, ...visit.going];
    const expanded = open === code;
    const summary = [
      visit.went.length > 0 ? `다녀온 여행 ${visit.went.length}` : '',
      visit.going.length > 0 ? `갈 여행 ${visit.going.length}` : '',
      visit.manual && visit.went.length === 0 ? '직접 더함' : '',
    ]
      .filter(Boolean)
      .join(' · ');

    return (
      <View key={code} style={styles.country}>
        <Pressable
          style={styles.countryHead}
          onPress={() => setOpen(expanded ? null : code)}
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          accessibilityLabel={`${visit.country.name}, ${summary}`}>
          <Text style={styles.flag}>{flagOf(code)}</Text>
          <View style={styles.countryText}>
            <Text style={styles.countryName}>{visit.country.name}</Text>
            <Text style={styles.sub}>{summary}</Text>
          </View>
          <Text style={[styles.chevron, { color: theme.accentText }]}>{expanded ? '⌃' : '⌄'}</Text>
        </Pressable>

        {expanded && (
          <View style={styles.trips}>
            {tripsOf.map((trip) => (
              <TripLine key={trip.id} trip={trip} note={phaseNote(trip, today)} />
            ))}
            {tripsOf.length === 0 && (
              <Text style={styles.sub}>앱을 쓰기 전에 다녀온 곳으로 직접 더한 나라예요.</Text>
            )}
            {visit.manual && (
              <Pressable
                style={styles.remove}
                onPress={() => saveManual(manual.filter((x) => x !== code))}
                accessibilityRole="button"
                accessibilityLabel={`${visit.country.name} 직접 더한 표시 빼기`}>
                <Text style={styles.removeLabel}>직접 더한 표시 빼기</Text>
              </Pressable>
            )}
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={styles.wrap}>
      <View style={[styles.summary, { backgroundColor: theme.tint }]}>
        <Text style={styles.summaryNumber}>
          {visited.length}
          <Text style={styles.summaryUnit}> 곳</Text>
        </Text>
        <Text style={styles.summaryText}>
          {visited.length > 0 ? '다녀온 나라' : '아직 다녀온 나라가 없어요'}
          {planned.length > 0 ? ` · 갈 나라 ${planned.length}곳` : ''}
        </Text>
      </View>

      {visited.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle} accessibilityRole="header">
            다녀온 나라 {visited.length}
          </Text>
          {visited.map(row)}
        </View>
      )}

      {planned.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle} accessibilityRole="header">
            갈 나라 {planned.length}
          </Text>
          {planned.map(row)}
        </View>
      )}

      {unknown.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle} accessibilityRole="header">
            나라를 못 알아본 여행 {unknown.length}
          </Text>
          <Text style={styles.sub}>
            여행을 열어 &quot;여행 수정&quot;에서 나라를 고르면 여기에 나와요.
          </Text>
          <View style={styles.country}>
            <View style={styles.trips}>
              {unknown.map((trip) => (
                <TripLine key={trip.id} trip={trip} note={trip.place || '여행지 안 적음'} />
              ))}
            </View>
          </View>
        </View>
      )}

      <View style={styles.section}>
        <SecondaryButton label="다녀온 나라 직접 더하기" onPress={() => setAdding(true)} />
        <Text style={[styles.sub, styles.center]}>
          앱을 쓰기 전에 다녀온 나라를 더해요. 이 폰에만 남아요.
        </Text>
      </View>

      <SearchPicker
        visible={adding}
        title="다녀온 나라 더하기"
        placeholder="나라나 도시 이름으로 찾기"
        search={(query) =>
          searchCountries(query)
            .filter((country) => !manual.includes(country.code))
            .map((country) => ({
              key: country.code,
              title: `${flagOf(country.code)} ${country.name}`,
            }))
        }
        selected={null}
        emptyText="목록에 없는 나라예요."
        onClose={() => setAdding(false)}
        onPick={(code) => {
          saveManual([...manual, code]);
          setAdding(false);
        }}
      />
    </View>
  );
}

/** 그 여행이 지금 어느 때인지 한마디로 */
function phaseNote(trip: VisitTrip, today: DateKey): string {
  const phase = tripPhase(trip.startDate, trip.endDate, today);
  if (phase === 'past') return '다녀옴';
  if (phase === 'ongoing') return '여행 중';
  return phase === 'undated' ? '날짜 미정' : '갈 예정';
}

function TripLine({ trip, note }: { trip: VisitTrip; note: string }) {
  return (
    <Link href={{ pathname: '/trips/[id]', params: { id: trip.id } }} asChild>
      <Pressable
        style={styles.tripLine}
        accessibilityRole="button"
        accessibilityLabel={`${trip.name} 열기`}>
        <Text style={styles.tripName} numberOfLines={1}>
          {trip.name}
        </Text>
        <Text style={styles.sub}>{note} ›</Text>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 16 },
  summary: { borderRadius: 20, paddingVertical: 18, paddingHorizontal: 20, gap: 2 },
  summaryNumber: { fontSize: 34, fontWeight: '700', color: base.ink },
  summaryUnit: { fontSize: 16, fontWeight: '500' },
  summaryText: { fontSize: 14, color: base.sub },
  section: { gap: 8 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: base.sub },
  country: { borderRadius: 16, backgroundColor: base.card, overflow: 'hidden' },
  countryHead: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  flag: { fontSize: 24 },
  countryText: { flex: 1, gap: 2 },
  countryName: { fontSize: 15, fontWeight: '700', color: base.ink },
  chevron: { fontSize: 18, fontWeight: '700' },
  trips: { paddingHorizontal: 14, paddingBottom: 8 },
  tripLine: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: base.line,
  },
  tripName: { flex: 1, fontSize: 14, color: base.ink },
  remove: { minHeight: 44, justifyContent: 'center' },
  removeLabel: { fontSize: 13, fontWeight: '700', color: base.danger },
  sub: { fontSize: 12, color: base.sub },
  center: { textAlign: 'center' },
});
