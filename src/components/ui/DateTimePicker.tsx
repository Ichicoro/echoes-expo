import { useTheme } from '@/hooks/use-theme';
import { useSettingsStore } from '@/store/settings';
import NativeDateTimePicker, { type DateTimePickerProps } from '@expo/ui/community/datetime-picker';
import { createElement } from 'react';
import { Platform } from 'react-native';

export type { DateTimePickerProps } from '@expo/ui/community/datetime-picker';

/**
 * @expo/ui's community picker on native. Its web build renders nothing, so
 * on web this is the browser's own date/time input — the closest thing the
 * web has to the native pickers, and on phones it opens the platform one.
 */
export default function DateTimePicker(props: DateTimePickerProps) {
  if (Platform.OS !== 'web') return <NativeDateTimePicker {...props} />;
  return <WebDateTimeInput {...props} />;
}

const pad = (n: number) => String(n).padStart(2, '0');

function toInputValue(date: Date, mode: DateTimePickerProps['mode']) {
  const d = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const t = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  return mode === 'time' ? t : mode === 'datetime' ? `${d}T${t}` : d;
}

function fromInputValue(value: string, previous: Date, mode: DateTimePickerProps['mode']): Date | null {
  if (!value) return null;
  const next = new Date(previous);
  if (mode === 'time') {
    const [h, m] = value.split(':').map(Number);
    next.setHours(h, m, 0, 0);
    return next;
  }
  const [datePart, timePart] = value.split('T');
  const [y, mo, d] = datePart.split('-').map(Number);
  next.setFullYear(y, mo - 1, d);
  if (mode === 'datetime' && timePart) {
    const [h, m] = timePart.split(':').map(Number);
    next.setHours(h, m, 0, 0);
  }
  return next;
}

function WebDateTimeInput({ value, mode = 'date', onValueChange, accentColor, style }: DateTimePickerProps) {
  const theme = useTheme();
  const useSystemFont = useSettingsStore((s) => s.useSystemFont);

  // A raw DOM element: react-native-web is React DOM underneath, so plain
  // camelCase CSS goes straight through.
  return createElement('input', {
    type: mode === 'datetime' ? 'datetime-local' : mode,
    value: toInputValue(value, mode),
    onChange: (e: { target: HTMLInputElement }) => {
      const next = fromInputValue(e.target.value, value, mode);
      if (next && onValueChange) {
        onValueChange(
          { type: 'set', nativeEvent: { timestamp: next.getTime(), utcOffset: -next.getTimezoneOffset() } } as never,
          next,
        );
      }
    },
    style: {
      fontFamily: useSystemFont ? undefined : 'Google Sans Flex Rounded',
      fontSize: 16,
      color: theme.text,
      backgroundColor: theme.backgroundElement,
      border: 'none',
      borderRadius: 12,
      padding: '12px 16px',
      colorScheme: 'light dark',
      accentColor: accentColor ?? theme.accent,
      ...(style as object),
    },
  });
}
