import React from 'react';
import { Animated, Image, Text, View } from 'react-native';
import Reanimated from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useTheme } from '../../constants/theme';
import { useCycle } from './motion';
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

const ARCH = 'M2.7 20.6C3.6 13.2 6.2 8.6 10.4 8.6s6.8 4.6 7.7 12';
const DOME = 'M7.4 21.4c.2-3.9 1.2-6.4 3-6.4s2.8 2.5 3 6.4c0 .4-.3.6-.6.6H8c-.3 0-.6-.2-.6-.6Z';
const SPARK = 'M19 1c.5 2.7 1.3 3.5 4 4-2.7.5-3.5 1.3-4 4-.5-2.7-1.3-3.5-4-4 2.7-.5 3.5-1.3 4-4Z';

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
      <Path d={ARCH} stroke={ink} strokeWidth={2.9} strokeLinecap="round" />
      <Path d={DOME} fill={ink} />
      <Path d={SPARK} fill={tint ?? '#D6E021'} />
    </Svg>
  );
}

/** Menunggu jawaban AI: ikon vektor kecil, gelombangnya merambat dari kubah ke lengkung lalu ke bintang. */
export function AiLoader({ size = 20 }: { size?: number }) {
  const c = useTheme();
  const tint = useTint();
  const t = useCycle(1500);
  const fill = { position: 'absolute', width: size, height: size } as const;
  // Gambarnya diam; yang bergerak hanya pembungkusnya, jadi tidak ada yang digambar ulang tiap frame.
  const layer = (path: React.ReactNode, move: object) => (
    <Animated.View style={[fill, move]}>
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">{path}</Svg>
    </Animated.View>
  );
  const wave = (at: number) => ({ opacity: t.interpolate({ inputRange: [0, at, at + 0.2, at + 0.55, 1], outputRange: [0.3, 0.3, 1, 0.3, 0.3] }) });
  return (
    <View accessible accessibilityLabel={tr('OmniAI sedang menyiapkan jawaban')} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 }}>
      <View style={{ width: size, height: size }}>
        {layer(<Path d={DOME} fill={tint ?? '#B9A2F2'} />, wave(0.02))}
        {layer(<Path d={ARCH} stroke={tint ?? '#F5EFDC'} strokeWidth={2.9} strokeLinecap="round" />, wave(0.16))}
        {layer(<Path d={SPARK} fill={tint ?? '#D6E021'} />, {
          transformOrigin: '79% 21%',
          transform: [
            { rotate: t.interpolate({ inputRange: [0, 0.3, 0.75, 1], outputRange: ['0deg', '0deg', '90deg', '90deg'] }) },
            { scale: t.interpolate({ inputRange: [0, 0.3, 0.52, 0.75, 1], outputRange: [1, 1, 0.5, 1, 1] }) },
          ],
        })}
      </View>
      <Text style={{ color: c.muted, fontSize: 13, fontFamily: c.font.body }}>{tr('Lagi mikir…')}</Text>
    </View>
  );
}

const APPEAR = { from: { opacity: 0, transform: [{ scale: 0.4 }] }, '70%': { opacity: 1, transform: [{ scale: 1.08 }] }, to: { opacity: 1, transform: [{ scale: 1 }] } };
const SPIN = { from: { opacity: 0, transform: [{ rotate: '-180deg' }, { scale: 0 }] }, to: { opacity: 1, transform: [{ rotate: '0deg' }, { scale: 1 }] } };

/** Logo OmniAI yang tersusun sekali: cincin, kubah, lengkung, lalu bintang. */
export function AiAssemble({ size = 96 }: { size?: number }) {
  const tint = useTint();
  const layer = (source: number, frames: typeof APPEAR | typeof SPIN, delay: number, origin: string) => (
    <Reanimated.View style={{ position: 'absolute', width: size, height: size, transformOrigin: origin, animationName: frames, animationDuration: 360, animationDelay: delay, animationTimingFunction: 'ease-out', animationFillMode: 'both' }}>
      <Image source={source} resizeMode="contain" style={{ width: size, height: size }} tintColor={tint} />
    </Reanimated.View>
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
