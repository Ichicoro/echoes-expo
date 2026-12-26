/**
 * Learn more about light and dark modes:
 * https://docs.expo.dev/guides/color-schemes/
 */

import { Colors, DEFAULT_ACCENT, ElevatedColors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useSystemAccentPalette } from '@/hooks/use-system-accent';
import { accentPalette } from '@/lib/accent-palette';
import { mixHex, tintSurface } from '@/lib/color';
import { useSettingsStore, type BackgroundTint } from '@/store/settings';
import { createContext, useContext, useMemo } from 'react';
import { Platform } from 'react-native';

export function useResolvedThemeMode(): 'light' | 'dark' {
  const systemScheme = useColorScheme();
  const themeMode = useSettingsStore((s) => s.themeMode);

  return themeMode === 'system'
    ? systemScheme === 'unspecified' || !systemScheme
      ? 'light'
      : systemScheme
    : themeMode;
}

type SurfaceTint = Record<'background' | 'backgroundElement' | 'backgroundSelected', number>;

/**
 * How much of the accent's hue each surface absorbs, per tint level, in light mode. Cards stay
 * the least tinted so they keep separating from the background, and the "selected" state leans
 * on the tint hardest.
 */
const SURFACE_TINT: Record<Exclude<BackgroundTint, 'off'>, SurfaceTint> = {
  subtle: { background: 0.14, backgroundElement: 0.1, backgroundSelected: 0.18 },
  medium: { background: 0.28, backgroundElement: 0.2, backgroundSelected: 0.34 },
  strong: { background: 0.45, backgroundElement: 0.34, backgroundSelected: 0.52 },
};

/**
 * Dark mode runs its own ladder, ordered the *opposite* way: the page stays close to neutral
 * black and each surface picks up more of the accent as it elevates, the way Material's tonal
 * surfaces do. Reusing the light ordering here put the most hue on the darkest surface, where
 * there isn't enough lightness left to show it — a mix that measures as tinted but reads as
 * plain grey — while the cards above it, which have the lightness to carry a hue, got the least.
 *
 * The numbers aren't a scaled copy of the light ones either: a given mix is roughly twice as
 * chromatic against near-black as against near-white, so the levels are set from the resulting
 * saturation instead (amber at `medium` lands cards around S=0.15, which reads as brown rather
 * than grey), and only the top of the ladder needs to run near the light values.
 */
const DARK_SURFACE_TINT: Record<Exclude<BackgroundTint, 'off'>, SurfaceTint> = {
  subtle: { background: 0.06, backgroundElement: 0.12, backgroundSelected: 0.16 },
  medium: { background: 0.12, backgroundElement: 0.24, backgroundSelected: 0.3 },
  strong: { background: 0.2, backgroundElement: 0.4, backgroundSelected: 0.48 },
};

/**
 * Android runs the ladder harder. The levels above are set for iOS, where a tinted surface is a
 * deviation from the system's neutral greys; on Android the same surface sits next to Material
 * You's own tonal surfaces, which carry far more of the seed color, so a tint that reads as
 * deliberate on iOS reads as an almost-grey mistake there. At 1.5, `medium` lands dark cards
 * around S=0.21 — in the range M3 generates for a surface container.
 *
 * The boost tapers off at the top rather than applying evenly: past roughly S=0.3 a near-black
 * surface stops reading as "tinted" and starts reading as muddy brown, and `strong` is already
 * close to that line before any platform scaling. So `strong` gets only a token lift — the
 * headroom the level ladder has left at that point is what limits it, not the platform.
 */
const ANDROID_TINT_SCALE: Record<Exclude<BackgroundTint, 'off'>, number> = {
  subtle: 1.5,
  medium: 1.5,
  strong: 1.1,
};

/**
 * With Material You on, the surfaces come from the system rather than from `tintSurface`: mixing
 * the accent's HSL hue into a near-black grey drifts warm hues (reds, pinks, oranges) into brown,
 * which never matches the tonal surfaces every other app on the device paints. The level now
 * blends between the neutral base and the system surface; `medium` (the default) is the system's
 * own tone exactly, so `strong` has nowhere further to go without leaving the M3 scheme.
 */
const SYSTEM_SURFACE_MIX: Record<Exclude<BackgroundTint, 'off'>, number> = {
  subtle: 0.5,
  medium: 1,
  strong: 1,
};

function scaleTint(level: SurfaceTint, name: Exclude<BackgroundTint, 'off'>): SurfaceTint {
  if (Platform.OS !== 'android') return level;
  // Clamped because a scaled level asking for more than a full mix is read by `tintSurface` as
  // "replace the surface with the tint color".
  const scale = (value: number) => Math.min(1, value * ANDROID_TINT_SCALE[name]);
  return {
    background: scale(level.background),
    backgroundElement: scale(level.backgroundElement),
    backgroundSelected: scale(level.backgroundSelected),
  };
}

/** Whether the subtree sits in a sheet or modal. Set through `ElevatedSurface`. */
export const ElevatedSurfaceContext = createContext(false);

/**
 * Colors for the current scheme, accent and tint. Inside an `ElevatedSurface` they're the
 * elevated ones; a component that renders a sheet itself sits outside of it, and passes
 * `elevated` to get the colors its sheet content will see.
 */
export function useTheme(options?: { elevated?: boolean }) {
  const mode = useResolvedThemeMode();
  const inElevatedSurface = useContext(ElevatedSurfaceContext);
  const elevated = options?.elevated ?? inElevatedSurface;
  const base = (elevated ? ElevatedColors : Colors)[mode];
  const accentColor = useSettingsStore((s) => s.accentColor);
  const dynamicAccent = useSettingsStore((s) => s.dynamicAccent);
  const backgroundTint = useSettingsStore((s) => s.backgroundTint);
  const systemAccent = useSystemAccentPalette();

  // Memoized because consumers (see `Text` in `@/tw`) fold this into style arrays whose
  // reference has to stay stable across renders.
  return useMemo(() => {
    // Material You wins over the swatch when it's both switched on and actually available, so a
    // build or device without dynamic color falls back to whatever the user picked by hand.
    // The system's light-scheme primary is the seed there: it's the same hue as its dark
    // counterpart but sits mid-ramp, where it can carry the palette's full chroma.
    const systemPalette = dynamicAccent ? systemAccent : null;
    const accentSeed = systemPalette?.light ?? accentColor ?? DEFAULT_ACCENT;
    const roles = accentPalette(accentSeed, mode);
    const accent = roles.accent;
    const surfaces = surfaceColors();

    const colors = {
      ...base,
      ...roles,
      /** The color the accent roles were derived from, for APIs that build their own scheme. */
      accentSeed,
      /**
       * Seed for Compose `Host`s and `useMaterialColors`. Undefined while Material You is in use,
       * so expo-ui falls back to the system's own dynamic scheme: re-deriving one from the
       * primary alone builds its secondary and neutral ramps from a single hue, which drifts
       * warm seeds into brown containers that no other app on the device shows.
       */
      materialSeed: systemPalette ? undefined : accentSeed,
      ...surfaces,
    };

    return {
      ...colors,
      /**
       * What a screen paints behind its content; `background` is for anything that needs the
       * actual color. Nothing on iOS: the native screen underneath carries the system background
       * (see the root layout's navigation theme), and a color of our own over it breaks the
       * system blur at the scroll edges.
       */
      pageBackground: Platform.OS === 'ios' ? 'transparent' : colors.background,
    };

    function surfaceColors() {
      if (backgroundTint === 'off') return null;
      const system = systemPalette?.surfaces?.[mode];
      if (system) {
        const amount = SYSTEM_SURFACE_MIX[backgroundTint];
        return {
          background: mixHex(base.background, system.background, amount),
          backgroundElement: mixHex(base.backgroundElement, system.backgroundElement, amount),
          backgroundSelected: mixHex(base.backgroundSelected, system.backgroundSelected, amount),
        };
      }
      const ladder = mode === 'dark' ? DARK_SURFACE_TINT : SURFACE_TINT;
      const level = scaleTint(ladder[backgroundTint], backgroundTint);
      return {
        background: tintSurface(base.background, accent, level.background),
        backgroundElement: tintSurface(base.backgroundElement, accent, level.backgroundElement),
        backgroundSelected: tintSurface(base.backgroundSelected, accent, level.backgroundSelected),
      };
    }
  }, [base, mode, accentColor, dynamicAccent, systemAccent, backgroundTint]);
}
