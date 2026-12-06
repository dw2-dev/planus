/** 여행마다 고르는 달력 색 12가지. 흰 글자를 올려도 읽히는 색만 있다(시안 02). */
export const tripColors = [
  { name: '파랑', hex: '#2A5FD0' },
  { name: '하늘', hex: '#1C7FA6' },
  { name: '청록', hex: '#0F7B74' },
  { name: '초록', hex: '#177A55' },
  { name: '올리브', hex: '#5E7F14' },
  { name: '겨자', hex: '#8F6A00' },
  { name: '주황', hex: '#B84F17' },
  { name: '빨강', hex: '#C0362C' },
  { name: '분홍', hex: '#B8386F' },
  { name: '자주', hex: '#9C3FA8' },
  { name: '보라', hex: '#6D4AC7' },
  { name: '먹색', hex: '#4A5568' },
] as const;

export const defaultTripColor: string = tripColors[0].hex;
