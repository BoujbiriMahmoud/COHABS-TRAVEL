import { File, Paths } from 'expo-file-system';

function read(name: string) {
  try {
    const file = new File(Paths.document, name);
    return file.exists ? file.textSync() : null;
  } catch {
    return null;
  }
}

function write(name: string, value: string | null) {
  try {
    const file = new File(Paths.document, name);
    if (value) {
      file.create({ overwrite: true });
      file.writeSync(value);
    } else if (file.exists) {
      file.delete();
    }
  } catch {
    // Keep using the in-memory session if the demo sandbox is unavailable.
  }
}

export const readSession = () => read('cohabs-travel-demo-session');
export const writeSession = (token: string | null) => write('cohabs-travel-demo-session', token);
export const readPersona = () => read('cohabs-travel-demo-persona');
export const writePersona = (persona: string | null) => write('cohabs-travel-demo-persona', persona);
