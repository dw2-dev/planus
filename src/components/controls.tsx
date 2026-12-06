import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

type CheckProps = {
  checked: boolean;
  onPress?: () => void;
  /** 화면 읽기 프로그램이 읽을 이름 */
  label: string;
  /** 누를 수 없는 칸(남의 체크)은 흐리게 보여 주기만 한다 */
  disabled?: boolean;
  size?: number;
};

/** 동그란 체크 칸. 누르는 자리는 44px로 넉넉하게 잡는다. */
export function Check({ checked, onPress, label, disabled, size = 24 }: CheckProps) {
  const { theme } = useAppTheme();
  const readOnly = disabled || !onPress;

  const circle = (
    <View
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2 },
        checked && { backgroundColor: theme.accent, borderColor: theme.accent },
        readOnly && !checked && styles.circleOff,
        readOnly && checked && styles.circleDim,
      ]}>
      {checked && (
        <Text style={[styles.mark, { color: theme.onAccent, fontSize: size * 0.58 }]}>✓</Text>
      )}
    </View>
  );

  if (readOnly) {
    return (
      <View
        style={styles.hit}
        accessibilityRole="checkbox"
        accessibilityLabel={label}
        accessibilityState={{ checked, disabled: true }}>
        {circle}
      </View>
    );
  }

  return (
    <Pressable
      style={styles.hit}
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}>
      {circle}
    </Pressable>
  );
}

/** 여러 개 중 하나를 고르는 알약 모양 버튼 */
export function Chip({
  label,
  selected,
  onPress,
  multi,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** 여러 개를 함께 고를 수 있는 칸이면 true(쉬는 요일처럼) */
  multi?: boolean;
}) {
  const { theme } = useAppTheme();

  return (
    <Pressable
      style={[styles.chip, selected && { backgroundColor: theme.accent, borderColor: theme.accent }]}
      onPress={onPress}
      accessibilityRole={multi ? 'checkbox' : 'radio'}
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}>
      <Text style={[styles.chipLabel, selected && { color: theme.onAccent, fontWeight: '700' }]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** 화면 위쪽의 둘 중 하나 고르기(할 일 / 짐 목록) */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: T; label: string }[];
  value: T;
  onChange: (key: T) => void;
}) {
  return (
    <View style={styles.segmented} accessibilityRole="tablist">
      {options.map((option) => {
        const selected = option.key === value;
        return (
          <Pressable
            key={option.key}
            style={[styles.segment, selected && styles.segmentOn]}
            onPress={() => onChange(option.key)}
            accessibilityRole="tab"
            accessibilityLabel={option.label}
            accessibilityState={{ selected }}>
            <Text style={[styles.segmentLabel, selected && styles.segmentLabelOn]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  hit: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  circle: {
    borderWidth: 1.5,
    borderColor: base.border,
    backgroundColor: base.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleOff: { backgroundColor: base.chip, borderColor: base.line },
  circleDim: { opacity: 0.55 },
  mark: { fontWeight: '700', lineHeight: undefined },
  chip: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: base.border,
    backgroundColor: base.card,
    justifyContent: 'center',
  },
  chipLabel: { fontSize: 14, color: base.ink },
  segmented: { flexDirection: 'row', padding: 4, borderRadius: 14, backgroundColor: base.chip },
  segment: { flex: 1, minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segmentOn: { backgroundColor: base.card },
  segmentLabel: { fontSize: 14, color: base.sub },
  segmentLabelOn: { fontWeight: '700', color: base.ink },
});
