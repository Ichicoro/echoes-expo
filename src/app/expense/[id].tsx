import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator } from 'react-native';
import { ExpenseForm } from '@/components/ExpenseForm';
import { useTheme } from '@/hooks/use-theme';
import { api } from '@/lib/api';
import { useBoardStore } from '@/store/board';
import { Text, View } from '@/tw';
import type { Expense } from '@/types';

export default function EditExpenseScreen() {
  const { t } = useTranslation('expense');
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const expenses = useBoardStore((s) => s.expenses);
  const [expense, setExpense] = useState<Expense | null>(
    () => expenses.find((e) => e.id === id) ?? null,
  );
  const [loading, setLoading] = useState(!expense);

  useEffect(() => {
    if (expense) return;
    api.expenses.get(id).then(({ data }) => {
      setExpense(data);
      setLoading(false);
    }).catch(() => {
      setLoading(false);
    });
  }, [id]);

  if (loading) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <ActivityIndicator size="large" color={theme.accent} />
      </View>
    );
  }

  if (!expense) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <Text className="text-zinc-500">{t('notFound')}</Text>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <ExpenseForm
        expense={expense}
        onSuccess={() => router.back()}
        onCancel={() => router.back()}
      />
    </View>
  );
}
