/**
 * 내 폰에만 남는 설정(켜고 끄는 것). 설정 화면에서 바꾸면 다른 화면도 바로 따라온다.
 */
import { useSyncExternalStore } from 'react';

import { readLocal, writeLocal } from '@/lib/storage';

/** 홈 맨 위 피넛 인사말. 'off'면 숨긴다. */
export const PEANUT_HELLO_KEY = 'planus.peanutHello';

/** 여행지 돈을 원화로도 어림해 보여 주기. 'off'면 환율을 받아 오지도 않는다. */
export const KRW_RATE_KEY = 'planus.krwRate';

/** 폰 알림(마감, 출발 전날). 'on'일 때만 켜진 것이다(폰의 허락을 받아야 해서 처음에는 꺼져 있다). */
export const REMINDERS_KEY = 'planus.reminders';

const cache = new Map<string, string | null>();
const listeners = new Set<() => void>();

function read(key: string): string | null {
  if (!cache.has(key)) cache.set(key, readLocal(key));
  return cache.get(key) ?? null;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setPref(key: string, value: string): void {
  cache.set(key, value);
  writeLocal(key, value);
  listeners.forEach((listener) => listener());
}

/** 저장된 값 그대로. 한 번도 바꾼 적이 없으면 null */
export function usePrefValue(key: string): string | null {
  return useSyncExternalStore(
    subscribe,
    () => read(key),
    () => null,
  );
}

/** 켜져 있는지. 한 번도 바꾼 적이 없으면 켜진 것으로 본다. */
export function usePrefOn(key: string): boolean {
  const value = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => null,
  );
  return value !== 'off';
}
