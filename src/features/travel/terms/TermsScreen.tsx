import { AppHeader, Button, Card, EmptyState, LoadingState, Screen } from '../../../design-system';
import { travelApi } from '../api';
import { useTravelQuery } from '../useTravelQuery';
import { DraftBanner } from './TermsAcceptance';
import { TermsDocumentView } from './TermsDocumentView';

/** Full in-app Terms & Conditions, exactly as served by the Travel API. Back returns to the unchanged booking. */
export function TermsScreen({ onBack }: { onBack: () => void }) {
  const { state, retry } = useTravelQuery('terms', travelApi.terms);
  return (
    <Screen testID="terms-screen">
      <AppHeader title="Terms & Conditions" subtitle="Cohabs Travel supplemental terms" onBack={onBack} backLabel="Back" />
      {state.status === 'loading' ? <LoadingState label="Loading the terms" /> : null}
      {state.status === 'error' ? (
        <Card>
          <EmptyState icon="document-text-outline" title="Couldn’t load the terms" description={state.error.message}
            action={<Button title="Retry" onPress={retry} />} />
        </Card>
      ) : null}
      {state.status === 'ready' ? (
        <>
          <DraftBanner terms={state.data} />
          <Card><TermsDocumentView terms={state.data} /></Card>
          <Button title="Back" variant="secondary" onPress={onBack} testID="terms-back" />
        </>
      ) : null}
    </Screen>
  );
}
