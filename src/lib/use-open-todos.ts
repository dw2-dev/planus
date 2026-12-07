/** 내 모든 여행의 아직 안 끝난 할 일. 홈이 보일 때마다 새로 읽는다(마감 카드용). */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { listOpenTodos, type Todo } from '@/lib/prep';

/** 아직 못 읽었으면 null(빈 목록과 구별한다) */
export function useOpenTodos(ready: boolean): Todo[] | null {
  const [todos, setTodos] = useState<Todo[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      let cancelled = false;
      listOpenTodos()
        .then((list) => {
          if (!cancelled) setTodos(list);
        })
        // 카드는 있으면 좋은 것이라, 못 읽으면 그냥 안 보여 준다.
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }, [ready]),
  );

  return todos;
}
