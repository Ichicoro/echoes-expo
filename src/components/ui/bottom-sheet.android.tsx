// Reanimated shared values are mutated directly by design throughout this file
// (in effects, gesture callbacks, and animation completion callbacks) — React
// Compiler's purity/mutation analysis doesn't model that and misflags it, so
// this file opts out. Documented Reanimated/React Compiler caveat:
// https://docs.swmansion.com/react-native-reanimated
'use no memo';

import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { useSheetPortal } from '@/hooks/use-sheet-host';
import type { ComponentType, ReactNode } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { BackHandler, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

const OPEN_DURATION = 280;
const CLOSE_DURATION = 220;
const SNAP_BACK_DURATION = 150;
const DISMISS_DISTANCE_RATIO = 0.3;
const DISMISS_VELOCITY = 800;

export function BottomSheetView({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={style}>{children}</View>;
}

interface BottomSheetProps {
  index: number;
  onClose?: () => void;
  enablePanDownToClose?: boolean;
  backgroundStyle?: StyleProp<ViewStyle>;
  handleComponent?: ComponentType | null;
  children: ReactNode;
}

// @gorhom/bottom-sheet silently fails to animate open on this app's Reanimated 4 /
// RN 0.86 combo (present() runs, ref is valid, no errors, nothing ever appears —
// matches unresolved upstream reports). react-native-gesture-handler + Reanimated
// are proven to work fine elsewhere in this app (the expense-row swipe actions),
// so this hand-rolls the sheet from those same primitives instead of trusting
// gorhom's internals.
//
// This renders via useSheetPortal (a plain Context-registered overlay, see
// use-sheet-host.tsx) to the root `<SheetHostProvider>` in _layout.tsx, rather
// than using RN's own `<Modal>` or @gorhom/portal. A real `<Modal>` (a
// separate native Dialog/Window) rendered from *inside* a react-navigation
// native-stack screen gets hidden behind that screen's own Fragment on
// Android — a known react-native-screens quirk (confirmed here: sheets
// worked from the root-level `presentation: 'modal'` screens like
// add-expense, but not from regular pushed screens like board-settings).
// @gorhom/portal was tried next and registered content correctly but never
// actually painted it, while Toast's plain-View overlay (no portal library)
// worked fine in the exact same spots — so this replicates Toast's approach
// directly instead of trusting a third-party portal implementation.
export default function BottomSheet({
  index,
  onClose,
  enablePanDownToClose = false,
  backgroundStyle,
  children,
}: BottomSheetProps) {
  // Reanimated shared values are mutated directly by design (in effects, gesture
  // callbacks, and animation completion callbacks below) — React Compiler's
  // purity/mutation analysis doesn't model that and misflags it, so this
  // component opts out. See https://docs.swmansion.com/react-native-reanimated
  // for the documented React Compiler caveat with shared values.
  'use no memo';

  const { height: windowHeight } = useWindowDimensions();
  const isOpen = index >= 0;
  const [mounted, setMounted] = useState(isOpen);
  const translateY = useSharedValue(windowHeight);
  const backdropOpacity = useSharedValue(0);
  // The close animation's completion callback below crosses from the UI thread
  // back to JS via runOnJS, which isn't guaranteed to flush immediately — if the
  // JS thread is busy (e.g. right after a cold start, mid Fast Refresh), it can
  // sit queued long enough that the sheet gets reopened before it finally runs.
  // Without this guard it then force-closes the sheet it just opened. A ref
  // (read at the moment the callback actually fires) avoids trusting a stale
  // closure over `isOpen`.
  const isOpenRef = useRef(isOpen);
  // Writing the ref during render is the point: the value has to be current at
  // the moment the queued callback fires, which an effect-deferred write can't
  // guarantee. See the comment above for the reopen bug this prevents.
  // eslint-disable-next-line react-hooks/refs
  isOpenRef.current = isOpen;
  const setMountedIfStillClosed = useCallback(() => {
    if (!isOpenRef.current) setMounted(false);
  }, []);
  // Call sites disable KeyboardAvoidingView on Android (behavior={undefined}),
  // relying on the Activity's windowSoftInputMode="adjustResize" to reflow
  // in-place content automatically. That doesn't reach an absolutely-positioned
  // view portaled to the root, so this sheet has to track the keyboard itself —
  // via one shared useAnimatedKeyboard() instance (see KeyboardHeightProvider),
  // not a per-sheet one.
  const keyboardHeight = useKeyboardHeight();

  // Mounting and kicking off the animation both live in this one effect, rather
  // than mounting synchronously during render (an earlier version of this file
  // did that, mirroring a visible/prevVisible pattern used elsewhere in these
  // sheets) — that "set state during render" approach turned out to interact
  // badly with something in this app's Reanimated/React Compiler setup: right
  // after a sheet opened and registered, it would spontaneously get a second,
  // untraceable render with `mounted` flipped back to false — no call site in
  // this file was ever responsible for it. A plain effect-driven mount doesn't
  // exhibit that; the one-frame delay before the sheet appears is not visible.
  useEffect(() => {
    if (isOpen) {
      // Intentional: mounting from the effect is what fixed the spurious-unmount
      // bug described above. The rule's suggested alternative (mount during
      // render) is the exact pattern this replaced.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMounted(true);
      translateY.value = withTiming(0, { duration: OPEN_DURATION, easing: Easing.out(Easing.cubic) });
      backdropOpacity.value = withTiming(1, { duration: OPEN_DURATION });
    } else {
      translateY.value = withTiming(windowHeight, { duration: CLOSE_DURATION, easing: Easing.in(Easing.cubic) });
      backdropOpacity.value = withTiming(0, { duration: CLOSE_DURATION });
      // Flip `mounted` off a plain JS-thread timer rather than via the
      // withTiming completion callback's runOnJS(). That callback crosses
      // from the UI thread back to JS through Worklets' scheduleOnRN, which
      // has a known use-after-free crash (jsi.h assertion "isObject()"
      // failed, https://github.com/software-mansion/react-native-reanimated/issues/9776)
      // when the queued JS function reference gets released before the
      // delayed task runs — reliably reproduced here on every sheet close.
      const timer = setTimeout(setMountedIfStillClosed, CLOSE_DURATION);
      return () => clearTimeout(timer);
    }
    // windowHeight is read for its current value on each transition, not tracked as a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const requestClose = useCallback(() => {
    if (enablePanDownToClose) onClose?.();
  }, [enablePanDownToClose, onClose]);

  useEffect(() => {
    if (!mounted) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      requestClose();
      return true;
    });
    return () => subscription.remove();
  }, [mounted, requestClose]);

  // Both handlers below write `translateY` on the UI thread, which is how
  // Reanimated shared values are meant to be driven — see the file header for
  // why the React Compiler mutation rules can't model that.
  const panGesture = Gesture.Pan()
    .enabled(enablePanDownToClose)
    .onUpdate((e) => {
      // eslint-disable-next-line react-hooks/immutability
      if (e.translationY > 0) translateY.value = e.translationY;
    })
    .onEnd((e) => {
      const shouldClose =
        e.translationY > windowHeight * DISMISS_DISTANCE_RATIO || e.velocityY > DISMISS_VELOCITY;
      if (shouldClose) {
        if (onClose) runOnJS(onClose)();
      } else {
        // eslint-disable-next-line react-hooks/immutability
        translateY.value = withTiming(0, { duration: SNAP_BACK_DURATION });
      }
    });

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value - keyboardHeight.value }],
  }));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  const content = mounted ? (
    <View style={styles.root} pointerEvents="box-none">
      <Pressable style={StyleSheet.absoluteFill} onPress={requestClose}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]} />
      </Pressable>
      <Animated.View style={[styles.sheet, backgroundStyle, sheetStyle]}>
        <GestureDetector gesture={panGesture}>
          <View style={styles.grabberArea} />
        </GestureDetector>
        <View style={styles.content}>{children}</View>
      </Animated.View>
    </View>
  ) : null;

  useSheetPortal(content);

  return null;
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 9999,
  },
  backdrop: {
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '90%',
    borderTopLeftRadius: 25,
    borderTopRightRadius: 25,
    overflow: 'hidden',
  },
  grabberArea: {
    height: 20,
    width: '100%',
  },
  content: {
    flexShrink: 1,
  },
});
