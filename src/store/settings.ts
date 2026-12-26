import { deviceLanguage, isSupportedLanguage, setLanguage, type Language } from '@/i18n';
import { isGrammaticalGenderSetting, type GrammaticalGenderSetting } from '@/i18n/gender';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { setPreferredGrammaticalGender } from 'expo-grammatical-gender';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';

type ThemeMode = 'system' | 'light' | 'dark';

/** How strongly the accent color bleeds into the app's surfaces. */
export type BackgroundTint = 'off' | 'subtle' | 'medium' | 'strong';

export const BACKGROUND_TINTS: BackgroundTint[] = ['off', 'subtle', 'medium', 'strong'];

/** iOS always uses the plain system surfaces, so the tint is off there and has no setting. */
export const SUPPORTS_BACKGROUND_TINT = Platform.OS !== 'ios';
const DEFAULT_BACKGROUND_TINT: BackgroundTint = SUPPORTS_BACKGROUND_TINT ? 'medium' : 'off';

function isBackgroundTint(value: unknown): value is BackgroundTint {
  return BACKGROUND_TINTS.includes(value as BackgroundTint);
}

interface SettingsState {
  themeMode: ThemeMode;
  /** Explicit language override, or null to follow the device locale. */
  language: Language | null;
  /** Grammatical form used for agreement; 'system' defers to the OS setting. */
  grammaticalGender: GrammaticalGenderSetting;
  oledDarkMode: boolean;
  /** User-picked accent color (hex), or null to use the theme's default accent. */
  accentColor: string | null;
  /** Android only: derive the accent from the system's Material You palette instead. */
  dynamicAccent: boolean;
  /** Tints the app's surfaces toward the accent hue (Material You, dialled down). Always 'off' on iOS. */
  backgroundTint: BackgroundTint;
  crashReportingEnabled: boolean;
  crashReportingPromptSeen: boolean;
  pushNotificationsPromptSeen: boolean;
  loaded: boolean;
  useSystemFont: boolean;
  /** Android only: puts the expenses FABs in the bottom-left corner instead of the right. */
  leftHanded: boolean;
}

interface SettingsActions {
  load: () => Promise<void>;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
  /** Pass null to clear the override and follow the device locale again. */
  setLanguage: (language: Language | null) => Promise<void>;
  setGrammaticalGender: (gender: GrammaticalGenderSetting) => Promise<void>;
  setOledDarkMode: (enabled: boolean) => Promise<void>;
  setAccentColor: (color: string | null) => Promise<void>;
  setDynamicAccent: (enabled: boolean) => Promise<void>;
  setBackgroundTint: (tint: BackgroundTint) => Promise<void>;
  setCrashReportingEnabled: (enabled: boolean) => Promise<void>;
  setUseSystemFont: (enabled: boolean) => Promise<void>;
  setLeftHanded: (enabled: boolean) => Promise<void>;
  answerCrashReportingPrompt: (enabled: boolean) => Promise<void>;
  resetCrashReportingPrompt: () => Promise<void>;
  markPushNotificationsPromptSeen: () => Promise<void>;
}

const THEME_KEY = 'settings_theme_mode';
const LANGUAGE_KEY = 'settings_language';
const GRAMMATICAL_GENDER_KEY = 'settings_grammatical_gender';
const OLED_KEY = 'settings_oled_dark_mode';
const ACCENT_COLOR_KEY = 'settings_accent_color';
const USE_SYSTEM_FONT_KEY = 'settings_use_system_font';
const LEFT_HANDED_KEY = 'settings_left_handed';
const DYNAMIC_ACCENT_KEY = 'settings_dynamic_accent';
const BACKGROUND_TINT_KEY = 'settings_background_tint';
const CRASH_REPORTING_ENABLED_KEY = 'settings_crash_reporting_enabled';
const CRASH_REPORTING_PROMPT_SEEN_KEY = 'settings_crash_reporting_prompt_seen';
const PUSH_NOTIFICATIONS_PROMPT_SEEN_KEY = 'settings_push_notifications_prompt_seen';

/** iOS defaults to San Francisco; elsewhere the bundled Google Sans Flex is the default. */
const DEFAULT_USE_SYSTEM_FONT = Platform.OS === 'ios';

export const useSettingsStore = create<SettingsState & SettingsActions>()(
  immer((set) => ({
    themeMode: 'system',
    language: null,
    grammaticalGender: 'system',
    oledDarkMode: false,
    accentColor: null,
    dynamicAccent: false,
    backgroundTint: DEFAULT_BACKGROUND_TINT,
    crashReportingEnabled: false,
    crashReportingPromptSeen: false,
    pushNotificationsPromptSeen: false,
    loaded: false,
    useSystemFont: DEFAULT_USE_SYSTEM_FONT,
    leftHanded: false,

    load: async () => {
      const [
        theme,
        language,
        grammaticalGender,
        oled,
        accentColor,
        dynamicAccent,
        backgroundTint,
        crashReportingEnabled,
        crashReportingPromptSeen,
        pushNotificationsPromptSeen,
        useSystemFont,
        leftHanded,
      ] = await Promise.all([
        AsyncStorage.getItem(THEME_KEY),
        AsyncStorage.getItem(LANGUAGE_KEY),
        AsyncStorage.getItem(GRAMMATICAL_GENDER_KEY),
        AsyncStorage.getItem(OLED_KEY),
        AsyncStorage.getItem(ACCENT_COLOR_KEY),
        AsyncStorage.getItem(DYNAMIC_ACCENT_KEY),
        AsyncStorage.getItem(BACKGROUND_TINT_KEY),
        AsyncStorage.getItem(CRASH_REPORTING_ENABLED_KEY),
        AsyncStorage.getItem(CRASH_REPORTING_PROMPT_SEEN_KEY),
        AsyncStorage.getItem(PUSH_NOTIFICATIONS_PROMPT_SEEN_KEY),
        AsyncStorage.getItem(USE_SYSTEM_FONT_KEY),
        AsyncStorage.getItem(LEFT_HANDED_KEY),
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
        s.dynamicAccent = dynamicAccent === 'true';
        // Ignores a value saved by an iOS build that still had the setting.
        s.backgroundTint =
          SUPPORTS_BACKGROUND_TINT && isBackgroundTint(backgroundTint)
            ? backgroundTint
            : DEFAULT_BACKGROUND_TINT;
        s.crashReportingEnabled = crashReportingEnabled === 'true';
        s.crashReportingPromptSeen = crashReportingPromptSeen === 'true';
        s.pushNotificationsPromptSeen = pushNotificationsPromptSeen === 'true';
        s.loaded = true;
        s.useSystemFont = useSystemFont === null ? DEFAULT_USE_SYSTEM_FONT : useSystemFont === 'true';
        s.leftHanded = leftHanded === 'true';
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

    setDynamicAccent: async (enabled) => {
      set((s) => { s.dynamicAccent = enabled; });
      await AsyncStorage.setItem(DYNAMIC_ACCENT_KEY, String(enabled));
    },

    setBackgroundTint: async (tint) => {
      if (!SUPPORTS_BACKGROUND_TINT) return;
      set((s) => { s.backgroundTint = tint; });
      await AsyncStorage.setItem(BACKGROUND_TINT_KEY, tint);
    },

    setOledDarkMode: async (enabled) => {
      set((s) => { s.oledDarkMode = enabled; });
      await AsyncStorage.setItem(OLED_KEY, String(enabled));
    },

    setCrashReportingEnabled: async (enabled) => {
      set((s) => { s.crashReportingEnabled = enabled; });
      await AsyncStorage.setItem(CRASH_REPORTING_ENABLED_KEY, String(enabled));
    },

    setUseSystemFont: async (enabled) => {
      set((s) => { s.useSystemFont = enabled; });
      await AsyncStorage.setItem(USE_SYSTEM_FONT_KEY, String(enabled));
    },

    setLeftHanded: async (enabled) => {
      set((s) => { s.leftHanded = enabled; });
      await AsyncStorage.setItem(LEFT_HANDED_KEY, String(enabled));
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
