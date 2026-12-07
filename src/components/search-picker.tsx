import { useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

export type PickerItem = {
  key: string;
  title: string;
  /** 제목 아래 작은 글(그 돈을 쓰는 나라 같은) */
  detail?: string;
};

type Props = {
  visible: boolean;
  title: string;
  placeholder: string;
  /** 찾는 말에 맞는 항목을 돌려준다. 빈칸이면 모두 */
  search: (query: string) => PickerItem[];
  selected: string | null;
  onPick: (key: string) => void;
  onClose: () => void;
  /** 찾는 것이 없을 때 보여 줄 말 */
  emptyText: string;
};

/** 긴 목록(나라, 통화)에서 찾아서 하나 고르는 화면 */
export function SearchPicker(props: Props) {
  return (
    <Modal visible={props.visible} animationType="slide" onRequestClose={props.onClose}>
      {/* 열 때마다 찾는 말이 비어 있도록, 열려 있을 때만 안쪽을 그린다. */}
      {props.visible && <PickerBody {...props} />}
    </Modal>
  );
}

function PickerBody({ title, placeholder, search, selected, onPick, onClose, emptyText }: Props) {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const items = search(query);

  return (
    <View
      style={[styles.screen, { paddingTop: insets.top + 8, backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        <Pressable
          style={styles.close}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="닫기">
          <Text style={styles.closeLabel}>닫기</Text>
        </Pressable>
      </View>

      <TextInput
        style={styles.input}
        value={query}
        onChangeText={setQuery}
        placeholder={placeholder}
        placeholderTextColor="#8A94A3"
        accessibilityLabel={placeholder}
        autoCorrect={false}
        returnKeyType="search"
      />

      <FlatList
        style={styles.flex}
        data={items}
        keyExtractor={(item) => item.key}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 24 }]}
        ListEmptyComponent={<Text style={styles.empty}>{emptyText}</Text>}
        renderItem={({ item }) => {
          const picked = item.key === selected;
          return (
            <Pressable
              style={[styles.row, picked && { borderColor: theme.accent, borderWidth: 2 }]}
              onPress={() => onPick(item.key)}
              accessibilityRole="radio"
              accessibilityState={{ checked: picked }}
              accessibilityLabel={item.detail ? `${item.title}, ${item.detail}` : item.title}>
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>{item.title}</Text>
                {item.detail ? <Text style={styles.rowDetail}>{item.detail}</Text> : null}
              </View>
              {picked && <Text style={[styles.mark, { color: theme.accentText }]}>✓</Text>}
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 20, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 18, fontWeight: '700', color: base.ink },
  close: { minHeight: 44, minWidth: 44, alignItems: 'flex-end', justifyContent: 'center' },
  closeLabel: { fontSize: 15, fontWeight: '700', color: base.ink },
  input: {
    flexShrink: 0,
    height: 48,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: base.border,
    borderRadius: 12,
    backgroundColor: base.card,
    fontSize: 15,
    color: base.ink,
  },
  flex: { flex: 1 },
  list: { gap: 8 },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: base.border,
    borderRadius: 12,
    backgroundColor: base.card,
  },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 15, fontWeight: '700', color: base.ink },
  rowDetail: { fontSize: 12, color: base.sub },
  mark: { fontSize: 18, fontWeight: '700' },
  empty: { paddingVertical: 24, fontSize: 14, color: base.sub, textAlign: 'center' },
});
