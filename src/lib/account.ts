/**
 * 계정 연결. 가입 없이 쓰던 사용자에 이메일을 붙여서 폰을 바꿔도 이어 쓸 수 있게 한다.
 * 비밀번호는 없다. 메일로 온 코드로 확인한다. 서버에 남는 개인정보는 이메일 주소 하나다.
 */
import { explainAuthError, explainServerError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

function auth() {
  if (!supabase) throw new Error('서버에 연결되지 않았어요');
  return supabase.auth;
}

export function cleanEmail(text: string): string {
  return text.trim().toLowerCase();
}

export function isEmail(text: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail(text));
}

/** 메일로 온 코드는 숫자 6~10자리다(Supabase 설정에 따라 길이가 다르다). */
export function cleanCode(text: string): string {
  return text.replace(/\D/g, '').slice(0, 10);
}

export function isCode(text: string): boolean {
  return /^\d{6,10}$/.test(text);
}

/** 지금 쓰는 사용자에 이메일을 붙이려고 확인 코드를 보낸다. */
export async function sendLinkCode(email: string): Promise<void> {
  const { error } = await auth().updateUser({ email: cleanEmail(email) });
  if (error) throw explainAuthError(error);
}

/** 코드가 맞으면 지금까지의 여행이 그 이메일 계정에 그대로 붙는다. */
export async function confirmLinkCode(email: string, code: string): Promise<void> {
  const { error } = await auth().verifyOtp({ email: cleanEmail(email), token: code, type: 'email_change' });
  if (error) throw explainAuthError(error);
}

/** 전에 이메일을 연결해 둔 계정으로 들어가려고 코드를 보낸다. 새 계정은 만들지 않는다. */
export async function sendSignInCode(email: string): Promise<void> {
  const { error } = await auth().signInWithOtp({
    email: cleanEmail(email),
    options: { shouldCreateUser: false },
  });
  if (error) throw explainAuthError(error);
}

/** 코드가 맞으면 이 폰이 그 계정으로 바뀐다. 이 폰에서 가입 없이 쓰던 사용자는 더 볼 수 없다. */
export async function confirmSignInCode(email: string, code: string): Promise<void> {
  const { error } = await auth().verifyOtp({ email: cleanEmail(email), token: code, type: 'email' });
  if (error) throw explainAuthError(error);
}

/** 이 계정으로 들어와 있는 모든 폰에서 로그아웃한다. 이 폰은 가입 없는 새 사용자로 돌아간다. */
export async function signOutEverywhere(): Promise<void> {
  const { error } = await auth().signOut({ scope: 'global' });
  if (error) throw explainAuthError(error);
}

/** 서버에서 내 계정과 내가 만든 것을 지운다. 되돌릴 수 없다. */
export async function deleteAccount(): Promise<void> {
  if (!supabase) throw new Error('서버에 연결되지 않았어요');
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw explainServerError(error, '계정');
  // 서버의 사용자는 이미 없다. 이 폰에 남은 로그인 정보만 지운다.
  await supabase.auth.signOut({ scope: 'local' });
}
