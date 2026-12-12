const key = 'cohabs-travel-demo-session';

function read(storage: 'sessionStorage' | 'localStorage') {
  try {
    return globalThis[storage].getItem(key);
  } catch {
    return null;
  }
}

function write(storage: 'sessionStorage' | 'localStorage', token: string | null) {
  try {
    if (token) globalThis[storage].setItem(key, token);
    else globalThis[storage].removeItem(key);
  } catch {
    // Either browser store may be unavailable.
  }
}

export function readSession() {
  const tabToken = read('sessionStorage');
  const stored = read('localStorage');
  if (tabToken && !stored) write('localStorage', tabToken);
  if (!tabToken && stored) write('sessionStorage', stored);
  return tabToken ?? stored;
}

export function writeSession(token: string | null) {
  write('sessionStorage', token);
  write('localStorage', token);
}
