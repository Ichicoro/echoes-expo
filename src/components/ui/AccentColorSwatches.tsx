import { Pressable, View } from '@/tw';
import { SymbolView } from 'expo-symbols';

/** Curated palette; the first entry (`null`) resets to the theme's default accent. */
const PRESETS: (string | null)[] = [
  null,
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

interface AccentColorSwatchesProps {
  value: string | null;
  onChange: (color: string | null) => void;
  defaultColor: string;
}

export function AccentColorSwatches({ value, onChange, defaultColor }: AccentColorSwatchesProps) {
  return (
    <View className="flex-row flex-wrap gap-3 bg-background-element">
      {PRESETS.map((color) => {
        const selected = color === value;
        return (
          <Pressable key={color ?? 'default'} onPress={() => onChange(color)}>
            <View
              className="w-9 h-9 rounded-full items-center justify-center border border-slate-950/20 dark:border-white/10"
              style={{ backgroundColor: color ?? defaultColor }}
            >
              {selected && (
                <SymbolView
                  name={{ ios: 'checkmark', android: 'check' }}
                  size={16}
                  tintColor="white"
                />
              )}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
