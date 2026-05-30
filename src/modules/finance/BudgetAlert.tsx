// src/modules/finance/BudgetAlert.tsx
import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { BlurView } from 'expo-blur';
import { CheckCircle2, AlertTriangle, Siren } from 'lucide-react-native';
import { MotiView } from 'moti';

interface BudgetAlertProps {
  dailyTarget: number;
  dailyExpense: number;
  onPress?: () => void;
}

export const BudgetAlert = ({ dailyTarget, dailyExpense, onPress }: BudgetAlertProps) => {
  const pct = dailyTarget > 0 ? (dailyExpense / dailyTarget) * 100 : 0;
  
  let statusText = 'AMAN';
  let colorClass = 'text-accent-green';
  let borderColor = 'border-accent-green/20';
  let bgColor = 'bg-accent-green/10';
  let Icon = CheckCircle2;
  let iconColor = '#00E676';
  let isExceeded = false;

  if (pct > 100) {
    statusText = 'MELEWATI BUDGET';
    colorClass = 'text-accent-red';
    borderColor = 'border-accent-red/30';
    bgColor = 'bg-accent-red/10';
    Icon = Siren;
    iconColor = '#FF5252';
    isExceeded = true;
  } else if (pct >= 80) {
    statusText = 'MENDEKATI LIMIT';
    colorClass = 'text-accent-amber';
    borderColor = 'border-accent-amber/30';
    bgColor = 'bg-accent-amber/10';
    Icon = AlertTriangle;
    iconColor = '#FFB300';
  }

  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.8} disabled={!onPress}>
      <MotiView
        from={{ opacity: 0.8, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{
          type: 'timing',
          duration: isExceeded ? 1500 : 0,
          loop: isExceeded,
        }}
        className={`rounded-3xl overflow-hidden border ${borderColor}`}
      >
        <BlurView intensity={24} tint="dark" className={`flex-1 p-4 ${bgColor}`}>
          <View className="flex-row items-center justify-between mb-4">
            <View className="flex-row items-center gap-2">
              <Icon color={iconColor} size={20} />
              <Text className={`${colorClass} font-bold text-sm tracking-widest uppercase`}>
                {statusText}
              </Text>
            </View>
            <Text className="text-muted text-xs">{Math.round(pct)}%</Text>
          </View>
          
          <View className="pt-3 border-t border-glass-border flex-row justify-between">
            <View>
              <Text className="text-muted text-xs mb-1">Pengeluaran</Text>
              <Text className="text-primary font-semibold">
                Rp {dailyExpense.toLocaleString('id-ID')}
              </Text>
            </View>
            <View className="items-end">
              <Text className="text-muted text-xs mb-1">Target Harian</Text>
              <Text className="text-primary font-semibold">
                Rp {dailyTarget.toLocaleString('id-ID')}
              </Text>
            </View>
          </View>
        </BlurView>
      </MotiView>
    </TouchableOpacity>
  );
};

