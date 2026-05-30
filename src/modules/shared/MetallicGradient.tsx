// src/modules/shared/MetallicGradient.tsx
import React from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import type { ViewProps } from 'react-native';

interface MetallicGradientProps extends ViewProps {
  children: React.ReactNode;
}

/**
 * Reusable Metallic Grayscale Gradient Component.
 * Digunakan sebagai ganti aksen solid biru sebelumnya untuk memberikan efek
 * logam premium (silver ke abu-abu baja).
 */
export const MetallicGradient: React.FC<MetallicGradientProps> = ({ children, style, ...props }) => {
  return (
    <LinearGradient
      colors={['#F4F4F5', '#A1A1AA']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={style}
      {...props}
    >
      {children}
    </LinearGradient>
  );
};
