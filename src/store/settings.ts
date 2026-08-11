import { deviceLanguage, isSupportedLanguage, setLanguage, type Language } from '@/i18n';
import { isGrammaticalGenderSetting, type GrammaticalGenderSetting } from '@/i18n/gender';
import { setPreferredGrammaticalGender } from 'expo-grammatical-gender';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';

type ThemeMode = 'system' | 'light' | 'dark';

interface SettingsState {
  themeMode: ThemeMode;
  /** Explicit language override, or null to follow the device locale. */
  language: Language | null;
  /** Grammatical form used for agreement; 'system' defers to the OS setting. */
  grammaticalGender: GrammaticalGenderSetting;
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
  /** Pass null to clear the override and follow the device locale again. */
  setLanguage: (language: Language | null) => Promise<void>;
  setGrammaticalGender: (gender: GrammaticalGenderSetting) => Promise<void>;
  setOledDarkMode: (enabled: boolean) => Promise<void>;
  setAccentColor: (color: string | null) => Promise<void>;
  setCrashReportingEnabled: (enabled: boolean) => Promise<void>;
  answerCrashReportingPrompt: (enabled: boolean) => Promise<void>;
  resetCrashReportingPrompt: () => Promise<void>;
  markPushNotificationsPromptSeen: () => Promise<void>;
}

const THEME_KEY = 'settings_theme_mode';
const LANGUAGE_KEY = 'settings_language';
const GRAMMATICAL_GENDER_KEY = 'settings_grammatical_gender';
const OLED_KEY = 'settings_oled_dark_mode';
const ACCENT_COLOR_KEY = 'settings_accent_color';
const CRASH_REPORTING_ENABLED_KEY = 'settings_crash_reporting_enabled';
const CRASH_REPORTING_PROMPT_SEEN_KEY = 'settings_crash_reporting_prompt_seen';
const PUSH_NOTIFICATIONS_PROMPT_SEEN_KEY = 'settings_push_notifications_prompt_seen';

export const useSettingsStore = create<SettingsState & SettingsActions>()(
  immer((set) => ({
    themeMode: 'system',
    language: null,
    grammaticalGender: 'system',
    oledDarkMode: false,
    accentColor: null,
    crashReportingEnabled: false,
    crashReportingPromptSeen: false,
    pushNotificationsPromptSeen: false,
    loaded: false,

    load: async () => {
      const [
        theme,
        language,
        grammaticalGender,
        oled,
        accentColor,
        crashReportingEnabled,
        crashReportingPromptSeen,
        pushNotificationsPromptSeen,
      ] = await Promise.all([
        AsyncStorage.getItem(THEME_KEY),
        AsyncStorage.getItem(LANGUAGE_KEY),
        AsyncStorage.getItem(GRAMMATICAL_GENDER_KEY),
        AsyncStorage.getItem(OLED_KEY),
        AsyncStorage.getItem(ACCENT_COLOR_KEY),
        AsyncStorage.getItem(CRASH_REPORTING_ENABLED_KEY),
        AsyncStorage.getItem(CRASH_REPORTING_PROMPT_SEEN_KEY),
        AsyncStorage.getItem(PUSH_NOTIFICATIONS_PROMPT_SEEN_KEY),
      ]);
      // i18n is initialized synchronously at startup from the device locale, so
      // this only has to correct it when the user has picked something else.
      if (isSupportedLanguage(language)) await setLanguage(language);

      set((s) => {
        s.themeMode = (theme as ThemeMode | null) ?? 'system';
        s.language = isSupportedLanguage(language) ? language : null;
        s.grammaticalGender = isGrammaticalGenderSetting(grammaticalGender)
          ? grammaticalGender
          : 'system';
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

    setLanguage: async (language) => {
      set((s) => { s.language = language; });
      await setLanguage(language ?? deviceLanguage());
      if (language) {
        await AsyncStorage.setItem(LANGUAGE_KEY, language);
      } else {
        await AsyncStorage.removeItem(LANGUAGE_KEY);
      }
    },

    setGrammaticalGender: async (gender) => {
      set((s) => { s.grammaticalGender = gender; });
      // Android stores this app-scoped value itself; on iOS the setter is a
      // no-op and the AsyncStorage copy below is the only record.
      setPreferredGrammaticalGender(gender === 'system' ? null : gender);
      await AsyncStorage.setItem(GRAMMATICAL_GENDER_KEY, gender);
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
