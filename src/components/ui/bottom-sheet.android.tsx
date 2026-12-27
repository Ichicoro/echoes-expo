// Reanimated shared values are mutated directly by design throughout this file
// (in effects, gesture callbacks, and animation completion callbacks) — React
// Compiler's purity/mutation analysis doesn't model that and misflags it, so
// this file opts out. Documented Reanimated/React Compiler caveat:
// https://docs.swmansion.com/react-native-reanimated
'use no memo';

import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { useSheetPortal } from '@/hooks/use-sheet-host';
import type { ScrollView } from '@/tw';
import type { ComponentProps, ComponentType, ReactNode } from 'react';
import { createContext, forwardRef, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ScrollView as RNScrollView, StyleProp, ViewStyle } from 'react-native';
import { BackHandler, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import type { PanGesture } from 'react-native-gesture-handler';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useCssElement } from 'react-native-css';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { SharedValue } from 'react-native-reanimated';
import Animated, {
  Easing,
  runOnJS,
  scrollTo,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

const OPEN_DURATION = 280;
const CLOSE_DURATION = 220;
const SNAP_BACK_DURATION = 150;
// Fraction of the sheet's own height, not the window's — a short sheet like
// UserProfileSheet would otherwise need dragging most of the way off-screen.
const DISMISS_DISTANCE_RATIO = 0.3;
const DISMISS_VELOCITY = 800;
// How far a finger has to travel downward before the sheet takes the drag, so
// taps on the rows inside still land as presses.
const PAN_ACTIVATION_DISTANCE = 10;
const PAN_FAIL_HORIZONTAL_DISTANCE = 20;

interface SheetDragContextValue {
  panGesture: PanGesture;
  scrollOffset: SharedValue<number>;
  translateY: SharedValue<number>;
}

// Provided from inside the portaled content (context follows where an element
// is mounted, and the content mounts under SheetHostProvider, not here).
const SheetDragContext = createContext<SheetDragContextValue | null>(null);

// The sheet's pan covers the whole sheet, so a scrollable body has to tell it
// where it's scrolled to: dragging down only moves the sheet once the content
// is back at the top, the way a native bottom sheet hands off nested scrolling.
// Outside a BottomSheet this is just a ScrollView.
export const BottomSheetScrollView = forwardRef<
  RNScrollView,
  ComponentProps<typeof ScrollView>
>(function BottomSheetScrollView(props, ref) {
  const sheet = useContext(SheetDragContext);
  const animatedRef = useAnimatedRef<RNScrollView>();

  const setRefs = useCallback(
    (node: RNScrollView | null) => {
      animatedRef(node);
      if (typeof ref === 'function') ref(node);
      else if (ref) ref.current = node;
    },
    [animatedRef, ref],
  );

  const scrollOffset = sheet?.scrollOffset;
  const translateY = sheet?.translateY;
  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (e) => {
      if (!scrollOffset || !translateY) return;
      // While the sheet is pulled down, pushing the finger back up should
      // raise the sheet, not scroll the content underneath it.
      if (translateY.value > 0) {
        scrollTo(animatedRef, 0, 0, false);
        // eslint-disable-next-line react-hooks/immutability
        scrollOffset.value = 0;
        return;
      }
      scrollOffset.value = e.contentOffset.y;
    },
  });

  const panGesture = sheet?.panGesture;
  const nativeGesture = useMemo(() => {
    const gesture = Gesture.Native();
    return panGesture ? gesture.simultaneousWithExternalGesture(panGesture) : gesture;
  }, [panGesture]);

  // className is resolved here, outside Reanimated's ScrollView —
  // Animated.createAnimatedComponent(TW.ScrollView) dropped the class
  // padding entirely.
  const scrollView = (useCssElement as (...args: unknown[]) => React.ReactElement)(
    Animated.ScrollView,
    {
      // The stretch overscroll would otherwise distort the content while
      // the sheet itself is being dragged down from the top.
      overScrollMode: 'never',
      scrollEventThrottle: 16,
      ...props,
      ref: setRefs,
      onScroll: scrollHandler,
    },
    { className: 'style', contentContainerClassName: 'contentContainerStyle' },
  );

  return <GestureDetector gesture={nativeGesture}>{scrollView}</GestureDetector>;
});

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
  // Read here, not inside the portaled content: that mounts above SafeAreaProvider.
  const { bottom: bottomInset } = useSafeAreaInsets();
  const isOpen = index >= 0;
  const [mounted, setMounted] = useState(isOpen);
  const translateY = useSharedValue(windowHeight);
  const backdropOpacity = useSharedValue(0);
  const sheetHeight = useSharedValue(0);
  const scrollOffset = useSharedValue(0);
  // Finger translation at the point the sheet should start following it —
  // reset whenever the body is still scrolling back up to its top.
  const dragAnchor = useSharedValue(0);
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
      // A previous opening's body may have been left scrolled down; the
      // freshly mounted one starts at the top.
      scrollOffset.value = 0;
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

  // The gesture only depends on `enablePanDownToClose`, so it stays the same
  // object across renders (call sites pass `onClose` as an inline arrow) —
  // BottomSheetScrollView links its own native gesture to it.
  const onCloseRef = useRef(onClose);
  // eslint-disable-next-line react-hooks/refs
  onCloseRef.current = onClose;
  const close = useCallback(() => onCloseRef.current?.(), []);

  // The handlers below write `translateY` on the UI thread, which is how
  // Reanimated shared values are meant to be driven — see the file header for
  // why the React Compiler mutation rules can't model that.
  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(enablePanDownToClose)
        .activeOffsetY(PAN_ACTIVATION_DISTANCE)
        .failOffsetX([-PAN_FAIL_HORIZONTAL_DISTANCE, PAN_FAIL_HORIZONTAL_DISTANCE])
        .onStart((e) => {
          dragAnchor.value = e.translationY;
        })
        .onUpdate((e) => {
          if (scrollOffset.value > 0 && translateY.value <= 0) {
            dragAnchor.value = e.translationY;
            return;
          }
          // eslint-disable-next-line react-hooks/immutability
          translateY.value = Math.max(0, e.translationY - dragAnchor.value);
        })
        // `close` reads onCloseRef when the gesture ends, never during render.
        // eslint-disable-next-line react-hooks/refs
        .onEnd((e) => {
          if (translateY.value <= 0) return;
          const shouldClose =
            translateY.value > sheetHeight.value * DISMISS_DISTANCE_RATIO ||
            e.velocityY > DISMISS_VELOCITY;
          if (shouldClose) {
            runOnJS(close)();
          } else {
            // eslint-disable-next-line react-hooks/immutability
            translateY.value = withTiming(0, { duration: SNAP_BACK_DURATION });
          }
        }),
    // Shared values are stable refs; `close` is stable by construction.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [enablePanDownToClose],
  );

  const dragContext = useMemo(
    () => ({ panGesture, scrollOffset, translateY }),
    [panGesture, scrollOffset, translateY],
  );

  // The keyboard height is measured from the window's bottom edge, so it includes the navigation
  // bar. The sheet already pads its content past that, so only lift it by the difference.
  const sheetStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: translateY.value - Math.max(0, keyboardHeight.value - bottomInset) },
    ],
  }));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  const content = mounted ? (
    <View style={styles.root} pointerEvents="box-none">
      <Pressable style={StyleSheet.absoluteFill} onPress={requestClose}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]} />
      </Pressable>
      <GestureDetector gesture={panGesture}>
        <Animated.View
          style={[styles.sheet, { paddingBottom: bottomInset }, backgroundStyle, sheetStyle]}
          onLayout={(e) => {
            sheetHeight.value = e.nativeEvent.layout.height;
          }}
        >
          <View style={styles.grabberArea} />
          <SheetDragContext.Provider value={dragContext}>
            <View style={styles.content}>{children}</View>
          </SheetDragContext.Provider>
        </Animated.View>
      </GestureDetector>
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
