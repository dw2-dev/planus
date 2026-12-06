/** 서류 보관함에서 폰과 웹이 함께 쓰는 모양. */

export type DocCategory = 'flight' | 'stay' | 'ticket' | 'etc';

export const docCategories: { key: DocCategory; label: string }[] = [
  { key: 'flight', label: '항공' },
  { key: 'stay', label: '숙소' },
  { key: 'ticket', label: '입장권' },
  { key: 'etc', label: '기타' },
];

export function docCategoryLabel(category: DocCategory): string {
  return docCategories.find((c) => c.key === category)?.label ?? '기타';
}

/** 폰에 저장해 둔 서류 하나. 이름도 내용도 서버에는 가지 않는다. */
export type TripDoc = {
  id: string;
  title: string;
  category: DocCategory;
  note: string;
  /** 몇 일차에 쓰는지. 없으면 null */
  day: number | null;
  /** 폰에 저장된 파일 이름(번호.확장자) */
  fileName: string;
  mime: string;
  addedAt: string;
};

export type DocMeta = Pick<TripDoc, 'title' | 'category' | 'note' | 'day'>;

/** 방금 고른(아직 보관함에 안 넣은) 파일 */
export type Picked = { uri: string; name: string; mime: string };

export type UnlockResult =
  /** 잠금을 풀었다 */
  | 'ok'
  /** 이 폰에 화면 잠금이 없어서 잠금 없이 연다 */
  | 'no-lock'
  /** 취소했거나 실패했다 */
  | 'failed';

export function isImage(mime: string): boolean {
  return mime.startsWith('image/');
}

/** 목록에 보일 종류 표시: 사진 / PDF / 파일 */
export function docKindLabel(mime: string): string {
  if (isImage(mime)) return '사진';
  if (mime === 'application/pdf') return 'PDF';
  return '파일';
}
