/** 한 여행의 일정(장소, 타임라인, 플랜 B, 후기)을 화면들이 함께 쓴다. 틀은 trip-store에 있다. */
import { emptyPlan, fetchPlan, type Plan } from '@/lib/itinerary';
import { overlayPlan } from '@/lib/outbox';
import { createTripStore, type Loadable } from '@/lib/trip-store';

export type PlanState = Loadable<Plan>;

const store = createTripStore<Plan>('plan', fetchPlan, emptyPlan, overlayPlan);

export const refreshPlan = store.refresh;

/** 서버 답을 기다리지 않고 화면부터 바꾼다. */
export const patchPlan = store.patch;

/** 내가 바꾼 뒤에 부른다: 내 화면을 새로 읽고, 다른 메이트에게 신호를 보낸다. */
export const planChanged = store.changed;

export function usePlan(tripId: string | undefined): PlanState {
  return store.useStore(tripId);
}
