import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useSession, type SessionState } from '@/lib/session';
import { useAppTheme } from '@/theme/theme-context';
import { base, themeKeys, themes } from '@/theme/themes';

function connectionText(session: SessionState): { label: string; detail: string } {
  switch (session.status) {
    case 'ready':
      return { label: '연결됨', detail: `가입 없이 들어와 있어요 · 사용자 ${session.userId.slice(0, 8)}` };
    case 'loading':
      return { label: '확인하는 중', detail: '서버에 연결하고 있어요' };
    case 'unconfigured':
      return { label: '연결 전', detail: '.env 파일에 Supabase 주소와 키를 넣어야 해요' };
    case 'error':
      return { label: '연결 실패', detail: session.message };
  }
}

/** 설정. 지금은 테마 색과 서버 연결 상태만 있다(시안 43). 알림과 잠금은 그 기능을 만들 때 붙인다. */
export default function SettingsScreen() {
  const { theme, themeKey, setThemeKey } = useAppTheme();
  const { session, retry } = useSession();
  const connection = connectionText(session);

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>테마 색</Text>
        <View style={styles.swatches} accessibilityRole="radiogroup">
          {themeKeys.map((key) => {
            const item = themes[key];
            const picked = key === themeKey;
            return (
              <Pressable
                key={key}
                style={styles.swatch}
                onPress={() => setThemeKey(key)}
                accessibilityRole="radio"
                accessibilityState={{ checked: picked }}
                accessibilityLabel={item.name}>
                <View style={[styles.ring, picked && { borderColor: item.accentText }]}>
                  <View style={[styles.dot, { backgroundColor: item.accent }]} />
                </View>
                <Text style={[styles.swatchLabel, picked && styles.swatchLabelPicked]}>
                  {item.name}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View style={[styles.preview, { backgroundColor: theme.tint }]}>
          <Text style={[styles.previewLabel, { color: theme.accentText }]}>
            {theme.name} 테마를 쓰고 있어요
          </Text>
        </View>
      </View>

      <View style={styles.card}>
        <View style={styles.row}>
          <Text style={styles.cardTitle}>서버 연결</Text>
          <Text style={styles.status}>{connection.label}</Text>
        </View>
        <Text style={styles.detail}>{connection.detail}</Text>
        {session.status === 'error' && (
          <Pressable
            style={[styles.retry, { backgroundColor: theme.accent }]}
            onPress={retry}
            accessibilityRole="button">
            <Text style={[styles.retryLabel, { color: theme.onAccent }]}>다시 시도</Text>
          </Pressable>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 12 },
  card: { backgroundColor: base.card, borderRadius: 20, padding: 16, gap: 10 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: base.ink },
  swatches: { flexDirection: 'row', justifyContent: 'space-between' },
  swatch: { minWidth: 52, minHeight: 72, alignItems: 'center', gap: 4 },
  ring: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 36, height: 36, borderRadius: 18 },
  swatchLabel: { fontSize: 12, color: base.sub },
  swatchLabelPicked: { fontWeight: '700', color: base.ink },
  preview: { borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 },
  previewLabel: { fontSize: 13, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  status: { fontSize: 13, fontWeight: '700', color: base.ink },
  detail: { fontSize: 12, color: base.sub },
  retry: {
    alignSelf: 'flex-start',
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 12,
    justifyContent: 'center',
  },
  retryLabel: { fontSize: 13, fontWeight: '700' },
});
