import { SymbolView } from '@/components/ui/SymbolView';
import { useTheme } from '@/hooks/use-theme';
import { mixHex } from '@/lib/color';
import { Pressable, Text, View } from '@/tw';
import React, { Children, createContext, isValidElement } from 'react';
import { Platform, PlatformColor, View as RNView, StyleSheet, type ViewStyle } from 'react-native';

interface SegmentedListProps {
  children: React.ReactNode;
  className?: string;
}

/** Material's grouped list: separate cards, large radius on the group's outer corners
 *  and a small one on the interior ones, with a hairline of space between rows. */
const ANDROID_OUTER_RADIUS = 20;
const ANDROID_INNER_RADIUS = 8;
const ANDROID_ROW_GAP = 3;

const GROUP_RADIUS = 20;

// Web follows the Material layout too: it has no native iOS list to match, and the gapped
// cards hold up better across arbitrary viewport widths than the single clipped block.
const MATERIAL_LIST = Platform.OS !== 'ios';

/**
 * Corners and spacing for one row of a grouped list, given where it sits in its group.
 * Android rounds and gaps every row into its own card; iOS rounds only the group's ends
 * so the rows read as a single block with dividers between them.
 *
 * Rows are laid out one at a time — inside a list's `renderItem`, or by `SegmentedList` —
 * so the shape has to be derivable from position alone.
 */
export function groupedRowStyle(isFirst: boolean, isLast: boolean): ViewStyle {
  if (MATERIAL_LIST) {
    return {
      overflow: 'hidden',
      marginTop: isFirst ? 0 : ANDROID_ROW_GAP,
      borderTopLeftRadius: isFirst ? ANDROID_OUTER_RADIUS : ANDROID_INNER_RADIUS,
      borderTopRightRadius: isFirst ? ANDROID_OUTER_RADIUS : ANDROID_INNER_RADIUS,
      borderBottomLeftRadius: isLast ? ANDROID_OUTER_RADIUS : ANDROID_INNER_RADIUS,
      borderBottomRightRadius: isLast ? ANDROID_OUTER_RADIUS : ANDROID_INNER_RADIUS,
    };
  }
  return {
    overflow: 'hidden',
    borderCurve: 'continuous',
    borderTopLeftRadius: isFirst ? GROUP_RADIUS : 0,
    borderTopRightRadius: isFirst ? GROUP_RADIUS : 0,
    borderBottomLeftRadius: isLast ? GROUP_RADIUS : 0,
    borderBottomRightRadius: isLast ? GROUP_RADIUS : 0,
  };
}

/** Whether a divider belongs above a row — Android's gap already separates its cards. */
export const showsRowDivider = !MATERIAL_LIST;

/**
 * A row's background, highlighted while pressed the way UIKit's list cells are: lighter than the
 * card in dark mode, grey in light mode. Android shows a ripple instead.
 *
 * A step past `backgroundSelected`, so it doesn't match the fill of an unpressed `EmojiBadge`. The
 * amount lands the untinted colors about on systemGray4, UIKit's own highlight.
 */
export function rowBackground(theme: ReturnType<typeof useTheme>, pressed: boolean): string {
  return pressed && Platform.OS !== 'android'
    ? mixHex(theme.backgroundSelected, theme.text, 0.08)
    : theme.backgroundElement;
}

/** Whether the surrounding row is showing its pressed background, for content with a fill of its own. */
export const RowHighlightedContext = createContext(false);

const SEPARATOR_COLOR = Platform.OS === 'ios' ? PlatformColor('separator') : undefined;

/**
 * The hairline between two iOS rows. The system separator is translucent, so it's drawn over the
 * card color rather than letting the page show through. `color` replaces both.
 */
export function RowDivider({ color }: { color?: string }) {
  const theme = useTheme();
  return (
    <RNView style={{ backgroundColor: color ?? theme.backgroundElement }}>
      <RNView
        style={{
          height: StyleSheet.hairlineWidth,
          backgroundColor: color ? undefined : SEPARATOR_COLOR,
        }}
      />
    </RNView>
  );
}

/**
 * Collects a group's rows, descending into fragments.
 *
 * `Children.toArray` flattens arrays but treats a `<>…</>` as a single child, so rows grouped
 * under one condition — `{isSignup && <><SegmentedRow/><SegmentedRow/></>}` — would count as one
 * item: no divider between them on iOS, and a single clipped card holding both on Android.
 */
function flattenRows(children: React.ReactNode): React.ReactElement[] {
  return Children.toArray(children).flatMap((child) => {
    if (!isValidElement(child)) return [];
    if (child.type === React.Fragment) {
      return flattenRows((child.props as { children?: React.ReactNode }).children);
    }
    return [child];
  });
}

export function SegmentedList({ children, className }: SegmentedListProps) {
  const items = flattenRows(children);

  // Android groups its rows as gapped cards, so there is nothing to clip at the group
  // level and no divider to bridge — each row rounds and clips itself.
  if (MATERIAL_LIST) {
    return (
      <View className={className}>
        {items.map((child, i) => (
          <View key={i} style={groupedRowStyle(i === 0, i === items.length - 1)}>
            {child}
          </View>
        ))}
      </View>
    );
  }

  return (
    <View
      className={`rounded-[20px] overflow-hidden ${className ?? ''}`}
      style={{ borderCurve: 'continuous' }}
    >
      {items.map((child, i) => {
        const prev = items[i - 1];
        // Between two rows where either is selected, the divider takes that row's
        // highlight color so the selection reads as one unbroken block. It stays
        // mounted and only changes color — unmounting it would collapse its
        // height and shift every row below on selection.
        type RowProps = { selected?: boolean; selectedColor?: string };
        const selectedNeighbor = [prev, child].find(
          (n) => isValidElement(n) && (n.props as RowProps).selected,
        );
        const bridgeColor =
          i > 0 && isValidElement(selectedNeighbor)
            ? (selectedNeighbor.props as RowProps).selectedColor
            : undefined;
        return (
          <React.Fragment key={i}>
            {i > 0 && <RowDivider color={bridgeColor} />}
            {child}
          </React.Fragment>
        );
      })}
    </View>
  );
}

interface SegmentedRowProps {
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  children?: React.ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  destructive?: boolean;
  centerContent?: boolean;
  selected?: boolean;
  selectedColor?: string;
}

export function SegmentedRow({
  leading,
  trailing,
  children,
  onPress,
  onLongPress,
  disabled,
  destructive,
  centerContent,
  selected,
  selectedColor,
}: SegmentedRowProps) {
  const theme = useTheme();

  // A row holding a native Switch is 32dp of switch plus the padding; every other Android
  // row matches that so the list keeps one rhythm.
  const metrics = MATERIAL_LIST ? 'px-4 py-3 min-h-[56px]' : 'px-4 py-3 min-h-[44px]';

  const renderRow = (pressed: boolean) => (
    <View
      className={`flex-row items-center ${metrics} ${disabled ? 'opacity-40' : ''}`}
      style={{ backgroundColor: selected ? selectedColor : rowBackground(theme, pressed) }}
    >
      {leading && (
        <View className="flex-1 flex-row items-center">
          {typeof leading === 'string' ? (
            <Text
              className={`${
                destructive ? 'text-red-500 dark:text-red-400' : 'text-foreground'
              }`}
            >
              {leading}
            </Text>
          ) : (
            leading
          )}
        </View>
      )}
      {/* No alignment class in the default branch on purpose: content stretches to the
          row's width, which is what fields overlaid with an icon rely on. */}
      {children && (
        <View className={`flex-1 ${centerContent ? 'items-center' : ''}`}>
          {children}
        </View>
      )}
      {trailing && <View className="ml-2 items-end">{trailing}</View>}
    </View>
  );

  if ((onPress || onLongPress) && !disabled) {
    return (
      <Pressable
        onPress={disabled ? undefined : onPress}
        onLongPress={disabled ? undefined : onLongPress}
        // The ripple has to be drawn in the foreground: the row's own opaque background
        // sits above the Pressable's, which is where a background ripple would land. Its
        // color follows the text so it stays visible on a dark surface.
        android_ripple={{ color: `${theme.text}1f`, foreground: true }}
        // A selected row keeps its own color, which its content is chosen to read on, so it
        // fades instead of taking the pressed background.
        style={({ pressed }) => ({
          opacity: pressed && selected && Platform.OS !== 'android' ? 0.6 : 1,
        })}
      >
        {({ pressed }) => (
          <RowHighlightedContext.Provider value={pressed && !selected && Platform.OS !== 'android'}>
            {renderRow(pressed)}
          </RowHighlightedContext.Provider>
        )}
      </Pressable>
    );
  }
  return renderRow(false);
}

export function Chevron({ color }: { color?: string }) {
  return (
    <SymbolView
      name={{ ios: "chevron.right", android: "chevron_forward" }}
      size={Platform.select({ ios: 14, android: 24, default: 18 })}
      tintColor={color ?? '#999'}
      style={{
        opacity: 0.5,
        transform: Platform.OS === 'android' ? [{ translateX: 5 }] : undefined,
      }}
    />
  );
}

/** Marks a row's trailing value as opening a menu of choices, as opposed to `Chevron`'s navigation. */
export function MenuIndicator({ color }: { color?: string }) {
  return (
    <SymbolView
      name={{ ios: "chevron.up.chevron.down", android: "unfold_more" }}
      size={Platform.select({ ios: 14, android: 20, default: 18 })}
      tintColor={color ?? '#999'}
      style={{ opacity: 0.5 }}
    />
  );
}

export function SectionTitle({ children, first }: { children: string; first?: boolean }) {
  return (
    <Text
      className={`text-sm font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 ${
        first ? 'mb-3' : 'mt-5 mb-3'
      } px-1`}
    >
      {children}
    </Text>
  );
}
