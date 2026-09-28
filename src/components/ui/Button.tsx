import { useTheme } from '@/hooks/use-theme';
import { Pressable, Text } from '@/tw';
import clsx from 'clsx';
import { Platform } from 'react-native';

interface ButtonProps {
  onPress?: () => void;
  disabled?: boolean;
  children: React.ReactNode;
  variant?: 'primary' | 'secondary' | 'destructive' | 'light';
}

export function Button({ onPress, disabled, children, variant = 'primary' }: ButtonProps) {
  const theme = useTheme();

  const style = variant === 'primary' ? { backgroundColor: theme.accent } : undefined;

  return (
    <Pressable
      className={clsx(
        'rounded-[20px] min-h-[44px] py-3 items-center justify-center',
        variant === 'secondary' && 'bg-foreground/10',
        variant === 'light' && 'bg-background-element',
        variant === 'destructive' && 'bg-red-500/10',
        Platform.OS !== 'android' && !disabled && 'active:opacity-60',
        disabled && 'opacity-50',
      )}
      style={style}
      onPress={onPress}
      disabled={disabled}
      android_ripple={Platform.OS === 'android' ? {} : undefined}
    >
      {typeof children === 'string' ? (
        <Text
          className={clsx('font-medium', {
            'text-red-500': variant === 'destructive',
            'text-foreground': variant === 'secondary',
          })}
          style={
            variant === 'primary'
              ? { color: theme.onAccent }
              : variant === 'light'
                ? { color: theme.accent }
                : undefined
          }
        >
          {children}
        </Text>
      ) : (
        children
      )}
    </Pressable>
  );
}
