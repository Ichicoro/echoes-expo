import { CURRENCY_SYMBOL } from '@/constants/app';
import { formatAmount } from '@/lib/number';
import { Text, View } from '@/tw';

type MoneyTextSize = 'sm' | 'md' | 'lg' | 'xl' | '2xl';
type MoneyTextTone = 'neutral' | 'positive' | 'negative';

interface MoneyTextProps {
  amount: number;
  size?: MoneyTextSize;
  tone?: MoneyTextTone;
  className?: string;
}

const SIZE_MAP: Record<MoneyTextSize, { symbol: number; amount: number }> = {
  sm: { symbol: 10, amount: 13 },
  md: { symbol: 12, amount: 16 },
  lg: { symbol: 16, amount: 22 },
  xl: { symbol: 18, amount: 26 },
  '2xl': { symbol: 24, amount: 30 },
};

// Neutral matches the app's default money color; positive/negative are for
// balance-style figures (e.g. "you're owed" vs "you owe") where the sign is
// meaningful and shouldn't rely on the +/- prefix alone.
const TONE_MAP: Record<MoneyTextTone, string> = {
  neutral: 'text-gray-800 dark:text-gray-200',
  positive: 'text-green-400 dark:text-green-600',
  negative: 'text-red-400 dark:text-red-600',
};

export function MoneyText({ amount, size = 'md', tone = 'neutral', className }: MoneyTextProps) {
  const { symbol: symbolSize, amount: amountSize } = SIZE_MAP[size];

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
        className={`${TONE_MAP[tone]} font-basteleur-bold`}
      >
        {formatAmount(amount)}
      </Text>
    </View>
  );
}
