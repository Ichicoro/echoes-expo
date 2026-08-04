import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { api, parseDjangoError } from '@/lib/api';
import type { BoardStats } from '@/types';

interface StatsState {
  stats: BoardStats | null;
  boardId: string | null;
  isLoading: boolean;
  error: string | null;
}

interface StatsActions {
  fetchStats: (boardId: string) => Promise<void>;
  reset: () => void;
}

// Guards against out-of-order responses if the user switches boards while an
// earlier stats request is still in flight.
let statsRequestId = 0;

export const useStatsStore = create<StatsState & StatsActions>()(
  immer((set) => ({
    stats: null,
    boardId: null,
    isLoading: false,
    error: null,

    fetchStats: async (boardId) => {
      const requestId = ++statsRequestId;
      set((s) => { s.isLoading = true; });
      try {
        const { data } = await api.stats.get(boardId);
        if (requestId !== statsRequestId) return;
        set((s) => {
          s.stats = data;
          s.boardId = boardId;
          s.error = null;
        });
      } catch (err) {
        if (requestId !== statsRequestId) return;
        set((s) => { s.error = parseDjangoError(err); });
      } finally {
        if (requestId === statsRequestId) {
          set((s) => { s.isLoading = false; });
        }
      }
    },

    reset: () => {
      set((s) => {
        s.stats = null;
        s.boardId = null;
        s.isLoading = false;
        s.error = null;
      });
    },
  })),
);
