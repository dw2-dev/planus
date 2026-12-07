/**
 * 서버나 폰이 준 오류를 사람이 읽을 말로 바꾼다.
 * 여행·준비·일정·예산이 같은 말을 쓰도록 한곳에 모았다.
 */
export type ServerError = { code?: string; message: string };

const OFFLINE = '인터넷 연결을 확인하고 다시 해 주세요.';

/** 인터넷이 끊겼을 때 나오는 오류인지 */
function isOffline(message: string): boolean {
  return /network|fetch|timed? ?out|offline/i.test(message);
}

/** 인터넷이 안 돼서 난 오류인지(그러면 폰에 적어 뒀다가 나중에 다시 보낼 수 있다). */
export function isOfflineError(error: unknown): boolean {
  if (!error || typeof error !== 'object' || !('message' in error)) return false;
  const message = String((error as { message: unknown }).message);
  return message === OFFLINE || isOffline(message);
}

/**
 * 표를 읽고 쓰다 난 오류. what에는 "여행", "준비", "일정", "예산"처럼 무엇을 하다 났는지 넣는다.
 * 여기서 모르는 오류는 뒤에 원래 말을 붙여 둔다(무슨 일인지 찾아볼 수 있게).
 */
export function explainServerError(error: ServerError, what: string): Error {
  // 표나 함수가 서버에 없을 때: 아직 SQL을 실행하지 않았다는 뜻이다.
  if (error.code === 'PGRST205' || error.code === 'PGRST202' || error.code === '42P01') {
    return new Error(
      `서버에 ${what} 표가 아직 없어요. supabase/migrations의 SQL을 Supabase에서 먼저 실행해 주세요.`,
    );
  }
  if (error.code === '42501') return new Error('보기만 할 수 있는 여행이라 바꿀 수 없어요.');
  if (error.code === '23514') return new Error('입력한 값을 다시 확인해 주세요.');
  if (error.code === '23503') return new Error('방금 지워진 항목이에요. 화면을 다시 열어 주세요.');
  if (error.code === 'PGRST301' || /jwt/i.test(error.message)) {
    return new Error('오래 켜 두어서 연결이 끊겼어요. 앱을 껐다 켜 주세요.');
  }
  if (isOffline(error.message)) return new Error(OFFLINE);
  return new Error(`문제가 생겼어요. 잠시 뒤에 다시 해 주세요. (${error.message})`);
}

/** 화면에서 잡은 오류를 보여 줄 말로. Error가 아니면 fallback을 쓴다. */
export function messageOf(error: unknown, fallback: string): string {
  if (!(error instanceof Error) || !error.message) return fallback;
  return isOffline(error.message) ? OFFLINE : error.message;
}

/** 로그인(가입 없는 로그인, 이메일 연결)에서 난 오류 */
export function explainAuthError(error: {
  code?: string;
  message: string;
  status?: number;
}): Error {
  const { code, message } = error;
  if (code === 'anonymous_provider_disabled' || /anonymous sign-ins are disabled/i.test(message)) {
    return new Error(
      'Supabase에서 가입 없는 로그인이 꺼져 있어요. Authentication > Sign In / Providers에서 Anonymous sign-ins를 켜 주세요.',
    );
  }
  if (code === 'email_exists' || /already been registered/i.test(message)) {
    return new Error(
      '이 이메일은 이미 다른 계정에 연결돼 있어요. 그 계정을 쓰려면 "쓰던 계정 불러오기"로 들어가 주세요.',
    );
  }
  if (code === 'otp_expired' || /expired|invalid/i.test(message)) {
    return new Error('코드가 틀렸거나 시간이 지났어요. 코드를 다시 받아 주세요.');
  }
  if (
    code === 'otp_disabled' ||
    code === 'user_not_found' ||
    /signups not allowed/i.test(message)
  ) {
    return new Error('이 이메일로 연결한 계정을 찾지 못했어요. 주소를 다시 확인해 주세요.');
  }
  if (
    code === 'over_email_send_rate_limit' ||
    code === 'over_request_rate_limit' ||
    error.status === 429 ||
    /rate limit|security purposes/i.test(message)
  ) {
    return new Error('메일을 너무 자주 보냈어요. 조금 있다가 다시 해 주세요.');
  }
  if (code === 'email_address_invalid' || code === 'validation_failed') {
    return new Error('이메일 주소를 다시 확인해 주세요.');
  }
  if (code === 'email_provider_disabled') {
    return new Error(
      'Supabase에서 이메일 로그인이 꺼져 있어요. Authentication > Sign In / Providers에서 Email을 켜 주세요.',
    );
  }
  if (isOffline(message)) return new Error(OFFLINE);
  return new Error(`문제가 생겼어요. 잠시 뒤에 다시 해 주세요. (${message})`);
}
