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
  authSyncError: string | null;
  dateFilter: DateFilterState;
  setProfile: (user: UserProfile, merchant: MerchantProfile) => void;
  setMerchant: (merchant: MerchantProfile) => void;
  setAuthSyncError: (error: string | null) => void;
  setDateFilter: (filter: DateFilterState) => void;
  clearProfile: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      user: null,
      merchant: null,
      authSyncError: null,
      dateFilter: { preset: '30d' },
      setProfile: (user, merchant) => set({ user, merchant, authSyncError: null }),
      setMerchant: (merchant) => set({ merchant }),
      setAuthSyncError: (authSyncError) => set({ authSyncError }),
      setDateFilter: (dateFilter) => set({ dateFilter }),
      clearProfile: () => set({ user: null, merchant: null, authSyncError: null }),
    }),
    {
      name: 'vyapariq-app-store',
      partialize: (state) => ({
        user: state.user,
        merchant: state.merchant,
        dateFilter: state.dateFilter,
      }),
    }
  )
);
