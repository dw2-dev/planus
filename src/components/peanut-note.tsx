import { StyleSheet, Text, View } from 'react-native';

import { Peanut } from '@/components/peanut';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

/** 피넛과 말풍선 한 줄. 홈 인사말, 다 했을 때처럼 몇 군데에서만 쓴다. */
export function PeanutNote({ title, text }: { title: string; text?: string }) {
  const { theme } = useAppTheme();
  return (
    <View style={styles.row}>
      <Peanut />
      <View style={[styles.bubble, { backgroundColor: theme.tint }]}>
        <View style={[styles.tail, { backgroundColor: theme.tint }]} />
        <Text style={styles.title}>{title}</Text>
        {!!text && <Text style={styles.text}>{text}</Text>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bubble: { flex: 1, minWidth: 0, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 16 },
  tail: {
    position: 'absolute',
    left: -5,
    top: '50%',
    width: 12,
    height: 12,
    marginTop: -6,
    borderRadius: 2,
    transform: [{ rotate: '45deg' }],
  },
  title: { fontSize: 14, fontWeight: '700', color: base.ink },
  text: { fontSize: 12, color: base.sub },
});
