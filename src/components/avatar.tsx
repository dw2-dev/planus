import { StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '@/theme/theme-context';

/** 메이트 이름의 첫 글자를 넣은 동그라미 */
export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  const { theme } = useAppTheme();

  return (
    <View
      style={[
        styles.circle,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: theme.tint },
      ]}>
      <Text style={[styles.letter, { color: theme.accentText, fontSize: size * 0.4 }]}>
        {Array.from(name.trim())[0] ?? '?'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center' },
  letter: { fontWeight: '700' },
});
