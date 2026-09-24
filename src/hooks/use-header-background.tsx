import { NativeStackNavigationOptions } from 'expo-router';
import { useMemo, type Component } from 'react';
import { Platform, StyleSheet, type ScrollView } from 'react-native';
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
 * Lifts the header to `backgroundElement` once the screen's content scrolls under it, like
 * Material's top app bar. iOS has its own glass header and gets nothing.
 *
 * Spread `headerOptions` into the screen's `Stack.Screen` options (after `useHeaderGlobalStyle`)
 * and pass `scrollRef` as the scroll view's `ref` (typed through `T` for anything but a ScrollView).
 *
 * Nothing here goes through JS per frame: with a `headerBackground`, the native stack draws its
 * header transparent over a view it lays out at the header's height, and that view's color is
 * driven on the UI thread by the scroll offset Reanimated reads off the ref. Both halves
 * matter: pushing the color through `headerStyle` costs a navigator re-render and a native
 * header update, and even a JS `onScroll` writing a shared value lagged ~100ms behind the
 * content, since the JS thread is busy with the list's own scroll work at exactly that moment.
 */
export function useScrollAwareHeader<T extends Component = ScrollView>(): {
  headerOptions: NativeStackNavigationOptions;
  scrollRef: AnimatedRef<T>;
} {
  const scrollRef = useAnimatedRef<T>();
  const offset = useScrollOffset(scrollRef);

  const headerOptions = useMemo<NativeStackNavigationOptions>(
    () =>
      Platform.OS === 'ios'
        ? {}
        : {
          // Anything opaque here would be painted over the backdrop.
          headerStyle: { backgroundColor: 'transparent' },
          headerBackground: () => <HeaderBackdrop offset={offset} />,
        },
    [offset]
  );

  return { headerOptions, scrollRef };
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
