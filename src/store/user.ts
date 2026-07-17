import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { api } from '@/lib/api';
import { useBoardStore } from '@/store/board';
import type { User } from '@/types';

interface UserState {
  currentUser: User | null;
  isLoading: boolean;
}

interface UserActions {
  fetchCurrentUser: () => Promise<void>;
  uploadProfilePicture: (uri: string, filename: string, type: string) => Promise<void>;
}

export const useUserStore = create<UserState & UserActions>()(
  immer((set) => ({
    currentUser: null,
    isLoading: false,

    fetchCurrentUser: async () => {
      set((s) => { s.isLoading = true; });
      try {
        const { data } = await api.users.me();
        set((s) => { s.currentUser = data; });
      } finally {
        set((s) => { s.isLoading = false; });
      }
    },

    uploadProfilePicture: async (uri, filename, type) => {
      const formData = new FormData();
      formData.append('profile_picture', {
        uri,
        name: filename,
        type,
      } as unknown as Blob);
      await api.users.uploadProfilePicture(formData);
      const { data } = await api.users.me();
      set((s) => { s.currentUser = data; });

      useBoardStore.setState((s) => {
        for (const board of s.boards) {
          const idx = board.users.findIndex((u) => u.id === data.id);
          if (idx !== -1) board.users[idx] = data;
        }
        if (s.currentBoard) {
          const idx = s.currentBoard.users.findIndex((u) => u.id === data.id);
          if (idx !== -1) s.currentBoard.users[idx] = data;
        }
      });
    },
  })),
);
