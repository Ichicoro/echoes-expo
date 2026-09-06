import { useCallback, useEffect, useMemo, useRef } from 'react';
import Feather from '@expo/vector-icons/Feather';
import { StyleSheet } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { haptics } from '@/lib/haptics';
import { Pressable, Text, View } from '@/tw';

import type { ToastEntry, ToastType } from './ToastProvider';

const ENTER_OFFSET = 200; // entrance travel, clears the anchored screen edge
const HIDDEN_SCALE = 0.7;
const AUTO_DISMISS_MS = 3000;
const FADE_IN_MS = 200;
const EXIT_MS = 160;
const EXIT_DROP = 40; // front-toast slide toward its edge on close/timeout
const SWIPE_EXIT_DROP = 80; // extra travel a swipe keeps after release
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
const DISMISS_DISTANCE = 56; // drag distance that commits a dismiss
const DISMISS_VELOCITY = 800; // flick velocity that commits a dismiss

const STACK_PEEK = 14; // each toast behind peeks out this much, from the front toast's far edge
const STACK_SCALE_STEP = 0.05; // and shrinks this much per step
const MAX_VISIBLE = 3; // deeper entries fade out

/**
 * Palette, keyed by toast type. `info` shares the black surface with `success` — the app only
 * ever uses it for neutral progress notes ("Uploading…"), which read as ordinary, not alarming.
 * Black is #121212 rather than #000 so the 1px light border still separates it from the dark
 * theme's near-black page (#0d0d0d) instead of dissolving into it.
 */
const PALETTE: Record<ToastType, { bg: string; border: string; fg: string }> = {
  info: { bg: '#121212', border: 'rgba(255,255,255,0.14)', fg: '#FFFFFF' },
  success: { bg: '#121212', border: 'rgba(255,255,255,0.14)', fg: '#FFFFFF' },
  error: { bg: '#DC2626', border: 'rgba(255,255,255,0.18)', fg: '#FFFFFF' },
  warning: { bg: '#FACC15', border: 'rgba(0,0,0,0.15)', fg: '#111111' },
};

const ICONS: Record<ToastType, React.ComponentProps<typeof Feather>['name']> = {
  info: 'info',
  success: 'check-circle',
  error: 'alert-circle',
  warning: 'alert-triangle',
};

/**
 * Offset that lines this toast's far edge up STACK_PEEK per slot beyond the front toast's far
 * edge. Every toast is anchored to the same screen edge and scales about its own centre, so the
 * offset depends on both heights. Written for a bottom stack; a top stack is the mirror image,
 * so callers multiply the result by `dir`.
 */
function stackOffset(index: number, height: number, frontHeight: number) {
  return -frontHeight + (height * (1 + (1 - index * STACK_SCALE_STEP))) / 2 - index * STACK_PEEK;
}

/** Drags away from the edge resist toward a ~40px asymptote rather than clamping dead. */
function rubberBand(distance: number) {
  'worklet';
  return (40 * distance) / (distance + 120);
}

export function Toast({
  toast,
  index,
  height,
  frontHeight,
  edgeOffset,
  onHeightChange,
  onDismissStart,
  onDismissed,
}: {
  toast: ToastEntry;
  index: number;
  height: number | undefined;
  frontHeight: number | undefined;
  /** Distance from the anchored screen edge, already safe-area adjusted by the provider. */
  edgeOffset: number;
  onHeightChange: (id: number, height: number) => void;
  onDismissStart: (id: number) => void;
  onDismissed: (id: number) => void;
}) {
  const reduced = useReducedMotion();
  // +1 for a bottom toast (toward the edge is down), -1 for a top toast. Every vertical motion
  // is multiplied by it, so one sign mirrors the whole animation — there is no second code path.
  const dir = toast.position === 'top' ? -1 : 1;
  const palette = PALETTE[toast.type];

  const progress = useSharedValue(0); // 0 = past the edge, 1 = resting
  const opacity = useSharedValue(0);
  const dragY = useSharedValue(0);
  const stackY = useSharedValue(0); // new toasts always enter at the front
  const stackScale = useSharedValue(1 - index * STACK_SCALE_STEP);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const exitingRef = useRef(false);
  // The auto-dismiss timeout closes over the render that scheduled it, so the live stack
  // position is read through a ref: only a toast still at the front gets the exit slide.
  const indexRef = useRef(index);
  // eslint-disable-next-line react-hooks/refs
  indexRef.current = index;

  const clearTimer = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  const finishDismiss = useCallback(() => onDismissed(toast.id), [onDismissed, toast.id]);

  const dismiss = useCallback(
    (kind: 'timeout' | 'close' | 'swipe') => {
      if (exitingRef.current) return; // timeout, close and swipe can race; first call wins
      exitingRef.current = true;
      clearTimer();
      onDismissStart(toast.id); // promote the toasts behind right away, before the fade ends

      opacity.set(
        withTiming(0, { duration: EXIT_MS }, (finished) => {
          if (finished) scheduleOnRN(finishDismiss);
        })
      );
      if (reduced) return;
      if (kind === 'swipe') {
        dragY.set(withTiming(dragY.get() + dir * SWIPE_EXIT_DROP, { duration: EXIT_MS, easing: EASE_OUT }));
      } else if (indexRef.current === 0) {
        dragY.set(withTiming(dir * EXIT_DROP, { duration: EXIT_MS, easing: EASE_OUT }));
      }
      // a toast expiring behind the front just fades where it sits
    },
    [clearTimer, dir, dragY, finishDismiss, onDismissStart, opacity, reduced, toast.id]
  );

  const restartTimer = useCallback(() => {
    if (exitingRef.current) return;
    clearTimer();
    timerRef.current = setTimeout(() => dismiss('timeout'), AUTO_DISMISS_MS);
  }, [clearTimer, dismiss]);

  const commitSwipeDismiss = useCallback(() => {
    haptics.light();
    dismiss('swipe');
  }, [dismiss]);

  // Mount once: spring in, fade in, and arm the auto-dismiss timer. Intentionally empty deps —
  // the entrance is a one-shot, and re-running it when `restartTimer` re-identifies would
  // re-animate a resting toast and re-arm its 3s clock on every stack shift.
  useEffect(() => {
    progress.set(reduced ? 1 : withSpring(1));
    opacity.set(withTiming(1, { duration: FADE_IN_MS }));
    restartTimer();
    return clearTimer;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Follow the stack when the index or either measured height shifts.
  useEffect(() => {
    if (exitingRef.current) return;
    const scale = 1 - index * STACK_SCALE_STEP;
    stackScale.set(reduced ? scale : withSpring(scale));
    if (height !== undefined && frontHeight !== undefined) {
      const y = dir * stackOffset(index, height, frontHeight);
      stackY.set(reduced ? y : withSpring(y));
    }
    if (index >= MAX_VISIBLE) {
      opacity.set(withTiming(0, { duration: FADE_IN_MS }));
    }
  }, [dir, frontHeight, height, index, opacity, reduced, stackScale, stackY]);

  // The gesture builder necessarily runs during render, and its handlers reach the timer through
  // `exitingRef`/`timerRef` — refs are the only thing that can survive the gesture's lifetime
  // here. react-hooks/refs can't tell "captured by a callback the UI thread invokes later" from
  // "read during render", so the rule is scoped off across the builder only.
  /* eslint-disable react-hooks/refs */
  const pan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(index === 0) // only the front toast is ever under the finger
        .onBegin(() => {
          scheduleOnRN(clearTimer); // a held toast shouldn't vanish
        })
        .onUpdate((e) => {
          const toward = e.translationY * dir;
          dragY.set(dir * (toward >= 0 ? toward : -rubberBand(-toward)));
        })
        .onEnd((e) => {
          if (e.translationY * dir > DISMISS_DISTANCE || e.velocityY * dir > DISMISS_VELOCITY) {
            scheduleOnRN(commitSwipeDismiss);
          } else {
            dragY.set(withSpring(0));
            scheduleOnRN(restartTimer);
          }
        })
        .onFinalize((_e, success) => {
          if (!success) scheduleOnRN(restartTimer); // a failed gesture must not leak a stopped timer
        }),
    [clearTimer, commitSwipeDismiss, dir, dragY, index, restartTimer]
  );
  /* eslint-enable react-hooks/refs */

  const animatedStyle = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: opacity.get(),
      transform: [
        { translateY: (1 - p) * ENTER_OFFSET * dir + stackY.get() + dragY.get() },
        { scale: (HIDDEN_SCALE + (1 - HIDDEN_SCALE) * p) * stackScale.get() },
      ],
    };
  });

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        onLayout={(e) => onHeightChange(toast.id, e.nativeEvent.layout.height)}
        style={[
          styles.container,
          { backgroundColor: palette.bg, borderColor: palette.border },
          toast.position === 'top' ? { top: edgeOffset } : { bottom: edgeOffset },
          animatedStyle,
        ]}
      >
        <View style={styles.row}>
          <Feather name={ICONS[toast.type]} size={18} color={palette.fg} />
          <Text numberOfLines={3} style={[styles.message, { color: palette.fg }]}>
            {toast.message}
          </Text>
          {toast.actionText ? (
            <Pressable
              hitSlop={8}
              onPress={() => {
                toast.onActionPress?.();
                dismiss('close');
              }}
            >
              <Text style={[styles.action, { color: palette.fg }]}>{toast.actionText.toUpperCase()}</Text>
            </Pressable>
          ) : null}
          <Pressable hitSlop={8} onPress={() => dismiss('close')}>
            <Feather name="x" size={18} color={palette.fg} />
          </Pressable>
        </View>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 16,
    right: 16,
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: 1,
    zIndex: 100,
    boxShadow: '0px 4px 12px rgba(0, 0, 0, 0.25)',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  message: { flex: 1, fontSize: 14, fontWeight: '500' },
  action: { fontSize: 12, fontWeight: '700', letterSpacing: 0.5 },
});
