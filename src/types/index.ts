export type FrequencyEnum = 'daily' | 'weekly' | 'monthly' | 'custom' | 'none';
export type SplitTypeEnum = 'equal' | 'amount' | 'percentage';

export interface User {
  id: string;
  username: string;
  name: string;
  email: string;
  first_name?: string | null;
  last_name?: string | null;
  profile_picture?: string | null;
  push_notifications_enabled?: boolean;
  email_verified?: boolean;
  // Only present on the current user's own record.
  is_staff?: boolean;
}

export interface PushToken {
  id: string;
  token: string;
  created_at: string;
  last_seen_at: string;
}

export function userName(user: User): string {
  if (user.first_name) {
    return user.first_name;
  }
  return user.username;
}

export interface ExpenseCategory {
  id: string;
  name: string;
  emoji: string;
  board?: string | null;
  in_use: boolean;
}

export interface Board {
  id: string;
  name: string;
  description?: string | null;
  created_at: string;
  updated_at: string;
  created_by: User | string;
  users: User[];
  expense_categories: ExpenseCategory[];
  join_code: string;
  // The requesting user's own notification preference for this board; null
  // if they're not a member (shouldn't normally happen for boards we show).
  notify_on_expense: boolean | null;
}

export interface ExpenseSplit {
  id: string;
  user: User;
  share_amount: number;
  percentage?: number | null;
}

export interface Expense {
  id: string;
  splits: ExpenseSplit[];
  split_type: SplitTypeEnum;
  amount: number;
  description?: string | null;
  created_at: string;
  updated_at: string;
  date: string;
  board: string;
  payer: User;
  created_by: User | null;
  category?: ExpenseCategory | null;
}

export interface BoardStats {
  total: number;
  by_user: { user: User; total: number }[];
  by_category: { category: ExpenseCategory | null; total: number }[];
  balances: { user: User; balance: number }[];
}

export interface CreateExpensePayload {
  amount: number;
  description: string;
  category_id?: string | null;
  date: string;
  split_type: SplitTypeEnum;
  payer_id?: string;
  splits: {
    user: string;
    share_amount: string;
    percentage?: number;
  }[];
}
