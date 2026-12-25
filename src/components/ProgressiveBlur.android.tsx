import { useResolvedThemeMode, useTheme } from '@/hooks/use-theme';
import { withAlpha } from '@/lib/color';
import MaskedView from '@react-native-masked-view/masked-view';
import { BlurTargetView, BlurView } from 'expo-blur';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useState, type RefObject } from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import Animated, { useAnimatedStyle, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BUTTON_NAV_MIN_INSET, useSuppressNavigationBarFade } from './NavigationBarFade';

// How far the bottom blur reaches above the navigation bar inset — about the main FAB's
// height, so rows soften as they pass behind it without the strip swallowing the list.
const BOTTOM_BLUR_HEIGHT = 72;

// Where (0–1 from the strip's outer edge) the bottom mask reaches full strength. Everything
// past it is fully blurred; everything before ramps in along an ease-in-out, so there's no
// visible band where the blur starts.
const BOTTOM_RAMP_END = 0.65;
const RAMP_STEPS = 16;

// Blur radius is intensity / blurReductionFactor (4 by default), so this is a ~15px blur.
const BLUR_INTENSITY = 60;

// The theme background laid over the blur, for legibility of what sits on it and so the
// frosted strip picks up the app's background tint rather than expo-blur's grey. The header
// title is text rather than icon buttons, so the header gets a heavier wash.
const BOTTOM_TINT_ALPHA = 0.3;
const HEADER_TINT_ALPHA = 0.6;

// How long the header frost takes to fade in or out as the content leaves or returns to the top.
const HEADER_FADE_MS = 0;

/**
 * An eased ramp from transparent at the strip's inner edge to opaque at `rampEnd` of the
 * way toward its outer edge, then opaque the rest of the way.
 */
function maskGradient(edge: 'bottom', rampEnd: number) {
  const stops = Array.from({ length: RAMP_STEPS + 1 }, (_, i) => {
    const t = i / RAMP_STEPS;
    const alpha = t * t * (3 - 2 * t);
    return `rgba(0,0,0,${alpha.toFixed(3)}) ${(t * rampEnd * 100).toFixed(1)}%`;
  });
  return `linear-gradient(to ${edge}, ${stops.join(', ')}, rgba(0,0,0,1) 100%)`;
}

const BOTTOM_MASK_GRADIENT = maskGradient('bottom', BOTTOM_RAMP_END);

/**
 * The content the edge blurs sample. Dimezis' BlurView can only blur a view it's told
 * about, and it must sit outside it — so this wraps the scrolling content, and
 * {@link HeaderBlur} / {@link BottomProgressiveBlur} go after it as siblings.
 */
export function BlurTarget({ ref, style, ...props }: ViewProps & { ref: RefObject<View | null> }) {
  const theme = useTheme();
  // Opaque, or the gaps between rows blur to transparent and let the sharp content show through.
  return <BlurTargetView ref={ref} style={[{ flex: 1, backgroundColor: theme.background }, style]} {...props} />;
}

/**
 * A frosted header backing, Telegram-style: a uniform blur filling exactly the header,
 * ending in a hard edge with a hairline under it. The screen sets `headerTransparent` and
 * pads its content by `headerHeight` itself, so rows scroll up under the header. At the top
 * of the scroll there's nothing under the header to frost, so it fades out there.
 */
export function HeaderBlur({
  target,
  headerHeight,
  scrollOffset,
}: {
  target: RefObject<View | null>;
  headerHeight: number;
  scrollOffset: SharedValue<number>;
}) {
  const theme = useTheme();
  const fadeStyle = useAnimatedStyle(() => ({
    opacity: withTiming(scrollOffset.get() > 0 ? 1 : 0, { duration: HEADER_FADE_MS }),
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          left: 0,
          right: 0,
          top: 0,
          height: headerHeight,
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: theme.backgroundSelected,
        },
        fadeStyle,
      ]}
    >
      <EdgeBlurFill target={target} tintAlpha={HEADER_TINT_ALPHA} />
    </Animated.View>
  );
}

/**
 * A blur along the bottom edge that ramps in progressively. It paints its own backing
 * behind the navigation bar, so the global fade is suppressed while it's shown. Only drawn
 * with 3-button navigation, whose buttons need the backing; the gesture pill doesn't, so
 * there the list runs to the bottom edge sharp (and the global fade is off then anyway).
 */
export function BottomProgressiveBlur({ target }: { target: RefObject<View | null> }) {
  const insets = useSafeAreaInsets();
  useSuppressNavigationBarFade();
  if (insets.bottom < BUTTON_NAV_MIN_INSET) return null;
  // A uniform blur, masked by an eased gradient so it goes from nothing to full strength
  // instead of starting at a hard line (after rit3zh/expo-progressive-blur).
  return (
    <MaskedView
      pointerEvents="none"
      style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: insets.bottom + BOTTOM_BLUR_HEIGHT }}
      maskElement={<View style={[StyleSheet.absoluteFill, { experimental_backgroundImage: BOTTOM_MASK_GRADIENT }]} />}
    >
      <EdgeBlurFill target={target} tintAlpha={BOTTOM_TINT_ALPHA} />
    </MaskedView>
  );
}

/** A uniform, theme-tinted blur of `target`, filling its parent. */
function EdgeBlurFill({ target, tintAlpha }: { target: RefObject<View | null>; tintAlpha: number }) {
  const theme = useTheme();
  const mode = useResolvedThemeMode();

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
    <>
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
      <View style={[StyleSheet.absoluteFill, { backgroundColor: withAlpha(theme.background, tintAlpha) }]} />
    </>
  );
}
