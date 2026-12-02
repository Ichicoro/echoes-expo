import { BoardPickerHeader } from '@/components/BoardPickerHeader';
import { BlurTarget, BottomProgressiveBlur, HeaderBlur } from '@/components/ProgressiveBlur';
import { ExpenseRowMenu, ExpensesBottomBar, ExpensesHeaderActions, type ExpenseRowAction } from '@/components/expenses/ExpensesChrome';
import { useShareReceipt } from '@/components/ReceiptShareProvider';
import { useToast } from '@/components/ToastProvider';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { MoneyText } from '@/components/ui/MoneyText';
import { PullRefreshIndicator } from '@/components/ui/PullRefreshIndicator';
import { RefreshContainer } from '@/components/ui/RefreshContainer';
import { groupedRowStyle, showsRowDivider } from '@/components/ui/SegmentedList';
import { SymbolView } from '@/components/ui/SymbolView';
import { APP_NAME } from '@/constants/app';
import { useGenderContext } from '@/hooks/use-gender-context';
import { useHeaderGlobalStyle, useScrollAwareHeader } from '@/hooks/use-header-background';
import { useTabletContentStyle } from '@/hooks/use-tablet';
import { useTheme } from '@/hooks/use-theme';
import { Alert } from '@/lib/alert';
import { parseDjangoError } from '@/lib/api';
import { darkenForWhiteText } from '@/lib/color';
import { formatExpenseDate } from '@/lib/date';
import { haptics } from '@/lib/haptics';
import { useBoardStore } from '@/store/board';
import { useBoardPickerStore } from '@/store/boardPicker';
import { useUserStore } from '@/store/user';
import { Pressable, Text, View } from '@/tw';
import { userName, type Expense } from '@/types';
import { router, Stack } from 'expo-router';
import { useHeaderHeight } from 'expo-router/build/react-navigation';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, SectionList, type View as RNView, type ViewStyle } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const SWIPE_ACTION_WIDTH = 70;

function SwipeActions({
  translation,
  onPrint,
  onDelete,
}: {
  translation: SharedValue<number>;
  onPrint: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation('common');
  const theme = useTheme();
  // Print keeps its resting width; delete is the outermost action, so it absorbs
  // whatever the drag pulls past the pair's combined resting width.
  // const deleteStyle = useAnimatedStyle(() => ({
  //   width: Math.max(SWIPE_ACTION_WIDTH, -translation.value - SWIPE_ACTION_WIDTH),
  // }));

  // The actions sit right behind the row, so anything that exposes that slot without a
  // swipe — the context menu lifting the row on long-press, the press fade — would flash
  // them. Only show them once the row has actually moved.
  const revealStyle = useAnimatedStyle(() => ({
    opacity: translation.value < 0 ? 1 : 0,
  }));

  return (
    <Animated.View style={[{ flexDirection: 'row', height: '100%', zIndex: -10 }, revealStyle]}>
      <View
        style={{ height: '100%', width: SWIPE_ACTION_WIDTH, backgroundColor: darkenForWhiteText(theme.accent) }}
      >
        <Pressable onPress={onPrint} className="w-full h-full items-center justify-center">
          <SymbolView
            name={{ ios: 'square.and.arrow.up', android: 'share' }}
            size={20}
            tintColor="#fff"
            fallback={<Text className="text-white font-medium">{t('share')}</Text>}
          />
        </Pressable>
      </View>
      <Animated.View style={[{ height: '100%', backgroundColor: '#fb2c36', width: SWIPE_ACTION_WIDTH }]}>
        <Pressable onPress={onDelete} className="w-full h-full items-center justify-center">
          <SymbolView
            name={{ ios: 'trash', android: 'delete' }}
            size={20}
            tintColor="#fff"
            fallback={<Text className="text-white font-medium">{t('delete')}</Text>}
          />
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
}

function ExpenseRow({
  expense,
  cornerStyle,
  openSwipeableRef,
  onDelete,
}: {
  expense: Expense;
  cornerStyle: ViewStyle;
  openSwipeableRef: React.RefObject<SwipeableMethods | null>;
  onDelete: (expense: Expense) => void;
}) {
  const { t } = useTranslation('expense');
  const theme = useTheme();
  const shareReceipt = useShareReceipt();
  const swipeableRef = useRef<SwipeableMethods>(null);
  // The underlying Pressable's touch responder isn't reconciled with the
  // swipe pan gesture, so a drag that reveals the actions and then snaps
  // back closed (row never actually opens) still lets the Pressable see a
  // tap on release. Suppress onPress for the duration of any drag.
  const isSwiping = useRef(false);

  const openExpense = useCallback(() => {
    router.push(`/expense/${expense.id}` as never);
  }, [expense.id]);

  const actions: ExpenseRowAction[] = useMemo(
    () => [
      {
        label: t('receipt:actions.print'),
        systemImage: 'printer.fill',
        onPress: () => shareReceipt(expense),
      },
      {
        label: t('common:edit'),
        systemImage: 'pencil',
        onPress: openExpense,
      },
      {
        label: t('common:delete'),
        systemImage: 'trash',
        destructive: true,
        onPress: () => onDelete(expense),
      },
    ],
    [expense, onDelete, openExpense, shareReceipt, t]
  );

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
          onPrint={() => {
            swipeable.close();
            shareReceipt(expense);
          }}
          onDelete={() => {
            swipeable.close();
            onDelete(expense);
          }}
        />
      )}
    >
      <ExpenseRowMenu actions={actions}>
        {/* Opaque backing for the iOS press fade: the swipe actions sit directly behind
            the row, so fading the row itself would let them show through. */}
        <View className="bg-background-element">
        <Pressable
          onPress={() => {
            if (isSwiping.current) return;
            if (openSwipeableRef.current && openSwipeableRef.current !== swipeableRef.current) {
              openSwipeableRef.current.close();
              openSwipeableRef.current = null;
            }
            openExpense();
          }}
          // Foreground, or the row's opaque background paints over it; and tied to the text
          // color so it stays visible in dark mode. Same as SegmentedRow.
          android_ripple={{ color: `${theme.text}1f`, foreground: true }}
          style={({ pressed }) => ({
            opacity: pressed && Platform.OS !== 'android' ? 0.6 : 1,
          })}
        >
          {/* Same Android row rhythm as SegmentedList: 56dp minimum, 44 elsewhere. */}
          <View
            className={`flex-row items-center px-4 py-3 bg-background-element ${
              Platform.OS !== 'ios' ? 'min-h-[56px]' : 'min-h-[44px]'
            }`}
          >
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
                {t('paidBy', { name: userName(expense.payer) })}
              </Text>
            </View>

            <View className="items-end">
              <MoneyText amount={expense.amount} />
            </View>
          </View>
        </Pressable>
        </View>
      </ExpenseRowMenu>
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
  const theme = useTheme();
  const { t, i18n } = useTranslation('expense');
  const genderContext = useGenderContext();
  const insets = useSafeAreaInsets();
  const { contentContainerStyle: tabletContentStyle, onLayout: onTabletLayout } =
    useTabletContentStyle();
  const headerStyle = useHeaderGlobalStyle();
  const { headerOptions: scrollHeaderOptions, scrollRef, scrollOffset, contentInsetTop } = useScrollAwareHeader<SectionList<Expense, { title: string }>>();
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
  const blurTargetRef = useRef<RNView>(null);
  const openBoardPicker = useBoardPickerStore((s) => s.open);

  // i18n.language is load-bearing: groupExpensesByDay keys sections on the
  // locale-formatted date, so a language switch has to regroup them. The lint
  // rule can't see the dependency through the i18next singleton.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sections = useMemo(() => groupExpensesByDay(expenses), [expenses, i18n.language]);

  useEffect(() => {
    fetchData();
    fetchCurrentUser();
  }, []);

  const handleRefresh = useCallback(async () => {
    await Promise.all([refreshExpenses(), refreshBoard()]);
  }, [refreshExpenses, refreshBoard]);

  function confirmDeleteExpense(expense: Expense) {
    Alert.alert(t('delete.title'), t('delete.message', { context: genderContext }), [
      { text: t('common:cancel'), style: 'cancel' },
      {
        text: t('common:delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteExpense(expense.id);
            haptics.success();
            showToast(t('delete.done'), 'success');
          } catch (err) {
            haptics.error();
            showToast(parseDjangoError(err), 'error');
          }
        },
      },
    ]);
  }

  return (
    <View className="flex-1">
      {/* No background on this root: a view with a background stays in the native tree as an
          empty sibling in front of the content, which ends UIKit's first-subview search for the
          content scroll view — and with none found, the iOS 27 header never minimizes on scroll.
          The scroll view paints the background instead. */}
      <Stack.Screen
        options={{
          headerTitle: () => <BoardPickerHeader title={APP_NAME} />,
          ...headerStyle,
          ...scrollHeaderOptions,
        }}
      />

      <ExpensesHeaderActions
        onStats={() => router.push('/(main)/(statistics)')}
        onBoardSettings={() => router.push('/board-settings')}
        onSettings={() => router.push('/(main)/(settings)')}
        onRefresh={handleRefresh}
        refreshing={isRefreshing}
      />

      {/* The list is always mounted, with loading shown as its empty state rather than in its
          place: UIKit looks for the screen's content scroll view once, when the screen appears,
          and a header with no scroll view found never minimizes on scroll (iOS 27). */}
      <BlurTarget ref={blurTargetRef}>
        <RefreshContainer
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
          ref={scrollRef}
          onLayout={onTabletLayout}
          style={{ backgroundColor: theme.background }}
          sections={sections}
          keyExtractor={(e) => e.id}
          stickySectionHeadersEnabled={false}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{
            padding: 16,
            paddingTop: contentInsetTop + 16,
            paddingBottom: insets.bottom + 100,
            flexGrow: 1,
            ...tabletContentStyle,
          }}
          onScrollBeginDrag={() => {
            openSwipeableRef.current?.close();
            openSwipeableRef.current = null;
          }}
          ListEmptyComponent={
            <View className="flex-1 items-center justify-center py-24">
              <Text className="text-zinc-400 text-center">
                {isLoading ? t('common:loading') : t('empty')}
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

            return (
              <>
                {!isFirst && showsRowDivider && (
                  <View className="h-px bg-black/8 dark:bg-black/8" />
                )}
                <ExpenseRow
                  expense={expense}
                  cornerStyle={groupedRowStyle(isFirst, isLast)}
                  openSwipeableRef={openSwipeableRef}
                  onDelete={confirmDeleteExpense}
                />
              </>
            );
          }}
        />
        </RefreshContainer>
      </BlurTarget>
      {/* Not FrostedHeaderFrame: the bottom blur samples the same target. */}
      <HeaderBlur target={blurTargetRef} headerHeight={headerHeight} scrollOffset={scrollOffset} />
      <BottomProgressiveBlur target={blurTargetRef} />
      <ExpensesBottomBar onOpenBoards={openBoardPicker} onAdd={() => router.push('/add-expense' as never)} />
    </View>
  );
}
