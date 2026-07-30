import { createContext, useContext, type ReactNode } from 'react';
import { useAnimatedKeyboard, type SharedValue } from 'react-native-reanimated';

const KeyboardHeightContext = createContext<SharedValue<number> | null>(null);

// A screen can mount several bottom sheets at once (e.g. ExpenseForm's category,
// payer, and add-category sheets). Each one previously called
// useAnimatedKeyboard() independently, which meant several separate native
// keyboard listeners fighting over the same Android soft-input state —
// plausibly the cause of a one-time open/close flash and a hardware keyboard
// spuriously popping the software keyboard back up. One shared instance here,
// consumed by every sheet via useKeyboardHeight(), avoids that entirely.
export function KeyboardHeightProvider({ children }: { children: ReactNode }) {
  const keyboard = useAnimatedKeyboard();
  return (
    <KeyboardHeightContext.Provider value={keyboard.height}>
      {children}
    </KeyboardHeightContext.Provider>
  );
}

export function useKeyboardHeight() {
  const height = useContext(KeyboardHeightContext);
  if (!height) {
    throw new Error('useKeyboardHeight must be used within a KeyboardHeightProvider');
  }
  return height;
}
