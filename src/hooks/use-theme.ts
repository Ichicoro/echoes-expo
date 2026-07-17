/**
 * Learn more about light and dark modes:
 * https://docs.expo.dev/guides/color-schemes/
 */

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useSettingsStore } from '@/store/settings';

export function useTheme() {
  const systemScheme = useColorScheme();
  const themeMode = useSettingsStore((s) => s.themeMode);

  const theme =
    themeMode === 'system'
      ? systemScheme === 'unspecified' || !systemScheme
        ? 'light'
        : systemScheme
      : themeMode;

  return Colors[theme];
}
