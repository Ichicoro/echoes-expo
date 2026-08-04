import type { DoughnutSlice } from '@/components/ui/DoughnutChart';
import { categoricalColor, MAX_CATEGORICAL_SLICES, otherColor } from '@/lib/chartPalette';
import type { BoardStats } from '@/types';
import { userName } from '@/types';

export interface LegendRow extends DoughnutSlice {
  percent: number;
}

function toLegendRows<T extends { total: number }>(
  rows: T[],
  keyFor: (row: T) => string,
  labelFor: (row: T) => string,
  mode: 'light' | 'dark',
): LegendRow[] {
  const grandTotal = rows.reduce((sum, r) => sum + r.total, 0);
  const sorted = [...rows].sort((a, b) => b.total - a.total);
  const head = sorted.slice(0, MAX_CATEGORICAL_SLICES);
  const rest = sorted.slice(MAX_CATEGORICAL_SLICES);

  const percentOf = (value: number) => (grandTotal > 0 ? value / grandTotal : 0);

  const rows_: LegendRow[] = head.map((r, i) => ({
    key: keyFor(r),
    label: labelFor(r),
    value: r.total,
    color: categoricalColor(i, mode),
    percent: percentOf(r.total),
  }));

  if (rest.length > 0) {
    const otherTotal = rest.reduce((sum, r) => sum + r.total, 0);
    rows_.push({
      key: 'other',
      label: 'Other',
      value: otherTotal,
      color: otherColor(mode),
      percent: percentOf(otherTotal),
    });
  }

  return rows_;
}

export function userLegendRows(byUser: BoardStats['by_user'], mode: 'light' | 'dark'): LegendRow[] {
  return toLegendRows(byUser, (r) => r.user.id, (r) => userName(r.user), mode);
}

export function categoryLegendRows(
  byCategory: BoardStats['by_category'],
  mode: 'light' | 'dark',
): LegendRow[] {
  return toLegendRows(
    byCategory,
    (r) => r.category?.id ?? 'uncategorized',
    (r) => (r.category ? `${r.category.emoji} ${r.category.name}` : '💰 Uncategorized'),
    mode,
  );
}
