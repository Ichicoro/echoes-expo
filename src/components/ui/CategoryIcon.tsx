import { Text, View } from '@/tw';
import type { ExpenseCategory } from '@/types';

interface CategoryIconProps {
  category: ExpenseCategory | null | undefined;
  size?: number;
}

export function CategoryIcon({ category, size = 40 }: CategoryIconProps) {
  return (
    <View
      style={{ width: size, height: size, borderRadius: size / 2 }}
      className="bg-background-selected items-center justify-center"
    >
      <Text style={{ fontSize: size * 0.4 }}>{category?.emoji ?? '💰'}</Text>
    </View>
  );
}
