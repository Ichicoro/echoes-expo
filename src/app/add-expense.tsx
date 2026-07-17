import { router } from 'expo-router';
import { ExpenseForm } from '@/components/ExpenseForm';
import { View } from '@/tw';

export default function AddExpenseScreen() {
  return (
    <View className="flex-1 bg-background">
      <ExpenseForm
        onSuccess={() => router.back()}
        onCancel={() => router.back()}
      />
    </View>
  );
}
