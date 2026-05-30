// src/modules/shared/BottomNav.tsx
// ============================================================
// OmniTrack — Bottom Navigation Bar
// Reusable navbar dengan glow active state dan micro-animation.
// ============================================================

import React, { useState } from 'react';
import { View, TouchableOpacity, Keyboard, Platform } from 'react-native';
import { useRouter, usePathname } from 'expo-router';
import { Home, Car, Wallet, Banknote, Sparkles } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { useThemeColors } from '../../constants/theme';
import { useSettingsStore } from '../../stores/settingsStore';

// ────────────────────────────────────────────────────────────
// NavItem — single navigation button (tanpa internal animation)
// ────────────────────────────────────────────────────────────

interface NavItemProps {
  item: {
    name: string;
    icon: React.ComponentType<{ color: string; size: number }>;
    path: string;
    activeColor: string;
    inactiveColor: string;
  };
  isActive: boolean;
  onPress: () => void;
}

const NavItem = ({ item, isActive, onPress }: NavItemProps) => {
  const Icon = item.icon;
  const iconColor = isActive ? item.activeColor : item.inactiveColor;

  return (
    <TouchableOpacity
      className="flex-1 items-center justify-center py-2 z-10"
      activeOpacity={0.7}
      onPress={onPress}
    >
      <View className="items-center justify-center flex-none" style={[{ 
          width: 50, 
          height: 38, 
          borderRadius: 12, 
          overflow: 'hidden' 
        },
        isActive && { backgroundColor: `${item.activeColor}25` }
      ]}>
        <Icon color={iconColor} size={22} />
      </View>
    </TouchableOpacity>
  );
};

// ────────────────────────────────────────────────────────────
// BottomNav — main exported component
// ────────────────────────────────────────────────────────────

export const BottomNav = () => {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { navbarOrder } = useSettingsStore();
  const colors = useThemeColors();

  const [isKeyboardVisible, setKeyboardVisible] = useState(false);

  React.useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      () => setKeyboardVisible(true)
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboardVisible(false)
    );
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const NAV_ITEMS = [
    {
      name: 'Dashboard',
      icon: Home,
      path: '/',
      activeColor: colors.GRAY,
      inactiveColor: 'rgba(255,255,255,0.35)',
    },
    {
      name: 'Transaksi',
      icon: Wallet,
      path: '/finance/transaction',
      activeColor: colors.GRAY,
      inactiveColor: 'rgba(255,255,255,0.35)',
    },
    {
      name: 'AI Advisor',
      icon: Sparkles,
      path: '/ai',
      activeColor: colors.GRAY,
      inactiveColor: 'rgba(255,255,255,0.35)',
    },
    {
      name: 'Nabung',
      icon: Banknote,
      path: '/finance/saving',
      activeColor: colors.GRAY,
      inactiveColor: 'rgba(255,255,255,0.35)',
    },
    {
      name: 'Grab Log',
      icon: Car,
      path: '/grab/log',
      activeColor: colors.GRAY,
      inactiveColor: 'rgba(255,255,255,0.35)',
    },
  ];

  const dashboardItem = NAV_ITEMS.find(item => item.name === 'Dashboard');
  const otherItems = NAV_ITEMS.filter(item => item.name !== 'Dashboard');

  const sortedOthers = [...otherItems].sort((a, b) => {
    return navbarOrder.indexOf(a.name) - navbarOrder.indexOf(b.name);
  });

  const centerIndex = Math.floor(sortedOthers.length / 2);
  const sortedNavItems = [
    ...sortedOthers.slice(0, centerIndex),
    ...(dashboardItem ? [dashboardItem] : []),
    ...sortedOthers.slice(centerIndex),
  ];

  const isRouteActive = (itemPath: string): boolean => {
    const cleanPathname = pathname.replace(/^\/\(tabs\)/, '') || '/';
    const cleanItemPath = itemPath.replace(/^\/\(tabs\)/, '') || '/';
    
    if (cleanItemPath === '/') {
      return cleanPathname === '/' || cleanPathname === '/index';
    }
    
    return cleanPathname === cleanItemPath || pathname === itemPath;
  };

  if (isKeyboardVisible) return null;

  return (
    <View className="absolute bottom-0 left-0 right-0 px-4 pt-3 bg-transparent" style={{ paddingBottom: Math.max(insets.bottom, 16) }}>
      <BlurView
        intensity={100}
        tint="dark"
        className="flex-row justify-between items-center rounded-[36px] overflow-hidden px-2 py-2 border border-glass-border bg-[#050505]/85"
      >
        {sortedNavItems.map((item) => {
          const isActive = isRouteActive(item.path);

          return (
            <NavItem
              key={item.name}
              item={item}
              isActive={isActive}
              onPress={() => {
                if (!isActive) {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  router.navigate(item.path as never);
                }
              }}
            />
          );
        })}
      </BlurView>
    </View>
  );
};
