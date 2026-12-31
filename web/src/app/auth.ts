import { create } from 'zustand';
import { setToken } from '../api/client';

interface AuthState {
  token: string | null;
  setAuthToken: (token: string) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  token: localStorage.getItem('amway-tree-token'),
  setAuthToken: (token: string) => {
    setToken(token);
    set({ token });
  },
  logout: () => {
    setToken(null);
    set({ token: null });
  },
}));
