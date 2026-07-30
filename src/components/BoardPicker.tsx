import BottomSheet, { BottomSheetView } from '@/components/ui/bottom-sheet';
import { SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { useTheme } from '@/hooks/use-theme';
import { useBoardStore } from '@/store/board';
import { ScrollView, Text, View } from '@/tw';
import { router } from 'expo-router';
import { Platform } from 'react-native';

interface BoardPickerProps {
  visible: boolean;
  onClose: () => void;
}

export function BoardPicker({ visible, onClose }: BoardPickerProps) {
  const boards = useBoardStore((s) => s.boards);
  const currentBoard = useBoardStore((s) => s.currentBoard);
  const switchBoard = useBoardStore((s) => s.switchBoard);
  const theme = useTheme();

  return (
    <BottomSheet index={visible ? 0 : -1} onClose={onClose} enablePanDownToClose backgroundStyle={{ backgroundColor: Platform.select({ ios: `${theme.background}11`, android: theme.background  }) }} handleComponent={null}>
      <BottomSheetView>
      <ScrollView
        className={Platform.select({ ios: 'px-4 pt-3', default: 'px-4 pb-10' })}
        showsVerticalScrollIndicator={false}
      >
        {/* <SectionTitle first>Select board</SectionTitle> */}
        <SegmentedList>
          {boards.map((board) => (
            <SegmentedRow
              key={board.id}
              leading={
                <View>
                  <Text className="font-medium text-foreground">
                    {board.name}
                  </Text>
                  {board.description ? (
                    <Text className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {board.description}
                    </Text>
                  ) : (
                    <Text className="text-sm text-zinc-400 italic mt-0.5">No description</Text>
                  )}
                </View>
              }
              trailing={
                board.id === currentBoard?.id ? (
                  <Text className="text-sm font-medium" style={{ color: theme.accent }}>✓</Text>
                ) : null
              }
              onPress={async () => {
                await switchBoard(board.id);
                onClose();
              }}
            />
          ))}
        </SegmentedList>
        {currentBoard && (
          <SegmentedList className="mt-3">
            <SegmentedRow onPress={() => {
              onClose();
              requestAnimationFrame(() => router.push('/board-invite' as never));
            }}>
              <Text className="text-center font-medium" style={{ color: theme.accent }}>Invite people to {currentBoard.name}</Text>
            </SegmentedRow>
          </SegmentedList>
        )}
        <SegmentedList className="mt-3">
          <SegmentedRow onPress={() => {
            onClose();
            requestAnimationFrame(() => router.push('/create-board' as never));
          }}>
            <Text className="text-center font-medium" style={{ color: theme.accent }}>+ Create new board</Text>
          </SegmentedRow>
          <SegmentedRow onPress={() => {
            onClose();
            requestAnimationFrame(() => router.push('/join' as never));
          }}>
            <Text className="text-center font-medium" style={{ color: theme.accent }}>Join board with code</Text>
          </SegmentedRow>
        </SegmentedList>
      </ScrollView>
      </BottomSheetView>
    </BottomSheet>
  );
}
