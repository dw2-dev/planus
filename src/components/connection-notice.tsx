import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useSession } from '@/lib/session';
import { base } from '@/theme/themes';

/** 서버에 연결되지 않았을 때만 보이는 안내. 연결되면 아무것도 그리지 않는다. */
export function ConnectionNotice() {
  const { session, retry } = useSession();

  if (session.status === 'ready' || session.status === 'loading') return null;

  if (session.status === 'unconfigured') {
    return (
      <View style={[styles.box, { backgroundColor: base.warningTint }]}>
        <Text style={[styles.title, { color: base.warning }]}>서버 연결 전이에요</Text>
        <Text style={styles.text}>
          .env 파일에 Supabase 주소와 키를 넣고 앱을 다시 켜면 연결돼요.
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.box, { backgroundColor: base.dangerTint }]}>
      <Text style={[styles.title, { color: base.danger }]}>서버에 연결하지 못했어요</Text>
      <Text style={styles.text}>{session.message}</Text>
      <Pressable style={styles.retry} onPress={retry} accessibilityRole="button">
        <Text style={styles.retryLabel}>다시 시도</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14, gap: 2 },
  title: { fontSize: 14, fontWeight: '700' },
  text: { fontSize: 12, color: base.sub },
  retry: {
    alignSelf: 'flex-start',
    minHeight: 44,
    marginTop: 6,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: base.ink,
    justifyContent: 'center',
  },
  retryLabel: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
});
