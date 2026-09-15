import { useResolvedThemeMode, useTheme } from '@/hooks/use-theme';
import { withAlpha } from '@/lib/color';
import { NavigationBar } from 'expo-navigation-bar';
import { useIsFocused } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

// How far the fade reaches above what it sits behind. The ramp is long on purpose:
// content should dissolve gradually into the bottom edge, not hit a band.
export const FADE_OVERHANG = 40;

// Alpha at evenly spaced points down the fade — an ease-in, so it stays nearly
// clear at the top and only turns solid right at the screen's bottom edge.
const FADE_STOPS = [0, 0.06, 0.2, 0.42, 0.66, 0.86, 1];

// Android doesn't expose the navigation mode to JS, but the inset gives it away:
// the 3-button bar is 48dp tall, the gesture handle's strip 24dp at most (0 when
// hidden). Only the buttons need a fade behind them; the gesture pill stays bare.
export const BUTTON_NAV_MIN_INSET = 40;

/**
 * The fade's gradient, spanning the whole view from clear at its top to solid at its
 * bottom. Stops fade the same color's alpha, not toward `transparent`, which would
 * interpolate through black and grey the fade out.
 */
export function bottomFadeGradient(background: string) {
  const stops = FADE_STOPS.map(
    (alpha, i) => `${withAlpha(background, alpha)} ${Math.round((i / (FADE_STOPS.length - 1)) * 100)}%`
  );
  return `linear-gradient(to bottom, ${stops.join(', ')})`;
}

// Screens that paint their own bottom fade (one reaching past their bottom chrome)
// hide the global one while focused — two translucent layers stacked over the nav
// bar would read as a darker band.
const useSuppressionStore = create<{ count: number }>(() => ({ count: 0 }));

/** Hides the global navigation bar fade while the calling screen is focused. */
export function useSuppressNavigationBarFade() {
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) return;
    useSuppressionStore.setState((s) => ({ count: s.count + 1 }));
    return () => useSuppressionStore.setState((s) => ({ count: s.count - 1 }));
  }, [focused]);
}

/**
 * The navigation bar itself is fully transparent (contrast enforcement is off in
 * app.json), so the content scrolls underneath it. With 3-button navigation this
 * lays a short fade in the theme background over that strip to keep the buttons
 * legible. Either way it matches the
 * button color to the app's theme rather than the system's — the two differ when
 * the theme is forced in settings.
 */
export function NavigationBarFade() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const mode = useResolvedThemeMode();
  const suppressed = useSuppressionStore((s) => s.count > 0);

  return (
    <>
      {/* The style names the button color, like StatusBar's — despite the typings
          describing it as the bar's: native maps 'dark' to a light background. */}
      <NavigationBar style={mode === 'dark' ? 'light' : 'dark'} />
      {insets.bottom >= BUTTON_NAV_MIN_INSET && !suppressed && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            // The buttons sit in the ramp's lower half, where it's already mostly solid.
            height: insets.bottom + FADE_OVERHANG,
            experimental_backgroundImage: bottomFadeGradient(theme.background),
          }}
        />
      )}
    </>
  );
}
