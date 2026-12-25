import React, { useEffect, useRef } from 'react';
import { Animated as Native, Easing, Platform, Pressable, PressableProps, StyleProp, ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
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

/** Muncul naik perlahan; `index` memberi jeda berurutan, `delay` menentukannya langsung. */
export function Reveal({ index = 0, delay, style, children }: { index?: number; delay?: number; style?: StyleProp<ViewStyle>; children: React.ReactNode }) {
  const value = useEnter(220, delay ?? Math.min(index, 4) * 30);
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
