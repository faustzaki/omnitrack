import React from 'react';
import { Image, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '../../constants/theme';
import { Loop } from './motion';

const APP = require('../../../assets/images/logo.png');
const AI = require('../../../assets/images/mark-ai.png');

/** Logo OmniTrack berwarna; dengan `ai`, kepala OmniAI yang diwarnai mengikuti tema. */
export function Logo({ size = 32, color, ai }: { size?: number; color?: string; ai?: boolean }) {
  const c = useTheme();
  const style = { width: size, height: size };
  if (!ai) return <Image accessibilityLabel="OmniTrack" source={APP} resizeMode="contain" style={style} />;
  return <Image source={AI} resizeMode="contain" style={style} tintColor={color ?? c.text} />;
}

/** Animasi menunggu jawaban: kepala OmniAI bernapas di dalam dua cincin berputar. */
export function AiLoader() {
  const c = useTheme();
  const ring = (size: number, color: string, dash: string) => (
    <Svg width={size} height={size}>
      <Circle cx={size / 2} cy={size / 2} r={size / 2 - 2} stroke={color} strokeWidth={2.5} strokeDasharray={dash} strokeLinecap="round" fill="none" />
    </Svg>
  );
  return (
    <View accessibilityLabel="OmniAI sedang menyiapkan jawaban" style={{ width: 64, height: 64, alignItems: 'center', justifyContent: 'center' }}>
      <Loop kind="ping" duration={1500} style={{ position: 'absolute', width: 46, height: 46, borderRadius: 23, backgroundColor: c.primary }} />
      <Loop kind="spin" duration={1600} style={{ position: 'absolute', width: 60, height: 60 }}>{ring(60, c.primary, '42 100')}</Loop>
      <Loop kind="spinBack" duration={2400} style={{ position: 'absolute', width: 50, height: 50 }}>{ring(50, c.accent, '16 62')}</Loop>
      <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: c.card }}>
        <Loop kind="breathe" duration={700}>
          <Logo ai size={30} color={c.primary} />
        </Loop>
      </View>
    </View>
  );
}
