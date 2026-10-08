import { useTheme } from '@/hooks/use-theme';
import { darkenForWhiteText, withAlpha } from '@/lib/color';
import { useSettingsStore } from '@/store/settings';
import { Host, SegmentedButton, SingleChoiceSegmentedButtonRow, Text } from '@expo/ui/jetpack-compose';
import { fillMaxWidth, weight } from '@expo/ui/jetpack-compose/modifiers';
import { Host as SwiftUIHost, Picker as SwiftUIPicker, Text as SwiftUIText } from '@expo/ui/swift-ui';
import {
  background,
  disabled as disabledModifier,
  pickerStyle,
  shapes,
  tag,
} from '@expo/ui/swift-ui/modifiers';
import type { StyleProp, ViewStyle } from 'react-native';
import { Platform } from 'react-native';

// Tints the control's *track*, per tint level — the unselected capsule the segments sit in.
// SwiftUI paints the selected segment's pill itself, and neither `pickerStyle('segmented')` nor
// `.tint` exposes it, so the tint runs behind the whole control and the pill stays neutral. That
// suits a slight tint: the numbers are low because the track sits directly under the labels.
const TRACK_TINT = { subtle: 0.1, medium: 0.16, strong: 0.26 } as const;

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
 *
 * iOS drops the community wrapper as well — it's a thin SwiftUI `Picker` that discards
 * `tintColor` (documented android/web-only) and takes no modifiers, so the same picker is
 * assembled here to leave room for the track tint.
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
  const backgroundTint = useSettingsStore((s) => s.backgroundTint);
  const useSystemFont = useSettingsStore((s) => s.useSystemFont);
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
                <Text
                  color={index === selectedIndex ? 'white' : textColor}
                  style={{
                    fontSize: 14,
                    // Compose text sits outside the tw Text layer, so it needs the app font and
                    // tracking spelled out.
                    fontFamily: useSystemFont ? undefined : 'Google Sans Flex Rounded',
                    letterSpacing: useSystemFont ? undefined : 0.5,
                  }}
                >
                  {opt.label}
                </Text>
              </SegmentedButton.Label>
            </SegmentedButton>
          ))}
        </SingleChoiceSegmentedButtonRow>
      </Host>
    );
  }

  const trackTint =
    backgroundTint === 'off'
      ? null
      : withAlpha(tintColor ?? theme.accent, TRACK_TINT[backgroundTint]);

  return (
    <SwiftUIHost matchContents={{ vertical: true }} style={style} ignoreSafeArea="all">
      <SwiftUIPicker
        label=""
        selection={selectedIndex === -1 ? undefined : selectedIndex}
        onSelectionChange={(index) => {
          const opt = options[index];
          if (opt) onChange(opt.value);
        }}
        modifiers={[
          pickerStyle('segmented'),
          ...(enabled ? [] : [disabledModifier()]),
          ...(trackTint ? [background(trackTint, shapes.capsule())] : []),
        ]}
      >
        {options.map((opt, index) => (
          <SwiftUIText key={opt.value} modifiers={[tag(index)]}>
            {opt.label}
          </SwiftUIText>
        ))}
      </SwiftUIPicker>
    </SwiftUIHost>
  );
}
