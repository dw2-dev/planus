/** 한 여행의 돈(가진 돈, 지출, 정산, 사고 싶은 것)을 화면들이 함께 쓴다. 틀은 trip-store에 있다. */
import { emptyMoney, fetchMoney, type Money } from '@/lib/money';
import { overlayMoney } from '@/lib/outbox';
import { createTripStore, type Loadable } from '@/lib/trip-store';

export type MoneyState = Loadable<Money>;

const store = createTripStore<Money>('money', fetchMoney, emptyMoney, overlayMoney);

export const refreshMoney = store.refresh;

/** 서버 답을 기다리지 않고 화면부터 바꾼다. */
export const patchMoney = store.patch;

/** 내가 바꾼 뒤에 부른다: 내 화면을 새로 읽고, 다른 메이트에게 신호를 보낸다. */
export const moneyChanged = store.changed;

export function useMoney(tripId: string | undefined): MoneyState {
  return store.useStore(tripId);
}
