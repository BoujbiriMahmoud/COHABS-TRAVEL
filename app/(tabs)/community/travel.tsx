import { useRouter } from 'expo-router';

import { TravelScreen } from '../../../src/features/travel/TravelScreen';

export default function TravelRoute() {
  const router = useRouter();
  return <TravelScreen onBack={() => router.dismissTo('/community')} />;
}
