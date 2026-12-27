import React, { memo, useId } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Path, Pattern, Rect } from 'react-native-svg';
import { useTheme, type Theme } from '../../constants/theme';
import { GLIDE, useEnter } from './motion';

const GRAIN = require('../../../assets/grain.png');
// Gradien yang sudah jadi gambar; dibuat oleh scripts/render-backdrop.js.
const AURA = require('../../../assets/aura.png');
const GLOW = require('../../../assets/glow.png');

// Gambar tema Tinta; dibuat oleh scripts/render-tinta.js.
const SERPENT = require('../../../assets/tinta-serpent.png');
const CRAWL = require('../../../assets/tinta-crawl.png');
const DITHER = require('../../../assets/tinta-dither.png');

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

/** Papan catur satu tinta. */
export const Dither = memo(function Dither() {
  return <Image source={DITHER} resizeMode="repeat" fadeDuration={0} style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} />;
});

/** Layar gelap di belakang pop up; pembungkusnya yang mengatur opacity. */
export function Scrim({ opacity }: { opacity: number }) {
  const c = useTheme();
  return c.print ? <Dither /> : <View style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(0,0,0,${opacity})` }]} />;
}

const SNAKE = { width: 390, height: 780 };

/** Ular turun dari atas layar sekali, lalu ikut bergeser pelan saat layar digulir. */
function Serpent({ scroll }: { scroll?: Animated.Value }) {
  const enter = useEnter(1400, 0, GLIDE);
  const drop = enter.interpolate({ inputRange: [0, 1], outputRange: [-SNAKE.height, 0] });
  const drift = scroll?.interpolate({ inputRange: [0, 1], outputRange: [0, -0.35], extrapolateLeft: 'clamp' });
  return (
    <Animated.View style={{ position: 'absolute', top: 0, right: 0, ...SNAKE, transform: [{ translateY: drift ? Animated.add(drop, drift) : drop }] }}>
      <Image source={SERPENT} fadeDuration={0} style={SNAKE} />
    </Animated.View>
  );
}

const FRAMES = 16;
const FRAME = { width: 300, height: 90 };
// Pindah gambar seketika di tiap langkah, tanpa posisi di antaranya.
const STEPS = Array.from({ length: FRAMES - 1 }, (_, i) => (i + 1) / FRAMES);
const CRAWL_Y = {
  inputRange: [0, ...STEPS.flatMap((s) => [s - 0.0001, s]), 1],
  outputRange: [0, ...STEPS.flatMap((_, i) => [-i * FRAME.height, -(i + 1) * FRAME.height]), -(FRAMES - 1) * FRAME.height],
};

/** Kobra merayap masuk dari kiri, tegak, mengembangkan tudung, lalu membuka mulut; berhenti di gambar terakhir. */
export const Crawl = memo(function Crawl() {
  const value = useEnter(1500, 250, Easing.linear);
  return (
    <View style={{ ...FRAME, overflow: 'hidden', pointerEvents: 'none' }}>
      <Animated.View style={{ transform: [{ translateY: value.interpolate(CRAWL_Y) }] }}>
        <Image source={CRAWL} fadeDuration={0} style={{ width: FRAME.width, height: FRAME.height * FRAMES }} />
      </Animated.View>
    </View>
  );
});

/** Latar layar sesuai tema. Tidak bergerak sendiri: latar yang terus bergerak memaksa HP menggambar tanpa henti. */
export const Backdrop = memo(function Backdrop({ theme: c, scroll }: { theme: Theme; scroll?: Animated.Value }) {
  if (c.backdrop === 'none') return null;
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: 'hidden', pointerEvents: 'none' }]}>
      {c.backdrop === 'aura' && <Light source={AURA} />}
      {c.backdrop === 'aura' && <Grain opacity={0.26} />}
      {c.backdrop === 'glow' && <Light source={GLOW} />}
      {c.backdrop === 'ruled' && <Ruled c={c} />}
      {c.backdrop === 'dots' && <Dots c={c} />}
      {c.backdrop === 'serpent' && <Serpent scroll={scroll} />}
    </View>
  );
});
