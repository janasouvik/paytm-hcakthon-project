import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DatePreset, MerchantProfile, UserProfile } from '../types';

interface DateFilterState {
  preset: DatePreset;
  startDate?: string;
  endDate?: string;
}

interface AppState {
  user: UserProfile | null;
  merchant: MerchantProfile | null;
  dateFilter: DateFilterState;
  setProfile: (user: UserProfile, merchant: MerchantProfile) => void;
  setMerchant: (merchant: MerchantProfile) => void;
  setDateFilter: (filter: DateFilterState) => void;
  clearProfile: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      user: null,
      merchant: null,
      dateFilter: { preset: '30d' },
      setProfile: (user, merchant) => set({ user, merchant }),
      setMerchant: (merchant) => set({ merchant }),
      setDateFilter: (dateFilter) => set({ dateFilter }),
      clearProfile: () => set({ user: null, merchant: null }),
    }),
    {
      name: 'vyapariq-app-store',
    }
  )
);
