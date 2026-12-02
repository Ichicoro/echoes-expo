import { BlurTarget, HeaderBlur } from '@/components/ProgressiveBlur';
import { NativeStackNavigationOptions } from 'expo-router';
import { useHeaderHeight } from 'expo-router/build/react-navigation';
import { useMemo, useRef, type Component, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type ScrollView } from 'react-native';
import Animated, {
  useAnimatedRef,
  useAnimatedStyle,
  useScrollOffset,
  type AnimatedRef,
  type SharedValue,
} from 'react-native-reanimated';
import { useTheme } from './use-theme';

/**
 * Screens/layouts set `headerTransparent: true` for iOS's blur-effect header.
 * There's no Android or web equivalent, so this forces it back off there — otherwise
 * the header renders with no backing at all and overlaps content.
 *
 * The header's background color isn't set here: the resting color comes from the layouts'
 * `headerBackgroundOptions`, and screens that scroll replace it with `useScrollAwareHeader`.
 */
export function useHeaderGlobalStyle(): NativeStackNavigationOptions {
  return {
    headerTitleStyle: {
      fontFamily: 'Basteleur-Bold',
    },
    // unstable_nativeProps: {
    //   "scrollEdgeEffects": Platform.OS === "ios" ? {
    //     top: "soft",
    //     bottom: "soft",
    //     left: "automatic",
    //     right: "automatic"
    //   } : undefined,
    // },
    headerBackButtonMenuEnabled: false,
    headerBackButtonDisplayMode: 'minimal',
    ...(Platform.OS !== 'ios' ? {
      headerTransparent: false,
      headerShadowVisible: false,
    } : null),
  };
}

/** The header's resting background, for a Stack's `screenOptions`. */
export function headerBackgroundOptions(theme: { background: string }): NativeStackNavigationOptions {
  return Platform.OS !== 'ios' ? { headerStyle: { backgroundColor: theme.background } } : {};
}

/**
 * The header's behavior as the screen's content scrolls under it. iOS has its own glass
 * header and gets nothing. Android makes the header transparent and frosts the content
 * behind it, Telegram-style — wrap the scroll view in {@link FrostedHeaderFrame} and add
 * `contentInsetTop` to its top padding, since nothing else pushes the content below the
 * header there. Web lifts the header to `backgroundElement` once the content scrolls, like
 * Material's top app bar.
 *
 * Spread `headerOptions` into the screen's `Stack.Screen` options (after `useHeaderGlobalStyle`)
 * and pass `scrollRef` as the scroll view's `ref` (typed through `T` for anything but a ScrollView).
 * On Android, hand `scrollOffset` to {@link FrostedHeaderFrame} so the frost only shows once
 * the content has scrolled off the top.
 *
 * The lift goes through no JS per frame: with a `headerBackground`, the native stack draws its
 * header transparent over a view it lays out at the header's height, and that view's color is
 * driven on the UI thread by the scroll offset Reanimated reads off the ref. Both halves
 * matter: pushing the color through `headerStyle` costs a navigator re-render and a native
 * header update, and even a JS `onScroll` writing a shared value lagged ~100ms behind the
 * content, since the JS thread is busy with the list's own scroll work at exactly that moment.
 */
export function useScrollAwareHeader<T extends Component = ScrollView>(): {
  headerOptions: NativeStackNavigationOptions;
  scrollRef: AnimatedRef<T>;
  scrollOffset: SharedValue<number>;
  contentInsetTop: number;
} {
  const scrollRef = useAnimatedRef<T>();
  const offset = useScrollOffset(scrollRef);
  const headerHeight = useHeaderHeight();

  const headerOptions = useMemo<NativeStackNavigationOptions>(() => {
    if (Platform.OS === 'ios') return {};
    if (Platform.OS === 'android') {
      // The frost is drawn by FrostedHeaderFrame, underneath the header.
      return { headerTransparent: true, headerStyle: { backgroundColor: 'transparent' } };
    }
    return {
      // Anything opaque here would be painted over the backdrop.
      headerStyle: { backgroundColor: 'transparent' },
      headerBackground: () => <HeaderBackdrop offset={offset} />,
    };
  }, [offset]);

  return { headerOptions, scrollRef, scrollOffset: offset, contentInsetTop: Platform.OS === 'android' ? headerHeight : 0 };
}

/**
 * Frosts whatever scrolls under the transparent Android header, once `scrollOffset` (from
 * {@link useScrollAwareHeader}) leaves the top. Wraps the screen's scroll view (the blur can
 * only sample a view it sits outside of); elsewhere it's a pass-through.
 */
export function FrostedHeaderFrame({
  children,
  scrollOffset,
}: {
  children: ReactNode;
  scrollOffset: SharedValue<number>;
}) {
  const blurTargetRef = useRef<View>(null);
  const headerHeight = useHeaderHeight();
  if (Platform.OS !== 'android') return children;
  return (
    <View style={{ flex: 1 }}>
      <BlurTarget ref={blurTargetRef}>{children}</BlurTarget>
      <HeaderBlur target={blurTargetRef} headerHeight={headerHeight} scrollOffset={scrollOffset} />
    </View>
  );
}

function HeaderBackdrop({ offset }: { offset: SharedValue<number> }) {
  const theme = useTheme();
  const { background, backgroundElement, backgroundSelected } = theme;
  const style = useAnimatedStyle(
    () => ({
      backgroundColor: offset.get() > 0 ? backgroundElement : background,
      // A hairline under the lifted header, so it still separates from cards of the same color.
      borderBottomColor: offset.get() > 0 ? backgroundSelected : 'transparent',
    }),
    [background, backgroundElement, backgroundSelected]
  );
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, { borderBottomWidth: StyleSheet.hairlineWidth }, style]}
    />
  );
}
