/**
 * 색은 화면설계 캔버스의 값 그대로다.
 * 테마가 바뀌어도 그대로인 색(base)과 테마마다 다른 색(themes)으로 나뉜다.
 */

export const base = {
  ink: '#141C2B',
  sub: '#566173',
  line: '#E1E5EB',
  border: '#C9D0DA',
  card: '#FFFFFF',
  chip: '#EEF1F5',
  green: '#177A55',
  greenTint: '#E3F3EC',
  warning: '#9A4A00',
  warningTint: '#FFF1DC',
  danger: '#C0362C',
  dangerTint: '#FCE9E7',
} as const;

export type AppTheme = {
  /** 설정 화면에 보이는 이름 */
  name: string;
  /** 버튼처럼 색을 채우는 곳 */
  accent: string;
  /** accent 위에 올리는 글자 색 */
  onAccent: string;
  /** 흰 바탕 위에 쓰는 강조 글자 색 */
  accentText: string;
  /** 옅은 강조 바탕 */
  tint: string;
  /** 화면 바탕 */
  background: string;
};

export const themes = {
  rose: {
    name: '로즈',
    accent: '#C73B62',
    onAccent: '#FFFFFF',
    accentText: '#C73B62',
    tint: '#FDECEF',
    background: '#FAF6F6',
  },
  mint: {
    name: '민트',
    accent: '#0B7F64',
    onAccent: '#FFFFFF',
    accentText: '#0B7F64',
    tint: '#E3F4EE',
    background: '#F4F8F6',
  },
  lavender: {
    name: '라벤더',
    accent: '#6B4FD0',
    onAccent: '#FFFFFF',
    accentText: '#6B4FD0',
    tint: '#EEEAFB',
    background: '#F6F5FA',
  },
  sky: {
    name: '하늘',
    accent: '#2468D6',
    onAccent: '#FFFFFF',
    accentText: '#2468D6',
    tint: '#E7F0FD',
    background: '#F3F6FA',
  },
  yellow: {
    name: '노랑',
    accent: '#FFD338',
    onAccent: '#141C2B',
    accentText: '#7A5600',
    tint: '#FFF6D6',
    background: '#FAF8F2',
  },
} as const satisfies Record<string, AppTheme>;

export type ThemeKey = keyof typeof themes;

export const themeKeys = Object.keys(themes) as ThemeKey[];

/** 기본 테마(파란색). 설정에서 한 번이라도 고른 사람은 고른 색을 그대로 쓴다. */
export const defaultThemeKey: ThemeKey = 'sky';

export function isThemeKey(value: unknown): value is ThemeKey {
  return typeof value === 'string' && value in themes;
}
