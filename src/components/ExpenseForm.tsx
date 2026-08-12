import { useToast } from '@/components/Toast';
import BottomSheet, { BottomSheetView } from '@/components/ui/bottom-sheet';
import { CategoryIcon } from '@/components/ui/CategoryIcon';
import { HeaderButton } from '@/components/ui/HeaderButton';
import { Chevron, SectionTitle, SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { CURRENCY_SYMBOL } from '@/constants/app';
import { useHeaderGlobalStyle } from '@/hooks/use-header-background';
import { useTheme } from '@/hooks/use-theme';
import { parseDjangoError } from '@/lib/api';
import { formatDateForApi, formatDateTime, formatExpenseDate } from '@/lib/date';
import { haptics } from '@/lib/haptics';
import { useBoardStore } from '@/store/board';
import { useUserStore } from '@/store/user';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from '@/tw';
import type { Board, Expense, ExpenseCategory, SplitTypeEnum, User } from '@/types';
import { userName } from '@/types';
import DateTimePicker from '@expo/ui/community/datetime-picker';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { useNavigation } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Alert, InputAccessoryView, Keyboard, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { UserAvatar } from './ui/UserAvatar';

import clsx from "clsx";
import { CreateCategorySheet } from './CreateCategorySheet';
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


export function ExpenseForm({ expense, onSuccess, onCancel }: ExpenseFormProps) {
  const { t } = useTranslation('expense');
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const headerStyle = useHeaderGlobalStyle();
  const { show: showToast } = useToast();
  const theme = useTheme();
  const currentBoard = useBoardStore((s) => s.currentBoard);
  const createExpense = useBoardStore((s) => s.createExpense);
  const updateExpense = useBoardStore((s) => s.updateExpense);
  const deleteExpense = useBoardStore((s) => s.deleteExpense);
  const currentUser = useUserStore((s) => s.currentUser);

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

  // currentUser may still be loading when this form mounts (e.g. cold start
  // straight into add-expense); adjust state during render as soon as it
  // arrives instead of syncing via an effect. Safe because the `selectedPayer`
  // guard makes this fire at most once (see https://react.dev/learn/you-might-not-need-an-effect).
  if (!expense && !selectedPayer && currentUser) {
    setSelectedPayer(currentUser);
  }
  const [isLoading, setIsLoading] = useState(false);

  const amount = parseFloat(amountText) || 0;
  const amountInvalid = !(amount > 0);

  const recalcSplits = useCallback(
    (parts: Participant[], type: SplitTypeEnum, total: number) => {
      const active = parts.filter((p) => p.isActive);
      if (active.length === 0) return parts;
      // The API stores percentages as decimal(5,2) and rejects anything longer,
      // so an even share of three (33.333...) has to be rounded before it can
      // be submitted. The resulting 99.99% total is within the API's tolerance,
      // and it reconciles the leftover cent across the shares.
      const evenPercentage = Math.round((100 / active.length) * 100) / 100;
      return parts.map((p) => {
        if (!p.isActive) return { ...p, amount: 0, percentage: 0 };
        if (type === 'equal') {
          return { ...p, amount: total / active.length, percentage: evenPercentage };
        }
        if (type === 'percentage') {
          return { ...p, percentage: evenPercentage };
        }
        return { ...p, amount: total / active.length };
      });
    },
    [],
  );

  // Equal splits are a pure function of the active participants and the
  // amount, so derive them for display/submission instead of syncing amount
  // changes into `participants` state via an effect. Manual per-person edits
  // for 'amount'/'percentage' modes still live directly in `participants`.
  const displayParticipants = useMemo(
    () => (splitType === 'equal' ? recalcSplits(participants, 'equal', amount) : participants),
    [participants, recalcSplits, splitType, amount],
  );

  function toggleParticipant(userId: string) {
    setParticipants((prev) => {
      const next = prev.map((p) =>
        p.user.id === userId ? { ...p, isActive: !p.isActive } : p,
      );
      if (splitType === 'equal') return recalcSplits(next, 'equal', amount);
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
  const isValid =
    description.trim().length > 0 &&
    !!selectedPayer &&
    !amountInvalid &&
    validateSplits() === null;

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

  useEffect(() => {
    navigation.setOptions({
      title: expense ? t('editTitle') : t('newTitle'),
      headerLeft: () => <HeaderCloseButton onPress={onCancel} />,
      headerRight: () =>
        isLoading ? (
          <ActivityIndicator size="small" />
        ) : (
          <HeaderButton onPress={handleSubmit} disabled={!isValid} tone="emphasized">
            {t('common:save')}
          </HeaderButton>
        ),
      ...headerStyle,
    });
  }, [navigation, expense, isValid, isLoading, description, amountText, selectedCategory, selectedPayer, selectedDate, splitType, displayParticipants, onCancel, handleSubmit, headerStyle, theme, t]);

  return (
    <View className="flex-1">
      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          className="flex-1 bg-background"
          contentContainerStyle={{
            padding: 16,
            paddingBottom: insets.bottom + 32,
          }}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          {/* Description + Amount */}
          <SegmentedList className="mb-3">
            <SegmentedRow
              trailing={
                <View className="flex items-center mt-0.5">
                  <TextInput
                    className="text-foreground min-w-50 max-w-[80%] text-right"
                    style={{ includeFontPadding: false, paddingVertical: 0, textAlignVertical: 'center' }}
                    placeholder={t('descriptionPlaceholder')}
                    placeholderTextColor="#999"
                    value={description}
                    onChangeText={setDescription}
                    minimumFontSize={Platform.OS === 'ios' ? 17 : undefined}
                    returnKeyType="next"
                    autoCorrect={false}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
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
                    className={`text-sm font-basteleur-bold ${amountText.length > 0 && amountInvalid ? 'text-red-500' : 'text-gray-500 dark:text-gray-500'}`}
                  >
                    {CURRENCY_SYMBOL}
                  </Text>
                  <TextInput
                    className={`text-right font-basteleur-bold ${amountText.length > 0 && amountInvalid ? 'text-red-500' : 'text-foreground'}`}
                    style={{ minWidth: 50, includeFontPadding: false, paddingVertical: 0, textAlignVertical: 'center' }}
                    placeholder="0.00"
                    placeholderTextColor="#999"
                    value={amountText}
                    numberOfLines={1}
                    minimumFontSize={17}
                    onChangeText={(t) => setAmountText(sanitizeNumericInput(t))}
                    keyboardType="decimal-pad"
                    inputAccessoryViewID={Platform.OS === 'ios' ? 'hide-keyboard-amount' : undefined}
                    hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                  />
                  <HideKeyboardAccessory nativeID="hide-keyboard-amount" />
                </View>
              }
            >
              <Text className="text-foreground">{t('amount')}</Text>
            </SegmentedRow>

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
            </SegmentedRow>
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
                      tintColor={theme.accentLight}
                      textColor={theme.text}
                      value={splitType}
                      onChange={(v) => {
                        setSplitType(v);
                        setParticipants((prev) => recalcSplits(prev, v, amount));
                      }}
                    />
                  </View>
                </SegmentedRow>
                {displayParticipants.map((p) => (
                  <ParticipantRow
                    key={p.user.id}
                    participant={p}
                    splitType={splitType}
                    onToggle={() => toggleParticipant(p.user.id)}
                    onValueChange={(v) => updateParticipantValue(p.user.id, v)}
                  />
                ))}
              </SegmentedList>
            </>
          )}

          {/* Delete (edit mode) */}
          {expense && (
            <>
              <Text className="text-xs text-foreground-secondary text-center mb-3">
                {t('createdAt', { date: formatDateTime(expense.created_at) })}
              </Text>
              <SegmentedList className="mt-3">
                <SegmentedRow onPress={handleDelete} destructive centerContent>
                  <Text className="text-red-500 font-medium">{t('delete.title')}</Text>
                </SegmentedRow>
              </SegmentedList>
            </>
          )}
        </ScrollView>

        {/* Date picker sheet (iOS only — Android uses its native dialog above) */}
        {Platform.OS === 'ios' && (
          <BottomSheet
            index={showDatePicker ? 0 : -1}
            onClose={() => setShowDatePicker(false)}
            enablePanDownToClose
            handleComponent={null}
            backgroundStyle={{ backgroundColor: theme.background }}
          >
            <BottomSheetView>
              <ScrollView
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
              </ScrollView>
            </BottomSheetView>
          </BottomSheet>
        )}

        {/* Category picker sheet */}
        <BottomSheet
          index={showCategoryPicker ? 0 : -1}
          onClose={() => setShowCategoryPicker(false)}
          enablePanDownToClose
          backgroundStyle={{ backgroundColor: theme.background }}
          handleComponent={null}
        >
          <BottomSheetView>
            <ScrollView
              className={Platform.select({ ios: 'px-4 pt-5', default: 'px-4 pb-10' })}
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
              <SegmentedList className='mt-3'>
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
            </ScrollView>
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
            <ScrollView
              className={Platform.select({ ios: 'px-4 pt-5', default: 'px-4 pb-10' })}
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
            </ScrollView>
          </BottomSheetView>
        </BottomSheet>
      </KeyboardAvoidingView>
    </View>
  );
}

function HideKeyboardAccessory({ nativeID }: { nativeID: string }) {
  const { t } = useTranslation('expense');
  const theme = useTheme();
  if (Platform.OS !== 'ios') return null;
  return (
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
  );
}

function ParticipantRow({
  participant,
  splitType,
  onToggle,
  onValueChange,
}: {
  participant: Participant;
  splitType: SplitTypeEnum;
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

  return (
    <SegmentedRow
      leading={
        <Pressable onPress={onToggle} className="flex-1">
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
                <SymbolView name={{ ios: "checkmark", android: "check" }} size={12} tintColor={"white"} />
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
        </Pressable>
      }
      trailing={
        <View className="flex-row items-center gap-1 font-basteleur-bold">
          {<Text className="text-sm text-gray-500 dark:text-gray-500 font-basteleur-bold">{splitType !== "percentage" ? CURRENCY_SYMBOL : "%"}</Text>}
          <TextInput
            className={clsx("text-foreground-secondary font-basteleur-bold text-right min-w-15", {
              "text-foreground!": splitType !== 'equal' && participant.isActive
            })}
            style={{ includeFontPadding: false, paddingVertical: 0, textAlignVertical: 'center' }}
            value={localText}
            onChangeText={handleChangeText}
            numberOfLines={1}
            minimumFontSize={17}
            keyboardType="decimal-pad"
            inputAccessoryViewID={Platform.OS === 'ios' ? `hide-keyboard-${participant.user.id}` : undefined}
            editable={splitType !== 'equal' && participant.isActive}
            selectTextOnFocus
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          />
          <HideKeyboardAccessory nativeID={`hide-keyboard-${participant.user.id}`} />
        </View>
      }
    />
  );
}

