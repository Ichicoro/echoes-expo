import { useContext } from 'react';
import { Platform, StyleSheet, Text } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { RowHighlightedContext } from '@/components/ui/SegmentedList';
import { useTheme } from '@/hooks/use-theme';
import { mixHex } from '@/lib/color';
import { View } from '@/tw';
import type { ExpenseCategory } from '@/types';

interface CategoryIconProps {
  category: ExpenseCategory | null | undefined;
  size?: number;
}

const WAVES = 8;
/** How far the valleys dip below the peaks, as a fraction of the radius. */
const WAVE_DEPTH = 0.13;

/**
 * iOS lays an emoji out in a system font box that's wider than the glyph and draws it at the
 * left, so centering the box leaves the emoji off-center. In points: measured on screenshots,
 * the gap stays about the same from 16pt to 32pt emojis.
 */
const EMOJI_SHIFT = Platform.OS === 'ios' ? 0.6 : 0;

/** A circle whose radius follows a cosine, in a 100x100 box, with a peak at the top. */
const WAVY_CIRCLE_PATH = (() => {
  const steps = WAVES * 20;
  const points = Array.from({ length: steps }, (_, i) => {
    const angle = (i / steps) * Math.PI * 2;
    const radius = 50 * (1 - (WAVE_DEPTH / 2) * (1 - Math.cos(WAVES * angle)));
    const x = 50 + radius * Math.sin(angle);
    const y = 50 - radius * Math.cos(angle);
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  });
  return `M${points.join('L')}Z`;
})();

interface EmojiBadgeProps {
  emoji: string;
  size: number;
  fontSize?: number;
  /** Defaults to the theme's selected background, shifted along with the row while it's pressed. */
  color?: string;
}

/** An emoji centered on a wavy circle. */
export function EmojiBadge({ emoji, size, fontSize = size * 0.4, color }: EmojiBadgeProps) {
  const theme = useTheme();
  const highlighted = useContext(RowHighlightedContext);
  // Twice the mix of `rowBackground`, to keep the badge a step off the pressed row.
  const defaultColor = highlighted
    ? mixHex(theme.backgroundSelected, theme.text, 0.16)
    : theme.backgroundSelected;
  return (
    <View style={{ width: size, height: size }} className="items-center justify-center">
      <Svg width={size} height={size} viewBox="0 0 100 100" style={StyleSheet.absoluteFill}>
        <Path d={WAVY_CIRCLE_PATH} fill={color ?? defaultColor} />
      </Svg>
      {/* React Native's own Text: the app font and its tracking would each move the emoji. */}
      <Text style={{ fontSize, transform: [{ translateX: EMOJI_SHIFT }] }}>{emoji}</Text>
    </View>
  );
}

export function CategoryIcon({ category, size = 40 }: CategoryIconProps) {
  return <EmojiBadge emoji={category?.emoji ?? '💰'} size={size} />;
}
