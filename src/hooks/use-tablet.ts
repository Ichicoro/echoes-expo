import { useCallback, useState } from 'react';
import {
  Platform,
  useWindowDimensions,
  type LayoutChangeEvent,
  type ViewStyle,
} from 'react-native';

/**
 * How wide content is allowed to grow on a tablet. Phones are already narrower
 * than this, so the cap only ever bites on a big screen.
 */
export const TABLET_CONTENT_MAX_WIDTH = 620;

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
  const [containerWidth, setContainerWidth] = useState<number | null>(null);

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width } = event.nativeEvent.layout;
    setContainerWidth((current) => (current === width ? current : width));
  }, []);

  if (!isTablet) {
    return { contentContainerStyle: { paddingStart: 16 }, onLayout };
  }

  // Until the first layout lands there is nothing to centre against, so fall
  // back to the plain tablet gutter.
  const paddingHorizontal =
    containerWidth === null
      ? TABLET_MIN_CONTENT_PADDING
      : Math.max(
          TABLET_MIN_CONTENT_PADDING,
          (containerWidth - TABLET_CONTENT_MAX_WIDTH) / 2,
        );

  return { contentContainerStyle: { paddingHorizontal }, onLayout };
}
