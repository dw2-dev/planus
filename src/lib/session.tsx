import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { supabase } from '@/lib/supabase';

/**
 * 가입 없는 로그인: 앱을 처음 켜면 익명 사용자로 들어가고, 그 뒤로는 폰에 남은 세션을 다시 쓴다.
 * - unconfigured: .env에 Supabase 주소와 키가 아직 없다
 * - loading: 세션을 확인하는 중
 * - ready: 로그인됨 (userId가 이 폰의 사용자)
 * - error: 연결이나 로그인에 실패
 */
export type SessionState =
  | { status: 'unconfigured' }
  | { status: 'loading' }
  | { status: 'ready'; userId: string }
  | { status: 'error'; message: string };

type SessionContextValue = {
  session: SessionState;
  retry: () => void;
};

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionState>(
    supabase ? { status: 'loading' } : { status: 'unconfigured' },
  );
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let cancelled = false;

    async function signIn() {
      try {
        const existing = await client.auth.getSession();
        if (cancelled) return;
        if (existing.error) throw existing.error;
        if (existing.data.session) {
          setSession({ status: 'ready', userId: existing.data.session.user.id });
          return;
        }

        const created = await client.auth.signInAnonymously();
        if (cancelled) return;
        if (created.error) throw created.error;
        if (!created.data.user) throw new Error('사용자 정보가 오지 않았어요');
        setSession({ status: 'ready', userId: created.data.user.id });
      } catch (error) {
        if (cancelled) return;
        setSession({
          status: 'error',
          message: error instanceof Error ? error.message : '알 수 없는 오류',
        });
      }
    }

    signIn();

    const { data } = client.auth.onAuthStateChange((_event, next) => {
      if (next) setSession({ status: 'ready', userId: next.user.id });
    });

    return () => {
      cancelled = true;
      data.subscription.unsubscribe();
    };
  }, [attempt]);

  // 폰에서는 앱이 앞에 있을 때만 세션을 자동으로 연장한다.
  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    if (AppState.currentState === 'active') client.auth.startAutoRefresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') client.auth.startAutoRefresh();
      else client.auth.stopAutoRefresh();
    });
    return () => {
      subscription.remove();
      client.auth.stopAutoRefresh();
    };
  }, []);

  const retry = () => {
    if (!supabase) return;
    setSession({ status: 'loading' });
    setAttempt((n) => n + 1);
  };

  return <SessionContext value={{ session, retry }}>{children}</SessionContext>;
}

export function useSession(): SessionContextValue {
  const value = use(SessionContext);
  if (!value) throw new Error('useSession은 SessionProvider 안에서만 쓸 수 있다');
  return value;
}
