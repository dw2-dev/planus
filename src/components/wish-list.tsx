import { Link } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Check } from '@/components/controls';
import { ErrorBox } from '@/components/form';
import {
  formatMoney,
  fundsSummary,
  setWishBought,
  wishSummary,
  type Money,
  type WishItem,
} from '@/lib/money';
import type { Member, Trip } from '@/lib/trips';
import { moneyChanged, patchMoney } from '@/lib/use-money';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

type Props = { trip: Trip; money: Money; me: Member };

/** 사고 싶은 것(시안 14). 예상 가격을 더해 남은 돈과 견줘 보고, 산 것은 체크한다. */
export function WishList({ trip, money, me }: Props) {
  const { theme } = useAppTheme();
  const code = trip.currency;
  const [error, setError] = useState<string | null>(null);

  const summary = wishSummary(money.wishes);
  const funds = fundsSummary(money.funds, money.expenses);
  const hasFunds = money.funds.length > 0;
  // 아직 안 산 것이 위, 산 것이 아래
  const rows = [...money.wishes].sort((a, b) => Number(a.bought) - Number(b.bought));

  const ownerName = (item: WishItem) => {
    if (!item.ownerId) return trip.members.length > 1 ? '같이' : '';
    if (item.ownerId === me.userId) return '내 것';
    return `${trip.members.find((m) => m.userId === item.ownerId)?.nickname ?? '나간 메이트'} 것`;
  };

  const toggle = async (item: WishItem) => {
    setError(null);
    const bought = !item.bought;
    patchMoney(trip.id, (m) => ({
      ...m,
      wishes: m.wishes.map((w) => (w.id === item.id ? { ...w, bought } : w)),
    }));
    try {
      await setWishBought(item.id, bought);
    } catch (e) {
      setError(e instanceof Error ? e.message : '바꾸지 못했어요. 다시 해 주세요.');
    }
    await moneyChanged(trip.id);
  };

  let compare: string | null = null;
  if (summary.left > 0 && summary.leftPrice > 0 && hasFunds) {
    compare =
      funds.left >= summary.leftPrice
        ? `남은 돈(${formatMoney(funds.left, code)}) 안에서 살 수 있어요`
        : `남은 돈보다 ${formatMoney(summary.leftPrice - funds.left, code)} 많아요`;
  }

  return (
    <View style={styles.wrap}>
      {rows.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.title}>사고 싶은 것을 적어 두세요</Text>
          <Text style={styles.small}>
            예상 가격을 적으면 모두 더해서 남은 돈으로 살 수 있는지 알려 드려요.
          </Text>
        </View>
      ) : (
        <View style={styles.card}>
          <Text style={styles.small}>아직 안 산 것 {summary.left}개</Text>
          <Text style={styles.big}>{formatMoney(summary.leftPrice, code)}</Text>
          {summary.unpriced > 0 && (
            <Text style={styles.small}>가격을 안 적은 것 {summary.unpriced}개는 빠져 있어요</Text>
          )}
          {compare && (
            <Text
              style={[
                styles.small,
                funds.left < summary.leftPrice && { color: base.warning },
              ]}>
              {compare}
            </Text>
          )}
        </View>
      )}

      <ErrorBox message={error} />

      {rows.length > 0 && (
        <View style={styles.card}>
          {rows.map((item) => {
            const line = [ownerName(item), item.note].filter(Boolean).join(' · ');
            const text = (
              <View style={styles.rowText}>
                <Text style={[styles.rowTitle, item.bought && styles.struck]} numberOfLines={1}>
                  {item.name}
                </Text>
                {!!line && (
                  <Text style={styles.small} numberOfLines={1}>
                    {line}
                  </Text>
                )}
              </View>
            );
            return (
              <View key={item.id} style={styles.row}>
                <Check
                  checked={item.bought}
                  onPress={me.canEdit ? () => toggle(item) : undefined}
                  label={`${item.name} 샀어요`}
                />
                {me.canEdit ? (
                  <Link
                    href={{ pathname: '/trips/[id]/wish', params: { id: trip.id, wish: item.id } }}
                    asChild>
                    <Pressable
                      style={styles.press}
                      accessibilityRole="button"
                      accessibilityLabel={`${item.name} 고치기`}>
                      {text}
                    </Pressable>
                  </Link>
                ) : (
                  <View style={styles.press}>{text}</View>
                )}
                <Text style={[styles.price, item.bought && styles.struck]}>
                  {item.price === null ? '가격 모름' : formatMoney(item.price, code)}
                </Text>
              </View>
            );
          })}
        </View>
      )}

      {me.canEdit && (
        <Link href={{ pathname: '/trips/[id]/wish', params: { id: trip.id } }} asChild>
          <Pressable style={styles.add} accessibilityRole="button" accessibilityLabel="사고 싶은 것 추가">
            <Text style={[styles.addLabel, { color: theme.accentText }]}>+ 사고 싶은 것 추가</Text>
          </Pressable>
        </Link>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  card: { backgroundColor: base.card, borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16, gap: 4 },
  title: { fontSize: 15, fontWeight: '700', color: base.ink },
  small: { fontSize: 12, color: base.sub },
  big: { fontSize: 26, fontWeight: '700', color: base.ink },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 6 },
  press: { flex: 1, minWidth: 0, minHeight: 48, justifyContent: 'center' },
  rowText: { gap: 1 },
  rowTitle: { fontSize: 15, color: base.ink },
  price: { fontSize: 14, fontWeight: '700', color: base.ink },
  struck: { textDecorationLine: 'line-through', color: base.sub },
  add: {
    minHeight: 52,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: base.border,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addLabel: { fontSize: 14, fontWeight: '700' },
});
