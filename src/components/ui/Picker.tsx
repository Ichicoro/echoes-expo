import { SegmentedControl } from '@expo/ui/community/segmented-control';
import type { StyleProp, ViewStyle } from 'react-native';

interface PickerProps<T extends string> {
  options: { label: string; value: T }[];
  value: T;
  onChange: (value: T) => void;
  enabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

/**
 * Horizontal/segmented picker backed by the platform's native control:
 * `UISegmentedControl` on iOS, Material 3 segmented buttons on Android.
 */
export function Picker<T extends string>({
  options,
  value,
  onChange,
  enabled = true,
  style,
}: PickerProps<T>) {
  const selectedIndex = options.findIndex((opt) => opt.value === value);

  return (
    <SegmentedControl
      values={options.map((opt) => opt.label)}
      selectedIndex={selectedIndex === -1 ? undefined : selectedIndex}
      enabled={enabled}
      style={style}
      onChange={(event) => {
        const opt = options[event.nativeEvent.selectedSegmentIndex];
        if (opt) onChange(opt.value);
      }}
    />
  );
}
