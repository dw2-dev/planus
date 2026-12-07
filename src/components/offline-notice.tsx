import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useOnline } from '@/lib/net';
import { dismissDropped, useOutbox } from '@/lib/outbox';
import { base } from '@/theme/themes';

/**
 * 인터넷이 안 될 때와, 폰에 적어 둔 것이 아직 서버에 안 올라갔을 때만 보이는 한 줄 안내.
 * 다 올라가고 연결돼 있으면 아무것도 그리지 않는다.
 */
export function OfflineNotice() {
  const online = useOnline();
  const { count, dropped } = useOutbox();

  if (online && count === 0 && !dropped) return null;

  let line: string | null = null;
  if (!online) {
    line =
      count > 0
        ? `인터넷이 안 돼요. ${count}건을 폰에 적어 뒀고, 연결되면 올려요.`
        : '인터넷이 안 돼요. 지난번에 받은 내용을 보여 주고 있어요.';
  } else if (count > 0) {
    line = `폰에 적어 둔 ${count}건을 올리는 중이에요.`;
  }

  return (
    <View style={styles.wrap} accessibilityRole="alert">
      {line && <Text style={styles.text}>{line}</Text>}
      {dropped && (
        <View style={styles.dropped}>
          <Text style={[styles.text, styles.droppedText]}>
            폰에 적어 둔 것 중 올리지 못한 것이 있어요. {dropped}
          </Text>
          <Pressable
            style={styles.close}
            onPress={dismissDropped}
            accessibilityRole="button"
            accessibilityLabel="안내 닫기">
            <Text style={styles.closeLabel}>닫기</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: base.warningTint, paddingHorizontal: 16, paddingVertical: 8, gap: 4 },
  text: { fontSize: 12, color: base.warning },
  dropped: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  droppedText: { flex: 1 },
  close: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  closeLabel: { fontSize: 13, fontWeight: '700', color: base.warning },
});
