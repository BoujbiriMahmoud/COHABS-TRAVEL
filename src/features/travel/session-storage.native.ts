import { File, Paths } from 'expo-file-system';

function sessionFile() {
  return new File(Paths.document, 'cohabs-travel-demo-session');
}

export function readSession() {
  try {
    const file = sessionFile();
    return file.exists ? file.textSync() : null;
  } catch {
    return null;
  }
}

export function writeSession(token: string | null) {
  try {
    const file = sessionFile();
    if (token) {
      file.create({ overwrite: true });
      file.writeSync(token);
    } else if (file.exists) {
      file.delete();
    }
  } catch {
    // Keep using the in-memory session if the demo sandbox is unavailable.
  }
}
