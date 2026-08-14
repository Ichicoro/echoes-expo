/**
 * Learn more about light and dark modes:
 * https://docs.expo.dev/guides/color-schemes/
 */

import { Colors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useSystemAccentPalette } from '@/hooks/use-system-accent';
import { darken, lighten, tintSurface } from '@/lib/color';
import { useSettingsStore, type BackgroundTint } from '@/store/settings';
import { useMemo } from 'react';

export function useResolvedThemeMode(): 'light' | 'dark' {
  const systemScheme = useColorScheme();
  const themeMode = useSettingsStore((s) => s.themeMode);

  return themeMode === 'system'
    ? systemScheme === 'unspecified' || !systemScheme
      ? 'light'
      : systemScheme
    : themeMode;
}

/**
 * How much of the accent's hue each surface absorbs, per tint level, in light mode. Cards stay
 * the least tinted so they keep separating from the background, and the "selected" state leans
 * on the tint hardest.
 */
const SURFACE_TINT: Record<
  Exclude<BackgroundTint, 'off'>,
  Record<'background' | 'backgroundElement' | 'backgroundSelected', number>
> = {
  subtle: { background: 0.14, backgroundElement: 0.1, backgroundSelected: 0.18 },
  medium: { background: 0.28, backgroundElement: 0.2, backgroundSelected: 0.34 },
  strong: { background: 0.45, backgroundElement: 0.34, backgroundSelected: 0.52 },
};

/**
 * Dark mode runs at half the mix so each level lands at the same *perceived* strength as its
 * light counterpart. The tint color has to sit above near-black to carry any hue at all, which
 * makes a given mix roughly twice as chromatic on a dark surface as on a near-white one — the
 * measured chroma shift per level matches across modes at this ratio. Derived rather than
 * hand-tuned so the two modes can't drift apart when a level is retuned.
 */
const DARK_TINT_RATIO = 0.5;

export function useTheme() {
  const mode = useResolvedThemeMode();
  const base = Colors[mode];
  const accentColor = useSettingsStore((s) => s.accentColor);
  const dynamicAccent = useSettingsStore((s) => s.dynamicAccent);
  const backgroundTint = useSettingsStore((s) => s.backgroundTint);
  const systemAccent = useSystemAccentPalette();

  // Memoized because consumers (see `Text` in `@/tw`) fold this into style arrays whose
  // reference has to stay stable across renders.
  return useMemo(() => {
    // Material You wins over the swatch when it's both switched on and actually available, so a
    // build or device without dynamic color falls back to whatever the user picked by hand.
    const override = (dynamicAccent ? systemAccent?.[mode] : null) ?? accentColor;
    const accent = override ?? base.accent;
    const level = backgroundTint === 'off' ? null : SURFACE_TINT[backgroundTint];
    const scale = mode === 'dark' ? DARK_TINT_RATIO : 1;

    return {
      ...base,
      ...(override && {
        accent: override,
        accentLight: lighten(override, 0.35),
        accentDark: darken(override, 0.18),
      }),
      ...(level && {
        background: tintSurface(base.background, accent, level.background * scale),
        backgroundElement: tintSurface(
          base.backgroundElement,
          accent,
          level.backgroundElement * scale
        ),
        backgroundSelected: tintSurface(
          base.backgroundSelected,
          accent,
          level.backgroundSelected * scale
        ),
      }),
    };
  }, [base, mode, accentColor, dynamicAccent, systemAccent, backgroundTint]);
}
