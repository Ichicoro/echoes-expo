import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { api, setApiBaseUrl, setApiToken } from '@/lib/api';
import { DEFAULT_BASE_URL } from '@/constants/app';

const TOKEN_KEY = 'auth_token';
const BASE_URL_KEY = 'base_url';

interface AuthState {
  token: string | null;
  initialized: boolean;
  baseUrl: string;
}

interface AuthActions {
  init: () => Promise<void>;
  login: (username: string, password: string, baseUrl?: string) => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState & AuthActions>()(
  immer((set) => ({
    token: null,
    initialized: false,
    baseUrl: DEFAULT_BASE_URL,

    init: async () => {
      try {
        const [token, baseUrl] = await Promise.all([
          SecureStore.getItemAsync(TOKEN_KEY),
          AsyncStorage.getItem(BASE_URL_KEY),
        ]);
        const resolvedUrl = baseUrl ?? DEFAULT_BASE_URL;
        setApiBaseUrl(resolvedUrl);
        if (token) setApiToken(token);
        set((s) => {
          s.token = token ?? null;
          s.baseUrl = resolvedUrl;
          s.initialized = true;
        });
      } catch {
        set((s) => { s.initialized = true; });
      }
    },

    login: async (username, password, baseUrl) => {
      if (baseUrl && baseUrl.trim()) {
        setApiBaseUrl(baseUrl.trim());
        await AsyncStorage.setItem(BASE_URL_KEY, baseUrl.trim());
        set((s) => { s.baseUrl = baseUrl.trim(); });
      }
      const { data } = await api.auth.login(username, password);
      setApiToken(data.token);
      await SecureStore.setItemAsync(TOKEN_KEY, data.token);
      set((s) => { s.token = data.token; });
    },

    logout: async () => {
      setApiToken(null);
      await SecureStore.deleteItemAsync(TOKEN_KEY);
      set((s) => { s.token = null; });
    },
  })),
);
