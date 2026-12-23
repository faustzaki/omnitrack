// src/modules/shared/GrainOverlay.tsx
// Texture mark = grain tile halus 5% (bukan bintang/wave literal — dot-grid 3px di mark
// = sub-piksel di layar, digambar manual jadi moiré).
// Ground (BG) dibiarkan polos; grain hidup di SURFACE: kartu, sheet, header strip.
// Dua mode:
//   full   — cover seluruh kartu (hero, form card) — isi kartu sudah z-order di atas image
//   strip  — zona padat di atas (header band / sheet cap), ISI list/form TIDAK kena texture
import React from 'react';
import { Image, StyleSheet, ViewStyle, StyleProp } from 'react-native';

interface GrainOverlayProps {
  mode?: 'full' | 'strip';
  /** tinggi strip; abai untuk full */
  stripHeight?: number;
  opacity?: number;
  style?: StyleProp<ViewStyle>;
}

export const GrainOverlay: React.FC<GrainOverlayProps> = ({
  mode = 'full',
  stripHeight = 120,
  opacity = 0.05,
  style,
}) => (
  <Image
    {...{ pointerEvents: 'none' } as any}
    source={require('../../../assets/noise.png')}
    resizeMode="repeat"
    style={
      ([
        mode === 'full'
          ? StyleSheet.absoluteFillObject
          : { position: 'absolute', left: 0, right: 0, top: 0, height: stripHeight },
        { opacity },
        style,
      ] as any)
    }
  />
);
