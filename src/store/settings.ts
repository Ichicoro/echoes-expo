import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';

type ThemeMode = 'system' | 'light' | 'dark';

interface SettingsState {
  themeMode: ThemeMode;
  oledDarkMode: boolean;
  crashReportingEnabled: boolean;
  crashReportingPromptSeen: boolean;
  loaded: boolean;
}

interface SettingsActions {
  load: () => Promise<void>;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
  setOledDarkMode: (enabled: boolean) => Promise<void>;
  setCrashReportingEnabled: (enabled: boolean) => Promise<void>;
  answerCrashReportingPrompt: (enabled: boolean) => Promise<void>;
  resetCrashReportingPrompt: () => Promise<void>;
}

const THEME_KEY = 'settings_theme_mode';
const OLED_KEY = 'settings_oled_dark_mode';
const CRASH_REPORTING_ENABLED_KEY = 'settings_crash_reporting_enabled';
const CRASH_REPORTING_PROMPT_SEEN_KEY = 'settings_crash_reporting_prompt_seen';

export const useSettingsStore = create<SettingsState & SettingsActions>()(
  immer((set) => ({
    themeMode: 'system',
    oledDarkMode: false,
    crashReportingEnabled: false,
    crashReportingPromptSeen: false,
    loaded: false,

    load: async () => {
      const [theme, oled, crashReportingEnabled, crashReportingPromptSeen] = await Promise.all([
        AsyncStorage.getItem(THEME_KEY),
        AsyncStorage.getItem(OLED_KEY),
        AsyncStorage.getItem(CRASH_REPORTING_ENABLED_KEY),
        AsyncStorage.getItem(CRASH_REPORTING_PROMPT_SEEN_KEY),
      ]);
      set((s) => {
        s.themeMode = (theme as ThemeMode | null) ?? 'system';
        s.oledDarkMode = oled === 'true';
        s.crashReportingEnabled = crashReportingEnabled === 'true';
        s.crashReportingPromptSeen = crashReportingPromptSeen === 'true';
        s.loaded = true;
      });
    },

    setThemeMode: async (mode) => {
      set((s) => { s.themeMode = mode; });
      await AsyncStorage.setItem(THEME_KEY, mode);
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
  })),
);
