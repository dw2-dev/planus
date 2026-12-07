/**
 * 내가 참여한 여행 목록을 앱 전체가 함께 쓴다.
 * 화면이 다시 보일 때마다 서버에서 새로 받아 오고, 받아 오는 동안에는 지난번 목록을 그대로 보여 준다.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useSyncExternalStore } from 'react';

import { todayKey, tripPhase } from '@/lib/dates';
import { isOfflineError } from '@/lib/errors';
import { setOnline } from '@/lib/net';
import { clearCaches, pruneTripCaches, readCache, writeCache } from '@/lib/offline-cache';
import { clearOutbox } from '@/lib/outbox';
import { useSession } from '@/lib/session';
import { announce, resetTripStores, watch } from '@/lib/trip-store';
import { listTrips, type Trip } from '@/lib/trips';

export type TripsState = {
  /** idle: 아직 한 번도 안 받음, loading: 받는 중, ready: 받음, error: 실패 */
  status: 'idle' | 'loading' | 'ready' | 'error';
  trips: Trip[];
  error: string | null;
  /** 한 번이라도 받아 온 적이 있는지(처음 받는 중에만 빈 화면 대신 "불러오는 중"을 보여 주려고) */
  loaded: boolean;
};

let state: TripsState = { status: 'idle', trips: [], error: null, loaded: false };
let requestId = 0;
/** 지금 목록의 주인. 폰에 적어 둔 목록이 다른 사람 것이면 쓰지 않는다. */
let owner: string | null = null;
const listeners = new Set<() => void>();

function setState(next: TripsState) {
  state = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const getState = () => state;

export async function refreshTrips(): Promise<void> {
  const mine = ++requestId;
  setState({ ...state, status: 'loading', error: null });
  try {
    const trips = await listTrips();
    setOnline(true);
    // 더 나중에 시작한 요청이 있으면 이 결과는 버린다.
    if (mine !== requestId) return;
    if (owner) {
      writeCache('trips', { userId: owner, trips });
      pruneTripCaches(trips.map((trip) => trip.id));
    }
    setState({ status: 'ready', trips, error: null, loaded: true });
  } catch (error) {
    if (mine !== requestId) return;
    // 인터넷이 안 되는데 지난번 목록이 있으면 오류 대신 그 목록을 보여 준다.
    if (isOfflineError(error) && state.loaded) {
      setOnline(false);
      setState({ ...state, status: 'ready', error: null });
      return;
    }
    setState({
      ...state,
      status: 'error',
      error: error instanceof Error ? error.message : '알 수 없는 오류',
    });
  }
}

/**
 * 사용자가 바뀌었을 때(로그아웃, 다른 계정으로 들어감, 계정 지움) 전 사람의 목록을 비운다.
 * 폰에 적어 둔 지난번 내용과, 아직 서버에 못 올린 것도 같이 지운다.
 */
export function resetTrips(): void {
  requestId++;
  owner = null;
  clearCaches();
  clearOutbox();
  resetTripStores();
  setState({ status: 'idle', trips: [], error: null, loaded: false });
}

/** 처음 한 번, 폰에 적어 둔 지난번 목록을 먼저 보여 준다(같은 사용자의 것일 때만). */
function hydrateTrips(userId: string) {
  if (owner === userId) return;
  owner = userId;
  if (state.loaded) return;
  const cached = readCache<{ userId: string; trips: Trip[] }>('trips');
  if (cached && cached.userId === userId && Array.isArray(cached.trips)) {
    setState({ ...state, trips: cached.trips, loaded: true });
  }
}

export function useTrips(): TripsState & { refresh: () => Promise<void> } {
  const { session } = useSession();
  const current = useSyncExternalStore(subscribe, getState, getState);
  const userId = session.status === 'ready' ? session.userId : null;

  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      hydrateTrips(userId);
      refreshTrips();
    }, [userId]),
  );

  return { ...current, refresh: refreshTrips };
}

/**
 * 여행 자체(이름, 날짜, 통화, 하루 예산, 메이트)를 바꾼 뒤에 부른다.
 * 내 목록을 새로 읽고, 그 여행을 보고 있는 메이트의 화면도 바로 새로 읽게 신호를 보낸다.
 */
export async function tripChanged(tripId: string): Promise<void> {
  announce(tripId, 'trip');
  await refreshTrips();
}

/** 여행 하나. 목록에 없으면 trip이 undefined */
export function useTrip(id: string | undefined) {
  const { session } = useSession();
  const trips = useTrips();
  const ready = session.status === 'ready';

  // 메이트가 통화나 하루 예산, 날짜를 바꾸면 화면을 다시 열지 않아도 반영되게 신호를 듣는다.
  useEffect(() => {
    if (!ready || !id) return;
    return watch(id, 'trip', () => {
      refreshTrips();
    });
  }, [ready, id]);
  const trip = id ? trips.trips.find((t) => t.id === id) : undefined;
  const userId = session.status === 'ready' ? session.userId : null;
  const me = trip?.members.find((m) => m.userId === userId);

  return { ...trips, trip, me };
}

/** 다가오는 여행(가까운 순, 날짜 미정은 맨 뒤)과 지난 여행(최근 순)으로 나눈다. */
export function splitTrips(trips: Trip[], today = todayKey()) {
  const upcoming: Trip[] = [];
  const past: Trip[] = [];
  for (const trip of trips) {
    if (tripPhase(trip.startDate, trip.endDate, today) === 'past') past.push(trip);
    else upcoming.push(trip);
  }
  upcoming.sort((a, b) => {
    if (!a.startDate || !b.startDate) return Number(!a.startDate) - Number(!b.startDate);
    return a.startDate.localeCompare(b.startDate);
  });
  past.sort((a, b) => (b.startDate ?? '').localeCompare(a.startDate ?? ''));
  return { upcoming, past };
}
