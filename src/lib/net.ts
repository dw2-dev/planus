/**
 * 지금 서버와 이야기가 되는지. 읽기나 쓰기가 "인터넷이 안 돼서" 실패하면 false,
 * 한 번이라도 성공하면 다시 true가 된다. 화면 아래의 안내가 이 값을 본다.
 */
import { useSyncExternalStore } from 'react';

let online = true;
const listeners = new Set<() => void>();

export function setOnline(next: boolean): void {
  if (online === next) return;
  online = next;
  listeners.forEach((listener) => listener());
}

export function isOnline(): boolean {
  return online;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, isOnline, () => true);
}
