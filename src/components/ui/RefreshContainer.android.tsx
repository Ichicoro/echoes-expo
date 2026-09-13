import { useTheme } from '@/hooks/use-theme';
import type { CustomRefreshProps } from 'expo-custom-refresh';
import { isM3RefreshAvailable, M3Refresh } from 'expo-m3-refresh';
import { Children, cloneElement, isValidElement } from 'react';
import type { ReactElement } from 'react';
import { RefreshControl, View } from 'react-native';

/**
 * Android floats its refresh indicator over the list instead of pushing the list
 * down, so the pulled-down custom indicator the other platforms use is dropped
 * here entirely — `renderIndicator` and the `indicatorHeight`/`indicatorBoxHeight`
 * offsets (which exist to clear iOS's transparent header) are all ignored.
 *
 * Preferred path is `expo-m3-refresh`, which floats Material 3 Expressive's
 * morphing `LoadingIndicator`. A dev build compiled before that module existed
 * falls back to RN's `RefreshControl` — the older SwipeRefreshLayout spinner,
 * which behaves the same way, just without the Expressive shapes.
 */
export function RefreshContainer({ refreshing, onRefresh, style, children }: CustomRefreshProps) {
  const theme = useTheme();

  if (isM3RefreshAvailable) {
    return (
      <M3Refresh
        style={[{ flex: 1 }, style]}
        refreshing={refreshing}
        onRefresh={onRefresh}
        indicatorColor={theme.accent}
        containerColor={theme.backgroundElement}
      >
        {children}
      </M3Refresh>
    );
  }

  const control = (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={onRefresh}
      colors={[theme.accent]}
      progressBackgroundColor={theme.backgroundElement}
    />
  );

  const child = Children.only(children);

  if (!isValidElement(child)) {
    return <View style={[{ flex: 1 }, style]}>{children}</View>;
  }

  return (
    <View style={[{ flex: 1 }, style]}>
      {cloneElement(child as ReactElement<{ refreshControl?: React.ReactNode }>, {
        refreshControl: control,
      })}
    </View>
  );
}

export type { CustomRefreshProps as RefreshContainerProps } from 'expo-custom-refresh';
