/** 한 여행의 준비(할 일과 짐)를 화면들이 함께 쓴다. 틀은 trip-store에 있다. */
import { overlayPrep } from '@/lib/outbox';
import { fetchPrep, type Prep } from '@/lib/prep';
import { createTripStore, type Loadable } from '@/lib/trip-store';

export type PrepState = Loadable<Prep>;

const store = createTripStore<Prep>('prep', fetchPrep, { todos: [], items: [] }, overlayPrep);

export const refreshPrep = store.refresh;

/** 서버 답을 기다리지 않고 화면부터 바꾼다(체크처럼 바로 반응해야 하는 것). */
export const patchPrep = store.patch;

/** 내가 바꾼 뒤에 부른다: 내 화면을 새로 읽고, 다른 메이트에게 신호를 보낸다. */
export const prepChanged = store.changed;

export function usePrep(tripId: string | undefined): PrepState {
  return store.useStore(tripId);
}
