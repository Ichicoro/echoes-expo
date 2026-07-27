import { EditFieldSheet } from '@/components/EditFieldSheet';
import { useToast } from '@/components/Toast';
import { Chevron, SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { useHeaderGlobalStyle } from '@/hooks/use-header-background';
import { useTheme } from '@/hooks/use-theme';
import { parseDjangoError } from '@/lib/api';
import { haptics } from '@/lib/haptics';
import { useBoardStore } from '@/store/board';
import { useUserStore } from '@/store/user';
import { Pressable, ScrollView, Text, View } from '@/tw';
import { userName, type User } from '@/types';
import { Icon } from '@expo/ui';
import { router, Stack } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Platform } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type EditingSheet = 'name' | 'description' | null;

const SHOW_SHARE_BUTTON_HEADER = false

const REMOVE_ACTION_WIDTH = 70;

function RemoveUserAction({ onPress }: { onPress: () => void }) {
  return (
    <View style={{ minWidth: REMOVE_ACTION_WIDTH, backgroundColor: '#fb2c36' }}>
      <Pressable onPress={onPress} className="w-full h-full items-center justify-center">
        <SymbolView
          name={{
            ios: "trash.fill",
            android: "delete",
          }}
          tintColor="white"
          size={24}
        />
      </Pressable>
    </View>
  );
}

function UserRow({
  user,
  enabled,
  onRemove,
}: {
  user: User;
  enabled: boolean;
  onRemove: (user: User) => void;
}) {
  const swipeableRef = useRef<SwipeableMethods>(null);

  return (
    <Swipeable
      ref={swipeableRef}
      enabled={enabled}
      overshootRight
      renderRightActions={() => (
        <RemoveUserAction
          onPress={() => {
            swipeableRef.current?.close();
            onRemove(user);
          }}
        />
      )}
    >
      <SegmentedRow>
        <View className="flex-row items-center gap-3">
          <UserAvatar user={user} />
          <Text className="text-foreground">{userName(user)}</Text>
        </View>
      </SegmentedRow>
    </Swipeable>
  );
}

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
  const removeUser = useBoardStore((s) => s.removeUser);
  const currentUser = useUserStore((s) => s.currentUser);
  const insets = useSafeAreaInsets();
  const headerStyle = useHeaderGlobalStyle();
  const { show: showToast } = useToast();
  const [isLeaving, setIsLeaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [editingSheet, setEditingSheet] = useState<EditingSheet>(null);
  const theme = useTheme();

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

  function confirmRemoveUser(user: User) {
    Alert.alert(
      'Remove User',
      `Remove ${userName(user)} from "${currentBoard?.name}"? They'll lose access to this board and its expenses.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              await removeUser(user.id);
              haptics.success();
              showToast(`${userName(user)} removed`, 'success');
            } catch (err) {
              haptics.error();
              showToast(parseDjangoError(err), 'error');
            }
          },
        },
      ],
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
    <View style={{ flex: 1 }}>
      <Stack.Screen
        options={{
          headerShown: true,
          headerLargeTitleEnabled: false,
          headerTitleAlign: 'center',
          headerBackButtonDisplayMode: 'minimal',
          title: 'Board Settings',
          ...headerStyle,
        }}
      />
      {Platform.OS === 'ios' && (
        <Stack.Toolbar placement='left'>
          <Stack.Toolbar.Button icon={"xmark"} />
        </Stack.Toolbar>
      )}
      {SHOW_SHARE_BUTTON_HEADER && (
        <Stack.Toolbar placement='right'>
          <Stack.Toolbar.Button icon={Icon.select({
            android: require('@expo/material-symbols/share.xml'),
            ios: "square.and.arrow.up"
          })} />
        </Stack.Toolbar>
      )}
      <ScrollView
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          padding: 16,
          paddingBottom: insets.bottom + 32,
        }}
        showsVerticalScrollIndicator={false}
      >
        {currentBoard && (
          <>
            <View className="bg-background-element rounded-[20px] p-4 mb-3 flex flex-col items-center justify-center">
              <Text className="text-lg font-basteleur-bold text-center text-foreground">{currentBoard.name}</Text>
              <Text className="text-sm text-foreground-secondary text-center mt-1">
                {currentBoard.description ?? 'No description'}
              </Text>
            </View>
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
            </SegmentedList>
            <SegmentedList className="mb-3">
              {currentBoard.users.map((user) => (
                <UserRow
                  key={user.id}
                  user={user}
                  enabled={
                    currentBoard.users.length > 1
                    && user.id !== currentUser?.id
                    && user.id !== currentBoard.created_by
                  }
                  onRemove={confirmRemoveUser}
                />
              ))}
              <SegmentedRow
                onPress={() => router.push('/board-invite' as never)}
                centerContent
              >
                <Text className="font-medium" style={{ color: theme.accent }}>Invite Users</Text>
              </SegmentedRow>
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
    </View>
  );
}
