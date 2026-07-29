import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';

type ThemeMode = 'system' | 'light' | 'dark';

interface SettingsState {
  themeMode: ThemeMode;
  oledDarkMode: boolean;
  /** User-picked accent color (hex), or null to use the theme's default accent. */
  accentColor: string | null;
  crashReportingEnabled: boolean;
  crashReportingPromptSeen: boolean;
  pushNotificationsPromptSeen: boolean;
  loaded: boolean;
}

interface SettingsActions {
  load: () => Promise<void>;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
  setOledDarkMode: (enabled: boolean) => Promise<void>;
  setAccentColor: (color: string | null) => Promise<void>;
  setCrashReportingEnabled: (enabled: boolean) => Promise<void>;
  answerCrashReportingPrompt: (enabled: boolean) => Promise<void>;
  resetCrashReportingPrompt: () => Promise<void>;
  markPushNotificationsPromptSeen: () => Promise<void>;
}

const THEME_KEY = 'settings_theme_mode';
const OLED_KEY = 'settings_oled_dark_mode';
const ACCENT_COLOR_KEY = 'settings_accent_color';
const CRASH_REPORTING_ENABLED_KEY = 'settings_crash_reporting_enabled';
const CRASH_REPORTING_PROMPT_SEEN_KEY = 'settings_crash_reporting_prompt_seen';
const PUSH_NOTIFICATIONS_PROMPT_SEEN_KEY = 'settings_push_notifications_prompt_seen';

export const useSettingsStore = create<SettingsState & SettingsActions>()(
  immer((set) => ({
    themeMode: 'system',
    oledDarkMode: false,
    accentColor: null,
    crashReportingEnabled: false,
    crashReportingPromptSeen: false,
    pushNotificationsPromptSeen: false,
    loaded: false,

    load: async () => {
      const [
        theme,
        oled,
        accentColor,
        crashReportingEnabled,
        crashReportingPromptSeen,
        pushNotificationsPromptSeen,
      ] = await Promise.all([
        AsyncStorage.getItem(THEME_KEY),
        AsyncStorage.getItem(OLED_KEY),
        AsyncStorage.getItem(ACCENT_COLOR_KEY),
        AsyncStorage.getItem(CRASH_REPORTING_ENABLED_KEY),
        AsyncStorage.getItem(CRASH_REPORTING_PROMPT_SEEN_KEY),
        AsyncStorage.getItem(PUSH_NOTIFICATIONS_PROMPT_SEEN_KEY),
      ]);
      set((s) => {
        s.themeMode = (theme as ThemeMode | null) ?? 'system';
        s.oledDarkMode = oled === 'true';
        s.accentColor = accentColor ?? null;
        s.crashReportingEnabled = crashReportingEnabled === 'true';
        s.crashReportingPromptSeen = crashReportingPromptSeen === 'true';
        s.pushNotificationsPromptSeen = pushNotificationsPromptSeen === 'true';
        s.loaded = true;
      });
    },

    setThemeMode: async (mode) => {
      set((s) => { s.themeMode = mode; });
      await AsyncStorage.setItem(THEME_KEY, mode);
    },

    setAccentColor: async (color) => {
      set((s) => { s.accentColor = color; });
      if (color) {
        await AsyncStorage.setItem(ACCENT_COLOR_KEY, color);
      } else {
        await AsyncStorage.removeItem(ACCENT_COLOR_KEY);
      }
    },

    setOledDarkMode: async (enabled) => {
      set((s) => { s.oledDarkMode = enabled; });
      await AsyncStorage.setItem(OLED_KEY, String(enabled));
    },

    setCrashReportingEnabled: async (enabled) => {
      set((s) => { s.crashReportingEnabled = enabled; });
      await AsyncStorage.setItem(CRASH_REPORTING_ENABLED_KEY, String(enabled));
    },

    answerCrashReportingPrompt: async (enabled) => {
      set((s) => {
        s.crashReportingEnabled = enabled;
        s.crashReportingPromptSeen = true;
      });
      await Promise.all([
        AsyncStorage.setItem(CRASH_REPORTING_ENABLED_KEY, String(enabled)),
        AsyncStorage.setItem(CRASH_REPORTING_PROMPT_SEEN_KEY, 'true'),
      ]);
    },

    resetCrashReportingPrompt: async () => {
      set((s) => { s.crashReportingPromptSeen = false; });
      await AsyncStorage.setItem(CRASH_REPORTING_PROMPT_SEEN_KEY, 'false');
    },

    markPushNotificationsPromptSeen: async () => {
      set((s) => { s.pushNotificationsPromptSeen = true; });
      await AsyncStorage.setItem(PUSH_NOTIFICATIONS_PROMPT_SEEN_KEY, 'true');
    },
  })),
);
