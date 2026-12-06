import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { SecondaryButton } from '@/components/form';
import { Peanut } from '@/components/peanut';
import { base } from '@/theme/themes';

type Props = {
  title: string;
  text?: string;
  /** 피넛을 같이 그릴지. 화면 전체가 비었을 때만 쓴다. */
  peanut?: boolean;
  children?: ReactNode;
};

/** 보여 줄 것이 없을 때의 안내: 한 줄 제목, 한두 줄 설명, 필요하면 버튼 */
export function EmptyState({ title, text, peanut, children }: Props) {
  return (
    <View style={styles.box}>
      {peanut && <Peanut size={56} />}
      <Text style={styles.title}>{title}</Text>
      {!!text && <Text style={styles.text}>{text}</Text>}
      {children && <View style={styles.actions}>{children}</View>}
    </View>
  );
}

/** 여행 화면을 열었는데 그 여행이 내 목록에 없을 때 */
export function TripMissing() {
  const router = useRouter();
  return (
    <EmptyState
      peanut
      title="여행을 찾지 못했어요"
      text={'지워졌거나 내가 나간 여행일 수 있어요.\n초대받은 여행이면 코드로 다시 들어올 수 있어요.'}>
      <SecondaryButton label="홈으로" onPress={() => router.dismissTo('/')} />
    </EmptyState>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', gap: 6, paddingVertical: 12, paddingHorizontal: 8 },
  title: { marginTop: 6, fontSize: 16, fontWeight: '700', color: base.ink, textAlign: 'center' },
  text: { fontSize: 13, lineHeight: 20, color: base.sub, textAlign: 'center' },
  actions: { marginTop: 10, minWidth: 160 },
});
