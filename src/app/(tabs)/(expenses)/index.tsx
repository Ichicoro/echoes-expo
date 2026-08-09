import { BoardPickerHeader } from '@/components/BoardPickerHeader';
import { useToast } from '@/components/Toast';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { MoneyText } from '@/components/ui/MoneyText';
import { PullRefreshIndicator } from '@/components/ui/PullRefreshIndicator';
import { useHeaderGlobalStyle } from '@/hooks/use-header-background';
import { useTheme } from '@/hooks/use-theme';
import { parseDjangoError } from '@/lib/api';
import { formatExpenseDate } from '@/lib/date';
import { haptics } from '@/lib/haptics';
import { useBoardStore } from '@/store/board';
import { useBoardPickerStore } from '@/store/boardPicker';
import { useUserStore } from '@/store/user';
import { Pressable, Text, View } from '@/tw';
import { userName, type Expense } from '@/types';
import { Button, Host, Icon, Row, Text as UIText } from '@expo/ui';
import { clip, dropShadow, paddingAll } from '@expo/ui/jetpack-compose/modifiers';
import { GlassEffectContainer } from '@expo/ui/swift-ui';
import { buttonStyle, font, frame, glassEffect, padding } from '@expo/ui/swift-ui/modifiers';
import { CustomRefreshControl } from 'expo-custom-refresh';
import { router, Stack } from 'expo-router';
import { useHeaderHeight } from 'expo-router/build/react-navigation';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Alert, Platform, SectionList } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const SWIPE_ACTION_WIDTH = 70;

// `buttonStyle('plain')` contributes no padding of its own, unlike the glass button
// styles, so the height has to be pinned explicitly. 44 is the standard height a
// regular-size control resolves to — tweak here to resize both buttons together.
const GLASS_BUTTON_HEIGHT = 44;

// Liquid Glass elements only blend with each other inside a GlassEffectContainer, and
// the container's `spacing` is the blend radius — it has to exceed the gap between the
// buttons for their glass to interact. No Compose equivalent, so Android renders bare.
function GlassBar({ children }: { children: React.ReactNode }) {
  if (Platform.OS !== 'ios') return <>{children}</>;
  return <GlassEffectContainer spacing={10}>{children}</GlassEffectContainer>;
}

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
  const openBoardPicker = useBoardPickerStore((s) => s.open);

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
          triggerThreshold={50}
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
          <GlassBar>
          <Row spacing={10}>
            <Button
              variant={Platform.OS === 'android' ? 'filled' : 'outlined'}
              onPress={() => {
                // open board picker
                openBoardPicker();
              }}
              modifiers={
                Platform.OS === 'ios'
                  ? [
                    // `buttonStyle('glass')` paints its glass internally and so never
                    // blends with siblings — the container only sees `glassEffect`.
                    buttonStyle('plain'),
                    glassEffect({
                      glass: { variant: 'regular', interactive: true },
                      shape: 'capsule',
                    }),
                  ]
                  : [
                    dropShadow({ type: "roundedCorner", radius: 100 }),
                    clip({ type: "roundedCorner", radius: 100 })
                  ]
              }
            >
              <Row spacing={6} alignment="center" modifiers={[padding({ horizontal: 16 }), frame({ height: GLASS_BUTTON_HEIGHT }), paddingAll(6)]}>
                <Icon name={Icon.select({
                  android: require("@expo/material-symbols/add.xml"),
                  ios: "square.stack.3d.up.fill"
                })} size={14} color={Platform.OS === 'ios' ? theme.text : theme.background} style={{ paddingTop: -2 }} />
                <UIText textStyle={{ fontFamily: "Space Grotesk", fontWeight: "bold", fontSize: 18, color: Platform.OS === 'ios' ? theme.text : theme.background }} modifiers={Platform.OS === 'ios' ? [font({ family: "Space Grotesk", textStyle: "body", weight: "bold" })] : []}>Boards</UIText>
              </Row>
            </Button>

            <Button
              variant={Platform.OS === 'android' ? 'filled' : 'outlined'}
              onPress={() => {
                router.push('/add-expense' as never);
              }}
              modifiers={
                Platform.OS === 'ios'
                  ? [
                    buttonStyle('plain'),
                    glassEffect({
                      glass: { variant: 'regular', interactive: true, tint: `${theme.accent}88` },
                      shape: 'capsule',
                    }),
                  ]
                  : [
                    dropShadow({ type: "roundedCorner", radius: 100 }, { radius: 10, color: theme.accentLight }),
                    clip({ type: "roundedCorner", radius: 100 })
                  ]
              }
            >
              <Row spacing={6} alignment="center" modifiers={[padding({ horizontal: 16 }), frame({ height: GLASS_BUTTON_HEIGHT }), paddingAll(6)]}>
                <Icon name={Icon.select({
                  android: require("@expo/material-symbols/add.xml"),
                  ios: "plus"
                })} size={17} color={Platform.OS === 'ios' ? theme.text : theme.background} />
                <UIText textStyle={{ fontFamily: "Space Grotesk", fontWeight: "bold", fontSize: 18, color: Platform.OS === 'ios' ? theme.text : theme.background }} modifiers={Platform.OS === 'ios' ? [font({ family: "Space Grotesk", textStyle: "body", weight: "bold" })] : []}>Add expense</UIText>
              </Row>
            </Button>
            </Row>
          </GlassBar>
        </Host>
      </View>
    </View>
  );
}
