import type { RefObject } from 'react';
import { View, type ViewProps } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';

// Only Android draws the edge blurs: iOS has its own glass header, bottom bar and scroll
// edge effect, and web has neither the native blur nor a navigation bar to back.

export function BlurTarget({ ref, style, ...props }: ViewProps & { ref: RefObject<View | null> }) {
  return <View ref={ref} style={[{ flex: 1 }, style]} {...props} />;
}

export function HeaderBlur(_props: {
  target: RefObject<View | null>;
  headerHeight: number;
  scrollOffset: SharedValue<number>;
}) {
  return null;
}

export function BottomProgressiveBlur(_props: { target: RefObject<View | null> }) {
  return null;
}
