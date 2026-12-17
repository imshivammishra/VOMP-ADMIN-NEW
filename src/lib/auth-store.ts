// Developed by Builtify.

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Session } from '@vomp/types';

type SessionUser = Session['user'];

interface AuthState {
  accessToken: string | null;
  user: SessionUser | null;
  setSession: (token: string, user: SessionUser) => void;
  clearSession: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      user: null,
      setSession: (accessToken, user) => set({ accessToken, user }),
      clearSession: () => set({ accessToken: null, user: null }),
    }),
    { name: 'vomp.admin.auth' },
  ),
);

export const isAdmin = (role: SessionUser['role'] | undefined): boolean =>
  role === 'ADMIN' || role === 'SUPER_ADMIN';
