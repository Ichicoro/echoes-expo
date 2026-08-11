import { useRealtimeStore, type RealtimeStatus } from '@/store/realtime';
import { Text, View } from '@/tw';
// Not reanimated's own Animated.View: that one isn't wrapped by react-native-css,
// so className is ignored and the dot renders at zero size.
import { Animated } from '@/tw/animated';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

const DOT_COLOR: Record<RealtimeStatus, string> = {
  connected: 'bg-green-600',
  connecting: 'bg-amber-600',
  offline: 'bg-red-600',
};

// Breath speed per non-connected state. Both pulse, so the dot never looks
// switched off, but the slower beat distinguishes "given up" from "retrying"
// without needing a third colour.
const BREATH_MS: Record<'connecting' | 'offline', number> = {
  connecting: 700,
  offline: 1100,
};

const LABEL_KEY: Record<RealtimeStatus, string> = {
  connected: 'realtime.live',
  connecting: 'realtime.connecting',
  offline: 'realtime.offline',
};

/**
 * Diagnostics only. Realtime is an optimisation - the app refetches on mount
 * and on pull-to-refresh regardless - so this reports the socket's state
 * without anything in the UI depending on it.
 */
export function ConnectionIndicator() {
  const { t } = useTranslation('settings');
  const status = useRealtimeStore((s) => s.status);
  const halo = useSharedValue(0);
  const core = useSharedValue(1);

  useEffect(() => {
    if (status === 'connected') {
      core.value = withTiming(1, { duration: 150 });
      // Restart from 0 so the ring always expands outward from the dot rather
      // than resuming mid-flight from a previous state.
      halo.value = 0;
      halo.value = withRepeat(withTiming(1, { duration: 2000 }), -1, false);
      return;
    }
    // A breath rather than the outward ping: neither retrying nor being
    // disconnected should look like the steady heartbeat of a live connection.
    halo.value = 0;
    const duration = BREATH_MS[status];
    core.value = withRepeat(
      withSequence(
        withTiming(0.3, { duration }),
        withTiming(1, { duration }),
      ),
      -1,
      false,
    );
  }, [status, halo, core]);

  const haloStyle = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(halo.value, [0, 1], [1, 2.8]) }],
    // Fades in fast then trails off, so the ring reads as emitted by the dot.
    opacity: interpolate(halo.value, [0, 0.12, 1], [0, 0.4, 0]),
  }));

  const coreStyle = useAnimatedStyle(() => ({ opacity: core.value }));

  return (
    <View className="flex-row items-center gap-2.5">
      <View className="h-2.5 w-2.5 items-center justify-center">
        {status === 'connected' && (
          <Animated.View
            pointerEvents="none"
            style={haloStyle}
            className={`absolute h-2.5 w-2.5 rounded-full ${DOT_COLOR[status]}`}
          />
        )}
        <Animated.View
          style={coreStyle}
          className={`h-2.5 w-2.5 rounded-full ${DOT_COLOR[status]}`}
        />
      </View>
      <Text className="text-foreground-secondary">{t(LABEL_KEY[status])}</Text>
    </View>
  );
}
