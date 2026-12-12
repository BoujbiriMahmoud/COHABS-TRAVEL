import { useLocalSearchParams, useRouter } from 'expo-router';

import { BookingDetailScreen } from '../../../../src/features/travel/BookingDetailScreen';

export default function BookingRoute() {
  const router = useRouter();
  const { id, created } = useLocalSearchParams<{ id: string; created?: string }>();
  return <BookingDetailScreen id={String(id)} created={created === '1'}
    onBack={() => (router.canGoBack() ? router.back() : router.replace({ pathname: '/community/travel', params: { view: 'bookings' } }))}
    onOpenStay={(stayId) => router.push({ pathname: '/community/stay/[id]', params: { id: stayId } })} />;
}
