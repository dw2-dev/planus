import { useRouter } from 'expo-router';

import { TripForm } from '@/components/trip-form';
import { NICKNAME_KEY, readLocal, writeLocal } from '@/lib/storage';
import { createTrip } from '@/lib/trips';
import { refreshTrips } from '@/lib/use-trips';

/** 새 여행 만들기(시안 02). 통화와 회화는 예산과 회화를 만드는 단계에서 붙인다. */
export default function NewTripScreen() {
  const router = useRouter();

  return (
    <TripForm
      askNickname
      initial={{ nickname: readLocal(NICKNAME_KEY) ?? '' }}
      submitLabel="여행 만들기"
      hint="메이트 초대는 만든 다음 여행 화면에서 해요"
      onSubmit={async ({ nickname, ...input }) => {
        const id = await createTrip(input, nickname);
        writeLocal(NICKNAME_KEY, nickname);
        await refreshTrips();
        router.replace({ pathname: '/trips/[id]', params: { id } });
      }}
    />
  );
}
