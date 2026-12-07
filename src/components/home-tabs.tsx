import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

export type HomeTab = 'start' | 'trips' | 'map';

const TABS: { key: HomeTab; label: string }[] = [
  { key: 'start', label: '시작' },
  { key: 'trips', label: '목록' },
  { key: 'map', label: '지도' },
];

/** 홈 아래 메뉴: 시작 | 목록 | 지도. 여행 안으로 들어가면 여행 메뉴(TripTabs)로 바뀐다. */
export function HomeTabs({
  current,
  onChange,
}: {
  current: HomeTab;
  onChange: (tab: HomeTab) => void;
}) {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 6) }]}
      accessibilityRole="tablist">
      {TABS.map((tab) => {
        const active = tab.key === current;
        return (
          <Pressable
            key={tab.key}
            style={styles.item}
            onPress={() => onChange(tab.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${tab.label} 메뉴`}>
            <View style={[styles.mark, active && { backgroundColor: theme.accent }]} />
            <Text style={[styles.label, active && { color: theme.accentText, fontWeight: '700' }]}>
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: base.card,
    borderTopWidth: 1,
    borderTopColor: base.line,
    paddingHorizontal: 8,
  },
  item: { flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 5 },
  mark: { width: 20, height: 3, borderRadius: 2, backgroundColor: 'transparent' },
  label: { fontSize: 13, color: base.sub },
});
