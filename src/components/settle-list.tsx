import { Link } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/avatar';
import { Check } from '@/components/controls';
import { ErrorBox } from '@/components/form';
import { parseKey, type DateKey } from '@/lib/dates';
import { confirm } from '@/lib/dialogs';
import {
  addSettlement,
  balanceTotals,
  balances,
  currencyOf,
  deleteSettlement,
  formatMoney,
  poolShares,
  type DueItem,
  type Money,
  type PersonBalance,
  type Settlement,
} from '@/lib/money';
import { isPendingId } from '@/lib/outbox';
import type { Member, Trip } from '@/lib/trips';
import { moneyChanged, patchMoney } from '@/lib/use-money';
import { useAppTheme } from '@/theme/theme-context';
import { base } from '@/theme/themes';

type Props = { trip: Trip; money: Money; me: Member };

/** 2. 12 */
function monthDay(date: DateKey): string {
  const { month, day } = parseKey(date);
  return `${month + 1}. ${day}`;
}

/**
 * 정산(시안 20, 30, 31, 48). 보는 사람 기준으로 메이트 한 사람이 한 줄이다.
 * 항목마다 주고받았다고 체크하고, 항목과 상관없이 보낸 돈은 금액만 따로 적는다.
 */
export function SettleList({ trip, money: all, me }: Props) {
  // 아직 서버에 안 올라간 지출은 정산에 넣지 않는다(올라간 뒤에 계산된다).
  const money = { ...all, expenses: all.expenses.filter((e) => !isPendingId(e.id)) };
  const code = trip.currency;
  const decimals = currencyOf(code).decimals;
  const [error, setError] = useState<string | null>(null);
  const [opened, setOpened] = useState<Record<string, boolean>>({});
  const [showDone, setShowDone] = useState(false);

  const nameOf = (userId: string) =>
    userId === me.userId
      ? '나'
      : (trip.members.find((m) => m.userId === userId)?.nickname ?? '나간 메이트');

  const people = balances(
    money,
    trip.members.map((m) => m.userId),
    me.userId,
    decimals,
  );
  const totals = balanceTotals(people);
  const open = people.filter((p) => !p.done);
  const done = people.filter((p) => p.done && p.hasAny);
  const none = people.filter((p) => !p.hasAny);
  // 공금에 누가 얼마 넣었는지 적어 뒀을 때만 보여 준다.
  const pool = poolShares(
    money.contributions,
    trip.members.map((m) => m.userId),
    decimals,
  );
  // 사람이 적으면 처음부터 펼쳐 두고, 많으면 한 줄씩 접어 둔다.
  const openByDefault = open.length <= 2;

  if (trip.members.length <= 1 && people.length === 0) {
    return (
      <View style={styles.card}>
        <Text style={styles.title}>혼자 가는 여행이에요</Text>
        <Text style={styles.small}>
          메이트가 들어오면 누가 누구에게 얼마를 줄지 여기에 계산돼요.
        </Text>
      </View>
    );
  }

  const toggle = async (item: DueItem) => {
    setError(null);
    const tripId = trip.id;
    if (item.settled) {
      const id = item.settled.id;
      patchMoney(tripId, (m) => ({ ...m, settlements: m.settlements.filter((s) => s.id !== id) }));
      try {
        await deleteSettlement(id);
      } catch (e) {
        setError(e instanceof Error ? e.message : '바꾸지 못했어요. 다시 해 주세요.');
      }
    } else {
      const temp: Settlement = {
        id: `temp-${item.expenseId}-${item.from}-${item.to}`,
        tripId,
        fromUser: item.from,
        toUser: item.to,
        expenseId: item.expenseId,
        amount: item.amount,
        memo: '',
        settledOn: '',
        checkedBy: me.userId,
        createdAt: '',
      };
      patchMoney(tripId, (m) => ({ ...m, settlements: [...m.settlements, temp] }));
      try {
        await addSettlement(tripId, {
          fromUser: item.from,
          toUser: item.to,
          expenseId: item.expenseId,
          amount: item.amount,
        });
      } catch (e) {
        setError(e instanceof Error ? e.message : '바꾸지 못했어요. 다시 해 주세요.');
      }
    }
    await moneyChanged(tripId);
  };

  const removeLump = async (lump: Settlement) => {
    const ok = await confirm(
      '이 기록을 지울까요?',
      `${monthDay(lump.settledOn)}에 적은 ${formatMoney(lump.amount, code)} 기록이 두 사람 모두에게서 사라져요.`,
      '지우기',
    );
    if (!ok) return;
    setError(null);
    try {
      await deleteSettlement(lump.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : '지우지 못했어요. 다시 해 주세요.');
    }
    await moneyChanged(trip.id);
  };

  const card = (person: PersonBalance, expanded: boolean) => (
    <PersonCard
      key={person.userId}
      trip={trip}
      person={person}
      myId={me.userId}
      name={nameOf(person.userId)}
      nameOf={nameOf}
      isMember={trip.members.some((m) => m.userId === person.userId)}
      expanded={expanded}
      onToggleOpen={() => setOpened((o) => ({ ...o, [person.userId]: !expanded }))}
      onToggleItem={toggle}
      onRemoveLump={removeLump}
    />
  );

  return (
    <View style={styles.wrap}>
      <View style={styles.card}>
        <View style={styles.stats}>
          <View style={styles.stat}>
            <Text style={styles.statNumber}>{formatMoney(totals.receive, code)}</Text>
            <Text style={styles.small}>받을 돈</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statNumber}>{formatMoney(totals.send, code)}</Text>
            <Text style={styles.small}>보낼 돈</Text>
          </View>
        </View>
        <Text style={styles.small}>
          나를 기준으로 계산했어요. 둘 중 한 사람이 체크하면 두 사람 모두에게 반영돼요.
        </Text>
      </View>

      <ErrorBox message={error} />

      {pool && (
        <View style={styles.card}>
          <Text style={styles.title}>공금에 넣은 돈</Text>
          {pool.people.map((p) => (
            <View key={p.userId} style={styles.poolRow}>
              <Text style={[styles.itemTitle, styles.poolName]} numberOfLines={1}>
                {nameOf(p.userId)}
              </Text>
              <Text style={styles.small}>
                {p.over > 0
                  ? `${formatMoney(p.over, code)} 더 냄`
                  : p.over < 0
                    ? `${formatMoney(-p.over, code)} 덜 냄`
                    : '똑같이 냄'}
              </Text>
              <Text style={styles.itemAmount}>{formatMoney(p.put, code)}</Text>
            </View>
          ))}
          <Text style={styles.small}>
            {pool.even
              ? `모두 똑같이 넣었어요. 한 사람 ${formatMoney(pool.each, code)}`
              : `똑같이 나누면 한 사람 ${formatMoney(pool.each, code)}예요. 아래 계산은 공금을 똑같이 냈다고 보고 한 것이라, 덜 낸 사람이 더 낸 사람에게 차이만큼 따로 주면 맞아요.`}
          </Text>
        </View>
      )}

      {open.length === 0 && done.length === 0 && (
        <View style={styles.card}>
          <Text style={styles.title}>주고받을 돈이 없어요</Text>
          <Text style={styles.small}>
            누가 자기 돈으로 같이 쓴 것을 내거나, 공금을 일부만 썼을 때 여기에 생겨요.
          </Text>
        </View>
      )}

      {open.map((person) => card(person, opened[person.userId] ?? openByDefault))}

      {done.length > 0 && (
        <Pressable
          style={styles.fold}
          onPress={() => setShowDone((v) => !v)}
          accessibilityRole="button"
          accessibilityState={{ expanded: showDone }}
          accessibilityLabel={`정산 끝난 사람 ${done.length}명 ${showDone ? '접기' : '펼치기'}`}>
          <Text style={styles.foldLabel}>정산 끝난 사람 {done.length}명</Text>
          <Text style={styles.small}>{showDone ? '접기' : '펼치기'}</Text>
        </Pressable>
      )}
      {showDone && done.map((person) => card(person, opened[person.userId] ?? false))}

      {none.length > 0 && (open.length > 0 || done.length > 0) && (
        <Text style={styles.none}>
          주고받을 것이 없는 메이트: {none.map((p) => nameOf(p.userId)).join(', ')}
        </Text>
      )}
    </View>
  );
}

type CardProps = {
  trip: Trip;
  person: PersonBalance;
  myId: string;
  name: string;
  nameOf: (userId: string) => string;
  /** 지금도 이 여행의 메이트인지(나간 사람과는 새로 적을 수 없다) */
  isMember: boolean;
  expanded: boolean;
  onToggleOpen: () => void;
  onToggleItem: (item: DueItem) => void;
  onRemoveLump: (lump: Settlement) => void;
};

function PersonCard({
  trip,
  person,
  myId,
  name,
  nameOf,
  isMember,
  expanded,
  onToggleOpen,
  onToggleItem,
  onRemoveLump,
}: CardProps) {
  const { theme } = useAppTheme();
  const code = trip.currency;
  const left = person.items.filter((item) => !item.settled).length;
  /** 누가 했는지: 내가 / 지수 */
  const by = (userId: string) => (userId === myId ? '내가' : nameOf(userId));

  let state: string;
  if (person.net > 0) state = '받을 돈';
  else if (person.net < 0) state = '보낼 돈';
  else state = '정산 끝';

  return (
    <View style={styles.card}>
      <Pressable
        style={styles.person}
        onPress={onToggleOpen}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={`${name}, ${state}${person.net !== 0 ? ` ${formatMoney(Math.abs(person.net), code)}` : ''}, ${expanded ? '접기' : '펼치기'}`}>
        <Avatar name={name} size={36} />
        <View style={styles.personText}>
          <Text style={styles.title} numberOfLines={1}>
            {name}
          </Text>
          <Text style={styles.small}>
            {left > 0 ? `안 끝난 항목 ${left}개` : '항목을 모두 체크했어요'} ·{' '}
            {expanded ? '접기' : '펼치기'}
          </Text>
        </View>
        <View style={styles.personRight}>
          <Text style={styles.small}>{state}</Text>
          {person.net !== 0 && (
            <Text style={[styles.net, { color: person.net > 0 ? theme.accentText : base.ink }]}>
              {formatMoney(Math.abs(person.net), code)}
            </Text>
          )}
        </View>
      </Pressable>

      {expanded && (
        <View style={styles.items}>
          {person.items.map((item) => {
            const toMe = item.to === myId;
            return (
              <View key={`${item.expenseId}-${item.from}`} style={styles.item}>
                <Check
                  checked={!!item.settled}
                  onPress={() => onToggleItem(item)}
                  label={`${item.expense.title} ${toMe ? '받았어요' : '보냈어요'}`}
                />
                <View style={styles.itemText}>
                  <Text style={[styles.itemTitle, item.settled && styles.struck]} numberOfLines={1}>
                    {item.expense.title}
                  </Text>
                  <Text style={styles.small} numberOfLines={1}>
                    {monthDay(item.expense.spentOn)}
                    {item.settled
                      ? ` · ${by(item.settled.checkedBy)} 체크${
                          item.settled.settledOn ? ` ${monthDay(item.settled.settledOn)}` : ''
                        }`
                      : ` · ${toMe ? '받을 몫' : '보낼 몫'}`}
                  </Text>
                </View>
                <Text style={[styles.itemAmount, item.settled && styles.struck]}>
                  {toMe ? '+' : '−'}
                  {formatMoney(item.amount, code)}
                </Text>
              </View>
            );
          })}

          {person.lumps.map((lump) => {
            const fromMe = lump.fromUser === myId;
            return (
              <View key={lump.id} style={styles.item}>
                <View style={styles.lumpMark}>
                  <Text style={styles.lumpMarkText}>{fromMe ? '보냄' : '받음'}</Text>
                </View>
                <View style={styles.itemText}>
                  <Text style={styles.itemTitle} numberOfLines={1}>
                    {lump.memo || '금액만 기록'}
                  </Text>
                  <Text style={styles.small} numberOfLines={1}>
                    {monthDay(lump.settledOn)} · {by(lump.checkedBy)} 적음
                  </Text>
                </View>
                <Text style={styles.itemAmount}>{formatMoney(lump.amount, code)}</Text>
                <Pressable
                  style={styles.remove}
                  onPress={() => onRemoveLump(lump)}
                  accessibilityRole="button"
                  accessibilityLabel={`${formatMoney(lump.amount, code)} 기록 지우기`}>
                  <Text style={styles.removeLabel}>지우기</Text>
                </Pressable>
              </View>
            );
          })}

          {isMember && (
            <Link
              href={{
                pathname: '/trips/[id]/settle-send',
                params: { id: trip.id, with: person.userId },
              }}
              asChild>
              <Pressable
                style={styles.lumpAdd}
                accessibilityRole="button"
                accessibilityLabel={`${name}, 주고받은 금액 따로 적기`}>
                <Text style={[styles.lumpAddLabel, { color: theme.accentText }]}>
                  + 금액만 따로 적기
                </Text>
                <Text style={styles.small}>항목과 상관없이 보낸 돈</Text>
              </Pressable>
            </Link>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  card: {
    backgroundColor: base.card,
    borderRadius: 20,
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 6,
  },
  title: { fontSize: 15, fontWeight: '700', color: base.ink },
  small: { fontSize: 12, color: base.sub },
  stats: { flexDirection: 'row', gap: 8 },
  stat: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: base.chip,
    gap: 1,
  },
  statNumber: { fontSize: 18, fontWeight: '700', color: base.ink },
  person: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 },
  personText: { flex: 1, minWidth: 0, gap: 1 },
  personRight: { alignItems: 'flex-end', gap: 1 },
  net: { fontSize: 17, fontWeight: '700' },
  items: { gap: 2, borderTopWidth: 1, borderTopColor: base.line, paddingTop: 6 },
  item: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 6 },
  itemText: { flex: 1, minWidth: 0, gap: 1 },
  poolName: { flex: 1, minWidth: 0 },
  poolRow: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: 8 },
  itemTitle: { fontSize: 14, color: base.ink },
  itemAmount: { fontSize: 14, fontWeight: '700', color: base.ink },
  struck: { textDecorationLine: 'line-through', color: base.sub },
  lumpMark: { width: 44, alignItems: 'center' },
  lumpMarkText: {
    fontSize: 11,
    fontWeight: '700',
    color: base.sub,
    paddingVertical: 3,
    paddingHorizontal: 6,
    borderRadius: 8,
    backgroundColor: base.chip,
    overflow: 'hidden',
  },
  remove: { minHeight: 44, paddingHorizontal: 6, justifyContent: 'center' },
  removeLabel: { fontSize: 12, fontWeight: '700', color: base.danger },
  lumpAdd: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  lumpAddLabel: { fontSize: 14, fontWeight: '700' },
  fold: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: base.card,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  foldLabel: { fontSize: 14, fontWeight: '700', color: base.ink },
  none: { fontSize: 12, color: base.sub, textAlign: 'center' },
});
