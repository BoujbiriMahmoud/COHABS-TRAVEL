import { useRouter } from 'expo-router';

import { CommunityScreen } from '../../../src/features/community/CommunityScreen';
import { useResidentNavigationReset } from '../../../src/features/resident/useResidentNavigationReset';

export default function CommunityRoute() {
  const router = useRouter();
  // Travel screens above this root belong to the current demo resident: switching residents closes them.
  useResidentNavigationReset();
  return <CommunityScreen onOpenTravel={() => router.push('/community/travel')} />;
}
