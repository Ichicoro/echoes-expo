import { useTheme } from '@/hooks/use-theme';
import { Stack } from 'expo-router';
import { useVerticalBarEdge } from 'expo-vertical-bar';
import { memo, useCallback, useEffect, useRef } from 'react';

/**
 * Whether the system has a vertical bar (iPhone Duo's side bar). Screens use it to swap their
 * custom `headerLeft`/`headerRight` for {@link VerticalBarHeaderActions}: UIKit moves plain bar
 * button items into the vertical bar, but a custom view (any React header component) always stays
 * in the horizontal bar.
 */
export function useHasVerticalBar(): boolean {
  return useVerticalBarEdge() != null;
}

/**
 * A form screen's close and submit actions as native bar button items, for screens where
 * {@link useHasVerticalBar} is true. Icons rather than text — the vertical bar is a column of
 * glyphs — with the label kept for VoiceOver.
 *
 * A native item can only show a symbol, not an ActivityIndicator (a custom view would drop out of
 * the vertical bar), so a pending submit swaps the checkmark for the `progress.indicator` glyph and
 * disables the button. Stack.Toolbar exposes no symbol effects; the spin comes from
 * patches/react-native-screens@4.30.1.patch, which animates that one symbol natively.
 */
export function VerticalBarHeaderActions({
  onClose,
  closeLabel,
  submit,
}: {
  onClose?: () => void;
  closeLabel?: string;
  submit?: { label: string; onPress: () => void; disabled?: boolean; loading?: boolean };
}) {
  // Stack.Toolbar pushes new header options whenever its children change, and every push rebuilds
  // the native bar items — which, in the vertical bar, shifts the screen's layout. The callers'
  // handlers are new on every render (every keystroke in a form), so they're read through refs
  // here and only the values that actually change what's drawn reach the memoized toolbar.
  //
  // The refs are written in an effect rather than during render: a render React discards (a
  // concurrent retry, a suspended sibling) would otherwise still have mutated them. Committing the
  // write means the value can only ever go stale between render and commit, and these are read
  // from a native button press, which cannot land in that window.
  const closeRef = useRef(onClose);
  const submitRef = useRef(submit?.onPress);
  useEffect(() => {
    closeRef.current = onClose;
    submitRef.current = submit?.onPress;
  });
  const handleClose = useCallback(() => closeRef.current?.(), []);
  const handleSubmit = useCallback(() => submitRef.current?.(), []);

  return (
    <Toolbars
      onClose={onClose ? handleClose : undefined}
      closeLabel={closeLabel}
      onSubmit={submit ? handleSubmit : undefined}
      submitLabel={submit?.label}
      submitDisabled={submit?.disabled}
      submitLoading={submit?.loading}
    />
  );
}

const Toolbars = memo(function Toolbars({
  onClose,
  closeLabel,
  onSubmit,
  submitLabel,
  submitDisabled,
  submitLoading,
}: {
  onClose?: () => void;
  closeLabel?: string;
  onSubmit?: () => void;
  submitLabel?: string;
  submitDisabled?: boolean;
  submitLoading?: boolean;
}) {
  const theme = useTheme();
  return (
    <>
      {onClose && (
        <Stack.Toolbar placement="left">
          <Stack.Toolbar.Button icon="xmark" accessibilityLabel={closeLabel} onPress={onClose} />
        </Stack.Toolbar>
      )}
      {onSubmit && (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button
            icon={submitLoading ? 'progress.indicator' : 'checkmark'}
            accessibilityLabel={submitLabel}
            variant="prominent"
            tintColor={theme.accent}
            disabled={submitDisabled || submitLoading}
            onPress={onSubmit}
          />
        </Stack.Toolbar>
      )}
    </>
  );
});
