import { useRouter } from 'expo-router';

import { CommunityScreen } from '../../../src/features/community/CommunityScreen';

export default function CommunityRoute() {
  const router = useRouter();
  return <CommunityScreen onOpenTravel={() => router.push('/community/travel')} />;
}
