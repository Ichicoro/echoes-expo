import { useResolvedThemeMode, useTheme } from '@/hooks/use-theme';
import { withAlpha } from '@/lib/color';
import { NavigationBar } from 'expo-navigation-bar';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// How far the fade reaches above the navigation bar, so content eases into it
// rather than meeting a hard edge where the bar starts.
const FADE_OVERHANG = 16;

// Android doesn't expose the navigation mode to JS, but the inset gives it away:
// the 3-button bar is 48dp tall, the gesture handle's strip 24dp at most (0 when
// hidden). Only the buttons need a fade behind them; the gesture pill stays bare.
const BUTTON_NAV_MIN_INSET = 40;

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

  return (
    <>
      {/* The style names the button color, like StatusBar's — despite the typings
          describing it as the bar's: native maps 'dark' to a light background. */}
      <NavigationBar style={mode === 'dark' ? 'light' : 'dark'} />
      {insets.bottom >= BUTTON_NAV_MIN_INSET && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: insets.bottom + FADE_OVERHANG,
            // Stops fade the same color's alpha, not toward `transparent`, which
            // would interpolate through black and grey the fade out.
            experimental_backgroundImage: `linear-gradient(to bottom, ${withAlpha(theme.background, 0)}, ${withAlpha(theme.background, 0.75)} ${FADE_OVERHANG}px, ${withAlpha(theme.background, 0.9)})`,
          }}
        />
      )}
    </>
  );
}
