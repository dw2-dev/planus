import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { explainAuthError, isOfflineError } from '@/lib/errors';
import { readLocal, removeLocal, writeLocal } from '@/lib/storage';
import { supabase } from '@/lib/supabase';

/** 이 폰에 마지막으로 들어와 있던 사용자. 인터넷 없이 켰을 때 지난번 내용을 보여 주려고 적어 둔다. */
const LAST_USER_KEY = 'planus.lastUser';

function rememberUser(userId: string, email: string | null) {
  writeLocal(LAST_USER_KEY, JSON.stringify({ userId, email }));
}

function rememberedUser(): { userId: string; email: string | null } | null {
  try {
    const saved = JSON.parse(readLocal(LAST_USER_KEY) ?? 'null') as {
      userId?: unknown;
      email?: unknown;
    } | null;
    if (!saved || typeof saved.userId !== 'string') return null;
    return { userId: saved.userId, email: typeof saved.email === 'string' ? saved.email : null };
  } catch {
    return null;
  }
}

/**
 * 가입 없는 로그인: 앱을 처음 켜면 익명 사용자로 들어가고, 그 뒤로는 폰에 남은 세션을 다시 쓴다.
 * - unconfigured: .env에 Supabase 주소와 키가 아직 없다
 * - loading: 세션을 확인하는 중
 * - ready: 로그인됨 (userId가 이 폰의 사용자, email은 계정에 연결한 이메일. 연결 전이면 null)
 * - error: 연결이나 로그인에 실패
 */
export type SessionState =
  | { status: 'unconfigured' }
  | { status: 'loading' }
  | { status: 'ready'; userId: string; email: string | null }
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
          const user = existing.data.session.user;
          rememberUser(user.id, user.email || null);
          setSession({ status: 'ready', userId: user.id, email: user.email || null });
          return;
        }

        const created = await client.auth.signInAnonymously();
        if (cancelled) return;
        if (created.error) throw created.error;
        if (!created.data.user) throw new Error('사용자 정보가 오지 않았어요');
        rememberUser(created.data.user.id, null);
        setSession({ status: 'ready', userId: created.data.user.id, email: null });
      } catch (error) {
        if (cancelled) return;
        // 인터넷이 안 돼서 로그인을 확인하지 못했을 뿐이면, 이 폰에 있던 사용자로 지난번 내용을 보여 준다.
        // 새 사용자를 만들지는 않는다. 연결되면 자동 연장이 로그인을 다시 잡는다.
        const last = isOfflineError(error) ? rememberedUser() : null;
        if (last) {
          setSession({ status: 'ready', userId: last.userId, email: last.email });
          return;
        }
        const message =
          error && typeof error === 'object' && 'message' in error
            ? explainAuthError(error as { code?: string; message: string }).message
            : '서버에 연결하지 못했어요. 다시 시도해 주세요.';
        setSession({ status: 'error', message });
      }
    }

    signIn();

    const { data } = client.auth.onAuthStateChange((event, next) => {
      if (next) {
        rememberUser(next.user.id, next.user.email || null);
        setSession({ status: 'ready', userId: next.user.id, email: next.user.email || null });
      } else if (event === 'SIGNED_OUT') {
        removeLocal(LAST_USER_KEY);
        // 로그아웃하거나 계정을 지운 뒤: 가입 없는 새 사용자로 다시 들어간다.
        // 이 콜백 안에서 바로 로그인 함수를 부르면 멈출 수 있어서 한 박자 뒤에 부른다.
        setSession({ status: 'loading' });
        setTimeout(() => {
          if (!cancelled) signIn();
        }, 0);
      }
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
