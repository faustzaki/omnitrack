import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { ChartColumn, Heart, Home, List, PiggyBank, Repeat, Settings, Chat, Target, Wallet, Plus } from '../ui/icons';
import { round, useTheme } from '../../constants/theme';
import { Press } from '../ui/motion';
import { Logo } from '../ui/Logo';
import { tr } from '../../lib/i18n';

const MAIN = [
  { label: 'Beranda', icon: Home, path: '/' },
  { label: 'Riwayat', icon: List, path: '/finance/history' },
  { label: 'Laporan', icon: ChartColumn, path: '/finance/report' },
  { label: 'AI', icon: Chat, path: '/ai' },
] as const;

const MANAGE = [
  { label: 'Dompet', icon: Wallet, path: '/finance/wallets' },
  { label: 'Budget', icon: Target, path: '/finance/budget' },
  { label: 'Tabungan', icon: PiggyBank, path: '/finance/saving' },
  { label: 'Rutin', icon: Repeat, path: '/finance/recurring' },
  { label: 'Wishlist', icon: Heart, path: '/finance/wishlist' },
  { label: 'Pengaturan', icon: Settings, path: '/settings' },
] as const;

type Item = (typeof MAIN)[number] | (typeof MANAGE)[number];

/** Ikon saja; namanya muncul saat kursor di atasnya. */
function NavItem({ item, active, onPress }: { item: Item; active: boolean; onPress: () => void }) {
  const c = useTheme();
  const [hover, setHover] = useState(false);
  const Icon = item.icon;
  return (
    <View style={{ zIndex: hover ? 2 : 0 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={tr(item.label)}
        accessibilityState={{ selected: active }}
        onPress={onPress}
        onHoverIn={() => setHover(true)}
        onHoverOut={() => setHover(false)}
        style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: round(c, 22), backgroundColor: active ? c.text : hover ? c.bg : 'transparent' }}
      >
        <Icon size={20} color={active ? c.card : c.muted} />
      </Pressable>
      {hover && (
        <View style={{ position: 'absolute', left: 52, top: 8, paddingHorizontal: 10, paddingVertical: 5, borderRadius: round(c, 8), backgroundColor: c.text, pointerEvents: 'none' }}>
          <Text numberOfLines={1} style={{ color: c.card, fontSize: 12, fontFamily: c.font.medium, width: 'auto', whiteSpace: 'nowrap' } as object}>{tr(item.label)}</Text>
        </View>
      )}
    </View>
  );
}

/** Navigasi samping untuk layar lebar; pengganti BottomNav. */
export const SideNav = () => {
  const router = useRouter();
  const pathname = usePathname();
  const c = useTheme();
  const go = (path: string) => pathname !== path && router.navigate(path as never);
  const list = (items: readonly Item[]) => items.map((item) => <NavItem key={item.path} item={item} active={pathname === item.path} onPress={() => go(item.path)} />);

  return (
    <View style={{ width: 72, alignItems: 'center', paddingVertical: 16, gap: 4, zIndex: 10, backgroundColor: c.card, borderRightWidth: c.borderWidth, borderColor: c.border }}>
      <View style={{ marginBottom: 10 }}>
        <Logo size={28} />
      </View>
      <View style={{ marginBottom: 8 }}>
        <Press accessibilityLabel={tr('Catat transaksi')} onPress={() => go('/finance/transaction')} style={{ width: 44, height: 44, borderRadius: round(c, 22), alignItems: 'center', justifyContent: 'center', backgroundColor: c.primary, borderWidth: c.shadow ? c.borderWidth : 0, borderColor: c.border }}>
          <Plus size={22} color={c.onPrimary} strokeWidth={2.2} />
        </Press>
      </View>
      {list(MAIN)}
      <View style={{ height: 1, width: 32, backgroundColor: c.border, marginVertical: 6 }} />
      {list(MANAGE)}
    </View>
  );
};
