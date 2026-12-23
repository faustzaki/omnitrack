// src/modules/shared/ScreenGradient.tsx
import React from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'react-native';
import type { ViewProps } from 'react-native';

interface ScreenGradientProps extends ViewProps {
  children: React.ReactNode;
}

/**
 * Reusable Dark Gradient Background + Grain Texture.
 * Texture placement (sesuai UI_UX.md §2): ground polos, grain hanya di zona surface padat.
 * Header strip 140dp = zona brand/nav di atas konten — satu tile repeat opacity 0.045.
 * ISI list/form TIDAK pernah kena grain (teks kecil + moiré).
 */
export const ScreenGradient: React.FC<ScreenGradientProps> = ({ children, style, ...props }) => {
  return (
    <LinearGradient
      colors={['#131314', '#050505']}
      start={{ x: 0, y: 0 }}
      end={{ x: 0, y: 0.8 }}
      style={[{ flex: 1 }, style]}
      {...props}
    >
      <Image
        {...{ pointerEvents: 'none' } as any}
        source={require('../../../assets/noise.png')}
        resizeMode="repeat"
        style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 140, opacity: 0.045 } as any}
      />
      {children}
    </LinearGradient>
  );
};
