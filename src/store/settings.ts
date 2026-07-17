import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';

type ThemeMode = 'system' | 'light' | 'dark';

interface SettingsState {
  themeMode: ThemeMode;
  oledDarkMode: boolean;
  loaded: boolean;
}

interface SettingsActions {
  load: () => Promise<void>;
  setThemeMode: (mode: ThemeMode) => Promise<void>;
  setOledDarkMode: (enabled: boolean) => Promise<void>;
}

const THEME_KEY = 'settings_theme_mode';
const OLED_KEY = 'settings_oled_dark_mode';

export const useSettingsStore = create<SettingsState & SettingsActions>()(
  immer((set) => ({
    themeMode: 'system',
    oledDarkMode: false,
    loaded: false,

    load: async () => {
      const [theme, oled] = await Promise.all([
        AsyncStorage.getItem(THEME_KEY),
        AsyncStorage.getItem(OLED_KEY),
      ]);
      set((s) => {
        s.themeMode = (theme as ThemeMode | null) ?? 'system';
        s.oledDarkMode = oled === 'true';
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
  })),
);
