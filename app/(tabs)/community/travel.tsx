import { useLocalSearchParams, useRouter } from 'expo-router';

import { TravelScreen, type TravelView } from '../../../src/features/travel/TravelScreen';

const views: readonly string[] = ['discover', 'mine', 'bookings'];

export default function TravelRoute() {
  const router = useRouter();
  const { published, view } = useLocalSearchParams<{ published?: string; view?: string }>();
  return <TravelScreen published={published} initialView={view && views.includes(view) ? view as TravelView : undefined}
    onBack={() => router.dismissTo('/community')}
    onPublish={() => router.push('/community/publish-availability')}
    onOpenStay={(id) => router.push({ pathname: '/community/stay/[id]', params: { id } })}
    onOpenBooking={(id) => router.push({ pathname: '/community/booking/[id]', params: { id } })} />;
}
