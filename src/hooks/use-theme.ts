/**
 * Learn more about light and dark modes:
 * https://docs.expo.dev/guides/color-schemes/
 */

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useSettingsStore } from '@/store/settings';

export function useResolvedThemeMode(): 'light' | 'dark' {
  const systemScheme = useColorScheme();
  const themeMode = useSettingsStore((s) => s.themeMode);

  return themeMode === 'system'
    ? systemScheme === 'unspecified' || !systemScheme
      ? 'light'
      : systemScheme
    : themeMode;
}

export function useTheme() {
  return Colors[useResolvedThemeMode()];
}
