import * as Clipboard from 'expo-clipboard';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/build/react-navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Platform,
  View as RNView,
  ScrollView,
  useWindowDimensions,
} from 'react-native';
import { captureRef } from 'react-native-view-shot';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useToast } from '@/components/Toast';
import { Receipt, useReceiptRows } from '@/components/ui/Receipt';
import { useHeaderGlobalStyle } from '@/hooks/use-header-background';
import { useResolvedThemeMode, useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { haptics } from '@/lib/haptics';
import { receiptSeed, receiptToText, registerLabels } from '@/lib/receipt';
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
        style={{ fontSize: 13, fontWeight: '700', color: tinted ? '#FFFFFF' : theme.text }}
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
  // iOS's header is transparent and overlays the content; Android's isn't
  // (see `useHeaderGlobalStyle`), so only iOS pays for it in padding.
  const headerHeight = useHeaderHeight();
  const mode = useResolvedThemeMode();
  const colors = PRINTER_COLORS[mode];
  const { show: showToast } = useToast();
  const reducedMotion = useReducedMotion();
  const rows = useReceiptRows(expense);

  const paperWidth = Math.min(width - 56, 320);
  const scrollRef = useRef<ScrollView>(null);
  const tickTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const [stage, setStage] = useState<Stage>('warming');
  // Keyed by the width it was taken at, so a rotation invalidates it during
  // render instead of needing an effect to reset it.
  const [measured, setMeasured] = useState<{ width: number; height: number } | null>(null);
  const paperHeight = measured?.width === paperWidth ? measured.height : 0;

  const feed = useSharedValue(0);
  const fall = useSharedValue(0);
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

  useEffect(() => stopTicking, [stopTicking]);

  const paperStyle = useAnimatedStyle(() => ({ height: feed.value }));

  const sheetStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: fall.value * 700 },
      { rotate: `${fall.value * 7}deg` },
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
    setStage('warming');
  }, [fall, feed]);

  /**
   * Text first, picture second. Writing to the clipboard replaces its whole
   * contents on both platforms, so the two can't sit there together: the image
   * wins where it works, and the monospaced text is what's left behind if the
   * capture fails.
   */
  const copyReceipt = useCallback(async () => {
    await Clipboard.setStringAsync(receiptToText(rows));
    try {
      const base64 = await captureRef(paperRef, { format: 'png', quality: 1, result: 'base64' });
      await Clipboard.setImageAsync(base64);
    } catch {
      // The text copy stands on its own.
    }
    haptics.success();
    showToast(t('copied'), 'success');
  }, [rows, showToast, t]);


  const statusLabel =
    stage === 'warming' ? t('status.warming') : stage === 'printing' ? t('status.printing') : t('status.done');
  const busy = stage === 'warming' || stage === 'printing';

  return (
    <ScrollView
      ref={scrollRef}
      contentContainerStyle={{
        paddingTop: (Platform.OS === 'ios' ? headerHeight : 0) + 24,
        paddingBottom: insets.bottom + 48,
        alignItems: 'center',
      }}
      contentInsetAdjustmentBehavior="automatic"
      onContentSizeChange={() => {
        if (busy) scrollRef.current?.scrollToEnd({ animated: false });
      }}
    >
      {/* Printer body. The slot sits at its bottom edge, and the paper is a
          sibling directly beneath it, so growing the paper's height reads as
          it being fed out of the machine — the sheet extends downward while
          the content inside scrolls up past the slot. */}
      <View
        style={{
          width: paperWidth + 44,
          borderRadius: 24,
          backgroundColor: colors.body,
          paddingTop: 14,
          paddingBottom: 10,
          paddingHorizontal: 14,
          shadowColor: '#000',
          shadowOpacity: mode === 'dark' ? 0.5 : 0.18,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 8 },
          elevation: 6,
        }}
      >
        {/* Lighter cap along the top — a cheap plastic-moulding highlight. */}
        <View
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: 34,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            backgroundColor: colors.bodyTop,
          }}
        />

        <View className="flex-row items-center justify-between mb-3">
          <PrinterFace stage={stage} colors={colors} />
          <Text
            className="font-martian-mono"
            style={{ fontSize: 10, letterSpacing: 1.5, color: colors.text }}
          >
            {t('printerName')}
          </Text>
        </View>

        <View className="flex-row items-center mb-2" style={{ gap: 8 }}>
          <StatusLight busy={busy} />
          <Text className="font-martian-mono" style={{ fontSize: 11, color: colors.text }}>
            {statusLabel}
          </Text>
        </View>

        {/* The slot. Deeper than it needs to be so the paper reads as coming
            from inside the machine rather than from behind it. */}
        <View
          style={{
            height: 12,
            borderRadius: 6,
            backgroundColor: colors.slot,
            marginHorizontal: 4,
          }}
        />
      </View>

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
              <Receipt expense={expense} width={paperWidth} showTopEdge />
            </RNView>
          </Animated.View>
        </View>
      </Animated.View>

      <View className="mt-8 items-center" style={{ gap: 12 }}>
        {stage === 'done' && (
          <View className="flex-row" style={{ gap: 10 }}>
            <ReceiptButton label={t('actions.copy')} onPress={copyReceipt} />
            <ReceiptButton label={t('actions.tearOff')} onPress={tearOff} tinted />
          </View>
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
    </ScrollView>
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
  const headerStyle = useHeaderGlobalStyle();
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
      <Stack.Screen options={{ title: t('title'), ...headerStyle }} />
      {expense ? (
        // Remounting per expense keeps the print animation a fresh run rather
        // than resuming mid-feed with another receipt's length.
        <ReceiptPrinter key={expense.id} expense={expense} />
      ) : fetchFailed ? (
        <View className="flex-1 items-center justify-center px-6">
          <Text className="text-foreground-secondary text-center">{t('notFound')}</Text>
        </View>
      ) : (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" />
        </View>
      )}
    </View>
  );
}
