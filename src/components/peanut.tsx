import Svg, { Circle, Ellipse, Path } from 'react-native-svg';

import { useAppTheme } from '@/theme/theme-context';

/** 마스코트 피넛(턱시도 고양이). 나비넥타이만 테마 색을 따른다. 그림은 시안의 것 그대로다. */
export function Peanut({ size = 52 }: { size?: number }) {
  const { theme } = useAppTheme();
  const fur = '#262A33';
  const pink = '#F4A3AE';
  const eye = '#F2CF5B';
  const bow = theme.accent;

  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" fill="none" accessibilityLabel="피넛">
      <Path d="M9 28L13 7l16 10z" fill={fur} stroke={fur} strokeWidth={3} strokeLinejoin="round" />
      <Path d="M55 28L51 7 35 17z" fill={fur} stroke={fur} strokeWidth={3} strokeLinejoin="round" />
      <Path d="M14.5 20l1.5-7.5 6 4z" fill={pink} />
      <Path d="M49.5 20l-1.5-7.5-6 4z" fill={pink} />
      <Ellipse cx={32} cy={35} rx={24} ry={19.5} fill={fur} />
      <Path
        d="M32 23c-2 8-10.5 11-11 19C20.6 48.5 26 52.5 32 52.5S43.4 48.5 43 42C42.5 34 34 31 32 23z"
        fill="#FFFFFF"
      />
      <Ellipse cx={20.5} cy={32.5} rx={4.4} ry={4.8} fill={eye} />
      <Ellipse cx={43.5} cy={32.5} rx={4.4} ry={4.8} fill={eye} />
      <Ellipse cx={20.5} cy={32.5} rx={2.5} ry={3.3} fill={fur} />
      <Ellipse cx={43.5} cy={32.5} rx={2.5} ry={3.3} fill={fur} />
      <Circle cx={21.7} cy={30.6} r={1.1} fill="#FFFFFF" />
      <Circle cx={44.7} cy={30.6} r={1.1} fill="#FFFFFF" />
      <Path d="M29.6 39.2h4.8L32 42z" fill={pink} stroke={pink} strokeWidth={1} strokeLinejoin="round" />
      <Path
        d="M32 42.5v1.8M32 44.3c-1.4 2-3.9 2-5 .4M32 44.3c1.4 2 3.9 2 5 .4"
        stroke={fur}
        strokeWidth={1.4}
        strokeLinecap="round"
      />
      <Path
        d="M17 42l-6-1.2M17 45l-6 1.2M47 42l6-1.2M47 45l6 1.2"
        stroke="#FFFFFF"
        strokeWidth={1.1}
        strokeLinecap="round"
        opacity={0.8}
      />
      <Path
        d="M32 57l-8.5-4.5v9zM32 57l8.5-4.5v9z"
        fill={bow}
        stroke={bow}
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
      <Circle cx={32} cy={57} r={2.6} fill={bow} />
    </Svg>
  );
}

/** 홈 머리의 설정 아이콘(슬라이더 모양) */
export function SettingsIcon({ color, size = 22 }: { color: string; size?: number }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 22 22"
      fill="none"
      stroke={color}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round">
      <Path d="M3 6h9M16 6h3M3 11h3M10 11h9M3 16h11M18 16h1" />
      <Circle cx={14} cy={6} r={2} />
      <Circle cx={8} cy={11} r={2} />
      <Circle cx={16} cy={16} r={2} />
    </Svg>
  );
}
