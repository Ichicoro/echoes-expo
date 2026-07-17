import { Pressable, Text, View } from '@/tw';
import { SymbolView } from 'expo-symbols';
import React, { Children, isValidElement } from 'react';
import { Platform } from 'react-native';

interface SegmentedListProps {
  children: React.ReactNode;
  className?: string;
}

export function SegmentedList({ children, className }: SegmentedListProps) {
  const items = Children.toArray(children).filter(isValidElement);
  return (
    <View
      className={`rounded-[20px] overflow-hidden ${className ?? ''}`}
      style={{ borderCurve: 'continuous' }}
    >
      {items.map((child, i) => (
        <React.Fragment key={i}>
          {i > 0 && <View className="h-px bg-black/8 dark:bg-black/8" />}
          {child}
        </React.Fragment>
      ))}
    </View>
  );
}

interface SegmentedRowProps {
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  children?: React.ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  destructive?: boolean;
  centerContent?: boolean;
}

export function SegmentedRow({
  leading,
  trailing,
  children,
  onPress,
  onLongPress,
  disabled,
  destructive,
  centerContent,
}: SegmentedRowProps) {
  const inner = (
    <View
      className={`flex-row items-center px-4 py-3 min-h-[44px] bg-background-element ${
        disabled ? 'opacity-40' : ''
      }`}
    >
      {leading && (
        <View className="flex-1 flex-row items-center">
          {typeof leading === 'string' ? (
            <Text
              className={`text-base ${
                destructive ? 'text-red-500 dark:text-red-400' : 'text-foreground'
              }`}
            >
              {leading}
            </Text>
          ) : (
            leading
          )}
        </View>
      )}
      {children && (
        <View className={`flex-1 ${centerContent ? 'items-center' : ''}`}>
          {children}
        </View>
      )}
      {trailing && <View className="ml-2 items-end">{trailing}</View>}
    </View>
  );

  if (onPress || onLongPress) {
    return (
      <Pressable
        onPress={disabled ? undefined : onPress}
        onLongPress={disabled ? undefined : onLongPress}
        android_ripple={{ color: 'rgba(0,0,0,0.08)' }}
        style={({ pressed }) => [{ opacity: pressed && Platform.OS === 'ios' ? 0.6 : 1 }]}
      >
        {inner}
      </Pressable>
    );
  }
  return inner;
}

export function Chevron({ color }: { color?: string }) {
  if (Platform.OS === 'ios') {
    return (
      <SymbolView
        name="chevron.right"
        size={14}
        tintColor={color ?? '#999'}
        style={{ opacity: 0.5 }}
      />
    );
  }
  return <Text style={{ color: color ?? '#999', fontSize: 16, opacity: 0.5 }}>›</Text>;
}

export function SectionTitle({ children, first }: { children: string; first?: boolean }) {
  return (
    <Text
      className={`text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 ${
        first ? 'mb-3' : 'mt-5 mb-3'
      } px-1`}
    >
      {children}
    </Text>
  );
}
