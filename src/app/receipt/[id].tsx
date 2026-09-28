import { File, Paths } from 'expo-file-system';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/build/react-navigation';
import * as Sharing from 'expo-sharing';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Platform,
  View as RNView,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { useToast } from '@/components/ToastProvider';
import { Receipt } from '@/components/ui/Receipt';
import { useResolvedThemeMode, useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { haptics } from '@/lib/haptics';
import { receiptSeed, registerLabels } from '@/lib/receipt';
import { useBoardStore } from '@/store/board';
import { Pressable, Text, View } from '@/tw';
import type { Expense } from '@/types';

/**
 * The feed advances in steps, like a stepper motor, but one step per ~6pt of
 * paper — fine enough to read as a continuous pull with a mechanical texture
 * rather than the visible lurching that bigger steps produce.
 */
const POINTS_PER_STEP = 6;
/** Feed rate, in points of paper per second. Long receipts take longer. */
const FEED_RATE = 620;
const MIN_PRINT_DURATION = 900;
const MAX_PRINT_DURATION = 3000;
const WARMUP_DURATION = 900;
/** Motor ticks are their own rhythm — one per step would be a continuous buzz. */
const TICK_INTERVAL = 170;
/** How far the sheet has to be pulled before letting go tears it off. */
const TEAR_DISTANCE = 90;
/**
 * Hold this long before the pull is treated as a grab. Without it the drag
 * would fight the scroll view for the same vertical gesture; with it, holding
 * the paper is what decides you mean to tear it rather than to scroll it.
 */
const GRAB_DELAY = 180;

type Stage = 'warming' | 'printing' | 'done' | 'torn';

type PrinterColors = { body: string; bodyTop: string; slot: string; text: string };

const PRINTER_COLORS: Record<'light' | 'dark', PrinterColors> = {
  light: { body: '#DCD8CE', bodyTop: '#EAE7DF', slot: '#3A372F', text: '#4A463C' },
  dark: { body: '#2E2D2B', bodyTop: '#3A3936', slot: '#111110', text: '#B9B4A8' },
};

/** The printer's face. Blinks on a loop; its mouth reacts to what it's doing. */
function PrinterFace({ stage, colors }: { stage: Stage; colors: PrinterColors }) {
  const blink = useSharedValue(1);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (reducedMotion) return;
    blink.value = withRepeat(
      withSequence(
        withDelay(2600, withTiming(0.1, { duration: 70 })),
        withTiming(1, { duration: 70 })
      ),
      -1,
      false
    );
  }, [blink, reducedMotion]);

  const eyeStyle = useAnimatedStyle(() => ({ transform: [{ scaleY: blink.value }] }));
  const printing = stage === 'printing' || stage === 'warming';

  return (
    // Eyes over mouth — side by side they read as three dots, not a face.
    <View className="items-center" style={{ gap: 4 }}>
      <View className="flex-row" style={{ gap: 9 }}>
        {[0, 1].map((eye) => (
          <Animated.View
            key={eye}
            style={[
              { width: 7, height: 9, borderRadius: 4, backgroundColor: colors.slot },
              eyeStyle,
            ]}
          />
        ))}
      </View>
      {/* Concentrating "o" while it works, a wide grin once the receipt is out. */}
      {printing ? (
        <View
          style={{
            width: 8,
            height: 8,
            borderRadius: 4,
            borderWidth: 2,
            borderColor: colors.slot,
          }}
        />
      ) : (
        <View
          style={{
            width: 16,
            height: 8,
            borderBottomLeftRadius: 10,
            borderBottomRightRadius: 10,
            borderColor: colors.slot,
            borderWidth: 2,
            borderTopWidth: 0,
          }}
        />
      )}
    </View>
  );
}

/**
 * The machine's chassis, drawn as the header's background so the bar itself is
 * the printer. Full-bleed rather than an inset box: a floating card under a
 * separate header would be two pieces of furniture, and only one of them would
 * survive scrolling.
 */
function PrinterChassis({
  colors,
  mode,
  capHeight,
}: {
  colors: PrinterColors;
  mode: 'light' | 'dark';
  capHeight: number;
}) {
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.body,
        borderBottomLeftRadius: 22,
        borderBottomRightRadius: 22,
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOpacity: mode === 'dark' ? 0.5 : 0.18,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
        elevation: 6,
      }}
    >
      {/* Lighter cap over the status bar — a cheap plastic-moulding highlight,
          and the thing that keeps the clock from reading as floating text. */}
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: capHeight,
          backgroundColor: colors.bodyTop,
        }}
      />

      {/* The slot, straddling the bar's bottom edge: only its top lip is on
          screen, so the paper below isn't next to the mouth, it's coming out
          of it. */}
      <View
        style={{
          position: 'absolute',
          left: 18,
          right: 18,
          bottom: -7,
          height: 14,
          borderRadius: 7,
          backgroundColor: colors.slot,
        }}
      />
    </View>
  );
}

/**
 * The panel where a title would normally go: model name over a live status
 * line. Two stacked lines is the platform's own title/subtitle shape, which is
 * why a readout can sit here without looking bolted on.
 */
function PrinterReadout({
  stage,
  name,
  label,
  busy,
  colors,
}: {
  stage: Stage;
  name: string;
  label: string;
  busy: boolean;
  colors: PrinterColors;
}) {
  return (
    <View className="flex-row items-center" style={{ gap: 9 }}>
      {/* The face belongs here rather than in `headerRight`: iOS dresses bar
          accessories as glass buttons, and a face that looks tappable but does
          nothing is worse than no face at all. */}
      <PrinterFace stage={stage} colors={colors} />
      <View className="items-center" style={{ gap: 2 }}>
        <Text
          numberOfLines={1}
          className="font-martian-mono"
          style={{ fontSize: 8.5, letterSpacing: 1.6, color: colors.text, opacity: 0.6 }}
        >
          {name}
        </Text>
        <View className="flex-row items-center" style={{ gap: 6 }}>
          <StatusLight busy={busy} />
          <Text
            numberOfLines={1}
            className="font-martian-mono"
            style={{ fontSize: 10.5, letterSpacing: 0.3, color: colors.text }}
          >
            {label}
          </Text>
        </View>
      </View>
    </View>
  );
}

/**
 * Dresses the navigation header as the printer. Everything here is a real
 * header slot — the chassis is the background, the readout is the title — so
 * the machine keeps the platform's back chevron, its swipe-back gesture and
 * its long-press history menu instead of a hand-drawn button that has none.
 */
function PrinterHeader({ stage }: { stage: Stage }) {
  const { t } = useTranslation('receipt');
  const mode = useResolvedThemeMode();
  const colors = PRINTER_COLORS[mode];
  const insets = useSafeAreaInsets();

  const busy = stage === 'warming' || stage === 'printing';
  const statusLabel =
    stage === 'warming'
      ? t('status.warming')
      : stage === 'printing'
        ? t('status.printing')
        : t('status.done');

  return (
    <Stack.Screen
      options={{
        // The chevron is moulded into the chassis rather than tinted with the
        // app accent, which would read as the only app-coloured thing on a
        // beige machine.
        headerTintColor: colors.text,
        headerBackground: () => (
          <PrinterChassis colors={colors} mode={mode} capHeight={insets.top} />
        ),
        headerTitle: () => (
          <PrinterReadout
            stage={stage}
            name={t('printerName')}
            label={statusLabel}
            busy={busy}
            colors={colors}
          />
        ),
        headerBackButtonDisplayMode: 'minimal',
        headerBackVisible: true,
      }}
    />
  );
}

function ReceiptButton({
  label,
  onPress,
  tinted,
}: {
  label: string;
  onPress: () => void;
  tinted?: boolean;
}) {
  const theme = useTheme();

  return (
    <Pressable
      onPress={onPress}
      android_ripple={{ color: `${theme.text}1f`, foreground: true }}
      style={({ pressed }) => ({
        opacity: pressed && Platform.OS === 'ios' ? 0.6 : 1,
        backgroundColor: tinted ? theme.accent : theme.backgroundElement,
        borderRadius: 999,
        paddingVertical: 12,
        paddingHorizontal: 22,
      })}
    >
      <Text
        className="font-martian-mono text-center"
        style={{ fontSize: 13, fontWeight: '700', color: tinted ? theme.onAccent : theme.text }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function ReceiptPrinter({ expense }: { expense: Expense }) {
  const { t } = useTranslation('receipt');
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // The header *is* the printer, so its height is where the slot is — and
  // therefore where the paper has to start.
  const headerHeight = useHeaderHeight();
  const { show: showToast } = useToast();
  const reducedMotion = useReducedMotion();

  const paperWidth = Math.min(width - 56, 320);
  const scrollRef = useRef<ScrollView>(null);
  const tickTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const [stage, setStage] = useState<Stage>('warming');
  // Keyed by the width it was taken at, so a rotation invalidates it during
  // render instead of needing an effect to reset it.
  const [measured, setMeasured] = useState<{ width: number; height: number } | null>(null);
  const paperHeight = measured?.width === paperWidth ? measured.height : 0;
  // Until it comes away, the sheet is still joined to the roll inside the
  // machine, so its top is a clean edge — the zigzag is the scar from tearing
  // and shouldn't exist before there's been a tear.
  const [tornEdge, setTornEdge] = useState(false);

  const feed = useSharedValue(0);
  const fall = useSharedValue(0);
  /** How far the sheet has been pulled out of the slot by hand. */
  const grab = useSharedValue(0);
  // A plain RN view: the capture host has to hold a ref, which the CSS `View`
  // wrapper doesn't forward.
  const paperRef = useRef<RNView>(null);

  const stopTicking = useCallback(() => {
    if (tickTimer.current) clearInterval(tickTimer.current);
    tickTimer.current = null;
  }, []);

  // Warm-up is pure theatre: it's the beat that makes the first inch of paper
  // feel like a machine deciding to move rather than a view appearing.
  // With reduced motion on there's nothing to feed, so it lands on 'done'.
  useEffect(() => {
    if (stage !== 'warming') return;
    const timer = setTimeout(
      () => setStage(reducedMotion ? 'done' : 'printing'),
      reducedMotion ? 0 : WARMUP_DURATION
    );
    return () => clearTimeout(timer);
  }, [stage, reducedMotion]);

  useEffect(() => {
    if (paperHeight === 0) return;

    if (reducedMotion) {
      feed.value = paperHeight;
      return;
    }

    if (stage !== 'printing') return;

    const duration = Math.min(
      MAX_PRINT_DURATION,
      Math.max(MIN_PRINT_DURATION, (paperHeight / FEED_RATE) * 1000)
    );
    const steps = Math.max(12, Math.round(paperHeight / POINTS_PER_STEP));

    feed.value = withSequence(
      withTiming(0, { duration: 0 }),
      withTiming(paperHeight, { duration, easing: Easing.steps(steps, true) }, (finished) => {
        if (finished) runOnJS(setStage)('done');
      })
    );

    haptics.light();
    tickTimer.current = setInterval(() => haptics.selection(), TICK_INTERVAL);
    return stopTicking;
  }, [stage, paperHeight, reducedMotion, feed, stopTicking]);

  useEffect(() => {
    if (stage !== 'done' || reducedMotion) return;
    stopTicking();
    haptics.success();
  }, [stage, reducedMotion, stopTicking]);

  // The feed chases the emerging end, so a sheet longer than the screen stops
  // with its tail in view and its head still up behind the machine. Winding
  // back is the printer presenting what it just printed — and the only way to
  // read a long receipt from the top. A frame late, so the last layout pass of
  // the feed doesn't scroll it back down again.
  useEffect(() => {
    if (stage !== 'done') return;
    const frame = requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({ y: 0, animated: !reducedMotion });
    });
    return () => cancelAnimationFrame(frame);
  }, [stage, reducedMotion]);

  useEffect(() => stopTicking, [stopTicking]);

  const paperStyle = useAnimatedStyle(() => ({ height: feed.value }));

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: grab.value + fall.value * 700 },
      // A pull leans the sheet a little, the way paper does when you tug one
      // corner of it; the drop carries on from wherever the hand left it.
      { rotate: `${(grab.value / TEAR_DISTANCE) * 1.5 + fall.value * 7}deg` },
    ],
    opacity: 1 - fall.value,
  }));

  /**
   * Tearing it off hands the receipt over as a picture: capture first (the
   * sheet has to be whole and still for that), then drop it and open the share
   * sheet. No width/height override, so it captures at the view's native pixel
   * size — 3x the on-screen points on a modern phone.
   */
  const tearOff = useCallback(async () => {
    haptics.heavy();
    // The edge gives way first, and only then is the sheet photographed: what
    // gets shared is a torn-off receipt, not one still in the printer. Two
    // frames because the capture reads the native view, which is a commit
    // behind this state.
    setTornEdge(true);
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);

    let uri: string | null = null;
    try {
      const captured = await captureRef(paperRef, { format: 'png', quality: 1, result: 'tmpfile' });
      // The capture lands under a UUID; give it the receipt's own number so it
      // arrives in someone's chat as a receipt rather than as a hex string.
      const { receiptNumber } = registerLabels(receiptSeed(expense.id));
      const named = new File(Paths.cache, `receipt-${receiptNumber}.png`);
      if (named.exists) named.delete();
      new File(captured).copy(named);
      uri = named.uri;
    } catch {
      showToast(t('shareFailed'), 'error');
    }

    // eslint-disable-next-line react-hooks/immutability -- shared value mutation is the documented Reanimated API
    fall.value = withTiming(1, { duration: 650, easing: Easing.in(Easing.quad) }, (finished) => {
      if (finished) runOnJS(setStage)('torn');
    });

    if (!uri) return;
    try {
      if (!(await Sharing.isAvailableAsync())) throw new Error('sharing unavailable');
      // Rejects rather than resolves when a sheet is already up (a double tap),
      // which is why this is caught rather than left floating.
      await Sharing.shareAsync(uri, {
        mimeType: 'image/png',
        UTI: 'public.png',
        dialogTitle: t('shareTitle'),
      });
    } catch {
      showToast(t('shareFailed'), 'error');
    }
  }, [expense.id, fall, showToast, t]);

  const reprint = useCallback(() => {
    haptics.light();
    // eslint-disable-next-line react-hooks/immutability -- shared value mutation is the documented Reanimated API
    fall.value = 0;
    // eslint-disable-next-line react-hooks/immutability -- shared value mutation is the documented Reanimated API
    feed.value = 0;
    // eslint-disable-next-line react-hooks/immutability -- shared value mutation is the documented Reanimated API
    grab.value = 0;
    setTornEdge(false);
    setStage('warming');
  }, [fall, feed, grab]);

  /**
   * Grab the paper and pull. Held first (see `GRAB_DELAY`) so the scroll view
   * keeps the plain vertical swipe, then the sheet follows the finger with
   * increasing resistance — past `TEAR_DISTANCE` it gives, and letting go
   * tears; short of it, it snaps back into the slot.
   */
  const tearGesture = Gesture.Pan()
    .enabled(stage === 'done')
    .activateAfterLongPress(GRAB_DELAY)
    .onStart(() => {
      runOnJS(haptics.light)();
    })
    .onUpdate((event) => {
      // Pulling up would push the sheet back into the machine, which the feed
      // animation owns; only the downward half of the drag is the user's.
      const pulled = Math.max(0, event.translationY);
      // Beyond the threshold the paper stops keeping up with the finger — the
      // cue that it is under strain and about to come away.
      // eslint-disable-next-line react-hooks/immutability -- shared value mutation is the documented Reanimated API
      grab.value = pulled > TEAR_DISTANCE ? TEAR_DISTANCE + (pulled - TEAR_DISTANCE) * 0.35 : pulled;
    })
    // eslint-disable-next-line react-hooks/refs -- `tearOff` reads the capture ref, but only ever from a finished gesture
    .onEnd((event) => {
      // The raw drag rather than `grab`, which has resistance baked in — and
      // reading a shared value out here is what the compiler objects to.
      if (event.translationY >= TEAR_DISTANCE) {
        runOnJS(tearOff)();
      } else {
      // eslint-disable-next-line react-hooks/immutability -- shared value mutation is the documented Reanimated API
        grab.value = withSpring(0, { damping: 18, stiffness: 220 });
      }
    });

  const busy = stage === 'warming' || stage === 'printing';

  return (
    <View className="flex-1">
      <PrinterHeader stage={stage} />

      {/* The paper is the only thing that scrolls. It starts life at the slot
          in the header and runs off the bottom of the screen; scrolling it back
          up slides it behind the opaque chassis, which reads as the sheet going
          back into the machine rather than as content being clipped. */}
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{
          // Flush with the header's bottom edge, where the slot's lip is.
          paddingTop: headerHeight,
          paddingBottom: insets.bottom + 140,
          alignItems: 'center',
        }}
        showsVerticalScrollIndicator={false}
        // The padding above already accounts for the transparent header, so iOS
        // must not inset the content for it a second time.
        contentInsetAdjustmentBehavior="never"
        onContentSizeChange={() => {
          if (busy) scrollRef.current?.scrollToEnd({ animated: false });
        }}
      >
        <GestureDetector gesture={tearGesture}>
          <Animated.View style={sheetStyle}>
            <View style={{ width: paperWidth }}>
              {/* Measured out here rather than inside the feed window: Yoga rounds a
                  child's layout against its parent's height, so measuring inside a
                  parent whose height animates every frame reports a sub-pixel
                  different length each time — which restarted the feed forever. */}
              {paperHeight === 0 && (
                <View
                  pointerEvents="none"
                  style={{ position: 'absolute', top: 0, left: 0, width: paperWidth, opacity: 0 }}
                  onLayout={(event) =>
                    setMeasured({ width: paperWidth, height: Math.ceil(event.nativeEvent.layout.height) })
                  }
                >
                  <Receipt expense={expense} width={paperWidth} showTopEdge />
                </View>
              )}

              <Animated.View
                style={[
                  {
                    width: paperWidth,
                    overflow: 'hidden',
                    shadowColor: '#000',
                    shadowOpacity: 0.15,
                    shadowRadius: 6,
                    shadowOffset: { width: 0, height: 3 },
                  },
                  paperStyle,
                ]}
              >
                {/* Pinned to the *bottom* of the feed window, so the sheet leaves the
                    slot tail-first: the first thing out is the torn edge, and the
                    store header is the last line to clear the print head. */}
                <RNView
                  ref={paperRef}
                  collapsable={false}
                  style={{ position: 'absolute', bottom: 0, left: 0, width: paperWidth }}
                >
                  <Receipt
                    expense={expense}
                    width={paperWidth}
                    showTopEdge
                    topEdgeTorn={tornEdge}
                  />
                </RNView>
              </Animated.View>
            </View>
          </Animated.View>
        </GestureDetector>
      </ScrollView>

      {/* Pinned, for the same reason the machine is: a long receipt would
          otherwise strand these a screenful or two past the bottom. */}
      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: insets.bottom + 16,
          alignItems: 'center',
          gap: 10,
        }}
      >
        {stage === 'done' && (
          <>
            {/* On its own this sits on top of the receipt it's describing —
                pale text on pale paper. The pill gives it its own ground. */}
            <Text
              className="text-foreground-secondary text-center bg-background-element"
              style={{ fontSize: 12, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 14, overflow: 'hidden' }}
            >
              {t('grabHint')}
            </Text>
            {/* The button does what the gesture does — the pull is the fun way,
                this is the reachable one. */}
            <ReceiptButton label={t('actions.tearOff')} onPress={tearOff} tinted />
          </>
        )}

        {stage === 'torn' && (
          <>
            <Text className="text-foreground-secondary text-center" style={{ maxWidth: 260 }}>
              {t('tornMessage')}
            </Text>
            <ReceiptButton label={t('actions.printAnother')} onPress={reprint} tinted />
          </>
        )}
      </View>
    </View>
  );
}

/** The little green LED. Pulses while the machine is busy, steady when it's done. */
function StatusLight({ busy }: { busy: boolean }) {
  const theme = useTheme();
  const pulse = useSharedValue(1);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (!busy || reducedMotion) {
      pulse.value = withTiming(1, { duration: 150 });
      return;
    }
    pulse.value = withRepeat(withTiming(0.25, { duration: 420 }), -1, true);
  }, [busy, reducedMotion, pulse]);

  const style = useAnimatedStyle(() => ({ opacity: pulse.value }));

  return (
    <Animated.View
      style={[
        { width: 8, height: 8, borderRadius: 4, backgroundColor: busy ? '#F5A524' : theme.accent },
        style,
      ]}
    />
  );
}

export default function ReceiptScreen() {
  const { t } = useTranslation('receipt');
  const { id } = useLocalSearchParams<{ id: string }>();
  // Preferred over any local copy: on a cold deep link the board data may still
  // be loading, and this picks the expense up the moment it lands.
  const storeExpense = useBoardStore((s) => s.expenses.find((e) => e.id === id));
  const [fetched, setFetched] = useState<Expense | null>(null);
  const [fetchFailed, setFetchFailed] = useState(false);
  const expense = storeExpense ?? fetched;

  useEffect(() => {
    if (storeExpense) return;
    let cancelled = false;
    api.expenses
      .get(id)
      .then(({ data }) => {
        if (!cancelled) setFetched(data);
      })
      .catch(() => {
        if (!cancelled) setFetchFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [id, storeExpense]);

  return (
    <View className="flex-1 bg-background">
      {expense ? (
        // Remounting per expense keeps the print animation a fresh run rather
        // than resuming mid-feed with another receipt's length.
        <ReceiptPrinter key={expense.id} expense={expense} />
      ) : fetchFailed ? (
        <View className="flex-1 items-center justify-center px-6">
          <Text className="text-foreground-secondary text-center">{t('notFound')}</Text>
        </View>
      ) : (
        // No spinner: the machine is already in the header saying it's warming
        // up, and a second progress indicator underneath it would be the same
        // sentence twice.
        <PrinterHeader stage="warming" />
      )}
    </View>
  );
}
