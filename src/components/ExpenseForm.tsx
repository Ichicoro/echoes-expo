import { useToast } from '@/components/Toast';
import { HeaderButton } from '@/components/ui/HeaderButton';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Chevron, SectionTitle, SegmentedList, SegmentedRow } from '@/components/ui/SegmentedList';
import { ANDROID_HEADER_HEIGHT, CURRENCY_SYMBOL } from '@/constants/app';
import { useTheme } from '@/hooks/use-theme';
import { parseDjangoError } from '@/lib/api';
import { formatDateForApi } from '@/lib/date';
import { haptics } from '@/lib/haptics';
import { useBoardStore } from '@/store/board';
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
import BottomSheet, { BottomSheetView } from '@expo/ui/community/bottom-sheet';
import DateTimePicker from '@expo/ui/community/datetime-picker';
import { format } from 'date-fns';
import { useNavigation } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { UserAvatar } from './ui/UserAvatar';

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
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const headerHeight = insets.top + ANDROID_HEADER_HEIGHT;
  const { show: showToast } = useToast();
  const theme = useTheme();
  const currentBoard = useBoardStore((s) => s.currentBoard);
  const createExpense = useBoardStore((s) => s.createExpense);
  const updateExpense = useBoardStore((s) => s.updateExpense);
  const deleteExpense = useBoardStore((s) => s.deleteExpense);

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
  const [splitType, setSplitType] = useState<SplitTypeEnum>(
    expense?.split_type ?? 'equal',
  );
  const [participants, setParticipants] = useState<Participant[]>(() =>
    currentBoard ? buildParticipants(currentBoard, expense) : [],
  );
  const [selectedPayer, setSelectedPayer] = useState<User | null>(
    expense?.payer ?? null,
  );
  const [showPayerPicker, setShowPayerPicker] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const amount = parseFloat(amountText) || 0;
  const isValid = description.trim().length > 0 && amount > 0;

  const recalcSplits = useCallback(
    (parts: Participant[], type: SplitTypeEnum, total: number) => {
      const active = parts.filter((p) => p.isActive);
      if (active.length === 0) return parts;
      return parts.map((p) => {
        if (!p.isActive) return { ...p, amount: 0, percentage: 0 };
        if (type === 'equal') {
          return { ...p, amount: total / active.length, percentage: 100 / active.length };
        }
        if (type === 'percentage') {
          return { ...p, percentage: 100 / active.length };
        }
        return { ...p, amount: total / active.length };
      });
    },
    [],
  );

  useEffect(() => {
    if (splitType === 'equal') {
      setParticipants((prev) => recalcSplits(prev, 'equal', amount));
    }
  }, [amountText, splitType]);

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

  async function handleSubmit() {
    if (!isValid || !currentBoard) return;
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
        splits: participants
          .filter((p) => p.isActive)
          .map((p) => ({
            user: p.user.id,
            share_amount:
              splitType === 'percentage'
                ? ((p.percentage / 100) * amount).toFixed(2)
                : p.amount.toFixed(2),
            ...(splitType === 'percentage' ? { percentage: p.percentage } : {}),
          })),
      };

      if (expense) {
        await updateExpense(expense.id, payload);
        haptics.success();
        showToast('Expense updated!', 'success');
      } else {
        await createExpense(payload);
        haptics.success();
        showToast('Expense saved!', 'success');
      }
      onSuccess();
    } catch (err) {
      haptics.error();
      showToast(parseDjangoError(err), 'error');
    } finally {
      setIsLoading(false);
    }
  }

  async function handleDelete() {
    if (!expense) return;
    Alert.alert(
      'Delete Expense',
      'This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setIsLoading(true);
            try {
              await deleteExpense(expense.id);
              haptics.success();
              showToast('Expense deleted!', 'success');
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
      title: expense ? 'Edit Expense' : 'New Expense',
      headerLeft: () => <HeaderButton onPress={onCancel}>Cancel</HeaderButton>,
      headerRight: () =>
        isLoading ? (
          <ActivityIndicator size="small" />
        ) : (
          <HeaderButton onPress={handleSubmit} disabled={!isValid} tone="emphasized">
            Save
          </HeaderButton>
        ),
    });
  }, [navigation, expense, isValid, isLoading, description, amountText, selectedCategory, selectedPayer, selectedDate, splitType, participants]);

  return (
    <KeyboardAvoidingView
      className="flex-1"
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        className="flex-1 bg-background"
        contentContainerStyle={{
          padding: 16,
          paddingTop: Platform.OS === 'android' ? headerHeight + 16 : 16,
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
              <TextInput
                className="text-base text-foreground min-w-[200px] text-right"
                placeholder="Description"
                placeholderTextColor="#999"
                value={description}
                onChangeText={setDescription}
                returnKeyType="next"
                autoCorrect={false}
              />
            }
          >
            <Text className="text-base text-foreground">Name</Text>
          </SegmentedRow>

          <SegmentedRow
            trailing={
              <View className="w-full flex-row items-center gap-1">
                <Text className="text-sm font-bold text-accent-500">{CURRENCY_SYMBOL}</Text>
                <TextInput
                  
                  className="flex-1 text-foreground min-w-[80px] text-right"
                  placeholder="0.00"
                  placeholderTextColor="#999"
                  value={amountText}
                  onChangeText={(t) => setAmountText(sanitizeNumericInput(t))}
                  keyboardType="decimal-pad"
                />
              </View>
            }
          >
            <Text className="text-base text-foreground">Amount</Text>
          </SegmentedRow>

          {/* Date */}
          <SegmentedRow
            onPress={() => setShowDatePicker(true)}
            trailing={
              <View className="flex-row items-center gap-2">
                <Text className="text-base text-zinc-500 dark:text-zinc-400">
                  {format(selectedDate, 'EEE, MMM d, yyyy')}
                </Text>
                <Chevron />
              </View>
            }
          >
            <Text className="text-base text-foreground">Date</Text>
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
                <Text className="text-base text-zinc-500 dark:text-zinc-400">
                  {selectedCategory ? `${selectedCategory.emoji} ${selectedCategory.name}` : 'None'}
                </Text>
                <Chevron />
              </View>
            }
          >
            <Text className="text-base text-foreground">Category</Text>
          </SegmentedRow>

          {/* Paid by */}
          {members.length > 0 && (
            <SegmentedRow
              onPress={() => setShowPayerPicker(true)}
              trailing={
                <View className="flex-row items-center gap-2">
                  <Text className="text-base text-zinc-500 dark:text-zinc-400">
                    {selectedPayer ? userName(selectedPayer) : 'Select'}
                  </Text>
                  <Chevron />
                </View>
              }
            >
              <Text className="text-base text-foreground">Paid by</Text>
            </SegmentedRow>
          )}
        </SegmentedList>

        {/* Split section */}
        {members.length > 0 && (
          <>
            <SectionTitle>Split</SectionTitle>
            <SegmentedList className="mb-3">
              <SegmentedRow>
                <SegmentedControl
                  options={[
                    { label: 'Equal', value: 'equal' as SplitTypeEnum },
                    { label: 'Percent', value: 'percentage' as SplitTypeEnum },
                    { label: 'Amount', value: 'amount' as SplitTypeEnum },
                  ]}
                  value={splitType}
                  onChange={(v) => {
                    setSplitType(v);
                    setParticipants((prev) => recalcSplits(prev, v, amount));
                  }}
                />
              </SegmentedRow>
              {participants.map((p) => (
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
            <Text className="text-xs text-zinc-400 text-center mb-3">
              Created {format(new Date(expense.created_at), 'MMM d, yyyy HH:mm')}
            </Text>
            <SegmentedList className="mt-3">
              <SegmentedRow onPress={handleDelete} destructive centerContent>
                <Text className="text-base text-red-500 font-medium">Delete Expense</Text>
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
        >
          <BottomSheetView>
            <ScrollView
              className={Platform.select({ ios: 'px-4 pt-3', default: 'px-4 mb-3' })}
              showsVerticalScrollIndicator={false}
            >
              <SectionTitle first>Date</SectionTitle>
              <DateTimePicker
                value={selectedDate}
                accentColor={theme.accent}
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
      >
        <BottomSheetView>
          <ScrollView
            className={Platform.select({ ios: 'px-4 pt-3', default: 'px-4 mb-3' })}
            showsVerticalScrollIndicator={false}
          >
            <SectionTitle first>Category</SectionTitle>
            <SegmentedList className="">
              <SegmentedRow
                onPress={() => { setSelectedCategory(null); setShowCategoryPicker(false); }}
                trailing={!selectedCategory ? <Text className="text-accent-500">✓</Text> : null}
              >
                <Text className="text-base text-foreground">None</Text>
              </SegmentedRow>
              {categories.map((cat) => (
                <SegmentedRow
                  key={cat.id}
                  onPress={() => { setSelectedCategory(cat); setShowCategoryPicker(false); }}
                  trailing={selectedCategory?.id === cat.id ? <Text className="text-accent-500">✓</Text> : null}
                >
                  <Text className="text-base text-foreground">
                    {cat.emoji} {cat.name}
                  </Text>
                </SegmentedRow>
              ))}
            </SegmentedList>
          </ScrollView>
        </BottomSheetView>
      </BottomSheet>

      {/* Payer picker sheet */}
      <BottomSheet
        index={showPayerPicker ? 0 : -1}
        onClose={() => setShowPayerPicker(false)}
        enablePanDownToClose
      >
        <BottomSheetView>
          <ScrollView
            className={Platform.select({ ios: 'px-4 pt-3', default: 'px-4 mb-3' })}
            showsVerticalScrollIndicator={false}
          >
            <SectionTitle first>Paid by</SectionTitle>
            <SegmentedList className="">
              {members.map((user) => (
                <SegmentedRow
                  key={user.id}
                  onPress={() => { setSelectedPayer(user); setShowPayerPicker(false); }}
                  trailing={selectedPayer?.id === user.id ? <Text className="text-accent-500">✓</Text> : null}
                >
                  <View className="flex-row items-center gap-3">
                    <UserAvatar user={user} size={32} />
                    <Text className="text-base text-foreground">{userName(user)}</Text>
                  </View>
                </SegmentedRow>
              ))}
            </SegmentedList>
          </ScrollView>
        </BottomSheetView>
      </BottomSheet>
    </KeyboardAvoidingView>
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
  const valueText =
    splitType === 'percentage'
      ? participant.percentage.toFixed(2)
      : participant.amount.toFixed(2);

  return (
    <SegmentedRow
      leading={
        <View className="flex-row items-center gap-3">
          <Pressable
            onPress={onToggle}
            className={`w-5 h-5 rounded-full border-2 items-center justify-center ${
              participant.isActive
                ? 'bg-accent-500 border-accent-500'
                : 'border-zinc-400'
            }`}
          >
            {participant.isActive && (
              <Text className="text-white text-xs font-bold">✓</Text>
            )}
          </Pressable>
          <Text
            className={`text-base ${
              participant.isActive
                ? 'text-foreground'
                : 'text-zinc-400'
            }`}
          >
            {displayName}
          </Text>
        </View>
      }
      trailing={
        <TextInput
          className="text-base text-zinc-500 dark:text-zinc-400 w-24 text-right"
          value={valueText}
          onChangeText={onValueChange}
          keyboardType="decimal-pad"
          editable={splitType !== 'equal' && participant.isActive}
          selectTextOnFocus
        />
      }
    />
  );
}

