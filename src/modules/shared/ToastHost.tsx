// src/modules/shared/ToastHost.tsx
// Renders the current toast as a plain fixed bar. No animation, no library.
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { COLORS, FONTS, FONT_SIZE, RADIUS, SPACING } from '../../constants/theme';
import { subscribeToast, ToastMessage } from '../../lib/toast';

const ACCENT: Record<string, string> = {
  success: COLORS.GREEN,
  error: COLORS.RED,
  info: COLORS.VIOLET,
};

export function ToastHost() {
  const [msg, setMsg] = useState<ToastMessage | null>(null);

  useEffect(() => subscribeToast(setMsg), []);

  if (!msg) return null;
  const accent = ACCENT[msg.kind] ?? COLORS.GREEN;

  return (
    <View pointerEvents="none" style={styles.wrap}>
      <View style={[styles.bar, { borderColor: `${accent}66` }]}>
        <View style={[styles.dot, { backgroundColor: accent }]} />
        <Text style={styles.text} numberOfLines={3}>
          {msg.text}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 96,
    alignItems: 'center',
    paddingHorizontal: SPACING.lg,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    maxWidth: 520,
    paddingVertical: 10,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    backgroundColor: '#141414',
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  text: {
    flexShrink: 1,
    fontFamily: FONTS.body,
    fontSize: FONT_SIZE.sm,
    color: COLORS.TEXT_PRIMARY,
  },
});
