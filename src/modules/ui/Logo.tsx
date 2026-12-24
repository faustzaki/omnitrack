import React from 'react';
import { Image, View } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useTheme } from '../../constants/theme';
import { Loop } from './motion';
import { tr } from '../../lib/i18n';

const MARK = require('../../../assets/images/mark.png');
const AI = require('../../../assets/images/mark-ai.png');

// Lapisan logo OmniAI untuk animasi; ukurannya sama sehingga bisa ditumpuk.
const AI_RING = require('../../../assets/images/ai-ring.png');
const AI_ARCH = require('../../../assets/images/ai-arch.png');
const AI_DOME = require('../../../assets/images/ai-dome.png');
const AI_STAR = require('../../../assets/images/ai-star.png');
const STAR = '89% 11%';
const FEET = '46% 72%';

const MARK_RATIO = 1.391;

/** Logo berwarna di tema gelap; di tema terang dan polos satu warna mengikuti tema. */
function useTint() {
  const c = useTheme();
  return c.dark && !c.flat ? undefined : c.primary;
}

/** Ikon logo tanpa latar. Warna aslinya krem, jadi di tema terang diwarnai ulang supaya terbaca. */
export function Logo({ size = 32, ai }: { size?: number; ai?: boolean }) {
  const tint = useTint();
  return <Image accessibilityLabel={ai ? 'Logo OmniAI' : 'Logo'} source={ai ? AI : MARK} resizeMode="contain" style={{ width: ai ? size : size * MARK_RATIO, height: size }} tintColor={tint} />;
}

/** Tanda kecil "ini dari AI": lengkung dan bintang logo OmniTrack, disederhanakan supaya tetap jelas di ukuran ikon. */
export function AiMark({ size = 20 }: { size?: number }) {
  const tint = useTint();
  const ink = tint ?? 'url(#aiMark)';
  return (
    <Svg accessibilityLabel={tr('Dari AI')} width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Defs>
        <LinearGradient id="aiMark" gradientUnits="userSpaceOnUse" x1="2" y1="22" x2="19" y2="6">
          <Stop offset="0" stopColor="#B9A2F2" />
          <Stop offset="0.45" stopColor="#F5EFDC" />
          <Stop offset="1" stopColor="#D6E021" />
        </LinearGradient>
      </Defs>
      <Path d="M2.7 20.6C3.6 13.2 6.2 8.6 10.4 8.6s6.8 4.6 7.7 12" stroke={ink} strokeWidth={2.9} strokeLinecap="round" />
      <Path d="M7.4 21.4c.2-3.9 1.2-6.4 3-6.4s2.8 2.5 3 6.4c0 .4-.3.6-.6.6H8c-.3 0-.6-.2-.6-.6Z" fill={ink} />
      <Path d="M19 1c.5 2.7 1.3 3.5 4 4-2.7.5-3.5 1.3-4 4-.5-2.7-1.3-3.5-4-4 2.7-.5 3.5-1.3 4-4Z" fill={tint ?? '#D6E021'} />
    </Svg>
  );
}

/** Animasi menunggu jawaban: logo OmniAI yang bernapas pelan, bintangnya berputar. */
export function AiLoader({ size = 34 }: { size?: number }) {
  const tint = useTint();
  const layer = (source: number) => <Image source={source} resizeMode="contain" style={{ width: size, height: size }} tintColor={tint} />;
  const fill = { position: 'absolute', width: size, height: size } as const;
  return (
    <View accessible accessibilityLabel={tr('OmniAI sedang menyiapkan jawaban')} style={{ width: size, height: size, marginVertical: 6 }}>
      <View style={fill}>{layer(AI_RING)}</View>
      <Loop kind="pulse" style={[fill, { transformOrigin: FEET }]}>{layer(AI_DOME)}</Loop>
      <Loop kind="pulse" delay={220} style={[fill, { transformOrigin: FEET }]}>{layer(AI_ARCH)}</Loop>
      <Loop kind="twinkle" style={[fill, { transformOrigin: STAR }]}>{layer(AI_STAR)}</Loop>
    </View>
  );
}

const APPEAR = { from: { opacity: 0, transform: [{ scale: 0.4 }] }, '70%': { opacity: 1, transform: [{ scale: 1.08 }] }, to: { opacity: 1, transform: [{ scale: 1 }] } };
const SPIN = { from: { opacity: 0, transform: [{ rotate: '-180deg' }, { scale: 0 }] }, to: { opacity: 1, transform: [{ rotate: '0deg' }, { scale: 1 }] } };

/** Logo OmniAI yang tersusun sekali: cincin, kubah, lengkung, lalu bintang. */
export function AiAssemble({ size = 96 }: { size?: number }) {
  const tint = useTint();
  const layer = (source: number, frames: typeof APPEAR | typeof SPIN, delay: number, origin: string) => (
    <Animated.View style={{ position: 'absolute', width: size, height: size, transformOrigin: origin, animationName: frames, animationDuration: 360, animationDelay: delay, animationTimingFunction: 'ease-out', animationFillMode: 'both' }}>
      <Image source={source} resizeMode="contain" style={{ width: size, height: size }} tintColor={tint} />
    </Animated.View>
  );
  return (
    <View style={{ width: size, height: size }}>
      {layer(AI_RING, APPEAR, 0, '50% 50%')}
      {layer(AI_DOME, APPEAR, 90, FEET)}
      {layer(AI_ARCH, APPEAR, 180, FEET)}
      {layer(AI_STAR, SPIN, 270, STAR)}
    </View>
  );
}
