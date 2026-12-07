/**
 * 다녀온 나라와 갈 나라를 여행 목록에서 뽑는다(홈의 지도 탭).
 * 앱을 쓰기 전에 다녀온 나라는 직접 더하고, 그 목록은 이 폰에만 남는다.
 */
import { countryOf, findCountries, type Country } from '@/lib/countries';
import { tripPhase, type DateKey } from '@/lib/dates';

export type VisitTrip = {
  id: string;
  name: string;
  place: string;
  country?: string | null;
  startDate: DateKey | null;
  endDate: DateKey | null;
};

export type CountryVisit = {
  country: Country;
  /** 다녀왔거나 지금 가 있는 여행 */
  went: VisitTrip[];
  /** 아직 안 간 여행(날짜를 못 정한 여행도) */
  going: VisitTrip[];
  /** 직접 더한 나라인지 */
  manual: boolean;
};

/** 여행의 나라들. 여행에 적어 둔 나라가 맨 앞이고, 여행지에 적힌 다른 나라가 뒤따른다. */
export function tripCountries(trip: VisitTrip): Country[] {
  const saved = countryOf(trip.country);
  const found = findCountries(trip.place);
  if (!saved) return found;
  return [saved, ...found.filter((country) => country !== saved)];
}

export function countryVisits(
  trips: VisitTrip[],
  today: DateKey,
  manual: string[],
): { visited: CountryVisit[]; planned: CountryVisit[]; unknown: VisitTrip[] } {
  const byCode = new Map<string, CountryVisit>();
  const entry = (country: Country) => {
    let found = byCode.get(country.code);
    if (!found) {
      found = { country, went: [], going: [], manual: false };
      byCode.set(country.code, found);
    }
    return found;
  };

  const unknown: VisitTrip[] = [];
  for (const trip of trips) {
    const list = tripCountries(trip);
    if (list.length === 0) {
      unknown.push(trip);
      continue;
    }
    const phase = tripPhase(trip.startDate, trip.endDate, today);
    const been = phase === 'past' || phase === 'ongoing';
    for (const country of list) {
      if (been) entry(country).went.push(trip);
      else entry(country).going.push(trip);
    }
  }
  for (const code of manual) {
    const country = countryOf(code);
    if (country) entry(country).manual = true;
  }

  const all = [...byCode.values()].sort((a, b) =>
    a.country.name.localeCompare(b.country.name, 'ko'),
  );
  return {
    visited: all.filter((visit) => visit.went.length > 0 || visit.manual),
    planned: all.filter((visit) => visit.went.length === 0 && !visit.manual),
    unknown,
  };
}

const KEY_PATTERN = /^[A-Z]{2}$/;

/** 폰에 적어 둔 글자를 나라 코드 목록으로. 깨진 값은 빈 목록 */
export function parseManual(text: string | null): string[] {
  if (!text) return [];
  try {
    const value: unknown = JSON.parse(text);
    if (!Array.isArray(value)) return [];
    return [
      ...new Set(value.filter((x): x is string => typeof x === 'string' && KEY_PATTERN.test(x))),
    ];
  } catch {
    return [];
  }
}
