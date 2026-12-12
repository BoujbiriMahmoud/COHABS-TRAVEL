import { AppHeader, Card, EmptyState, Screen } from '../../design-system';

export function TravelScreen({ onBack }: { onBack: () => void }) {
  return (
    <Screen testID="travel-screen">
      <AppHeader title="Travel" onBack={onBack} backLabel="Back to Community" />
      <Card tone="soft">
        <EmptyState icon="airplane-outline" title="Nothing here yet"
          description="Your Travel activity will appear here." />
      </Card>
    </Screen>
  );
}
