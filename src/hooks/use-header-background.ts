import { useTheme } from '@/hooks/use-theme';
import { NativeStackNavigationOptions } from 'expo-router';
import { Platform } from 'react-native';

/**
 * `headerTransparent: true` screens rely on `headerBlurEffect` for a
 * translucent backdrop, but that prop is iOS-only — react-native-screens has
 * no blur equivalent on Android, so a transparent header there renders as
 * fully invisible (just floating title text over the content). Spread this
 * into `headerStyle` on every `headerTransparent` screen to give Android a
 * solid backdrop instead. Change the color here to change it everywhere.
 */
export function useHeaderGlobalStyle() {
  const theme = useTheme();
  const shared: NativeStackNavigationOptions = {
    headerTitleStyle: {
      fontFamily: "Basteleur-Bold",
    }
  }
  return Platform.OS === 'android' ? { backgroundColor: theme.background, ...shared } : {
...shared,
  };
}
