/**
 * 로그인 열쇠(세션)를 두는 곳. 폰에서는 보안 저장소(iOS 키체인, Android 키스토어)에 둔다.
 * 웹 쪽은 session-storage.web.ts.
 *
 * - 보안 저장소는 한 칸에 큰 값을 못 넣을 수 있어서 여러 칸으로 잘라 넣는다.
 * - 예전 버전이 앱의 일반 저장소에 넣어 둔 열쇠가 있으면 처음 읽을 때 보안 저장소로 옮긴다.
 * - 읽다가 실패하면 "없음"이라고 하지 않고 오류를 낸다. 없음으로 넘기면 새 사용자가 만들어져서
 *   쓰던 여행이 안 보이게 되기 때문이다.
 */
import * as SecureStore from 'expo-secure-store';

import 'expo-sqlite/localStorage/install';

const CHUNK = 1800;
const options: SecureStore.SecureStoreOptions = {
  // 폰을 한 번 푼 뒤에는 화면이 잠겨 있어도 읽을 수 있어야 세션 연장이 끊기지 않는다.
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
};

/** 보안 저장소의 칸 이름에는 영문, 숫자, 점, 줄표, 밑줄만 쓸 수 있다. */
const safe = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, '_');
const countKey = (key: string) => `${safe(key)}.n`;
const partKey = (key: string, index: number) => `${safe(key)}.${index}`;

function readOld(key: string): string | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
  } catch {
    return null;
  }
}

function removeOld(key: string): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
  } catch {
    // 못 지워도 다음에 다시 지운다.
  }
}

async function readCount(key: string): Promise<number> {
  const raw = await SecureStore.getItemAsync(countKey(key), options);
  const count = raw === null ? 0 : Number(raw);
  return Number.isInteger(count) && count > 0 ? count : 0;
}

async function setItem(key: string, value: string): Promise<void> {
  const before = await readCount(key);
  const parts: string[] = [];
  for (let i = 0; i < value.length; i += CHUNK) parts.push(value.slice(i, i + CHUNK));

  for (let i = 0; i < parts.length; i++) {
    await SecureStore.setItemAsync(partKey(key, i), parts[i], options);
  }
  await SecureStore.setItemAsync(countKey(key), String(parts.length), options);
  // 전보다 짧아졌으면 남은 칸을 지운다.
  for (let i = parts.length; i < before; i++) {
    await SecureStore.deleteItemAsync(partKey(key, i), options);
  }
  removeOld(key);
}

async function getItem(key: string): Promise<string | null> {
  const count = await readCount(key);
  if (count === 0) {
    // 예전 자리에 있으면 보안 저장소로 옮긴다.
    const old = readOld(key);
    if (old !== null) await setItem(key, old);
    return old;
  }
  let value = '';
  for (let i = 0; i < count; i++) {
    const part = await SecureStore.getItemAsync(partKey(key, i), options);
    if (part === null) throw new Error('폰에 저장한 로그인 정보를 읽지 못했어요.');
    value += part;
  }
  return value;
}

async function removeItem(key: string): Promise<void> {
  const count = await readCount(key);
  for (let i = 0; i < count; i++) {
    await SecureStore.deleteItemAsync(partKey(key, i), options);
  }
  await SecureStore.deleteItemAsync(countKey(key), options);
  removeOld(key);
}

/** Supabase 로그인이 쓰는 저장소 */
export const sessionStorage = { getItem, setItem, removeItem };
