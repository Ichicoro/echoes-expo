import { useCallback, useState } from 'react';
import {
  Platform,
  useWindowDimensions,
  type LayoutChangeEvent,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * How wide content is allowed to grow on a tablet. Phones are already narrower
 * than this, so the cap only ever bites on a big screen.
 */
export const TABLET_CONTENT_MAX_WIDTH = 620;

/** The side gutter every screen using this hook lays its content out with. */
const CONTENT_PADDING = 16;

/** Padding kept beside the column when the container is too narrow to centre it. */
const TABLET_MIN_CONTENT_PADDING = 32;

/** Google's own breakpoint for a "large screen" layout, in dp. */
const TABLET_MIN_SHORT_SIDE = 600;

// iOS reports the idiom directly; every other platform has to be inferred from
// the window, so this reads the short side (stable across rotation) rather than
// the current width, which a landscape phone would fail.
const interfaceIdiom = (Platform.constants as { interfaceIdiom?: string } | undefined)
  ?.interfaceIdiom;

export function useIsTablet(): boolean {
  const { width, height } = useWindowDimensions();

  if (Platform.OS === 'ios') {
    return interfaceIdiom === 'pad';
  }

  return Math.min(width, height) >= TABLET_MIN_SHORT_SIDE;
}

/**
 * Lays a scroll view's content out in a centred column of at most
 * TABLET_CONTENT_MAX_WIDTH on tablets, and leaves phones untouched. Both
 * halves go on the same scroll view:
 *
 *     const { contentContainerStyle: tabletContentStyle, onLayout } = useTabletContentStyle();
 *     <ScrollView onLayout={onLayout} contentContainerStyle={{ padding: 16, ...tabletContentStyle }} />
 *
 * The column is made with padding on a full-width container rather than a
 * maxWidth on a narrow one, because a narrow container leaves the space beside
 * it outside the scrollable content and a drag starting there wouldn't scroll.
 *
 * The gutter is measured off the scroll view itself rather than the window,
 * because a form sheet — or anything else narrower than the screen — would
 * otherwise be padded as if it had the whole width to give away.
 */
export function useTabletContentStyle(): {
  contentContainerStyle: ViewStyle;
  onLayout: (event: LayoutChangeEvent) => void;
} {
  const isTablet = useIsTablet();
  // Side safe-area insets (a side-mounted status bar / camera, a landscape notch) aren't
  // applied to a scroll view's content by `contentInsetAdjustmentBehavior`, so the gutter
  // has to clear them itself or rows run under the cutout.
  //
  // `useSafeAreaInsets` reports the window's insets wherever it's called, including inside a
  // sheet that sits nowhere near the cutout. So the scroll view's horizontal frame in the
  // window is measured, and each side is only padded by the part of the inset it overlaps.
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const [frame, setFrame] = useState<{ x: number; width: number } | null>(null);
  const containerWidth = frame?.width ?? null;

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const update = (x: number, width: number) =>
      setFrame((current) =>
        current && current.x === x && current.width === width ? current : { x, width },
      );
    const target = event.currentTarget as typeof event.currentTarget | undefined;
    // react-native-web's layout event has no currentTarget; it carries the DOM
    // node on nativeEvent.target instead, which can be measured directly.
    if (!target) {
      const node = (event.nativeEvent as { target?: unknown }).target;
      if (typeof Element !== 'undefined' && node instanceof Element) {
        const rect = node.getBoundingClientRect();
        update(rect.left, rect.width);
      } else {
        update(0, event.nativeEvent.layout.width);
      }
      return;
    }
    // Only a bare view tag (no Fabric element) can't be measured; treat it as full-window.
    if (typeof target === 'number') {
      update(0, event.nativeEvent.layout.width);
      return;
    }
    target.measureInWindow((x, _y, width) => update(x, width));
  }, []);

  // Before the first measurement, assume the common case: a full-window screen, which
  // overlaps the insets entirely. A sheet corrects itself one layout later.
  const sideInsets = frame
    ? {
        left: Math.max(0, insets.left - frame.x),
        right: Math.max(0, insets.right - (windowWidth - (frame.x + frame.width))),
      }
    : { left: insets.left, right: insets.right };

  if (!isTablet) {
    return {
      contentContainerStyle: {
        paddingLeft: CONTENT_PADDING + sideInsets.left,
        paddingRight: CONTENT_PADDING + sideInsets.right,
      },
      onLayout,
    };
  }

  // Until the first layout lands there is nothing to centre against, so fall
  // back to the plain tablet gutter.
  const centredGutter =
    containerWidth === null
      ? TABLET_MIN_CONTENT_PADDING
      : Math.max(
          TABLET_MIN_CONTENT_PADDING,
          (containerWidth - TABLET_CONTENT_MAX_WIDTH) / 2,
        );

  return {
    contentContainerStyle: {
      paddingLeft: Math.max(centredGutter, TABLET_MIN_CONTENT_PADDING + sideInsets.left),
      paddingRight: Math.max(centredGutter, TABLET_MIN_CONTENT_PADDING + sideInsets.right),
    },
    onLayout,
  };
}
