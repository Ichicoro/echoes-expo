import { EditFieldSheet } from '@/components/EditFieldSheet';
import { useShareReceipt } from '@/components/ReceiptShareProvider';
import { useToast } from '@/components/ToastProvider';
import BottomSheet, { BottomSheetScrollView, BottomSheetView } from '@/components/ui/bottom-sheet';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import DateTimePicker from '@/components/ui/DateTimePicker';
import { Chevron, SectionTitle, SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { SymbolView } from '@/components/ui/SymbolView';
import { CURRENCY_SYMBOL } from '@/constants/app';
import { useHasVerticalBar, VerticalBarHeaderActions } from '@/components/ui/VerticalBarHeaderActions';
import { FrostedHeaderFrame, useHeaderGlobalStyle, useScrollAwareHeader } from '@/hooks/use-header-background';
import { useTheme } from '@/hooks/use-theme';
import { Alert } from '@/lib/alert';
import { parseDjangoError } from '@/lib/api';
import { formatDateForApi, formatDateTime, formatExpenseDate } from '@/lib/date';
import { haptics } from '@/lib/haptics';
import { formatAmount } from '@/lib/number';
import { useBoardStore } from '@/store/board';
import { useUserStore } from '@/store/user';
import {
  KeyboardAwareScrollView,
  Pressable,
  Text,
  TextInput,
  View,
} from '@/tw';
import type { Board, Expense, ExpenseCategory, SplitTypeEnum, User } from '@/types';
import { userName } from '@/types';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { Stack, useNavigation, type NativeStackNavigationOptions } from 'expo-router';
import { useHeaderHeight } from 'expo-router/build/react-navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, InputAccessoryView, Keyboard, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { UserAvatar } from './ui/UserAvatar';

import { useTabletContentStyle } from '@/hooks/use-tablet';
import clsx from "clsx";
import { CreateCategorySheet } from './CreateCategorySheet';
import { HeaderButton } from './ui/HeaderButton';
import { HeaderCloseButton } from './ui/HeaderCloseButton';
import { Picker } from './ui/Picker';

interface Participant {
  user: User;
  isActive: boolean;
  amount: number;
  percentage: number;
}

interface ExpenseFormProps {
  expense?: Expense;
  onSuccess: () => void;
  onCancel: () => void;
}

/**
 * Mirrors the API's share reconciliation: floor every share to the cent, then
 * hand the leftover pennies to the payer (`priorityIndex`) first and then to
 * whoever lost the most to rounding. Splitting 100.00 three ways is
 * 33.34/33.33/33.33, not 33.33 x3 — without this the form would preview a
 * total a cent short of the expense and disagree with what the server stores.
 */
function reconcileShares(
  rawShares: number[],
  total: number,
  priorityIndex?: number,
): number[] {
  // The epsilon matters: 8.29 * 100 is 828.9999999999999 in binary floating
  // point, so a share landing exactly on a cent would floor a penny low and
  // the leftover would go to the wrong rows. The server does this in Decimal
  // and has no such rounding error, and a preview that disagrees with what
  // gets saved is worse than no preview. Real shares are exact to four
  // decimal places (2dp percentage x 2dp amount), so 1e-9 can only ever
  // absorb representation error.
  const cents = rawShares.map((s) => s * 100);
  const floored = cents.map((c) => Math.floor(c + 1e-9));
  const leftover = Math.round(total * 100) - floored.reduce((a, b) => a + b, 0);
  if (!floored.length || !leftover) return floored.map((c) => c / 100);

  // The payer absorbs the rounding: they take the spare penny, and on a
  // negative leftover they're the one who gives it back. Everyone else is
  // ordered by largest remaining fraction.
  //
  // There can be more leftover pennies than there are shares (33.33% x3 of
  // 284.20 leaves 4 pennies for 3 people), so everyone takes a full round
  // first and only the rest goes by this order.
  const sign = leftover > 0 ? 1 : -1;
  const each = Math.floor(Math.abs(leftover) / floored.length);
  const remaining = Math.abs(leftover) % floored.length;
  const order = cents
    .map((c, i) => ({ i, rem: c - floored[i] }))
    .sort((a, b) => {
      const priority = Number(b.i === priorityIndex) - Number(a.i === priorityIndex);
      return priority !== 0 ? priority : (b.rem - a.rem) * sign;
    })
    .map((x) => x.i);
  order.forEach((i, rank) => {
    floored[i] += sign * (each + (rank < remaining ? 1 : 0));
  });
  return floored.map((c) => c / 100);
}

function sanitizeNumericInput(text: string): string {
  let s = text.replace(/,/g, '.').replace(/[^0-9.]/g, '');
  const firstDot = s.indexOf('.');
  if (firstDot !== -1) {
    s = s.slice(0, firstDot + 1) + s.slice(firstDot + 1).replace(/\./g, '');
  }
  return s;
}

function buildParticipants(board: Board, expense?: Expense): Participant[] {
  if (expense?.splits?.length) {
    const fromSplits: Participant[] = expense.splits.map((sp) => ({
      user: sp.user,
      isActive: true,
      amount: sp.share_amount,
      percentage: sp.percentage ?? 0,
    }));
    const extras: Participant[] = board.users
      .filter((u) => !expense.splits.some((s) => s.user.id === u.id))
      .map((u) => ({ user: u, isActive: false, amount: 0, percentage: 0 }));
    return [...fromSplits, ...extras].sort((a, b) =>
      a.user.username.localeCompare(b.user.username),
    );
  }
  return board.users
    .map((u) => ({ user: u, isActive: true, amount: 0, percentage: 0 }))
    .sort((a, b) => a.user.username.localeCompare(b.user.username));
}


// Reaches react-native-screens' `ScreenStackItem`, which takes this prop; expo-router's types only
// list the ones of the `Screen` inside it.
const NO_TOP_SAFE_AREA_INSET = {
  unstable_safeAreaEdges: { top: false },
} as NativeStackNavigationOptions['unstable_nativeProps'];

/**
 * Keeps the form clear of the see-through iOS header with an explicit `contentInset`. The other
 * ways to do it each break something:
 * - Automatic insets: React Native clamps programmatic scrolls to `contentInset`, which doesn't
 *   include what UIKit adds by itself, so KeyboardAwareScrollView can't scroll back to the top and
 *   the form jumps up by the header's height whenever the keyboard moves.
 * - Padding: UIKit sees content under the bar even at the top, so the scroll blur never clears.
 *
 * An inset alone doesn't move the content, hence `contentOffset`. It starts 1pt off and settles
 * once mounted because KeyboardAwareScrollView only learns the position from scroll events and
 * assumes 0 until then; the settling is what sends it the first one.
 */
function useIOSHeaderInset() {
  const headerHeight = useHeaderHeight();
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const frame = requestAnimationFrame(() => setSettled(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  return useMemo(
    () =>
      Platform.OS === 'ios'
        ? {
            contentInset: { top: headerHeight },
            contentOffset: { x: 0, y: settled ? -headerHeight : 1 - headerHeight },
          }
        : null,
    [headerHeight, settled]
  );
}

export function ExpenseForm({ expense, onSuccess, onCancel }: ExpenseFormProps) {
  const { t } = useTranslation('expense');
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const headerStyle = useHeaderGlobalStyle();
  const hasVerticalBar = useHasVerticalBar();
  const { headerOptions: scrollHeaderOptions, scrollRef, scrollOffset, contentInsetTop } = useScrollAwareHeader();
  const iosHeaderInset = useIOSHeaderInset();
  const { show: showToast } = useToast();
  const shareReceipt = useShareReceipt();
  const theme = useTheme();
  const currentBoard = useBoardStore((s) => s.currentBoard);
  const createExpense = useBoardStore((s) => s.createExpense);
  const updateExpense = useBoardStore((s) => s.updateExpense);
  const deleteExpense = useBoardStore((s) => s.deleteExpense);
  const currentUser = useUserStore((s) => s.currentUser);
  const { contentContainerStyle: tabletContentStyle, onLayout: onTabletLayout } =
    useTabletContentStyle();

  const [description, setDescription] = useState(expense?.description ?? '');
  const [amountText, setAmountText] = useState(
    expense ? expense.amount.toFixed(2) : '',
  );
  const [selectedDate, setSelectedDate] = useState(
    expense ? new Date(expense.date) : new Date(),
  );
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<ExpenseCategory | null>(
    expense?.category ?? null,
  );
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const [showCreateCategory, setShowCreateCategory] = useState(false);
  const [splitType, setSplitType] = useState<SplitTypeEnum>(
    expense?.split_type ?? 'equal',
  );
  const [participants, setParticipants] = useState<Participant[]>(() =>
    currentBoard ? buildParticipants(currentBoard, expense) : [],
  );
  const [selectedPayer, setSelectedPayer] = useState<User | null>(
    expense?.payer ?? currentUser ?? null,
  );
  const [showPayerPicker, setShowPayerPicker] = useState(false);
  const [editingField, setEditingField] = useState<'name' | 'amount' | null>(null);

  // currentUser may still be loading when this form mounts (e.g. cold start
  // straight into add-expense); adjust state during render as soon as it
  // arrives instead of syncing via an effect. Safe because the `selectedPayer`
  // guard makes this fire at most once (see https://react.dev/learn/you-might-not-need-an-effect).
  if (!expense && !selectedPayer && currentUser) {
    setSelectedPayer(currentUser);
  }
  const [isLoading, setIsLoading] = useState(false);
  // On iOS, Save is always the native accented checkmark (the same item the vertical bar gets);
  // the close button only goes native when there's a vertical bar to move it into.
  const nativeSubmit = Platform.OS === 'ios' || hasVerticalBar;

  const amount = parseFloat(amountText) || 0;
  const amountInvalid = !(amount > 0);

  const recalcSplits = useCallback(
    (parts: Participant[], type: SplitTypeEnum, total: number, payerId?: string) => {
      const active = parts.filter((p) => p.isActive);
      if (active.length === 0) return parts;
      // The API stores percentages as decimal(5,2) and rejects anything longer,
      // so an even share of three (33.333...) has to be rounded before it can
      // be submitted. The resulting 99.99% total is within the API's tolerance,
      // and it reconciles the leftover cent across the shares.
      const evenPercentage = Math.round((100 / active.length) * 100) / 100;
      const payerIndex = active.findIndex((p) => p.user.id === payerId);
      const shares = reconcileShares(
        active.map(() => total / active.length),
        total,
        payerIndex === -1 ? undefined : payerIndex,
      );
      const shareByUser = new Map(active.map((p, i) => [p.user.id, shares[i]]));
      return parts.map((p) => {
        if (!p.isActive) return { ...p, amount: 0, percentage: 0 };
        const share = shareByUser.get(p.user.id) ?? 0;
        if (type === 'equal') {
          return { ...p, amount: share, percentage: evenPercentage };
        }
        if (type === 'percentage') {
          return { ...p, percentage: evenPercentage };
        }
        return { ...p, amount: share };
      });
    },
    [],
  );

  // Equal splits are a pure function of the active participants and the
  // amount, so derive them for display/submission instead of syncing amount
  // changes into `participants` state via an effect. Manual per-person edits
  // for 'amount'/'percentage' modes still live directly in `participants`.
  const displayParticipants = useMemo(
    () =>
      splitType === 'equal'
        ? recalcSplits(participants, 'equal', amount, selectedPayer?.id)
        : participants,
    [participants, recalcSplits, splitType, amount, selectedPayer?.id],
  );

  function toggleParticipant(userId: string) {
    setParticipants((prev) => {
      const next = prev.map((p) =>
        p.user.id === userId ? { ...p, isActive: !p.isActive } : p,
      );
      if (splitType === 'equal')
        return recalcSplits(next, 'equal', amount, selectedPayer?.id);
      return next;
    });
  }

  function updateParticipantValue(userId: string, value: string) {
    const num = parseFloat(value) || 0;
    setParticipants((prev) =>
      prev.map((p) =>
        p.user.id === userId
          ? splitType === 'percentage'
            ? { ...p, percentage: num }
            : { ...p, amount: num }
          : p,
      ),
    );
  }

  function validateSplits(): string | null {
    if (!(currentBoard?.users.length)) return null;
    const active = displayParticipants.filter((p) => p.isActive);
    if (active.length === 0) return t('split.selectAtLeastOne');
    if (splitType === 'percentage') {
      const total = active.reduce((sum, p) => sum + p.percentage, 0);
      // Compare in hundredths so the tolerance matches the backend's exactly
      // (it allows 0.01) — 33.33 x3 sums to 99.99 but floats it to
      // 99.99000000000001, which a plain `- 100 > 0.01` would wrongly reject.
      if (Math.abs(Math.round(total * 100) - 10000) > 1) {
        return t('split.mustTotalPercent', { total: total.toFixed(2) });
      }
    } else if (splitType === 'amount') {
      const total = active.reduce((sum, p) => sum + p.amount, 0);
      if (Math.abs(Math.round(total * 100) - Math.round(amount * 100)) > 1) {
        return t('split.mustTotalAmount', {
          symbol: CURRENCY_SYMBOL,
          expected: amount.toFixed(2),
          total: total.toFixed(2),
        });
      }
    }
    return null;
  }

  // Hard requirements: Save is disabled outright when these are missing —
  // the backend rejects the request without them (payer_id is required) or
  // the numbers are simply nonsensical (a zero amount, or splits that don't
  // add up).
  const splitError = validateSplits();

  // What each person actually owes in percentage mode, reconciled the way the
  // server will reconcile it — so the row showing 33.34 is the row that really
  // gets the extra cent. Skipped while the percentages don't add up, since
  // there'd be no meaningful leftover to hand out.
  const percentageShares = useMemo(() => {
    if (splitType !== 'percentage' || splitError !== null) return null;
    const active = displayParticipants.filter((p) => p.isActive);
    const payerIndex = active.findIndex((p) => p.user.id === selectedPayer?.id);
    const shares = reconcileShares(
      active.map((p) => (p.percentage / 100) * amount),
      amount,
      payerIndex === -1 ? undefined : payerIndex,
    );
    return new Map(active.map((p, i) => [p.user.id, shares[i]]));
  }, [splitType, splitError, displayParticipants, amount, selectedPayer?.id]);

  useEffect(() => {
    Keyboard.dismiss();
  }, [showDatePicker, showCategoryPicker, showPayerPicker]);

  const validateAmount = useCallback(
    async (v: string) => (parseFloat(sanitizeNumericInput(v)) > 0 ? null : t('invalidAmount')),
    [t],
  );

  const isValid =
    description.trim().length > 0 &&
    !!selectedPayer &&
    !amountInvalid &&
    splitError === null;

  const submitExpense = useCallback(async () => {
    if (!currentBoard) return;
    setIsLoading(true);
    haptics.medium();
    try {
      const payload = {
        amount,
        description: description.trim(),
        category_id: selectedCategory?.id ?? null,
        date: formatDateForApi(selectedDate),
        split_type: splitType,
        payer_id: selectedPayer?.id,
        splits: displayParticipants
          .filter((p) => p.isActive)
          .map((p) => ({
            user: p.user.id,
            share_amount:
              splitType === 'percentage'
                ? ((p.percentage / 100) * amount).toFixed(2)
                : p.amount.toFixed(2),
            // decimal(5,2) server-side: a hand-typed 33.333 is rejected as-is.
            ...(splitType === 'percentage'
              ? { percentage: Math.round(p.percentage * 100) / 100 }
              : {}),
          })),
      };

      if (expense) {
        await updateExpense(expense.id, payload);
        haptics.success();
        showToast(t('updated'), 'success');
      } else {
        await createExpense(payload);
        haptics.success();
        showToast(t('saved'), 'success');
      }
      onSuccess();
    } catch (err) {
      haptics.error();
      showToast(parseDjangoError(err), 'error');
    } finally {
      setIsLoading(false);
    }
  }, [
    currentBoard,
    amount,
    description,
    selectedCategory,
    selectedDate,
    splitType,
    selectedPayer,
    displayParticipants,
    expense,
    updateExpense,
    createExpense,
    showToast,
    onSuccess,
    t,
  ]);

  const handleSubmit = useCallback(() => {
    if (!isValid || !currentBoard) return;
    submitExpense();
  }, [isValid, currentBoard, submitExpense]);

  async function handleDelete() {
    if (!expense) return;
    Alert.alert(
      t('delete.title'),
      t('delete.messageShort'),
      [
        { text: t('common:cancel'), style: 'cancel' },
        {
          text: t('common:delete'),
          style: 'destructive',
          onPress: async () => {
            setIsLoading(true);
            try {
              await deleteExpense(expense.id);
              haptics.success();
              showToast(t('delete.done'), 'success');
              onSuccess();
            } catch (err) {
              haptics.error();
              showToast(parseDjangoError(err), 'error');
            } finally {
              setIsLoading(false);
            }
          },
        },
      ],
    );
  }

  const categories = currentBoard?.expense_categories ?? [];
  const members = currentBoard?.users ?? [];

  return (
    <View className="flex-1">
      <Stack.Screen options={{
        ...headerStyle,
        ...scrollHeaderOptions,
        title: expense ? t('editTitle') : t('newTitle'),
        headerBackButtonDisplayMode: "minimal",
        // On iOS, `headerTransparent: false` is only there to stop iOS 27's bar minimization, which
        // react-native-screens enables for translucent headers and which would resize the header
        // the form is inset by. The bar itself is see-through and the form runs under it (see
        // `useIOSHeaderInset`), so it gets the same scroll blur as other screens.
        ...(Platform.OS === 'ios'
          ? {
              headerTransparent: false,
              headerStyle: { backgroundColor: 'transparent' },
              unstable_nativeProps: NO_TOP_SAFE_AREA_INSET,
            }
          : null),
        // Native items instead where noted (VerticalBarHeaderActions below).
        headerLeft: expense && Platform.OS === "ios" && !hasVerticalBar ? () => <HeaderCloseButton onPress={onCancel} /> : undefined,
        headerRight: nativeSubmit ? undefined : () =>
          isLoading ? (
            <ActivityIndicator size="small" color={theme.accent} />
          ) : (
            <HeaderButton onPress={handleSubmit} disabled={!isValid} tone="emphasized">
              {t('common:save')}
            </HeaderButton>
          ),
      }} />
      {nativeSubmit && (
        <VerticalBarHeaderActions
          onClose={expense && hasVerticalBar ? onCancel : undefined}
          closeLabel={t('common:close')}
          submit={{ label: t('common:save'), onPress: handleSubmit, disabled: !isValid, loading: isLoading }}
        />
      )}
      <FrostedHeaderFrame scrollOffset={scrollOffset}>
      <KeyboardAwareScrollView
        ref={scrollRef}
        onLayout={onTabletLayout}
        className="flex-1 bg-background"
        contentContainerStyle={{
          padding: 16,
          paddingTop: contentInsetTop + 16,
          paddingBottom: insets.bottom + 32,
          ...tabletContentStyle
        }}
        contentInsetAdjustmentBehavior="never"
        {...iosHeaderInset}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {/* Description + Amount */}
        <SegmentedList className="mb-3">
          {expense ? (
            <>
              <SegmentedRow
                onPress={() => setEditingField('name')}
                leading={<Text className="text-foreground">{t('name')}</Text>}
                trailing={
                  <View className="flex-row items-center gap-2 shrink">
                    <Text className="text-foreground-secondary max-w-50" numberOfLines={1}>
                      {description}
                    </Text>
                    <Chevron />
                  </View>
                }
              />
              <SegmentedRow
                onPress={() => setEditingField('amount')}
                leading={<Text className="text-foreground">{t('amount')}</Text>}
                trailing={
                  <View className="flex-row items-center gap-2">
                    <Text className="text-foreground-secondary font-basteleur-bold">
                      {CURRENCY_SYMBOL}{amountText}
                    </Text>
                    <Chevron />
                  </View>
                }
              />
            </>
          ) : (
            <>
              <SegmentedRow
                trailing={
                  <View className="flex items-center mt-0.5">
                    <TextInput
                      className="text-foreground min-w-50 max-w-[80%] text-right"
                      // Vertical padding rather than hitSlop alone on Android: it grows the
                      // input's real bounds, which Android needs — it won't dispatch a touch
                      // that lands outside the parent row's box, so slop past the row's edge is
                      // dead. iOS honours hitSlop, so it keeps the row at its normal height.
                      style={{
                        includeFontPadding: false,
                        paddingVertical: Platform.OS === 'android' ? 10 : 0,
                        textAlignVertical: 'center',
                      }}
                      placeholder={t('descriptionPlaceholder')}
                      placeholderTextColor="#999"
                      value={description}
                      onChangeText={setDescription}
                      // The tw TextInput floors iOS input text at this size; 14 matches the
                      // default size of the row labels.
                      minimumFontSize={Platform.OS === 'ios' ? 14 : undefined}
                      returnKeyType="next"
                      autoCorrect={false}
                      hitSlop={{ top: 4, bottom: 4, left: 12, right: 12 }}
                    />
                  </View>
                }
              >
                <Text className="text-foreground min-w-fit">{t('name')}</Text>
              </SegmentedRow>

              <SegmentedRow
                trailing={
                  <View className="flex-row items-center gap-1 font-basteleur-bold">
                    <Text
                      className={`font-basteleur-bold top-0.25 ${amountText.length > 0 && amountInvalid ? 'text-red-500' : 'text-gray-500 dark:text-gray-500'}`}
                    >
                      {CURRENCY_SYMBOL}
                    </Text>
                    <TextInput
                      // No min width: the input sizes to its text (or the placeholder), so the
                      // digits sit right after the currency symbol; hitSlop keeps the target big.
                      className={`text-right font-basteleur-bold ${amountText.length > 0 && amountInvalid ? 'text-red-500' : 'text-foreground'}`}
                      style={{ includeFontPadding: false, paddingVertical: 0, textAlignVertical: 'center' }}
                      placeholder="0.00"
                      placeholderTextColor="#999"
                      value={amountText}
                      numberOfLines={1}
                      minimumFontSize={17}
                      onChangeText={(t) => setAmountText(sanitizeNumericInput(t))}
                      keyboardType="decimal-pad"
                      inputAccessoryViewID={Platform.OS === 'ios' ? 'hide-keyboard-amount' : undefined}
                      hitSlop={{ top: 12, bottom: 12, left: 48, right: 16 }}
                    />
                    <HideKeyboardAccessory nativeID="hide-keyboard-amount" />
                  </View>
                }
              >
                <Text className="text-foreground">{t('amount')}</Text>
              </SegmentedRow>
            </>
          )}

          {/* Date */}
          <SegmentedRow
            onPress={() => setShowDatePicker(true)}
            trailing={
              <View className="flex-row items-center gap-2">
                <Text className="text-foreground-secondary">
                  {formatExpenseDate(selectedDate)}
                </Text>
                <Chevron />
              </View>
            }
          >
            <Text className="text-foreground">{t('date')}</Text>
            {showDatePicker && Platform.OS === 'android' && (
              <DateTimePicker
                value={selectedDate}
                mode="date"
                display="default"
                presentation="dialog"
                onValueChange={(_, date) => {
                  setShowDatePicker(false);
                  setSelectedDate(date);
                }}
                onDismiss={() => setShowDatePicker(false)}
              />
            )}
          </SegmentedRow>

          {/* Category */}
          <SegmentedRow
            onPress={() => setShowCategoryPicker(true)}
            trailing={
              <View className="flex-row items-center gap-2">
                <Text className="text-foreground-secondary">
                  {selectedCategory ? `${selectedCategory.emoji} ${selectedCategory.name}` : t('common:none')}
                </Text>
                <Chevron />
              </View>
            }
          >
            <Text className="text-foreground">{t('category')}</Text>
          </SegmentedRow>

          {/* Paid by */}
          {members.length > 0 && (
            <SegmentedRow
              onPress={() => setShowPayerPicker(true)}
              trailing={
                <View className="flex-row items-center gap-2">
                  <Text className="text-foreground-secondary">
                    {selectedPayer ? userName(selectedPayer) : t('common:select')}
                  </Text>
                  <Chevron />
                </View>
              }
            >
              <Text className="text-foreground">{t('paidByLabel')}</Text>
            </SegmentedRow>
          )}
        </SegmentedList>

        {/* Split section */}
        {members.length > 0 && (
          <>
            <SectionTitle>{t('split.title')}</SectionTitle>
            <SegmentedList className="mb-3">
              <SegmentedRow>
                <View className="flex-row items-end gap-2 w-full"> 
                  <Picker
                    style={{ width: "100%" }}
                    options={[
                      { label: t('split.equal'), value: 'equal' as SplitTypeEnum },
                      { label: t('split.percent'), value: 'percentage' as SplitTypeEnum },
                      { label: t('split.amount'), value: 'amount' as SplitTypeEnum },
                    ]}
                    tintColor={theme.accent}
                    textColor={theme.text}
                    value={splitType}
                    onChange={(v) => {
                      setSplitType(v);
                      setParticipants((prev) => recalcSplits(prev, v, amount, selectedPayer?.id));
                    }}
                  />
                </View>
              </SegmentedRow>
              {displayParticipants.map((p) => (
                <ParticipantRow
                  key={p.user.id}
                  participant={p}
                  splitType={splitType}
                  previewAmount={percentageShares?.get(p.user.id)}
                  onToggle={() => toggleParticipant(p.user.id)}
                  onValueChange={(v) => updateParticipantValue(p.user.id, v)}
                />
              ))}
            </SegmentedList>
            {/* Save is disabled while this is set, so say why — otherwise the
                button just greys out with no explanation. */}
            {splitError && (
              <Text className="text-red-500 text-sm font-basteleur-bold -mt-2 mb-3 px-2">
                {splitError}
              </Text>
            )}
          </>
        )}

        {/* Delete (edit mode) */}
        {expense && (
          <>
            <Text className="text-xs text-foreground-secondary text-center mb-3">
              {t('createdAt', { date: formatDateTime(expense.created_at) })}
            </Text>
            <SegmentedList className="mt-3">
              <SegmentedRow onPress={() => shareReceipt(expense)} destructive centerContent>
                <Text className="font-semibold text-foreground">{t('shareExpense')}</Text>
              </SegmentedRow>
              <SegmentedRow onPress={handleDelete} destructive centerContent>
                <Text className="text-red-500 font-semibold">{t('delete.title')}</Text>
              </SegmentedRow>
            </SegmentedList>
          </>
        )}
      </KeyboardAwareScrollView>
      </FrostedHeaderFrame>

      {expense && (
        <>
          <EditFieldSheet
            visible={editingField === 'name'}
            onClose={() => setEditingField(null)}
            title={t('name')}
            value={description}
            placeholder={t('descriptionPlaceholder')}
            required
            successMessage={null}
            onSave={setDescription}
          />
          <EditFieldSheet
            visible={editingField === 'amount'}
            onClose={() => setEditingField(null)}
            title={t('amount')}
            value={amountText}
            placeholder="0.00"
            keyboardType="decimal-pad"
            // Font size via style, not text-xl: that also sets a line height, which
            // TextInput and Text lay out differently. `top` nudges both down without
            // resizing the row: Basteleur's digits have no descenders, so its reserved
            // descent leaves them sitting visibly above centre.
            prefix={
              <Text className="text-foreground-secondary font-basteleur-bold" style={{ fontSize: 16, includeFontPadding: false, top: 3 }}>
                {CURRENCY_SYMBOL}
              </Text>
            }
            textClassName="font-basteleur-bold"
            textStyle={{
              fontSize: 16,
              top: 3,
              includeFontPadding: false,
              paddingVertical: 0,
              textAlignVertical: 'center',
            }}
            required
            successMessage={null}
            onValidate={validateAmount}
            onSave={(v) => setAmountText(parseFloat(sanitizeNumericInput(v)).toFixed(2))}
          />
        </>
      )}

      {/* Date picker sheet (iOS and web — Android uses its native dialog above) */}
      {Platform.OS !== 'android' && (
        <BottomSheet
          index={showDatePicker ? 0 : -1}
          onClose={() => setShowDatePicker(false)}
          enablePanDownToClose
          handleComponent={null}
          backgroundStyle={{ backgroundColor: theme.background }}
        >
          <BottomSheetView>
            <BottomSheetScrollView
              className={Platform.select({ ios: 'px-4 pt-5', default: 'px-4 pb-3 pt-4' })}
              showsVerticalScrollIndicator={false}
            >
              <SectionTitle first>{t('date')}</SectionTitle>
              <DateTimePicker
                value={selectedDate}
                accentColor={theme.accent}
                style={{ marginTop: -20 }}
                mode="date"
                display="inline"
                onValueChange={(_, date) => {
                  setSelectedDate(date);
                  setShowDatePicker(false);
                }}
              />
            </BottomSheetScrollView>
          </BottomSheetView>
        </BottomSheet>
      )}

      {/* Category picker sheet */}
      <BottomSheet
        index={showCategoryPicker ? 0 : -1}
        onClose={() => setShowCategoryPicker(false)}
        enablePanDownToClose
        backgroundStyle={{ backgroundColor: theme.background }}
        handleComponent={Platform.OS === 'ios' ? null : undefined}
      >
        <BottomSheetView>
          <BottomSheetScrollView
            className={Platform.select({ ios: 'px-4 pt-5', android: 'px-4' })}
            showsVerticalScrollIndicator={false}
          >
            <SectionTitle first>{t('category')}</SectionTitle>
            <SegmentedList>
              <SegmentedRow
                onPress={() => { setSelectedCategory(null); setShowCategoryPicker(false); }}
                trailing={!selectedCategory ? <SymbolView name={{ ios: "checkmark", android: "check" }} size={16} tintColor={theme.accent} /> : null}
              >
                <View className="flex-row items-center gap-3 -ml-0.5">
                  <CategoryIcon category={undefined} size={32} />
                  <Text className="text-foreground">{t('common:none')}</Text>
                </View>
              </SegmentedRow>
              {categories.map((cat) => (
                <SegmentedRow
                  key={cat.id}
                  onPress={() => { setSelectedCategory(cat); setShowCategoryPicker(false); }}
                  trailing={selectedCategory?.id === cat.id ? <SymbolView name={{ ios: "checkmark", android: "check" }} size={16} tintColor={theme.accent} /> : null}
                >
                  <View className="flex-row items-center gap-3 -ml-0.5">
                    <CategoryIcon category={cat} size={32} />
                    <Text className="text-foreground">{cat.name}</Text>
                  </View>
                </SegmentedRow>
              ))}
            </SegmentedList>
            <SegmentedList className={Platform.OS === 'android' ? 'mt-3 mb-4' : 'mt-3 mb-10'}>
              <SegmentedRow
                onPress={() => {
                  setShowCategoryPicker(false);
                  setShowCreateCategory(true);
                }}
                trailing={<Chevron />}
              >
                <Text className="text-foreground">{t('board:settings.addCategory')}</Text>
              </SegmentedRow>
            </SegmentedList>
          </BottomSheetScrollView>
        </BottomSheetView>
      </BottomSheet>

      {/* Add category sheet */}
      <CreateCategorySheet
        visible={showCreateCategory}
        onClose={() => setShowCreateCategory(false)}
        onCreated={(category) => {
          setSelectedCategory(category);
          setShowCategoryPicker(false);
        }}
      />

      {/* Payer picker sheet */}
      <BottomSheet
        index={showPayerPicker ? 0 : -1}
        onClose={() => setShowPayerPicker(false)}
        enablePanDownToClose
        backgroundStyle={{ backgroundColor: theme.background }}
        handleComponent={null}
      >
        <BottomSheetView>
          <BottomSheetScrollView
            className={Platform.select({ ios: 'px-4 pt-5', android: 'px-4 pb-4', default: 'px-4 pb-10' })}
            showsVerticalScrollIndicator={false}
          >
            <SectionTitle first>{t('paidByLabel')}</SectionTitle>
            <SegmentedList>
              {members.map((user) => (
                <SegmentedRow
                  key={user.id}
                  onPress={() => { setSelectedPayer(user); setShowPayerPicker(false); }}
                  trailing={
                    selectedPayer?.id === user.id
                      ? <SymbolView name={{ ios: "checkmark", android: "check" }} size={16} tintColor={theme.accent} />
                      : null
                  }
                >
                  <View className="flex-row items-center gap-3">
                    <UserAvatar user={user} size={32} />
                    <Text className="text-foreground">{userName(user)}</Text>
                  </View>
                </SegmentedRow>
              ))}
            </SegmentedList>
          </BottomSheetScrollView>
        </BottomSheetView>
      </BottomSheet>
    </View>
  );
}

function HideKeyboardAccessory({ nativeID }: { nativeID: string }) {
  const { t } = useTranslation('expense');
  const theme = useTheme();
  if (Platform.OS !== 'ios') return null;
  // Fabric leaves a placeholder view where InputAccessoryView is declared: absolutely
  // positioned and sized to the whole screen. Next to a TextInput it sits on top of the field
  // and swallows every tap on it. The wrapper takes it out of hit-testing; the accessory's
  // content is reparented into the keyboard's window, so its own button still gets touches.
  return (
    <View pointerEvents="none" collapsable={false} style={{ position: 'absolute', width: 0, height: 0 }}>
    <InputAccessoryView nativeID={nativeID} backgroundColor="transparent">
      <View style={{ height: 56, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 }}>
        {isLiquidGlassAvailable() ? (
          <GlassView
            glassEffectStyle="regular"
            isInteractive
            style={{ height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' }}
          >
            <Pressable
              onPress={() => Keyboard.dismiss()}
              hitSlop={8}
              className="flex-row items-center justify-center gap-2 px-4 py-2 rounded-full"
            >
              <SymbolView name={"chevron.down"} tintColor={theme.text} size={18} />
              <Text className="text-foreground">{t('common:hideKeyboard')}</Text>
            </Pressable>
          </GlassView>
        ) : (
          <Pressable
            onPress={() => Keyboard.dismiss()}
            hitSlop={8}
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: theme.backgroundElement,
            }}
          >
            <SymbolView name={{ android: "keyboard_arrow_down" }} tintColor={theme.text} size={18} />
          </Pressable>
        )}
      </View>
    </InputAccessoryView>
    </View>
  );
}

function ParticipantRow({
  participant,
  splitType,
  previewAmount,
  onToggle,
  onValueChange,
}: {
  participant: Participant;
  splitType: SplitTypeEnum;
  previewAmount?: number;
  onToggle: () => void;
  onValueChange: (v: string) => void;
}) {
  const displayName =
    participant.user.first_name || participant.user.username;
  const currentValue =
    (splitType === 'percentage' ? participant.percentage : participant.amount) ?? 0;

  const [localText, setLocalText] = useState(currentValue.toFixed(2));
  const [prevCurrentValue, setPrevCurrentValue] = useState(currentValue);

  // Adjust local text when currentValue changes for a reason other than the
  // user's own typing (split type switch, equal recalc) — done during render
  // rather than in an effect, per React's guidance for syncing derived state
  // from props without an extra render pass. Refs can't be read/written
  // during render, so the "previous value" tracker is state, not a ref. An
  // empty field parses as 0 same as the underlying value, so it's left alone
  // instead of being snapped back to "0.00" — otherwise there'd be no way to
  // clear the field to type a new number.
  // Object.is (not !==) because `!==` never converges when currentValue is
  // NaN — NaN !== NaN is always true, which pins this in a render-phase
  // update loop until React's re-render limit throws.
  if (!Object.is(prevCurrentValue, currentValue)) {
    setPrevCurrentValue(currentValue);
    const localValue = localText === '' ? 0 : parseFloat(localText);
    if (!Object.is(localValue, currentValue)) {
      setLocalText(currentValue.toFixed(2));
    }
  }

  function handleChangeText(t: string) {
    const sanitized = sanitizeNumericInput(t);
    setLocalText(sanitized);
    onValueChange(sanitized);
  }

  const theme = useTheme();
  const isEditable = splitType !== 'equal' && participant.isActive;

  return (
    <SegmentedRow
      onPress={onToggle}
      leading={
        <View className="flex-1">
          <View className="flex-row items-center gap-3">
            <View
              className={`transition-colors w-5 h-5 rounded-full border-2 items-center justify-center ${
                participant.isActive ? '' : 'border-zinc-400'
              }`}
              style={
                participant.isActive
                  ? { backgroundColor: theme.accent, borderColor: theme.accent }
                  : undefined
              }
            >
              {participant.isActive && (
                <SymbolView name={{ ios: "checkmark", android: "check" }} size={Platform.OS === "ios" ? 12 : 16} tintColor={theme.onAccent} />
              )}
            </View>
            <Text
              className={`${
                participant.isActive
                  ? 'text-foreground'
                  : 'text-zinc-400'
              }`}
            >
              {displayName}
            </Text>
          </View>
        </View>
      }
      trailing={
        <View className="flex-row items-center gap-1 font-basteleur-bold">
          {/* In percentage mode the % is the input, so show the money it works
              out to — including whoever picks up the rounding cent. */}
          {previewAmount !== undefined && participant.isActive && (
            <Text className="text-sm text-foreground-secondary font-basteleur-bold mr-2">
              {CURRENCY_SYMBOL}
              {formatAmount(previewAmount)}
            </Text>
          )}
          {<Text className="text-sm text-gray-500 dark:text-gray-500 font-basteleur-bold">{splitType !== "percentage" ? CURRENCY_SYMBOL : "%"}</Text>}
          <TextInput
            className={clsx("text-foreground-secondary font-basteleur-bold text-right min-w-15", {
              "text-foreground!": isEditable
            })}
            // Vertical padding rather than hitSlop alone on Android: it grows the
            // input's real bounds, which Android needs — it won't dispatch a touch that
            // lands outside the parent row's box, so slop past the row's edge is dead.
            // iOS honours hitSlop, so it keeps the row at its normal height.
            style={{
              includeFontPadding: false,
              paddingVertical: Platform.OS === 'android' ? 10 : 0,
              textAlignVertical: 'center',
            }}
            value={localText}
            onChangeText={handleChangeText}
            numberOfLines={1}
            minimumFontSize={18}
            keyboardType="decimal-pad"
            inputAccessoryViewID={Platform.OS === 'ios' ? `hide-keyboard-${participant.user.id}` : undefined}
            editable={isEditable}
            selectTextOnFocus
            hitSlop={64}
            // The whole row toggles the participant; an editable input claims the
            // touch itself so tapping the amount focuses it instead of toggling.
            // A read-only one lets the touch through to the row's press handler.
            pointerEvents={isEditable ? 'auto' : 'none'}
          />
          <HideKeyboardAccessory nativeID={`hide-keyboard-${participant.user.id}`} />
        </View>
      }
    />
  );
}

