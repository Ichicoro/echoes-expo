import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import Svg, { Polygon } from 'react-native-svg';

import { APP_NAME } from '@/constants/app';
import { formatDateTime } from '@/lib/date';
import { formatAmount, formatPercent } from '@/lib/number';
import {
  barcodeBars,
  pickBySeed,
  receiptSeed,
  registerLabels,
  type ReceiptRow
} from '@/lib/receipt';
import { useBoardStore } from '@/store/board';
import { Text, View } from '@/tw';
import { userName, type Expense } from '@/types';

/**
 * Thermal paper doesn't have a dark mode — a receipt is cream with grey-black
 * ink under any lighting, so these are deliberately fixed rather than themed.
 * Only the printer around it follows the app's theme.
 */
export const PAPER = '#F7F2E4';
const INK = '#2C2A26';
const INK_MUTED = '#7A7365';

/**
 * Horizontal stretch, the way a thermal printer's double-width mode works.
 * Datatype is a monospace — its width axis redraws the letterform inside a
 * fixed 500/1000em cell, so no instance of it is actually *wider* — which
 * leaves scaling the drawn text as the only way to widen it. The content is
 * laid out at `width / STRETCH` and then scaled back up to `width`, so the
 * line breaking happens against the stretched result and nothing overflows
 * the paper.
 */
const STRETCH = 1.25;

/** The till prints in pounds; the rest of the app keeps its own E symbol. */
const RECEIPT_CURRENCY = '£';

/** Depth and width of one tooth on the torn edges. */
const TOOTH_HEIGHT = 6;
const TOOTH_WIDTH = 9;

function money(amount: number): string {
  return `${RECEIPT_CURRENCY}${formatAmount(amount)}`;
}

/**
 * Builds the printed rows for one expense. Everything that looks random is
 * seeded off the expense id (see `receiptSeed`), so a receipt reprints
 * identically instead of telling a different joke every time.
 */
export function useReceiptRows(expense: Expense): ReceiptRow[] {
  const { t } = useTranslation('receipt');
  // The board is the "shop" the expense was rung up at.
  const boardName = useBoardStore((s) => s.currentBoard?.name);

  // `t` is re-bound on a language switch, which is what rebuilds the rows —
  // they bake in translated copy and locale-formatted money and dates.
  return useMemo(() => {
    const seed = receiptSeed(expense.id);
    const { /* register, */ lane, receiptNumber } = registerLabels(seed);
    const list = (key: string): string[] => {
      const value = t(key, { returnObjects: true }) as unknown;
      return Array.isArray(value) ? (value as string[]) : [String(value)];
    };

    const description = expense.description?.trim() || t('unnamedItem');
    const category = expense.category;
    const rows: ReceiptRow[] = [
      { kind: 'center', text: t('store', { name: (boardName ?? APP_NAME).toUpperCase() }), emphasis: 'title' },
      { kind: 'center', text: pickBySeed(list('slogans'), seed), emphasis: 'muted' },
      { kind: 'gap' },
      { kind: 'left', text: formatDateTime(expense.created_at), muted: true },
      { kind: 'left', text: t('register', { register: 67, lane }), muted: true },
      { kind: 'left', text: t('cashier', { name: userName(expense.payer).toUpperCase() }), muted: true },
      { kind: 'rule' },
      { kind: 'pair', label: `1x ${description.toUpperCase()}`, value: money(expense.amount) },
    ];

    if (category) {
      rows.push({
        kind: 'left',
        text: `   ${t('dept', { name: category.name.toUpperCase() })} ${category.emoji}`,
        muted: true,
      });
    }

    rows.push({ kind: 'rule' }, { kind: 'left', text: t('splitsHeader') });

    for (const split of expense.splits) {
      rows.push({
        kind: 'pair',
        label: `  ${userName(split.user).toUpperCase()}`,
        value: money(split.share_amount),
      });
      if (expense.split_type === 'percentage' && split.percentage != null) {
        rows.push({ kind: 'left', text: `     ${formatPercent(split.percentage / 100)}`, muted: true });
      }
    }

    rows.push(
      { kind: 'rule' },
      { kind: 'pair', label: t('subtotal'), value: money(expense.amount) },
      { kind: 'pair', label: t('vibeTax'), value: money(0), muted: true },
      { kind: 'pair', label: t('total'), value: money(expense.amount), strong: true },
      { kind: 'gap' },
      { kind: 'left', text: t('paidBy', { name: userName(expense.payer).toUpperCase() }) },
      { kind: 'left', text: t('method', { currency: APP_NAME.toUpperCase() }), muted: true },
      { kind: 'left', text: t('change', { text: pickBySeed(list('changeDue'), seed, 1) }), muted: true },
      { kind: 'gap' },
      { kind: 'center', text: t('thanks'), emphasis: 'strong' },
      { kind: 'center', text: pickBySeed(list('footers'), seed, 2), emphasis: 'muted' },
      { kind: 'gap' },
      // { kind: 'center', text: `${starRating(seed)}  ${t('friendshipRating')}`, emphasis: 'muted' },
      { kind: 'gap' },
      { kind: 'barcode', value: receiptNumber },
      { kind: 'center', text: t('fineprint'), emphasis: 'muted' },
    );

    return rows;
  }, [expense, boardName, t]);
}

function Leader() {
  // A run of dots long enough to overflow any row; the container clips it, which
  // is exactly how a real receipt's dot leader behaves.
  return (
    <View className="flex-1 overflow-hidden mx-1">
      <Text
        numberOfLines={1}
        ellipsizeMode="clip"
        className="font-datatype"
        style={{ fontSize: 12, color: INK_MUTED }}
      >
        {'.'.repeat(80)}
      </Text>
    </View>
  );
}

function Barcode({ value, seed }: { value: string; seed: number }) {
  const bars = useMemo(() => barcodeBars(seed), [seed]);

  return (
    <View className="items-center py-1">
      <View className="flex-row items-end" style={{ height: 36 }}>
        {bars.map((width, index) => (
          <View
            key={index}
            style={{
              width,
              height: 36,
              marginRight: 1,
              // Alternating bars are the gaps; only the ink ones get painted.
              backgroundColor: index % 2 === 0 ? INK : 'transparent',
            }}
          />
        ))}
      </View>
      <Text className="font-datatype mt-1" style={{ fontSize: 11, color: INK_MUTED, letterSpacing: 2 }}>
        {value}
      </Text>
    </View>
  );
}

/** The zigzag tear along an edge. Points down for `bottom`, up for `top`. */
function TornEdge({ width, side }: { width: number; side: 'top' | 'bottom' }) {
  const teeth = Math.max(2, Math.round(width / TOOTH_WIDTH));
  const step = width / teeth;
  const points: string[] = [];

  if (side === 'bottom') {
    points.push(`0,0`);
    for (let i = 0; i < teeth; i++) {
      points.push(`${i * step + step / 2},${TOOTH_HEIGHT}`, `${(i + 1) * step},0`);
    }
  } else {
    points.push(`0,${TOOTH_HEIGHT}`);
    for (let i = 0; i < teeth; i++) {
      points.push(`${i * step + step / 2},0`, `${(i + 1) * step},${TOOTH_HEIGHT}`);
    }
    points.push(`${width},${TOOTH_HEIGHT}`);
  }

  return (
    <Svg width={width} height={TOOTH_HEIGHT}>
      <Polygon points={points.join(' ')} fill={PAPER} />
    </Svg>
  );
}

/**
 * The printed paper itself — no animation, no printer. The screen owns how much
 * of it has been fed out; this just knows how to look like a receipt.
 */
export function Receipt({
  expense,
  width,
  showTopEdge = false,
}: {
  expense: Expense;
  width: number;
  showTopEdge?: boolean;
}) {
  const rows = useReceiptRows(expense);
  const seed = receiptSeed(expense.id);

  return (
    <View style={{ width }}>
      {showTopEdge && <TornEdge width={width} side="top" />}
      <View
        style={{
          backgroundColor: PAPER,
          paddingHorizontal: 18,
          paddingVertical: 16,
          alignItems: 'center',
        }}
      >
        <View style={{ width: (width - 36) / STRETCH, transform: [{ scaleX: STRETCH }] }}>
          {rows.map((row, index) => {
            switch (row.kind) {
              case 'gap':
                return <View key={index} style={{ height: 10 }} />;

              case 'rule':
                return (
                  <Text
                    key={index}
                    numberOfLines={1}
                    ellipsizeMode="clip"
                    className="font-datatype my-1.5"
                    style={{ fontSize: 12, color: INK_MUTED }}
                  >
                    {(row.style === 'solid' ? '=' : '-').repeat(60)}
                  </Text>
                );

              case 'center':
                return (
                  <Text
                    key={index}
                    className="font-datatype text-center"
                    style={{
                      fontSize: row.emphasis === 'title' ? 20 : row.emphasis === 'muted' ? 11 : 13,
                      lineHeight: row.emphasis === 'title' ? 26 : 17,
                      letterSpacing: row.emphasis === 'title' ? 2 : 0.5,
                      fontWeight: row.emphasis === 'muted' ? '400' : '700',
                      color: row.emphasis === 'muted' ? INK_MUTED : INK,
                    }}
                  >
                    {row.text}
                  </Text>
                );

              case 'left':
                return (
                  <Text
                    key={index}
                    className="font-datatype"
                    style={{
                      fontSize: row.muted ? 11 : 12,
                      lineHeight: 17,
                      color: row.muted ? INK_MUTED : INK,
                    }}
                  >
                    {row.text}
                  </Text>
                );

              case 'pair':
                return (
                  <View key={index} className="flex-row items-baseline">
                    <Text
                      className="font-datatype"
                      numberOfLines={1}
                      ellipsizeMode="clip"
                      style={{
                        fontSize: row.strong ? 15 : 12,
                        lineHeight: row.strong ? 22 : 17,
                        fontWeight: row.strong ? '700' : '400',
                        color: row.muted ? INK_MUTED : INK,
                        flexShrink: 1,
                      }}
                    >
                      {row.label}
                    </Text>
                    <Leader />
                    <Text
                      className="font-datatype"
                      style={{
                        fontSize: row.strong ? 15 : 12,
                        lineHeight: row.strong ? 22 : 17,
                        fontWeight: row.strong ? '700' : '400',
                        color: row.muted ? INK_MUTED : INK,
                      }}
                    >
                      {row.value}
                    </Text>
                  </View>
                );

              case 'barcode':
                return <Barcode key={index} value={row.value} seed={seed} />;
            }
          })}
        </View>
      </View>
      <TornEdge width={width} side="bottom" />
    </View>
  );
}
