import React, { memo, useId } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Path, Pattern, Rect } from 'react-native-svg';
import type { Theme } from '../../constants/theme';

const GRAIN = require('../../../assets/grain.png');
// Gradien yang sudah jadi gambar; dibuat oleh scripts/render-backdrop.js.
const AURA = require('../../../assets/aura.png');
const GLOW = require('../../../assets/glow.png');

/** Titik halftone yang mengecil menjauhi pojok kanan atas; satu path supaya ringan. */
function halftone(size: number, step: number) {
  let d = '';
  for (let y = 0; y * step < size; y++) {
    for (let x = 0; x * step < size; x++) {
      const px = x * step + (y % 2 ? step / 2 : 0);
      const py = y * step;
      const r = (1 - Math.hypot(size - px, py) / size) * step * 0.42;
      if (r > 0.35) d += `M${px - r} ${py}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
    }
  }
  return d;
}
const DOTS = halftone(220, 9);

export const Grain = memo(function Grain({ opacity = 1 }: { opacity?: number }) {
  return <Image source={GRAIN} resizeMode="repeat" style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', opacity }]} />;
});

export const Halftone = memo(function Halftone({ color, opacity, size = 220 }: { color: string; opacity: number; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 220 220" style={{ position: 'absolute', top: 0, right: 0 }}>
      <Path d={DOTS} fill={color} fillOpacity={opacity} />
    </Svg>
  );
});

/** Id gradien harus unik karena beberapa layar bisa terpasang bersamaan. */
const useSvgId = () => {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (name: string) => `${name}${id}`;
};

function Ruled({ c }: { c: Theme }) {
  const id = useSvgId();
  return (
    <Svg width="100%" height="100%">
      <Defs>
        <Pattern id={id('rule')} width="28" height="28" patternUnits="userSpaceOnUse">
          <Rect y="27" width="28" height="1" fill={c.border} fillOpacity={0.6} />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id('rule')})`} />
    </Svg>
  );
}

function Dots({ c }: { c: Theme }) {
  const id = useSvgId();
  return (
    <Svg width="100%" height="100%">
      <Defs>
        <Pattern id={id('dot')} width="18" height="18" patternUnits="userSpaceOnUse">
          <Circle cx="9" cy="9" r="1.6" fill={c.accent} fillOpacity={0.16} />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id('dot')})`} />
    </Svg>
  );
}

const Light = ({ source }: { source: number }) => <Image source={source} resizeMode="stretch" fadeDuration={0} style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} />;

/** Latar layar sesuai tema. Sengaja diam: latar yang terus bergerak memaksa HP menggambar tanpa henti. */
export const Backdrop = memo(function Backdrop({ theme: c }: { theme: Theme }) {
  if (c.backdrop === 'none') return null;
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: 'hidden', pointerEvents: 'none' }]}>
      {c.backdrop === 'aura' && <Light source={AURA} />}
      {c.backdrop === 'aura' && <Grain opacity={0.26} />}
      {c.backdrop === 'glow' && <Light source={GLOW} />}
      {c.backdrop === 'ruled' && <Ruled c={c} />}
      {c.backdrop === 'dots' && <Dots c={c} />}
    </View>
  );
});
