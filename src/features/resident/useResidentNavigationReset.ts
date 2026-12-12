import { useNavigation } from 'expo-router';
import { useEffect, useRef } from 'react';

import { useDemoPersona } from '../travel/api';

/**
 * Call from the root screen of a stack that shows resident-scoped screens (Community → Travel).
 * When the confirmed demo resident changes, the stack returns to its root, so stay, review, booking and publish
 * screens unmount with the previous resident's dates, pending review and local state. The first sign-in is not a switch.
 */
export function useResidentNavigationReset() {
  const persona = useDemoPersona();
  const navigation = useNavigation();
  const previous = useRef(persona);

  useEffect(() => {
    const before = previous.current;
    previous.current = persona;
    if (!before || !persona || before === persona) return;
    if ((navigation.getState()?.index ?? 0) > 0) navigation.dispatch({ type: 'POP_TO_TOP' });
  }, [persona, navigation]);
}
