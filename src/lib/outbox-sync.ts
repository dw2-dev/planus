/** 줄에 세워 둔 것을 올릴 때를 정한다: 앱을 켤 때, 앞으로 올 때, 줄에 새로 설 때, 그리고 가끔. */
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { isOnline } from '@/lib/net';
import { flushOutbox, pendingCount, setQueuedListener } from '@/lib/outbox';
import { useSession } from '@/lib/session';
import { moneyChanged } from '@/lib/use-money';
import { planChanged } from '@/lib/use-plan';
import { prepChanged } from '@/lib/use-prep';
import { refreshTrips } from '@/lib/use-trips';

const RETRY_MS = 20_000;

async function sync() {
  const touched = await flushOutbox();
  // 올라간 부분은 내 화면을 새로 읽고, 메이트에게도 바뀌었다고 알린다.
  for (const { tripId, topic } of touched) {
    if (topic === 'prep') prepChanged(tripId);
    else if (topic === 'money') moneyChanged(tripId);
    else if (topic === 'plan') planChanged(tripId);
  }
}

export function useOutboxSync(): void {
  const { session } = useSession();
  const ready = session.status === 'ready';

  useEffect(() => {
    if (!ready) return;
    sync();
    setQueuedListener(() => {
      sync();
    });
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    const timer = setInterval(() => {
      if (pendingCount() > 0) sync();
      // 줄이 비어 있어도 끊겨 있었다면, 다시 연결됐는지 목록을 읽어 보며 확인한다.
      else if (!isOnline()) refreshTrips();
    }, RETRY_MS);
    return () => {
      setQueuedListener(null);
      subscription.remove();
      clearInterval(timer);
    };
  }, [ready]);
}
