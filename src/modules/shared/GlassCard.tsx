// src/modules/shared/GlassCard.tsx
// Flat surface card. The previous BlurView was decoration on an opaque ground —
// nothing sits behind it, so the blur cost bought nothing. Fill + hairline border
// + soft ambient shadow carry the depth instead (UI_UX.md §5.3).
import React from 'react';
import { View, ViewProps } from 'react-native';
import { COLORS, RADIUS, SPACING, SHADOWS } from '../../constants/theme';

export interface GlassCardProps extends ViewProps {
  children: React.ReactNode;
  /** Accepted for API compatibility; the surface is flat now. */
  intensity?: number;
  className?: string;
}

export function GlassCard({ children, style, className, ...props }: GlassCardProps) {
  return (
    <View
      style={[
        {
          backgroundColor: COLORS.CARD,
          borderWidth: 1,
          borderColor: COLORS.BORDER,
          borderRadius: RADIUS.lg,
          padding: SPACING.md,
          ...SHADOWS.card,
        },
        style,
      ]}
      className={className}
      {...props}
    >
      {children}
    </View>
  );
}
