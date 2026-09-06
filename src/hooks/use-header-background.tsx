import { NativeStackNavigationOptions } from 'expo-router';
import { Platform } from 'react-native';
import { useTheme } from './use-theme';

/**
 * Screens/layouts set `headerTransparent: true` for iOS's blur-effect header.
 * There's no Android or web equivalent, so this forces it back off there — otherwise
 * the header renders with no backing at all and overlaps content.
 */
export function useHeaderGlobalStyle(): NativeStackNavigationOptions {
  const theme = useTheme();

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
      headerStyle: { backgroundColor: theme.background },
      headerShadowVisible: false,
    } : null),
  };
}
