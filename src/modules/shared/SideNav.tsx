import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { ChartColumn, Home, List, PiggyBank, Plus, Repeat, Settings, Sparkles, Target, Wallet } from 'lucide-react-native';
import { useTheme } from '../../constants/theme';

const MAIN = [
  { label: 'Beranda', icon: Home, path: '/' },
  { label: 'Riwayat', icon: List, path: '/finance/history' },
  { label: 'Laporan', icon: ChartColumn, path: '/finance/report' },
  { label: 'AI', icon: Sparkles, path: '/ai' },
] as const;

const MANAGE = [
  { label: 'Dompet', icon: Wallet, path: '/finance/wallets' },
  { label: 'Budget', icon: Target, path: '/finance/budget' },
  { label: 'Tabungan', icon: PiggyBank, path: '/finance/saving' },
  { label: 'Rutin', icon: Repeat, path: '/finance/recurring' },
  { label: 'Pengaturan', icon: Settings, path: '/settings' },
] as const;

type Item = (typeof MAIN)[number] | (typeof MANAGE)[number];

function NavItem({ item, active, onPress }: { item: Item; active: boolean; onPress: () => void }) {
  const c = useTheme();
  const [hover, setHover] = useState(false);
  const Icon = item.icon;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, minHeight: 42, borderRadius: 10, backgroundColor: active || hover ? c.bg : 'transparent' }}
    >
      <Icon size={19} color={active ? c.primary : c.muted} />
      <Text style={{ fontSize: 14, fontFamily: active ? 'Inter_SemiBold' : 'Inter_Medium', color: active ? c.text : c.muted }}>{item.label}</Text>
    </Pressable>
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
    <View style={{ width: 232, backgroundColor: c.card, borderRightWidth: 1, borderColor: c.border }}>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 4 }}>
        <Text style={{ color: c.text, fontSize: 20, fontFamily: 'Inter_Bold', paddingHorizontal: 12, paddingVertical: 8 }}>OmniTrack</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => go('/finance/transaction')}
          style={{ flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', minHeight: 44, borderRadius: 12, backgroundColor: c.primary, marginVertical: 8 }}
        >
          <Plus size={18} color={c.onPrimary} />
          <Text style={{ color: c.onPrimary, fontFamily: 'Inter_SemiBold', fontSize: 14 }}>Catat transaksi</Text>
        </Pressable>
        {list(MAIN)}
        <View style={{ height: 1, backgroundColor: c.border, marginVertical: 10 }} />
        {list(MANAGE)}
      </ScrollView>
    </View>
  );
};
