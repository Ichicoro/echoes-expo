import type { SFSymbol } from 'sf-symbols-typescript';

export type ExpenseRowAction = {
  label: string;
  /** SF Symbol, shown next to the label in the context menu. */
  systemImage: SFSymbol;
  destructive?: boolean;
  onPress: () => void;
};

export interface ExpensesChromeActions {
  onStats: () => void;
  onBoardSettings: () => void;
  onSettings: () => void;
  /** Web only: the browser has no pull-to-refresh, so the header carries one. */
  onRefresh?: () => void;
  refreshing?: boolean;
}
