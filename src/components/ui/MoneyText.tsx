import { CURRENCY_SYMBOL } from '@/constants/app';
import { Text, View } from '@/tw';

interface MoneyTextProps {
  amount: number;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function MoneyText({ amount, size = 'md', className }: MoneyTextProps) {
  const symbolSize = size === 'sm' ? 10 : size === 'md' ? 12 : 16;
  const amountSize = size === 'sm' ? 13 : size === 'md' ? 16 : 22;

  return (
    <View className={`flex-row items-baseline gap-0.5 ${className ?? ''}`}>
      <Text
        style={{ fontSize: symbolSize }}
        className="text-gray-500 dark:text-gray-500 font-basteleur-bold"
      >
        {CURRENCY_SYMBOL}
      </Text>
      <Text
        style={{ fontSize: amountSize }}
        className="text-gray-800 dark:text-gray-200 font-basteleur-bold"
      >
        {amount.toFixed(2)}
      </Text>
    </View>
  );
}
