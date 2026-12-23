// src/modules/shared/FadeInView.tsx
// Micro entri: opacity 0→1 (260ms) + translateY 8→0 saat mount.
// Stagger via `delay` eksplisit — pakai per section, bukan per item list panjang
// (list panjang render via SectionList/virtualisasi; animasi mount per item tolol cost-nya).
// useNativeDriver: semua properti hanya opacity/transform → thread native, 60fps stabil.
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, ViewStyle, StyleProp } from 'react-native';

interface FadeInViewProps {
  children: React.ReactNode;
  /** ms tunda sebelum naik — stagger manual (misal 0, 70, 140). */
  delay?: number;
  /** durasi opacity/translate; default 260ms kurang dari 300 (batas "instant-feel"). */
  duration?: number;
  /** style wrapper */
  style?: StyleProp<ViewStyle>;
  /* matikan animasi: kalau user minta reduce motion (accesibility), render static. */
  disable?: boolean;
}

export const FadeInView: React.FC<FadeInViewProps> = ({
  children,
  delay = 0,
  duration = 260,
  style,
  disable = false,
}) => {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (disable) { anim.setValue(1); return; }
    Animated.timing(anim, {
      toValue: 1,
      duration,
      delay,
      easing: Easing.out(Easing.cubic), // decelerate = masukan RN feel
      useNativeDriver: true,
    }).start();
  }, [anim, delay, duration, disable]);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: anim,
          transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
};
