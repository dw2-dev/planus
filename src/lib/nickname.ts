/**
 * 닉네임 규칙: 딱 한 글자. 같은 여행 안에서는 서로 달라야 한다.
 * 겹치는지는 서버가 본다(supabase/migrations의 nickname_rule). 여기서는 글자 수만 본다.
 */

/** 글자 수. 한글 한 자, 영문 한 자를 하나로 센다. */
function letters(text: string): string[] {
  return Array.from(text.trim());
}

/**
 * 폰에 적어 둔 예전 이름(여러 글자일 수 있다)에서 첫 글자만 꺼낸다. 입력 칸을 미리 채울 때 쓴다.
 * 입력 칸에 못 넣는 글자(그림 글자처럼 두 칸을 차지하는 것)면 비워 둔다.
 */
export function firstLetter(text: string | null | undefined): string {
  const first = letters(text ?? '')[0] ?? '';
  return first.length === 1 ? first : '';
}

/** 닉네임으로 쓸 수 없으면 그 까닭을, 쓸 수 있으면 null을 돌려준다. */
export function nicknameProblem(text: string): string | null {
  const count = letters(text).length;
  if (count === 0) return '여기서 쓸 이름을 한 글자로 넣어 주세요.';
  if (count > 1) return '이름은 한 글자만 쓸 수 있어요.';
  return null;
}
