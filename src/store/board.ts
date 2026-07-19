import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { api } from '@/lib/api';
import type { Board, CreateExpensePayload, Expense } from '@/types';

interface BoardState {
  boards: Board[];
  currentBoard: Board | null;
  expenses: Expense[];
  isLoading: boolean;
  isRefreshing: boolean;
}

interface BoardActions {
  fetchData: (opts?: { force?: boolean }) => Promise<void>;
  switchBoard: (boardId: string) => Promise<void>;
  createExpense: (data: CreateExpensePayload) => Promise<void>;
  updateExpense: (id: string, data: CreateExpensePayload) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;
  refreshExpenses: () => Promise<void>;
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

export const useBoardStore = create<BoardState & BoardActions>()(
  immer((set, get) => ({
    boards: [],
    currentBoard: null,
    expenses: [],
    isLoading: false,
    isRefreshing: false,

    fetchData: async ({ force = false } = {}) => {
      const state = get();
      if (state.isLoading && !force) return;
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
          currentBoard = boards[0];
          set((s) => { s.currentBoard = boards[0]; });
        }
        if (currentBoard && (state.expenses.length === 0 || force)) {
          const requestId = ++expensesRequestId;
          const { data } = await api.expenses.list(currentBoard.id);
          if (requestId !== expensesRequestId) return;
          set((s) => { s.expenses = sortExpenses(data); });
        }
      } finally {
        set((s) => { s.isLoading = false; });
      }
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
      const { data } = await api.expenses.list(boardId);
      if (requestId !== expensesRequestId) return;
      set((s) => { s.expenses = sortExpenses(data); });
    },

    createExpense: async (data) => {
      const { currentBoard } = get();
      if (!currentBoard) throw new Error('No active board');
      await api.expenses.create(currentBoard.id, data);
      await get().refreshExpenses();
    },

    updateExpense: async (id, data) => {
      await api.expenses.update(id, data);
      await get().refreshExpenses();
    },

    deleteExpense: async (id) => {
      await api.expenses.delete(id);
      set((s) => { s.expenses = s.expenses.filter((e) => e.id !== id); });
    },
  })),
);
