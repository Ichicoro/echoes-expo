// Reanimated shared values are mutated directly by design here (in effects and animation
// callbacks) — React Compiler's purity analysis doesn't model that and misflags it, so this
// file opts out, as the other animated overlays in this app do.
// https://docs.swmansion.com/react-native-reanimated
'use no memo';

import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Pressable, StyleSheet } from 'react-native';
import type { AlertButton } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useResolvedThemeMode, useTheme } from '@/hooks/use-theme';
import { dequeueAlert, subscribeToAlerts, type AlertRequest } from '@/lib/alert-queue';
import { useSheetPortal } from '@/hooks/use-sheet-host';
import { Text, View } from '@/tw';

const ENTER_MS = 180;
const EXIT_MS = 140;
const ENTER_SCALE = 0.92; // dialogs grow into place rather than sliding from an edge

/**
 * Destructive actions can't use one red for both schemes: #DC2626 on the dark card sits around
 * 3:1 against it, under the 4.5:1 body-text floor, while the lighter red washes out on white.
 */
const DESTRUCTIVE = { light: '#DC2626', dark: '#FF6B6B' } as const;

function ButtonLabel({
  button,
  onPress,
  color,
}: {
  button: AlertButton;
  onPress: () => void;
  color: string;
}) {
  return (
    // The rounding lives on a wrapper, not on the Pressable: Android masks a `borderless: false`
    // ripple to a plain rectangle, and a view's own `overflow: 'hidden'` clips only its children,
    // never its own background — which is where the ripple is drawn. Clipping from the parent is
    // what actually rounds it.
    <View style={styles.buttonClip}>
      <Pressable
        accessibilityRole="button"
        android_ripple={{ color: `${color}22`, borderless: false }}
        style={styles.button}
        onPress={onPress}
      >
        <Text numberOfLines={2} style={[styles.buttonText, { color }]}>
          {button.text ?? 'OK'}
        </Text>
      </Pressable>
    </View>
  );
}

/**
 * Renders the front of the alert queue as an in-app dialog. Mounted once, in the root layout.
 *
 * Like the Android bottom sheet, this portals through `useSheetPortal` rather than using RN's
 * `<Modal>`: a real Modal raised from inside a react-navigation native-stack screen ends up
 * behind that screen's own Fragment on Android, so prompts fired from a pushed screen
 * (board-settings, user-settings) would never appear.
 */
export function AlertHost() {
  'use no memo';

  const theme = useTheme();
  const mode = useResolvedThemeMode();
  const [queue, setQueue] = useState<AlertRequest[]>([]);
  // The request being shown, held separately from the queue so it survives the exit animation
  // it is already being dequeued from.
  const [active, setActive] = useState<AlertRequest | null>(null);
  // A button press starts the exit animation; anything that arrives in between (a second tap,
  // the back button) must not fire a second handler.
  const closingRef = useRef(false);

  useEffect(() => subscribeToAlerts(setQueue), []);

  const progress = useSharedValue(0);

  useEffect(() => {
    if (active || queue.length === 0) return;
    closingRef.current = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActive(queue[0]);
    progress.set(0);
    progress.set(withTiming(1, { duration: ENTER_MS, easing: Easing.out(Easing.cubic) }));
  }, [active, queue, progress]);

  const close = useCallback(
    (onPress?: () => void) => {
      if (closingRef.current || !active) return;
      closingRef.current = true;
      const { id } = active;
      progress.set(withTiming(0, { duration: EXIT_MS, easing: Easing.in(Easing.cubic) }));
      // Unmount off a plain JS timer rather than withTiming's completion callback: that
      // callback hops back over the UI/JS boundary through Worklets' scheduleOnRN, which has a
      // known use-after-free crash the bottom sheet hit on every close.
      setTimeout(() => {
        setActive(null);
        // Dequeue before running the handler, so a prompt raised *by* that handler
        // (board-settings' confirmTwice) finds an empty queue and opens straight away.
        dequeueAlert(id);
        onPress?.();
      }, EXIT_MS);
    },
    [active, progress],
  );

  // Back and scrim dismiss the dialog without running any handler, matching what the platform
  // dialog does — every cancel button in this app is a bare `{ text, style: 'cancel' }` anyway.
  const dismiss = useCallback(() => close(), [close]);

  useEffect(() => {
    if (!active) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      dismiss();
      return true;
    });
    return () => subscription.remove();
  }, [active, dismiss]);

  const scrimStyle = useAnimatedStyle(() => ({ opacity: progress.get() }));
  const cardStyle = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ scale: ENTER_SCALE + (1 - ENTER_SCALE) * progress.get() }],
  }));

  const colorFor = (button: AlertButton) =>
    button.style === 'destructive'
      ? DESTRUCTIVE[mode]
      : button.style === 'cancel'
        ? theme.textSecondary
        : theme.accent;

  const content = active ? (
    <View style={styles.root}>
      <Pressable style={StyleSheet.absoluteFill} onPress={dismiss}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.scrim, scrimStyle]} />
      </Pressable>
      <Animated.View style={[styles.card, { backgroundColor: theme.backgroundElement }, cardStyle]}>
        <Text style={[styles.title, { color: theme.text }]}>{active.title}</Text>
        {active.message ? (
          <Text style={[styles.message, { color: theme.textSecondary }]}>{active.message}</Text>
        ) : null}
        <View style={styles.buttonRow}>
          {active.buttons.map((button, index) => (
            <ButtonLabel
              // Alert buttons have no id and their labels can repeat ("Cancel" in both prompts
              // of a confirmTwice); the array is fixed for the life of one dialog, so the index
              // is the stable key here.
              key={index}
              button={button}
              color={colorFor(button)}
              onPress={() => close(button.onPress)}
            />
          ))}
        </View>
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
    alignItems: 'center',
    justifyContent: 'center',
    // The gutter lives here rather than as a margin on the card: the card is `width: '100%'`,
    // so its own horizontal margin would add to a full-width box and overflow the screen.
    paddingHorizontal: 24,
    // Above the bottom sheets, so a prompt raised from inside one is not buried by it.
    zIndex: 10000,
  },
  scrim: {
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  card: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 20,
    borderCurve: 'continuous',
    paddingTop: 22,
    paddingBottom: 10,
    paddingHorizontal: 22,
    boxShadow: '0px 8px 24px rgba(0, 0, 0, 0.35)',
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
  },
  message: {
    marginTop: 10,
    fontSize: 15,
    lineHeight: 21,
  },
  buttonRow: {
    marginTop: 14,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  buttonClip: {
    borderRadius: 10,
    overflow: 'hidden',
  },
  button: {
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '700',
  },
});
