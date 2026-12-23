// src/modules/shared/BottomNav.tsx
// ============================================================
// OmniTrack — Bottom Navigation Bar
// Reusable navbar dengan glow active state dan micro-animation.
// ============================================================

import React, { useState } from 'react';
import { View, TouchableOpacity, Keyboard, Platform, Animated } from 'react-native';
import { useRouter, usePathname } from 'expo-router';
import { Home, Wallet, Banknote, Sparkles } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useThemeColors } from '../../constants/theme';
import { useSettingsStore } from '../../stores/settingsStore';

// ────────────────────────────────────────────────────────────
// NavItem — single navigation button with micro-entrance animation
// Saat dipencet: haptic, icon pop, indicator pill slide-in dengan delay 50ms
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
  const pop = React.useRef(new Animated.Value(1)).current;

  const onPressIn = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Animated.sequence([
      Animated.timing(pop, { toValue: 0.82, duration: 60, useNativeDriver: true }),
      Animated.spring(pop, { toValue: 1, friction: 3, tension: 120, useNativeDriver: true }),
    ]).start();
    // pill indicator nanti follow via state, tapi icon bounce aja bikin kerasa
    setTimeout(onPress, 50); // micro-delay 50ms: indicator nyala -> baru pindah halaman
  };

  return (
    <TouchableOpacity
      className="flex-1 items-center justify-center py-2 z-10"
      activeOpacity={0.7}
      onPress={onPressIn}
    >
      <Animated.View
        className="items-center justify-center flex-none"
        style={[{
          width: 50,
          height: 38,
          borderRadius: 12,
          overflow: 'hidden',
          transform: [{ scale: pop }],
        },
        isActive && { backgroundColor: `${item.activeColor}25` }
      ]}>
        <Icon color={iconColor} size={22} />
      </Animated.View>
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
      activeColor: colors.GREEN,
      inactiveColor: 'rgba(245, 240, 220, 0.38)',
    },
    {
      name: 'Transaksi',
      icon: Wallet,
      path: '/finance/transaction',
      activeColor: colors.GREEN,
      inactiveColor: 'rgba(245, 240, 220, 0.38)',
    },
    {
      name: 'AI Advisor',
      icon: Sparkles,
      path: '/ai',
      activeColor: colors.GREEN,
      inactiveColor: 'rgba(245, 240, 220, 0.38)',
    },
    {
      name: 'Nabung',
      icon: Banknote,
      path: '/finance/saving',
      activeColor: colors.GREEN,
      inactiveColor: 'rgba(245, 240, 220, 0.38)',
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
    <View className="absolute bottom-0 left-0 right-0 px-4 pt-3 bg-transparent" style={{ paddingBottom: Math.max(insets.bottom, 16), gap: 8 }}>
      <View
        className="flex-row justify-between items-center rounded-[36px] overflow-hidden px-2 py-2 border border-glass-border"
        style={{ backgroundColor: '#0E0E0E', marginHorizontal: 2 }}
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
                  router.navigate(item.path as never);
                }
              }}
            />
          );
        })}
      </View>
    </View>
  );
};
