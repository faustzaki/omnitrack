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

const RISE = { from: { opacity: 0, transform: [{ translateY: 6 }] }, to: { opacity: 1, transform: [{ translateY: 0 }] } };
const GROW_X = { from: { transform: [{ scaleX: 0 }] }, to: { transform: [{ scaleX: 1 }] } };
const GROW_Y = { from: { transform: [{ scaleY: 0 }] }, to: { transform: [{ scaleY: 1 }] } };

/** Muncul naik perlahan; `index` memberi jeda berurutan. */
export function Reveal({ index = 0, style, children }: { index?: number; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const motion = useMotion();
  const anim = useMemo(
    () => motion && { animationName: RISE, animationDuration: 220, animationDelay: Math.min(index, 4) * 30, animationTimingFunction: 'ease-out' as const, animationFillMode: 'both' as const },
    [motion, index],
  );
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}

/** Batang yang tumbuh dari kiri (x) atau dari bawah (y). */
export function Grow({ axis, delay = 120, style }: { axis: 'x' | 'y'; delay?: number; style?: StyleProp<ViewStyle> }) {
  const motion = useMotion();
  const anim = useMemo(
    () => motion && { animationName: axis === 'x' ? GROW_X : GROW_Y, animationDuration: 420, animationDelay: delay, animationTimingFunction: 'ease-out' as const, animationFillMode: 'both' as const },
    [motion, axis, delay],
  );
  return <Animated.View style={[style, { transformOrigin: axis === 'x' ? 'left' : 'bottom' }, anim]} />;
}

const LOOPS = {
  // Bagian logo menebal bergantian, seperti gelombang dari dalam ke luar.
  pulse: { '0%': { opacity: 0.25, transform: [{ scale: 0.86 }] }, '35%': { opacity: 1, transform: [{ scale: 1 }] }, '65%': { opacity: 1, transform: [{ scale: 1 }] }, '100%': { opacity: 0.25, transform: [{ scale: 0.86 }] } },
  // Bintang berputar seperempat lalu berhenti sejenak.
  twinkle: { '0%': { transform: [{ rotate: '0deg' }, { scale: 1 }] }, '30%': { transform: [{ rotate: '45deg' }, { scale: 0.55 }] }, '60%': { transform: [{ rotate: '90deg' }, { scale: 1 }] }, '100%': { transform: [{ rotate: '90deg' }, { scale: 1 }] } },
};

/** Gerakan berulang, hanya untuk menandai proses yang sedang berjalan. */
export function Loop({ kind, duration = 1600, delay = 0, style, children }: { kind: keyof typeof LOOPS; duration?: number; delay?: number; style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  const motion = useMotion();
  const anim = useMemo(
    () => motion && { animationName: LOOPS[kind], animationDuration: duration, animationDelay: delay, animationIterationCount: 'infinite' as const, animationTimingFunction: 'ease-in-out' as const, animationFillMode: 'both' as const },
    [motion, kind, duration, delay],
  );
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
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
