import { useToast } from '@/components/Toast';
import { Chevron, SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { useHeaderGlobalStyle } from '@/hooks/use-header-background';
import { parseDjangoError } from '@/lib/api';
import { haptics } from '@/lib/haptics';
import { useBoardStore } from '@/store/board';
import { ScrollView, Text, View } from '@/tw';
import { BlurTargetView } from 'expo-blur';
import { router, Stack } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Platform, View as RNView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function BoardSettingsScreen() {
  const currentBoard = useBoardStore((s) => s.currentBoard);
  const boardCount = useBoardStore((s) => s.boards.length);
  const leaveBoard = useBoardStore((s) => s.leaveBoard);
  const insets = useSafeAreaInsets();
  const blurTargetRef = useRef<RNView>(null);
  const headerStyle = useHeaderGlobalStyle(blurTargetRef);
  const headerHeight = useHeaderHeight();
  const { show: showToast } = useToast();
  const [isLeaving, setIsLeaving] = useState(false);

  function handleLeave() {
    if (!currentBoard) return;
    Alert.alert(
      'Leave Board',
      `You'll lose access to "${currentBoard.name}" and its expenses until someone invites you back.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Leave',
          style: 'destructive',
          onPress: async () => {
            setIsLeaving(true);
            try {
              await leaveBoard();
              haptics.success();
              router.back();
            } catch (err) {
              haptics.error();
              showToast(parseDjangoError(err), 'error');
            } finally {
              setIsLeaving(false);
            }
          },
        },
      ],
    );
  }

  return (
    <BlurTargetView ref={blurTargetRef} style={{ flex: 1 }}>
      <Stack.Screen
        options={{
          headerShown: true,
          headerLargeTitleEnabled: false,
          headerTitleAlign: 'center',
          title: 'Board',
          ...headerStyle,
        }}
      />
      <ScrollView
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          padding: 16,
          paddingTop: Platform.OS === 'android' ? headerHeight + 16 : 16,
          paddingBottom: insets.bottom + 32,
        }}
        showsVerticalScrollIndicator={false}
      >
        {currentBoard && (
          <>
            <SegmentedList className="mb-3">
              <SegmentedRow
                leading={<Text className="text-foreground">Name</Text>}
                trailing={
                  <Text className="text-foreground-secondary">{currentBoard.name}</Text>
                }
              />
              <SegmentedRow
                leading={<Text className="text-foreground">Description</Text>}
                trailing={
                  <Text className="text-foreground-secondary max-w-[160px]" numberOfLines={1}>
                    {currentBoard.description ?? 'n/a'}
                  </Text>
                }
              />
              <SegmentedRow
                leading={<Text className="text-foreground">Members</Text>}
                trailing={
                  <Text className="text-foreground-secondary">{currentBoard.users.length}</Text>
                }
              />
              <SegmentedRow
                leading={<Text className="text-foreground">Invite Users</Text>}
                trailing={<Chevron />}
                onPress={() => router.push('/board-invite' as never)}
              />
            </SegmentedList>

            {boardCount > 1 && (
              <SegmentedList>
                <SegmentedRow onPress={handleLeave} destructive centerContent disabled={isLeaving}>
                  {isLeaving ? (
                    <ActivityIndicator size="small" />
                  ) : (
                    <Text className="text-red-500 font-medium">Leave board</Text>
                  )}
                </SegmentedRow>
              </SegmentedList>
            )}
          </>
        )}
      </ScrollView>
    </BlurTargetView>
  );
}
