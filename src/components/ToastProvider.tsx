import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useIsFocused } from 'expo-router';
import { Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { FullWindowOverlay } from 'react-native-screens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { haptics } from '@/lib/haptics';
import { View } from '@/tw';

import { Toast } from './Toast';

export type ToastPosition = 'top' | 'bottom';
export type ToastType = 'info' | 'success' | 'error' | 'warning';

export interface ToastConfig {
  id: number;
  message: string;
  position: ToastPosition;
  type: ToastType;
  actionText?: string;
  onActionPress?: () => void;
}

export interface ToastOptions {
  message: string;
  /** Defaults to the provider's `position`. */
  position?: ToastPosition;
  /** Defaults to `'info'`. */
  type?: ToastType;
  actionText?: string;
  onActionPress?: () => void;
}

export interface ToastEntry extends ToastConfig {
  /** Exit animation running; no longer occupies a stack slot. */
  exiting?: boolean;
}

interface ToastContextValue {
  showToast: (options: ToastOptions) => void;
  /** Positional shorthand kept for the app's existing `show(message, type)` call sites. */
  show: (message: string, type?: ToastType) => void;
  registerClearance: (height: number) => () => void;
}

const ToastContext = createContext<ToastContextValue>({
  showToast: () => {},
  show: () => {},
  registerClearance: () => () => {},
});

export function useToast() {
  return useContext(ToastContext);
}

/**
 * Declares that the calling screen has `height` points of its own chrome pinned above the bottom
 * safe-area inset, so bottom toasts sit that much higher while that screen is on top.
 *
 * This is per-view on purpose. Only the expenses list has bottom chrome (`ExpensesBottomBar`);
 * every other screen — the modals, settings, the receipt view — has a bare bottom edge, so a
 * single provider-wide constant would float their toasts ~74px too high. Registrations are
 * keyed per caller and the largest wins, so nesting two of them still clears both.
 *
 * The registration follows *focus*, not mount. A stack keeps covered screens mounted, so the
 * expenses list (and its bottom bar) is still alive underneath a pushed screen like
 * board-settings; gating on mount alone leaked its clearance onto every screen stacked above it.
 */
export function useToastClearance(height: number) {
  const { registerClearance } = useContext(ToastContext);
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) return;
    return registerClearance(height);
  }, [focused, height, registerClearance]);
}

const EDGE_GAP = 16;

const HAPTIC_FOR: Record<ToastType, () => void> = {
  info: haptics.light,
  success: haptics.success,
  error: haptics.error,
  warning: haptics.warning,
};

export function ToastProvider({
  children,
  position = 'bottom',
}: {
  children: React.ReactNode;
  position?: ToastPosition;
}) {
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const [heights, setHeights] = useState<Record<number, number>>({});
  // Bottom-chrome clearances declared by the mounted views, keyed per registration.
  const [clearances, setClearances] = useState<Record<number, number>>({});
  const nextClearanceId = useRef(1);
  // Ids only grow, so "newer" is always "higher id" — which is what the stack index relies on.
  const nextId = useRef(1);
  const insets = useSafeAreaInsets();

  const showToast = useCallback(
    (options: ToastOptions) => {
      const type = options.type ?? 'info';
      HAPTIC_FOR[type]();
      setToasts((current) => [
        ...current,
        {
          id: nextId.current++,
          ...options,
          type,
          position: options.position ?? position,
        },
      ]);
    },
    [position]
  );

  const show = useCallback(
    (message: string, type: ToastType = 'info') => showToast({ message, type }),
    [showToast]
  );

  const registerClearance = useCallback((height: number) => {
    const id = nextClearanceId.current++;
    setClearances((current) => ({ ...current, [id]: height }));
    return () =>
      setClearances((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
  }, []);

  const handleDismissStart = useCallback((id: number) => {
    setToasts((current) => current.map((t) => (t.id === id ? { ...t, exiting: true } : t)));
  }, []);

  const handleDismissed = useCallback((id: number) => {
    setToasts((current) => current.filter((t) => t.id !== id));
    setHeights((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  }, []);

  const handleHeightChange = useCallback((id: number, height: number) => {
    setHeights((current) => (current[id] === height ? current : { ...current, [id]: height }));
  }, []);

  // Each edge is its own stack: the front toast of that edge supplies the height baseline the
  // rest of that edge's stack peeks beyond.
  const frontHeightFor = (edge: ToastPosition) => {
    const active = toasts.filter((t) => !t.exiting && t.position === edge);
    return active.length ? heights[active[active.length - 1].id] : undefined;
  };
  const frontHeights: Record<ToastPosition, number | undefined> = {
    top: frontHeightFor('top'),
    bottom: frontHeightFor('bottom'),
  };

  const clearanceValues = Object.values(clearances);
  const edgeOffsets: Record<ToastPosition, number> = {
    top: insets.top + EDGE_GAP,
    bottom: insets.bottom + EDGE_GAP + (clearanceValues.length ? Math.max(...clearanceValues) : 0),
  };

  const value = useMemo(
    () => ({ showToast, show, registerClearance }),
    [showToast, show, registerClearance]
  );

  const overlay = toasts.length > 0 && (
    // Inset by the side safe areas so toasts keep clear of a side-mounted bar (iPhone Duo's
    // vertical bar, a landscape notch); the toasts' own 16pt gutter is measured from there.
    <View
      style={{ position: 'absolute', top: 0, right: insets.right, bottom: 0, left: insets.left }}
      pointerEvents="box-none"
    >
      {/* Oldest renders first, so newer toasts sit on top without an animated zIndex. */}
      {toasts.map((toast) => (
        <Toast
          key={toast.id}
          toast={toast}
          index={
            toasts.filter((t) => !t.exiting && t.position === toast.position && t.id > toast.id).length
          }
          height={heights[toast.id]}
          frontHeight={frontHeights[toast.position]}
          edgeOffset={edgeOffsets[toast.position]}
          onHeightChange={handleHeightChange}
          onDismissStart={handleDismissStart}
          onDismissed={handleDismissed}
        />
      ))}
    </View>
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      {/* React Navigation's `presentation: 'modal'` screens (add-expense, create-board, etc.)
          present as their own native view controller on iOS via react-native-screens, which
          visually covers a plain absolutely-positioned sibling view — a toast fired while one of
          those is open would render invisibly underneath it. FullWindowOverlay is
          react-native-screens' own escape hatch for content that must sit above every presented
          screen; Android doesn't have this stacking problem, so it just gets the plain overlay.
          The overlay is its own UIWindow, outside the app root's GestureHandlerRootView, so the
          swipe-to-dismiss pan needs a root of its own in there to receive touches at all. */}
      {Platform.OS === 'ios' ? (
        <FullWindowOverlay>
          <GestureHandlerRootView style={{ flex: 1 }} pointerEvents="box-none">
            {overlay}
          </GestureHandlerRootView>
        </FullWindowOverlay>
      ) : (
        overlay
      )}
    </ToastContext.Provider>
  );
}
