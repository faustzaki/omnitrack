import React from 'react';
import { View, Text, Image, StyleSheet, Dimensions } from 'react-native';
import { GlassCard } from '../src/modules/shared/GlassCard';



export default function DemoNoiseScreen() {
  return (
    <View className="flex-1 bg-background">
      {/* Global Noise Overlay */}
      <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
        <Image 
          source={require('../assets/noise.png')} 
          style={{ width: '100%', height: '100%', opacity: 0.05 }} 
          resizeMode="repeat"
        />
      </View>

      <View className="flex-1 justify-center p-6">
        <Text className="text-white text-3xl font-bold tracking-tight mb-8 text-center">
          Noise / Grain Demo
        </Text>
        
        <GlassCard intensity={20} className="p-6 items-center">
          <Text className="text-accent-gray text-xl font-semibold mb-2">Premium Feel</Text>
          <Text className="text-secondary text-center leading-relaxed tracking-tight">
            Notice the subtle texture in the background. It breaks the digital banding and gives a more organic, cinematic feel.
          </Text>
        </GlassCard>
      </View>
    </View>
  );
}
