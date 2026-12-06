/**
 * 로그인 열쇠(세션)를 두는 곳의 웹 쪽. 브라우저에는 보안 저장소가 없어서 localStorage를 쓴다.
 * 폰 쪽은 session-storage.ts.
 */
export const sessionStorage = typeof localStorage === 'undefined' ? undefined : localStorage;
