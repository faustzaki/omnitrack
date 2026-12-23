import React, { useMemo, useState } from 'react';
import { Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useSettingsStore } from '../../stores/settingsStore';

// Semua animasi hanya mengubah transform dan opacity, dan dijalankan di luar
// thread JavaScript (Reanimated di HP, CSS di web), supaya tetap mulus.

/** Mati kalau pengguna mematikannya di Pengaturan atau di setelan sistem. */
export function useMotion() {
  const enabled = useSettingsStore((s) => s.motion);
  const reduced = useReducedMotion();
  return enabled && !reduced;
}

const RISE = { from: { opacity: 0, transform: [{ translateY: 14 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } };
const GROW_X = { from: { transform: [{ scaleX: 0 }] }, to: { transform: [{ scaleX: 1 }] } };
const GROW_Y = { from: { transform: [{ scaleY: 0 }] }, to: { transform: [{ scaleY: 1 }] } };

/** Muncul naik perlahan; `index` memberi jeda berurutan. */
export function Reveal({ index = 0, style, children }: { index?: number; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const motion = useMotion();
  const anim = useMemo(
    () => motion && { animationName: RISE, animationDuration: 380, animationDelay: Math.min(index, 8) * 50, animationTimingFunction: 'ease-out' as const, animationFillMode: 'both' as const },
    [motion, index],
  );
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}

/** Batang yang tumbuh dari kiri (x) atau dari bawah (y). */
export function Grow({ axis, delay = 120, style }: { axis: 'x' | 'y'; delay?: number; style?: StyleProp<ViewStyle> }) {
  const motion = useMotion();
  const anim = useMemo(
    () => motion && { animationName: axis === 'x' ? GROW_X : GROW_Y, animationDuration: 600, animationDelay: delay, animationTimingFunction: 'ease-out' as const, animationFillMode: 'both' as const },
    [motion, axis, delay],
  );
  return <Animated.View style={[style, { transformOrigin: axis === 'x' ? 'left' : 'bottom' }, anim]} />;
}

const LOOPS = {
  breathe: { from: { transform: [{ scale: 1 }] }, to: { transform: [{ scale: 1.1 }] } },
  float: { from: { transform: [{ translateY: 2 }] }, to: { transform: [{ translateY: -5 }] } },
  twinkle: { from: { opacity: 0.6, transform: [{ scale: 0.9 }, { rotate: '-10deg' }] }, to: { opacity: 1, transform: [{ scale: 1.15 }, { rotate: '10deg' }] } },
  spin: { from: { transform: [{ rotate: '0deg' }] }, to: { transform: [{ rotate: '360deg' }] } },
  spinBack: { from: { transform: [{ rotate: '360deg' }] }, to: { transform: [{ rotate: '0deg' }] } },
  ping: { from: { opacity: 0.55, transform: [{ scale: 1 }] }, to: { opacity: 0, transform: [{ scale: 1.55 }] } },
};

/** Animasi kecil yang berulang terus. 'ping' satu arah, sisanya bolak-balik. */
export function Loop({ kind, duration = 1600, delay = 0, style, children }: { kind: keyof typeof LOOPS; duration?: number; delay?: number; style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  const motion = useMotion();
  const anim = useMemo(
    () =>
      motion && {
        animationName: LOOPS[kind],
        animationDuration: duration,
        animationDelay: delay,
        animationIterationCount: 'infinite' as const,
        animationDirection: kind === 'ping' || kind.startsWith('spin') ? ('normal' as const) : ('alternate' as const),
        animationTimingFunction: kind === 'ping' ? ('ease-out' as const) : kind.startsWith('spin') ? ('linear' as const) : ('ease-in-out' as const),
        animationFillMode: 'both' as const,
      },
    [motion, kind, duration, delay],
  );
  // Tanpa animasi, lingkaran 'ping' tidak perlu tampil.
  if (!motion && kind === 'ping') return null;
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}

/** Kilau yang sesekali melintas di atas kartu. Induknya harus memotong isinya. */
export function Shimmer({ color }: { color: string }) {
  const motion = useMotion();
  if (!motion) return null;
  return (
    <Animated.View
      style={{
        position: 'absolute', top: -20, bottom: -20, left: 0, width: 56, backgroundColor: color, pointerEvents: 'none',
        animationName: {
          '0%': { transform: [{ translateX: -140 }, { skewX: '-18deg' }] },
          '55%': { transform: [{ translateX: 1100 }, { skewX: '-18deg' }] },
          '100%': { transform: [{ translateX: 1100 }, { skewX: '-18deg' }] },
        },
        animationDuration: 6000,
        animationIterationCount: 'infinite',
        animationTimingFunction: 'ease-in-out',
      }}
    />
  );
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Pressable yang mengecil sedikit saat ditekan. */
export function Press({ style, children, ...props }: Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  const motion = useMotion();
  const [down, setDown] = useState(false);
  return (
    <AnimatedPressable
      accessibilityRole="button"
      {...props}
      onPressIn={() => setDown(true)}
      onPressOut={() => setDown(false)}
      style={[style, motion && { transform: [{ scale: down ? 0.96 : 1 }], transitionProperty: 'transform', transitionDuration: 140, transitionTimingFunction: 'ease-out' }]}
    >
      {children}
    </AnimatedPressable>
  );
}
