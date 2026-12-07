/**
 * 내가 이미 본 메이트를 폰에만 적어 둔다. 새로 들어온 메이트가 있으면 홈의 피넛이 한마디 한다.
 * 서버에는 아무것도 남기지 않는다.
 */
import { useSyncExternalStore } from 'react';

import { readLocal, writeLocal } from '@/lib/storage';
import type { Member, Trip } from '@/lib/trips';

const KEY = 'planus.seenMates';

/** 여행 번호 → 본 메이트의 사용자 번호들 */
export type SeenMates = Readonly<Record<string, readonly string[]>>;

let cache: SeenMates | null = null;
const listeners = new Set<() => void>();

function load(): SeenMates {
  if (cache) return cache;
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(readLocal(KEY) ?? '{}');
  } catch {
    parsed = null;
  }
  const clean: Record<string, string[]> = {};
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    for (const [tripId, ids] of Object.entries(parsed)) {
      if (Array.isArray(ids)) clean[tripId] = ids.filter((id) => typeof id === 'string');
    }
  }
  cache = clean;
  return cache;
}

function save(next: SeenMates): void {
  cache = next;
  writeLocal(KEY, JSON.stringify(next));
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const EMPTY: SeenMates = {};

export function useSeenMates(): SeenMates {
  return useSyncExternalStore(subscribe, load, () => EMPTY);
}

function sameIds(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id) => b.includes(id));
}

/** 이 여행의 지금 메이트를 모두 본 것으로 적는다. */
export function markMatesSeen(trip: Pick<Trip, 'id' | 'members'>): void {
  const seen = load();
  const ids = trip.members.map((m) => m.userId);
  if (seen[trip.id] && sameIds(seen[trip.id], ids)) return;
  save({ ...seen, [trip.id]: ids });
}

/**
 * 처음 보는 여행은 지금 메이트를 그대로 적어 두고(처음부터 "새로 들어왔어요"라고 하지 않게),
 * 내 목록에서 사라진 여행의 기록은 지운다.
 */
export function syncSeenTrips(trips: readonly Pick<Trip, 'id' | 'members'>[]): void {
  const seen = load();
  const next: Record<string, readonly string[]> = {};
  let changed = false;
  for (const trip of trips) {
    if (seen[trip.id]) next[trip.id] = seen[trip.id];
    else {
      next[trip.id] = trip.members.map((m) => m.userId);
      changed = true;
    }
  }
  if (Object.keys(seen).length !== Object.keys(next).length) changed = true;
  if (changed) save(next);
}

/** 내가 아직 못 본, 새로 들어온 메이트 */
export function newMates(
  seen: SeenMates,
  trip: Pick<Trip, 'id' | 'members'>,
  myId: string | null,
): Member[] {
  const known = seen[trip.id];
  if (!known) return [];
  return trip.members.filter((m) => m.userId !== myId && !known.includes(m.userId));
}
