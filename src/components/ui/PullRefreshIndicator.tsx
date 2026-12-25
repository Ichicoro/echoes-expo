import { useTheme } from '@/hooks/use-theme';
import { View } from '@/tw';
import { useEffect } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

function useBounceStyle(dot: SharedValue<number>) {
  return useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(dot.value, [0, 1], [0, -10]) }],
  }));
}

export const BouncingDots = ({ animate, pulse }: { animate: boolean; pulse: boolean }) => {
  const theme = useTheme();
  const dot1 = useSharedValue(0);
  const dot2 = useSharedValue(0);
  const dot3 = useSharedValue(0);
  const scale = useSharedValue(1);

  useEffect(() => {
    if (!animate) {
      dot1.value = withTiming(0, { duration: 150 });
      dot2.value = withTiming(0, { duration: 150 });
      dot3.value = withTiming(0, { duration: 150 });
      return;
    }

    const bounce = () => withRepeat(
      withSequence(withTiming(1, { duration: 200 }), withTiming(0, { duration: 200 })),
      -1,
    );
    dot1.value = bounce();
    dot2.value = withDelay(100, bounce());
    dot3.value = withDelay(200, bounce());
  }, [animate, dot1, dot2, dot3]);

  useEffect(() => {
    if (pulse) {
      scale.value = withSequence(withTiming(1.3, { duration: 100 }), withTiming(1, { duration: 100 }));
    }
  }, [pulse, scale]);

  const dot1Style = useBounceStyle(dot1);
  const dot2Style = useBounceStyle(dot2);
  const dot3Style = useBounceStyle(dot3);
  const rowStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const dotStyle = { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.accent };

  return (
    <Animated.View style={[{ flexDirection: 'row', gap: 8 }, rowStyle]}>
      <Animated.View style={[dotStyle, dot1Style]} />
      <Animated.View style={[dotStyle, dot2Style]} />
      <Animated.View style={[dotStyle, dot3Style]} />
    </Animated.View>
  );
};

export function PullRefreshIndicator({
  progress,
  state,
}: {
  progress: number;
  state: 'idle' | 'pulling' | 'triggered' | 'refreshing';
}) {
  // The indicator box spans the whole screen, but the list is inset by the side safe areas
  // (the iPhone Duo's vertical bar, landscape cutouts); matching them centers the dots on the list.
  const insets = useSafeAreaInsets();

  if (state === 'idle') {
    return null;
  }

  const opacity = state === 'pulling' ? progress : 1;

  return (
    <View className="flex-1 items-center justify-end translate-y-5" style={{ opacity, paddingLeft: insets.left, paddingRight: insets.right }}>
      <BouncingDots animate={state === 'refreshing'} pulse={state === 'triggered'} />
    </View>
  );
}
