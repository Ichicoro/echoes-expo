import { SymbolView, type SymbolViewProps } from '@/components/ui/SymbolView';
import { Pressable, View } from '@/tw';
import { useState } from 'react';

const SWATCH_SIZE = 36;
const MIN_GAP = 12;

/** Curated palette; the first entry (`null`) resets to the theme's default accent. */
const PRESETS: (string | null)[] = [
  null,
  '#517A57',
  '#A195F5',
  '#6C5CE7',
  '#E74C3C',
  '#E67E22',
  '#F1C40F',
  '#2ECC71',
  '#1ABC9C',
  '#3498DB',
  '#E84393',
];

/** Picks the accent from Android's Material You palette rather than from a fixed color. */
export const DYNAMIC_ACCENT = 'dynamic';

export type AccentChoice = string | typeof DYNAMIC_ACCENT | null;

interface AccentColorSwatchesProps {
  value: AccentChoice;
  onChange: (color: AccentChoice) => void;
  defaultColor: string;
  /** The system's current accent, or null where Material You isn't available. */
  dynamicColor?: string | null;
  dynamicLabel?: string;
}

export function AccentColorSwatches({
  value,
  onChange,
  defaultColor,
  dynamicColor,
  dynamicLabel,
}: AccentColorSwatchesProps) {
  // Spread the columns across the full row so the grid doesn't leave a ragged gap on the right;
  // the last row stays left-aligned on the same column grid.
  const [width, setWidth] = useState(0);
  const columns = Math.max(1, Math.floor((width + MIN_GAP) / (SWATCH_SIZE + MIN_GAP)));
  const columnGap =
    width > 0 && columns > 1 ? (width - columns * SWATCH_SIZE) / (columns - 1) : MIN_GAP;

  return (
    <View
      className="w-full flex-row flex-wrap bg-background-element"
      style={{ columnGap, rowGap: MIN_GAP }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {PRESETS.map((color) => (
        <Swatch
          key={color ?? 'default'}
          color={color ?? defaultColor}
          selected={color === value}
          onPress={() => onChange(color)}
        />
      ))}
      {/* Last so the fixed palette keeps its order on devices without dynamic color. */}
      {dynamicColor && (
        <Swatch
          color={dynamicColor}
          selected={value === DYNAMIC_ACCENT}
          onPress={() => onChange(DYNAMIC_ACCENT)}
          accessibilityLabel={dynamicLabel}
          // Filled with the live system color, so it needs a mark of its own to read as
          // "follow the wallpaper" rather than as one more fixed swatch that happens to match.
          icon={{ ios: 'wand.and.stars', android: 'palette' }}
        />
      )}
    </View>
  );
}

interface SwatchProps {
  color: string;
  selected: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
  icon?: SymbolViewProps['name'];
}

function Swatch({ color, selected, onPress, accessibilityLabel, icon }: SwatchProps) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel}>
      <View
        className="w-9 h-9 rounded-full items-center justify-center border border-slate-950/20 dark:border-white/10"
        style={{ backgroundColor: color }}
      >
        {(selected || icon) && (
          <SymbolView
            name={selected ? { ios: 'checkmark', android: 'check' } : icon!}
            size={24}
            tintColor="white"
          />
        )}
      </View>
    </Pressable>
  );
}
