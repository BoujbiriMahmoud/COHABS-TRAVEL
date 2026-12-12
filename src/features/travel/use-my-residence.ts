import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { travelApi } from './api';
import type { MyResidence } from './model';

type ResidenceState = { residence?: MyResidence; error?: string };

export function useMyResidence() {
  const [state, setState] = useState<ResidenceState>({});
  const generation = useRef(0);
  const reload = useCallback(() => {
    const request = ++generation.current;
    setState({});
    travelApi.myResidence().then(
      (residence) => { if (generation.current === request) setState({ residence }); },
      (error: unknown) => {
        if (generation.current === request) {
          setState({ error: error instanceof Error ? error.message : 'Your assignment is unavailable.' });
        }
      },
    );
  }, []);
  useFocusEffect(useCallback(() => {
    reload();
    return () => { generation.current++; };
  }, [reload]));
  return { ...state, reload };
}
