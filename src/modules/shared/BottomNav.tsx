import React, { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, Text, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { ChartColumn, Home, List, Plus, Sparkles } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../constants/theme';

const ITEMS = [
  { label: 'Beranda', icon: Home, path: '/' },
  { label: 'Riwayat', icon: List, path: '/finance/history' },
  { label: 'Catat', icon: Plus, path: '/finance/transaction' },
  { label: 'Laporan', icon: ChartColumn, path: '/finance/report' },
  { label: 'AI', icon: Sparkles, path: '/ai' },
] as const;

export const BottomNav = () => {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const c = useTheme();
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
    <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', backgroundColor: c.card, borderTopWidth: 1, borderColor: c.border, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 10) }}>
      {ITEMS.map(({ label, icon: Icon, path }) => {
        const on = pathname === path;
        const main = label === 'Catat';
        return (
          <Pressable key={path} accessibilityRole="button" accessibilityLabel={label} onPress={() => !on && router.navigate(path as never)} style={{ flex: 1, alignItems: 'center', gap: 4 }}>
            <View style={main ? { backgroundColor: c.primary, borderRadius: 18, width: 36, height: 36, alignItems: 'center', justifyContent: 'center', marginTop: -6 } : { height: 30, justifyContent: 'center' }}>
              <Icon size={22} color={main ? c.onPrimary : on ? c.primary : c.muted} />
            </View>
            <Text style={{ fontSize: 11, fontFamily: 'Inter_Medium', color: on ? c.primary : c.muted }}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
};
