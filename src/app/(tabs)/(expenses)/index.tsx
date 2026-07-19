import { BoardPickerHeader } from '@/components/BoardPickerHeader';
import { useToast } from '@/components/Toast';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { MoneyText } from '@/components/ui/MoneyText';
import { ANDROID_HEADER_HEIGHT } from '@/constants/app';
import { useTheme } from '@/hooks/use-theme';
import { parseDjangoError } from '@/lib/api';
import { formatExpenseDate } from '@/lib/date';
import { haptics } from '@/lib/haptics';
import { useBoardStore } from '@/store/board';
import { useUserStore } from '@/store/user';
import { Pressable, Text, View } from '@/tw';
import type { Expense } from '@/types';
import { Button, Host, Icon, Row, Text as UIText } from '@expo/ui';
import { buttonStyle, controlSize, font } from '@expo/ui/swift-ui/modifiers';
import { router, Stack } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo } from 'react';
import { ActionSheetIOS, Alert, Platform, RefreshControl, SectionList } from 'react-native';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const SWIPE_ACTION_WIDTH = 70;

function SwipeActions({
  translation,
  onEdit,
  onDelete,
}: {
  translation: SharedValue<number>;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const deleteStyle = useAnimatedStyle(() => ({
    width: Math.max(SWIPE_ACTION_WIDTH, -translation.value - SWIPE_ACTION_WIDTH),
  }));

  return (
    <View className="flex-row h-full">
      <View style={{ width: SWIPE_ACTION_WIDTH }} className="items-center justify-center bg-accent-500">
        <Pressable onPress={onEdit} className="w-full h-full items-center justify-center">
          {Platform.OS === 'ios' ? (
            <SymbolView name="pencil" size={20} tintColor="#fff" />
          ) : (
            <Text className="text-white font-medium">Edit</Text>
          )}
        </Pressable>
      </View>
      <Animated.View style={[{ height: '100%', backgroundColor: '#fb2c36' }, deleteStyle]}>
        <Pressable onPress={onDelete} className="w-full h-full items-center justify-center">
          {Platform.OS === 'ios' ? (
            <SymbolView name="trash" size={20} tintColor="#fff" />
          ) : (
            <Text className="text-white font-medium">Delete</Text>
          )}
        </Pressable>
      </Animated.View>
    </View>
  );
}

function groupExpensesByDay(expenses: Expense[]) {
  const sections: { title: string; data: Expense[] }[] = [];
  const indexByTitle = new Map<string, number>();

  for (const expense of expenses) {
    const title = formatExpenseDate(expense.date);
    let index = indexByTitle.get(title);
    if (index === undefined) {
      index = sections.length;
      indexByTitle.set(title, index);
      sections.push({ title, data: [] });
    }
    sections[index].data.push(expense);
  }

  return sections;
}

export default function ExpensesScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = insets.top + ANDROID_HEADER_HEIGHT;
  const theme = useTheme();
  const { show: showToast } = useToast();

  const expenses = useBoardStore((s) => s.expenses);
  const isLoading = useBoardStore((s) => s.isLoading);
  const isRefreshing = useBoardStore((s) => s.isRefreshing);
  const fetchData = useBoardStore((s) => s.fetchData);
  const deleteExpense = useBoardStore((s) => s.deleteExpense);
  const fetchCurrentUser = useUserStore((s) => s.fetchCurrentUser);

  const sections = useMemo(() => groupExpensesByDay(expenses), [expenses]);

  useEffect(() => {
    fetchData();
    fetchCurrentUser();
  }, []);

  const handleRefresh = useCallback(async () => {
    await fetchData({ force: true });
  }, []);

  function confirmDeleteExpense(expense: Expense) {
    Alert.alert('Delete Expense', 'Are you sure? This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteExpense(expense.id);
            haptics.success();
            showToast('Expense deleted', 'success');
          } catch (err) {
            haptics.error();
            showToast(parseDjangoError(err), 'error');
          }
        },
      },
    ]);
  }

  function showExpenseActions(expense: Expense) {
    haptics.light();
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ['Cancel', 'Edit', 'Delete'],
          cancelButtonIndex: 0,
          destructiveButtonIndex: 2,
          title: expense.description ?? 'Expense',
        },
        (index) => {
          if (index === 1) router.push(`/expense/${expense.id}` as never);
          if (index === 2) confirmDeleteExpense(expense);
        },
      );
    } else {
      Alert.alert(expense.description ?? 'Expense', undefined, [
        { text: 'Edit', onPress: () => router.push(`/expense/${expense.id}` as never) },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => confirmDeleteExpense(expense),
        },
        { text: 'Cancel', style: 'cancel' },
      ]);
    }
  }

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen
        options={{
          headerTitle: () => <BoardPickerHeader title="Expenses" />,
          /* headerRight: () => (
            <HeaderButton onPress={() => router.push('/add-expense' as never)}>
              {Platform.OS === 'ios' ? (
                <SymbolView name="plus" size={22} tintColor={theme.text} />
              ) : (
                <Text className="text-foreground text-xl font-light leading-none">+</Text>
              )}
            </HeaderButton>
          ), */
        }}
      />

      {isLoading && expenses.length === 0 ? (
        <View
          className="flex-1 items-center justify-center"
          style={{ paddingTop: Platform.OS === 'android' ? headerHeight : 0 }}
        >
          <Text className="text-zinc-400">Loading…</Text>
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(e) => e.id}
          stickySectionHeadersEnabled={false}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{
            padding: 16,
            paddingTop: Platform.OS === 'android' ? headerHeight + 16 : 16,
            paddingBottom: insets.bottom + 100,
            flexGrow: 1,
          }}
          refreshControl={
            <RefreshControl refreshing={isRefreshing} onRefresh={handleRefresh} tintColor={theme.accent} />
          }
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center py-24">
              <Text className="text-zinc-400 text-center">
                No expenses yet.{'\n'}Tap + to add your first one!
              </Text>
            </View>
          }
          renderSectionHeader={({ section }) => (
            <Text
              className={`text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 px-1 mb-2 ${
                section === sections[0] ? '' : 'mt-5'
              }`}
            >
              {section.title}
            </Text>
          )}
          renderItem={({ item: expense, index, section }) => {
            const isFirst = index === 0;
            const isLast = index === section.data.length - 1;

            const cornerStyle = {
              borderTopLeftRadius: isFirst ? 20 : 0,
              borderTopRightRadius: isFirst ? 20 : 0,
              borderBottomLeftRadius: isLast ? 20 : 0,
              borderBottomRightRadius: isLast ? 20 : 0,
              overflow: 'hidden' as const,
              borderCurve: 'continuous' as const,
            };

            return (
              <>
                {!isFirst && (
                  <View className="h-px bg-black/8 dark:bg-black/8" />
                )}
                <Swipeable
                  containerStyle={cornerStyle}
                  animationOptions={{
                    mass: 0.5,
                    damping: 20,
                    stiffness: 300,
                    overshootClamping: false,
                  }}
                  renderRightActions={(_progress, translation, swipeable) => (
                    <SwipeActions
                      translation={translation}
                      onEdit={() => {
                        swipeable.close();
                        router.push(`/expense/${expense.id}` as never);
                      }}
                      onDelete={() => {
                        swipeable.close();
                        confirmDeleteExpense(expense);
                      }}
                    />
                  )}
                >
                  <Pressable
                    onPress={() => router.push(`/expense/${expense.id}` as never)}
                    // onLongPress={() => showExpenseActions(expense)}
                    android_ripple={{ color: 'rgba(0,0,0,0.05)' }}
                    style={({ pressed }) => ({
                      opacity: pressed && Platform.OS === 'ios' ? 0.6 : 1,
                    })}
                  >
                    <View className="flex-row items-center px-4 py-3 bg-background-element">
                      <View className="mr-3">
                        <CategoryIcon category={expense.category} />
                      </View>

                      <View className="flex-1">
                        <Text
                          className="font-medium text-foreground"
                          numberOfLines={1}
                        >
                          {expense.description ?? '???'}
                        </Text>
                        <Text className="text-xs text-foreground-secondary mt-0.5">
                          by {expense.payer.first_name ?? expense.payer.username}
                        </Text>
                      </View>

                      <View className="items-end">
                        <MoneyText amount={expense.amount} />
                      </View>
                    </View>
                  </Pressable>
                </Swipeable>
              </>
            );
          }}
        />
      )}
      <View style={{ position: 'absolute', bottom: insets.bottom + 12, left: 0, right: 0, alignItems: 'center' }}>
        <Host matchContents>
          <Button variant='outlined' onPress={() => {
            router.push('/add-expense' as never);
          }} modifiers={[buttonStyle("glass"), controlSize("large")]}>
            <Row spacing={6} alignment="center">
              <Icon name={Icon.select({
                android: require("@expo/material-symbols/add.xml"),
                ios: "plus"
              })} />
              <UIText modifiers={[font({ family: "Space Grotesk", textStyle: "body", weight: "heavy" })]}>Add expense</UIText>
            </Row>
          </Button>
        </Host>
      </View>
    </View>
  );
}
