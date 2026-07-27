/**
 * Learn more about light and dark modes:
 * https://docs.expo.dev/guides/color-schemes/
 */

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { darken, lighten } from '@/lib/color';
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
  const base = Colors[useResolvedThemeMode()];
  const accentColor = useSettingsStore((s) => s.accentColor);

  if (!accentColor) return base;
  return {
    ...base,
    accent: accentColor,
    accentLight: lighten(accentColor, 0.35),
    accentDark: darken(accentColor, 0.18),
  };
}
