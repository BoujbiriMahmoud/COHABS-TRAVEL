import { useLocalSearchParams, useRouter } from 'expo-router';

import { TravelScreen } from '../../../src/features/travel/TravelScreen';

export default function TravelRoute() {
  const router = useRouter();
  const { published } = useLocalSearchParams<{ published?: string }>();
  return <TravelScreen published={published} onBack={() => router.dismissTo('/community')}
    onPublish={() => router.push('/community/publish-availability')} />;
}
