// src/modules/shared/SegmentedControl.tsx
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { BlurView } from 'expo-blur';

interface SegmentedControlProps {
  options: string[];
  selectedValue: string;
  onValueChange: (value: string) => void;
}

export const SegmentedControl: React.FC<SegmentedControlProps> = ({
  options,
  selectedValue,
  onValueChange,
}) => {
  return (
    <View className="rounded-xl overflow-hidden border border-glass-border">
      <BlurView
        intensity={40}
        tint="dark"
        className="flex-row p-1 bg-glass"
      >
        {options.map((option) => {
          const isSelected = option === selectedValue;
          return (
            <TouchableOpacity
              key={option}
              className={`flex-1 py-2 items-center justify-center rounded-lg ${isSelected ? 'bg-white/15 border border-white/20' : ''}`}
              onPress={() => onValueChange(option)}
              activeOpacity={0.8}
            >
              <Text className={`text-[13px] ${isSelected ? 'text-primary font-semibold' : 'text-muted'}`}>
                {option}
              </Text>
            </TouchableOpacity>
          );
        })}
      </BlurView>
    </View>
  );
};
