import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { ThemeId } from '../constants/theme';
import type { Language } from '../lib/i18n';

interface SettingsState {
  language: Language;
  loadingAnimation: boolean;
  userName: string;
  customLogo: string | null;
  themeMode: 'system' | 'light' | 'dark';
  themeId: ThemeId;
  motion: boolean;
  /** 'lengkap': sidebar/bar menu; 'ringkas': menu lewat pop up. */
  layout: 'lengkap' | 'ringkas';
  chatSession: string;
  /** Saldo disamarkan di layar. */
  hideBalance: boolean;
  /** Id notifikasi yang sudah dibaca. */
  readNotifs: string[];
  /** Versi dan tanggal APK terakhir ditawarkan, supaya paling sering sekali sehari. */
  offeredUpdate: string;
  /** Minta sidik jari atau PIN saat aplikasi dibuka. */
  appLock: boolean;
  /** Baca notifikasi bank menjadi draf transaksi. */
  autoCapture: boolean;
  /** Draf dari notifikasi bank langsung disimpan kalau dompetnya sudah ada. */
  autoSave: boolean;
  autoAdvice: boolean;
  /** Tanggal terakhir saldo tiap dompet dicocokkan dengan aplikasi aslinya. */
  walletChecked: Record<string, string>;
  /** Biaya admin terakhir per pasangan dompet "asal>tujuan". */
  transferFees: Record<string, number>;
  dailyTarget: number;
  grabTarget: number;
  hapticEnabled: boolean;
  aiPersonality: 'bijak' | 'galak' | 'sarkastik' | 'curhat';
  setLanguage: (language: Language) => void;
  setLoadingAnimation: (enabled: boolean) => void;
  setUserName: (name: string) => void;
  setCustomLogo: (logo: string | null) => void;
  setThemeMode: (mode: 'system' | 'light' | 'dark') => void;
  setThemeId: (id: ThemeId) => void;
  setMotion: (enabled: boolean) => void;
  setLayout: (layout: 'lengkap' | 'ringkas') => void;
  setChatSession: (id: string) => void;
  setHideBalance: (hide: boolean) => void;
  markRead: (ids: string[]) => void;
  setOfferedUpdate: (offer: string) => void;
  setAppLock: (enabled: boolean) => void;
  setAutoCapture: (enabled: boolean) => void;
  setAutoSave: (enabled: boolean) => void;
  markChecked: (wallet: string, date: string) => void;
  rememberFee: (from: string, to: string, fee: number) => void;
  setAutoAdvice: (enabled: boolean) => void;
  setDailyTarget: (target: number) => void;
  setGrabTarget: (target: number) => void;
  setHapticEnabled: (enabled: boolean) => void;
  setAiPersonality: (personality: 'bijak' | 'galak' | 'sarkastik' | 'curhat') => void;
}

// SecureStore tidak ada di browser, jadi web memakai localStorage.
const webStorage = {
  getItem: (name: string) => (typeof localStorage === 'undefined' ? null : localStorage.getItem(name)),
  setItem: (name: string, value: string) => {
    if (typeof localStorage !== 'undefined') localStorage.setItem(name, value);
  },
  removeItem: (name: string) => {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(name);
  },
};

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
      language: 'id',
      loadingAnimation: true,
      userName: '',
      customLogo: null,
      themeMode: 'system',
      themeId: 'bifrost',
      motion: true,
      layout: 'lengkap',
      chatSession: 'default',
      hideBalance: false,
      readNotifs: [],
      offeredUpdate: '',
      appLock: false,
      autoCapture: false,
      autoSave: false,
      autoAdvice: true,
      walletChecked: {},
      transferFees: {},
      dailyTarget: 100000,
      grabTarget: 150000,
      hapticEnabled: true,
      aiPersonality: 'bijak',
      setLanguage: (language) => set({ language }),
      setLoadingAnimation: (loadingAnimation) => set({ loadingAnimation }),
      setUserName: (userName) => set({ userName }),
      setCustomLogo: (customLogo) => set({ customLogo }),
      setThemeMode: (themeMode) => set({ themeMode }),
      setThemeId: (themeId) => set({ themeId }),
      setMotion: (motion) => set({ motion }),
      setLayout: (layout) => set({ layout }),
      setChatSession: (chatSession) => set({ chatSession }),
      setHideBalance: (hideBalance) => set({ hideBalance }),
      // Dibatasi karena SecureStore hanya muat data kecil.
      markRead: (ids) => set((s) => ({ readNotifs: [...new Set([...ids, ...s.readNotifs])].slice(0, 40) })),
      setOfferedUpdate: (offeredUpdate) => set({ offeredUpdate }),
      setAppLock: (appLock) => set({ appLock }),
      setAutoCapture: (autoCapture) => set({ autoCapture }),
      setAutoSave: (autoSave) => set({ autoSave }),
      setAutoAdvice: (autoAdvice) => set({ autoAdvice }),
      markChecked: (wallet, date) => set((s) => ({ walletChecked: { ...s.walletChecked, [wallet]: date } })),
      // Hanya beberapa pasangan terakhir, karena SecureStore hanya muat data kecil.
      rememberFee: (from, to, fee) => set((s) => ({ transferFees: Object.fromEntries([[`${from}>${to}`, fee], ...Object.entries(s.transferFees).filter(([k]) => k !== `${from}>${to}`)].slice(0, 12)) })),
      setDailyTarget: (dailyTarget) => set({ dailyTarget }),
      setGrabTarget: (grabTarget) => set({ grabTarget }),
      setHapticEnabled: (hapticEnabled) => set({ hapticEnabled }),
      setAiPersonality: (aiPersonality) => set({ aiPersonality }),
    }),
    {
      name: 'app-settings',
      storage: createJSONStorage(() => (Platform.OS === 'web' ? webStorage : secureStorage)),
    }
  )
);
