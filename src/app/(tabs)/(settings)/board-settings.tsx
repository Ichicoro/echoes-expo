import { EditFieldSheet } from '@/components/EditFieldSheet';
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

type EditingSheet = 'name' | 'description' | null;

function confirmTwice(
  actionLabel: string,
  firstMessage: string,
  secondMessage: string,
  onConfirm: () => void,
) {
  Alert.alert(`${actionLabel} Board?`, firstMessage, [
    { text: 'Cancel', style: 'cancel' },
    {
      text: actionLabel,
      style: 'destructive',
      onPress: () => {
        Alert.alert(`Are you sure?`, secondMessage, [
          { text: 'Cancel', style: 'cancel' },
          { text: `Yes, ${actionLabel.toLowerCase()}`, style: 'destructive', onPress: onConfirm },
        ]);
      },
    },
  ]);
}

export default function BoardSettingsScreen() {
  const currentBoard = useBoardStore((s) => s.currentBoard);
  const leaveBoard = useBoardStore((s) => s.leaveBoard);
  const deleteBoard = useBoardStore((s) => s.deleteBoard);
  const updateBoard = useBoardStore((s) => s.updateBoard);
  const insets = useSafeAreaInsets();
  const blurTargetRef = useRef<RNView>(null);
  const headerStyle = useHeaderGlobalStyle(blurTargetRef);
  const headerHeight = useHeaderHeight();
  const { show: showToast } = useToast();
  const [isLeaving, setIsLeaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [editingSheet, setEditingSheet] = useState<EditingSheet>(null);

  function handleLeave() {
    if (!currentBoard) return;
    confirmTwice(
      'Leave',
      `You'll lose access to "${currentBoard.name}" and its expenses until someone invites you back.`,
      `This is your last chance to back out of leaving "${currentBoard.name}".`,
      async () => {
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
    );
  }

  function handleDelete() {
    if (!currentBoard) return;
    confirmTwice(
      'Delete',
      `"${currentBoard.name}" and all its expenses will be permanently deleted for everyone.`,
      `This is your last chance to back out — deleting "${currentBoard.name}" cannot be undone.`,
      async () => {
        setIsDeleting(true);
        try {
          await deleteBoard();
          haptics.success();
          router.back();
        } catch (err) {
          haptics.error();
          showToast(parseDjangoError(err), 'error');
        } finally {
          setIsDeleting(false);
        }
      },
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
                  <View className="flex-row items-center gap-2">
                    <Text className="text-foreground-secondary">{currentBoard.name}</Text>
                    <Chevron />
                  </View>
                }
                onPress={() => setEditingSheet('name')}
              />
              <SegmentedRow
                leading={<Text className="text-foreground">Description</Text>}
                trailing={
                  <View className="flex-row items-center gap-2">
                    <Text className="text-foreground-secondary max-w-40" numberOfLines={1}>
                      {currentBoard.description ?? 'n/a'}
                    </Text>
                    <Chevron />
                  </View>
                }
                onPress={() => setEditingSheet('description')}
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

            {currentBoard.users.length > 1 && (
              <SegmentedList className="mb-3">
                <SegmentedRow onPress={handleLeave} destructive centerContent disabled={isLeaving}>
                  {isLeaving ? (
                    <ActivityIndicator size="small" />
                  ) : (
                    <Text className="text-red-500 font-medium">Leave board</Text>
                  )}
                </SegmentedRow>
              </SegmentedList>
            )}

            <SegmentedList>
              <SegmentedRow onPress={handleDelete} destructive centerContent disabled={isDeleting}>
                {isDeleting ? (
                  <ActivityIndicator size="small" />
                ) : (
                  <Text className="text-red-500 font-medium">Delete board</Text>
                )}
              </SegmentedRow>
            </SegmentedList>
          </>
        )}
      </ScrollView>

      {currentBoard && (
        <>
          <EditFieldSheet
            visible={editingSheet === 'name'}
            onClose={() => setEditingSheet(null)}
            title="Name"
            value={currentBoard.name}
            onSave={(value) => updateBoard({ name: value })}
          />

          <EditFieldSheet
            visible={editingSheet === 'description'}
            onClose={() => setEditingSheet(null)}
            title="Description"
            value={currentBoard.description ?? ''}
            multiline
            onSave={(value) => updateBoard({ description: value })}
          />
        </>
      )}
    </BlurTargetView>
  );
}
