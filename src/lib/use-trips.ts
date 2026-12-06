/**
 * 내가 참여한 여행 목록을 앱 전체가 함께 쓴다.
 * 화면이 다시 보일 때마다 서버에서 새로 받아 오고, 받아 오는 동안에는 지난번 목록을 그대로 보여 준다.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useSyncExternalStore } from 'react';

import { todayKey, tripPhase } from '@/lib/dates';
import { useSession } from '@/lib/session';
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
    // 더 나중에 시작한 요청이 있으면 이 결과는 버린다.
    if (mine !== requestId) return;
    setState({ status: 'ready', trips, error: null, loaded: true });
  } catch (error) {
    if (mine !== requestId) return;
    setState({
      ...state,
      status: 'error',
      error: error instanceof Error ? error.message : '알 수 없는 오류',
    });
  }
}

/** 사용자가 바뀌었을 때(로그아웃, 다른 계정으로 들어감, 계정 지움) 전 사람의 목록을 비운다. */
export function resetTrips(): void {
  requestId++;
  setState({ status: 'idle', trips: [], error: null, loaded: false });
}

export function useTrips(): TripsState & { refresh: () => Promise<void> } {
  const { session } = useSession();
  const current = useSyncExternalStore(subscribe, getState, getState);
  const ready = session.status === 'ready';

  useFocusEffect(
    useCallback(() => {
      if (ready) refreshTrips();
    }, [ready]),
  );

  return { ...current, refresh: refreshTrips };
}

/** 여행 하나. 목록에 없으면 trip이 undefined */
export function useTrip(id: string | undefined) {
  const { session } = useSession();
  const trips = useTrips();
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
