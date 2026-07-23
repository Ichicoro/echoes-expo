import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { Animated, Platform } from 'react-native';
import { FullWindowOverlay } from 'react-native-screens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable, Text, View } from '@/tw';

type ToastType = 'info' | 'success' | 'error' | 'warning';

interface ToastMessage {
  id: number;
  message: string;
  type: ToastType;
}

interface ToastContextValue {
  show: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextValue>({ show: () => {} });

export function useToast() {
  return useContext(ToastContext);
}

function ToastItem({
  toast,
  onDismiss,
  bottomInset,
}: {
  toast: ToastMessage;
  onDismiss: () => void;
  bottomInset: number;
}) {
  const anim = useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    Animated.spring(anim, {
      toValue: 1,
      useNativeDriver: true,
      tension: 100,
      friction: 10,
    }).start();
    const timer = setTimeout(() => {
      Animated.timing(anim, {
        toValue: 0,
        duration: 250,
        useNativeDriver: true,
      }).start(onDismiss);
    }, 3000);
    return () => clearTimeout(timer);
  }, []);

  const bgClass =
    toast.type === 'error'
      ? 'bg-red-600'
      : toast.type === 'warning'
        ? 'bg-amber-500'
        : toast.type === 'success'
          ? 'bg-green-600'
          : 'bg-zinc-800 dark:bg-zinc-200';

  const textClass =
    toast.type === 'warning'
      ? 'text-black'
      : toast.type === 'info'
        ? 'text-white dark:text-black'
        : 'text-white';

  // `anim` is a legacy RN Animated.Value, not a DOM/component ref; it must keep a
  // stable identity across renders and is designed to be read during render so
  // Animated can drive native-side style updates.
  /* eslint-disable react-hooks/refs */
  const animatedStyle = {
    opacity: anim,
    transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }],
    marginBottom: 8,
  };

  return (
    <Animated.View style={animatedStyle}>
      <Pressable onPress={onDismiss}>
        <View
          className={`${bgClass} rounded-xl px-4 py-3 shadow-lg mx-4`}
          style={{ maxWidth: 420, alignSelf: 'center' }}
        >
          <Text className={`${textClass} text-sm font-medium`}>{toast.message}</Text>
        </View>
      </Pressable>
      {/* eslint-enable react-hooks/refs */}
    </Animated.View>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const counter = useRef(0);
  const insets = useSafeAreaInsets();

  const show = useCallback((message: string, type: ToastType = 'info') => {
    const id = ++counter.current;
    setToasts((prev) => [...prev, { id, message, type }]);
  }, []);

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const overlay = toasts.length > 0 && (
    <View
      style={{
        position: 'absolute',
        bottom: insets.bottom + (Platform.OS === 'ios' ? 90 : 70),
        left: 0,
        right: 0,
        zIndex: 9999,
      }}
      pointerEvents="box-none"
    >
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} onDismiss={() => dismiss(t.id)} bottomInset={insets.bottom} />
      ))}
    </View>
  );

  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      {/* React Navigation's `presentation: 'modal'` screens (add-expense,
          create-board, etc.) present as their own native view controller on
          iOS via react-native-screens, which visually covers a plain
          absolutely-positioned sibling view — a toast fired while one of
          those is open would render invisibly underneath it. FullWindowOverlay
          is react-native-screens' own escape hatch for content that must sit
          above every presented screen; Android doesn't have this stacking
          problem, so it just gets the plain overlay. */}
      {Platform.OS === 'ios' ? (
        <FullWindowOverlay>{overlay}</FullWindowOverlay>
      ) : (
        overlay
      )}
    </ToastContext.Provider>
  );
}
