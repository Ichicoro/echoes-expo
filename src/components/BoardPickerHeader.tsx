import { BoardPicker } from '@/components/BoardPicker';
import { useTheme } from '@/hooks/use-theme';
import { useBoardStore } from '@/store/board';
import { Pressable, Text, View } from '@/tw';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Platform } from 'react-native';

interface BoardPickerHeaderProps {
  title: string;
}

export function BoardPickerHeader({ title }: BoardPickerHeaderProps) {
  const theme = useTheme();
  const [visible, setVisible] = useState(false);
  const currentBoard = useBoardStore((s) => s.currentBoard);

  return (
    <>
      <Pressable
        onPress={() => setVisible(true)}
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

      <BoardPicker visible={visible} onClose={() => setVisible(false)} />
    </>
  );
}
