import { StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

/** 아직 만들지 않은 화면의 자리 표시. 그 화면을 만들 때 지운다. */
export function ComingSoon({ title, detail }: { title: string; detail: string }) {
  const { theme } = useAppTheme();

  return (
    <View style={[styles.screen, { backgroundColor: theme.background }]}>
      <View style={styles.card}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.detail}>{detail}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, padding: 20 },
  card: { backgroundColor: base.card, borderRadius: 20, padding: 16, gap: 4 },
  title: { fontSize: 17, fontWeight: '700', color: base.ink },
  detail: { fontSize: 13, color: base.sub },
});
