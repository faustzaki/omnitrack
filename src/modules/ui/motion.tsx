import React, { useEffect, useMemo, useRef } from 'react';
import { Animated as Native, Easing, Platform, Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { useSettingsStore } from '../../stores/settingsStore';

// Semua animasi hanya mengubah transform dan opacity. Yang sering muncul (tekan, muncul,
// batang) memakai Animated bawaan React Native: nilainya langsung ke view. Reanimated
// menghitung ulang susunan layar di setiap frame, jadi hanya dipakai untuk animasi sesekali.

/** Mati kalau pengguna mematikannya di Pengaturan atau di setelan sistem. */
export function useMotion() {
  const enabled = useSettingsStore((s) => s.motion);
  const reduced = useReducedMotion();
  return enabled && !reduced;
}

const useNativeDriver = Platform.OS !== 'web';
const useValue = (initial: number) => useRef(new Native.Value(initial)).current;

/** Nilai 0 ke 1 yang berjalan sekali saat komponen dipasang. */
function useEnter(duration: number, delay: number) {
  const motion = useMotion();
  const value = useValue(motion ? 0 : 1);
  useEffect(() => {
    if (!motion) return value.setValue(1);
    const run = Native.timing(value, { toValue: 1, duration, delay, easing: Easing.out(Easing.quad), useNativeDriver });
    run.start();
    return () => run.stop();
  }, [motion, value, duration, delay]);
  return value;
}

/** Muncul naik perlahan; `index` memberi jeda berurutan. */
export function Reveal({ index = 0, style, children }: { index?: number; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const value = useEnter(220, Math.min(index, 4) * 30);
  return <Native.View style={[style, { opacity: value, transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] }]}>{children}</Native.View>;
}

/** Batang yang tumbuh dari kiri (x) atau dari bawah (y). */
export function Grow({ axis, delay = 120, style }: { axis: 'x' | 'y'; delay?: number; style?: StyleProp<ViewStyle> }) {
  const value = useEnter(420, delay);
  return <Native.View style={[style, { transformOrigin: axis === 'x' ? 'left' : 'bottom', transform: [axis === 'x' ? { scaleX: value } : { scaleY: value }] }]} />;
}

/** Menggeser halus ke angka baru setiap kali `target` berubah. */
export function useGlide(target: number, duration: number) {
  const motion = useMotion();
  const value = useValue(target);
  useEffect(() => {
    if (!motion) return value.setValue(target);
    Native.timing(value, { toValue: target, duration, easing: Easing.out(Easing.cubic), useNativeDriver }).start();
  }, [motion, value, target, duration]);
  return value;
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

const AnimatedPressable = Native.createAnimatedComponent(Pressable);

/** Pressable yang mengecil sedikit saat ditekan. */
export function Press({ style, children, ...props }: Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  const motion = useMotion();
  const scale = useValue(1);
  const to = (toValue: number) => motion && Native.timing(scale, { toValue, duration: 120, easing: Easing.out(Easing.quad), useNativeDriver }).start();
  return (
    <AnimatedPressable accessibilityRole="button" {...props} onPressIn={() => to(0.96)} onPressOut={() => to(1)} style={[style, { transform: [{ scale }] }]}>
      {children}
    </AnimatedPressable>
  );
}
