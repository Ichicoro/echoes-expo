import { BoardPickerHeader } from '@/components/BoardPickerHeader';
import { useToast } from '@/components/Toast';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { MoneyText } from '@/components/ui/MoneyText';
import { useHeaderGlobalStyle } from '@/hooks/use-header-background';
import { useTheme } from '@/hooks/use-theme';
import { parseDjangoError } from '@/lib/api';
import { formatExpenseDate } from '@/lib/date';
import { haptics } from '@/lib/haptics';
import { useBoardStore } from '@/store/board';
import { useUserStore } from '@/store/user';
import { Pressable, Text, View } from '@/tw';
import { userName, type Expense } from '@/types';
import { Button, Host, Icon, Row, Text as UIText } from '@expo/ui';
import { clip, dropShadow, paddingAll } from '@expo/ui/jetpack-compose/modifiers';
import { buttonStyle, controlSize, font, padding, tint } from '@expo/ui/swift-ui/modifiers';
import { CustomRefreshControl } from 'expo-custom-refresh';
import { router, Stack } from 'expo-router';
import { useHeaderHeight } from 'expo-router/build/react-navigation';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Alert, Platform, SectionList } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const SWIPE_ACTION_WIDTH = 70;

function useBounceStyle(dot: SharedValue<number>) {
  return useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(dot.value, [0, 1], [0, -10]) }],
  }));
}

const BouncingDots = ({ animate, pulse }: { animate: boolean; pulse: boolean }) => {
  const theme = useTheme();
  const dot1 = useSharedValue(0);
  const dot2 = useSharedValue(0);
  const dot3 = useSharedValue(0);
  const scale = useSharedValue(1);

  useEffect(() => {
    if (!animate) {
      dot1.value = withTiming(0, { duration: 150 });
      dot2.value = withTiming(0, { duration: 150 });
      dot3.value = withTiming(0, { duration: 150 });
      return;
    }

    const bounce = () => withRepeat(
      withSequence(withTiming(1, { duration: 200 }), withTiming(0, { duration: 200 })),
      -1,
    );
    dot1.value = bounce();
    dot2.value = withDelay(100, bounce());
    dot3.value = withDelay(200, bounce());
  }, [animate, dot1, dot2, dot3]);

  useEffect(() => {
    if (pulse) {
      scale.value = withSequence(withTiming(1.3, { duration: 100 }), withTiming(1, { duration: 100 }));
    }
  }, [pulse, scale]);

  const dot1Style = useBounceStyle(dot1);
  const dot2Style = useBounceStyle(dot2);
  const dot3Style = useBounceStyle(dot3);
  const rowStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const dotStyle = { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.accent };

  return (
    <Animated.View style={[{ flexDirection: 'row', gap: 8 }, rowStyle]}>
      <Animated.View style={[dotStyle, dot1Style]} />
      <Animated.View style={[dotStyle, dot2Style]} />
      <Animated.View style={[dotStyle, dot3Style]} />
    </Animated.View>
  );
};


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
  const theme = useTheme();

  return (
    <View className="flex-row h-full">
      <View
        style={{ width: SWIPE_ACTION_WIDTH, backgroundColor: theme.accent }}
        className="items-center justify-center"
      >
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

function PullRefreshIndicator({
  progress,
  state,
}: {
  progress: number;
  state: 'idle' | 'pulling' | 'triggered' | 'refreshing';
}) {
  if (state === 'idle') {
    return null;
  }

  const opacity = state === 'pulling' ? progress : 1;

  return (
    <View className="flex-1 items-center justify-end translate-y-5" style={{ opacity }}>
      <BouncingDots animate={state === 'refreshing'} pulse={state === 'triggered'} />
    </View>
  );
}

function ExpenseRow({
  expense,
  cornerStyle,
  openSwipeableRef,
  onDelete,
}: {
  expense: Expense;
  cornerStyle: {
    borderTopLeftRadius: number;
    borderTopRightRadius: number;
    borderBottomLeftRadius: number;
    borderBottomRightRadius: number;
    overflow: 'hidden';
    borderCurve: 'continuous';
  };
  openSwipeableRef: React.RefObject<SwipeableMethods | null>;
  onDelete: (expense: Expense) => void;
}) {
  const swipeableRef = useRef<SwipeableMethods>(null);
  // The underlying Pressable's touch responder isn't reconciled with the
  // swipe pan gesture, so a drag that reveals the actions and then snaps
  // back closed (row never actually opens) still lets the Pressable see a
  // tap on release. Suppress onPress for the duration of any drag.
  const isSwiping = useRef(false);

  return (
    <Swipeable
      ref={swipeableRef}
      containerStyle={cornerStyle}
      animationOptions={{
        mass: 0.5,
        damping: 20,
        stiffness: 300,
        overshootClamping: false,
      }}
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
      renderRightActions={(_progress, translation, swipeable) => (
        <SwipeActions
          translation={translation}
          onEdit={() => {
            swipeable.close();
            router.push(`/expense/${expense.id}` as never);
          }}
          onDelete={() => {
            swipeable.close();
            onDelete(expense);
          }}
        />
      )}
    >
      <Pressable
        onPress={() => {
          if (isSwiping.current) return;
          if (openSwipeableRef.current && openSwipeableRef.current !== swipeableRef.current) {
            openSwipeableRef.current.close();
            openSwipeableRef.current = null;
          }
          router.push(`/expense/${expense.id}` as never);
        }}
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
              by {userName(expense.payer)}
            </Text>
          </View>

          <View className="items-end">
            <MoneyText amount={expense.amount} />
          </View>
        </View>
      </Pressable>
    </Swipeable>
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
  const headerStyle = useHeaderGlobalStyle();
  const theme = useTheme();
  const headerHeight = useHeaderHeight();
  const { show: showToast } = useToast();

  const expenses = useBoardStore((s) => s.expenses);
  const isLoading = useBoardStore((s) => s.isLoading);
  const isRefreshing = useBoardStore((s) => s.isRefreshing);
  const fetchData = useBoardStore((s) => s.fetchData);
  const refreshExpenses = useBoardStore((s) => s.refreshExpenses);
  const refreshBoard = useBoardStore((s) => s.refreshBoard);
  const deleteExpense = useBoardStore((s) => s.deleteExpense);
  const fetchCurrentUser = useUserStore((s) => s.fetchCurrentUser);
  const openSwipeableRef = useRef<SwipeableMethods | null>(null);

  const sections = useMemo(() => groupExpensesByDay(expenses), [expenses]);

  useEffect(() => {
    fetchData();
    fetchCurrentUser();
  }, []);

  const handleRefresh = useCallback(async () => {
    await Promise.all([refreshExpenses(), refreshBoard()]);
  }, [refreshExpenses, refreshBoard]);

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

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen
        options={{
          headerTitle: () => <BoardPickerHeader title="Expenses" />,
          ...headerStyle,
        }}
      />

      {Platform.OS === 'android' && (
        <Stack.Toolbar placement="left">
          <Stack.Toolbar.Spacer width={48} />
        </Stack.Toolbar>
      )}

      <Stack.Toolbar placement='right'>
        <Stack.Toolbar.Button
          icon={Icon.select({
            android: require("@/assets/dashboard_2_gear_rounded_fill.xml"),
            ios: 'slider.horizontal.3'
          })}
          onPress={() => router.push('/board-settings')}
        />
      </Stack.Toolbar>

      {isLoading && expenses.length === 0 ? (
        <View className="flex-1 items-center justify-center">
          <Text className="text-zinc-400">Loading…</Text>
        </View>
      ) : (
        <CustomRefreshControl
          refreshing={isRefreshing}
          indicatorHeight={30}
          indicatorBoxHeight={headerHeight}
          triggerThreshold={20}
          onRefresh={() => {
            handleRefresh();
          }}
          renderIndicator={(props) => (
            <PullRefreshIndicator progress={props.progress} state={props.state} />
          )}
        >
        <SectionList
          sections={sections}
          keyExtractor={(e) => e.id}
          stickySectionHeadersEnabled={false}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{
            padding: 16,
            paddingTop: 16,
            paddingBottom: insets.bottom + 100,
            flexGrow: 1,
          }}
          onScrollBeginDrag={() => {
            openSwipeableRef.current?.close();
            openSwipeableRef.current = null;
          }}
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center py-24">
              <Text className="text-zinc-400 text-center">
                No expenses yet.{'\n'}Tap + to add your first one!
              </Text>
            </View>
          }
          renderSectionHeader={({ section }) => (
            <Text
              className={`text-sm font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 px-1 mb-2 ${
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
                <ExpenseRow
                  expense={expense}
                  cornerStyle={cornerStyle}
                  openSwipeableRef={openSwipeableRef}
                  onDelete={confirmDeleteExpense}
                />
              </>
            );
          }}
        />
        </CustomRefreshControl>
      )}
      <View style={{ position: 'absolute', bottom: (Platform.OS === "ios" ? insets.bottom : 0) + 12, left: 0, right: 0, height: Platform.OS === "android" ? 52 : undefined, alignItems: 'center' }}>
        <Host matchContents style={Platform.OS === "android" ? { alignSelf: 'center' } : undefined} seedColor={Platform.OS === "android" ? theme.accent : undefined}>
          <Button
            variant={Platform.OS === 'android' ? 'filled' : 'outlined'}
            onPress={() => {
              router.push('/add-expense' as never);
            }}
            modifiers={
              Platform.OS === 'ios'
                ? [
                  tint(`${theme.accent}88`),
                  buttonStyle('glassProminent'),
                  controlSize('regular'),
                ]
                : [
                    dropShadow({type: "roundedCorner", radius: 100 }, { radius: 10, color: theme.accentLight }),
                    clip({type: "roundedCorner", radius: 100 })
                ]
            }
          >
            <Row spacing={6} alignment="center" modifiers={[padding({ all: 6 }), paddingAll(6)]}>
              <Icon name={Icon.select({
                android: require("@expo/material-symbols/add.xml"),
                ios: "plus"
              })} size={17} color={Platform.OS === 'ios' ? theme.text : theme.background} />
                <UIText textStyle={{ fontFamily: "Space Grotesk", fontWeight: "bold", fontSize: 18, color: Platform.OS === 'ios' ? theme.text : theme.background }} modifiers={Platform.OS === 'ios' ? [font({ family: "Space Grotesk", textStyle: "body", weight: "bold" })] : []}>Add expense</UIText>
            </Row>
          </Button>
        </Host>
      </View>
    </View>
  );
}
