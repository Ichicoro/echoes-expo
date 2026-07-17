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
        style={{ fontSize: symbolSize, fontWeight: '700' }}
        className="text-accent-400 dark:text-accent-600"
      >
        {CURRENCY_SYMBOL}
      </Text>
      <Text
        style={{ fontSize: amountSize, fontWeight: '700' }}
        className="text-accent dark:text-accent-400"
      >
        {amount.toFixed(2)}
      </Text>
    </View>
  );
}
