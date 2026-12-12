import { useLocalSearchParams, useRouter } from 'expo-router';

import { AvailabilityDetailScreen } from '../../../../src/features/travel/AvailabilityDetailScreen';

export default function StayRoute() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AvailabilityDetailScreen id={String(id)}
    onBack={() => (router.canGoBack() ? router.back() : router.replace('/community/travel'))}
    // Push, so Back from the review returns to this stay with the chosen dates intact.
    onReviewed={(review) => router.push({ pathname: '/community/review/[id]', params: { id: review.id } })}
    onOpenTerms={() => router.push('/community/terms')}
    onOpenBooking={(bookingId) => router.push({ pathname: '/community/booking/[id]', params: { id: bookingId } })} />;
}
