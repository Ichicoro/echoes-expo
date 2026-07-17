import { Pressable, Text } from '@/tw';
import { Platform } from 'react-native';

interface HeaderButtonProps {
  onPress?: () => void;
  disabled?: boolean;
  children: React.ReactNode;
  tone?: 'default' | 'emphasized' | 'destructive';
}

export function HeaderButton({ onPress, disabled, children, tone = 'default' }: HeaderButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={Platform.OS === 'ios' ? undefined : 16}
      android_ripple={{ borderless: true, radius: 20 }}
      className={`min-w-9 min-h-9 items-center justify-center px-2 rounded-[10px] ${
        Platform.OS !== 'android' ? 'active:opacity-30' : ''
      } ${disabled ? 'opacity-50' : ''}`}
    >
      {typeof children === 'string' ? (
        <Text
          className={`text-[17px] ${tone === 'emphasized' ? 'font-semibold' : ''} ${
            tone === 'destructive'
              ? 'text-red-500'
              : disabled
                ? 'text-zinc-400'
              : 'text-foreground'
        }`}
      >
        {children}
      </Text> ) : children}
    </Pressable>
  );
}
