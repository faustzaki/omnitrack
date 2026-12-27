import React from 'react';
import { Text } from 'react-native';
import { useTheme } from '../../constants/theme';

// Skala menyamakan tinggi huruf antar font.
const FACES = [
  { fontFamily: 'Fraktur', scale: 1.08 },
  { fontFamily: 'Bodoni', scale: 1 },
  { fontFamily: 'Archivo', scale: 0.9 },
  { fontFamily: 'Bodoni', scale: 1.12 },
  { fontFamily: 'Piksel', scale: 1 },
  { fontFamily: 'Pinyon', scale: 1.2 },
  { fontFamily: 'Uncial', scale: 0.92 },
] as const;
const PLAIN = { fontFamily: 'Bodoni', scale: 1 };
const LETTER = /[a-z]/i;

/** Judul gaya cetak: tiap huruf memakai font berbeda. Angka dan tanda baca tetap satu font. */
export function Lettering({ children, size, header }: { children: string; size: number; header?: boolean }) {
  const c = useTheme();
  let n = 0;
  return (
    <Text accessibilityRole={header ? 'header' : undefined} accessibilityLabel={children} style={{ color: c.text, fontSize: size, lineHeight: Math.round(size * 1.3), fontFamily: PLAIN.fontFamily }}>
      {[...children].map((ch, i) => {
        const face = LETTER.test(ch) ? FACES[n++ % FACES.length]! : PLAIN;
        return <Text key={i} style={{ fontFamily: face.fontFamily, fontSize: Math.round(size * face.scale) }}>{ch}</Text>;
      })}
    </Text>
  );
}
