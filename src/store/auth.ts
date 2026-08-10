import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { router } from 'expo-router';
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { apiClient, api, setApiBaseUrl, setApiToken } from '@/lib/api';
import { DEFAULT_BASE_URL } from '@/constants/app';
import { registerForPushNotifications } from '@/lib/push-notifications';
import { connectRealtime, disconnectRealtime } from '@/lib/realtime';
import { useBoardStore } from '@/store/board';

const TOKEN_KEY = 'auth_token';
const BASE_URL_KEY = 'base_url';

interface AuthState {
  token: string | null;
  initialized: boolean;
  baseUrl: string;
  // Set when reading stored credentials on startup fails (corrupt storage,
  // OS keychain access denied, etc). The user is dropped to the login
  // screen either way, but the UI can use this to explain why instead of
  // it looking like a random logout.
  initError: string | null;
}

interface AuthActions {
  init: () => Promise<void>;
  login: (username: string, password: string, baseUrl?: string) => Promise<void>;
  signup: (
    username: string,
    email: string,
    password: string,
    firstName?: string,
    baseUrl?: string
  ) => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState & AuthActions>()(
  immer((set) => ({
    token: null,
    initialized: false,
    baseUrl: DEFAULT_BASE_URL,
    initError: null,

    init: async () => {
      try {
        const [token, baseUrl] = await Promise.all([
          SecureStore.getItemAsync(TOKEN_KEY),
          AsyncStorage.getItem(BASE_URL_KEY),
        ]);
        const resolvedUrl = baseUrl ?? DEFAULT_BASE_URL;
        setApiBaseUrl(resolvedUrl);
        if (token) {
          setApiToken(token);
          // Silent refresh only - never re-prompts. First-time consent is
          // handled by the push-notifications-consent screen instead.
          registerForPushNotifications({ allowPrompt: false });
          connectRealtime(token, resolvedUrl);
        }
        set((s) => {
          s.token = token ?? null;
          s.baseUrl = resolvedUrl;
          s.initialized = true;
        });
      } catch (err) {
        console.warn('[auth] failed to restore session from storage', err);
        set((s) => {
          s.initialized = true;
          s.initError = 'Could not restore your previous session. Please log in again.';
        });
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
      // apiClient is the source of truth for the base URL here - setApiBaseUrl
      // above has already applied any override passed to this call.
      connectRealtime(data.token, apiClient.defaults.baseURL ?? DEFAULT_BASE_URL);
      await SecureStore.setItemAsync(TOKEN_KEY, data.token);
      set((s) => {
        s.token = data.token;
        s.initError = null;
      });
      // The push-notifications-consent screen (triggered from the root
      // layout once `token` is set) handles the first-time permission ask.
    },

    signup: async (username, email, password, firstName, baseUrl) => {
      if (baseUrl && baseUrl.trim()) {
        setApiBaseUrl(baseUrl.trim());
        await AsyncStorage.setItem(BASE_URL_KEY, baseUrl.trim());
        set((s) => { s.baseUrl = baseUrl.trim(); });
      }
      const { data } = await api.auth.register(
        username.trim(),
        email.trim(),
        password,
        firstName?.trim() || undefined
      );
      setApiToken(data.token);
      connectRealtime(data.token, apiClient.defaults.baseURL ?? DEFAULT_BASE_URL);
      await SecureStore.setItemAsync(TOKEN_KEY, data.token);
      set((s) => {
        s.token = data.token;
        s.initError = null;
      });
      // The push-notifications-consent screen (triggered from the root
      // layout once `token` is set) handles the first-time permission ask.
    },

    logout: async () => {
      setApiToken(null);
      // Also covers the 401 interceptor below, which routes through here - so a
      // token the server has invalidated tears down its socket with it.
      disconnectRealtime();
      await SecureStore.deleteItemAsync(TOKEN_KEY);
      set((s) => { s.token = null; });
      useBoardStore.getState().reset();
    },
  })),
);

// A 401 from any authenticated request means the token is invalid/expired
// server-side. Without this, every screen has to notice and handle that
// individually; instead, drop the user straight back to login.
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const url: string | undefined = error?.config?.url;
    const isLoginRequest = typeof url === 'string' && url.includes('/api/auth/login/');
    if (status === 401 && !isLoginRequest) {
      const { token, logout } = useAuthStore.getState();
      if (token) {
        logout().finally(() => router.replace('/login'));
      }
    }
    return Promise.reject(error);
  },
);
