import { useColorScheme } from '@/hooks/use-color-scheme';
import { useSettingsStore } from '@/store/settings';
import { BlurView } from 'expo-blur';
import { NativeStackNavigationOptions } from 'expo-router';
import type { RefObject } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

/**
 * `headerTransparent: true` screens rely on `headerBlurEffect` for a
 * translucent backdrop, but that prop is iOS-only — react-native-screens has
 * no blur equivalent on Android. Instead, on Android we supply a custom
 * `headerBackground` (an `expo-blur` `BlurView`), which is a JS-rendered
 * layer expo-router's header composites behind the native title/buttons, so
 * it works cross-platform.
 *
 * Android's `BlurView` needs an explicit `blurTarget` ref pointing at a
 * `BlurTargetView` ancestor to know what to sample
 * (https://docs.expo.dev/versions/latest/sdk/blur-view/#android-support).
 * That ref must NOT be an ancestor of the `BlurView` itself — headers and
 * screen content are siblings in expo-router's native-stack, so wrap each
 * screen's own root content in a `<BlurTargetView ref={blurTarget}>` and
 * pass the same ref here. (Wrapping something that also contains the
 * `BlurView`, e.g. the whole `<Stack>`, creates a cycle in the native render
 * tree and crashes with a stack overflow.)
 */
export function useHeaderGlobalStyle(blurTarget?: RefObject<View | null>) {
  const systemScheme = useColorScheme();
  const themeMode = useSettingsStore((s) => s.themeMode);
  const scheme =
    themeMode === 'system'
      ? systemScheme === 'unspecified' || !systemScheme
        ? 'light'
        : systemScheme
      : themeMode;

  const shared: NativeStackNavigationOptions = {
    headerTitleStyle: {
      fontFamily: 'Basteleur-Bold',
    },
  };

  if (Platform.OS === 'android') {
    return {
      headerShadowVisible: true,
      headerTransparent: true,
      headerBackground: () => (
        <BlurView
          intensity={50}
          tint={scheme}
          blurMethod="dimezisBlurViewSdk31Plus"
          blurTarget={blurTarget}
          style={StyleSheet.absoluteFill}
        />
      ),
      ...shared,
    };
  }

  return {
    ...shared,
  };
}
