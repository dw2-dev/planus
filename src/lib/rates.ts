/**
 * 환율: 여행지 돈을 원화로 어림해서 같이 보여 준다(시안의 "약 ₩972,800", "¥100 = ₩920").
 *
 * 밖으로 나가는 것: 환율 표를 받아 오는 요청 하나뿐이다. 주소에 "KRW"만 들어가고,
 * 사용자나 여행, 금액에 대한 것은 아무것도 보내지 않는다. 받은 표는 폰에 저장해 두고
 * 하루에 몇 번만 새로 받는다. 인터넷이 안 되면 지난번에 받은 표를 쓴다.
 * 설정에서 "원화로도 보기"를 끄면 요청도 하지 않는다.
 *
 * 환율은 하루에 한 번 바뀌는 참고 값이라 실제 환전·카드 결제 금액과는 다르다.
 * 출처: open.er-api.com (ExchangeRate-API의 무료 공개 환율)
 */
import { useEffect, useSyncExternalStore } from 'react';

import { formatMoney } from '@/lib/money-math';
import { KRW_RATE_KEY, usePrefOn } from '@/lib/prefs';
import { readLocal, writeLocal } from '@/lib/storage';

const HOME = 'KRW';
const SOURCE = `https://open.er-api.com/v6/latest/${HOME}`;
const STORE_KEY = 'planus.rates';
/** 이 시간 안에 받은 표가 있으면 다시 받지 않는다. */
const FRESH_MS = 6 * 60 * 60 * 1000;

type Table = {
  /** 우리가 받아 온 때(ms) */
  fetchedAt: number;
  /** 환율이 정해진 때(ms) */
  updatedAt: number;
  /** 1원이 그 통화로 얼마인지 */
  rates: Record<string, number>;
};

export type KrwRate = {
  /** 그 통화 1단위가 몇 원인지 */
  perUnit: number;
  /** 환율이 정해진 때(ms) */
  updatedAt: number;
};

let table: Table | null | undefined;
let loading = false;
const listeners = new Set<() => void>();

function current(): Table | null {
  if (table === undefined) {
    table = null;
    try {
      const saved = JSON.parse(readLocal(STORE_KEY) ?? 'null') as Table | null;
      if (saved && typeof saved.fetchedAt === 'number' && saved.rates) table = saved;
    } catch {
      // 저장된 것이 깨졌으면 없는 것으로 보고 새로 받는다.
    }
  }
  return table;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** 표가 없거나 오래됐으면 새로 받는다. 실패하면 지난번 표를 그대로 둔다. */
export async function refreshRates(): Promise<void> {
  const now = Date.now();
  const saved = current();
  if (loading || (saved && now - saved.fetchedAt < FRESH_MS)) return;
  loading = true;
  try {
    const response = await fetch(SOURCE);
    if (!response.ok) return;
    const body = (await response.json()) as {
      result?: string;
      time_last_update_unix?: number;
      rates?: Record<string, number>;
    };
    if (body.result !== 'success' || !body.rates) return;
    table = {
      fetchedAt: now,
      updatedAt: (body.time_last_update_unix ?? Math.floor(now / 1000)) * 1000,
      rates: body.rates,
    };
    writeLocal(STORE_KEY, JSON.stringify(table));
    listeners.forEach((listener) => listener());
  } catch {
    // 인터넷이 안 되면 그냥 넘어간다. 원화 어림만 안 보이거나 지난번 값이 보인다.
  } finally {
    loading = false;
  }
}

/** 표에서 한 통화의 원화 값을 꺼낸다. 원화이거나 표에 없으면 null */
export function krwRateOf(source: Table | null, code: string): KrwRate | null {
  if (!source || code === HOME) return null;
  const perWon = source.rates[code];
  if (typeof perWon !== 'number' || !(perWon > 0)) return null;
  return { perUnit: 1 / perWon, updatedAt: source.updatedAt };
}

/** 그 통화를 원화로 어림할 환율. 원화 여행이거나, 설정에서 껐거나, 아직 못 받았으면 null */
export function useKrwRate(code: string): KrwRate | null {
  const on = usePrefOn(KRW_RATE_KEY);
  const source = useSyncExternalStore(subscribe, current, () => null);
  const wanted = on && code !== HOME;

  useEffect(() => {
    if (wanted) refreshRates();
  }, [wanted]);

  return wanted ? krwRateOf(source, code) : null;
}

/** 원화 어림은 끝자리를 정리한다: 만 원부터는 100원 단위, 그 아래는 10원 단위 */
export function toKrw(amount: number, rate: KrwRate): number {
  const won = amount * rate.perUnit;
  const step = Math.abs(won) >= 10000 ? 100 : 10;
  return Math.round(won / step) * step;
}

/** 약 972,800원 */
export function approxKrw(amount: number, rate: KrwRate): string {
  return `약 ${formatMoney(toKrw(amount, rate), HOME)}`;
}

/** ¥100 = 920원 · 12. 6 환율 (읽기 좋은 단위를 고른다: 1, 100, 10,000…) */
export function rateLine(code: string, rate: KrwRate): string {
  let base = 1;
  while (base * rate.perUnit < 100 && base < 1_000_000) base *= 100;
  const won = Math.round(base * rate.perUnit);
  const day = new Date(rate.updatedAt);
  return `${formatMoney(base, code)} = ${formatMoney(won, HOME)} · ${day.getMonth() + 1}. ${day.getDate()} 환율`;
}
