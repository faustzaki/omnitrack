import React, { memo, useId, useMemo } from 'react';
import { Image, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { steps, type CSSAnimationKeyframes } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, Path, Pattern, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useIsFocused } from '@react-navigation/native';
import type { Theme } from '../../constants/theme';
import { useMotion } from './motion';

const GRAIN = require('../../../assets/grain.png');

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

const DRIFT_A = { from: { transform: [{ translateX: -14 }, { translateY: 0 }, { scale: 1 }] }, to: { transform: [{ translateX: 18 }, { translateY: 16 }, { scale: 1.06 }] } };
const DRIFT_B = { from: { transform: [{ translateX: 16 }, { translateY: 6 }, { scale: 1.05 }] }, to: { transform: [{ translateX: -16 }, { translateY: -14 }, { scale: 1 }] } };

/** Lapisan yang bergerak pelan; berhenti saat layarnya tidak terlihat. */
function Drift({ kind, children }: { kind: 'a' | 'b'; children: React.ReactNode }) {
  const motion = useMotion();
  const focused = useIsFocused();
  const anim = useMemo(
    () =>
      motion && {
        animationName: kind === 'a' ? DRIFT_A : DRIFT_B,
        animationDuration: kind === 'a' ? 9000 : 12000,
        animationIterationCount: 'infinite' as const,
        animationDirection: 'alternate' as const,
        animationTimingFunction: 'ease-in-out' as const,
      },
    [motion, kind],
  );
  // Isinya diam, hanya digeser: di Android cukup digambar sekali ke tekstur GPU.
  return <Animated.View renderToHardwareTextureAndroid={!!motion && focused} style={[{ position: 'absolute', top: -40, right: -40, bottom: -40, left: -40 }, anim, motion && { animationPlayState: focused ? 'running' : 'paused' }]}>{children}</Animated.View>;
}

const JITTER: CSSAnimationKeyframes = {
  '0%': { transform: [{ translateX: 0 }, { translateY: 0 }] },
  '20%': { transform: [{ translateX: -22 }, { translateY: 12 }] },
  '40%': { transform: [{ translateX: 18 }, { translateY: -20 }] },
  '60%': { transform: [{ translateX: -14 }, { translateY: -16 }] },
  '80%': { transform: [{ translateX: 24 }, { translateY: 18 }] },
  '100%': { transform: [{ translateX: 0 }, { translateY: 0 }] },
};
/** Butiran grain yang berpindah bertahap, seperti film. */
function LiveGrain({ opacity }: { opacity: number }) {
  const motion = useMotion();
  const focused = useIsFocused();
  return (
    <Animated.View
      renderToHardwareTextureAndroid={!!motion && focused}
      style={[
        { position: 'absolute', top: -30, right: -30, bottom: -30, left: -30 },
        motion && ({ animationName: JITTER, animationDuration: 900, animationIterationCount: 'infinite', animationTimingFunction: steps(1), animationPlayState: focused ? 'running' : 'paused' } as unknown as ViewStyle),
      ]}
    >
      <Grain opacity={opacity} />
    </Animated.View>
  );
}

/** Beberapa titik henti supaya cahayanya memudar halus, tanpa tepi yang terlihat. */
const falloff = (color: string, peak: number) =>
  [[0, 1], [0.25, 0.72], [0.5, 0.34], [0.75, 0.09], [1, 0]].map(([offset, k]) => <Stop key={offset} offset={offset} stopColor={color} stopOpacity={peak * k!} />);

/** Cahaya lime, krem, dan lavender yang menyatu di bagian atas layar, lalu memudar ke warna latar. */
function Aura({ c }: { c: Theme }) {
  const id = useSvgId();
  const light = (name: string, color: string, peak: number, cx: number, cy: number, rx: number, ry: number) => ({ name, color, peak, cx, cy, rx, ry });
  const top = [
    light('lime', c.primary, 0.62, 98, 0, 78, 46),
    light('violet', c.accent, 0.68, 0, -2, 74, 44),
    light('cream', c.text, 0.34, 48, -10, 50, 30),
  ];
  const low = [light('dusk', c.accent, 0.2, 0, 108, 80, 30)];
  const layer = (lights: typeof top) => (
    <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
      <Defs>
        {lights.map((l) => (
          <RadialGradient key={l.name} id={id(l.name)} cx="50%" cy="50%" r="50%">{falloff(l.color, l.peak)}</RadialGradient>
        ))}
      </Defs>
      {lights.map((l) => <Ellipse key={l.name} cx={l.cx} cy={l.cy} rx={l.rx} ry={l.ry} fill={`url(#${id(l.name)})`} />)}
    </Svg>
  );
  return (
    <>
      <Drift kind="a">{layer(top)}</Drift>
      <Drift kind="b">{layer(low)}</Drift>
      <LiveGrain opacity={0.26} />
    </>
  );
}

function Glow({ c }: { c: Theme }) {
  const id = useSvgId();
  return (
    <>
      <Drift kind="a">
        <Svg width="100%" height="100%">
          <Defs>
            <RadialGradient id={id('gTop')} cx="85%" cy="5%" r="65%">
              <Stop offset="0" stopColor={c.primary} stopOpacity={0.24} />
              <Stop offset="1" stopColor={c.primary} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width="100%" height="100%" fill={`url(#${id('gTop')})`} />
        </Svg>
      </Drift>
      <Drift kind="b">
        <Svg width="100%" height="100%">
          <Defs>
            <RadialGradient id={id('gLow')} cx="10%" cy="95%" r="70%">
              <Stop offset="0" stopColor={c.accent} stopOpacity={0.32} />
              <Stop offset="1" stopColor={c.accent} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width="100%" height="100%" fill={`url(#${id('gLow')})`} />
        </Svg>
      </Drift>
    </>
  );
}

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

/** Latar layar sesuai tema. */
export const Backdrop = memo(function Backdrop({ theme: c }: { theme: Theme }) {
  if (c.backdrop === 'none') return null;
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: 'hidden', pointerEvents: 'none' }]}>
      {c.backdrop === 'aura' && <Aura c={c} />}
      {c.backdrop === 'glow' && <Glow c={c} />}
      {c.backdrop === 'ruled' && <Ruled c={c} />}
      {c.backdrop === 'dots' && <Dots c={c} />}
    </View>
  );
});
