import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// expo-secure-store's web module is empty (every call throws). Browsers have
// no keychain anyway; localStorage is the same trust level as the cookie a
// plain web app would use. Reads/writes are guarded because storage throws
// outright in some contexts (private mode with quota 0, blocked site data)
// and the auth store treats a throw as corrupt credentials.
const WEB_PREFIX = 'echoes.secure.';

function webStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export const secureStorage =
  Platform.OS === 'web'
    ? {
        getItem: async (key: string): Promise<string | null> =>
          webStorage()?.getItem(WEB_PREFIX + key) ?? null,
        setItem: async (key: string, value: string): Promise<void> => {
          webStorage()?.setItem(WEB_PREFIX + key, value);
        },
        deleteItem: async (key: string): Promise<void> => {
          webStorage()?.removeItem(WEB_PREFIX + key);
        },
      }
    : {
        getItem: (key: string) => SecureStore.getItemAsync(key),
        setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value),
        deleteItem: (key: string) => SecureStore.deleteItemAsync(key),
      };
