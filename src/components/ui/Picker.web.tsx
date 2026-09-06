import { useTheme } from '@/hooks/use-theme';
import { darkenForWhiteText } from '@/lib/color';
import { Pressable, Text, View } from '@/tw';
import type { StyleProp, ViewStyle } from 'react-native';

interface PickerProps<T extends string> {
  options: { label: string; value: T }[];
  value: T;
  onChange: (value: T) => void;
  enabled?: boolean;
  style?: StyleProp<ViewStyle>;
  tintColor?: string;
  /** Text color for unselected segments (selected segment always uses white). */
  textColor?: string;
}

/**
 * Material 3 segmented buttons drawn in plain views — the same look the
 * Android branch gets from Compose, since the web has no native control to
 * hand this to.
 */
export function Picker<T extends string>({
  options,
  value,
  onChange,
  enabled = true,
  style,
  tintColor,
  textColor,
}: PickerProps<T>) {
  const theme = useTheme();
  const activeColor = darkenForWhiteText(tintColor ?? theme.accent);
  const outline = `${theme.textSecondary}66`;

  return (
    <View
      className="flex-row overflow-hidden rounded-full"
      style={[{ borderWidth: 1, borderColor: outline, opacity: enabled ? 1 : 0.4 }, style]}
    >
      {options.map((opt, index) => {
        const selected = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            disabled={!enabled}
            onPress={() => onChange(opt.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected, checked: selected }}
            className="flex-1 items-center justify-center px-3 py-2.5"
            style={({ pressed }) => ({
              backgroundColor: selected ? activeColor : pressed ? `${theme.text}14` : 'transparent',
              borderLeftWidth: index === 0 ? 0 : 1,
              borderLeftColor: outline,
            })}
          >
            <Text
              className="text-sm font-medium"
              numberOfLines={1}
              style={{ color: selected ? '#ffffff' : (textColor ?? theme.text) }}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
