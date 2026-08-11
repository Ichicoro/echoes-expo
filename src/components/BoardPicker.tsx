import BottomSheet, { BottomSheetView } from '@/components/ui/bottom-sheet';
import { SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { useTheme } from '@/hooks/use-theme';
import { useBoardStore } from '@/store/board';
import { ScrollView, Text, View } from '@/tw';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';

interface BoardPickerProps {
  visible: boolean;
  onClose: () => void;
}

export function BoardPicker({ visible, onClose }: BoardPickerProps) {
  const { t } = useTranslation('board');
  const boards = useBoardStore((s) => s.boards);
  const currentBoard = useBoardStore((s) => s.currentBoard);
  const switchBoard = useBoardStore((s) => s.switchBoard);
  const theme = useTheme();

  return (
    <BottomSheet index={visible ? 0 : -1} onClose={onClose} enablePanDownToClose backgroundStyle={{ backgroundColor: theme.background }} handleComponent={null}>
      <BottomSheetView>
      <ScrollView
        className={Platform.select({ ios: 'px-4 pt-4', default: 'px-4 pb-10' })}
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
                    <Text className="text-sm text-zinc-400 italic mt-0.5">{t('settings.noDescription')}</Text>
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
              <Text className="text-center font-medium" style={{ color: theme.accent }}>
                {t('picker.invitePeople', { boardName: currentBoard.name })}
              </Text>
            </SegmentedRow>
          </SegmentedList>
        )}
        <SegmentedList className="mt-3">
          <SegmentedRow onPress={() => {
            onClose();
            requestAnimationFrame(() => router.push('/create-board' as never));
          }}>
            <Text className="text-center font-medium" style={{ color: theme.accent }}>{t('picker.createNew')}</Text>
          </SegmentedRow>
          <SegmentedRow onPress={() => {
            onClose();
            requestAnimationFrame(() => router.push('/join' as never));
          }}>
            <Text className="text-center font-medium" style={{ color: theme.accent }}>{t('picker.joinWithCode')}</Text>
          </SegmentedRow>
        </SegmentedList>
      </ScrollView>
      </BottomSheetView>
    </BottomSheet>
  );
}
