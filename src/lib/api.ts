import i18next from '@/i18n';
import { DEFAULT_BASE_URL } from '@/constants/app';
import type { Board, BoardStats, CreateExpensePayload, Expense, ExpenseCategory, PushToken, User } from '@/types';
import axios, { AxiosError } from 'axios';

export const apiClient = axios.create({
  baseURL: DEFAULT_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 30_000,
});

export function setApiToken(token: string | null) {
  if (token) {
    apiClient.defaults.headers.common['Authorization'] = `Token ${token}`;
  } else {
    delete apiClient.defaults.headers.common['Authorization'];
  }
}

export function setApiBaseUrl(url: string) {
  // axios tolerates a trailing slash, but anything concatenating baseURL with
  // a server path (e.g. avatar "/media/...") would produce "//media" and 404.
  apiClient.defaults.baseURL = url.replace(/\/+$/, '');
}

interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

// DRF paginates list endpoints; walk `next` until exhausted so callers can
// keep treating these as plain arrays instead of dealing with pages.
async function getAllPages<T>(url: string): Promise<T[]> {
  const results: T[] = [];
  let nextUrl: string | null = url;
  while (nextUrl) {
    const response: { data: PaginatedResponse<T> } = await apiClient.get<PaginatedResponse<T>>(
      nextUrl,
    );
    results.push(...response.data.results);
    nextUrl = response.data.next;
  }
  return results;
}

export function parseDjangoError(error: unknown): string {
  // Note: anything extracted from `detail` or a field-error array below is
  // server-rendered English. Only these fallbacks are localized client-side.
  const unknown = () => i18next.t('common:unknownError');
  if (!axios.isAxiosError(error)) return unknown();
  const data = (error as AxiosError).response?.data;
  if (typeof data === 'object' && data !== null) {
    const obj = data as Record<string, unknown>;
    if (typeof obj['detail'] === 'string') return obj['detail'];
    for (const val of Object.values(obj)) {
      if (Array.isArray(val) && val.length > 0) return String(val[0]);
      if (typeof val === 'string') return val;
    }
  }
  if (Array.isArray(data) && data.length > 0) return String(data[0]);
  console.error("parseDjangoError", error.code);
  return unknown();
}

export const api = {
  auth: {
    login: (username: string, password: string) =>
      apiClient.post<{ token: string }>('/api/auth/login/', { username, password }),
    register: (username: string, email: string, password: string, firstName?: string) =>
      apiClient.post<{ token: string }>('/api/auth/register/', {
        username,
        email,
        password,
        ...(firstName ? { first_name: firstName } : {}),
      }),
  },

  users: {
    me: () => apiClient.get<User>('/api/users/me/'),
    get: (id: string) => apiClient.get<User>(`/api/users/${id}/`),
    update: (id: string, data: Partial<User>) => apiClient.put<User>(`/api/users/${id}/`, data),
    // Unlike update() above (PUT, needs the full object), this PATCHes just
    // the given fields - used for standalone toggles like push notifications.
    updatePartial: (id: string, data: Partial<User>) =>
      apiClient.patch<User>(`/api/users/${id}/`, data),
    delete: (id: string) => apiClient.delete(`/api/users/${id}/`),
    // `baseURL` overrides the client default for this one call: the availability
    // checks on the login screen run before the self-hosted server URL has been
    // committed to the client, so they have to be aimed at it explicitly.
    checkUsername: (username: string, baseURL?: string) =>
      apiClient.get<{ available: boolean }>('/api/users/check-username/', {
        params: { username },
        ...(baseURL ? { baseURL } : {}),
      }),
    checkEmail: (email: string, baseURL?: string) =>
      apiClient.get<{ available: boolean }>('/api/users/check-email/', {
        params: { email },
        ...(baseURL ? { baseURL } : {}),
      }),
    uploadProfilePicture: (formData: FormData) =>
      apiClient.post('/api/users/me/profile-picture/', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      }),
    resendVerification: () => apiClient.post('/api/users/resend-verification/'),
  },

  boards: {
    list: async () => ({ data: await getAllPages<Board>('/api/boards/') }),
    get: (id: string) => apiClient.get<Board>(`/api/boards/${id}/`),
    create: (data: Partial<Board>) => apiClient.post<Board>('/api/boards/', data),
    update: (id: string, data: Partial<Board>) =>
      apiClient.patch<Board>(`/api/boards/${id}/`, data),
    join: (code: string) =>
      apiClient.post<Board & { already_member: boolean }>('/api/boards/join/', { code }),
    resetJoinCode: (id: string) => apiClient.post<Board>(`/api/boards/${id}/reset-code/`),
    leave: (id: string) => apiClient.post(`/api/boards/${id}/leave/`),
    removeUser: (id: string, userId: string) =>
      apiClient.post(`/api/boards/${id}/remove-user/`, { user_id: userId }),
    updateNotifications: (id: string, notifyOnExpense: boolean) =>
      apiClient.patch<Board>(`/api/boards/${id}/notifications/`, {
        notify_on_expense: notifyOnExpense,
      }),
    delete: (id: string) => apiClient.delete(`/api/boards/${id}/`),
  },

  pushTokens: {
    register: (token: string) => apiClient.post<PushToken>('/api/push-tokens/', { token }),
    unregister: (id: string) => apiClient.delete(`/api/push-tokens/${id}/`),
  },

  expenses: {
    list: async (boardId: string) => ({
      data: await getAllPages<Expense>(`/api/boards/${boardId}/expenses/`),
    }),
    get: (id: string) => apiClient.get<Expense>(`/api/expenses/${id}/`),
    create: (boardId: string, data: CreateExpensePayload) =>
      apiClient.post<Expense>(`/api/boards/${boardId}/expenses/`, data),
    update: (id: string, data: CreateExpensePayload) =>
      apiClient.put<Expense>(`/api/expenses/${id}/`, data),
    delete: (id: string) => apiClient.delete(`/api/expenses/${id}/`),
  },

  stats: {
    get: (boardId: string) => apiClient.get<BoardStats>(`/api/boards/${boardId}/expenses/stats/`),
  },

  expenseCategories: {
    create: (boardId: string, data: { name: string; emoji: string }) =>
      apiClient.post<ExpenseCategory>(`/api/boards/${boardId}/expense-categories/`, data),
    update: (boardId: string, categoryId: string, data: { name: string; emoji: string }) =>
      apiClient.patch<ExpenseCategory>(`/api/boards/${boardId}/expense-categories/${categoryId}/`, data),
    delete: (boardId: string, categoryId: string) =>
      apiClient.delete(`/api/boards/${boardId}/expense-categories/${categoryId}/`),
  },
};
