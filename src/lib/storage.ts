/**
 * 폰에만 남기는 작은 값(테마 같은 내 설정)을 읽고 쓴다.
 * 폰에서는 expo-sqlite가 넣어 주는 localStorage를, 웹에서는 브라우저의 것을 쓴다.
 */
import 'expo-sqlite/localStorage/install';

export function readLocal(key: string): string | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeLocal(key: string, value: string): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(key, value);
  } catch {
    // 저장에 실패해도 앱은 계속 쓸 수 있어야 한다. 다음에 켜면 기본값으로 돌아갈 뿐이다.
  }
}

export function removeLocal(key: string): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(key);
  } catch {
    // 못 지워도 앱은 계속 쓸 수 있어야 한다.
  }
}

/** 지난번에 쓴 내 이름. 새 여행을 만들거나 참여할 때 미리 채워 준다. */
export const NICKNAME_KEY = 'planus.nickname';
