import { useColorScheme } from 'react-native';
import { useSettingsStore } from '../stores/settingsStore';

const light = {
  dark: false,
  bg: '#F5F6F8',
  card: '#FFFFFF',
  border: '#E5E7EB',
  text: '#111827',
  muted: '#6B7280',
  primary: '#2563EB',
  onPrimary: '#FFFFFF',
  green: '#047857',
  red: '#DC2626',
  amber: '#B45309',
};

const dark: typeof light = {
  dark: true,
  bg: '#0B0D12',
  card: '#151922',
  border: '#262C38',
  text: '#F3F4F6',
  muted: '#9CA3AF',
  primary: '#60A5FA',
  onPrimary: '#0B0D12',
  green: '#34D399',
  red: '#F87171',
  amber: '#FBBF24',
};

export type Colors = typeof light;

export function useTheme(): Colors {
  const system = useColorScheme();
  const mode = useSettingsStore((s) => s.themeMode);
  return (mode === 'system' ? system : mode) === 'dark' ? dark : light;
}
