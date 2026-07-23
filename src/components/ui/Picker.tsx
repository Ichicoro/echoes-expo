import { darkenForWhiteText } from '@/lib/color';
import { SegmentedControl } from '@expo/ui/community/segmented-control';
import { Host, SegmentedButton, SingleChoiceSegmentedButtonRow, Text } from '@expo/ui/jetpack-compose';
import { fillMaxWidth, weight } from '@expo/ui/jetpack-compose/modifiers';
import type { StyleProp, ViewStyle } from 'react-native';
import { Platform } from 'react-native';

interface PickerProps<T extends string> {
  options: { label: string; value: T }[];
  value: T;
  onChange: (value: T) => void;
  enabled?: boolean;
  style?: StyleProp<ViewStyle>;
  tintColor?: string;
  /** Text color for unselected segments on Android (selected segment always uses white). */
  textColor?: string;
}

/**
 * Horizontal/segmented picker backed by the platform's native control:
 * `UISegmentedControl` on iOS, Material 3 segmented buttons on Android.
 *
 * The community `SegmentedControl` renders selected-segment labels in black
 * regardless of `tintColor`, which reads poorly against a colored background
 * on Android. Android renders its own segmented buttons instead, darkening
 * `tintColor` just enough to keep white selected-label text legible.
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
  const selectedIndex = options.findIndex((opt) => opt.value === value);

  if (Platform.OS === 'android') {
    const activeContainerColor = tintColor ? darkenForWhiteText(tintColor) : undefined;

    return (
      <Host matchContents={{ vertical: true }} style={style}>
        <SingleChoiceSegmentedButtonRow modifiers={[fillMaxWidth()]}>
          {options.map((opt, index) => (
            <SegmentedButton
              key={opt.value}
              selected={index === selectedIndex}
              onClick={() => enabled && onChange(opt.value)}
              enabled={enabled}
              colors={activeContainerColor ? { activeContainerColor, activeContentColor: 'white' } : undefined}
              modifiers={[weight(1)]}
            >
              <SegmentedButton.Label>
                <Text color={index === selectedIndex ? 'white' : textColor}>{opt.label}</Text>
              </SegmentedButton.Label>
            </SegmentedButton>
          ))}
        </SingleChoiceSegmentedButtonRow>
      </Host>
    );
  }

  return (
    <SegmentedControl
      values={options.map((opt) => opt.label)}
      selectedIndex={selectedIndex === -1 ? undefined : selectedIndex}
      enabled={enabled}
      style={style}
      tintColor={tintColor}
      onChange={(event) => {
        const opt = options[event.nativeEvent.selectedSegmentIndex];
        if (opt) onChange(opt.value);
      }}
    />
  );
}
