// src/modules/grab/GrabLogForm.tsx
import React from 'react';
import { View, Text, TextInput, TouchableOpacity, ActivityIndicator } from 'react-native';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import * as Haptics from 'expo-haptics';
import { Banknote, Heart, Fuel } from 'lucide-react-native';
import { toast } from '../../lib/toast';
import { MotiPressable } from 'moti/interactions';
import { insertGrabLog } from '../../services/localDb';
import { GlassCard } from '../shared/GlassCard';
import { MetallicGradient } from '../shared/MetallicGradient';
import { ConfirmModal } from '../shared/ConfirmModal';

const formatRupiah = (val: number | string) => {
  if (!val && val !== 0) return '';
  const numStr = val.toString().replace(/\D/g, '');
  return numStr.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
};

const parseRupiah = (val: string) => {
  return Number(val.replace(/\D/g, '')) || 0;
};

const formSchema = z.object({
  net_income: z.number().min(1, 'Pendapatan bersih wajib diisi').max(10000000, 'Max 10 Juta'),
  tips: z.number().min(0, 'Min 0').max(5000000, 'Max 5 Juta'),
  fuel_cost: z.number().min(0, 'Min 0').max(2000000, 'Max 2 Juta'),
});

type FormData = z.infer<typeof formSchema>;

export const GrabLogForm = ({ onSuccess }: { onSuccess?: () => void }) => {
  const { control, handleSubmit, formState: { errors }, reset } = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      net_income: 0,
      tips: 0,
      fuel_cost: 0,
    },
  });

  const [submitting, setSubmitting] = React.useState(false);
  const [isConfirmVisible, setConfirmVisible] = React.useState(false);
  const [pendingData, setPendingData] = React.useState<FormData | null>(null);

  const onSubmit = async (data: FormData) => {
    if (submitting) return;
    setPendingData(data);
    setConfirmVisible(true);
  };

  const handleConfirm = async () => {
    if (!pendingData) return;
    setConfirmVisible(false);
    setSubmitting(true);
    try {
      await insertGrabLog({
        id: Date.now().toString(),
        user_id: 'default-user',
        date: new Date().toISOString().substring(0, 10),
        net_income: pendingData.net_income,
        tips: pendingData.tips,
        fuel_cost: pendingData.fuel_cost,
        note: null,
      });

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast.success('Berhasil! Log Grab berhasil disimpan');
      reset();
      setPendingData(null);
      if (onSuccess) onSuccess();
    } catch (error) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      toast.error('Gagal! Gagal menyimpan log Grab');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <GlassCard className="mb-6">
      <Text className="text-lg font-semibold tracking-tight text-primary mb-1">Input Log Grab</Text>
      <Text className="text-sm text-muted mb-4">Catat pendapatan dan pengeluaran harian Anda dari Grab untuk memantau performa keuangan.</Text>

      <View className="mb-4">
        <Text className="text-sm text-secondary mb-1">Net Income</Text>
        <Text className="text-xs text-muted mb-2">Total pemasukan dari Grab hari ini</Text>
        <View className="flex-row items-center border-b border-glass-border py-2">
          <Banknote color="#00E676" size={20} />
          <Controller
            control={control}
            name="net_income"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                className="flex-1 text-base text-primary pl-3 py-2"
                keyboardType="numeric"
                onBlur={onBlur}
                onChangeText={(text) => onChange(parseRupiah(text))}
                value={value ? formatRupiah(value) : ''}
                placeholder="0"
                placeholderTextColor="#666"
              />
            )}
          />
        </View>
        {errors.net_income && <Text className="text-xs text-accent-red mt-1">{errors.net_income.message}</Text>}
      </View>

      <View className="mb-4">
        <Text className="text-sm text-secondary mb-1">Tips</Text>
        <Text className="text-xs text-muted mb-2">Pendapatan tambahan dari tips customer</Text>
        <View className="flex-row items-center border-b border-glass-border py-2">
          <Heart color="#FFB300" size={20} />
          <Controller
            control={control}
            name="tips"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                className="flex-1 text-base text-primary pl-3 py-2"
                keyboardType="numeric"
                onBlur={onBlur}
                onChangeText={(text) => onChange(parseRupiah(text))}
                value={value ? formatRupiah(value) : ''}
                placeholder="0"
                placeholderTextColor="#666"
              />
            )}
          />
        </View>
        {errors.tips && <Text className="text-xs text-accent-red mt-1">{errors.tips.message}</Text>}
      </View>

      <View className="mb-4">
        <Text className="text-sm text-secondary mb-1">Fuel Cost</Text>
        <Text className="text-xs text-muted mb-2">Biaya pengeluaran untuk bahan bakar / bensin</Text>
        <View className="flex-row items-center border-b border-glass-border py-2">
          <Fuel color="#FF5252" size={20} />
          <Controller
            control={control}
            name="fuel_cost"
            render={({ field: { onChange, onBlur, value } }) => (
              <TextInput
                className="flex-1 text-base text-primary pl-3 py-2"
                keyboardType="numeric"
                onBlur={onBlur}
                onChangeText={(text) => onChange(parseRupiah(text))}
                value={value ? formatRupiah(value) : ''}
                placeholder="0"
                placeholderTextColor="#666"
              />
            )}
          />
        </View>
        {errors.fuel_cost && <Text className="text-xs text-accent-red mt-1">{errors.fuel_cost.message}</Text>}
      </View>

      <MotiPressable
        onPress={handleSubmit(onSubmit)}
        disabled={submitting}
        style={[{ marginTop: 24, borderRadius: 12, overflow: 'hidden' }, submitting && { opacity: 0.6 }]}
        animate={({ pressed }) => { 'worklet'; return { scale: pressed && !submitting ? 0.95 : 1 }; }}
        transition={{ type: 'timing', duration: 150 }}
      >
        <MetallicGradient className="py-3 items-center justify-center min-h-[50px]">
          {submitting ? (
            <ActivityIndicator size="small" color="#050505" />
          ) : (
            <Text className="text-background font-semibold tracking-tight text-base">Simpan Log Grab</Text>
          )}
        </MetallicGradient>
      </MotiPressable>

      <ConfirmModal 
        visible={isConfirmVisible}
        title="Simpan Log Grab?"
        subtitle="Apakah Anda yakin ingin menyimpan log harian ini?"
        icon="info"
        onConfirm={handleConfirm}
        onCancel={() => {
          setConfirmVisible(false);
          setPendingData(null);
        }}
      />
    </GlassCard>
  );
};
