import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { api } from '@/lib/api';
import { useBoardStore } from '@/store/board';
import type { User } from '@/types';

function syncUserIntoBoards(user: User) {
  useBoardStore.setState((s) => {
    for (const board of s.boards) {
      const idx = board.users.findIndex((u) => u.id === user.id);
      if (idx !== -1) board.users[idx] = user;
    }
    if (s.currentBoard) {
      const idx = s.currentBoard.users.findIndex((u) => u.id === user.id);
      if (idx !== -1) s.currentBoard.users[idx] = user;
    }
  });
}

interface UserState {
  currentUser: User | null;
  isLoading: boolean;
}

interface UserActions {
  fetchCurrentUser: () => Promise<void>;
  uploadProfilePicture: (uri: string, filename: string, type: string) => Promise<void>;
  updateProfile: (data: Partial<User>) => Promise<void>;
  setPushNotificationsEnabled: (enabled: boolean) => Promise<void>;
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
      syncUserIntoBoards(data);
    },

    updateProfile: async (data) => {
      const { currentUser } = useUserStore.getState();
      if (!currentUser) return;
      const { data: updated } = await api.users.update(currentUser.id, data);
      set((s) => { s.currentUser = updated; });
      syncUserIntoBoards(updated);
    },

    setPushNotificationsEnabled: async (enabled) => {
      const { currentUser } = useUserStore.getState();
      if (!currentUser) return;
      const { data: updated } = await api.users.updatePartial(currentUser.id, {
        push_notifications_enabled: enabled,
      });
      set((s) => { s.currentUser = updated; });
    },
  })),
);
