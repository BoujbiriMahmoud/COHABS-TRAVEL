import { useRouter } from 'expo-router';

import { TermsScreen } from '../../../src/features/travel/terms/TermsScreen';

export default function TermsRoute() {
  const router = useRouter();
  return <TermsScreen onBack={() => (router.canGoBack() ? router.back() : router.replace('/community/travel'))} />;
}
