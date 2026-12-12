import { useLocalSearchParams, useRouter } from 'expo-router';

import { BookingReviewScreen } from '../../../../src/features/travel/BookingReviewScreen';

export default function ReviewRoute() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  return <BookingReviewScreen id={String(id)}
    onBack={() => (router.canGoBack() ? router.back() : router.replace('/community/travel'))}
    onOpenTerms={() => router.push('/community/terms')}
    onConfirmed={(booking) => router.replace({ pathname: '/community/booking/[id]', params: { id: booking.id, created: '1' } })}
    onOpenBooking={(bookingId) => router.replace({ pathname: '/community/booking/[id]', params: { id: bookingId } })} />;
}
