import { useWindowDimensions } from 'react-native';
import { useSettingsStore } from '../stores/settingsStore';

/** Titik putus tata letak: >= 768 dua kolom, >= 960 navigasi samping. */
export function useLayout() {
  const { width } = useWindowDimensions();
  return { columns: width >= 768, desktop: width >= 960 };
}

/** Tata letak ringkas pilihan pengguna di Pengaturan. */
export const useCompact = () => useSettingsStore((s) => s.layout === 'ringkas');
