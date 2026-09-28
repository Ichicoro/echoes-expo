import { useResolvedThemeMode, useTheme } from '@/hooks/use-theme';
import { withAlpha } from '@/lib/color';
import MaskedView from '@react-native-masked-view/masked-view';
import { BlurTargetView, BlurView } from 'expo-blur';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useState, type RefObject } from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSuppressNavigationBarFade } from './NavigationBarFade';

// How far the blur reaches above the navigation bar inset — about the FAB stack's height,
// so rows are already soft by the time they pass behind the buttons.
const BLUR_HEIGHT = 120;

// Where (0–1 down the view) the mask reaches full strength. Everything below is fully
// blurred; everything above ramps in along an ease-in-out, so there's no visible band
// where the blur starts.
const RAMP_END = 0.65;
const RAMP_STEPS = 16;

// Blur radius is intensity / blurReductionFactor (4 by default), so this is a ~15px blur.
const BLUR_INTENSITY = 60;

// The theme background laid over the blur, for legibility of the nav bar buttons and so
// the frosted strip picks up the app's background tint rather than expo-blur's grey.
const TINT_ALPHA = 0.45;

function maskGradient() {
  const stops = Array.from({ length: RAMP_STEPS + 1 }, (_, i) => {
    const t = i / RAMP_STEPS;
    const alpha = t * t * (3 - 2 * t);
    return `rgba(0,0,0,${alpha.toFixed(3)}) ${Math.round(t * RAMP_END * 100)}%`;
  });
  return `linear-gradient(to bottom, ${stops.join(', ')}, rgba(0,0,0,1) 100%)`;
}

const MASK_GRADIENT = maskGradient();

/**
 * The content the bottom blur samples. Dimezis' BlurView can only blur a view it's told
 * about, and it must sit outside it — so this wraps the scrolling content, and
 * {@link BottomProgressiveBlur} goes after it as a sibling.
 */
export function BlurTarget({ ref, style, ...props }: ViewProps & { ref: RefObject<View | null> }) {
  const theme = useTheme();
  // Opaque, or the gaps between rows blur to transparent and let the sharp content show through.
  return <BlurTargetView ref={ref} style={[{ flex: 1, backgroundColor: theme.background }, style]} {...props} />;
}

/**
 * A blur along the bottom edge that ramps in progressively (after
 * rit3zh/expo-progressive-blur): a uniform blur, masked by an eased gradient so it goes
 * from nothing to full strength instead of starting at a hard edge. It paints its own
 * backing behind the navigation bar, so the global fade is suppressed while it's shown.
 */
export function BottomProgressiveBlur({ target }: { target: RefObject<View | null> }) {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const mode = useResolvedThemeMode();
  useSuppressNavigationBarFade();

  // Near the edges the blur samples past its target, and Dimezis fills that with the window's
  // background — app.json's light grey, which hazes the strip in dark mode. So the window is
  // set to the theme first, and the blur only mounts once that's landed: it grabs the
  // background once at setup, which is also why it's keyed to remount on a theme change.
  const [windowBackground, setWindowBackground] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    SystemUI.setBackgroundColorAsync(theme.background).then(() => {
      if (!cancelled) setWindowBackground(theme.background);
    });
    return () => {
      cancelled = true;
    };
  }, [theme.background]);

  return (
    <MaskedView
      pointerEvents="none"
      style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: insets.bottom + BLUR_HEIGHT }}
      maskElement={<View style={[StyleSheet.absoluteFill, { experimental_backgroundImage: MASK_GRADIENT }]} />}
    >
      {windowBackground === theme.background && (
        <BlurView
          key={windowBackground}
          blurTarget={target}
          blurMethod="dimezisBlurViewSdk31Plus"
          intensity={BLUR_INTENSITY}
          tint={mode === 'dark' ? 'dark' : 'light'}
          style={StyleSheet.absoluteFill}
        />
      )}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(theme.background, TINT_ALPHA) }]} />
    </MaskedView>
  );
}
