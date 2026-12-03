import { CreateCategorySheet } from '@/components/CreateCategorySheet';
import { Alert } from '@/lib/alert';
import { EditFieldSheet } from '@/components/EditFieldSheet';
import { useToast } from '@/components/ToastProvider';
import { UserProfileSheet } from '@/components/UserProfileSheet';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { NativeSwitch } from '@/components/ui/NativeSwitch';
import { Chevron, SectionTitle, SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { useGenderContext } from '@/hooks/use-gender-context';
import { FrostedHeaderFrame, useHeaderGlobalStyle, useScrollAwareHeader } from '@/hooks/use-header-background';
import { useTabletContentStyle } from '@/hooks/use-tablet';
import { useTheme } from '@/hooks/use-theme';
import { parseDjangoError } from '@/lib/api';
import { haptics } from '@/lib/haptics';
import { useBoardStore } from '@/store/board';
import { useUserStore } from '@/store/user';
import { Pressable, ScrollView, Text, View } from '@/tw';
import { ExpenseCategory, userName, type User } from '@/types';
import { Icon } from '@/components/ui/Icon';
import * as Clipboard from 'expo-clipboard';
import { router, Stack } from 'expo-router';
import { SymbolView } from '@/components/ui/SymbolView';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type EditingSheet = 'name' | 'description' | null;

const SHOW_SHARE_BUTTON_HEADER = false

const REMOVE_ACTION_WIDTH = 70;

function RemoveAction({ translation, onPress }: { translation: SharedValue<number>; onPress: () => void }) {
  // The action sits right behind the row, so the row's press fade would let it show through.
  // Only show it once the row has actually moved (same as the expense list's swipe actions).
  const revealStyle = useAnimatedStyle(() => ({ opacity: translation.value < 0 ? 1 : 0 }));
  return (
    <Animated.View style={[{ minWidth: REMOVE_ACTION_WIDTH, backgroundColor: '#fb2c36' }, revealStyle]}>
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
    </Animated.View>
  );
}

function UserRow({
  user,
  enabled,
  onRemove,
  onPress,
  openSwipeableRef,
}: {
  user: User;
  enabled: boolean;
  onRemove: (user: User) => void;
  onPress: (user: User) => void;
  openSwipeableRef: React.RefObject<SwipeableMethods | null>;
}) {
  const swipeableRef = useRef<SwipeableMethods>(null);
  // Same guard as ExpenseCategoryRow: a drag that snaps back shut still
  // reaches the Pressable as a tap on release.
  const isSwiping = useRef(false);

  return (
    <Swipeable
      ref={swipeableRef}
      enabled={enabled}
      overshootRight
      onSwipeableOpenStartDrag={() => {
        isSwiping.current = true;
        if (openSwipeableRef.current && openSwipeableRef.current !== swipeableRef.current) {
          openSwipeableRef.current.close();
        }
        openSwipeableRef.current = swipeableRef.current;
      }}
      onSwipeableCloseStartDrag={() => { isSwiping.current = true; }}
      onSwipeableClose={() => {
        isSwiping.current = false;
        if (openSwipeableRef.current === swipeableRef.current) {
          openSwipeableRef.current = null;
        }
      }}
      renderRightActions={(_progress, translation) => (
        <RemoveAction
          translation={translation}
          onPress={() => {
            swipeableRef.current?.close();
            onRemove(user);
          }}
        />
      )}
    >
      {/* Opaque backing for the iOS press fade, so the row fades to the list colour. */}
      <View className="bg-background-element">
      <SegmentedRow
        onPress={() => {
          if (isSwiping.current) return;
          if (openSwipeableRef.current && openSwipeableRef.current !== swipeableRef.current) {
            openSwipeableRef.current.close();
            openSwipeableRef.current = null;
          }
          onPress(user);
        }}
      >
        <View className="flex-row items-center gap-3">
          <UserAvatar user={user} />
          <Text className="text-foreground">{userName(user)}</Text>
        </View>
      </SegmentedRow>
      </View>
    </Swipeable>
  );
}

function ExpenseCategoryRow({
  category,
  enabled,
  onRemove,
  onEdit,
  openSwipeableRef,
}: {
  category: ExpenseCategory;
  enabled: boolean;
  onRemove: (category: ExpenseCategory) => void;
  onEdit: (category: ExpenseCategory) => void;
  openSwipeableRef: React.RefObject<SwipeableMethods | null>;
}) {
  const { t } = useTranslation('board');
  const swipeableRef = useRef<SwipeableMethods>(null);
  // The underlying Pressable's touch responder isn't reconciled with the
  // swipe pan gesture, so a drag that reveals the trash icon and then snaps
  // back closed (row never actually opens) still lets the Pressable see a
  // tap on release. Suppress onPress for the duration of any drag.
  const isSwiping = useRef(false);

  return (
    <Swipeable
      ref={swipeableRef}
      enabled={enabled}
      overshootRight
      onSwipeableOpenStartDrag={() => {
        isSwiping.current = true;
        if (openSwipeableRef.current && openSwipeableRef.current !== swipeableRef.current) {
          openSwipeableRef.current.close();
        }
        openSwipeableRef.current = swipeableRef.current;
      }}
      onSwipeableCloseStartDrag={() => { isSwiping.current = true; }}
      onSwipeableClose={() => {
        isSwiping.current = false;
        if (openSwipeableRef.current === swipeableRef.current) {
          openSwipeableRef.current = null;
        }
      }}
      renderRightActions={(_progress, translation) => (
        <RemoveAction
          translation={translation}
          onPress={() => {
            swipeableRef.current?.close();
            onRemove(category);
          }}
        />
      )}
    >
      {/* Opaque backing for the iOS press fade, so the row fades to the list colour. */}
      <View className="bg-background-element">
      <SegmentedRow
        onPress={() => {
          if (isSwiping.current) return;
          if (openSwipeableRef.current && openSwipeableRef.current !== swipeableRef.current) {
            openSwipeableRef.current.close();
            openSwipeableRef.current = null;
          }
          onEdit(category);
        }}
        leading={
          <View className="flex-row items-center gap-3">
            <CategoryIcon category={category} />
            <Text className="text-foreground">{category.name}</Text>
          </View>
        }
        trailing={
          <View className="flex-row gap-2 items-center">
            {category.in_use ? (
              <Text className="text-foreground-secondary text-sm">{t('settings.inUse')}</Text>
            ) : undefined}
            <Chevron />
          </View>
        }
      />
      </View>
    </Swipeable>
  );
}

interface ConfirmTwiceStrings {
  cancel: string;
  title: string;
  message: string;
  confirm: string;
  secondTitle: string;
  secondMessage: string;
  secondConfirm: string;
}

function confirmTwice(s: ConfirmTwiceStrings, onConfirm: () => void) {
  Alert.alert(s.title, s.message, [
    { text: s.cancel, style: 'cancel' },
    {
      text: s.confirm,
      style: 'destructive',
      onPress: () => {
        Alert.alert(s.secondTitle, s.secondMessage, [
          { text: s.cancel, style: 'cancel' },
          { text: s.secondConfirm, style: 'destructive', onPress: onConfirm },
        ]);
      },
    },
  ]);
}

// With its last board gone, the `(main)` layout swaps its whole stack for NoBoardsScreen,
// taking this screen with it — there's nothing left to pop, and a back() there would hit
// a navigator that's already unmounted.
function popUnlessLastBoard() {
  if (useBoardStore.getState().boards.length > 0) router.back();
}

export default function BoardSettingsScreen() {
  const { t } = useTranslation('board');
  const genderContext = useGenderContext();
  const currentBoard = useBoardStore((s) => s.currentBoard);
  const leaveBoard = useBoardStore((s) => s.leaveBoard);
  const deleteBoard = useBoardStore((s) => s.deleteBoard);
  const updateBoard = useBoardStore((s) => s.updateBoard);
  const setNotifyOnExpense = useBoardStore((s) => s.setNotifyOnExpense);
  const removeUser = useBoardStore((s) => s.removeUser);
  const deleteExpenseCategory = useBoardStore((s) => s.deleteExpenseCategory);
  const currentUser = useUserStore((s) => s.currentUser);
  const insets = useSafeAreaInsets();
  const headerStyle = useHeaderGlobalStyle();
  const { headerOptions: scrollHeaderOptions, scrollRef, scrollOffset, contentInsetTop } = useScrollAwareHeader();
  const { show: showToast } = useToast();
  const [isLeaving, setIsLeaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [editingSheet, setEditingSheet] = useState<EditingSheet>(null);
  const [showAddCategory, setShowAddCategory] = useState(false);
  const [editingCategory, setEditingCategory] = useState<ExpenseCategory | null>(null);
  const [profileUser, setProfileUser] = useState<User | null>(null);
  const theme = useTheme();
  const openSwipeableRef = useRef<SwipeableMethods | null>(null);
  const { contentContainerStyle: tabletContentStyle, onLayout: onTabletLayout } =
    useTabletContentStyle();

  function handleLeave() {
    if (!currentBoard) return;
    confirmTwice(
      {
        cancel: t('common:cancel'),
        title: t('settings.leave.title'),
        message: t('settings.leave.message', { boardName: currentBoard.name }),
        confirm: t('settings.leave.confirm'),
        secondTitle: t('common:areYouSure', { context: genderContext }),
        secondMessage: t('settings.leave.secondMessage', { boardName: currentBoard.name }),
        secondConfirm: t('settings.leave.secondConfirm'),
      },
      async () => {
        setIsLeaving(true);
        try {
          await leaveBoard();
          haptics.success();
          popUnlessLastBoard();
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
      t('settings.removeUser.title'),
      t('settings.removeUser.message', { userName: userName(user), boardName: currentBoard?.name }),
      [
        { text: t('common:cancel'), style: 'cancel' },
        {
          text: t('settings.removeUser.confirm'),
          style: 'destructive',
          onPress: async () => {
            try {
              await removeUser(user.id);
              haptics.success();
              showToast(t('settings.removeUser.done', { userName: userName(user) }), 'success');
            } catch (err) {
              haptics.error();
              showToast(parseDjangoError(err), 'error');
            }
          },
        },
      ],
    );
  }

  function confirmRemoveCategory(category: ExpenseCategory) {
    Alert.alert(
      t('settings.removeCategory.title'),
      t('settings.removeCategory.message', {
        categoryName: category.name,
        boardName: currentBoard?.name,
      }),
      [
        { text: t('common:cancel'), style: 'cancel' },
        {
          text: t('settings.removeCategory.confirm'),
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteExpenseCategory(category.id);
              haptics.success();
              showToast(t('settings.removeCategory.done', { categoryName: category.name }), 'success');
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
      {
        cancel: t('common:cancel'),
        title: t('settings.delete.title'),
        message: t('settings.delete.message', { boardName: currentBoard.name }),
        confirm: t('settings.delete.confirm'),
        secondTitle: t('common:areYouSure', { context: genderContext }),
        secondMessage: t('settings.delete.secondMessage', { boardName: currentBoard.name }),
        secondConfirm: t('settings.delete.secondConfirm'),
      },
      async () => {
        setIsDeleting(true);
        try {
          await deleteBoard();
          haptics.success();
          popUnlessLastBoard();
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
          title: t('settings.title'),
          ...headerStyle,
          ...scrollHeaderOptions,
        }}
      />
      {SHOW_SHARE_BUTTON_HEADER && (
        <Stack.Toolbar placement='right'>
          <Stack.Toolbar.Button icon={Icon.select({
            android: require('@expo/material-symbols/share.xml'),
            ios: "square.and.arrow.up"
          })} />
        </Stack.Toolbar>
      )}
      <FrostedHeaderFrame scrollOffset={scrollOffset}>
      <ScrollView
        ref={scrollRef}
        onLayout={onTabletLayout}
        className="flex-1 bg-background"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          padding: 16,
          paddingTop: contentInsetTop + 16,
          paddingBottom: insets.bottom + 32,
          ...tabletContentStyle
        }}
        showsVerticalScrollIndicator={false}
        onScrollBeginDrag={() => {
          openSwipeableRef.current?.close();
          openSwipeableRef.current = null;
        }}
      >
        {currentBoard && (
          <>
            <View className="bg-background-element rounded-[20px] p-4 mb-3 flex flex-col items-center justify-center">
              <Text className="text-lg font-basteleur-bold text-center text-foreground">{currentBoard.name}</Text>
              <Text className="text-sm text-foreground-secondary text-center mt-1">
                {currentBoard.description ?? t('settings.noDescription')}
              </Text>
            </View>
            <SegmentedList>
              <SegmentedRow
                leading={<Text className="text-foreground">{t('create.name')}</Text>}
                trailing={
                  <View className="flex-row items-center gap-2">
                    <Text className="text-foreground-secondary">{currentBoard.name}</Text>
                    <Chevron />
                  </View>
                }
                onPress={() => setEditingSheet('name')}
              />
              <SegmentedRow
                leading={<Text className="text-foreground">{t('create.description')}</Text>}
                trailing={
                  <View className="flex-row items-center gap-2">
                    <Text className="text-foreground-secondary max-w-40" numberOfLines={1}>
                      {currentBoard.description ?? t('common:notAvailable')}
                    </Text>
                    <Chevron />
                  </View>
                }
                onPress={() => setEditingSheet('description')}
              />
            </SegmentedList>

            <SectionTitle>{t('settings.notifications')}</SectionTitle>
            <SegmentedList>
              <SegmentedRow
                leading={<Text className="text-foreground">{t('settings.notifyOnExpense')}</Text>}
                trailing={
                  <NativeSwitch
                    value={currentBoard.notify_on_expense ?? true}
                    onValueChange={setNotifyOnExpense}
                  />
                }
              />
            </SegmentedList>

            <SectionTitle>{t('settings.users')}</SectionTitle>
            <SegmentedList>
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
                  onPress={setProfileUser}
                  openSwipeableRef={openSwipeableRef}
                />
              ))}
              <SegmentedRow
                onPress={() => router.push('/board-invite' as never)}
                centerContent
              >
                <Text className="font-medium" style={{ color: theme.accent }}>{t('invite.title')}</Text>
              </SegmentedRow>
            </SegmentedList>

            <SectionTitle>{t('settings.categories')}</SectionTitle>
            <SegmentedList>
              {currentBoard.expense_categories.filter(x => x.board !== null).map((category) => (
                <ExpenseCategoryRow
                  enabled={!category.in_use}
                  key={category.id}
                  category={category}
                  onRemove={confirmRemoveCategory}
                  onEdit={setEditingCategory}
                  openSwipeableRef={openSwipeableRef}
                />
              ))}
              <SegmentedRow
                onPress={() => setShowAddCategory(true)}
                centerContent
              >
                <Text className="font-medium" style={{ color: theme.accent }}>{t('settings.addCategory')}</Text>
              </SegmentedRow>
            </SegmentedList>

            <SectionTitle>{t('settings.dangerZone')}</SectionTitle>

            <SegmentedList>
            {currentBoard.users.length > 1 && (
                <SegmentedRow onPress={handleLeave} destructive centerContent disabled={isLeaving}>
                  {isLeaving ? (
                    <ActivityIndicator size="small" color={theme.accent} />
                  ) : (
                    <Text className="text-red-500 font-medium">{t('settings.leaveBoard')}</Text>
                  )}
                </SegmentedRow>
            )}
              <SegmentedRow onPress={handleDelete} destructive centerContent disabled={isDeleting}>
                {isDeleting ? (
                  <ActivityIndicator size="small" color={theme.accent} />
                ) : (
                  <Text className="text-red-500 font-medium">{t('settings.deleteBoard')}</Text>
                )}
              </SegmentedRow>
            </SegmentedList>

            <Pressable onLongPress={() => {
              Clipboard.setStringAsync(currentBoard.id);
              showToast(t('settings.boardIdCopied'), 'success');
            }} style={state => ({ opacity: state.pressed ? 0.6 : 1})}>
              <View className="font-martian-mono text-xs flex-col items-center mt-6">
                <Text style={{ color: `${theme.textSecondary}88` }} className="font-martian-mono text-xs">Board ID</Text>
                <Text style={{ color: `${theme.textSecondary}88` }} className="font-martian-mono text-xs mt-1">{currentBoard.id}</Text>
              </View>
            </Pressable>
          </>
        )}
      </ScrollView>
      </FrostedHeaderFrame>

      {currentBoard && (
        <>
          <EditFieldSheet
            visible={editingSheet === 'name'}
            onClose={() => setEditingSheet(null)}
            title={t('create.name')}
            value={currentBoard.name}
            onSave={(value) => updateBoard({ name: value })}
          />

          <EditFieldSheet
            visible={editingSheet === 'description'}
            onClose={() => setEditingSheet(null)}
            title={t('create.description')}
            value={currentBoard.description ?? ''}
            multiline
            onSave={(value) => updateBoard({ description: value })}
          />

          <CreateCategorySheet
            visible={showAddCategory || editingCategory !== null}
            category={editingCategory ?? undefined}
            onClose={() => {
              setShowAddCategory(false);
              setEditingCategory(null);
            }}
          />

          <UserProfileSheet user={profileUser} onClose={() => setProfileUser(null)} />
        </>
      )}
    </View>
  );
}
