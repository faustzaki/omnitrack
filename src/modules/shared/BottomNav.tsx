import React, { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { ChartColumn, Home, List, PlusBare, Sparkles } from '../ui/icons';
import { NavBar } from './NavBar';

const ITEMS = [
  { label: 'Beranda', icon: Home, path: '/' },
  { label: 'Riwayat', icon: List, path: '/finance/history' },
  { label: 'Catat', icon: PlusBare, path: '/finance/transaction' },
  { label: 'Laporan', icon: ChartColumn, path: '/finance/report' },
  { label: 'AI', icon: Sparkles, path: '/ai' },
] as const;

export const BottomNav = () => {
  const router = useRouter();
  const pathname = usePathname();
  const [keyboard, setKeyboard] = useState(false);

  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  if (keyboard) return null;

  return (
    <NavBar
      items={ITEMS.map(({ label, icon, path }) => ({ label, icon, main: label === 'Catat', active: pathname === path, onPress: () => pathname !== path && router.navigate(path as never) }))}
    />
  );
};
