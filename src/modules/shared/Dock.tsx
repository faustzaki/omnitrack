import React, { useEffect, useState } from 'react';
import { Keyboard, Platform, Text, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { Camera, ChartColumn, Heart, Home, LayoutGrid, List, PencilLine, PiggyBank, Plus, Repeat, Settings, Chat, Target, Wallet, type IconType } from '../ui/icons';
import { useTheme } from '../../constants/theme';
import { Press, Reveal, Sheet } from '../ui';
import { NavBar } from './NavBar';
import { tr } from '../../lib/i18n';

const MENU = [
  { label: 'Riwayat', icon: List, path: '/finance/history' },
  { label: 'Laporan', icon: ChartColumn, path: '/finance/report' },
  { label: 'AI', icon: Chat, path: '/ai' },
  { label: 'Dompet', icon: Wallet, path: '/finance/wallets' },
  { label: 'Budget', icon: Target, path: '/finance/budget' },
  { label: 'Tabungan', icon: PiggyBank, path: '/finance/saving' },
  { label: 'Rutin', icon: Repeat, path: '/finance/recurring' },
  { label: 'Wishlist', icon: Heart, path: '/finance/wishlist' },
  { label: 'Pengaturan', icon: Settings, path: '/settings' },
] as const;

/** Kotak pilihan di dalam pop up. */
function Tile({ label, icon: Icon, on, onPress }: { label: string; icon: IconType; on?: boolean; onPress: () => void }) {
  const c = useTheme();
  return (
    <Press accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={onPress} style={{ alignItems: 'center', gap: 8, paddingVertical: 14, borderRadius: Math.min(c.radius, 18), backgroundColor: on ? `${c.primary}2B` : c.field, borderWidth: c.borderWidth, borderColor: on ? c.primary : c.border }}>
      <Icon size={22} color={on ? c.primary : c.text} />
      <Text numberOfLines={1} style={{ fontSize: 12, fontFamily: c.font.medium, color: c.text }}>{label}</Text>
    </Press>
  );
}

/** Dock ringkas: Beranda, tombol catat, dan Menu. Sisanya muncul sebagai pop up. */
export const Dock = () => {
  useTheme(); // supaya label ikut berganti bahasa
  const router = useRouter();
  const pathname = usePathname();
  const [keyboard, setKeyboard] = useState(false);
  const [popup, setPopup] = useState<'add' | 'menu' | null>(null);

  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboard(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  if (keyboard) return null;

  const go = (path: string, params?: Record<string, string>) => {
    setPopup(null);
    if (params) router.navigate({ pathname: path, params } as never);
    else if (pathname !== path) router.navigate(path as never);
  };

  return (
    <>
      <NavBar
        items={[
          { label: tr('Beranda'), icon: Home, active: pathname === '/', onPress: () => go('/') },
          { label: tr('Catat'), icon: Plus, main: true, onPress: () => setPopup('add') },
          { label: tr('Menu'), icon: LayoutGrid, active: pathname !== '/', onPress: () => setPopup('menu') },
        ]}
      />

      <Sheet visible={popup === 'add'} title={tr('Catat')} onClose={() => setPopup(null)}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Tile label={tr('Scan struk')} icon={Camera} onPress={() => go('/finance/transaction', { scan: String(Date.now()) })} />
          </View>
          <View style={{ flex: 1 }}>
            <Tile label={tr('Catat manual')} icon={PencilLine} onPress={() => go('/finance/transaction')} />
          </View>
        </View>
      </Sheet>

      <Sheet visible={popup === 'menu'} title={tr('Menu')} onClose={() => setPopup(null)}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 }}>
          {MENU.map((item, i) => (
            <Reveal key={item.path} index={i} style={{ width: '25%', padding: 4 }}>
              <Tile label={tr(item.label)} icon={item.icon} on={pathname === item.path} onPress={() => go(item.path)} />
            </Reveal>
          ))}
        </View>
      </Sheet>
    </>
  );
};
