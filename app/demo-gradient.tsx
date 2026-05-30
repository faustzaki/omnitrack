import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { GlassCard } from '../src/modules/shared/GlassCard';

export default function DemoGradientScreen() {
  return (
    <View className="flex-1 bg-background">
      {/* Subtle background radial/linear glow */}
      <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
        <LinearGradient
          colors={['rgba(56, 189, 248, 0.08)', 'transparent']}
          style={{ width: '100%', height: 400 }}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
        />
      </View>

      <View className="flex-1 justify-center p-6">
        <Text className="text-white text-3xl font-bold tracking-tight mb-8 text-center">
          Pure Gradient Demo
        </Text>
        
        <GlassCard intensity={20} className="p-6 items-center">
          <Text className="text-accent-gray text-xl font-semibold mb-2">Clean Feel</Text>
          <Text className="text-secondary text-center leading-relaxed tracking-tight">
            This approach uses pure gradients without any noise. It's perfectly smooth but can sometimes feel a bit flat or artificial compared to grain.
          </Text>
        </GlassCard>
      </View>
    </View>
  );
}
