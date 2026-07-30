import { useTheme } from '@/hooks/use-theme';
import { useBoardStore } from '@/store/board';
import { useBoardPickerStore } from '@/store/boardPicker';
import { Pressable, Text, View } from '@/tw';
import { SymbolView } from 'expo-symbols';
import { Platform } from 'react-native';

interface BoardPickerHeaderProps {
  title: string;
}

// The actual <BoardPicker> sheet is rendered from the screen body (see
// (tabs)/(expenses)/index.tsx and (tabs)/(statistics)/index.tsx), not here —
// see useBoardPickerStore for why.
export function BoardPickerHeader({ title }: BoardPickerHeaderProps) {
  const theme = useTheme();
  const currentBoard = useBoardStore((s) => s.currentBoard);
  const open = useBoardPickerStore((s) => s.open);

  return (
    <Pressable
      onPress={open}
      hitSlop={8}
      className="items-center active:opacity-60"
    >

      <Text className="text-xl font-semibold text-foreground font-basteleur-bold">{title}</Text>
      {currentBoard && (
        <View className="flex-row items-center gap-1">
          <Text className="text-sm" style={{ color: theme.accent }}>{currentBoard.name}</Text>
          {Platform.OS === 'ios' ? (
            <SymbolView name="chevron.down" size={9} tintColor={theme.accent} />
          ) : (
            <Text className="text-[10px]" style={{ color: theme.accent }}>▾</Text>
          )}
        </View>
      )}
    </Pressable>
  );
}
