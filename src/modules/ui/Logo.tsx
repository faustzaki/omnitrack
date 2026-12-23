import React from 'react';
import { Image, View } from 'react-native';
import { useTheme } from '../../constants/theme';
import { Loop } from './motion';

const MARK = require('../../../assets/images/mark.png');
const WORDMARK = require('../../../assets/images/wordmark.png');
const AI = require('../../../assets/images/mark-ai.png');

// Lapisan logo OmniAI untuk animasi; ukurannya sama sehingga bisa ditumpuk.
const AI_RING = require('../../../assets/images/ai-ring.png');
const AI_ARCH = require('../../../assets/images/ai-arch.png');
const AI_DOME = require('../../../assets/images/ai-dome.png');
const AI_STAR = require('../../../assets/images/ai-star.png');
const STAR = '89% 11%';
const FEET = '46% 72%';

const MARK_RATIO = 1.391;
const WORD_RATIO = 2.609;

/** Logo berwarna di tema gelap; di tema terang dan polos satu warna mengikuti tema. */
function useTint(key: 'primary' | 'text') {
  const c = useTheme();
  return c.dark && !c.flat ? undefined : c[key];
}

/** Ikon logo tanpa latar. Warna aslinya krem, jadi di tema terang diwarnai ulang supaya terbaca. */
export function Logo({ size = 32, ai }: { size?: number; ai?: boolean }) {
  const tint = useTint('primary');
  return <Image accessibilityLabel={ai ? 'Logo OmniAI' : 'Logo'} source={ai ? AI : MARK} resizeMode="contain" style={{ width: ai ? size : size * MARK_RATIO, height: size }} tintColor={tint} />;
}

/** Tulisan logo tanpa latar. */
export function Wordmark({ height = 30 }: { height?: number }) {
  const tint = useTint('text');
  return <Image accessibilityRole="header" accessibilityLabel="bifrost" source={WORDMARK} resizeMode="contain" style={{ width: height * WORD_RATIO, height }} tintColor={tint} />;
}

/** Animasi menunggu jawaban: logo OmniAI yang bernapas pelan, bintangnya berputar. */
export function AiLoader({ size = 34 }: { size?: number }) {
  const tint = useTint('primary');
  const layer = (source: number) => <Image source={source} resizeMode="contain" style={{ width: size, height: size }} tintColor={tint} />;
  const fill = { position: 'absolute', width: size, height: size } as const;
  return (
    <View accessible accessibilityLabel="OmniAI sedang menyiapkan jawaban" style={{ width: size, height: size, marginVertical: 6 }}>
      <View style={fill}>{layer(AI_RING)}</View>
      <Loop kind="pulse" style={[fill, { transformOrigin: FEET }]}>{layer(AI_DOME)}</Loop>
      <Loop kind="pulse" delay={220} style={[fill, { transformOrigin: FEET }]}>{layer(AI_ARCH)}</Loop>
      <Loop kind="twinkle" style={[fill, { transformOrigin: STAR }]}>{layer(AI_STAR)}</Loop>
    </View>
  );
}
