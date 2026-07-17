import { SectionTitle, SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { useBoardStore } from '@/store/board';
import { ScrollView, Text, View } from '@/tw';
import BottomSheet, { BottomSheetView } from '@expo/ui/community/bottom-sheet';
import { Platform } from 'react-native';

interface BoardPickerProps {
  visible: boolean;
  onClose: () => void;
}

export function BoardPicker({ visible, onClose }: BoardPickerProps) {
  const boards = useBoardStore((s) => s.boards);
  const currentBoard = useBoardStore((s) => s.currentBoard);
  const switchBoard = useBoardStore((s) => s.switchBoard);

  return (
    <BottomSheet index={visible ? 0 : -1} onClose={onClose} enablePanDownToClose>
      <BottomSheetView>
        <ScrollView
          className={Platform.select({ ios: 'px-4 pt-3', default: 'px-4 mb-3' })}
          showsVerticalScrollIndicator={false}
        >
          <SectionTitle first>Select board</SectionTitle>
          <SegmentedList className="">
            {boards.map((board) => (
              <SegmentedRow
                key={board.id}
                leading={
                  <View>
                    <Text className="text-base font-medium text-foreground">
                      {board.name}
                    </Text>
                    {board.description ? (
                      <Text className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        {board.description}
                      </Text>
                    ) : (
                      <Text className="text-xs text-zinc-400 italic mt-0.5">No description</Text>
                    )}
                  </View>
                }
                trailing={
                  board.id === currentBoard?.id ? (
                    <Text className="text-accent-500 text-sm font-medium">✓</Text>
                  ) : null
                }
                onPress={async () => {
                  await switchBoard(board.id);
                  onClose();
                }}
              />
            ))}
          </SegmentedList>
        </ScrollView>
      </BottomSheetView>
    </BottomSheet>
  );
}
