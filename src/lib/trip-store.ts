/**
 * 한 여행의 데이터를 화면들이 함께 쓰는 틀(준비, 일정 등이 이 위에 올라간다).
 *
 * 실시간 반영: 누가 무언가를 바꾸면 그 여행의 채널에 "어느 부분이 바뀌었다"는 신호만 보낸다.
 * 신호에는 내용이 없고, 받은 쪽이 서버에서 다시 읽는다. 그래서 무엇을 볼 수 있는지는
 * 언제나 서버 규칙이 정한다(나만 보는 짐이 신호를 타고 새지 않는다).
 */
import type { RealtimeChannel } from '@supabase/supabase-js';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useSyncExternalStore } from 'react';

import { isOfflineError } from '@/lib/errors';
import { setOnline } from '@/lib/net';
import { readCache, writeCache } from '@/lib/offline-cache';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

/**
 * 여행 안에서 따로 새로 읽는 단위. trip은 여행 자체(이름, 날짜, 통화, 하루 예산, 메이트),
 * dates는 날짜를 정하기 전에 메이트마다 고른 가능한 날짜
 */
export type Topic = 'prep' | 'plan' | 'money' | 'trip' | 'dates';

export type Loadable<T> = T & {
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: string | null;
  loaded: boolean;
};

// ---------------------------------------------------------------------------
// 실시간 신호
// ---------------------------------------------------------------------------

type Entry = {
  channel: RealtimeChannel;
  users: number;
  handlers: Map<Topic, Set<() => void>>;
};

const channels = new Map<string, Entry>();

/** 그 여행의 신호를 듣기 시작한다. 돌려주는 함수를 부르면 그만 듣는다. */
export function watch(tripId: string, topic: Topic, handler: () => void): () => void {
  if (!supabase) return () => {};
  const client = supabase;

  let entry = channels.get(tripId);
  if (!entry) {
    const handlers = new Map<Topic, Set<() => void>>();
    const channel = client
      .channel(`trip:${tripId}`, { config: { broadcast: { self: false } } })
      .on('broadcast', { event: 'changed' }, (message) => {
        const changed = (message.payload as { topic?: Topic } | undefined)?.topic;
        handlers.forEach((set, key) => {
          // 어느 부분인지 안 적힌 신호는 전부 새로 읽는다.
          if (!changed || changed === key) set.forEach((run) => run());
        });
      })
      .subscribe();
    entry = { channel, users: 0, handlers };
    channels.set(tripId, entry);
  }

  const set = entry.handlers.get(topic) ?? new Set<() => void>();
  set.add(handler);
  entry.handlers.set(topic, set);
  entry.users += 1;

  return () => {
    const current = channels.get(tripId);
    if (!current) return;
    current.handlers.get(topic)?.delete(handler);
    current.users -= 1;
    if (current.users <= 0) {
      channels.delete(tripId);
      client.removeChannel(current.channel);
    }
  };
}

/** 그 여행을 보고 있는 다른 메이트에게 "이 부분이 바뀌었다"고 알린다. 내용은 보내지 않는다. */
export function announce(tripId: string, topic: Topic) {
  const entry = channels.get(tripId);
  if (!entry) return;
  // 신호가 안 가도 상대는 화면을 다시 열 때 새로 읽으니, 실패해도 그냥 넘어간다.
  entry.channel.send({ type: 'broadcast', event: 'changed', payload: { topic } }).catch(() => {});
}

// ---------------------------------------------------------------------------
// 저장소
// ---------------------------------------------------------------------------

const resets: (() => void)[] = [];

/** 사용자가 바뀔 때 메모리에 든 여행 내용을 모두 비운다. */
export function resetTripStores(): void {
  resets.forEach((reset) => reset());
}

/**
 * overlay: 서버에서 받은 내용 위에, 아직 서버에 못 올린 내 변경을 얹는 함수(outbox).
 * 받은 내용은 폰에도 적어 둬서, 인터넷이 안 되면 지난번 내용을 보여 준다.
 */
export function createTripStore<T extends object>(
  topic: Topic,
  load: (tripId: string) => Promise<T>,
  empty: T,
  overlay: (tripId: string, data: T) => T = (_tripId, data) => data,
) {
  type State = Loadable<T>;
  const EMPTY: State = { ...empty, status: 'idle', error: null, loaded: false };

  const states = new Map<string, State>();
  const requestIds = new Map<string, number>();
  const listeners = new Set<() => void>();
  const tried = new Set<string>();

  resets.push(() => {
    states.clear();
    tried.clear();
    requestIds.forEach((value, key) => requestIds.set(key, value + 1));
    listeners.forEach((listener) => listener());
  });

  /** 지금 상태. 메모리에 없으면 폰에 적어 둔 지난번 내용을 한 번 찾아본다. */
  function peek(tripId: string): State | undefined {
    const state = states.get(tripId);
    if (state || tried.has(tripId)) return state;
    tried.add(tripId);
    const cached = readCache<T>(`${topic}.${tripId}`);
    if (!cached) return undefined;
    const next: State = {
      ...empty,
      ...overlay(tripId, cached),
      status: 'idle',
      error: null,
      loaded: true,
    };
    states.set(tripId, next);
    return next;
  }

  function setState(tripId: string, next: State) {
    states.set(tripId, next);
    listeners.forEach((listener) => listener());
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  async function refresh(tripId: string): Promise<void> {
    const mine = (requestIds.get(tripId) ?? 0) + 1;
    requestIds.set(tripId, mine);
    const before = peek(tripId) ?? EMPTY;
    // 방금 폰에 적어 둔 것(인터넷이 없을 때 한 체크·지출·후기)은 서버 답을 기다리지 않고 바로 얹어 보여 준다.
    // 끊겨 있을 때는 서버가 여러 번 다시 물어보느라 실패를 알기까지 몇 초가 걸린다.
    const shown = before.loaded ? { ...before, ...overlay(tripId, before) } : before;
    setState(tripId, { ...shown, status: 'loading', error: null });
    try {
      const data = await load(tripId);
      setOnline(true);
      if (requestIds.get(tripId) !== mine) return;
      writeCache(`${topic}.${tripId}`, data);
      setState(tripId, { ...overlay(tripId, data), status: 'ready', error: null, loaded: true });
    } catch (error) {
      if (requestIds.get(tripId) !== mine) return;
      const current = states.get(tripId) ?? EMPTY;
      // 인터넷이 안 되는데 보여 줄 내용이 있으면 오류 대신 그 내용을 보여 준다(안내는 화면 아래에).
      if (isOfflineError(error) && current.loaded) {
        setOnline(false);
        setState(tripId, { ...current, ...overlay(tripId, current), status: 'ready', error: null });
        return;
      }
      setState(tripId, {
        ...current,
        status: 'error',
        error: error instanceof Error ? error.message : '알 수 없는 오류',
      });
    }
  }

  /** 서버 답을 기다리지 않고 화면부터 바꾼다(체크처럼 바로 반응해야 하는 것). */
  function patch(tripId: string, change: (data: T) => T) {
    const before = peek(tripId);
    if (!before) return;
    setState(tripId, { ...before, ...change(before) });
  }

  /** 내가 바꾼 뒤에 부른다: 다른 메이트에게 신호를 보내고, 내 화면을 새로 읽는다. */
  async function changed(tripId: string): Promise<void> {
    announce(tripId, topic);
    await refresh(tripId);
  }

  function useStore(tripId: string | undefined): State {
    const { session } = useSession();
    const ready = session.status === 'ready';
    const getState = () => (tripId ? (peek(tripId) ?? EMPTY) : EMPTY);
    const state = useSyncExternalStore(subscribe, getState, getState);

    useFocusEffect(
      useCallback(() => {
        if (ready && tripId) refresh(tripId);
      }, [ready, tripId]),
    );

    useEffect(() => {
      if (!ready || !tripId) return;
      return watch(tripId, topic, () => {
        refresh(tripId);
      });
    }, [ready, tripId]);

    return state;
  }

  return { refresh, patch, changed, useStore };
}
