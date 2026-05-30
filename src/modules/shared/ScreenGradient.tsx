// src/modules/shared/ScreenGradient.tsx
import React from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import type { ViewProps } from 'react-native';

interface ScreenGradientProps extends ViewProps {
  children: React.ReactNode;
}

/**
 * Reusable Dark Gradient Background Component.
 * Digunakan sebagai latar belakang halaman untuk memberikan efek kedalaman (depth)
 * yang premium, sesuai dengan tema Ultra Dark Liquid Glass UI.
 */
export const ScreenGradient: React.FC<ScreenGradientProps> = ({ children, style, ...props }) => {
  return (
    <LinearGradient
      colors={['#131314ff', '#050505']}
      start={{ x: 0, y: 0 }}
      end={{ x: 0, y: 0.8 }}
      style={[{ flex: 1 }, style]}
      {...props}
    >
      {children}
    </LinearGradient>
  );
};
