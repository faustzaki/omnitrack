import React from 'react';
import { View, type ViewStyle } from 'react-native';
import Animated, { type CSSTransitionProperties } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { LucideIcon } from '../ui/icons';
import { useTheme } from '../../constants/theme';
import { Loop, Press, useMotion } from '../ui/motion';

export type NavEntry = { label: string; icon: LucideIcon; active?: boolean; main?: boolean; onPress: () => void };

const SLOT = 60;
const DOT = 46;
const SLIDE = { transitionProperty: ['transform', 'opacity'], transitionDuration: '320ms', transitionTimingFunction: 'ease-out' } satisfies CSSTransitionProperties as ViewStyle;

/** Kapsul melayang berisi ikon saja; lingkaran penanda meluncur ke menu aktif. */
export function NavBar({ items }: { items: NavEntry[] }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const motion = useMotion();
  const active = items.findIndex((i) => i.active && !i.main);

  return (
    <View style={{ position: 'absolute', left: 0, right: 0, bottom: Math.max(insets.bottom, 14), alignItems: 'center', pointerEvents: 'box-none' }}>
      <View style={{ padding: 7, backgroundColor: c.card, borderWidth: c.borderWidth, borderColor: c.border, borderRadius: 40, boxShadow: c.shadow ?? '0px 10px 30px rgba(0,0,0,0.3)' }}>
        <View style={{ flexDirection: 'row' }}>
          <Animated.View style={[{ position: 'absolute', top: 1, left: (SLOT - DOT) / 2, width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: c.text, opacity: active < 0 ? 0 : 1, transform: [{ translateX: Math.max(active, 0) * SLOT }], ...(motion ? SLIDE : null) }]} />
          {items.map(({ label, icon: Icon, active: on, main, onPress }) => (
            <Press key={label} accessibilityLabel={label} accessibilityState={{ selected: !!on }} onPress={onPress} style={{ width: SLOT, height: 48, alignItems: 'center', justifyContent: 'center' }}>
              {main ? (
                <View style={{ width: DOT, height: DOT, alignItems: 'center', justifyContent: 'center' }}>
                  <Loop kind="ping" duration={2200} style={{ position: 'absolute', width: DOT, height: DOT, borderRadius: DOT / 2, backgroundColor: c.primary }} />
                  <View style={{ width: DOT, height: DOT, borderRadius: DOT / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: c.primary, borderWidth: c.shadow ? c.borderWidth : 0, borderColor: c.border }}>
                    <Icon size={24} color={c.onPrimary} />
                  </View>
                </View>
              ) : (
                <Icon size={22} color={on ? c.card : c.muted} />
              )}
            </Press>
          ))}
        </View>
      </View>
    </View>
  );
}
