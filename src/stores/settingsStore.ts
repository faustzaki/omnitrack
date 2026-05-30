import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import * as SecureStore from 'expo-secure-store';

interface SettingsState {
  loadingAnimation: boolean;
  userName: string;
  customLogo: string | null;
  navbarOrder: string[];
  dailyTarget: number;
  grabTarget: number;
  hapticEnabled: boolean;
  aiPersonality: 'bijak' | 'galak' | 'sarkastik' | 'curhat';
  setLoadingAnimation: (enabled: boolean) => void;
  setUserName: (name: string) => void;
  setCustomLogo: (logo: string | null) => void;
  setNavbarOrder: (order: string[]) => void;
  setDailyTarget: (target: number) => void;
  setGrabTarget: (target: number) => void;
  setHapticEnabled: (enabled: boolean) => void;
  setAiPersonality: (personality: 'bijak' | 'galak' | 'sarkastik' | 'curhat') => void;
}

// Custom storage using SecureStore
const secureStorage = {
  getItem: async (name: string): Promise<string | null> => {
    try {
      return await SecureStore.getItemAsync(name);
    } catch (e) {
      return null;
    }
  },
  setItem: async (name: string, value: string): Promise<void> => {
    try {
      await SecureStore.setItemAsync(name, value);
    } catch (e) {
      console.error('Error saving setting:', e);
    }
  },
  removeItem: async (name: string): Promise<void> => {
    try {
      await SecureStore.deleteItemAsync(name);
    } catch (e) {
      console.error('Error removing setting:', e);
    }
  },
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      loadingAnimation: true,
      userName: '',
      customLogo: null,
      navbarOrder: ['Dashboard', 'Transaksi', 'AI Advisor', 'Nabung', 'Grab Log'], // default order matching BottomNav names
      dailyTarget: 100000,
      grabTarget: 150000,
      hapticEnabled: true,
      aiPersonality: 'bijak',
      setLoadingAnimation: (loadingAnimation) => set({ loadingAnimation }),
      setUserName: (userName) => set({ userName }),
      setCustomLogo: (customLogo) => set({ customLogo }),
      setNavbarOrder: (navbarOrder) => set({ navbarOrder }),
      setDailyTarget: (dailyTarget) => set({ dailyTarget }),
      setGrabTarget: (grabTarget) => set({ grabTarget }),
      setHapticEnabled: (hapticEnabled) => set({ hapticEnabled }),
      setAiPersonality: (aiPersonality) => set({ aiPersonality }),
    }),
    {
      name: 'app-settings',
      storage: createJSONStorage(() => secureStorage),
    }
  )
);
