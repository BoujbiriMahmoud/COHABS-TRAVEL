const key = 'cohabs-travel-demo-session';

export function readSession() {
  try {
    return globalThis.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeSession(token: string | null) {
  try {
    if (token) globalThis.sessionStorage.setItem(key, token);
    else globalThis.sessionStorage.removeItem(key);
  } catch {
    // Keep using the in-memory session if browser storage is unavailable.
  }
}
