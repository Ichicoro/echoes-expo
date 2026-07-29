import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { api, parseDjangoError } from '@/lib/api';
import type { Board, CreateExpensePayload, Expense, ExpenseCategory } from '@/types';

const LAST_BOARD_KEY = 'board_last_board_id';

async function persistLastBoardId(id: string | null) {
  if (id) {
    await AsyncStorage.setItem(LAST_BOARD_KEY, id);
  } else {
    await AsyncStorage.removeItem(LAST_BOARD_KEY);
  }
}

interface BoardState {
  boards: Board[];
  currentBoard: Board | null;
  expenses: Expense[];
  isLoading: boolean;
  isRefreshing: boolean;
  boardsError: string | null;
}

interface CreateBoardPayload {
  name: string;
  description?: string;
}

interface BoardActions {
  fetchData: (opts?: { force?: boolean }) => Promise<void>;
  reset: () => void;
  switchBoard: (boardId: string) => Promise<void>;
  createBoard: (data: CreateBoardPayload) => Promise<Board>;
  updateBoard: (data: Partial<CreateBoardPayload>) => Promise<void>;
  setNotifyOnExpense: (enabled: boolean) => Promise<void>;
  joinBoard: (code: string) => Promise<Board & { already_member: boolean }>;
  resetJoinCode: () => Promise<void>;
  leaveBoard: () => Promise<void>;
  deleteBoard: () => Promise<void>;
  removeUser: (userId: string) => Promise<void>;
  createExpense: (data: CreateExpensePayload) => Promise<void>;
  updateExpense: (id: string, data: CreateExpensePayload) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;
  refreshExpenses: () => Promise<void>;
  refreshBoard: () => Promise<void>;
  createExpenseCategory: (data: { name: string; emoji: string }) => Promise<ExpenseCategory>;
  updateExpenseCategory: (categoryId: string, data: { name: string; emoji: string }) => Promise<ExpenseCategory>;
  deleteExpenseCategory: (categoryId: string) => Promise<void>;
}

function sortExpenses(data: Expense[]): Expense[] {
  return [...data].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );
}

// Guards against out-of-order responses: if the user switches boards (or
// re-fetches) while an earlier expenses request is still in flight, the
// earlier one must not be allowed to clobber state for the board that's
// current by the time it resolves.
let expensesRequestId = 0;

// Concurrent non-force callers of fetchData share this promise instead of
// each firing their own request — otherwise a second caller (e.g. an effect
// re-firing on remount) would resolve immediately without having fetched
// anything, tricking callers into thinking the load finished.
let inFlightFetch: Promise<void> | null = null;

export const useBoardStore = create<BoardState & BoardActions>()(
  immer((set, get) => ({
    boards: [],
    currentBoard: null,
    expenses: [],
    isLoading: false,
    isRefreshing: false,
    boardsError: null,

    fetchData: ({ force = false } = {}) => {
      if (inFlightFetch && !force) return inFlightFetch;

      const run = async () => {
        const state = get();
        set((s) => { s.isLoading = true; });
        try {
          let boards = state.boards;
          if (boards.length === 0 || force) {
            const { data } = await api.boards.list();
            boards = data;
            set((s) => { s.boards = data; });
          }
          let currentBoard = state.currentBoard;
          if (!currentBoard && boards.length > 0) {
            const lastBoardId = await AsyncStorage.getItem(LAST_BOARD_KEY);
            currentBoard = boards.find((b) => b.id === lastBoardId) ?? boards[0];
            set((s) => { s.currentBoard = currentBoard; });
            await persistLastBoardId(currentBoard.id);
          }
          if (currentBoard && (state.expenses.length === 0 || force)) {
            const requestId = ++expensesRequestId;
            const { data } = await api.expenses.list(currentBoard.id);
            if (requestId !== expensesRequestId) return;
            set((s) => { s.expenses = sortExpenses(data); });
          }
          set((s) => { s.boardsError = null; });
        } catch (err) {
          // Distinguish "fetch failed" from "user genuinely has no boards" so the
          // UI doesn't render the empty-state welcome screen on a transient error.
          set((s) => { s.boardsError = parseDjangoError(err); });
          throw err;
        } finally {
          set((s) => { s.isLoading = false; });
        }
      };

      const promise = run().finally(() => {
        if (inFlightFetch === promise) inFlightFetch = null;
      });
      inFlightFetch = promise;
      return promise;
    },

    reset: () => {
      set((s) => {
        s.boards = [];
        s.currentBoard = null;
        s.expenses = [];
        s.isLoading = false;
        s.isRefreshing = false;
        s.boardsError = null;
      });
    },

    refreshExpenses: async () => {
      const { currentBoard } = get();
      if (!currentBoard) return;
      set((s) => { s.isRefreshing = true; });
      try {
        const requestId = ++expensesRequestId;
        const { data } = await api.expenses.list(currentBoard.id);
        if (requestId !== expensesRequestId) return;
        set((s) => { s.expenses = sortExpenses(data); });
      } finally {
        set((s) => { s.isRefreshing = false; });
      }
    },

    refreshBoard: async () => {
      const { currentBoard } = get();
      if (!currentBoard) return;
      const { data: board } = await api.boards.get(currentBoard.id);
      set((s) => {
        if (s.currentBoard?.id === board.id) s.currentBoard = board;
        s.boards = s.boards.map((b) => (b.id === board.id ? board : b));
      });
    },

    switchBoard: async (boardId) => {
      const requestId = ++expensesRequestId;
      const { data: boards } = await api.boards.list();
      const board = boards.find((b) => b.id === boardId);
      if (!board || requestId !== expensesRequestId) return;
      set((s) => {
        s.boards = boards;
        s.currentBoard = board;
        s.expenses = [];
      });
      await persistLastBoardId(board.id);
      const { data } = await api.expenses.list(boardId);
      if (requestId !== expensesRequestId) return;
      set((s) => { s.expenses = sortExpenses(data); });
    },

    createBoard: async (data) => {
      const { data: board } = await api.boards.create(data);
      set((s) => {
        s.boards = [...s.boards, board];
        s.currentBoard = board;
        s.expenses = [];
      });
      await persistLastBoardId(board.id);
      return board;
    },

    updateBoard: async (data) => {
      const { currentBoard } = get();
      if (!currentBoard) return;
      const { data: board } = await api.boards.update(currentBoard.id, data);
      set((s) => {
        s.currentBoard = board;
        s.boards = s.boards.map((b) => (b.id === board.id ? board : b));
      });
    },

    setNotifyOnExpense: async (enabled) => {
      const { currentBoard } = get();
      if (!currentBoard) return;
      const { data: board } = await api.boards.updateNotifications(currentBoard.id, enabled);
      set((s) => {
        s.currentBoard = board;
        s.boards = s.boards.map((b) => (b.id === board.id ? board : b));
      });
    },

    joinBoard: async (code) => {
      const requestId = ++expensesRequestId;
      const { data: board } = await api.boards.join(code);
      set((s) => {
        if (!s.boards.some((b) => b.id === board.id)) {
          s.boards = [...s.boards, board];
        }
        s.currentBoard = board;
        s.expenses = [];
      });
      await persistLastBoardId(board.id);
      const { data: expenses } = await api.expenses.list(board.id);
      if (requestId === expensesRequestId) {
        set((s) => { s.expenses = sortExpenses(expenses); });
      }
      return board;
    },

    resetJoinCode: async () => {
      const { currentBoard } = get();
      if (!currentBoard) return;
      const { data: board } = await api.boards.resetJoinCode(currentBoard.id);
      set((s) => {
        s.currentBoard = board;
        s.boards = s.boards.map((b) => (b.id === board.id ? board : b));
      });
    },

    leaveBoard: async () => {
      const { currentBoard, boards } = get();
      if (!currentBoard) return;
      await api.boards.leave(currentBoard.id);
      const remaining = boards.filter((b) => b.id !== currentBoard.id);
      const nextBoard = remaining[0] ?? null;
      set((s) => {
        s.boards = remaining;
        s.currentBoard = nextBoard;
        s.expenses = [];
      });
      await persistLastBoardId(nextBoard?.id ?? null);
      if (nextBoard) {
        const requestId = ++expensesRequestId;
        const { data } = await api.expenses.list(nextBoard.id);
        if (requestId !== expensesRequestId) return;
        set((s) => { s.expenses = sortExpenses(data); });
      }
    },

    deleteBoard: async () => {
      const { currentBoard, boards } = get();
      if (!currentBoard) return;
      await api.boards.delete(currentBoard.id);
      const remaining = boards.filter((b) => b.id !== currentBoard.id);
      const nextBoard = remaining[0] ?? null;
      set((s) => {
        s.boards = remaining;
        s.currentBoard = nextBoard;
        s.expenses = [];
      });
      await persistLastBoardId(nextBoard?.id ?? null);
      if (nextBoard) {
        const requestId = ++expensesRequestId;
        const { data } = await api.expenses.list(nextBoard.id);
        if (requestId !== expensesRequestId) return;
        set((s) => { s.expenses = sortExpenses(data); });
      }
    },

    removeUser: async (userId) => {
      const { currentBoard } = get();
      if (!currentBoard) return;
      await api.boards.removeUser(currentBoard.id, userId);
      set((s) => {
        if (s.currentBoard) {
          s.currentBoard.users = s.currentBoard.users.filter((u) => u.id !== userId);
        }
        s.boards = s.boards.map((b) => (b.id === currentBoard.id
          ? { ...b, users: b.users.filter((u) => u.id !== userId) }
          : b));
      });
    },

    createExpense: async (data) => {
      const { currentBoard } = get();
      if (!currentBoard) throw new Error('No active board');
      await api.expenses.create(currentBoard.id, data);
      await Promise.all([get().refreshExpenses(), get().refreshBoard()]);
    },

    updateExpense: async (id, data) => {
      await api.expenses.update(id, data);
      await Promise.all([get().refreshExpenses(), get().refreshBoard()]);
    },

    deleteExpense: async (id) => {
      await api.expenses.delete(id);
      set((s) => { s.expenses = s.expenses.filter((e) => e.id !== id); });
      await get().refreshBoard();
    },

    createExpenseCategory: async (data) => {
      const { currentBoard } = get();
      if (!currentBoard) throw new Error('No active board');
      const { data: category } = await api.expenseCategories.create(currentBoard.id, data);
      set((s) => {
        if (s.currentBoard) s.currentBoard.expense_categories = [...s.currentBoard.expense_categories, category];
        s.boards = s.boards.map((b) => (b.id === currentBoard.id
          ? { ...b, expense_categories: [...b.expense_categories, category] }
          : b));
      });
      return category;
    },

    updateExpenseCategory: async (categoryId, data) => {
      const { currentBoard } = get();
      if (!currentBoard) throw new Error('No active board');
      const { data: category } = await api.expenseCategories.update(currentBoard.id, categoryId, data);
      set((s) => {
        if (s.currentBoard) {
          s.currentBoard.expense_categories = s.currentBoard.expense_categories.map((c) =>
            (c.id === categoryId ? category : c));
        }
        s.boards = s.boards.map((b) => (b.id === currentBoard.id
          ? { ...b, expense_categories: b.expense_categories.map((c) => (c.id === categoryId ? category : c)) }
          : b));
      });
      return category;
    },

    deleteExpenseCategory: async (categoryId) => {
      const { currentBoard } = get();
      if (!currentBoard) return;
      await api.expenseCategories.delete(currentBoard.id, categoryId);
      set((s) => {
        if (s.currentBoard) {
          s.currentBoard.expense_categories = s.currentBoard.expense_categories.filter(
            (c) => c.id !== categoryId,
          );
        }
        s.boards = s.boards.map((b) => (b.id === currentBoard.id
          ? { ...b, expense_categories: b.expense_categories.filter((c) => c.id !== categoryId) }
          : b));
      });
    },
  })),
);
