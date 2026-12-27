import React, { useEffect, useRef } from 'react';
import { Animated as Native, Easing, Platform, Pressable, PressableProps, StyleProp, StyleSheet, ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useTheme } from '../../constants/theme';
import { useSettingsStore } from '../../stores/settingsStore';

// Semua animasi hanya mengubah transform dan opacity, memakai Animated bawaan React Native:
// nilainya langsung ke view. Reanimated menghitung ulang susunan layar di setiap frame, jadi
// hanya dipakai untuk animasi sesekali.

/** Mati kalau pengguna mematikannya di Pengaturan atau di setelan sistem. */
export function useMotion() {
  const enabled = useSettingsStore((s) => s.motion);
  const reduced = useReducedMotion();
  return enabled && !reduced;
}

/** Lengkung gerak gaya cetak: cepat di awal, mendarat pelan. */
export const GLIDE = Easing.bezier(0.22, 1, 0.36, 1);

export const useNativeDriver = Platform.OS !== 'web';
const useValue = (initial: number) => useRef(new Native.Value(initial)).current;

const OUT = Easing.out(Easing.quad);

/** Nilai 0 ke 1 yang berjalan sekali saat komponen dipasang. */
export function useEnter(duration: number, delay = 0, easing: (t: number) => number = OUT) {
  const motion = useMotion();
  const value = useValue(motion ? 0 : 1);
  useEffect(() => {
    if (!motion) return value.setValue(1);
    const run = Native.timing(value, { toValue: 1, duration, delay, easing, useNativeDriver });
    run.start();
    return () => run.stop();
  }, [motion, value, duration, delay, easing]);
  return value;
}

/** Muncul naik perlahan, beralas kertas di gaya cetak supaya teks terbaca di atas ular; `index` memberi jeda berurutan, `delay` menentukannya langsung. */
export function Reveal({ index = 0, delay, style, children }: { index?: number; delay?: number; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const { print, bg } = useTheme();
  const value = useEnter(print ? 450 : 220, delay ?? Math.min(index, 4) * (print ? 70 : 30), print ? GLIDE : OUT);
  return <Native.View style={[print && { backgroundColor: bg }, style, { opacity: value, transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [print ? 12 : 6, 0] }) }] }]}>{children}</Native.View>;
}

/** Batang yang tumbuh dari kiri (x) atau dari bawah (y). */
export function Grow({ axis, delay = 120, style, children }: { axis: 'x' | 'y'; delay?: number; style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  const value = useEnter(420, delay);
  return <Native.View style={[style, { transformOrigin: axis === 'x' ? 'left' : 'bottom', transform: [axis === 'x' ? { scaleX: value } : { scaleY: value }] }]}>{children}</Native.View>;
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

/** Nilai 0 ke 1 yang berulang selama komponen terpasang; diam di 0 kalau animasi dimatikan. */
export function useCycle(duration: number) {
  const motion = useMotion();
  const value = useValue(0);
  useEffect(() => {
    if (!motion) return value.setValue(0);
    const run = Native.loop(Native.timing(value, { toValue: 1, duration, easing: Easing.linear, useNativeDriver }));
    run.start();
    return () => run.stop();
  }, [motion, value, duration]);
  return value;
}

/** Isian yang naik dari bawah saat `on`; dipasang sebagai anak pertama supaya di belakang isi. */
export function Fill({ on, color }: { on: boolean; color: string }) {
  const value = useGlide(on ? 1 : 0, 380);
  return <Native.View style={[StyleSheet.absoluteFill, { backgroundColor: color, transformOrigin: 'bottom', transform: [{ scaleY: value }], pointerEvents: 'none' }]} />;
}

const AnimatedPressable = Native.createAnimatedComponent(Pressable);

/** Pressable yang mengecil sedikit saat ditekan; di gaya cetak bergeser seperti stempel. */
export function Press({ style, children, onPressIn, onPressOut, ...props }: Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  const motion = useMotion();
  const { print } = useTheme();
  const scale = useValue(1);
  const shift = scale.interpolate({ inputRange: [0.96, 1], outputRange: [2, 0] });
  const to = (toValue: number) => motion && Native.timing(scale, { toValue, duration: 120, easing: Easing.out(Easing.quad), useNativeDriver }).start();
  return (
    <AnimatedPressable accessibilityRole="button" {...props} onPressIn={(e) => { to(0.96); onPressIn?.(e); }} onPressOut={(e) => { to(1); onPressOut?.(e); }} style={[style, { transform: print ? [{ translateX: shift }, { translateY: shift }] : [{ scale }] }]}>
      {children}
    </AnimatedPressable>
  );
}
