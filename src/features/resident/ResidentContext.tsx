import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Card, theme } from '../../design-system';
import {
  isUnsupported, TravelApiError, travelApi, useDemoPersona, useSessionEnded, useTravelDataVersion,
} from '../travel/api';
import type { MyRoom, TravelHouse } from '../travel/model';
import { DemoAccountChooser } from './DemoAccountChooser';

export type Residence = { displayName: string | null; assignment: MyRoom };

export type ResidentState =
  | { status: 'loading' }
  | { status: 'error'; error: TravelApiError }
  | { status: 'ready'; residence: Residence; refreshing: boolean };

type Settled = { identity: string; key: string } & (
  | { status: 'error'; error: TravelApiError }
  | { status: 'ready'; residence: Residence }
);

const ResidentContext = createContext<{ state: ResidentState; retry: () => void } | null>(null);

async function loadResidence(): Promise<Residence> {
  try {
    const me = await travelApi.myResidence();
    return { displayName: me.displayName, assignment: me.assignment };
  } catch (error) {
    // Older Travel services expose only the room assignment. Show no invented name in that case.
    if (isUnsupported(error)) return { displayName: null, assignment: await travelApi.myRoom() };
    throw error;
  }
}

/**
 * Holds the one authenticated demo resident for every tab. The resident, house and room come from the Travel
 * API session and are reloaded only after a confirmed change: never regenerated on screen reloads.
 */
export function ResidentProvider({ children }: { children: ReactNode }) {
  const version = useTravelDataVersion();
  const persona = useDemoPersona();
  const ended = useSessionEnded();
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<Settled | null>(null);
  const identity = persona ?? '';
  const key = identity + '|' + version + '|' + revision;

  useEffect(() => {
    let active = true;
    loadResidence().then(
      (residence) => { if (active) setResult({ identity, key, status: 'ready', residence }); },
      (error: unknown) => {
        if (!active) return;
        const failure = error instanceof TravelApiError
          ? error : new TravelApiError({ code: 'server_error', message: 'Travel is unavailable. Try again.' });
        setResult({ identity, key, status: 'error', error: failure });
      },
    );
    return () => { active = false; };
  }, [identity, key]);

  let state: ResidentState = { status: 'loading' };
  if (result?.key === key) {
    state = result.status === 'ready' ? { status: 'ready', residence: result.residence, refreshing: false } : result;
  } else if (result?.identity === identity && result.status === 'ready') {
    state = { status: 'ready', residence: result.residence, refreshing: true };
  }
  const retry = useCallback(() => setRevision((value) => value + 1), []);

  return (
    <ResidentContext.Provider value={{ state, retry }}>
      {children}
      {ended ? (
        <View style={styles.overlay} accessibilityViewIsModal testID="session-ended">
          <View style={styles.panel}>
            <Card>
              <AppText variant="title" accessibilityRole="header">Choose a demo account</AppText>
              <AppText tone="muted">
                Your demo session ended. Choose which synthetic resident to continue as. Nothing changes until you choose.
              </AppText>
              <DemoAccountChooser />
            </Card>
          </View>
        </View>
      ) : null}
    </ResidentContext.Provider>
  );
}

export function useResident() {
  const context = useContext(ResidentContext);
  if (!context) throw new Error('Wrap the app in ResidentProvider.');
  return context;
}

/** The resident's assigned house from the API, or null while loading, on error or without an eligible room. */
export function residentHouse(state: ResidentState): TravelHouse | null {
  return state.status === 'ready' && state.residence.assignment.eligible ? state.residence.assignment.house : null;
}

/** Display name from the API. Older services provide no name, so fall back to a neutral label. */
export function residentName(state: ResidentState) {
  return state.status === 'ready' ? state.residence.displayName ?? 'Demo resident' : 'Demo resident';
}

/** One line describing where the resident lives, consistent across tabs. */
export function residentPlace(state: ResidentState) {
  if (state.status === 'loading') return 'Loading your house…';
  if (state.status === 'error') return state.error.message;
  const { assignment } = state.residence;
  return assignment.eligible ? assignment.house.name + ' · ' + assignment.house.city : 'No active room assignment';
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: theme.colors.background,
    justifyContent: 'center', padding: theme.layout.gutter,
  },
  panel: { alignSelf: 'center', width: '100%', maxWidth: theme.layout.maxWidth },
});
