// src/modules/shared/SegmentedControl.tsx
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import * as Haptics from 'expo-haptics';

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
    <View className="rounded-2xl overflow-hidden border border-glass-border">
      <View className="flex-row p-1 bg-glass">
        {options.map((option) => {
          const isSelected = option === selectedValue;
          // chip aktif = lime brand (bukan abu glass) — aksi visual utama layar, nyoba selaras dgn UI_UX
          return (
            <TouchableOpacity
              key={option}
              className={`flex-1 py-2 items-center justify-center rounded-xl ${isSelected ? '' : ''}`}
              style={isSelected ? { backgroundColor: '#D4E84A' } : undefined}
              onPress={() => {
                Haptics.selectionAsync();
                onValueChange(option);
              }}
              activeOpacity={0.8}
            >
              <Text
                className="text-[13px] font-semibold"
                style={{ color: isSelected ? '#050505' : 'rgba(245,240,220,0.38)' }}
              >
                {option}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

export default SegmentedControl;
