// src/modules/shared/GlassCard.tsx
import React, { ReactNode } from 'react';
import { View, StyleProp, ViewStyle, StyleSheet, ViewProps } from 'react-native';
import { BlurView } from 'expo-blur';

export interface GlassCardProps extends ViewProps {
  children: React.ReactNode;
  intensity?: number;
  className?: string;
}

export function GlassCard({ children, style, intensity = 20, className, ...props }: GlassCardProps) {
  return (
    <View style={[styles.shadow, style]} className={className} {...props}>
      <BlurView intensity={intensity} tint="dark" className="flex-1 p-4">
        {children}
      </BlurView>
    </View>
  );
}

const styles = StyleSheet.create({
  shadow: {
    shadowColor: '#000',
    shadowOpacity: 0.1, // Softer, more diffuse
    shadowRadius: 30, // Much wider blur for a subtle ambient lift
    shadowOffset: { width: 0, height: 10 },
    elevation: 4, // Reduced elevation so it doesn't look like Material paper
  }
});
