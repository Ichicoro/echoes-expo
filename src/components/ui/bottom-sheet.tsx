// iOS/web default. Android gets bottom-sheet.android.tsx instead — @expo/ui's
// native Android bottom sheet has a known touch-registration bug (only
// reproduces on real devices, not emulators) that gorhom's pure-JS
// implementation doesn't share.
import { ElevatedSurface } from '@/components/theme-variables-provider';
import { useTheme } from '@/hooks/use-theme';
import { ScrollView } from '@/tw';
import ExpoBottomSheet, { type BottomSheetProps } from '@expo/ui/community/bottom-sheet';
import type { ComponentProps, ComponentRef } from 'react';
import { forwardRef, useMemo, useState } from 'react';
import { Keyboard, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export { BottomSheetView } from '@expo/ui/community/bottom-sheet';
export type { BottomSheetMethods, BottomSheetProps } from '@expo/ui/community/bottom-sheet';

// The sheet's background is resolved here instead of taken from the caller's `backgroundStyle`:
// callers read the theme from the page, and iOS sheets use the elevated colors.
export default function BottomSheet({ backgroundStyle, children, ...props }: BottomSheetProps) {
  const { background } = useTheme({ elevated: true });
  const sheetBackground = useMemo(
    () => [backgroundStyle, { backgroundColor: background }],
    [backgroundStyle, background]
  );
  return (
    <ExpoBottomSheet {...props} backgroundStyle={sheetBackground}>
      <ElevatedSurface>{children}</ElevatedSurface>
    </ExpoBottomSheet>
  );
}

// Room kept above the sheet: the system leaves a gap between the status bar and
// the tallest sheet, so content sized right up to the safe area would be clipped.
const SHEET_TOP_GAP = 24;

// The last software keyboard height seen, for sheets that reserve room for it.
// Read at render rather than tracked as state on purpose (see reserveKeyboard).
let lastKeyboardHeight = 0;
Keyboard.addListener('keyboardWillShow', (e) => {
  lastKeyboardHeight = e.endCoordinates.height;
});
// Before any keyboard has shown: a little over a typical phone keyboard's share of
// the screen, so the first guess errs towards a slightly shorter sheet.
const KEYBOARD_ESTIMATE_RATIO = 0.42;

type BottomSheetScrollViewProps = ComponentProps<typeof ScrollView> & {
  /**
   * For sheets with a text field: keep the sheet short enough to fit above the
   * keyboard from the start. UIKit lifts a content-sized sheet above the keyboard
   * (its top goes off-screen if the two don't fit), and resizing it while the
   * keyboard is up drops that lift, leaving the sheet behind the keyboard; so the
   * room is reserved up front instead of following the keyboard. iOS only.
   */
  reserveKeyboard?: boolean;
};

// A fit-to-contents sheet measures its content at full height, so a plain
// ScrollView inside it grows to fit every row and never scrolls; the sheet then
// clips whatever doesn't fit on screen. Capping the height at what the sheet can
// show makes long lists (categories, payers, boards) scroll instead. The sheet
// adds the bottom safe area below its content, so that comes off the cap too —
// but once the list is capped, it runs on into that strip (negative margin, with
// a matching content inset so the last row can still scroll clear of the home
// indicator) instead of stopping short above an empty band.
// The cap sits on a wrapper (the ScrollView shrinks to fit it by default) because
// an inline style on the className-aware ScrollView drops its className styles.
// Android's sheet does its own capping and reports the scroll offset, hence its own file.
export const BottomSheetScrollView = forwardRef<
  ComponentRef<typeof ScrollView>,
  BottomSheetScrollViewProps
>(function BottomSheetScrollView({ reserveKeyboard = false, onContentSizeChange, ...props }, ref) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const keyboard = reserveKeyboard
    ? lastKeyboardHeight || Math.round(height * KEYBOARD_ESTIMATE_RATIO)
    : 0;
  // Room the content can run on into below the cap: the home-indicator strip,
  // unless the keyboard will be covering it.
  const bottomStrip = reserveKeyboard ? 0 : insets.bottom;
  const maxHeight = height - insets.top - Math.max(keyboard, insets.bottom) - SHEET_TOP_GAP;
  const [contentHeight, setContentHeight] = useState(0);
  const capped = contentHeight > maxHeight;
  // Only as tall as the content, so a list that just fits once it has the bottom
  // strip too doesn't scroll at all; the inset is only for one that still overflows,
  // and only then could it scroll into empty space past its end.
  const frameHeight = Math.min(contentHeight, maxHeight + bottomStrip);
  const overflows = contentHeight > maxHeight + bottomStrip;
  return (
    <View
      style={
        capped
          ? { height: frameHeight, marginBottom: maxHeight - frameHeight }
          : { maxHeight }
      }
    >
      <ScrollView
        ref={ref}
        {...props}
        contentInset={overflows ? { bottom: bottomStrip } : undefined}
        scrollIndicatorInsets={overflows ? { bottom: bottomStrip } : undefined}
        onContentSizeChange={(w, h) => {
          setContentHeight(h);
          onContentSizeChange?.(w, h);
        }}
      />
    </View>
  );
});
