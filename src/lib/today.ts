/** 여행 중 "오늘" 화면과 "늦어졌어요"에 쓰는 계산. 화면도 서버도 모른다. */
import type { Stop } from '@/lib/itinerary';

/** '09:30' → 570 */
function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

/** 570 → '09:30'. 하루를 넘기면 23:59에서 멈춘다(다음 날로 넘어간 일정은 따로 고친다). */
function fromMinutes(total: number): string {
  const clamped = Math.min(Math.max(total, 0), 23 * 60 + 59);
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** 이 폰의 지금 시각을 분으로 */
export function nowMinutes(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

export type NextUp = {
  /** 지금 있을 곳: 시작 시각이 지났고 다음 일정은 아직 안 된 일정 */
  current: Stop | undefined;
  /** 다음에 갈 곳. 오늘 남은 일정이 없으면 undefined */
  next: Stop | undefined;
  /** 다음 일정까지 남은 분 */
  minutesLeft: number | null;
  /** 언제 출발해야 하는지('13:20'). 이동 시간을 모르면 null */
  leaveAt: string | null;
  /** 출발할 시각이 지났는지 */
  shouldHaveLeft: boolean;
  /** 지금 있을 곳의 시작 시각에서 지난 분 */
  sinceCurrent: number | null;
};

/** 오늘 일정(시각 순) 가운데 지금 있을 곳과 다음에 갈 곳을 찾는다. 시각을 안 정한 일정은 건너뛴다. */
export function findNext(stops: Stop[], now: number): NextUp {
  const timed = stops.filter((stop) => stop.arriveTime);
  const index = timed.findIndex((stop) => toMinutes(stop.arriveTime as string) > now);
  const next = index >= 0 ? timed[index] : undefined;
  const current = index === -1 ? timed[timed.length - 1] : index > 0 ? timed[index - 1] : undefined;
  const sinceCurrent = current ? now - toMinutes(current.arriveTime as string) : null;

  if (!next) {
    return { current, next, minutesLeft: null, leaveAt: null, shouldHaveLeft: false, sinceCurrent };
  }
  const arrive = toMinutes(next.arriveTime as string);
  const move = current?.nextMinutes ?? null;
  const leave = move !== null ? arrive - move : null;
  return {
    current,
    next,
    minutesLeft: arrive - now,
    leaveAt: leave !== null ? fromMinutes(leave) : null,
    shouldHaveLeft: leave !== null && now > leave,
    sinceCurrent,
  };
}

/** 지금 출발하면 그 일정에 몇 분 늦는지(5분 단위로 올림). 늦지 않으면 0 */
export function suggestLate(target: Stop, previous: Stop | undefined, now: number): number {
  if (!target.arriveTime) return 0;
  const late = now + (previous?.nextMinutes ?? 0) - toMinutes(target.arriveTime);
  return late <= 0 ? 0 : Math.ceil(late / 5) * 5;
}

/** 늦은 시간을 만회하는 방법 */
export type LateMode = 'push' | 'shorten';

export type StopChange = {
  stop: Stop;
  arriveTime: string | null;
  stayMinutes: number | null;
  changed: boolean;
  /** 시간을 고정해 둬서 안 옮긴 일정 */
  fixed: boolean;
  /** 앞 일정이 밀려서 이 일정 시각에 못 맞추는 분(고정 일정만) */
  shortBy: number;
};

/**
 * 늦은 만큼 오늘 뒤 일정을 고친 모습을 돌려준다(저장은 하지 않는다).
 * - push: 다음 일정부터 뒤를 모두 그만큼 미룬다. 시간 고정한 일정은 그대로 둔다.
 * - shorten: 다음 일정에 늦게 도착하는 만큼 거기서 머무는 시간을 줄인다. 그 뒤는 그대로다.
 */
export function planLate(stops: Stop[], nextId: string, minutes: number, mode: LateMode): StopChange[] {
  const start = stops.findIndex((stop) => stop.id === nextId);
  const result: StopChange[] = [];
  if (start < 0) return result;

  for (let i = start; i < stops.length; i += 1) {
    const stop = stops[i];
    let arriveTime = stop.arriveTime;
    let stayMinutes = stop.stayMinutes;
    const first = i === start;

    if (stop.arriveTime && !(stop.timeFixed && !first)) {
      if (mode === 'push' || first) {
        arriveTime = fromMinutes(toMinutes(stop.arriveTime) + minutes);
      }
    }
    if (mode === 'shorten' && first && stop.stayMinutes !== null) {
      stayMinutes = Math.max(stop.stayMinutes - minutes, 0);
    }

    // 고정한 일정: 앞 일정이 끝나고 이동하면 몇 분 모자라는지
    let shortBy = 0;
    const before = result[result.length - 1];
    if (stop.timeFixed && !first && stop.arriveTime && before?.arriveTime && before.stayMinutes !== null) {
      const reach = toMinutes(before.arriveTime) + before.stayMinutes + (before.stop.nextMinutes ?? 0);
      shortBy = Math.max(reach - toMinutes(stop.arriveTime), 0);
    }

    result.push({
      stop,
      arriveTime,
      stayMinutes,
      changed: arriveTime !== stop.arriveTime || stayMinutes !== stop.stayMinutes,
      fixed: stop.timeFixed && !first,
      shortBy,
    });
  }
  return result;
}

/** 머무는 시간을 줄이는 방법을 쓸 수 있는지: 줄여도 10분은 남아야 한다. */
export function canShorten(stop: Stop | undefined, minutes: number): boolean {
  return !!stop && stop.stayMinutes !== null && stop.stayMinutes - minutes >= 10;
}
