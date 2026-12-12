const key = 'cohabs-travel-demo-session';
const personaKey = 'cohabs-travel-demo-persona';

function read(storage: 'sessionStorage' | 'localStorage', name: string) {
  try {
    return globalThis[storage].getItem(name);
  } catch {
    return null;
  }
}

function write(storage: 'sessionStorage' | 'localStorage', name: string, value: string | null) {
  try {
    if (value) globalThis[storage].setItem(name, value);
    else globalThis[storage].removeItem(name);
  } catch {
    // Either browser store may be unavailable.
  }
}

// The tab copy wins; the persistent copy survives browser restarts and new tabs.
function readBoth(name: string) {
  const tabValue = read('sessionStorage', name);
  const stored = read('localStorage', name);
  if (tabValue && !stored) write('localStorage', name, tabValue);
  if (!tabValue && stored) write('sessionStorage', name, stored);
  return tabValue ?? stored;
}

function writeBoth(name: string, value: string | null) {
  write('sessionStorage', name, value);
  write('localStorage', name, value);
}

export const readSession = () => readBoth(key);
export const writeSession = (token: string | null) => writeBoth(key, token);
export const readPersona = () => readBoth(personaKey);
export const writePersona = (persona: string | null) => writeBoth(personaKey, persona);
