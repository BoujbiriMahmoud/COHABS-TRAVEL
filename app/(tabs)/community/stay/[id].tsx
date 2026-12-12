import { useLocalSearchParams, useRouter } from 'expo-router';

import { AvailabilityDetailScreen } from '../../../../src/features/travel/AvailabilityDetailScreen';

export default function StayRoute() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AvailabilityDetailScreen id={String(id)}
    onBack={() => (router.canGoBack() ? router.back() : router.replace('/community/travel'))}
    onBooked={(booking) => router.replace({ pathname: '/community/booking/[id]', params: { id: booking.id, created: '1' } })}
    onOpenBooking={(bookingId) => router.push({ pathname: '/community/booking/[id]', params: { id: bookingId } })} />;
}
