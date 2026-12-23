import React, { useEffect, useState } from 'react';
import { Keyboard, Platform, Text, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { Camera, ChartColumn, Home, LayoutGrid, List, PencilLine, PiggyBank, PlusBare, Repeat, Settings, Sparkles, Target, Wallet, type LucideIcon } from '../ui/icons';
import { useTheme } from '../../constants/theme';
import { Press, Reveal, Sheet } from '../ui';
import { NavBar } from './NavBar';

const MENU = [
  { label: 'Riwayat', icon: List, path: '/finance/history' },
  { label: 'Laporan', icon: ChartColumn, path: '/finance/report' },
  { label: 'AI', icon: Sparkles, path: '/ai' },
  { label: 'Dompet', icon: Wallet, path: '/finance/wallets' },
  { label: 'Budget', icon: Target, path: '/finance/budget' },
  { label: 'Tabungan', icon: PiggyBank, path: '/finance/saving' },
  { label: 'Rutin', icon: Repeat, path: '/finance/recurring' },
  { label: 'Pengaturan', icon: Settings, path: '/settings' },
] as const;

/** Kotak pilihan di dalam pop up. */
function Tile({ label, icon: Icon, on, onPress }: { label: string; icon: LucideIcon; on?: boolean; onPress: () => void }) {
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
          { label: 'Beranda', icon: Home, active: pathname === '/', onPress: () => go('/') },
          { label: 'Catat', icon: PlusBare, main: true, onPress: () => setPopup('add') },
          { label: 'Menu', icon: LayoutGrid, active: pathname !== '/', onPress: () => setPopup('menu') },
        ]}
      />

      <Sheet visible={popup === 'add'} title="Catat" onClose={() => setPopup(null)}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Tile label="Scan struk" icon={Camera} onPress={() => go('/finance/transaction', { scan: String(Date.now()) })} />
          </View>
          <View style={{ flex: 1 }}>
            <Tile label="Catat manual" icon={PencilLine} onPress={() => go('/finance/transaction')} />
          </View>
        </View>
      </Sheet>

      <Sheet visible={popup === 'menu'} title="Menu" onClose={() => setPopup(null)}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 }}>
          {MENU.map((item, i) => (
            <Reveal key={item.path} index={i} style={{ width: '25%', padding: 4 }}>
              <Tile label={item.label} icon={item.icon} on={pathname === item.path} onPress={() => go(item.path)} />
            </Reveal>
          ))}
        </View>
      </Sheet>
    </>
  );
};
