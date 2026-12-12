import { useRouter } from 'expo-router';

import { PublishScreen } from '../../../src/features/travel/PublishScreen';

export default function PublishRoute() {
  const router = useRouter();
  return <PublishScreen onBack={() => router.dismissTo('/community/travel')}
    onPublished={(stay) => router.dismissTo({ pathname: '/community/travel', params: { published: stay.id } })}
    onOpenTerms={() => router.push('/community/terms')} />;
}
