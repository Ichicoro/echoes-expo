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
      {items.map((child, i) => {
        const prev = items[i - 1];
        // Between two rows where either is selected, the divider takes that row's
        // highlight color so the selection reads as one unbroken block. It stays
        // mounted and only changes color — unmounting it would collapse its 1px of
        // height and shift every row below on selection.
        type RowProps = { selected?: boolean; selectedColor?: string };
        const selectedNeighbor = [prev, child].find(
          (n) => isValidElement(n) && (n.props as RowProps).selected,
        );
        const bridgeColor =
          i > 0 && isValidElement(selectedNeighbor)
            ? (selectedNeighbor.props as RowProps).selectedColor
            : undefined;
        return (
          <React.Fragment key={i}>
            {i > 0 && (
              <View
                className={bridgeColor ? 'h-px' : 'h-px bg-black/8 dark:bg-black/8'}
                style={bridgeColor ? { backgroundColor: bridgeColor } : undefined}
              />
            )}
            {child}
          </React.Fragment>
        );
      })}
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
  selected?: boolean;
  selectedColor?: string;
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
  selected,
  selectedColor,
}: SegmentedRowProps) {
  const inner = (
    <View
      className={`flex-row items-center px-4 py-3 min-h-[44px] ${
        selected ? '' : 'bg-background-element'
      } ${disabled ? 'opacity-40' : ''}`}
      style={selected ? { backgroundColor: selectedColor } : undefined}
    >
      {leading && (
        <View className="flex-1 flex-row items-center">
          {typeof leading === 'string' ? (
            <Text
              className={`${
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
        <View className={`flex-1 ${centerContent ? 'items-center' : 'items-left'}`}>
          {children}
        </View>
      )}
      {trailing && <View className="ml-2 items-end">{trailing}</View>}
    </View>
  );

  if ((onPress || onLongPress) && !disabled) {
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
  return (
    <SymbolView
      name={{ ios: "chevron.right", android: "chevron_forward" }}
      size={Platform.select({ ios: 14, android: 18 })}
      tintColor={color ?? '#999'}
      style={{ opacity: 0.5 }}
    />
  );
}

export function SectionTitle({ children, first }: { children: string; first?: boolean }) {
  return (
    <Text
      className={`text-sm font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400 ${
        first ? 'mb-3' : 'mt-5 mb-3'
      } px-1`}
    >
      {children}
    </Text>
  );
}
