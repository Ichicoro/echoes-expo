import type { CustomRefreshProps } from 'expo-custom-refresh';
import { View } from 'react-native';

/**
 * Browsers have no pull-to-refresh gesture to hook into; the list refreshes
 * through the header action on web instead. This just lays the child out.
 */
export function RefreshContainer({ children, style }: CustomRefreshProps) {
  return <View style={[{ flex: 1 }, style]}>{children}</View>;
}

export type { CustomRefreshProps as RefreshContainerProps } from 'expo-custom-refresh';
