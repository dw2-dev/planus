/**
 * 서버에서 받은 내용을 폰에 그대로 적어 둔다. 인터넷이 안 될 때 지난번 내용을 보여 주려고.
 * 앱 전용 저장소에만 있고, 로그아웃하거나 계정을 지우면 모두 지운다.
 */
import { readLocal, removeLocal, writeLocal } from '@/lib/storage';

const PREFIX = 'planus.cache.';
const INDEX_KEY = `${PREFIX}index`;

function index(): string[] {
  try {
    const saved = JSON.parse(readLocal(INDEX_KEY) ?? '[]') as unknown;
    return Array.isArray(saved) ? saved.filter((key) => typeof key === 'string') : [];
  } catch {
    return [];
  }
}

export function writeCache(name: string, value: unknown): void {
  const key = PREFIX + name;
  writeLocal(key, JSON.stringify(value));
  const keys = index();
  if (!keys.includes(key)) writeLocal(INDEX_KEY, JSON.stringify([...keys, key]));
}

export function readCache<T>(name: string): T | null {
  try {
    const saved = readLocal(PREFIX + name);
    return saved ? (JSON.parse(saved) as T) : null;
  } catch {
    return null;
  }
}

/** 적어 둔 것을 모두 지운다(사용자가 바뀔 때). */
export function clearCaches(): void {
  index().forEach(removeLocal);
  removeLocal(INDEX_KEY);
}

/** 더는 내 목록에 없는 여행의 것을 지운다. 여행별 이름은 "<종류>.<여행 번호>" 꼴이다. */
export function pruneTripCaches(keepTripIds: readonly string[]): void {
  const keys = index();
  const kept = keys.filter((key) => {
    const [kind, tripId] = key.slice(PREFIX.length).split('.');
    if (kind === 'trips' || !tripId || keepTripIds.includes(tripId)) return true;
    removeLocal(key);
    return false;
  });
  if (kept.length !== keys.length) writeLocal(INDEX_KEY, JSON.stringify(kept));
}
