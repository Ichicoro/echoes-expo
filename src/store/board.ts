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
  refreshExpenses: (opts?: { silent?: boolean }) => Promise<void>;
  refreshBoard: () => Promise<void>;
  applyRemoteChange: (kind: RemoteChangeKind, boardId: string | null) => void;
  createExpenseCategory: (data: { name: string; emoji: string }) => Promise<ExpenseCategory>;
  updateExpenseCategory: (categoryId: string, data: { name: string; emoji: string }) => Promise<ExpenseCategory>;
  deleteExpenseCategory: (categoryId: string) => Promise<void>;
}

function sortExpenses(data: Expense[]): Expense[] {
  // By the day it was spent, since the list is grouped by day; within a day, last added first.
  // `date` is a plain yyyy-MM-dd string, so it compares correctly as text.
  return [...data].sort(
    (a, b) =>
      (a.date < b.date ? 1 : a.date > b.date ? -1 : 0) ||
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
  );
}

// Guards against out-of-order responses: if the user switches boards (or
// re-fetches) while an earlier expenses request is still in flight, the
// earlier one must not be allowed to clobber state for the board that's
// current by the time it resolves.
let expensesRequestId = 0;
let switchRequestId = 0;

// What a realtime nudge says changed. Only ever a hint for picking the
// cheapest refetch - the socket never carries the data itself.
export type RemoteChangeKind = 'expense' | 'board' | 'category' | 'members';

// Nudges are coalesced before acting on them: adding a single expense writes
// the expense row plus one split row per member, and the server signals each,
// so an unbatched handler would fire four refetches for one tap.
const REMOTE_CHANGE_COALESCE_MS = 250;
let remoteChangeTimer: ReturnType<typeof setTimeout> | null = null;
let pendingRemoteKinds = new Set<RemoteChangeKind>();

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
          // Re-read after the await: a switchBoard (e.g. from a notification
          // tap) may have picked a board meanwhile, and must not be overwritten.
          let currentBoard = get().currentBoard;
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

    // `silent` drives the pull-to-refresh spinner via isRefreshing. Refetches
    // triggered by someone else's phone must pass it, otherwise a flatmate
    // adding an expense visibly spins the refresh control on your screen.
    refreshExpenses: async ({ silent = false } = {}) => {
      const { currentBoard } = get();
      if (!currentBoard) return;
      if (!silent) set((s) => { s.isRefreshing = true; });
      try {
        const requestId = ++expensesRequestId;
        const { data } = await api.expenses.list(currentBoard.id);
        if (requestId !== expensesRequestId) return;
        set((s) => { s.expenses = sortExpenses(data); });
      } finally {
        if (!silent) set((s) => { s.isRefreshing = false; });
      }
    },

    applyRemoteChange: (kind, boardId) => {
      const { currentBoard } = get();
      // Membership nudges carry a null board_id and can change the board *list*
      // rather than the board on screen, so they're never filtered by it.
      if (kind !== 'members' && boardId && boardId !== currentBoard?.id) return;

      pendingRemoteKinds.add(kind);
      if (remoteChangeTimer) return;
      remoteChangeTimer = setTimeout(async () => {
        remoteChangeTimer = null;
        const kinds = pendingRemoteKinds;
        pendingRemoteKinds = new Set();
        try {
          if (kinds.has('members')) {
            await get().fetchData({ force: true });
            const { boards, currentBoard: active } = get();
            // fetchData only assigns currentBoard when there isn't one already,
            // so a board we've just been removed from would otherwise linger on
            // screen as the active one.
            if (active && !boards.some((b) => b.id === active.id)) {
              if (boards.length > 0) await get().switchBoard(boards[0].id);
              else get().reset();
            } else if (active) {
              await get().refreshBoard();
            }
            return;
          }
          // Expense amounts feed the per-member balances carried on the board
          // payload, so an expense change needs the board refreshed too.
          await Promise.all([
            kinds.has('expense') ? get().refreshExpenses({ silent: true }) : Promise.resolve(),
            get().refreshBoard(),
          ]);
        } catch {
          // A failed refetch just leaves us stale until the next nudge, manual
          // refresh, or reconnect. Never surface it - the user didn't ask for
          // this request and there's nothing for them to act on.
        }
      }, REMOTE_CHANGE_COALESCE_MS);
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
      // Only a later switch may supersede this one. Other expense fetches
      // (e.g. fetchData's initial load) bump expensesRequestId too, and must
      // not cancel an explicit switch.
      const switchId = ++switchRequestId;
      const { data: boards } = await api.boards.list();
      const board = boards.find((b) => b.id === boardId);
      if (!board || switchId !== switchRequestId) return;
      const requestId = ++expensesRequestId;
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
