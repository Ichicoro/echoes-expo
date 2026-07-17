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
          const { data } = await api.expenses.list(currentBoard.id);
          const sorted = [...data].sort(
            (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
          );
          set((s) => { s.expenses = sorted; });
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
        const { data } = await api.expenses.list(currentBoard.id);
        const sorted = [...data].sort(
          (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
        );
        set((s) => { s.expenses = sorted; });
      } finally {
        set((s) => { s.isRefreshing = false; });
      }
    },

    switchBoard: async (boardId) => {
      const { data: boards } = await api.boards.list();
      const board = boards.find((b) => b.id === boardId);
      if (!board) return;
      set((s) => {
        s.boards = boards;
        s.currentBoard = board;
        s.expenses = [];
      });
      const { data } = await api.expenses.list(boardId);
      const sorted = [...data].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      );
      set((s) => { s.expenses = sorted; });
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
