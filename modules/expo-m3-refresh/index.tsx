import { requireNativeView } from 'expo';
import type { ReactNode } from 'react';
import type { ColorValue, StyleProp, ViewStyle } from 'react-native';

export interface M3RefreshProps {
  /** Whether a refresh is in flight. Holds the indicator on screen while true. */
  refreshing: boolean;
  /** Called once per pull, when the drag passes the trigger threshold. */
  onRefresh: () => void;
  /** How far (in dp) the user must pull before a refresh triggers. */
  triggerThreshold?: number;
  /** How far (in dp) below the top edge the indicator sits. */
  indicatorOffset?: number;
  /** Color of the spinner itself. Defaults to the Material 3 theme's primary. */
  indicatorColor?: ColorValue;
  /** Color of the circle behind it. Defaults to surfaceContainerHigh. */
  containerColor?: ColorValue;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

type NativeProps = Omit<M3RefreshProps, 'onRefresh'> & {
  onShouldRefresh: () => void;
};

/**
 * Whether the running build has this module compiled in — false on a dev build
 * made before it existed, where rendering {@link M3Refresh} would fail.
 */
export const isM3RefreshAvailable =
  (globalThis as { expo?: { modules?: Record<string, unknown> } }).expo?.modules?.ExpoM3Refresh !=
  null;

const NativeView = requireNativeView<NativeProps>('ExpoM3Refresh');

/**
 * Pull-to-refresh wrapper whose indicator is Material 3 Expressive's
 * `LoadingIndicator`, floated over content that never moves. Android only.
 *
 * The child should be the scrollable — the pull is read from its overscroll.
 */
export function M3Refresh({ onRefresh, children, ...props }: M3RefreshProps) {
  return (
    <NativeView {...props} onShouldRefresh={onRefresh}>
      {children}
    </NativeView>
  );
}
