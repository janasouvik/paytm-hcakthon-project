import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DatePreset, MerchantProfile, UserProfile } from '../types';

interface DateFilterState {
  preset: DatePreset;
  startDate?: string;
  endDate?: string;
}

interface AppState {
  token: string | null;
  user: UserProfile | null;
  merchant: MerchantProfile | null;
  dateFilter: DateFilterState;
  setAuth: (token: string, user: UserProfile, merchant: MerchantProfile) => void;
  setMerchant: (merchant: MerchantProfile) => void;
  setDateFilter: (filter: DateFilterState) => void;
  logout: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      merchant: null,
      dateFilter: { preset: '30d' },
      setAuth: (token, user, merchant) => set({ token, user, merchant }),
      setMerchant: (merchant) => set({ merchant }),
      setDateFilter: (dateFilter) => set({ dateFilter }),
      logout: () => set({ token: null, user: null, merchant: null }),
    }),
    {
      name: 'vyapariq-auth-store',
    }
  )
);
