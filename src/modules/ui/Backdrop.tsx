import React, { memo, useId, useMemo } from 'react';
import { Image, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { steps, type CSSAnimationKeyframes } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Pattern, RadialGradient, Rect, Stop } from 'react-native-svg';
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
  return <Animated.View style={[{ position: 'absolute', top: -40, right: -40, bottom: -40, left: -40 }, anim, motion && { animationPlayState: focused ? 'running' : 'paused' }]}>{children}</Animated.View>;
}

const JITTER: CSSAnimationKeyframes = {
  '0%': { transform: [{ translateX: 0 }, { translateY: 0 }] },
  '20%': { transform: [{ translateX: -22 }, { translateY: 12 }] },
  '40%': { transform: [{ translateX: 18 }, { translateY: -20 }] },
  '60%': { transform: [{ translateX: -14 }, { translateY: -16 }] },
  '80%': { transform: [{ translateX: 24 }, { translateY: 18 }] },
  '100%': { transform: [{ translateX: 0 }, { translateY: 0 }] },
};
const GLIDE_A = { from: { opacity: 0.35, transform: [{ translateX: -60 }, { translateY: -20 }, { scale: 0.9 }] }, to: { opacity: 1, transform: [{ translateX: 40 }, { translateY: 90 }, { scale: 1.2 }] } };
const GLIDE_B = { from: { opacity: 1, transform: [{ translateX: 40 }, { translateY: 30 }, { scale: 1.15 }] }, to: { opacity: 0.4, transform: [{ translateX: -50 }, { translateY: -70 }, { scale: 0.9 }] } };

/** Gumpalan gradien yang bergeser dan berubah terang. */
function Blob({ color, top, left, anim, duration }: { color: string; top: `${number}%`; left: `${number}%`; anim: typeof GLIDE_A; duration: number }) {
  const motion = useMotion();
  const focused = useIsFocused();
  const id = useSvgId();
  return (
    <Animated.View
      style={[
        { position: 'absolute', top, left, width: 420, height: 420 },
        motion && { animationName: anim, animationDuration: duration, animationIterationCount: 'infinite', animationDirection: 'alternate', animationTimingFunction: 'ease-in-out', animationPlayState: focused ? 'running' : 'paused' },
      ]}
    >
      <Svg width={420} height={420}>
        <Defs>
          <RadialGradient id={id('blob')} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={0.24} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="420" height="420" fill={`url(#${id('blob')})`} />
      </Svg>
    </Animated.View>
  );
}

/** Butiran grain yang berpindah bertahap, seperti film. */
function LiveGrain({ opacity }: { opacity: number }) {
  const motion = useMotion();
  const focused = useIsFocused();
  return (
    <Animated.View
      style={[
        { position: 'absolute', top: -30, right: -30, bottom: -30, left: -30 },
        motion && ({ animationName: JITTER, animationDuration: 900, animationIterationCount: 'infinite', animationTimingFunction: steps(1), animationPlayState: focused ? 'running' : 'paused' } as unknown as ViewStyle),
      ]}
    >
      <Grain opacity={opacity} />
    </Animated.View>
  );
}

function Waves({ c }: { c: Theme }) {
  const id = useSvgId();
  return (
    <>
      <Blob color={c.accent} top="18%" left="-30%" anim={GLIDE_A} duration={9000} />
      <Blob color={c.primary} top="48%" left="45%" anim={GLIDE_B} duration={11000} />
      <Drift kind="a">
        <Svg width="100%" height="100%" viewBox="0 0 400 800" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id={id('wTop')} x1="1" y1="0" x2="0.35" y2="1">
              <Stop offset="0" stopColor={c.primary} stopOpacity={0.34} />
              <Stop offset="1" stopColor={c.primary} stopOpacity={0.03} />
            </LinearGradient>
            <LinearGradient id={id('wTop2')} x1="1" y1="0" x2="0.3" y2="1">
              <Stop offset="0" stopColor={c.primary} stopOpacity={0.16} />
              <Stop offset="1" stopColor={c.primary} stopOpacity={0.01} />
            </LinearGradient>
          </Defs>
          <Path d="M90 -40 C150 40 210 10 270 70 S360 150 440 150 V-40 Z" fill={`url(#${id('wTop')})`} />
          <Path d="M10 -40 C80 90 190 50 250 140 S350 260 440 250 V-40 Z" fill={`url(#${id('wTop2')})`} />
        </Svg>
      </Drift>
      <Drift kind="b">
        <Svg width="100%" height="100%" viewBox="0 0 400 800" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id={id('wLow')} x1="0" y1="1" x2="0.6" y2="0">
              <Stop offset="0" stopColor={c.accent} stopOpacity={0.4} />
              <Stop offset="1" stopColor={c.accent} stopOpacity={0.02} />
            </LinearGradient>
            <LinearGradient id={id('wLow2')} x1="0.6" y1="0" x2="0.8" y2="1">
              <Stop offset="0" stopColor={c.primary} stopOpacity={0.2} />
              <Stop offset="1" stopColor={c.primary} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Path d="M-40 560 C60 540 110 640 190 660 S330 760 360 850 H-40 Z" fill={`url(#${id('wLow')})`} />
          <Path d="M120 850 C200 700 260 760 310 690 S400 610 440 620 V850 Z" fill={`url(#${id('wLow2')})`} />
        </Svg>
      </Drift>
      <Halftone color={c.primary} opacity={0.22} />
      <LiveGrain opacity={0.32} />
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
      {c.backdrop === 'waves' && <Waves c={c} />}
      {c.backdrop === 'glow' && <Glow c={c} />}
      {c.backdrop === 'ruled' && <Ruled c={c} />}
      {c.backdrop === 'dots' && <Dots c={c} />}
    </View>
  );
});
